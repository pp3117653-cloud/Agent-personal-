export interface UrlValidationResult {
  valid: boolean;
  normalizedUrl?: string;
  error?: string;
}

function isIpv4PrivateOrLocal(hostname: string): boolean {
  const parts = hostname.split('.');
  if (parts.length !== 4) return false;
  const nums = parts.map((p) => Number(p));
  if (nums.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return false;

  const [a, b] = nums;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  return false;
}

function isIpv6PrivateOrLocal(rawHost: string): boolean {
  const host = rawHost.replace(/^\[|\]$/g, '').toLowerCase();
  if (!host.includes(':')) return false;
  if (host === '::1' || host === '::') return true;
  if (host.startsWith('fc') || host.startsWith('fd')) return true;
  if (host.startsWith('fe8') || host.startsWith('fe9') || host.startsWith('fea') || host.startsWith('feb')) {
    return true;
  }
  if (host.startsWith('::ffff:')) {
    const mapped = host.slice('::ffff:'.length);
    return isIpv4PrivateOrLocal(mapped);
  }
  return false;
}

export function isIpPrivateOrLocal(rawIp: string): boolean {
  const cleaned = rawIp.trim().replace(/^\[|\]$/g, '').toLowerCase();
  if (!cleaned) return true;
  if (cleaned.includes(':')) return isIpv6PrivateOrLocal(cleaned);
  return isIpv4PrivateOrLocal(cleaned);
}

/**
 * Normalizes a user-typed endpoint URL without changing invalid schemes.
 * Only prepends https:// (or http:// for localhost) when no scheme is present
 * and the value looks like a hostname.
 */
export function normalizeCustomEndpointInput(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) return trimmed;
  if (/^localhost(:\d+)?(\/|$)/i.test(trimmed) || /^127\.0\.0\.1(:\d+)?(\/|$)/.test(trimmed)) {
    return `http://${trimmed}`;
  }
  if (/^[a-z0-9.-]+\.[a-z]{2,}(:\d+)?(\/|$)/i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return trimmed;
}

/**
 * Checks whether a URL targets loopback, private LAN, or cloud metadata hosts.
 */
export function isLocalOrPrivateUrl(rawUrl: string): boolean {
  const normalized = normalizeCustomEndpointInput(rawUrl);
  try {
    const parsed = new URL(normalized);
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host.endsWith('.local') ||
      host === 'metadata.google.internal' ||
      host === 'metadata' ||
      isIpv4PrivateOrLocal(host) ||
      isIpv6PrivateOrLocal(host)
    );
  } catch {
    return false;
  }
}

/**
 * Validates a user-supplied custom model base URL for server-side relay.
 * Allows only public http/https endpoints and blocks loopback, private LAN,
 * and cloud metadata targets.
 */
