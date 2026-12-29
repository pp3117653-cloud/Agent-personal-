import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Copy,
  Globe,
  Search,
  Server,
  Sparkles,
  Wrench,
} from 'lucide-react';
import {
  AGENT_TOOLS,
  CLIENT_ROUTES,
  SYSTEM_API_ROUTES,
  type ClientRouteEntry,
} from '../utils/agentRouter';

export interface RoutesMapViewProps {
  armedApiCount: number;
  connectedPairedCount: number;
  memoryCount: number;
  deliverablesCount: number;
  onNavigateRoute: (route: ClientRouteEntry) => void;
  onAskAiToUse: (promptText: string) => void;
}

type FilterGroup = 'all' | 'tools' | 'app' | 'api';

export function RoutesMapView({
  armedApiCount,
  connectedPairedCount,
  memoryCount,
  deliverablesCount,
  onNavigateRoute,
  onAskAiToUse,
}: RoutesMapViewProps) {
  const [filter, setFilter] = useState<FilterGroup>('all');
  const [query, setQuery] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const q = query.trim().toLowerCase();

  const filteredTools = useMemo(() => {
    if (filter !== 'all' && filter !== 'tools') return [];
    if (!q) return AGENT_TOOLS;
    return AGENT_TOOLS.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.group.toLowerCase().includes(q) ||
        t.route.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q)
    );
  }, [filter, q]);

  const filteredAppRoutes = useMemo(() => {
    if (filter !== 'all' && filter !== 'app') return [];
    if (!q) return CLIENT_ROUTES;
    return CLIENT_ROUTES.filter(
      (r) =>
        r.label.toLowerCase().includes(q) ||
        r.path.toLowerCase().includes(q) ||
        r.group.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q)
    );
  }, [filter, q]);

  const filteredApiRoutes = useMemo(() => {
    if (filter !== 'all' && filter !== 'api') return [];
    if (!q) return SYSTEM_API_ROUTES;
    return SYSTEM_API_ROUTES.filter(
      (r) =>
        r.path.toLowerCase().includes(q) ||
        r.method.toLowerCase().includes(q) ||
        r.group.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q)
    );
  }, [filter, q]);

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((c) => (c === key ? null : c)), 1400);
    } catch {
      // Clipboard may be unavailable in restricted contexts.
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-6 sm:px-10 py-10 space-y-8">
      <div className="space-y-1.5">
        <h1 className="text-2xl font-display font-bold text-ink">Connected Routes & AI Tools</h1>
        <p className="text-sm text-ink-secondary leading-relaxed max-w-2xl">
          Every room, studio, backend API route, and tool is wired into a single dispatcher so your connected AI model can call any of them directly from Chat.
        </p>
      </div>

      {/* Live Totals */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'AI-Callable Tools', value: AGENT_TOOLS.length, detail: 'All wired to Chat' },
          { label: 'App URL Routes', value: CLIENT_ROUTES.length, detail: 'Direct deep links' },
          { label: 'Server API Routes', value: SYSTEM_API_ROUTES.length, detail: 'SSRF-guarded' },
          {
            label: 'Live Context',
            value: armedApiCount + connectedPairedCount + memoryCount + deliverablesCount,
            detail: `${armedApiCount} APIs · ${deliverablesCount} files`,
          },
        ].map((stat) => (
          <div
            key={stat.label}
            className="p-4 rounded-xl bg-panel border border-hairline space-y-0.5"
          >
            <div className="text-2xl font-display font-bold tabular-nums text-ink">{stat.value}</div>
            <div className="text-xs font-medium text-ink">{stat.label}</div>
            <div className="text-[11px] text-ink-muted">{stat.detail}</div>
          </div>
        ))}
      </div>

      {/* Search & Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 bg-subtle p-1 rounded-lg self-start flex-wrap">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'tools', label: `AI Tools (${AGENT_TOOLS.length})` },
              { id: 'app', label: `App Routes (${CLIENT_ROUTES.length})` },
              { id: 'api', label: `API Routes (${SYSTEM_API_ROUTES.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                filter === tab.id
                  ? 'bg-panel text-ink shadow-2xs'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter routes or tools…"
            aria-label="Filter connected routes and tools"
            className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-hairline bg-panel text-ink placeholder:text-ink-muted focus:outline-none focus:border-strong"
          />
        </div>
      </div>

      {/* AI Tools */}
      {filteredTools.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-ink-muted">
            <Wrench className="w-3.5 h-3.5 text-[#2554E8] dark:text-[#5687FF]" />
            <span>AI-Callable Tools ({filteredTools.length})</span>
          </div>
          <div className="bg-panel border border-hairline rounded-2xl divide-y divide-[#EAEAE6] dark:divide-[#262B35] overflow-hidden">
            {filteredTools.map((tool) => (
              <div
                key={tool.name}
                className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-subtle/40 transition-colors"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <code className="text-xs font-mono font-semibold text-ink">{tool.name}</code>
                    <span className="text-[11px] text-ink-muted">{tool.group} · {tool.execution}</span>
                    <code className="text-[11px] font-mono text-ink-muted truncate">{tool.route}</code>
                  </div>
                  <p className="text-xs text-ink-secondary">{tool.description}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleCopy(`tool:${tool.name}`, `${tool.name} ${tool.argsSchema}`)}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded-md border border-hairline text-ink-secondary hover:text-ink hover:bg-subtle"
                  >
                    {copiedKey === `tool:${tool.name}` ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                    {copiedKey === `tool:${tool.name}` ? 'Copied' : 'Schema'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onAskAiToUse(`Use the "${tool.name}" tool to demonstrate what it can do and summarize the result clearly.`)
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md bg-[#2554E8] dark:bg-[#5687FF] text-white hover:opacity-90"
                  >
                    <Sparkles className="w-3 h-3" />
                    Test in Chat
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* App URL Routes */}
      {filteredAppRoutes.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-ink-muted">
            <Globe className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>App URL Routes ({filteredAppRoutes.length})</span>
          </div>
          <div className="bg-panel border border-hairline rounded-2xl divide-y divide-[#EAEAE6] dark:divide-[#262B35] overflow-hidden">
            {filteredAppRoutes.map((route) => (
              <div
                key={route.id}
                className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-subtle/40 transition-colors"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-ink">{route.label}</span>
                    <code className="text-[11px] font-mono text-[#2554E8] dark:text-[#5687FF]">{route.path}</code>
                    <span className="text-[11px] text-ink-muted">{route.group}</span>
                  </div>
                  <p className="text-xs text-ink-secondary">{route.description}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleCopy(`app:${route.path}`, route.path)}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded-md border border-hairline text-ink-secondary hover:text-ink hover:bg-subtle"
                  >
                    {copiedKey === `app:${route.path}` ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                    Copy
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateRoute(route)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md border border-strong text-ink hover:bg-subtle"
                  >
                    Open
                    <ArrowUpRight className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Server API Routes */}
      {filteredApiRoutes.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-ink-muted">
            <Server className="w-3.5 h-3.5 text-ink-secondary" />
            <span>Server API Routes ({filteredApiRoutes.length})</span>
          </div>
          <div className="bg-panel border border-hairline rounded-2xl divide-y divide-[#EAEAE6] dark:divide-[#262B35] overflow-hidden">
            {filteredApiRoutes.map((route) => (
              <div
                key={`${route.method}:${route.path}`}
                className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-subtle/40 transition-colors"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`text-[10px] font-mono font-bold ${
                        route.method === 'GET'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-[#2554E8] dark:text-[#5687FF]'
                      }`}
                    >
                      {route.method}
                    </span>
                    <code className="text-xs font-mono text-ink">{route.path}</code>
                    <span className="text-[11px] text-ink-muted">{route.group}</span>
                  </div>
                  <p className="text-xs text-ink-secondary">{route.description}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopy(`api:${route.method}:${route.path}`, route.path)}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded-md border border-hairline text-ink-secondary hover:text-ink hover:bg-subtle shrink-0 self-start sm:self-center"
                >
                  {copiedKey === `api:${route.method}:${route.path}` ? (
                    <Check className="w-3 h-3 text-emerald-600" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  Copy
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
