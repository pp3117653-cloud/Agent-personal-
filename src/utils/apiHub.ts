import { FEATURED_KEYLESS_ENDPOINTS, type PublicApiEntry } from './publicApisParser';
import { isSafeHttpUrl } from './urlGuard';

export const API_HUB_STORAGE_KEY = 'atelier_unified_api_pool_v1';

export type UnifiedApiSource = 'featured' | 'public' | 'custom';

export interface UnifiedApiEntry {
  id: string;
  source: UnifiedApiSource;
  name: string;
  category: string;
  description: string;
  url: string;
  auth: 'No' | 'apiKey' | 'OAuth' | 'Unknown';
  keywords: string[];
  enabled: boolean;
}

export interface AutoSelectedApiCall {
  id: string;
  label: string;
  url: string;
  source: UnifiedApiSource;
  score: number;
  reason: string;
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'what', 'when',
  'where', 'which', 'about', 'have', 'does', 'your', 'just', 'like', 'make',
  'give', 'tell', 'show', 'help', 'please', 'need', 'want', 'using', 'used',
  'create', 'build', 'write', 'find', 'check', 'get', 'can', 'how', 'why',
  'are', 'was', 'were', 'been', 'will', 'would', 'could', 'should', 'all',
  'any', 'some', 'more', 'most', 'very', 'also', 'live', 'real', 'time', 'api',
  'data', 'info', 'information', 'latest', 'today', 'current', 'now',
]);

const FEATURED_KEYWORDS: Record<string, string[]> = {
  'open-meteo': ['weather', 'forecast', 'temperature', 'rain', 'wind', 'climate', 'humidity'],
  'coingecko': ['crypto', 'bitcoin', 'btc', 'ethereum', 'eth', 'coin', 'token', 'market'],
  'spacex': ['spacex', 'rocket', 'launch', 'orbit', 'space', 'falcon', 'starship'],
  'rest-countries': ['country', 'countries', 'capital', 'population', 'flag', 'region', 'currency'],
  'hacker-news': ['hacker news', 'hn', 'startup', 'tech news', 'stories', 'trending'],
  'frankfurter': ['exchange rate', 'currency', 'forex', 'usd', 'eur', 'inr', 'gbp', 'convert'],
  'open-library': ['book', 'books', 'author', 'novel', 'library', 'isbn', 'reading'],
  'nasa-apod': ['nasa', 'astronomy', 'galaxy', 'nebula', 'planet', 'space photo', 'apod'],
  'github-status': ['github', 'outage', 'status', 'uptime', 'incident'],
  'cat-fact': ['cat', 'cats', 'kitten', 'fact'],
  'quotable': ['quote', 'quotes', 'wisdom', 'motivation', 'inspiration'],
  'jokeapi': ['joke', 'jokes', 'funny', 'humor'],
  'usgs-earthquakes': ['earthquake', 'earthquakes', 'seismic', 'quake', 'magnitude'],
  'advice-slip': ['advice', 'tip'],
  'dictionary': ['define', 'definition', 'meaning', 'dictionary', 'synonym', 'word'],
  'trivia': ['trivia', 'quiz', 'question'],
  'ipapi': ['ip', 'geolocation', 'timezone'],
  'agify': ['age', 'name'],
  'genderize': ['name'],
  'nationalize': ['nationality', 'origin'],
  'bored': ['bored', 'activity', 'idea'],
  'pokemon': ['pokemon', 'pikachu', 'pokedex'],
  'rickandmorty': ['rick', 'morty'],
  'chuck-norris': ['chuck norris', 'joke'],
};

function tokenizeWords(input: string): string[] {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 3 && !STOP_WORDS.has(t));
}

function buildKeywordsFromMeta(name: string, category: string, description: string, id?: string): string[] {
  const set = new Set<string>();
  if (id) {
    for (const kw of FEATURED_KEYWORDS[id] ?? []) set.add(kw.toLowerCase());
    for (const [key, kws] of Object.entries(FEATURED_KEYWORDS)) {
      if (id.includes(key)) {
        for (const kw of kws) set.add(kw.toLowerCase());
      }
    }
  }
  for (const token of tokenizeWords(`${name} ${category} ${description}`)) {
    set.add(token);
  }
  return Array.from(set).slice(0, 20);
}

/**
 * Builds the default unified pool of curated keyless HTTPS GET APIs ready for autonomous agent use.
 */
export function buildDefaultApiHubPool(): UnifiedApiEntry[] {
  return FEATURED_KEYLESS_ENDPOINTS.filter((ep) => isSafeHttpUrl(ep.url)).map((ep) => ({
    id: `featured:${ep.id}`,
    source: 'featured',
    name: ep.name,
    category: ep.category,
    description: ep.description,
    url: ep.url,
    auth: 'No',
    keywords: buildKeywordsFromMeta(ep.name, ep.category, ep.description, ep.id),
    enabled: true,
  }));
}

/**
 * Converts a directory entry from the 2,985-item public-apis catalog into a pool entry.
 */
export function publicApiToUnifiedEntry(entry: PublicApiEntry): UnifiedApiEntry {
  const slug = entry.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  return {
    id: `public:${slug || 'api'}:${entry.url.length}`,
    source: 'public',
    name: entry.name,
    category: entry.category,
    description: entry.description,
    url: entry.url,
    auth:
      entry.auth === 'No' || entry.auth === 'apiKey' || entry.auth === 'OAuth'
        ? entry.auth
        : 'Unknown',
    keywords: buildKeywordsFromMeta(entry.name, entry.category, entry.description),
    enabled: entry.auth === 'No',
  };
}

