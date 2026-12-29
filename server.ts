import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import cookieParser from 'cookie-parser';
import { GoogleGenAI } from '@google/genai';
import {
  buildChatCompletionsUrl,
  buildFallbackModelsListUrl,
  buildModelsListUrl,
  extractAssistantText,
  extractModelIds,
  extractUpstreamErrorMessage,
  isIpPrivateOrLocal,
  isSafeHttpUrl,
  validateExternalEndpointUrl,
} from './src/utils/urlGuard';
import { inspectUserInput } from './src/utils/safetyGuard';
import { runQuickJsSandbox } from './src/utils/sandboxEngine';
import {
  PUBLIC_APIS_SOURCE_URL,
  parsePublicApisReadme,
  type PublicApiEntry,
} from './src/utils/publicApisParser';
import {
  extractAgentPageSnapshot,
  type AgentSearchResult,
} from './src/utils/agentBrowser';
import { computeSnapshotDiff } from './src/utils/liveBrowserDiff';
import {
  AGENT_TOOLS,
  CLIENT_ROUTES,
  SYSTEM_API_ROUTES,
  TOOL_NAME_SET,
} from './src/utils/agentRouter';
import {
  evalPipe as scultaEvalPipe,
  exportMesh as scultaExportMesh,
  renderPng as scultaRenderPng,
  drawSvg as scultaDrawSvg,
  getSpec as scultaGetSpec,
} from 'sculta-3d';
import { SlidingWindowRateLimiter } from './src/utils/rateLimiter';
import {
  SESSION_COOKIE_NAME,
  STATE_COOKIE_NAME,
  consumeOAuthState,
  createOAuthState,
  deleteProviderToken,
  getProviderToken,
  getRedirectUri,
  getSessionProviders,
  isAllowedRequestOrigin,
  renderOAuthCallbackHtml,
  saveProviderToken,
  type OAuthProviderId,
} from './server/oauthHelpers';
import {
  OAUTH_PROVIDERS,
  OAUTH_PROVIDER_LIST,
  executePairedAction,
  fetchAccountLabel,
  isOAuthProviderId,
  isProviderConfigured,
} from './server/oauthProviders';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

interface IncomingImage {
  mimeType: string;
  dataUrl: string;
}

interface IncomingMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
  images?: IncomingImage[];
}

function extractBase64Parts(dataUrl: string): { mimeType: string; base64: string } | null {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return null;
  return { mimeType: match[1], base64: match[2] };
}

interface Citation {
  title: string;
  url: string;
}

