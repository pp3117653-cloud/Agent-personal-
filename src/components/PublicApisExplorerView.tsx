import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  Globe,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
} from 'lucide-react';
import {
  APIS_GURU_URL,
  FEATURED_KEYLESS_ENDPOINTS,
  PUBLIC_APIS_REPO_URL,
  filterPublicApis,
  type PublicApiEntry,
} from '../utils/publicApisParser';
import { isSafeHttpUrl } from '../utils/urlGuard';

interface PublicApisExplorerViewProps {
  onSendContextToWorkspace: (promptText: string) => void;
  agentPoolUrls?: string[];
  onToggleAgentPoolApi?: (entry: PublicApiEntry) => void;
}

interface CatalogResponse {
  ok?: boolean;
  source?: string;
  cached?: boolean;
  fetchedAt?: string;
  totalCount?: number;
  categories?: string[];
  entries?: PublicApiEntry[];
  error?: string;
}

interface ProxyResponse {
  ok?: boolean;
  status?: number;
  statusText?: string;
  contentType?: string;
  finalUrl?: string;
  durationMs?: number;
  sizeBytes?: number;
  truncated?: boolean;
  body?: string;
  error?: string;
}

const PAGE_SIZE = 48;

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

function tryPrettyJson(body: string, contentType?: string): string {
  const trimmed = body.trim();
  if (
    contentType?.toLowerCase().includes('json') ||
    trimmed.startsWith('{') ||
    trimmed.startsWith('[')
  ) {
    try {
      return JSON.stringify(JSON.parse(trimmed), null, 2);
    } catch {
      return body;
    }
  }
  return body;
}

