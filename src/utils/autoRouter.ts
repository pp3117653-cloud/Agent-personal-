import type { AgentSkill, LiveConnectorId } from '../data/extensionsCatalog';
import { validateExternalEndpointUrl } from './urlGuard';

export type AutoApiCall =
  | {
      kind: 'connector';
      id: LiveConnectorId;
      label: string;
      input: string;
    }
  | {
      kind: 'proxy_get';
      id: string;
      label: string;
      url: string;
    };

export interface AutoPairedAppHint {
  id: 'google-workspace' | 'whatsapp-bridge' | 'linkedin' | 'meta' | 'github' | 'slack' | 'discord' | 'notion';
  label: string;
  connected: boolean;
}

export interface AutoRouteContext {
  skills: AgentSkill[];
  googleConnected?: boolean;
  connectedPairedIds?: string[];
  localBridgeConnected?: boolean;
  attachmentCount?: number;
}

export interface AutoRoutePlan {
  /** Whether the router found specific tools/skills/APIs to apply */
  hasMatches: boolean;
  /** Matched skills auto-enabled for this prompt (even if toggled off in Extensions) */
  matchedSkills: AgentSkill[];
  /** Safe read-only live API calls to execute automatically before calling the model (max 2) */
  apiCalls: AutoApiCall[];
  /** Relevant paired apps (never mutated without explicit human approval) */
  pairedApps: AutoPairedAppHint[];
  /** Automatically turn on grounded web search when recency/live facts are requested */
  shouldEnableWebSearch: boolean;
  /** Optional one-click studio suggestion for heavy multi-agent or live execution */
  suggestedStudio: 'swarm' | 'sandbox' | 'browser' | 'sculta' | null;
  /** Safe public URL to fetch and analyze via Agent Browser right inside chat */
  browserUrl: string | null;
  /** Automatically compile a real watertight Sculta 3D CAD model right inside chat */
  shouldRunSculta: boolean;
  /** Automatically chosen agent count (1 for simple fast turns, 2-100 for multi-agent tasks) */
  recommendedAgentCount: number;
  /** Plain-language reason for the chosen agent count */
  recommendedAgentReason: string;
  /** Crisp single-line summary for the UI */
  summary: string;
}

const STOP_QUERY_WORDS = new Set([
  'the', 'a', 'an', 'of', 'for', 'to', 'in', 'on', 'at', 'by', 'with', 'about',
  'from', 'me', 'my', 'please', 'can', 'you', 'give', 'tell', 'show', 'find',
  'get', 'what', 'whats', "what's", 'is', 'are', 'was', 'were', 'latest',
  'current', 'today', 'now', 'live', 'right', 'and', 'or', 'some', 'best',
  'top', 'new', 'good', 'great', 'help', 'make', 'build', 'create', 'write',
  'explain', 'define', 'meaning', 'weather', 'forecast', 'temperature', 'rain',
  'climate', 'price', 'prices', 'cost', 'rate', 'rates', 'exchange', 'currency',
  'convert', 'conversion', 'capital', 'population', 'facts', 'country',
  'github', 'repo', 'repos', 'repository', 'repositories', 'opensource', 'open',
  'source', 'hacker', 'news', 'hn', 'stories', 'trending', 'earthquake',
  'earthquakes', 'seismic', 'space', 'nasa', 'book', 'books', 'paper', 'papers',
  'research', 'academic', 'recipe', 'recipes', 'cook', 'npm', 'package',
]);