/**
 * Loads the persisted secret-free unified API pool from localStorage, merging in defaults safely.
 */
export function loadApiHubPool(): UnifiedApiEntry[] {
  const defaults = buildDefaultApiHubPool();
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = window.localStorage.getItem(API_HUB_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return defaults;

    const validSaved: UnifiedApiEntry[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Partial<UnifiedApiEntry>;
      if (typeof rec.url !== 'string' || !isSafeHttpUrl(rec.url)) continue;
      if (typeof rec.name !== 'string' || !rec.name.trim()) continue;
      validSaved.push({
        id: typeof rec.id === 'string' && rec.id ? rec.id : `custom:${rec.name.slice(0, 24)}`,
        source:
          rec.source === 'featured' || rec.source === 'public' || rec.source === 'custom'
            ? rec.source
            : 'custom',
        name: rec.name.trim().slice(0, 80),
        category: typeof rec.category === 'string' && rec.category.trim() ? rec.category.trim().slice(0, 40) : 'Custom',
        description: typeof rec.description === 'string' ? rec.description.trim().slice(0, 200) : '',
        url: rec.url.trim(),
        auth:
          rec.auth === 'No' || rec.auth === 'apiKey' || rec.auth === 'OAuth' || rec.auth === 'Unknown'
            ? rec.auth
            : 'No',
        keywords: Array.isArray(rec.keywords)
          ? rec.keywords.filter((k): k is string => typeof k === 'string' && k.trim().length >= 2).slice(0, 20)
          : buildKeywordsFromMeta(rec.name, rec.category ?? 'Custom', rec.description ?? ''),
        enabled: rec.enabled !== false,
      });
    }

    if (validSaved.length === 0) return defaults;
    const savedUrls = new Set(validSaved.map((e) => e.url));
    const missingDefaults = defaults.filter((d) => !savedUrls.has(d.url));
    return [...validSaved, ...missingDefaults];
  } catch {
    return defaults;
  }
}

export function saveApiHubPool(pool: UnifiedApiEntry[]): void {
  if (typeof window === 'undefined') return;
  try {
    // Store only public metadata & URLs (never API keys or tokens).
    window.localStorage.setItem(API_HUB_STORAGE_KEY, JSON.stringify(pool.slice(0, 120)));
  } catch {
    // Ignore storage quota failures silently.
  }
}

/**
 * Autonomously selects the best matching safe keyless GET APIs from the unified pool
 * when a prompt genuinely benefits from live external data.
 */
export function autoSelectApisForPrompt(
  prompt: string,
  pool: UnifiedApiEntry[],
  options: { maxCalls?: number; excludeUrls?: string[] } = {}
): AutoSelectedApiCall[] {
  const lower = prompt.trim().toLowerCase();
  if (!lower || lower.length < 4) return [];

  // Skip pure creative/local coding tasks unless the prompt asks for live facts/rates/weather/etc.
  const maxCalls = Math.min(4, Math.max(1, options.maxCalls ?? 3));
  const excluded = new Set((options.excludeUrls ?? []).map((u) => u.trim().replace(/\/+$/, '').toLowerCase()));
  const promptTokens = new Set(tokenizeWords(lower));

  const scored: AutoSelectedApiCall[] = [];
  for (const api of pool) {
    if (!api.enabled || api.auth !== 'No' || !isSafeHttpUrl(api.url)) continue;
    const normUrl = api.url.trim().replace(/\/+$/, '').toLowerCase();
    if (excluded.has(normUrl)) continue;

    let score = 0;
    const matchedReasons: string[] = [];

    const apiNameLower = api.name.toLowerCase();
    if (apiNameLower.length >= 4 && lower.includes(apiNameLower)) {
      score += 8;
      matchedReasons.push(`name "${api.name}"`);
    }

    for (const kw of api.keywords) {
      const k = kw.toLowerCase().trim();
      if (!k) continue;
      if (k.includes(' ')) {
        if (lower.includes(k)) {
          score += 6;
          matchedReasons.push(k);
        }
      } else if (promptTokens.has(k)) {
        // Explicit curated keyword hits weigh higher than generic description tokens.
        const isFeatured =
          api.source === 'featured' &&
          Object.values(FEATURED_KEYWORDS).some((arr) => arr.includes(k));
        score += isFeatured ? 4 : 2.5;
        matchedReasons.push(k);
      }
    }

    const catLower = api.category.toLowerCase();
    if (catLower.length >= 4 && promptTokens.has(catLower)) {
      score += 2;
      matchedReasons.push(catLower);
    }

    // Require strong relevance so unrelated prompts never fire unnecessary API calls.
    const minScore = api.source === 'custom' ? 3 : 4;
    if (score >= minScore) {
      const uniqueReasons = Array.from(new Set(matchedReasons)).slice(0, 3);
      scored.push({
        id: api.id,
        label: api.name,
        url: api.url,
        source: api.source,
        score,
        reason: uniqueReasons.join(', ') || api.category,
      });
    }
  }

  return scored.sort((a, b) => b.score - a.score).slice(0, maxCalls);
}