export function PublicApisExplorerView({
  onSendContextToWorkspace,
  agentPoolUrls = [],
  onToggleAgentPoolApi,
}: PublicApisExplorerViewProps) {
  const testerRef = useRef<HTMLElement | null>(null);
  const poolUrlSet = useMemo(
    () => new Set(agentPoolUrls.map((u) => u.trim().replace(/\/+$/, '').toLowerCase())),
    [agentPoolUrls]
  );

  // Live GET API Tester state
  const [testUrl, setTestUrl] = useState(FEATURED_KEYLESS_ENDPOINTS[5].url); // Frankfurter FX default
  const [activePresetId, setActivePresetId] = useState<string>(FEATURED_KEYLESS_ENDPOINTS[5].id);
  const [testing, setTesting] = useState(false);
  const [proxyResult, setProxyResult] = useState<ProxyResponse | null>(null);
  const [copiedBody, setCopiedBody] = useState(false);

  // Live public-apis/public-apis Catalog state
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState('');
  const [catalogEntries, setCatalogEntries] = useState<PublicApiEntry[]>([]);
  const [catalogCategories, setCatalogCategories] = useState<string[]>([]);
  const [catalogFetchedAt, setCatalogFetchedAt] = useState<string | null>(null);
  const [catalogCached, setCatalogCached] = useState(false);

  // Directory filter state
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [authFilter, setAuthFilter] = useState<'All' | 'No' | 'apiKey' | 'OAuth'>('All');
  const [httpsOnly, setHttpsOnly] = useState(true);
  const [corsOnly, setCorsOnly] = useState(false);
  const [page, setPage] = useState(1);

  const loadCatalog = useCallback(async () => {
    setCatalogLoading(true);
    setCatalogError('');
    try {
      const res = await fetch('/api/public-apis/catalog');
      const data = (await res.json()) as CatalogResponse;
      if (!res.ok || !data.ok || !Array.isArray(data.entries)) {
        setCatalogError(data.error || 'Could not load the live public-apis catalog.');
        return;
      }
      setCatalogEntries(data.entries);
      setCatalogCategories(Array.isArray(data.categories) ? data.categories : []);
      setCatalogFetchedAt(data.fetchedAt ?? null);
      setCatalogCached(Boolean(data.cached));
    } catch (err) {
      setCatalogError(
        err instanceof Error ? err.message : 'Network error loading the live public-apis catalog.'
      );
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  const runLiveFetch = useCallback(async (urlToFetch: string) => {
    const clean = urlToFetch.trim();
    if (!clean) return;
    setTesting(true);
    setProxyResult(null);
    try {
      const res = await fetch('/api/public-apis/proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: clean }),
      });
      const data = (await res.json()) as ProxyResponse;
      if (!res.ok && data.error) {
        setProxyResult({ ok: false, error: data.error, durationMs: data.durationMs });
      } else {
        setProxyResult(data);
      }
    } catch (err) {
      setProxyResult({
        ok: false,
        error: err instanceof Error ? err.message : 'Network error calling live API proxy.',
      });
    } finally {
      setTesting(false);
    }
  }, []);

  const handleTestFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setActivePresetId('');
    void runLiveFetch(testUrl);
  };

  const handleSelectPreset = (id: string, url: string) => {
    setActivePresetId(id);
    setTestUrl(url);
    void runLiveFetch(url);
  };

  const handleTestFromCatalog = (entry: PublicApiEntry) => {
    setActivePresetId('');
    setTestUrl(entry.url);
    testerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    void runLiveFetch(entry.url);
  };

  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const entry of catalogEntries) {
      counts.set(entry.category, (counts.get(entry.category) ?? 0) + 1);
    }
    return counts;
  }, [catalogEntries]);

  const filteredEntries = useMemo(
    () =>
      filterPublicApis(catalogEntries, {
        query,
        category,
        authFilter,
        httpsOnly,
        corsOnly,
      }),
    [catalogEntries, query, category, authFilter, httpsOnly, corsOnly]
  );

  const totalPages = Math.max(1, Math.ceil(filteredEntries.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);

  useEffect(() => {
    setPage(1);
  }, [query, category, authFilter, httpsOnly, corsOnly]);

  const pageEntries = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredEntries.slice(start, start + PAGE_SIZE);
  }, [filteredEntries, safePage]);

  const formattedBody = useMemo(() => {
    if (!proxyResult?.body) return '';
    return tryPrettyJson(proxyResult.body, proxyResult.contentType);
  }, [proxyResult]);

  const handleCopyBody = async () => {
    if (!formattedBody) return;
    try {
      await navigator.clipboard.writeText(formattedBody);
      setCopiedBody(true);
      setTimeout(() => setCopiedBody(false), 1500);
    } catch {
      // clipboard denied silently
    }
  };

  const hasActiveFilters =
    query.trim().length > 0 || category !== 'All' || authFilter !== 'All' || !httpsOnly || corsOnly;

  return (
    <div className="space-y-8">
      {/* SECTION 1: LIVE INTERNET API TESTER (GET) */}
      <section
        ref={testerRef}
        className="p-5 sm:p-6 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-4 scroll-mt-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="space-y-1 max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-mono text-zinc-500 dark:text-zinc-400">
              <Globe className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span>Live Internet Access · Public GET Tester</span>
            </div>
            <h2 className="text-base font-display font-semibold text-zinc-900 dark:text-zinc-100">
              Query any public internet API live
            </h2>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Test open REST/JSON endpoints through the built-in SSRF-guarded GET proxy, then send
              the live response straight into the AI Workspace.
            </p>
          </div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-mono text-zinc-500 dark:text-zinc-400 shrink-0">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>GET-only · 64 KB cap · 8s timeout</span>
          </div>
        </div>

        <form onSubmit={handleTestFormSubmit} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <div className="flex items-center gap-2 flex-1 min-w-0 px-3 py-2 rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 focus-within:border-zinc-500 dark:focus-within:border-zinc-400 transition-colors">
            <span className="text-[11px] font-mono font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
              GET
            </span>
            <input
              type="url"
              value={testUrl}
              onChange={(e) => {
                setTestUrl(e.target.value);
                setActivePresetId('');
              }}
              placeholder="https://api.example.com/endpoint"
              aria-label="Public API URL to fetch"
              className="flex-1 min-w-0 bg-transparent text-xs font-mono text-zinc-900 dark:text-zinc-100 outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={testing || !testUrl.trim()}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 rounded-md hover:opacity-90 disabled:opacity-50 shrink-0"
          >
            {testing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3 h-3" />}
            Fetch Live
          </button>
        </form>

        {/* 18 Featured Keyless Endpoints across categories */}
        <div className="space-y-2">
          <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
            Quick-launch keyless endpoints ({FEATURED_KEYLESS_ENDPOINTS.length} categories)
          </div>
          <div className="flex flex-wrap gap-1.5">
            {FEATURED_KEYLESS_ENDPOINTS.map((preset) => {
              const selected = activePresetId === preset.id;
              const shortLabel = preset.name
                .replace(
                  /\s+(Instant Answer|REST Summary|News API|Live|Forecast|Exchange Rates|Simple Price|Top Stories|Search|API|Open Access|Show Search|Registry Package|Recipes|Works Search)$/i,
                  ''
                )
                .replace(/^Free\s+/i, '');
              return (
                <button
                  key={preset.id}
                  type="button"
                  title={`${preset.name} — ${preset.description}`}
                  onClick={() => handleSelectPreset(preset.id, preset.url)}
                  className={`px-2.5 py-1.5 text-[11px] font-medium rounded-md border transition-colors whitespace-nowrap ${
                    selected
                      ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 border-zinc-900 dark:border-zinc-100'
                      : 'bg-zinc-50 dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600'
                  }`}
                >
                  <span className={selected ? 'text-zinc-300 dark:text-zinc-600' : 'text-zinc-500 dark:text-zinc-500'}>
                    {preset.category}:
                  </span>{' '}
                  {shortLabel}
                </button>
              );
            })}
          </div>
        </div>

        {/* Live Response Viewer */}
        {proxyResult && (
          <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 overflow-hidden">
            {proxyResult.error ? (
              <div className="p-3.5 text-xs text-red-700 dark:text-red-400 bg-red-50/70 dark:bg-red-950/30">
                {proxyResult.error}
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 bg-zinc-900 text-zinc-300 border-b border-zinc-800 text-[11px] font-mono tabular-nums">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
                    <span
                      className={
                        proxyResult.status && proxyResult.status >= 200 && proxyResult.status < 300
                          ? 'text-emerald-400 font-semibold'
                          : 'text-amber-400 font-semibold'
                      }
                    >
                      HTTP {proxyResult.status} {proxyResult.statusText}
                    </span>
                    <span className="text-zinc-400">{proxyResult.durationMs ?? 0} ms</span>
                    <span className="text-zinc-400">{formatBytes(proxyResult.sizeBytes)}</span>
                    {proxyResult.truncated && (
                      <span className="text-amber-300">Truncated at 64 KB</span>
                    )}
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleCopyBody()}
                      className="inline-flex items-center gap-1 text-zinc-300 hover:text-white"
                    >
                      {copiedBody ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                      {copiedBody ? 'Copied' : 'Copy'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onSendContextToWorkspace(
                          `Analyze this live public API response from ${proxyResult.finalUrl || testUrl} and summarize key insights or build code using it:\n\n\`\`\`json\n${formattedBody.slice(0, 4000)}\n\`\`\``
                        )
                      }
                      className="inline-flex items-center gap-1 text-blue-400 hover:text-blue-300 font-sans font-semibold"
                    >
                      Send response to Workspace
                      <ArrowUpRight className="w-3 h-3" />
                    </button>
                  </div>
                </div>
                <pre className="p-3.5 max-h-72 overflow-auto bg-zinc-950 text-zinc-100 font-mono text-[11px] leading-relaxed whitespace-pre-wrap break-words">
                  {formattedBody || '(empty response body)'}
                </pre>
              </>
            )}
          </div>
        )}

        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
          Security note: Requests are strictly GET-only with no cookies or credentials, private/localhost
          hosts are blocked on every redirect hop. Private, paywalled, or key-gated APIs still require
          your own account API key or OAuth token.
        </p>
      </section>

      {/* SECTION 2: FULL LIVE PUBLIC APIS DIRECTORY */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-lg font-display font-semibold text-zinc-900 dark:text-zinc-100">
              All Public APIs Directory
            </h2>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              {catalogLoading ? (
                'Fetching live index from github.com/public-apis/public-apis…'
              ) : catalogError ? (
                'Directory unavailable right now.'
              ) : (
                <>
                  Live from{' '}
                  {isSafeHttpUrl(PUBLIC_APIS_REPO_URL) && (
                    <a
                      href={PUBLIC_APIS_REPO_URL}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="text-blue-600 dark:text-blue-400 hover:underline font-mono"
                    >
                      public-apis/public-apis
                    </a>
                  )}{' '}
                  ·{' '}
                  <span className="font-mono tabular-nums font-medium text-zinc-800 dark:text-zinc-200">
                    {catalogEntries.length.toLocaleString()}
                  </span>{' '}
                  APIs across{' '}
                  <span className="font-mono tabular-nums font-medium text-zinc-800 dark:text-zinc-200">
                    {catalogCategories.length}
                  </span>{' '}
                  categories
                  {catalogFetchedAt
                    ? ` · ${catalogCached ? 'cached' : 'synced'} ${new Date(catalogFetchedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                    : ''}
                  .
                </>
              )}
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {isSafeHttpUrl(APIS_GURU_URL) && (
              <a
                href={APIS_GURU_URL}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex items-center gap-1 text-xs text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
              >
                OpenAPI specs (APIs.guru)
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
            <button
              type="button"
              onClick={() => void loadCatalog()}
              disabled={catalogLoading}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 disabled:opacity-50"
            >
              <RefreshCw className={`w-3 h-3 ${catalogLoading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="p-4 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
            <div className="relative md:col-span-5">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search API name, category, description, or URL…"
                aria-label="Search public APIs catalog"
                className="w-full pl-8 pr-3 py-2 text-xs rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
              />
            </div>

            <div className="md:col-span-4">
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                aria-label="Filter by category"
                className="w-full px-3 py-2 text-xs rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-800 dark:text-zinc-200"
              >
                <option value="All">All categories ({catalogEntries.length.toLocaleString()})</option>
                {catalogCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat} ({categoryCounts.get(cat) ?? 0})
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3">
              <select
                value={authFilter}
                onChange={(e) =>
                  setAuthFilter(e.target.value as 'All' | 'No' | 'apiKey' | 'OAuth')
                }
                aria-label="Filter by authentication"
                className="w-full px-3 py-2 text-xs rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-800 dark:text-zinc-200"
              >
                <option value="All">Auth: All</option>
                <option value="No">Auth: None (free open)</option>
                <option value="apiKey">Auth: API Key</option>
                <option value="OAuth">Auth: OAuth</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs">
            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-zinc-700 dark:text-zinc-300">
                <input
                  type="checkbox"
                  checked={httpsOnly}
                  onChange={(e) => setHttpsOnly(e.target.checked)}
                  className="w-3.5 h-3.5 accent-zinc-900 dark:accent-zinc-100"
                />
                HTTPS only
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-zinc-700 dark:text-zinc-300">
                <input
                  type="checkbox"
                  checked={corsOnly}
                  onChange={(e) => setCorsOnly(e.target.checked)}
                  className="w-3.5 h-3.5 accent-zinc-900 dark:accent-zinc-100"
                />
                CORS: Yes
              </label>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setCategory('All');
                    setAuthFilter('All');
                    setHttpsOnly(true);
                    setCorsOnly(false);
                  }}
                  className="text-blue-600 dark:text-blue-400 hover:underline font-medium"
                >
                  Reset filters
                </button>
              )}
            </div>
            <div className="font-mono text-[11px] text-zinc-500 tabular-nums">
              {filteredEntries.length.toLocaleString()} matching · Page {safePage} of {totalPages}
            </div>
          </div>
        </div>

        {/* States */}
        {catalogLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {Array.from({ length: 9 }).map((_, idx) => (
              <div
                key={idx}
                className="h-32 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 animate-pulse p-4 space-y-2.5"
              >
                <div className="h-3 w-24 rounded bg-zinc-200 dark:bg-zinc-800" />
                <div className="h-4 w-40 rounded bg-zinc-200 dark:bg-zinc-800" />
                <div className="h-3 w-full rounded bg-zinc-100 dark:bg-zinc-800/70" />
              </div>
            ))}
          </div>
        ) : catalogError ? (
          <div className="p-6 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/60 dark:bg-red-950/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-red-700 dark:text-red-400">{catalogError}</p>
            <button
              type="button"
              onClick={() => void loadCatalog()}
              className="px-3 py-1.5 text-xs font-semibold rounded-md bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 shrink-0"
            >
              Retry
            </button>
          </div>
        ) : pageEntries.length === 0 ? (
          <div className="p-8 text-center rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs text-zinc-500">
            No APIs match your current search and filters.
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {pageEntries.map((entry) => (
                <article
                  key={entry.id}
                  className="p-4 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl flex flex-col justify-between gap-3 hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
                      <span className="truncate">{entry.category}</span>
                      <span className="shrink-0 tabular-nums">
                        {entry.auth === 'No' ? 'No Auth' : entry.authRaw}
                        {entry.https ? ' · HTTPS' : ''}
                      </span>
                    </div>
                    <h3 className="text-sm font-display font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                      {isSafeHttpUrl(entry.url) ? (
                        <a
                          href={entry.url}
                          target="_blank"
                          rel="noreferrer noopener"
                          className="inline-flex items-center gap-1 hover:text-blue-600 dark:hover:text-blue-400 max-w-full min-w-0"
                        >
                          <span className="truncate">{entry.name}</span>
                          <ExternalLink className="w-3 h-3 shrink-0 opacity-60" />
                        </a>
                      ) : (
                        entry.name
                      )}
                    </h3>
                    <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed line-clamp-2">
                      {entry.description}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-zinc-100 dark:border-zinc-800 text-[11px] flex-wrap">
                    <div className="flex items-center gap-3 flex-wrap">
                      <button
                        type="button"
                        onClick={() => handleTestFromCatalog(entry)}
                        className="inline-flex items-center gap-1 font-medium text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white"
                      >
                        <Play className="w-3 h-3" />
                        Test Live
                      </button>
                      {onToggleAgentPoolApi && isSafeHttpUrl(entry.url) && (() => {
                        const norm = entry.url.trim().replace(/\/+$/, '').toLowerCase();
                        const inPool = poolUrlSet.has(norm);
                        return (
                          <button
                            type="button"
                            onClick={() => onToggleAgentPoolApi(entry)}
                            className={`inline-flex items-center gap-1 font-semibold transition-colors ${
                              inPool
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-zinc-800 dark:text-zinc-200 hover:text-blue-600 dark:hover:text-blue-400'
                            }`}
                          >
                            {inPool ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                            {inPool ? 'In Agent Pool' : 'Agent Pool'}
                          </button>
                        );
                      })()}
                      <button
                        type="button"
                        onClick={() =>
                          onSendContextToWorkspace(
                            `Help me integrate the "${entry.name}" API (${entry.category}) into an app.\nDocs/URL: ${entry.url}\nAuth: ${entry.authRaw} · HTTPS: ${entry.https ? 'Yes' : 'No'} · CORS: ${entry.cors}\nDescription: ${entry.description}\n\nProvide clean TypeScript fetch code, error handling, and example use cases.`
                          )
                        }
                        className="inline-flex items-center gap-1 font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        Ask AI
                        <ArrowUpRight className="w-3 h-3" />
                      </button>
                    </div>
                    <span className="font-mono text-[10px] text-zinc-400 shrink-0">
                      CORS: {entry.cors}
                    </span>
                  </div>
                </article>
              ))}
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 disabled:opacity-40"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  Previous
                </button>
                <span className="text-xs font-mono text-zinc-500 tabular-nums">
                  Page {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 disabled:opacity-40"
                >
                  Next
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