function cleanExtractedArg(raw: string, fallback: string, maxLen = 64): string {
  const cleaned = raw
    .replace(/[?!.,;:"'()[\]{}]+$/g, '')
    .replace(/^[?!.,;:"'()[\]{}]+/g, '')
    .trim()
    .slice(0, maxLen);
  return cleaned.length >= 2 ? cleaned : fallback;
}

function extractCityForWeather(text: string): string {
  const m =
    text.match(/\b(?:weather|forecast|temperature|temp|raining|rain|climate)\s+(?:in|for|at|around|near)\s+([a-zA-Z\s,'-]{2,40})/i) ??
    text.match(/\bin\s+([A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+)?)\s+(?:weather|forecast|temperature|today|now)/);
  if (m?.[1]) {
    const stripped = m[1]
      .replace(/\b(today|tomorrow|now|right now|this week|currently|please|live|and|or|plus|also|then|with|vs|convert|check|show|tell|give)\b.*$/i, '')
      .trim();
    if (stripped.length >= 2) return cleanExtractedArg(stripped, 'London', 40);
  }
  return 'London';
}

function extractCountry(text: string): string {
  const m =
    text.match(/\b(?:capital|population|currency|facts|info|languages?)\s+(?:of|for|about|in)\s+([a-zA-Z\s'-]{2,40})/i) ??
    text.match(/\babout\s+the\s+country\s+([a-zA-Z\s'-]{2,40})/i);
  if (m?.[1]) {
    const stripped = m[1]
      .replace(/\b(please|today|now|and|or|plus|also|then|with|vs|compare|convert)\b.*$/i, '')
      .trim();
    if (stripped.length >= 2) return cleanExtractedArg(stripped, 'Japan', 40);
  }
  return 'Japan';
}

function extractDictWord(text: string): string | null {
  const m = text.match(/\b(?:define|definition\s+of|meaning\s+of|what\s+does|synonym[s]?\s+for)\s+["']?([a-zA-Z-]{2,32})["']?/i);
  if (!m?.[1]) return null;
  const word = m[1].toLowerCase();
  if (STOP_QUERY_WORDS.has(word)) return null;
  return word;
}

function extractWikipediaTopic(text: string): string | null {
  const m = text.match(/\b(?:who\s+is|who\s+was|what\s+is\s+(?:a|an|the)?|history\s+of|tell\s+me\s+about|wikipedia(?:\s+for|\s+on)?|summary\s+of)\s+([a-zA-Z0-9\s'-]{2,50})/i);
  if (!m?.[1]) return null;
  const stripped = m[1]
    .replace(/\b(please|briefly|simply|for me|right now|today|in simple words|and|or|plus|also|then|vs|compare)\b.*$/i, '')
    .trim();
  const words = stripped.split(/\s+/).filter((w) => w.length > 0);
  if (!words.length || words.every((w) => STOP_QUERY_WORDS.has(w.toLowerCase()))) {
    return null;
  }
  return cleanExtractedArg(stripped, '', 50) || null;
}

function extractTopicKeywords(text: string, fallback: string, maxWords = 4): string {
  const tokens = text
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[^a-zA-Z0-9\s+#.-]/g, ' ')
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 2 && !STOP_QUERY_WORDS.has(w.toLowerCase()));
  const picked = tokens.slice(0, maxWords).join(' ').trim();
  return picked.length >= 2 ? picked : fallback;
}

function matchRelevantSkills(text: string, skills: AgentSkill[]): AgentSkill[] {
  const lower = text.toLowerCase();
  const rules: Array<{ slugs: string[]; test: RegExp }> = [
    {
      slugs: ['root-cause-debugger', 'github-pr-reviewer'],
      test: /\b(debug|bug|error|crash|fix|broken|exception|stack\s*trace|not working|fails?|failing|issue|security|vulnerab|audit|review\s+(my\s+)?code|refactor)\b/i,
    },
    {
      slugs: ['large-app-architect', 'frontend-craft'],
      test: /\b(build|create|design|develop|code)\b.{0,40}\b(app|website|web\s*app|dashboard|saas|portfolio|landing\s*page|ui|frontend|component|game|full[- ]stack|api\s*server|system|platform|software)\b/i,
    },
    {
      slugs: ['frontend-craft'],
      test: /\b(poster|flyer|banner|thumbnail|ui|ux|css|tailwind|layout|design|html|react|logo)\b/i,
    },
    {
      slugs: ['xlsx-financial-model'],
      test: /\b(excel|xlsx|spreadsheet|sheet|csv|budget|savings|finance|financial|profit|revenue|expense|tracker|invoice|model|projection|cash\s*flow)\b/i,
    },
    {
      slugs: ['pptx-storyteller'],
      test: /\b(slide|slides|deck|pitch|presentation|pptx|powerpoint|keynote)\b/i,
    },
    {
      slugs: ['storm-deep-research', 'research-fact-checker'],
      test: /\b(research|report|business\s*plan|strategy|market|compare|comparison|analysis|analyze|deep\s*dive|whitepaper|literature|essay|thesis|scholarships?|facts?|verify|sources?|citations?)\b/i,
    },
    {
      slugs: ['mcp-tool-architect'],
      test: /\b(mcp|tool\s*schema|connector|openapi|plugin\s*spec|json\s*schema|function\s*calling)\b/i,
    },
    {
      slugs: ['n8n-workflow-builder'],
      test: /\b(n8n|zapier|make\.com|workflow|automation|webhook|pipeline|cron|trigger)\b/i,
    },
    {
      slugs: ['skill-eval-rubric'],
      test: /\b(eval|evaluation|rubric|test\s*plan|qa\s*checklist|unit\s*test|benchmark|score)\b/i,
    },
  ];

  const desiredSlugs = new Set<string>();
  for (const rule of rules) {
    if (rule.test.test(lower)) {
      for (const s of rule.slugs) desiredSlugs.add(s);
    }
  }

  const matched: AgentSkill[] = [];
  const seen = new Set<string>();

  for (const slug of desiredSlugs) {
    const found = skills.find((s) => s.slug === slug);
    if (found && !seen.has(found.id)) {
      seen.add(found.id);
      matched.push(found);
    }
  }

  // Also match any user-created custom skill by name/slug keyword overlap
  const queryWords = lower
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 4 && !STOP_QUERY_WORDS.has(w));
  for (const s of skills) {
    if (!s.isCustom || seen.has(s.id)) continue;
    const hay = `${s.name} ${s.slug} ${s.summary}`.toLowerCase();
    if (queryWords.some((w) => hay.includes(w))) {
      seen.add(s.id);
      matched.push(s);
    }
  }

  return matched.slice(0, 3);
}

function detectApiCalls(text: string): AutoApiCall[] {
  const calls: AutoApiCall[] = [];
  const lower = text.toLowerCase();

  // 1. Direct safe HTTP(S) URL pasted by the user
  const urlMatch = text.match(/https?:\/\/[^\s)>"']+/i);
  if (urlMatch) {
    const cleanedUrl = urlMatch[0].replace(/[.,;!?]+$/, '');
    const check = validateExternalEndpointUrl(cleanedUrl);
    if (check.valid && check.normalizedUrl) {
      calls.push({
        kind: 'proxy_get',
        id: 'direct_url',
        label: `Fetch URL (${new URL(check.normalizedUrl).hostname})`,
        url: check.normalizedUrl,
      });
    }
  }

  // 2. Live weather forecast
  if (calls.length < 2 && /\b(weather|forecast|temperature|is it raining|humidity|wind speed)\b/i.test(lower)) {
    const city = extractCityForWeather(text);
    calls.push({
      kind: 'connector',
      id: 'weather_forecast',
      label: `Weather (${city})`,
      input: city,
    });
  }

  // 3. Currency / FX exchange rates (Frankfurter)
  if (calls.length < 2 && /\b(exchange\s*rate|currency|convert\s+\d+|usd\s+to|eur\s+to|gbp\s+to|inr\s+to|jpy\s+to|lkr\s+to|forex|fx\s+rate)\b/i.test(lower)) {
    const fxMatch = text.match(/\b(USD|EUR|GBP|INR|JPY|AUD|CAD|CHF|CNY|SGD)\b.{0,12}\b(to|in|into)\b.{0,8}\b(USD|EUR|GBP|INR|JPY|AUD|CAD|CHF|CNY|SGD)\b/i);
    const from = fxMatch?.[1]?.toUpperCase() || 'USD';
    const to = fxMatch?.[3]?.toUpperCase();
    const targetList = to && to !== from ? to : ['EUR', 'GBP', 'INR', 'JPY'].filter((c) => c !== from).join(',');
    calls.push({
      kind: 'proxy_get',
      id: 'frankfurter_fx',
      label: `FX Rates (${from}→${targetList})`,
      url: `https://api.frankfurter.app/latest?from=${from}&to=${targetList}`,
    });
  }

  // 4. Crypto prices (CoinGecko)
  if (calls.length < 2 && /\b(bitcoin|btc|ethereum|eth|solana|sol|crypto\s*price|cryptocurrency|dogecoin)\b/i.test(lower)) {
    const ids: string[] = [];
    if (/\b(bitcoin|btc)\b/i.test(lower)) ids.push('bitcoin');
    if (/\b(ethereum|eth)\b/i.test(lower)) ids.push('ethereum');
    if (/\b(solana|sol)\b/i.test(lower)) ids.push('solana');
    if (/\b(dogecoin|doge)\b/i.test(lower)) ids.push('dogecoin');
    if (!ids.length) ids.push('bitcoin', 'ethereum', 'solana');
    calls.push({
      kind: 'proxy_get',
      id: 'coingecko',
      label: `Crypto (${ids.join(', ')})`,
      url: `https://api.coingecko.com/api/v3/simple/price?ids=${ids.join(',')}&vs_currencies=usd`,
    });
  }

  // 5. GitHub repository search
  if (calls.length < 2 && /\b(github\s+(repo|repos|repository|repositories|project|projects|library|libraries|tool|tools|mcp)|open[- ]source\s+(repo|library|tool|alternative|framework)|find\s+repos?)\b/i.test(lower)) {
    const q = extractTopicKeywords(text, 'mcp server', 4);
    calls.push({
      kind: 'connector',
      id: 'github_search',
      label: `GitHub (${q})`,
      input: q,
    });
  }

  // 6. Hacker News / tech trending news
  if (calls.length < 2 && /\b(hacker\s*news|top\s+tech\s+news|trending\s+on\s+hn|tech\s+headlines|latest\s+tech\s+stories)\b/i.test(lower)) {
    calls.push({
      kind: 'connector',
      id: 'hacker_news',
      label: 'Hacker News Top Stories',
      input: '5',
    });
  }

  // 7. Live Earthquakes (USGS)
  if (calls.length < 2 && /\b(earthquake|earthquakes|seismic\s+activity|quake\s+today|recent\s+quakes)\b/i.test(lower)) {
    calls.push({
      kind: 'proxy_get',
      id: 'usgs_quakes',
      label: 'USGS Earthquakes Live',
      url: 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_day.geojson',
    });
  }

  // 8. Spaceflight news
  if (calls.length < 2 && /\b(space\s*news|rocket\s+launch|spacex\s+launch|nasa\s+news|astronomy\s+news)\b/i.test(lower)) {
    calls.push({
      kind: 'proxy_get',
      id: 'spaceflight_news',
      label: 'Spaceflight News',
      url: 'https://api.spaceflightnewsapi.net/v4/articles/?limit=5',
    });
  }

  // 9. Country facts (REST Countries)
  if (calls.length < 2 && /\b(capital\s+of|population\s+of|currency\s+of|facts\s+about\s+\w+|languages?\s+spoken\s+in)\b/i.test(lower)) {
    const country = extractCountry(text);
    calls.push({
      kind: 'connector',
      id: 'rest_countries',
      label: `Country Facts (${country})`,
      input: country,
    });
  }

  // 10. Dictionary definition
  if (calls.length < 2) {
    const word = extractDictWord(text);
    if (word) {
      calls.push({
        kind: 'connector',
        id: 'dictionary_lookup',
        label: `Dictionary (${word})`,
        input: word,
      });
    }
  }

  // 11. Books (Open Library)
  if (calls.length < 2 && /\b(books?\s+(about|on|for|by)|recommend\s+(a\s+)?book|find\s+book)\b/i.test(lower)) {
    const q = extractTopicKeywords(text, 'programming', 4);
    calls.push({
      kind: 'proxy_get',
      id: 'openlibrary',
      label: `Books (${q})`,
      url: `https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&limit=5`,
    });
  }

  // 12. Research papers (Crossref)
  if (calls.length < 2 && /\b(research\s+papers?|academic\s+papers?|journal\s+articles?|citations?\s+for|doi\s+for)\b/i.test(lower)) {
    const q = extractTopicKeywords(text, 'machine learning', 4);
    calls.push({
      kind: 'proxy_get',
      id: 'crossref',
      label: `Academic Papers (${q})`,
      url: `https://api.crossref.org/works?query=${encodeURIComponent(q)}&rows=4`,
    });
  }

  // 13. Recipes (TheMealDB)
  if (calls.length < 2 && /\b(recipe\s+for|how\s+to\s+cook|ingredients\s+for|meal\s+idea)\b/i.test(lower)) {
    const q = extractTopicKeywords(text, 'curry', 2);
    calls.push({
      kind: 'proxy_get',
      id: 'themealdb',
      label: `Recipes (${q})`,
      url: `https://www.themealdb.com/api/json/v1/1/search.php?s=${encodeURIComponent(q)}`,
    });
  }

  // 14. npm package lookup
  if (calls.length < 2) {
    const npmMatch = text.match(/\bnpm\s+(?:package|version\s+of|info\s+for)?\s*(@?[a-z0-9._-]+\/?[a-z0-9._-]*)/i);
    if (npmMatch?.[1] && npmMatch[1].length >= 2) {
      const pkg = npmMatch[1].toLowerCase();
      calls.push({
        kind: 'proxy_get',
        id: 'npm_registry',
        label: `npm (${pkg})`,
        url: `https://registry.npmjs.org/${encodeURIComponent(pkg)}/latest`,
      });
    }
  }

  // 15. Wikipedia summary (only when no more specific factual API matched)
  if (calls.length === 0) {
    const topic = extractWikipediaTopic(text);
    if (topic) {
      calls.push({
        kind: 'connector',
        id: 'wikipedia_summary',
        label: `Wikipedia (${topic})`,
        input: topic,
      });
    }
  }

  return calls.slice(0, 2);
}

function detectPairedApps(text: string, ctx: AutoRouteContext): AutoPairedAppHint[] {
  const lower = text.toLowerCase();
  const connectedSet = new Set(ctx.connectedPairedIds ?? []);
  const hints: AutoPairedAppHint[] = [];

  if (/\b(gmail|email|emails|inbox|send\s+(an?\s+)?mail|draft\s+(an?\s+)?email|calendar|meeting|event|schedule|google\s+drive|my\s+drive|google\s+tasks?|to[- ]?do\s+list)\b/i.test(lower)) {
    hints.push({
      id: 'google-workspace',
      label: 'Google Workspace',
      connected: Boolean(ctx.googleConnected),
    });
  }
  if (/\b(whatsapp|wa\s+message|text\s+on\s+whatsapp)\b/i.test(lower)) {
    hints.push({
      id: 'whatsapp-bridge',
      label: 'WhatsApp',
      connected: Boolean(ctx.localBridgeConnected),
    });
  }
  if (/\b(linkedin)\b/i.test(lower)) {
    hints.push({
      id: 'linkedin',
      label: 'LinkedIn',
      connected: connectedSet.has('linkedin'),
    });
  }
  if (/\b(instagram|insta\b|facebook)\b/i.test(lower)) {
    hints.push({
      id: 'meta',
      label: 'Instagram / Meta',
      connected: connectedSet.has('meta'),
    });
  }
  if (/\b(slack)\b/i.test(lower)) {
    hints.push({
      id: 'slack',
      label: 'Slack',
      connected: connectedSet.has('slack'),
    });
  }
  if (/\b(discord)\b/i.test(lower)) {
    hints.push({
      id: 'discord',
      label: 'Discord',
      connected: connectedSet.has('discord'),
    });
  }
  if (/\b(notion)\b/i.test(lower)) {
    hints.push({
      id: 'notion',
      label: 'Notion',
      connected: connectedSet.has('notion'),
    });
  }

  return hints;
}

export function recommendAgentCount(
  rawText: string,
  attachmentCount = 0
): { count: number; reason: string } {
  const text = rawText.trim();
  const lower = text.toLowerCase();

  // 1. Honor explicit user-requested agent count (clamped 1..100)
  const explicitMatch = lower.match(
    /\b(?:use|deploy|run|spawn|split\s+into|with|launch|create)\s+(\d{1,3})\s+(?:specialist\s+)?agents?\b/i
  ) ?? lower.match(/\b(\d{1,3})\s+(?:specialist\s+)?agents?\b/i);
  if (explicitMatch?.[1]) {
    const requested = Math.min(100, Math.max(1, parseInt(explicitMatch[1], 10)));
    return {
      count: requested,
      reason: requested === 1 ? '1 agent (requested)' : `${requested}-agent team (requested)`,
    };
  }

  // 2. Quick single-fact / greeting / short lookup -> 1 fast agent
  const wordCount = text.split(/\s+/).filter(Boolean).length;
  const isComplexDomain =
    /\b(business\s*plan|full[- ]stack|system\s+architecture|architecture\s+plan|deep\s+research|market\s+entry|go[- ]to[- ]market|startup\s+plan|product\s+roadmap|technical\s+spec|whitepaper|due\s+diligence|comprehensive|end[- ]to[- ]end|enterprise|multi[- ]phase|complete\s+guide|investment\s+memo|pitch\s+deck|financial\s+model)\b/i.test(
      lower
    );
  const isModerateDomain =
    /\b(compare|comparison|trade[- ]?offs?|pros\s+and\s+cons|debug|root\s+cause|security\s+audit|code\s+review|refactor|build\s+(a|an)\s+(app|website|dashboard|game|platform|api)|analyze|analysis|strategy|plan\s+(for|a)|proposal|report|design\s+a\s+system)\b/i.test(
      lower
    );
  const clauseCount = (text.match(/\b(and|plus|also|then|along\s+with|as\s+well\s+as)\b/gi) ?? []).length;

  // 3. Enterprise / massive multi-workstream request -> 8 agents
  if (
    /\b(swarm|comprehensive|enterprise|end[- ]to[- ]end|everything\s+needed|from\s+scratch\s+to\s+launch|100[- ]day|full\s+launch)\b/i.test(
      lower
    ) &&
    (isComplexDomain || wordCount >= 14 || clauseCount >= 2)
  ) {
    return {
      count: 8,
      reason: '8-agent team (large multi-workstream task)',
    };
  }

  // 4. Complex multi-discipline task -> 5 agents
  if (isComplexDomain || (isModerateDomain && (wordCount >= 22 || clauseCount >= 2))) {
    return {
      count: 5,
      reason: '5-agent team (strategy, research, analysis, risk, synthesizer)',
    };
  }

  // 5. Moderate task or analysis with attachments -> 3 agents
  if (isModerateDomain || (attachmentCount > 0 && wordCount >= 10) || (wordCount >= 28 && clauseCount >= 2)) {
    return {
      count: 3,
      reason: '3-agent team (parallel specialists + synthesizer)',
    };
  }

  return { count: 1, reason: '1 agent (fast single pass)' };
}

export function planAutoRoute(rawText: string, ctx: AutoRouteContext): AutoRoutePlan {
  const text = rawText.trim();
  if (!text) {
    return {
      hasMatches: false,
      matchedSkills: [],
      apiCalls: [],
      pairedApps: [],
      shouldEnableWebSearch: false,
      suggestedStudio: null,
      browserUrl: null,
      shouldRunSculta: false,
      recommendedAgentCount: 1,
      recommendedAgentReason: '1 agent (fast single pass)',
      summary: '',
    };
  }

  const matchedSkills = matchRelevantSkills(text, ctx.skills);
  const apiCalls = detectApiCalls(text);
  const pairedApps = detectPairedApps(text, ctx);
  const agentPlan = recommendAgentCount(text, ctx.attachmentCount ?? 0);

  // Detect safe public URL to open automatically via Agent Browser inside chat
  let browserUrl: string | null = null;
  const directUrlMatch = text.match(/https?:\/\/[^\s)>"']+/i);
  if (directUrlMatch) {
    const check = validateExternalEndpointUrl(directUrlMatch[0].replace(/[.,;!?]+$/, ''));
    if (check.valid && check.normalizedUrl) {
      browserUrl = check.normalizedUrl;
    }
  } else {
    const hostMatch = text.match(
      /\b(?:browse|open|read|visit|inspect|summarize|scrape|check)\s+(?:the\s+(?:site|page|website)\s+)?([a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|org|net|io|dev|edu|gov|ai|app)(?:\/[^\s)>"']*)?)\b/i
    );
    if (hostMatch?.[1]) {
      const check = validateExternalEndpointUrl(`https://${hostMatch[1].replace(/[.,;!?]+$/, '')}`);
      if (check.valid && check.normalizedUrl) {
        browserUrl = check.normalizedUrl;
      }
    }
  }

  // Detect 3D CAD / Sculta modeling requests to run live via sculta-3d WASM inside chat
  const shouldRunSculta =
    !browserUrl &&
    /\b(sculta|3d\s+(?:[a-z0-9-]+\s+){0,2}(?:cad|model|part|bracket|flange|gear|bolt|nut|housing|enclosure|stand|mount|assembly|mesh|print|box|plate|pipe|shaft|wheel|frame|cubesat|organizer)|(?:make|build|design|create|generate|model)\s+(?:a|an|me\s+a)?\s*(?:watertight\s+|3d\s+|beveled\s+|threaded\s+|hollow\s+|hex\s+|meshing\s+|solar\s+|mini\s+){0,3}(?:flange|spur\s+gear|gear\s+pair|hex\s+nut|threaded\s+bolt|bearing\s+mount|cubesat|quadcopter\s+frame|motor\s+mount|phone\s+stand|desk\s+(?:stand|organizer)|pipe\s+housing|cad\s+part)|\.(?:glb|stl|step|3mf)\b|\b(?:export|print[- ]ready)\s+(?:stl|step|3mf|glb)\b|\b(?:stl|step|3mf|glb)\s+(?:export|file|mesh|model)\b)/i.test(
      text
    );

  // Avoid duplicate raw proxy_get when Agent Browser is already reading the exact same URL
  const filteredApiCalls = browserUrl
    ? apiCalls.filter((c) => !(c.kind === 'proxy_get' && c.id === 'direct_url'))
    : apiCalls;

  const shouldEnableWebSearch =
    !shouldRunSculta &&
    /\b(latest|today|current|currently|recent|right now|news|2025|2026|2027|live|price|stock|score|weather|update|trending|who won|release date|search\s+the\s+web)\b/i.test(
      text
    );

  let suggestedStudio: 'swarm' | 'sandbox' | 'browser' | 'sculta' | null = null;
  if (shouldRunSculta) {
    suggestedStudio = 'sculta';
  } else if (browserUrl) {
    suggestedStudio = 'browser';
  } else if (
    /\b(run\s+(this\s+)?(js|javascript|python|code)|execute\s+(this\s+)?(js|javascript|python|code)|in\s+(the\s+)?sandbox|pyodide|quickjs)\b/i.test(
      text
    )
  ) {
    suggestedStudio = 'sandbox';
  } else if (agentPlan.count >= 12) {
    suggestedStudio = 'swarm';
  }

  const parts: string[] = [];
  if (shouldRunSculta) {
    parts.push('Sculta 3D (Rust WASM)');
  }
  if (browserUrl) {
    try {
      parts.push(`Agent Browser (${new URL(browserUrl).hostname.replace(/^www\./, '')})`);
    } catch {
      parts.push('Agent Browser');
    }
  }
  if (agentPlan.count > 1 && !shouldRunSculta) {
    parts.push(`${agentPlan.count} agents`);
  }
  for (const call of filteredApiCalls) parts.push(call.label);
  for (const app of pairedApps) {
    parts.push(app.connected ? app.label : `${app.label} (connect)`);
  }
  if (shouldEnableWebSearch && filteredApiCalls.length === 0 && !browserUrl) {
    parts.push('Web Search');
  }
  for (const skill of matchedSkills.slice(0, 2)) {
    parts.push(skill.name.replace(/\s*\([^)]*\)/g, ''));
  }
  if (suggestedStudio === 'sandbox') parts.push('Code Sandbox ready');

  const hasMatches = parts.length > 0;
  return {
    hasMatches,
    matchedSkills,
    apiCalls: filteredApiCalls,
    pairedApps,
    shouldEnableWebSearch,
    suggestedStudio,
    browserUrl,
    shouldRunSculta,
    recommendedAgentCount: shouldRunSculta ? 1 : agentPlan.count,
    recommendedAgentReason: shouldRunSculta ? '1 agent + Sculta 3D engine' : agentPlan.reason,
    summary: hasMatches ? parts.join(' · ') : 'Direct AI reasoning',
  };
}

/**
 * Formats auto-matched skills that were not already globally enabled so the model
 * gets the exact specialist rules without requiring manual toggling.
 */
export function buildAutoMatchedSkillsPrompt(
  plan: AutoRoutePlan,
  globallyEnabledSkillIds: Set<string>
): string {
  const extraSkills = plan.matchedSkills.filter((s) => !globallyEnabledSkillIds.has(s.id));
  const lines: string[] = [];
  if (extraSkills.length > 0) {
    lines.push(
      `AUTO-SELECTED SKILLS FOR THIS TASK (selected automatically from your SKILL.md library):\n${extraSkills
        .map((s) => `- **${s.name}**: ${s.instructions.replace(/\n-\s*/g, ' ')}`)
        .join('\n')}`
    );
  }
  if (plan.pairedApps.some((a) => !a.connected)) {
    const missing = plan.pairedApps
      .filter((a) => !a.connected)
      .map((a) => a.label)
      .join(', ');
    lines.push(
      `NOTE: The user mentioned ${missing}, which is not currently signed in/paired. Do not pretend to access it; briefly tell them they can connect it in Extensions → Paired Apps (Live).`
    );
  }
  return lines.length > 0 ? `\n\n${lines.join('\n\n')}` : '';
}