async function createServer() {
  const app = express();
  // Trust upstream Nginx reverse proxy so Secure cookies work reliably
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '10mb' }));
  app.use(cookieParser());

  const SESSION_COOKIE_BASE = {
    httpOnly: true,
    secure: true,
    sameSite: 'none' as const,
    path: '/',
  };

  const STATE_COOKIE_BASE = {
    httpOnly: true,
    secure: true,
    sameSite: 'none' as const,
    path: '/auth/callback',
  };

  // --- Multi-Provider OAuth 2.0 App Pairing Routes ---
  app.get('/api/auth/status', (req, res) => {
    const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    const active = getSessionProviders(sid);
    const providers = OAUTH_PROVIDER_LIST.map((meta) => {
      const rec = active[meta.id];
      return {
        id: meta.id,
        name: meta.name,
        description: meta.description,
        dashboardUrl: meta.dashboardUrl,
        clientIdEnv: meta.clientIdEnv,
        clientSecretEnv: meta.clientSecretEnv,
        configured: isProviderConfigured(meta.id),
        connected: Boolean(rec),
        accountLabel: rec?.accountLabel ?? null,
        connectedAt: rec?.connectedAt ?? null,
        capabilities: meta.capabilities,
      };
    });
    res.json({
      redirectUri: getRedirectUri('/auth/callback'),
      providers,
    });
  });

  app.get('/api/auth/url', (req, res) => {
    const rawProvider = typeof req.query['provider'] === 'string' ? req.query['provider'] : '';
    if (!isOAuthProviderId(rawProvider)) {
      res.status(400).json({ error: 'Unknown provider. Choose a supported app.' });
      return;
    }
    const meta = OAUTH_PROVIDERS[rawProvider];
    const clientId = process.env[meta.clientIdEnv]?.trim();
    const clientSecret = process.env[meta.clientSecretEnv]?.trim();
    if (!clientId || !clientSecret) {
      res.status(400).json({
        error: `${meta.name} needs ${meta.clientIdEnv} and ${meta.clientSecretEnv} set in Settings > Secrets first.`,
      });
      return;
    }

    const { state, nonce } = createOAuthState(rawProvider);
    res.cookie(STATE_COOKIE_NAME, nonce, {
      ...STATE_COOKIE_BASE,
      maxAge: 10 * 60 * 1000,
    });

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: getRedirectUri('/auth/callback'),
      response_type: 'code',
      state,
      ...(meta.extraAuthorizeParams ?? {}),
    });
    if (meta.scopes) {
      params.set('scope', meta.scopes);
    }
    res.json({ url: `${meta.authorizeUrl}?${params.toString()}` });
  });

  app.get(['/auth/callback', '/auth/callback/'], async (req, res) => {
    const error = typeof req.query['error'] === 'string' ? req.query['error'] : undefined;
    const code = typeof req.query['code'] === 'string' ? req.query['code'] : undefined;
    const state = typeof req.query['state'] === 'string' ? req.query['state'] : undefined;
    const stateNonce = req.cookies?.[STATE_COOKIE_NAME] as string | undefined;

    res.clearCookie(STATE_COOKIE_NAME, STATE_COOKIE_BASE);

    const consumed = consumeOAuthState(state, stateNonce);
    if (error || !code || !consumed.valid) {
      res
        .status(400)
        .type('html')
        .send(
          renderOAuthCallbackHtml(
            false,
            consumed.valid ? consumed.provider : undefined,
            error || 'Invalid or expired OAuth state. Try connecting again.'
          )
        );
      return;
    }

    const provider: OAuthProviderId = consumed.provider;
    const meta = OAUTH_PROVIDERS[provider];
    const clientId = process.env[meta.clientIdEnv]?.trim() || '';
    const clientSecret = process.env[meta.clientSecretEnv]?.trim() || '';

    try {
      const headers: Record<string, string> = {
        Accept: 'application/json',
      };
      let body: string;

      if (meta.tokenAuthMode === 'basic') {
        const basic = Buffer.from(`${clientId}:${clientSecret}`, 'utf8').toString('base64');
        headers.Authorization = `Basic ${basic}`;
        headers['Content-Type'] = 'application/json';
        body = JSON.stringify({
          grant_type: 'authorization_code',
          code,
          redirect_uri: getRedirectUri('/auth/callback'),
        });
      } else {
        headers['Content-Type'] = 'application/x-www-form-urlencoded';
        body = new URLSearchParams({
          grant_type: 'authorization_code',
          client_id: clientId,
          client_secret: clientSecret,
          code,
          redirect_uri: getRedirectUri('/auth/callback'),
        }).toString();
      }

      const tokenResp = await fetch(meta.tokenUrl, {
        method: 'POST',
        headers,
        body,
        signal: AbortSignal.timeout(12_000),
      });

      const tokenData = (await tokenResp.json()) as {
        access_token?: string;
        refresh_token?: string;
        expires_in?: number;
        scope?: string;
        error?: string;
        error_description?: string;
        authed_user?: { access_token?: string };
      };
      const accessToken = tokenData.access_token || tokenData.authed_user?.access_token;
      if (!tokenResp.ok || !accessToken) {
        throw new Error(tokenData.error_description || tokenData.error || 'Token exchange failed');
      }

      const accountLabel = await fetchAccountLabel(provider, accessToken);
      const existingSid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
      const newSid = saveProviderToken(existingSid, provider, {
        accessToken,
        refreshToken: tokenData.refresh_token,
        scope: tokenData.scope,
        accountLabel,
        connectedAt: new Date().toISOString(),
        expiresAt:
          typeof tokenData.expires_in === 'number'
            ? Date.now() + tokenData.expires_in * 1000
            : undefined,
      });

      res.cookie(SESSION_COOKIE_NAME, newSid, {
        ...SESSION_COOKIE_BASE,
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });
      res.type('html').send(renderOAuthCallbackHtml(true, provider));
    } catch (err) {
      console.error(`OAuth callback error (${provider}):`, err instanceof Error ? err.message : err);
      // Avoid 502/503/504 because AI Studio's proxy intercepts those with warmup.html
      res
        .status(500)
        .type('html')
        .send(renderOAuthCallbackHtml(false, provider, 'Token exchange failed. Check client secrets and callback URL.'));
    }
  });

  app.post('/api/auth/logout', (req, res) => {
    if (!isAllowedRequestOrigin(req.headers.origin)) {
      res.status(403).json({ error: 'Forbidden origin' });
      return;
    }
    const rawProvider = typeof req.body?.provider === 'string' ? req.body.provider : '';
    const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    if (rawProvider && isOAuthProviderId(rawProvider)) {
      deleteProviderToken(sid, rawProvider);
      if (Object.keys(getSessionProviders(sid)).length === 0) {
        res.clearCookie(SESSION_COOKIE_NAME, SESSION_COOKIE_BASE);
      }
    } else {
      deleteProviderToken(sid);
      res.clearCookie(SESSION_COOKIE_NAME, SESSION_COOKIE_BASE);
    }
    res.json({ ok: true });
  });

  app.post('/api/paired/action', async (req, res) => {
    if (!isAllowedRequestOrigin(req.headers.origin)) {
      res.status(403).json({ ok: false, error: 'Forbidden origin' });
      return;
    }
    const rawProvider = String(req.body?.provider ?? '');
    const action = String(req.body?.action ?? '');
    const params =
      req.body?.params && typeof req.body.params === 'object'
        ? (req.body.params as Record<string, unknown>)
        : {};

    if (!isOAuthProviderId(rawProvider)) {
      res.status(400).json({ ok: false, error: 'Unknown provider.' });
      return;
    }
    const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    const token = getProviderToken(sid, rawProvider);
    if (!token) {
      res.status(401).json({
        ok: false,
        error: `${OAUTH_PROVIDERS[rawProvider].name} is not paired yet. Connect it in Extensions → Paired Apps.`,
      });
      return;
    }
    try {
      const result = await executePairedAction(rawProvider, token, action, params);
      res.status(result.ok ? 200 : 400).json(result);
    } catch (err) {
      res.status(500).json({
        ok: false,
        summary: 'Action failed.',
        error: err instanceof Error ? err.message : 'Upstream API error.',
      });
    }
  });

  const metrics = {
    startedAt: Date.now(),
    requestsTotal: 0,
    errorsTotal: 0,
    safetyBlockedTotal: 0,
    latencyMsSum: 0,
  };

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      builtInReady: Boolean(process.env.GEMINI_API_KEY),
      model: 'gemini-helium',
      uptimeSeconds: Math.round((Date.now() - metrics.startedAt) / 1000),
    });
  });

  app.get('/api/metrics', (_req, res) => {
    const avgLatency =
      metrics.requestsTotal > 0 ? Math.round(metrics.latencyMsSum / metrics.requestsTotal) : 0;
    const uptime = Math.round((Date.now() - metrics.startedAt) / 1000);
    res.type('text/plain; version=0.0.4').send(
      [
        '# HELP atelier_agent_requests_total Total agent run requests',
        '# TYPE atelier_agent_requests_total counter',
        `atelier_agent_requests_total ${metrics.requestsTotal}`,
        '# HELP atelier_agent_errors_total Total failed agent run requests',
        '# TYPE atelier_agent_errors_total counter',
        `atelier_agent_errors_total ${metrics.errorsTotal}`,
        '# HELP atelier_agent_safety_blocked_total Requests blocked by prompt-injection guard',
        '# TYPE atelier_agent_safety_blocked_total counter',
        `atelier_agent_safety_blocked_total ${metrics.safetyBlockedTotal}`,
        '# HELP atelier_agent_avg_latency_ms Average request latency in milliseconds',
        '# TYPE atelier_agent_avg_latency_ms gauge',
        `atelier_agent_avg_latency_ms ${avgLatency}`,
        '# HELP atelier_agent_uptime_seconds Process uptime in seconds',
        '# TYPE atelier_agent_uptime_seconds gauge',
        `atelier_agent_uptime_seconds ${uptime}`,
        '',
      ].join('\n')
    );
  });

  app.post('/api/mcp/validate', (req, res) => {
    const url = String(req.body?.url ?? '');
    const result = validateExternalEndpointUrl(url);
    if (!result.valid) {
      res.status(400).json(result);
      return;
    }
    res.json(result);
  });

  // Server-side sliding-window rate limiters (per client IP)
  const makeRateLimitMiddleware = (label: string, maxRequests: number, windowMs = 60_000) => {
    const limiter = new SlidingWindowRateLimiter(maxRequests, windowMs);
    return (req: express.Request, res: express.Response, next: express.NextFunction) => {
      const forwarded = req.headers['x-forwarded-for'];
      const clientIp =
        (typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : '') ||
        req.socket.remoteAddress ||
        'unknown';
      const check = limiter.check(clientIp);
      res.setHeader('X-RateLimit-Limit', String(maxRequests));
      res.setHeader('X-RateLimit-Remaining', String(check.remaining));
      if (!check.allowed) {
        res.setHeader('Retry-After', String(check.retryAfterSec));
        res.status(429).json({
          ok: false,
          error: `Rate limit reached for ${label} (max ${maxRequests}/min). Please wait ${check.retryAfterSec}s and try again.`,
          retryAfterSec: check.retryAfterSec,
        });
        return;
      }
      next();
    };
  };

  const agentRateLimit = makeRateLimitMiddleware('AI tasks', 30);
  const connectorRateLimit = makeRateLimitMiddleware('live connectors', 40);
  const proxyRateLimit = makeRateLimitMiddleware('public API proxy', 30);
  const sandboxRateLimit = makeRateLimitMiddleware('JS sandbox', 30);

  app.post('/api/connectors/run', connectorRateLimit, async (req, res) => {
    const connectorId = String(req.body?.connectorId ?? '').trim();
    const rawInput = String(req.body?.input ?? '').trim().slice(0, 120);
    const timeout = () => AbortSignal.timeout(8_000);

    try {
      if (connectorId === 'github_search') {
        const q = rawInput || 'mcp server';
        const url = `https://api.github.com/search/repositories?q=${encodeURIComponent(q)}&sort=stars&order=desc&per_page=8`;
        const r = await fetch(url, {
          headers: {
            Accept: 'application/vnd.github+json',
            'User-Agent': 'Atelier-Agent-Extensions-Hub',
          },
          signal: timeout(),
        });
        if (!r.ok) {
          res.status(r.status).json({ error: `GitHub API returned ${r.status}. Try again shortly.` });
          return;
        }
        const data = (await r.json()) as {
          items?: Array<{
            full_name: string;
            html_url: string;
            description: string | null;
            stargazers_count: number;
            language: string | null;
            topics?: string[];
          }>;
        };
        const items = (data.items ?? []).slice(0, 8).map((item) => ({
          name: item.full_name,
          url: item.html_url,
          description: item.description ?? 'No description provided.',
          stars: item.stargazers_count,
          language: item.language ?? 'Unknown',
          topics: (item.topics ?? []).slice(0, 4),
        }));
        res.json({ ok: true, connectorId, query: q, items, summary: `Found ${items.length} GitHub repositories for "${q}".` });
        return;
      }

      if (connectorId === 'wikipedia_summary') {
        const topic = rawInput || 'Artificial intelligence';
        const url = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(topic.replace(/\s+/g, '_'))}`;
        const r = await fetch(url, {
          headers: { 'User-Agent': 'Atelier-Agent-Extensions-Hub/1.0' },
          signal: timeout(),
        });
        if (!r.ok) {
          res.status(r.status).json({ error: `No Wikipedia summary found for "${topic}".` });
          return;
        }
        const data = (await r.json()) as {
          title?: string;
          description?: string;
          extract?: string;
          content_urls?: { desktop?: { page?: string } };
        };
        res.json({
          ok: true,
          connectorId,
          query: topic,
          summary: `${data.title ?? topic}: ${data.extract ?? ''}`.slice(0, 600),
          data: {
            title: data.title ?? topic,
            description: data.description ?? '',
            extract: data.extract ?? '',
            url: data.content_urls?.desktop?.page ?? '',
          },
        });
        return;
      }

      if (connectorId === 'weather_forecast') {
        const city = rawInput || 'Colombo';
        const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`;
        const geoRes = await fetch(geoUrl, { signal: timeout() });
        if (!geoRes.ok) {
          res.status(geoRes.status).json({ error: 'Geocoding service unavailable.' });
          return;
        }
        const geoData = (await geoRes.json()) as {
          results?: Array<{ name: string; country?: string; latitude: number; longitude: number }>;
        };
        const place = geoData.results?.[0];
        if (!place) {
          res.status(404).json({ error: `Could not locate city "${city}".` });
          return;
        }
        const wxUrl = `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code&timezone=auto`;
        const wxRes = await fetch(wxUrl, { signal: timeout() });
        if (!wxRes.ok) {
          res.status(wxRes.status).json({ error: 'Weather service unavailable.' });
          return;
        }
        const wx = (await wxRes.json()) as {
          current?: {
            time?: string;
            temperature_2m?: number;
            relative_humidity_2m?: number;
            wind_speed_10m?: number;
          };
          timezone?: string;
        };
        const temp = wx.current?.temperature_2m;
        const hum = wx.current?.relative_humidity_2m;
        const wind = wx.current?.wind_speed_10m;
        res.json({
          ok: true,
          connectorId,
          query: city,
          summary: `${place.name}, ${place.country ?? ''}: ${temp}°C, humidity ${hum}%, wind ${wind} km/h.`,
          data: {
            location: `${place.name}${place.country ? `, ${place.country}` : ''}`,
            latitude: place.latitude,
            longitude: place.longitude,
            timezone: wx.timezone ?? 'UTC',
            temperatureC: temp,
            humidityPct: hum,
            windKmh: wind,
            observedAt: wx.current?.time ?? '',
          },
        });
        return;
      }

      if (connectorId === 'hacker_news') {
        const limit = Math.min(10, Math.max(1, Number.parseInt(rawInput || '5', 10) || 5));
        const idsRes = await fetch('https://hacker-news.firebaseio.com/v0/topstories.json', {
          signal: timeout(),
        });
        if (!idsRes.ok) {
          res.status(idsRes.status).json({ error: 'Hacker News API unavailable.' });
          return;
        }
        const ids = ((await idsRes.json()) as number[]).slice(0, limit);
        const stories = await Promise.all(
          ids.map(async (id) => {
            const sr = await fetch(`https://hacker-news.firebaseio.com/v0/item/${id}.json`, {
              signal: timeout(),
            });
            if (!sr.ok) return null;
            return (await sr.json()) as {
              id: number;
              title?: string;
              url?: string;
              score?: number;
              by?: string;
            };
          })
        );
        const items = stories
          .filter((s): s is NonNullable<typeof s> => Boolean(s && s.title))
          .map((s) => ({
            name: s.title!,
            url: s.url || `https://news.ycombinator.com/item?id=${s.id}`,
            score: s.score ?? 0,
            by: s.by ?? 'unknown',
          }));
        res.json({ ok: true, connectorId, query: `Top ${limit}`, items, summary: `Fetched ${items.length} top Hacker News stories.` });
        return;
      }

      if (connectorId === 'dictionary_lookup') {
        const word = (rawInput || 'synthesis').split(/\s+/)[0].replace(/[^a-zA-Z-]/g, '');
        if (!word) {
          res.status(400).json({ error: 'Enter a valid single English word.' });
          return;
        }
        const r = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`, {
          signal: timeout(),
        });
        if (!r.ok) {
          res.status(404).json({ error: `No definition found for "${word}".` });
          return;
        }
        const list = (await r.json()) as Array<{
          word: string;
          phonetic?: string;
          meanings?: Array<{ partOfSpeech: string; definitions: Array<{ definition: string; example?: string }> }>;
        }>;
        const entry = list[0];
        const firstMeaning = entry?.meanings?.[0];
        const firstDef = firstMeaning?.definitions?.[0]?.definition ?? '';
        res.json({
          ok: true,
          connectorId,
          query: word,
          summary: `${entry?.word ?? word} (${firstMeaning?.partOfSpeech ?? 'term'}): ${firstDef}`,
          data: {
            word: entry?.word ?? word,
            phonetic: entry?.phonetic ?? '',
            meanings: (entry?.meanings ?? []).slice(0, 3).map((m) => ({
              partOfSpeech: m.partOfSpeech,
              definitions: m.definitions.slice(0, 2),
            })),
          },
        });
        return;
      }

      if (connectorId === 'rest_countries') {
        const country = rawInput || 'Sri Lanka';
        const r = await fetch(
          `https://restcountries.com/v3.1/name/${encodeURIComponent(country)}?fields=name,capital,population,region,subregion,languages,currencies,cca2`,
          { signal: timeout() }
        );
        if (!r.ok) {
          res.status(404).json({ error: `Country "${country}" not found.` });
          return;
        }
        const list = (await r.json()) as Array<{
          name?: { common?: string; official?: string };
          capital?: string[];
          population?: number;
          region?: string;
          subregion?: string;
          languages?: Record<string, string>;
          currencies?: Record<string, { name?: string; symbol?: string }>;
          cca2?: string;
        }>;
        const c = list[0];
        const currencies = Object.entries(c?.currencies ?? {})
          .map(([code, info]) => `${code} (${info.name ?? ''})`)
          .join(', ');
        res.json({
          ok: true,
          connectorId,
          query: country,
          summary: `${c?.name?.common ?? country} — Capital: ${c?.capital?.[0] ?? 'N/A'}, Population: ${(c?.population ?? 0).toLocaleString()}, Region: ${c?.region ?? 'N/A'}.`,
          data: {
            name: c?.name?.common ?? country,
            officialName: c?.name?.official ?? '',
            capital: c?.capital?.[0] ?? 'N/A',
            population: c?.population ?? 0,
            region: c?.region ?? '',
            subregion: c?.subregion ?? '',
            languages: Object.values(c?.languages ?? {}).join(', '),
            currencies,
            code: c?.cca2 ?? '',
          },
        });
        return;
      }

      res.status(400).json({ error: 'Unknown connector ID. Select a supported live connector.' });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Connector request failed.';
      res.status(424).json({ error: message });
    }
  });

  app.post('/api/agent/run', agentRateLimit, async (req, res) => {
    const reqStart = Date.now();
    metrics.requestsTotal += 1;
    try {
      const {
        mode = 'built-in',
        messages = [],
        systemPrompt = '',
        enableWebSearch = true,
        customEndpoint,
      } = req.body ?? {};

      if (!Array.isArray(messages) || messages.length === 0) {
        metrics.errorsTotal += 1;
        res.status(400).json({ error: 'Please include at least one user message.' });
        return;
      }

      const lastUser = [...messages].reverse().find((m: IncomingMessage) => m?.role === 'user');
      if (lastUser && typeof lastUser.content === 'string') {
        const safety = inspectUserInput(lastUser.content);
        if (safety.blocked) {
          metrics.safetyBlockedTotal += 1;
          console.warn(
            JSON.stringify({
              level: 'warn',
              event: 'safety_blocked',
              riskScore: safety.riskScore,
              codes: safety.findings.map((f) => f.code),
            })
          );
          res.status(400).json({
            error: 'Request blocked by prompt-injection safety guard.',
            safetyFindings: safety.findings,
          });
          return;
        }
      }

      const proxySafeStatus = (status: number): number =>
        status === 502 || status === 503 || status === 504 ? 424 : status;

      const sanitizeRelayHeaders = (headersInput: unknown): Record<string, string> => {
        const out: Record<string, string> = { 'Content-Type': 'application/json' };
        if (headersInput && typeof headersInput === 'object') {
          for (const [k, v] of Object.entries(headersInput as Record<string, unknown>)) {
            const lower = k.toLowerCase();
            if (
              typeof v === 'string' &&
              lower !== 'host' &&
              lower !== 'content-length' &&
              lower !== 'connection'
            ) {
              out[k] = v;
            }
          }
        }
        return out;
      };

      const assertPublicDnsHost = async (targetUrlStr: string): Promise<string | null> => {
        try {
          const hostname = new URL(targetUrlStr).hostname;
          if (net.isIP(hostname)) {
            return isIpPrivateOrLocal(hostname)
              ? 'Private or local IP addresses cannot be relayed through the server.'
              : null;
          }
          const records = await dns.lookup(hostname, { all: true });
          if (records.length === 0) return `Could not resolve hostname "${hostname}".`;
          if (records.some((r) => isIpPrivateOrLocal(r.address))) {
            return 'Target hostname resolves to a private or local network address.';
          }
          return null;
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'DNS lookup failed';
          return `Could not resolve endpoint host: ${msg}`;
        }
      };

      if (mode === 'custom-relay') {
        const baseUrl = String(customEndpoint?.baseUrl ?? '');
        const modelName = String(customEndpoint?.modelName ?? '').trim();

        const validation = validateExternalEndpointUrl(baseUrl);
        if (!validation.valid || !validation.normalizedUrl) {
          res.status(400).json({ error: validation.error || 'Invalid model endpoint URL.' });
          return;
        }
        if (!modelName) {
          res.status(400).json({ error: 'Please enter a model name for your custom endpoint.' });
          return;
        }

        const targetUrl = buildChatCompletionsUrl(validation.normalizedUrl);
        const dnsErr = await assertPublicDnsHost(targetUrl);
        if (dnsErr) {
          res.status(400).json({ error: dnsErr });
          return;
        }

        const safeHeaders = sanitizeRelayHeaders(customEndpoint?.headers);

        const payloadMessages = [
          ...(systemPrompt ? [{ role: 'system', content: String(systemPrompt) }] : []),
          ...messages.map((m: IncomingMessage) => {
            const imgs = Array.isArray(m.images) ? m.images : [];
            if (imgs.length > 0 && m.role === 'user') {
              return {
                role: 'user',
                content: [
                  { type: 'text', text: String(m.content ?? '') },
                  ...imgs
                    .filter((img) => typeof img?.dataUrl === 'string' && img.dataUrl.startsWith('data:image/'))
                    .map((img) => ({
                      type: 'image_url',
                      image_url: { url: img.dataUrl },
                    })),
                ],
              };
            }
            return {
              role: m.role === 'assistant' ? 'assistant' : 'user',
              content: String(m.content ?? ''),
            };
          }),
        ];

        const upstream = await fetch(targetUrl, {
          method: 'POST',
          headers: safeHeaders,
          redirect: 'manual',
          body: JSON.stringify({
            model: modelName,
            messages: payloadMessages,
            temperature: 0.4,
          }),
          signal: AbortSignal.timeout(90_000),
        });

        if (upstream.status >= 300 && upstream.status < 400) {
          res.status(424).json({
            error: `Custom endpoint redirected (${upstream.status}). Update your Base URL to the final URL directly.`,
          });
          return;
        }

        const rawBody = await upstream.text();
        if (!upstream.ok) {
          res.status(proxySafeStatus(upstream.status)).json({
            error: extractUpstreamErrorMessage(rawBody, upstream.status),
          });
          return;
        }

        let parsed: Record<string, unknown>;
        try {
          parsed = JSON.parse(rawBody) as Record<string, unknown>;
        } catch {
          res.status(424).json({
            error: 'Custom model endpoint did not return valid JSON.',
          });
          return;
        }

        const text = extractAssistantText(parsed);
        if (!text) {
          res.status(424).json({
            error: 'Custom model endpoint returned an empty response.',
          });
          return;
        }

        res.json({
          text,
          citations: [],
          provider: 'custom-relay',
          model: modelName,
        });
        return;
      }

      // Default: Built-in server-side Gemini Interactions API engine
      if (!process.env.GEMINI_API_KEY) {
        res.status(424).json({
          error:
            'The built-in engine key is not configured yet. Add it in Settings > Secrets, or switch to a Custom Model Endpoint.',
        });
        return;
      }

      const conversationSteps = messages.map((m: IncomingMessage) => {
        const blocks: Array<
          | { type: 'text'; text: string }
          | { type: 'image'; mime_type: string; data: string }
        > = [];
        if (m.role !== 'assistant' && Array.isArray(m.images)) {
          for (const img of m.images) {
            if (typeof img?.dataUrl !== 'string') continue;
            const parsed = extractBase64Parts(img.dataUrl);
            if (parsed && parsed.mimeType.startsWith('image/')) {
              blocks.push({
                type: 'image',
                mime_type: parsed.mimeType,
                data: parsed.base64,
              });
            }
          }
        }
        blocks.push({ type: 'text', text: String(m.content ?? '') });
        return {
          type: m.role === 'assistant' ? ('model_output' as const) : ('user_input' as const),
          content: blocks,
        };
      });

      const tools = enableWebSearch
        ? [{ type: 'google_search' as const }, { type: 'url_context' as const }]
        : undefined;

      const singleMsgHasImages =
        messages.length === 1 && Array.isArray(messages[0].images) && messages[0].images.length > 0;

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input:
          conversationSteps.length === 1 && !singleMsgHasImages
            ? String(messages[0].content ?? '')
            : conversationSteps,
        system_instruction: String(systemPrompt || ''),
        tools,
        store: false,
      });

      const text = interaction.output_text ?? '';
      const citations: Citation[] = [];
      const seenUrls = new Set<string>();

      for (const step of interaction.steps ?? []) {
        if (step.type === 'model_output') {
          for (const block of step.content ?? []) {
            if (block.type === 'text') {
              for (const ann of block.annotations ?? []) {
                if (ann.type === 'url_citation' && ann.url && !seenUrls.has(ann.url)) {
                  seenUrls.add(ann.url);
                  citations.push({
                    url: ann.url,
                    title: ann.title || ann.url,
                  });
                }
              }
            }
          }
        }
      }

      const latencyMs = Date.now() - reqStart;
      metrics.latencyMsSum += latencyMs;
      console.log(
        JSON.stringify({
          level: 'info',
          event: 'agent_run_ok',
          provider: 'built-in',
          latencyMs,
          citationCount: citations.length,
        })
      );

      res.json({
        text: text || 'Task finished with no text output.',
        citations,
        provider: 'built-in',
        model: 'gemini-helium',
        latencyMs,
      });
    } catch (err: unknown) {
      metrics.errorsTotal += 1;
      metrics.latencyMsSum += Date.now() - reqStart;
      const msg = err instanceof Error ? err.message : 'Unexpected server error.';
      console.error(
        JSON.stringify({
          level: 'error',
          event: 'agent_run_error',
          latencyMs: Date.now() - reqStart,
        })
      );
      if (/API_KEY_INVALID|PERMISSION_DENIED/i.test(msg)) {
        res.status(401).json({
          error:
            'The built-in engine key is missing or invalid. Please check it in Settings > Secrets.',
        });
        return;
      }
      if (/RESOURCE_EXHAUSTED|429/i.test(msg)) {
        res.status(429).json({
          error:
            'Rate limit or quota reached for the built-in engine. Try again shortly or connect a custom model endpoint.',
        });
        return;
      }
      res.status(500).json({ error: msg });
    }
  });

  const mapUpstreamStatus = (status: number): number =>
    status === 502 || status === 503 || status === 504 ? 424 : status;

  const verifyPublicHost = async (targetUrlStr: string): Promise<string | null> => {
    try {
      const hostname = new URL(targetUrlStr).hostname;
      if (net.isIP(hostname)) {
        return isIpPrivateOrLocal(hostname)
          ? 'Private or local IP addresses cannot be relayed through the server.'
          : null;
      }
      const records = await dns.lookup(hostname, { all: true });
      if (records.length === 0) return `Could not resolve hostname "${hostname}".`;
      if (records.some((r) => isIpPrivateOrLocal(r.address))) {
        return 'Target hostname resolves to a private or local network address.';
      }
      return null;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'DNS lookup failed';
      return `Could not resolve endpoint host: ${msg}`;
    }
  };

  const buildSafeForwardHeaders = (headers: unknown): Record<string, string> => {
    const safeHeaders: Record<string, string> = {};
    if (headers && typeof headers === 'object') {
      for (const [k, v] of Object.entries(headers as Record<string, unknown>)) {
        const lower = k.toLowerCase();
        if (
          typeof v === 'string' &&
          v.trim() &&
          lower !== 'host' &&
          lower !== 'content-length' &&
          lower !== 'connection'
        ) {
          safeHeaders[k] = v;
        }
      }
    }
    return safeHeaders;
  };

  app.post('/api/agent/list-models', agentRateLimit, async (req, res) => {
    try {
      const { baseUrl = '', headers = {} } = req.body ?? {};
      const validation = validateExternalEndpointUrl(String(baseUrl));
      if (!validation.valid || !validation.normalizedUrl) {
        res.status(400).json({ ok: false, error: validation.error });
        return;
      }

      const primaryUrl = buildModelsListUrl(validation.normalizedUrl);
      const fallbackUrl = buildFallbackModelsListUrl(validation.normalizedUrl);
      const dnsErr = await verifyPublicHost(primaryUrl);
      if (dnsErr) {
        res.status(400).json({ ok: false, error: dnsErr });
        return;
      }

      const safeHeaders = buildSafeForwardHeaders(headers);
      const candidateUrls = fallbackUrl ? [primaryUrl, fallbackUrl] : [primaryUrl];
      let lastStatus = 0;
      let lastBody = '';
      let usedUrl = primaryUrl;

      for (const candidate of candidateUrls) {
        usedUrl = candidate;
        const upstream = await fetch(candidate, {
          method: 'GET',
          headers: safeHeaders,
          redirect: 'manual',
          signal: AbortSignal.timeout(15_000),
        });

        if (upstream.status >= 300 && upstream.status < 400) {
          res.status(424).json({
            ok: false,
            error: `Endpoint redirected (${upstream.status}). Update your Base URL to the final URL directly.`,
          });
          return;
        }

        const rawBody = await upstream.text();
        lastStatus = upstream.status;
        lastBody = rawBody;

        if (upstream.ok) {
          let parsed: unknown;
          try {
            parsed = JSON.parse(rawBody);
          } catch {
            res.status(424).json({
              ok: false,
              error: 'Endpoint did not return valid JSON for its model list.',
            });
            return;
          }
          const models = extractModelIds(parsed);
          res.json({
            ok: true,
            models,
            sourceUrl: usedUrl,
            message:
              models.length > 0
                ? `Loaded ${models.length} model${models.length === 1 ? '' : 's'} from provider.`
                : 'Connected, but this endpoint returned an empty model list. Type your Model ID manually.',
          });
          return;
        }

        // Retry fallback URL only when the provider returned 404.
        if (upstream.status !== 404) break;
      }

      res.status(mapUpstreamStatus(lastStatus || 424)).json({
        ok: false,
        error: extractUpstreamErrorMessage(lastBody, lastStatus || 424),
        sourceUrl: usedUrl,
      });
    } catch (err: unknown) {
      res.status(424).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to fetch models from endpoint.',
      });
    }
  });

  app.post('/api/agent/test-endpoint', agentRateLimit, async (req, res) => {
    try {
      const { baseUrl = '', modelName = '', headers = {} } = req.body ?? {};
      const validation = validateExternalEndpointUrl(String(baseUrl));
      if (!validation.valid || !validation.normalizedUrl) {
        res.status(400).json({ ok: false, error: validation.error });
        return;
      }
      const targetUrl = buildChatCompletionsUrl(validation.normalizedUrl);
      const dnsErr = await verifyPublicHost(targetUrl);
      if (dnsErr) {
        res.status(400).json({ ok: false, error: dnsErr });
        return;
      }

      const safeHeaders = {
        'Content-Type': 'application/json',
        ...buildSafeForwardHeaders(headers),
      };
      const resolvedModel = String(modelName || 'default').trim();

      const attemptTest = async (extraPayload: Record<string, unknown>) =>
        fetch(targetUrl, {
          method: 'POST',
          headers: safeHeaders,
          redirect: 'manual',
          body: JSON.stringify({
            model: resolvedModel,
            messages: [{ role: 'user', content: 'Reply with OK.' }],
            ...extraPayload,
          }),
          signal: AbortSignal.timeout(15_000),
        });

      let upstream = await attemptTest({ max_tokens: 16 });
      if (upstream.status >= 300 && upstream.status < 400) {
        res.status(424).json({
          ok: false,
          error: `Endpoint redirected (${upstream.status}). Update your Base URL to the final URL directly.`,
        });
        return;
      }

      let bodyText = await upstream.text();

      // Reasoning/newer models (o1, o3, gpt-5*) reject `max_tokens` and expect `max_completion_tokens`.
      if (
        !upstream.ok &&
        upstream.status === 400 &&
        /max_completion_tokens|unsupported.*max_tokens/i.test(bodyText)
      ) {
        upstream = await attemptTest({ max_completion_tokens: 64 });
        bodyText = await upstream.text();
      }

      if (!upstream.ok) {
        res.status(mapUpstreamStatus(upstream.status)).json({
          ok: false,
          error: extractUpstreamErrorMessage(bodyText, upstream.status),
          resolvedUrl: targetUrl,
        });
        return;
      }

      res.json({
        ok: true,
        message: `Connected successfully to ${resolvedModel}.`,
        resolvedUrl: targetUrl,
      });
    } catch (err: unknown) {
      res.status(424).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to reach custom endpoint.',
      });
    }
  });

  // -------------------------------------------------------------------------
  // Sandbox Routes: Server-side QuickJS Wasm + Optional E2B Cloud Status
  // -------------------------------------------------------------------------
  app.get('/api/sandbox/e2b/status', (_req, res) => {
    res.json({
      provider: 'e2b-dev/e2b',
      repoUrl: 'https://github.com/e2b-dev/e2b',
      configured: Boolean(process.env.E2B_API_KEY?.trim()),
      envVar: 'E2B_API_KEY',
      note: process.env.E2B_API_KEY?.trim()
        ? 'E2B_API_KEY is detected on the server.'
        : 'Add E2B_API_KEY in Settings > Secrets to enable remote Firecracker microVMs. Built-in QuickJS Wasm, Pyodide Python Wasm, and HTML sandboxes already work with zero keys.',
    });
  });

  app.post('/api/sandbox/run-js', sandboxRateLimit, async (req, res) => {
    const body = req.body as {
      code?: unknown;
      timeoutMs?: unknown;
      memoryLimitMb?: unknown;
      files?: unknown;
    };
    const code = typeof body?.code === 'string' ? body.code : '';
    if (!code.trim()) {
      res.status(400).json({ ok: false, error: 'Code is required.' });
      return;
    }
    if (code.length > 50_000) {
      res.status(400).json({ ok: false, error: 'Server sandbox code limit is 50,000 characters.' });
      return;
    }
    const filesInput =
      body?.files && typeof body.files === 'object' && !Array.isArray(body.files)
        ? (body.files as Record<string, string>)
        : {};
    try {
      const result = await runQuickJsSandbox(code, {
        timeoutMs: typeof body.timeoutMs === 'number' ? Math.min(body.timeoutMs, 3000) : 2000,
        memoryLimitMb: typeof body.memoryLimitMb === 'number' ? Math.min(body.memoryLimitMb, 32) : 32,
        files: filesInput,
      });
      res.json(result);
    } catch (err) {
      res.status(500).json({
        ok: false,
        runtime: 'quickjs',
        logs: [],
        returnValue: 'undefined',
        durationMs: 0,
        files: {},
        changedFiles: [],
        truncatedLogs: false,
        error: err instanceof Error ? err.message : 'QuickJS Wasm server execution failed.',
      });
    }
  });

  // -------------------------------------------------------------------------
  // Public APIs Catalog (live public-apis/public-apis) & Safe GET Web Proxy
  // -------------------------------------------------------------------------
  let publicApisCache: {
    fetchedAt: string;
    expiresAt: number;
    categories: string[];
    entries: PublicApiEntry[];
  } | null = null;

  app.get('/api/public-apis/catalog', async (_req, res) => {
    const now = Date.now();
    if (publicApisCache && publicApisCache.expiresAt > now) {
      res.json({
        ok: true,
        source: 'github:public-apis/public-apis',
        cached: true,
        fetchedAt: publicApisCache.fetchedAt,
        totalCount: publicApisCache.entries.length,
        categories: publicApisCache.categories,
        entries: publicApisCache.entries,
      });
      return;
    }
    try {
      const upstream = await fetch(PUBLIC_APIS_SOURCE_URL, {
        headers: { 'User-Agent': 'Atelier-Agent-Public-APIs-Explorer/1.0' },
        signal: AbortSignal.timeout(10_000),
      });
      if (!upstream.ok) {
        res.status(424).json({
          ok: false,
          error: `GitHub returned HTTP ${upstream.status} while loading public-apis catalog.`,
        });
        return;
      }
      const markdown = await upstream.text();
      const parsed = parsePublicApisReadme(markdown);
      const fetchedAt = new Date().toISOString();
      publicApisCache = {
        fetchedAt,
        expiresAt: now + 60 * 60 * 1000, // 1 hour cache
        categories: parsed.categories,
        entries: parsed.entries,
      };
      res.json({
        ok: true,
        source: 'github:public-apis/public-apis',
        cached: false,
        fetchedAt,
        totalCount: parsed.entries.length,
        categories: parsed.categories,
        entries: parsed.entries,
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error:
          err instanceof Error
            ? `Could not fetch live public-apis catalog: ${err.message}`
            : 'Unable to fetch live public-apis catalog.',
      });
    }
  });

  app.post('/api/public-apis/proxy', proxyRateLimit, async (req, res) => {
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    const check = validateExternalEndpointUrl(rawUrl);
    if (!check.valid || !check.normalizedUrl) {
      res.status(400).json({ ok: false, error: check.error || 'Invalid public URL.' });
      return;
    }

    const start = Date.now();
    const MAX_BYTES = 64 * 1024;
    let currentUrl = check.normalizedUrl;

    try {
      let upstream: Response | null = null;
      // Manually follow up to 2 redirects, re-validating every hop against SSRF rules.
      for (let hop = 0; hop < 3; hop++) {
        upstream = await fetch(currentUrl, {
          method: 'GET',
          redirect: 'manual',
          headers: {
            Accept: 'application/json, text/plain, text/html;q=0.8, */*;q=0.5',
            'User-Agent': 'Atelier-Agent-Public-API-Tester/1.0',
          },
          signal: AbortSignal.timeout(8_000),
        });
        const loc = upstream.headers.get('location');
        if (
          upstream.status >= 300 &&
          upstream.status < 400 &&
          loc
        ) {
          const nextResolved = new URL(loc, currentUrl).toString();
          const hopCheck = validateExternalEndpointUrl(nextResolved);
          if (!hopCheck.valid || !hopCheck.normalizedUrl) {
            res.status(400).json({
              ok: false,
              error: 'Redirect target was blocked for safety (non-public host).',
            });
            return;
          }
          currentUrl = hopCheck.normalizedUrl;
          continue;
        }
        break;
      }

      if (!upstream) {
        res.status(500).json({ ok: false, error: 'No response received.' });
        return;
      }

      const contentType = upstream.headers.get('content-type') || 'text/plain';
      const reader = upstream.body?.getReader();
      let received = 0;
      let truncated = false;
      const chunks: Uint8Array[] = [];
      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (received + value.byteLength > MAX_BYTES) {
            chunks.push(value.subarray(0, MAX_BYTES - received));
            truncated = true;
            await reader.cancel().catch(() => {});
            break;
          }
          chunks.push(value);
          received += value.byteLength;
        }
      }

      const combined = Buffer.concat(chunks).toString('utf8');
      res.json({
        ok: upstream.ok,
        status: upstream.status,
        statusText: upstream.statusText,
        contentType,
        finalUrl: currentUrl,
        durationMs: Date.now() - start,
        sizeBytes: received,
        truncated,
        body: combined,
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to reach public API URL.',
        durationMs: Date.now() - start,
      });
    }
  });

  // -------------------------------------------------------------------------
  // Agent Browser: SSRF- & DNS-Guarded Page Snapshot Fetch + Live Web Search
  // -------------------------------------------------------------------------
  const browserRateLimit = makeRateLimitMiddleware('Agent Browser', 30);

  async function verifyPublicBrowserUrl(rawUrl: string): Promise<{
    valid: boolean;
    normalizedUrl?: string;
    error?: string;
  }> {
    const check = validateExternalEndpointUrl(rawUrl);
    if (!check.valid || !check.normalizedUrl) {
      const msg = check.error || '';
      return {
        valid: false,
        error: /local or private/i.test(msg)
          ? 'Local or private network addresses cannot be opened in the Agent Browser.'
          : msg || 'Only public http:// and https:// websites can be opened.',
      };
    }
    try {
      const parsed = new URL(check.normalizedUrl);
      const hostname = parsed.hostname.replace(/^\[|\]$/g, '');
      if (net.isIP(hostname) !== 0) {
        if (isIpPrivateOrLocal(hostname)) {
          return { valid: false, error: 'Local or private network addresses are blocked.' };
        }
        return check;
      }
      const resolved = await dns.lookup(hostname, { all: true });
      if (!resolved.length) {
        return { valid: false, error: `Could not resolve hostname "${hostname}".` };
      }
      if (resolved.some((entry) => isIpPrivateOrLocal(entry.address))) {
        return {
          valid: false,
          error: 'This domain resolves to a private or local address and was blocked for safety.',
        };
      }
      return check;
    } catch {
      return { valid: false, error: 'Could not reach or resolve this website hostname.' };
    }
  }

  async function fetchBrowserSnapshot(
    rawUrl: string,
    externalSignal?: AbortSignal
  ): Promise<
    | { ok: true; snapshot: ReturnType<typeof extractAgentPageSnapshot> }
    | { ok: false; status: number; error: string }
  > {
    const initialCheck = await verifyPublicBrowserUrl(rawUrl);
    if (!initialCheck.valid || !initialCheck.normalizedUrl) {
      return {
        ok: false,
        status: 400,
        error: initialCheck.error || 'Invalid website URL.',
      };
    }

    const start = Date.now();
    const MAX_BYTES = 512 * 1024;
    let currentUrl = initialCheck.normalizedUrl;

    try {
      let upstream: Response | null = null;
      for (let hop = 0; hop < 4; hop++) {
        const timeoutSignal = AbortSignal.timeout(10_000);
        const combinedSignal = externalSignal
          ? AbortSignal.any([timeoutSignal, externalSignal])
          : timeoutSignal;

        upstream = await fetch(currentUrl, {
          method: 'GET',
          redirect: 'manual',
          headers: {
            Accept:
              'text/html, application/xhtml+xml, application/json;q=0.9, text/plain;q=0.9, application/xml;q=0.8, */*;q=0.5',
            'Accept-Language': 'en-US,en;q=0.9',
            'User-Agent':
              'Mozilla/5.0 (compatible; AtelierAgentBrowser/1.0; +https://example.invalid/agent-browser)',
          },
          signal: combinedSignal,
        });
        const location = upstream.headers.get('location');
        if (upstream.status >= 300 && upstream.status < 400 && location) {
          let nextResolved: string;
          try {
            nextResolved = new URL(location, currentUrl).toString();
          } catch {
            return { ok: false, status: 400, error: 'Website returned an invalid redirect URL.' };
          }
          const hopCheck = await verifyPublicBrowserUrl(nextResolved);
          if (!hopCheck.valid || !hopCheck.normalizedUrl) {
            return {
              ok: false,
              status: 400,
              error: 'Redirect target was blocked because it is not a safe public website.',
            };
          }
          currentUrl = hopCheck.normalizedUrl;
          continue;
        }
        break;
      }

      if (!upstream) {
        return { ok: false, status: 424, error: 'No response received from website.' };
      }

      const contentType = upstream.headers.get('content-type') || 'text/html';
      const isTextLike =
        /^(text\/|application\/(json|xml|xhtml\+xml|rss\+xml|atom\+xml|javascript|x-www-form-urlencoded))/i.test(
          contentType.trim()
        ) || !contentType;
      if (!isTextLike) {
        return {
          ok: false,
          status: 415,
          error: `This URL returned binary content (${contentType.split(';')[0]}), which cannot be read as a web page.`,
        };
      }

      const reader = upstream.body?.getReader();
      let received = 0;
      let truncated = false;
      const chunks: Uint8Array[] = [];
      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (received + value.byteLength > MAX_BYTES) {
            chunks.push(value.subarray(0, MAX_BYTES - received));
            truncated = true;
            await reader.cancel().catch(() => {});
            break;
          }
          chunks.push(value);
          received += value.byteLength;
        }
      }

      const rawBody = Buffer.concat(chunks).toString('utf8');
      const snapshot = extractAgentPageSnapshot({
        url: initialCheck.normalizedUrl,
        finalUrl: currentUrl,
        status: upstream.status,
        contentType,
        rawBody,
        rawBytes: received,
        fetchTimeMs: Date.now() - start,
        truncated,
      });

      return { ok: true, snapshot };
    } catch (err) {
      return {
        ok: false,
        status: 424,
        error:
          err instanceof Error
            ? `Could not load website: ${err.message}`
            : 'Unable to reach that website right now.',
      };
    }
  }

  app.post('/api/browser/fetch', browserRateLimit, async (req, res) => {
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    const result = await fetchBrowserSnapshot(rawUrl);
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }
    res.json({ ok: true, snapshot: result.snapshot });
  });

  // Real-time Server-Sent Events stream for live page monitoring and line-level diff updates.
  app.get('/api/browser/stream', browserRateLimit, async (req, res) => {
    const rawUrl = typeof req.query?.url === 'string' ? req.query.url.trim() : '';
    const rawInterval = Number(req.query?.intervalSec);
    const intervalSec = Number.isFinite(rawInterval)
      ? Math.min(120, Math.max(5, Math.round(rawInterval)))
      : 10;

    const initialCheck = await verifyPublicBrowserUrl(rawUrl);
    if (!initialCheck.valid || !initialCheck.normalizedUrl) {
      res.status(400).json({ ok: false, error: initialCheck.error || 'Invalid website URL.' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const abortController = new AbortController();
    let closed = false;
    let seq = 0;
    let lastMarkdown: string | null = null;
    let timer: ReturnType<typeof setInterval> | null = null;
    let maxSessionTimer: ReturnType<typeof setTimeout> | null = null;

    const sendEvent = (event: string, data: Record<string, unknown>) => {
      if (closed) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    const cleanup = () => {
      if (closed) return;
      closed = true;
      abortController.abort();
      if (timer) clearInterval(timer);
      if (maxSessionTimer) clearTimeout(maxSessionTimer);
      res.end();
    };

    req.on('close', cleanup);

    const runCheck = async () => {
      if (closed) return;
      seq += 1;
      const checkAt = new Date().toISOString();
      const result = await fetchBrowserSnapshot(initialCheck.normalizedUrl!, abortController.signal);
      if (closed) return;

      if (!result.ok) {
        sendEvent('stream_error', { seq, at: checkAt, error: result.error });
        return;
      }

      const snap = result.snapshot;
      if (lastMarkdown === null) {
        lastMarkdown = snap.markdown;
        sendEvent('snapshot', {
          seq,
          at: checkAt,
          changed: false,
          initial: true,
          diff: null,
          snapshot: snap,
        });
        return;
      }

      const diff = computeSnapshotDiff(lastMarkdown, snap.markdown);
      if (diff.changed) {
        lastMarkdown = snap.markdown;
        sendEvent('snapshot', {
          seq,
          at: checkAt,
          changed: true,
          initial: false,
          diff,
          snapshot: snap,
        });
      } else {
        sendEvent('heartbeat', {
          seq,
          at: checkAt,
          fetchTimeMs: snap.fetchTimeMs,
          status: snap.status,
          summary: 'No changes detected',
        });
      }
    };

    await runCheck();
    if (!closed) {
      timer = setInterval(() => {
        void runCheck();
      }, intervalSec * 1000);
      // Bounded 5-minute live session window to prevent dangling connections.
      maxSessionTimer = setTimeout(() => {
        sendEvent('done', { seq, reason: 'Live session paused after 5 minutes. Click Go Live to resume.' });
        cleanup();
      }, 5 * 60 * 1000);
    }
  });

  app.post('/api/browser/search', browserRateLimit, async (req, res) => {
    const query = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
    if (!query) {
      res.status(400).json({ ok: false, error: 'Enter a search query.' });
      return;
    }
    if (query.length > 300) {
      res.status(400).json({ ok: false, error: 'Search query is too long (max 300 characters).' });
      return;
    }

    const start = Date.now();
    // Primary: live grounded web search via built-in engine (real URL citations only).
    if (process.env.GEMINI_API_KEY) {
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const timeoutPromise = new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error('Search timed out')), 6_000);
        });
        const interaction = await Promise.race([
          ai.interactions.create({
            model: 'gemini-helium',
            input: `Search the web for: "${query}". Provide a concise 2-sentence overview highlighting key facts, and cite the most authoritative sources.`,
            system_instruction:
              'You are a web search engine for an AI agent browser. Be concise, accurate, and grounded strictly in search results.',
            tools: [{ type: 'google_search' as const }],
            store: false,
          }),
          timeoutPromise,
        ]);
        if (timer) clearTimeout(timer);

        const overview = (interaction.output_text ?? '').trim();
        const results: AgentSearchResult[] = [];
        const seen = new Set<string>();
        for (const step of interaction.steps ?? []) {
          if (step.type === 'model_output') {
            for (const block of step.content ?? []) {
              if (block.type === 'text') {
                for (const ann of block.annotations ?? []) {
                  if (
                    ann.type === 'url_citation' &&
                    ann.url &&
                    isSafeHttpUrl(ann.url) &&
                    !seen.has(ann.url)
                  ) {
                    seen.add(ann.url);
                    let sourceHost = ann.url;
                    try {
                      sourceHost = new URL(ann.url).hostname.replace(/^www\./, '');
                    } catch {
                      // keep raw
                    }
                    results.push({
                      title: (ann.title || sourceHost).slice(0, 140),
                      url: ann.url,
                      snippet: overview ? overview.slice(0, 180) : `Source from ${sourceHost}`,
                      source: sourceHost,
                    });
                  }
                }
              }
            }
          }
        }

        if (results.length > 0) {
          res.json({
            ok: true,
            provider: 'live-web',
            query,
            overview,
            durationMs: Date.now() - start,
            results: results.slice(0, 10),
          });
          return;
        }
      } catch {
        if (timer) clearTimeout(timer);
        // Fall through cleanly to live Wikipedia OpenSearch fallback below.
      }
    }

    // Fallback: live public Wikipedia OpenSearch API (keyless, fast, HTTPS).
    try {
      const wikiUrl = `https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(query)}&limit=8&namespace=0&format=json`;
      const upstream = await fetch(wikiUrl, {
        headers: { 'User-Agent': 'AtelierAgentBrowser/1.0' },
        signal: AbortSignal.timeout(8_000),
      });
      if (!upstream.ok) {
        res.status(424).json({ ok: false, error: 'Live web search is temporarily unavailable.' });
        return;
      }
      const data = (await upstream.json()) as [string, string[], string[], string[]];
      const titles = Array.isArray(data?.[1]) ? data[1] : [];
      const descs = Array.isArray(data?.[2]) ? data[2] : [];
      const urls = Array.isArray(data?.[3]) ? data[3] : [];
      const results: AgentSearchResult[] = [];
      for (let i = 0; i < titles.length; i++) {
        const u = urls[i];
        if (typeof u === 'string' && isSafeHttpUrl(u)) {
          results.push({
            title: titles[i],
            url: u,
            snippet: descs[i] || `Wikipedia article for ${titles[i]}`,
            source: 'en.wikipedia.org',
          });
        }
      }

      // OpenSearch only matches title prefixes; fall back to full-text search when empty.
      if (results.length === 0) {
        const fullTextUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&srlimit=8&utf8=&format=json`;
        const ftRes = await fetch(fullTextUrl, {
          headers: { 'User-Agent': 'AtelierAgentBrowser/1.0' },
          signal: AbortSignal.timeout(8_000),
        });
        if (ftRes.ok) {
          const ftData = (await ftRes.json()) as {
            query?: { search?: Array<{ title?: string; snippet?: string }> };
          };
          const hits = Array.isArray(ftData?.query?.search) ? ftData.query.search : [];
          for (const hit of hits) {
            if (!hit?.title) continue;
            const slug = encodeURIComponent(hit.title.replace(/\s+/g, '_'));
            const cleanSnippet = String(hit.snippet ?? '')
              .replace(/<[^>]+>/g, '')
              .replace(/&quot;/g, '"')
              .replace(/&amp;/g, '&')
              .replace(/&#039;/g, "'")
              .trim();
            results.push({
              title: hit.title,
              url: `https://en.wikipedia.org/wiki/${slug}`,
              snippet: cleanSnippet || `Wikipedia article for ${hit.title}`,
              source: 'en.wikipedia.org',
            });
          }
        }
      }

      res.json({
        ok: true,
        provider: 'wikipedia',
        query,
        overview:
          results.length > 0
            ? `Found ${results.length} live Wikipedia results for "${query}". Click any result to open it in Agent Browser.`
            : `No direct Wikipedia matches found for "${query}". Try a website URL or broader keywords.`,
        durationMs: Date.now() - start,
        results,
      });
    } catch (err) {
      res.status(424).json({
        ok: false,
        error:
          err instanceof Error
            ? `Web search failed: ${err.message}`
            : 'Web search failed right now.',
      });
    }
  });

  // -------------------------------------------------------------------------
  // Sculta 3D (Pure-Rust WASM CAD & Polyhedral Modeling Engine for AI Agents)
  // -------------------------------------------------------------------------
  const scultaRateLimit = makeRateLimitMiddleware('Sculta 3D engine', 30);
  const SCULTA_MIME_MAP = {
    glb: 'model/gltf-binary',
    step: 'application/step',
    '3mf': 'model/3mf',
    stl: 'model/stl',
    obj: 'text/plain; charset=utf-8',
    svg: 'image/svg+xml; charset=utf-8',
    png: 'image/png',
  } as const;
  type ScultaFormatKey = keyof typeof SCULTA_MIME_MAP;
  const SCULTA_ALLOWED_VIEWS = new Set(['quad', 'front', 'back', 'right', 'left', 'top', 'iso']);
  const SCULTA_ALLOWED_MODES = new Set(['shaded', 'section', 'wire', 'scale']);

  let cachedScultaSpec: string | null = null;
  app.get('/api/sculta/spec', async (_req, res) => {
    try {
      if (!cachedScultaSpec) {
        cachedScultaSpec = await scultaGetSpec();
      }
      res.json({ ok: true, spec: cachedScultaSpec, engine: 'sculta-3d (Rust WASM)' });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Could not load Sculta specification.',
      });
    }
  });

  app.post('/api/sculta/eval', scultaRateLimit, async (req, res) => {
    const code = typeof req.body?.code === 'string' ? req.body.code : '';
    if (!code.trim()) {
      res.status(400).json({ ok: false, error: 'Sculta-Pipe code is required.' });
      return;
    }
    if (code.length > 40_000) {
      res.status(400).json({ ok: false, error: 'Script is too large (max 40,000 characters).' });
      return;
    }
    const strict = req.body?.strict !== false;
    const scene = Boolean(req.body?.scene);
    const rawView = typeof req.body?.view === 'string' ? req.body.view : 'quad';
    const view = SCULTA_ALLOWED_VIEWS.has(rawView) ? rawView : 'quad';
    const rawMode = typeof req.body?.mode === 'string' ? req.body.mode : 'shaded';
    const mode = SCULTA_ALLOWED_MODES.has(rawMode) ? rawMode : 'shaded';
    const rawSize = Number(req.body?.size);
    const size = Number.isFinite(rawSize) ? Math.min(768, Math.max(256, Math.round(rawSize))) : 512;

    try {
      const obs = await scultaEvalPipe(code, { strict });
      const [pngBytes, svgString] = await Promise.all([
        scultaRenderPng(code, size, { strict, view, mode, scene }),
        scultaDrawSvg(code, { strict, scene }),
      ]);
      const pngDataUrl = `data:image/png;base64,${Buffer.from(pngBytes).toString('base64')}`;
      const svgDataUrl = `data:image/svg+xml;base64,${Buffer.from(svgString, 'utf8').toString('base64')}`;

      res.json({
        ok: true,
        observation: obs,
        view,
        mode,
        pngDataUrl,
        svgDataUrl,
        svgSizeBytes: Buffer.byteLength(svgString, 'utf8'),
        pngSizeBytes: pngBytes.byteLength,
      });
    } catch (err) {
      res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Sculta evaluation failed.',
      });
    }
  });

  app.post('/api/sculta/export', scultaRateLimit, async (req, res) => {
    const code = typeof req.body?.code === 'string' ? req.body.code : '';
    const rawFormat = typeof req.body?.format === 'string' ? req.body.format.toLowerCase() : 'glb';
    const format = (rawFormat === 'stp' ? 'step' : rawFormat) as ScultaFormatKey;
    if (!(format in SCULTA_MIME_MAP)) {
      res.status(400).json({
        ok: false,
        error: 'Unsupported format. Choose glb, step, 3mf, stl, obj, svg, or png.',
      });
      return;
    }
    if (!code.trim() || code.length > 40_000) {
      res.status(400).json({ ok: false, error: 'Provide a valid Sculta-Pipe script (1–40,000 chars).' });
      return;
    }
    const strict = req.body?.strict !== false;
    const scene = Boolean(req.body?.scene);
    const rawFilename =
      typeof req.body?.filename === 'string'
        ? req.body.filename.toLowerCase().replace(/[^a-z0-9-_]/g, '').slice(0, 48)
        : 'sculta-model';
    const filename = `${rawFilename || 'sculta-model'}.${format}`;

    try {
      const mime = SCULTA_MIME_MAP[format];
      if (format === 'svg') {
        const svg = await scultaDrawSvg(code, { strict, scene });
        res.setHeader('Content-Type', mime);
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.send(svg);
        return;
      }
      if (format === 'png') {
        const png = await scultaRenderPng(code, 768, { strict, view: 'quad', scene });
        res.setHeader('Content-Type', mime);
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.send(Buffer.from(png));
        return;
      }
      const bytes = await scultaExportMesh(code, format, { strict, scene });
      res.setHeader('Content-Type', mime);
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.send(Buffer.from(bytes));
    } catch (err) {
      res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : `Failed to export ${format.toUpperCase()}.`,
      });
    }
  });

  // Universal route & tool registry endpoint for live inspection and AI self-discovery.
  app.get('/api/routes', (_req, res) => {
    res.json({
      ok: true,
      clientRoutes: CLIENT_ROUTES,
      apiRoutes: SYSTEM_API_ROUTES,
      tools: AGENT_TOOLS,
      counts: {
        clientRoutes: CLIENT_ROUTES.length,
        apiRoutes: SYSTEM_API_ROUTES.length,
        tools: AGENT_TOOLS.length,
      },
      checkedAt: new Date().toISOString(),
    });
  });

  // Unified allowlisted tool dispatcher enabling any AI model to invoke server routes safely.
  app.post('/api/tools/call', agentRateLimit, async (req, res) => {
    const tool = typeof req.body?.tool === 'string' ? req.body.tool.trim() : '';
    const args =
      req.body?.args && typeof req.body.args === 'object' && !Array.isArray(req.body.args)
        ? (req.body.args as Record<string, unknown>)
        : {};

    if (!tool || !TOOL_NAME_SET.has(tool)) {
      res.status(400).json({ ok: false, error: `Unknown or disallowed tool: ${tool || '(empty)'}` });
      return;
    }

    const base = `http://127.0.0.1:${PORT}`;
    const callInternal = async (
      pathname: string,
      options: { method?: 'GET' | 'POST'; body?: unknown; forwardCookie?: boolean } = {}
    ) => {
      const headers: Record<string, string> = {};
      if (options.body !== undefined) headers['Content-Type'] = 'application/json';
      if (options.forwardCookie && typeof req.headers.cookie === 'string') {
        headers.Cookie = req.headers.cookie;
      }
      const r = await fetch(`${base}${pathname}`, {
        method: options.method ?? 'POST',
        headers,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
        signal: AbortSignal.timeout(20_000),
      });
      const text = await r.text();
      let data: Record<string, unknown> = {};
      try {
        data = JSON.parse(text) as Record<string, unknown>;
      } catch {
        data = { raw: text.slice(0, 2000) };
      }
      return { ok: r.ok, status: r.status, data };
    };

    try {
      switch (tool) {
        case 'web_search': {
          const query = typeof args.query === 'string' ? args.query.trim() : '';
          if (!query) {
            res.status(400).json({ ok: false, error: 'web_search requires args.query.' });
            return;
          }
          const out = await callInternal('/api/browser/search', { body: { query } });
          res.status(out.ok ? 200 : out.status === 502 ? 424 : out.status).json({
            ok: out.ok,
            tool,
            result: out.data,
          });
          return;
        }
        case 'web_browse': {
          const url = typeof args.url === 'string' ? args.url.trim() : '';
          if (!url) {
            res.status(400).json({ ok: false, error: 'web_browse requires args.url.' });
            return;
          }
          const out = await callInternal('/api/browser/fetch', { body: { url } });
          const snap = out.data.snapshot as Record<string, unknown> | undefined;
          res.status(out.ok ? 200 : out.status === 502 ? 424 : out.status).json({
            ok: out.ok,
            tool,
            result: snap
              ? {
                  title: snap.title,
                  finalUrl: snap.finalUrl,
                  markdown: typeof snap.markdown === 'string' ? snap.markdown.slice(0, 5000) : '',
                  elements: Array.isArray(snap.elements) ? snap.elements.slice(0, 20) : [],
                }
              : out.data,
          });
          return;
        }
        case 'api_call': {
          const url = typeof args.url === 'string' ? args.url.trim() : '';
          if (!url) {
            res.status(400).json({ ok: false, error: 'api_call requires args.url.' });
            return;
          }
          const out = await callInternal('/api/public-apis/proxy', { body: { url } });
          res.status(out.ok ? 200 : out.status === 502 ? 424 : out.status).json({
            ok: out.ok && Boolean(out.data.ok),
            tool,
            result: {
              status: out.data.status,
              finalUrl: out.data.finalUrl,
              durationMs: out.data.durationMs,
              body: typeof out.data.body === 'string' ? out.data.body.slice(0, 4000) : undefined,
              error: out.data.error,
            },
          });
          return;
        }
        case 'api_search': {
          const q = typeof args.query === 'string' ? args.query.trim().toLowerCase() : '';
          const cat = typeof args.category === 'string' ? args.category.trim().toLowerCase() : '';
          const noAuthOnly = Boolean(args.noAuthOnly);
          const out = await callInternal('/api/public-apis/catalog', { method: 'GET' });
          const entries = Array.isArray(out.data.entries)
            ? (out.data.entries as Array<Record<string, unknown>>)
            : [];
          const matches = entries
            .filter((e) => {
              const name = String(e.name ?? '').toLowerCase();
              const desc = String(e.description ?? '').toLowerCase();
              const category = String(e.category ?? '').toLowerCase();
              const auth = String(e.auth ?? '');
              if (noAuthOnly && auth !== 'No') return false;
              if (cat && !category.includes(cat)) return false;
              if (q && !name.includes(q) && !desc.includes(q) && !category.includes(q)) return false;
              return true;
            })
            .slice(0, 12);
          res.json({
            ok: out.ok,
            tool,
            result: { totalCatalog: entries.length, matchCount: matches.length, matches },
          });
          return;
        }
        case 'connector_run': {
          const connectorId = typeof args.connectorId === 'string' ? args.connectorId.trim() : '';
          const input = typeof args.input === 'string' ? args.input : '';
          if (!connectorId) {
            res.status(400).json({ ok: false, error: 'connector_run requires args.connectorId.' });
            return;
          }
          const out = await callInternal('/api/connectors/run', { body: { connectorId, input } });
          res.status(out.ok ? 200 : out.status === 502 ? 424 : out.status).json({
            ok: out.ok,
            tool,
            result: out.data,
          });
          return;
        }
        case 'sandbox_js': {
          const code = typeof args.code === 'string' ? args.code : '';
          if (!code.trim()) {
            res.status(400).json({ ok: false, error: 'sandbox_js requires args.code.' });
            return;
          }
          const out = await callInternal('/api/sandbox/run-js', { body: { code } });
          res.status(out.ok ? 200 : out.status).json({
            ok: out.ok && Boolean(out.data.ok ?? true),
            tool,
            result: out.data,
          });
          return;
        }
        case 'sculta_spec': {
          const out = await callInternal('/api/sculta/spec', { method: 'GET' });
          res.json({
            ok: out.ok,
            tool,
            result: {
              spec: typeof out.data.spec === 'string' ? out.data.spec.slice(0, 4500) : '',
            },
          });
          return;
        }
        case 'sculta_render': {
          const code = typeof args.code === 'string' ? args.code : '';
          if (!code.trim()) {
            res.status(400).json({ ok: false, error: 'sculta_render requires args.code.' });
            return;
          }
          const scene = Boolean(args.scene);
          const out = await callInternal('/api/sculta/eval', {
            body: { code, strict: true, scene, view: 'quad', mode: 'shaded', size: 480 },
          });
          res.status(out.ok ? 200 : out.status).json({
            ok: out.ok && Boolean(out.data.ok),
            tool,
            result: out.data,
          });
          return;
        }
        case 'paired_status': {
          const out = await callInternal('/api/auth/status', { method: 'GET', forwardCookie: true });
          res.json({ ok: out.ok, tool, result: out.data });
          return;
        }
        case 'system_routes': {
          res.json({
            ok: true,
            tool,
            result: {
              clientRoutes: CLIENT_ROUTES.map((r) => ({ path: r.path, label: r.label })),
              apiRoutes: SYSTEM_API_ROUTES.map((r) => `${r.method} ${r.path}`),
              tools: AGENT_TOOLS.map((t) => t.name),
            },
          });
          return;
        }
        default:
          res.status(400).json({ ok: false, error: `Tool "${tool}" runs client-side in the browser.` });
      }
    } catch (err) {
      res.status(424).json({
        ok: false,
        tool,
        error: err instanceof Error ? err.message : 'Tool execution failed.',
      });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.use((_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Atelier Agent server listening on http://localhost:${PORT}`);
  });
}

createServer();