export function validateExternalEndpointUrl(rawUrl: string): UrlValidationResult {
  const trimmed = normalizeCustomEndpointInput(rawUrl);
  if (!trimmed) {
    return { valid: false, error: 'Please enter a base URL for your model endpoint.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: 'The model endpoint URL is not a valid URL.' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { valid: false, error: 'Only http:// and https:// endpoints are supported.' };
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host === 'metadata.google.internal' ||
    host === 'metadata' ||
    isIpv4PrivateOrLocal(host) ||
    isIpv6PrivateOrLocal(host)
  ) {
    return {
      valid: false,
      error:
        'Local or private network addresses cannot be relayed through the server. Switch connection mode to "Local Model" for Ollama or LM Studio servers.',
    };
  }

  // Strip trailing slashes for consistent path joining.
  const normalized = trimmed.replace(/\/+$/, '');
  return { valid: true, normalizedUrl: normalized };
}

/**
 * Validates a URL used in href/src attributes to block executable schemes.
 */
export function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function hasApiVersionOrOpenAiSuffix(cleanUrl: string): boolean {
  try {
    const pathname = new URL(cleanUrl).pathname.replace(/\/+$/, '');
    return /\/(v\d+(?:alpha|beta)?|openai|compatible-mode|openai\/v\d+)$/i.test(pathname);
  } catch {
    return /\/(v\d+(?:alpha|beta)?|openai|compatible-mode)$/i.test(cleanUrl);
  }
}

/**
 * Builds the OpenAI-compatible chat completions URL cleanly without duplicating
 * `/v1` on versioned or `/openai` paths (e.g. Gemini `/v1beta/openai`, Zhipu `/v4`, OpenRouter `/api/v1`).
 */
export function buildChatCompletionsUrl(baseUrl: string): string {
  const clean = normalizeCustomEndpointInput(baseUrl)
    .replace(/\/+$/, '')
    .replace(/\/models$/i, '');
  if (!clean) return '';
  if (/\/chat\/completions$/i.test(clean)) return clean;
  if (hasApiVersionOrOpenAiSuffix(clean)) return `${clean}/chat/completions`;
  return `${clean}/v1/chat/completions`;
}

/**
 * Builds the OpenAI-compatible `/models` discovery URL cleanly without duplicating `/v1`.
 */
export function buildModelsListUrl(baseUrl: string): string {
  const clean = normalizeCustomEndpointInput(baseUrl)
    .replace(/\/+$/, '')
    .replace(/\/chat\/completions$/i, '');
  if (!clean) return '';
  if (/\/models$/i.test(clean)) return clean;
  if (hasApiVersionOrOpenAiSuffix(clean)) return `${clean}/models`;
  return `${clean}/v1/models`;
}

/**
 * Builds the fallback alternate `/models` URL when a bare custom host returns 404 on `/v1/models`.
 */
export function buildFallbackModelsListUrl(baseUrl: string): string | null {
  const clean = normalizeCustomEndpointInput(baseUrl)
    .replace(/\/+$/, '')
    .replace(/\/chat\/completions$/i, '')
    .replace(/\/models$/i, '');
  if (!clean) return null;
  const primary = buildModelsListUrl(clean);
  const direct = `${clean}/models`;
  return direct !== primary ? direct : null;
}

/**
 * Extracts unique, sorted model IDs from OpenAI (`{ data: [{ id }] }`),
 * Gemini (`{ models: [{ name }] }`), Ollama (`{ models: [{ name, model }] }`),
 * or bare array responses.
 */
export function extractModelIds(payload: unknown): string[] {
  const ids = new Set<string>();
  const add = (value: unknown) => {
    if (typeof value !== 'string') return;
    const cleaned = value.trim().replace(/^models\//, '');
    if (cleaned && cleaned.length <= 160) ids.add(cleaned);
  };

  const inspectList = (list: unknown[]) => {
    for (const item of list) {
      if (typeof item === 'string') {
        add(item);
      } else if (item && typeof item === 'object') {
        const rec = item as Record<string, unknown>;
        add(rec.id ?? rec.model ?? rec.name);
      }
    }
  };

  if (Array.isArray(payload)) {
    inspectList(payload);
  } else if (payload && typeof payload === 'object') {
    const rec = payload as Record<string, unknown>;
    if (Array.isArray(rec.data)) inspectList(rec.data);
    if (Array.isArray(rec.models)) inspectList(rec.models);
    if (Array.isArray(rec.result)) inspectList(rec.result);
  }

  return Array.from(ids).sort((a, b) => a.localeCompare(b));
}

/**
 * Extracts text content from OpenAI-compatible string or content-part-array responses.
 */
export function extractAssistantText(parsed: Record<string, unknown>): string {
  const choices = Array.isArray(parsed.choices) ? parsed.choices : [];
  const firstChoice = choices[0] as
    | {
        message?: { content?: string | Array<{ type?: string; text?: string }> };
        text?: string;
      }
    | undefined;
  const rawContent = firstChoice?.message?.content;
  if (typeof rawContent === 'string') return rawContent;
  if (Array.isArray(rawContent)) {
    return rawContent
      .map((part) => (typeof part?.text === 'string' ? part.text : ''))
      .join('');
  }
  if (typeof firstChoice?.text === 'string') return firstChoice.text;
  if (typeof parsed.response === 'string') return parsed.response;
  return '';
}

/**
 * Pulls a readable error message out of JSON or text upstream error bodies.
 */
export const NETWORK_UNREACHABLE_MESSAGE =
  'Could not reach the model endpoint — check Base URL, CORS, and that the endpoint is public HTTPS (a network/CORS failure, not a bad key).';

export function extractUpstreamErrorMessage(rawBody: string, status: number): string {
  const trimmed = rawBody.trim();
  if (trimmed) {
    try {
      const json = JSON.parse(trimmed) as Record<string, unknown>;
      const nested = json.error;
      if (nested && typeof nested === 'object') {
        const msg = (nested as Record<string, unknown>).message;
        if (typeof msg === 'string' && msg.trim()) return msg.trim();
      }
      if (typeof nested === 'string' && nested.trim()) return nested.trim();
      if (typeof json.message === 'string' && json.message.trim()) return json.message.trim();
      if (typeof json.detail === 'string' && json.detail.trim()) return json.detail.trim();
    } catch {
      // Plain text or HTML body
    }
    if (/^\s*</.test(trimmed)) {
      return `Endpoint returned HTTP ${status} (HTML page instead of API JSON — double-check your Base URL).`;
    }
    const body = trimmed.slice(0, 260);
    if (status === 401 || status === 403) return `${body} (HTTP ${status} — check your API key in Connect Model).`;
    if (status === 404) return `${body} (HTTP 404 — check Base URL and Model ID).`;
    if (status >= 500) return `${body} (HTTP ${status} — the model server had an error; try again).`;
    return body;
  }
  return `Endpoint returned HTTP ${status}.`;
}

