import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { McpPermission, McpToolDescriptor } from '../types/agent';
import {
  GITHUB_EXTENSIONS,
  LIVE_CONNECTORS,
  formatSkillMarkdown,
  type AgentSkill,
  type ExtensionCategory,
  type GitHubExtensionEntry,
  type LiveConnectorId,
} from '../data/extensionsCatalog';
import { isSafeHttpUrl } from '../utils/urlGuard';
import { DIRECT_APPS, type SavedDirectApp } from '../data/directAppConnectors';
import { DirectAppsPanel } from './DirectAppsPanel';
import { PairedAppsPanel } from './PairedAppsPanel';
import { PublicApisExplorerView } from './PublicApisExplorerView';
import type { PairedProviderStatus } from '../utils/pairedApps';
import type { UnifiedApiEntry } from '../utils/apiHub';
import type { PublicApiEntry } from '../utils/publicApisParser';

type HubTab = 'all-apis' | 'paired' | 'direct' | 'live' | 'github' | 'skills' | 'custom';

interface ConnectorResponse {
  ok?: boolean;
  summary?: string;
  query?: string;
  error?: string;
  items?: Array<{
    name: string;
    url: string;
    description?: string;
    stars?: number;
    language?: string;
    score?: number;
    by?: string;
    topics?: string[];
  }>;
  data?: Record<string, unknown>;
}

interface ExtensionsHubViewProps {
  enabledConnectorIds: LiveConnectorId[];
  onToggleConnector: (id: LiveConnectorId) => void;
  skills: AgentSkill[];
  onToggleSkill: (id: string) => void;
  onAddSkill: (skill: Omit<AgentSkill, 'id' | 'isCustom'>) => void;
  onDeleteSkill: (id: string) => void;
  mcpTools: McpToolDescriptor[];
  onInstallMcpTool: (tool: Omit<McpToolDescriptor, 'id'>) => void;
  savedDirectApps: SavedDirectApp[];
  onSaveDirectApps: (next: SavedDirectApp[]) => void;
  pairedProviders: PairedProviderStatus[];
  oauthRedirectUri: string;
  onRefreshPairedStatus: () => Promise<void>;
  localBridgeUrl: string;
  onLocalBridgeUrlChange: (url: string) => void;
  localBridgeConnected: boolean;
  localBridgeUser: string | null;
  onLocalBridgeState: (connected: boolean, user: string | null) => void;
  googleCheckingAuth: boolean;
  googleSigningIn: boolean;
  googleAuthError: string;
  googleUserEmail: string | null;
  googleUserName: string | null;
  googleAccessToken: string | null;
  onGoogleSignIn: () => Promise<void>;
  onGoogleSignOut: () => Promise<void>;
  onGoogleAuthExpired: () => void;
  onSendContextToWorkspace: (promptText: string) => void;
  apiHubPool?: UnifiedApiEntry[];
  onToggleApiPoolEntry?: (id: string) => void;
  onAddCustomApiPoolEntry?: (entry: {
    name: string;
    url: string;
    category: string;
    description: string;
  }) => void;
  onRemoveApiPoolEntry?: (id: string) => void;
  onTogglePublicApiInPool?: (entry: PublicApiEntry) => void;
  autoApiEnabled?: boolean;
  onToggleAutoApi?: () => void;
}

const ALL_PERMS: McpPermission[] = ['read', 'compute', 'render', 'network', 'external_action'];

function downloadMarkdown(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function ExtensionsHubView({
  enabledConnectorIds,
  onToggleConnector,
  skills,
  onToggleSkill,
  onAddSkill,
  onDeleteSkill,
  mcpTools,
  onInstallMcpTool,
  savedDirectApps,
  onSaveDirectApps,
  pairedProviders,
  oauthRedirectUri,
  onRefreshPairedStatus,
  localBridgeUrl,
  onLocalBridgeUrlChange,
  localBridgeConnected,
  localBridgeUser,
  onLocalBridgeState,
  googleCheckingAuth,
  googleSigningIn,
  googleAuthError,
  googleUserEmail,
  googleUserName,
  googleAccessToken,
  onGoogleSignIn,
  onGoogleSignOut,
  onGoogleAuthExpired,
  onSendContextToWorkspace,
  apiHubPool = [],
  onToggleApiPoolEntry,
  onAddCustomApiPoolEntry,
  onRemoveApiPoolEntry,
  onTogglePublicApiInPool,
  autoApiEnabled = true,
  onToggleAutoApi,
}: ExtensionsHubViewProps) {
  const [tab, setTab] = useState<HubTab>('all-apis');
  const [notice, setNotice] = useState('');
  const [copiedId, setCopiedId] = useState('');

  // Unified API Hub Pool state
  const [poolSearch, setPoolSearch] = useState('');
  const [showAddPoolForm, setShowAddPoolForm] = useState(false);
  const [poolName, setPoolName] = useState('');
  const [poolUrl, setPoolUrl] = useState('');
  const [poolCategory, setPoolCategory] = useState('Custom');
  const [poolDesc, setPoolDesc] = useState('');
  const [poolFormError, setPoolFormError] = useState('');
  const [poolTestingId, setPoolTestingId] = useState<string | null>(null);
  const [poolTestResults, setPoolTestResults] = useState<
    Record<string, { ok: boolean; status?: number; durationMs?: number; preview: string }>
  >({});

  // Live connector tester state
  const [connectorInputs, setConnectorInputs] = useState<Record<string, string>>(() =>
    Object.fromEntries(LIVE_CONNECTORS.map((c) => [c.id, c.defaultInput]))
  );
  const [connectorLoading, setConnectorLoading] = useState<string | null>(null);
  const [connectorResults, setConnectorResults] = useState<Record<string, ConnectorResponse>>({});

  // GitHub Plugins & Live Search state
  const [extCategory, setExtCategory] = useState<'All' | ExtensionCategory>('All');
  const [extFilter, setExtFilter] = useState('');
  const [ghQuery, setGhQuery] = useState('mcp server');
  const [ghLoading, setGhLoading] = useState(false);
  const [ghError, setGhError] = useState('');
  const [ghLiveItems, setGhLiveItems] = useState<NonNullable<ConnectorResponse['items']>>([]);
  const [expandedSnippetId, setExpandedSnippetId] = useState<string | null>(null);

  // Skills state
  const [expandedSkillId, setExpandedSkillId] = useState<string | null>(null);
  const [newSkillName, setNewSkillName] = useState('');
  const [newSkillSummary, setNewSkillSummary] = useState('');
  const [newSkillRules, setNewSkillRules] = useState('');

  // Custom connector state
  const [customName, setCustomName] = useState('');
  const [customUrl, setCustomUrl] = useState('');
  const [customDesc, setCustomDesc] = useState('');
  const [customPerms, setCustomPerms] = useState<McpPermission[]>(['read', 'network']);
  const [customApproval, setCustomApproval] = useState(true);
  const [customError, setCustomError] = useState('');
  const [customChecking, setCustomChecking] = useState(false);

  const flashNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(''), 2800);
  };

  const copySnippet = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(''), 1500);
    } catch {
      // clipboard denied silently
    }
  };

  const isInstalled = (nameOrRepo: string) =>
    mcpTools.some(
      (t) =>
        t.name.toLowerCase() === nameOrRepo.toLowerCase() ||
        t.server.toLowerCase().includes(nameOrRepo.toLowerCase())
    );

  const filteredExtensions = useMemo(() => {
    const q = extFilter.trim().toLowerCase();
    return GITHUB_EXTENSIONS.filter((item) => {
      const catOk = extCategory === 'All' || item.category === extCategory;
      const textOk =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.repo.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.highlights.some((h) => h.toLowerCase().includes(q));
      return catOk && textOk;
    });
  }, [extCategory, extFilter]);

  const handleRunLiveConnector = async (connectorId: LiveConnectorId) => {
    setConnectorLoading(connectorId);
    try {
      const res = await fetch('/api/connectors/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          connectorId,
          input: connectorInputs[connectorId] ?? '',
        }),
      });
      const payload = (await res.json()) as ConnectorResponse;
      setConnectorResults((prev) => ({
        ...prev,
        [connectorId]: res.ok ? payload : { error: payload.error || 'Connector request failed.' },
      }));
    } catch (err) {
      setConnectorResults((prev) => ({
        ...prev,
        [connectorId]: { error: err instanceof Error ? err.message : 'Network error.' },
      }));
    } finally {
      setConnectorLoading(null);
    }
  };

  const handleLiveGitHubSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = ghQuery.trim();
    if (!q) return;
    setGhLoading(true);
    setGhError('');
    try {
      const res = await fetch('/api/connectors/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ connectorId: 'github_search', input: q }),
      });
      const payload = (await res.json()) as ConnectorResponse;
      if (!res.ok) {
        setGhError(payload.error || 'GitHub search failed.');
      } else {
        setGhLiveItems(payload.items ?? []);
      }
    } catch (err) {
      setGhError(err instanceof Error ? err.message : 'Network error.');
    } finally {
      setGhLoading(false);
    }
  };

  const handleInstallExtension = (ext: GitHubExtensionEntry) => {
    if (isInstalled(ext.repo)) return;
    onInstallMcpTool({
      name: ext.name,
      server: ext.repo,
      description: ext.description,
      permissions: ext.permissions,
      requiresApproval: ext.requiresApproval,
      enabled: true,
      endpoint: ext.url,
    });
    flashNotice(`Added "${ext.name}" to MCP Tool Registry`);
  };

  const handleAddCustomSkill = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newSkillName.trim();
    const summary = newSkillSummary.trim();
    const instructions = newSkillRules.trim();
    if (!name || !summary || !instructions) return;
    const slug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'custom-skill';
    onAddSkill({
      slug,
      name,
      summary,
      sourceRepo: 'User Custom SKILL.md',
      enabled: true,
      instructions,
    });
    setNewSkillName('');
    setNewSkillSummary('');
    setNewSkillRules('');
    flashNotice(`Created & enabled skill "${name}"`);
  };

  const handleRegisterCustomConnector = async (e: React.FormEvent) => {
    e.preventDefault();
    setCustomError('');
    const name = customName.trim();
    const url = customUrl.trim();
    const description = customDesc.trim() || 'Custom HTTPS API or MCP endpoint.';
    if (!name || !url) {
      setCustomError('Enter both a connector name and a public HTTPS URL.');
      return;
    }
    setCustomChecking(true);
    try {
      const res = await fetch('/api/mcp/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url }),
      });
      const data = (await res.json()) as { valid?: boolean; error?: string; normalizedUrl?: string };
      if (!res.ok || !data.valid) {
        setCustomError(data.error || 'Endpoint URL rejected for safety.');
        return;
      }
      onInstallMcpTool({
        name,
        server: data.normalizedUrl || url,
        description,
        permissions: customPerms.length ? customPerms : ['read'],
        requiresApproval: customApproval,
        enabled: true,
        endpoint: data.normalizedUrl || url,
      });
      setCustomName('');
      setCustomUrl('');
      setCustomDesc('');
      flashNotice(`Validated & registered "${name}"`);
    } catch (err) {
      setCustomError(err instanceof Error ? err.message : 'Unable to validate endpoint.');
    } finally {
      setCustomChecking(false);
    }
  };

  const activeSkillsCount = skills.filter((s) => s.enabled).length;
  const armedPoolCount = useMemo(
    () => apiHubPool.filter((a) => a.enabled && a.auth === 'No' && isSafeHttpUrl(a.url)).length,
    [apiHubPool]
  );
  const filteredPool = useMemo(() => {
    const q = poolSearch.trim().toLowerCase();
    if (!q) return apiHubPool;
    return apiHubPool.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q) ||
        a.description.toLowerCase().includes(q) ||
        a.url.toLowerCase().includes(q)
    );
  }, [apiHubPool, poolSearch]);

  const handleTestPoolApi = async (entry: UnifiedApiEntry) => {
    setPoolTestingId(entry.id);
    try {
      const res = await fetch('/api/public-apis/proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: entry.url }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        status?: number;
        durationMs?: number;
        body?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setPoolTestResults((prev) => ({
          ...prev,
          [entry.id]: {
            ok: false,
            durationMs: data.durationMs,
            preview: data.error || `HTTP ${res.status}`,
          },
        }));
      } else {
        setPoolTestResults((prev) => ({
          ...prev,
          [entry.id]: {
            ok: true,
            status: data.status,
            durationMs: data.durationMs,
            preview: (data.body || '').slice(0, 320),
          },
        }));
      }
    } catch (err) {
      setPoolTestResults((prev) => ({
        ...prev,
        [entry.id]: {
          ok: false,
          preview: err instanceof Error ? err.message : 'Network error.',
        },
      }));
    } finally {
      setPoolTestingId(null);
    }
  };

  const handleAddPoolApiSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPoolFormError('');
    const name = poolName.trim();
    const url = poolUrl.trim();
    if (!name || !url) {
      setPoolFormError('Enter both a name and a public HTTPS GET URL.');
      return;
    }
    if (!isSafeHttpUrl(url) || !url.toLowerCase().startsWith('https://')) {
      setPoolFormError('Only safe public HTTPS URLs are allowed in the Agent API pool.');
      return;
    }
    onAddCustomApiPoolEntry?.({
      name,
      url,
      category: poolCategory.trim() || 'Custom',
      description: poolDesc.trim() || 'Custom public HTTPS GET endpoint for autonomous agent lookups.',
    });
    setPoolName('');
    setPoolUrl('');
    setPoolCategory('Custom');
    setPoolDesc('');
    setShowAddPoolForm(false);
    flashNotice(`Added "${name}" to Agent Auto-Use API Pool`);
  };

  return (
    <div className="h-full overflow-y-auto px-6 py-8 sm:px-10 bg-zinc-50 dark:bg-zinc-950">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="space-y-2 max-w-2xl">
            <h1 className="text-2xl sm:text-3xl font-display font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
              Extensions Hub
            </h1>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Zero-API direct app connectors & scannable phone QR codes (WhatsApp, Instagram & more), live no-key API tools, GitHub MCP plugins, and portable{' '}
              <span className="font-mono text-xs">SKILL.md</span> packs.
            </p>
          </div>
          <div className="text-xs font-mono text-zinc-500 tabular-nums shrink-0">
            {(() => {
              const pairedCount =
                pairedProviders.filter((p) => p.connected).length +
                (localBridgeConnected ? 1 : 0) +
                (googleAccessToken ? 1 : 0);
              const appCount = savedDirectApps.filter((a) => a.saved).length;
              return `${pairedCount} paired · ${appCount} ${appCount === 1 ? 'shortcut' : 'shortcuts'} · ${enabledConnectorIds.length} ${enabledConnectorIds.length === 1 ? 'API' : 'APIs'} · ${activeSkillsCount} ${activeSkillsCount === 1 ? 'skill' : 'skills'}`;
            })()}
          </div>
        </div>

        {notice && (
          <div className="px-3.5 py-2 text-xs font-medium text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 rounded-lg">
            {notice}
          </div>
        )}

        {/* Sub-tabs */}
        <div
          role="tablist"
          aria-label="Extensions hub sections"
          className="flex flex-wrap items-center gap-1 border-b border-zinc-200 dark:border-zinc-800"
        >
          {(
            [
              { id: 'all-apis', label: `All APIs Hub (${armedPoolCount} armed)` },
              {
                id: 'paired',
                label: `Paired Apps (Live) (${pairedProviders.filter((p) => p.connected).length + (localBridgeConnected ? 1 : 0) + (googleAccessToken ? 1 : 0)}/${pairedProviders.length + 2})`,
              },
              { id: 'direct', label: `Direct Apps & QR (${DIRECT_APPS.length})` },
              { id: 'live', label: `Live API Tools (${LIVE_CONNECTORS.length})` },
              { id: 'github', label: `GitHub Plugins & MCP (${GITHUB_EXTENSIONS.length})` },
              { id: 'skills', label: `Agent Skills (${skills.length})` },
              { id: 'custom', label: 'Custom Connector' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`px-3.5 py-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 -mb-px ${
                tab === t.id
                  ? 'border-zinc-900 dark:border-zinc-100 text-zinc-900 dark:text-zinc-50'
                  : 'border-transparent text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* TAB 0A: LIVE OAUTH & LOCAL QR BRIDGE PAIRING */}
        {tab === 'paired' && (
          <PairedAppsPanel
            providers={pairedProviders}
            redirectUri={oauthRedirectUri}
            onRefreshStatus={onRefreshPairedStatus}
            localBridgeUrl={localBridgeUrl}
            onLocalBridgeUrlChange={onLocalBridgeUrlChange}
            localBridgeConnected={localBridgeConnected}
            localBridgeUser={localBridgeUser}
            onLocalBridgeState={onLocalBridgeState}
            googleCheckingAuth={googleCheckingAuth}
            googleSigningIn={googleSigningIn}
            googleAuthError={googleAuthError}
            googleUserEmail={googleUserEmail}
            googleUserName={googleUserName}
            googleAccessToken={googleAccessToken}
            onGoogleSignIn={onGoogleSignIn}
            onGoogleSignOut={onGoogleSignOut}
            onGoogleAuthExpired={onGoogleAuthExpired}
            onSendContextToWorkspace={onSendContextToWorkspace}
            onFlashNotice={flashNotice}
          />
        )}

        {/* TAB 0B: UNIFIED ALL APIS HUB (AGENT AUTO-USE POOL + LIVE CONNECTORS + 2,985 PUBLIC APIS) */}
        {tab === 'all-apis' && (
          <div className="space-y-8">
            {/* 1. Agent Auto-Use Pool */}
            <section className="p-5 sm:p-6 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="space-y-1 max-w-2xl">
                  <div className="flex items-center gap-2 text-xs font-mono text-zinc-500 dark:text-zinc-400">
                    <Sparkles className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    <span>Unified Agent Pool · {armedPoolCount} of {apiHubPool.length} APIs armed</span>
                  </div>
                  <h2 className="text-base font-display font-semibold text-zinc-900 dark:text-zinc-100">
                    Agent Auto-Use API Pool
                  </h2>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    Every enabled keyless HTTPS GET API here is available in one place. When Auto-API is On in Chat, the agent automatically selects and calls up to 3 relevant APIs whenever a prompt needs live data.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  {onToggleAutoApi && (
                    <button
                      type="button"
                      onClick={onToggleAutoApi}
                      aria-pressed={autoApiEnabled}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap ${
                        autoApiEnabled
                          ? 'border-blue-300 dark:border-blue-700 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                          : 'border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-600 dark:text-zinc-400'
                      }`}
                    >
                      <Sparkles className="w-3 h-3" />
                      Auto-API: {autoApiEnabled ? 'On' : 'Off'}
                    </button>
                  )}
                  {onAddCustomApiPoolEntry && (
                    <button
                      type="button"
                      onClick={() => setShowAddPoolForm((o) => !o)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:opacity-90 whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Custom API
                    </button>
                  )}
                </div>
              </div>

              {showAddPoolForm && onAddCustomApiPoolEntry && (
                <form
                  onSubmit={handleAddPoolApiSubmit}
                  className="p-4 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-950 space-y-3"
                >
                  <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    Add a public HTTPS GET API (secret-free metadata only — never paste API keys)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <input
                      type="text"
                      value={poolName}
                      onChange={(e) => setPoolName(e.target.value)}
                      placeholder="API Name (e.g., Open-Meteo Tokyo)"
                      className="px-3 py-1.5 text-xs rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                    />
                    <input
                      type="text"
                      value={poolCategory}
                      onChange={(e) => setPoolCategory(e.target.value)}
                      placeholder="Category (e.g., Weather)"
                      className="px-3 py-1.5 text-xs rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                    />
                    <input
                      type="url"
                      value={poolUrl}
                      onChange={(e) => setPoolUrl(e.target.value)}
                      placeholder="https://api.example.com/v1/data"
                      className="px-3 py-1.5 text-xs font-mono rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                    />
                  </div>
                  <input
                    type="text"
                    value={poolDesc}
                    onChange={(e) => setPoolDesc(e.target.value)}
                    placeholder="Short description & trigger keywords (helps the agent know when to call it)"
                    className="w-full px-3 py-1.5 text-xs rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                  />
                  {poolFormError && (
                    <p className="text-xs text-red-600 dark:text-red-400">{poolFormError}</p>
                  )}
                  <div className="flex items-center gap-2">
                    <button
                      type="submit"
                      className="px-3 py-1.5 text-xs font-semibold rounded-md bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900"
                    >
                      Save to Pool
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowAddPoolForm(false)}
                      className="px-3 py-1.5 text-xs text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={poolSearch}
                  onChange={(e) => setPoolSearch(e.target.value)}
                  placeholder="Filter APIs in your agent pool…"
                  aria-label="Filter APIs in agent pool"
                  className="w-full pl-8 pr-3 py-2 text-xs rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[420px] overflow-y-auto pr-1">
                {filteredPool.map((entry) => {
                  const testRes = poolTestResults[entry.id];
                  const isTesting = poolTestingId === entry.id;
                  return (
                    <article
                      key={entry.id}
                      className="p-3.5 rounded-lg border border-zinc-200/90 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/60 flex flex-col justify-between gap-2.5"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-mono uppercase text-zinc-500 truncate">
                            {entry.category} · {entry.source}
                          </span>
                          <label className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-600 dark:text-zinc-300 cursor-pointer shrink-0">
                            <input
                              type="checkbox"
                              checked={entry.enabled}
                              onChange={() => onToggleApiPoolEntry?.(entry.id)}
                              aria-label={`Allow agent to use ${entry.name}`}
                              className="w-3.5 h-3.5 accent-zinc-900 dark:accent-zinc-100"
                            />
                            {entry.enabled ? 'On' : 'Off'}
                          </label>
                        </div>
                        <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                          {entry.name}
                        </h3>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 line-clamp-2 leading-snug">
                          {entry.description}
                        </p>
                      </div>

                      <div className="space-y-2">
                        {testRes && (
                          <div
                            className={`p-2 rounded text-[10px] font-mono break-all ${
                              testRes.ok
                                ? 'bg-emerald-50 dark:bg-emerald-950/35 text-emerald-800 dark:text-emerald-300'
                                : 'bg-red-50 dark:bg-red-950/35 text-red-700 dark:text-red-400'
                            }`}
                          >
                            <div>
                              {testRes.ok ? `HTTP ${testRes.status}` : 'Error'}
                              {testRes.durationMs !== undefined ? ` · ${testRes.durationMs}ms` : ''}
                            </div>
                            <div className="line-clamp-2 mt-0.5 opacity-85">{testRes.preview}</div>
                          </div>
                        )}
                        <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-zinc-200/70 dark:border-zinc-800 text-[11px]">
                          <button
                            type="button"
                            disabled={isTesting}
                            onClick={() => void handleTestPoolApi(entry)}
                            className="inline-flex items-center gap-1 font-medium text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white disabled:opacity-50"
                          >
                            {isTesting ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Play className="w-3 h-3" />
                            )}
                            Test
                          </button>
                          {entry.source !== 'featured' && onRemoveApiPoolEntry && (
                            <button
                              type="button"
                              onClick={() => onRemoveApiPoolEntry(entry.id)}
                              aria-label={`Remove ${entry.name} from pool`}
                              className="text-zinc-400 hover:text-red-600"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>

            {/* 2. Built-in Live Connectors right inside the unified hub */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-display font-semibold text-zinc-900 dark:text-zinc-100">
                    Built-in Live Connectors ({LIVE_CONNECTORS.length})
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Dedicated no-key live tools (GitHub search, Hacker News, Open-Meteo, arXiv, Wikipedia & more) wired straight into Chat.
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {LIVE_CONNECTORS.map((conn) => {
                  const enabled = enabledConnectorIds.includes(conn.id);
                  const loading = connectorLoading === conn.id;
                  const result = connectorResults[conn.id];
                  return (
                    <article
                      key={conn.id}
                      className="p-3.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[10px] font-mono text-zinc-500 truncate">
                            {conn.category} · {conn.provider}
                          </div>
                          <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate mt-0.5">
                            {conn.name}
                          </h3>
                        </div>
                        <label className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-600 dark:text-zinc-300 cursor-pointer shrink-0">
                          <input
                            type="checkbox"
                            checked={enabled}
                            onChange={() => onToggleConnector(conn.id)}
                            className="w-3.5 h-3.5 accent-zinc-900 dark:accent-zinc-100"
                          />
                          {enabled ? 'On' : 'Off'}
                        </label>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={connectorInputs[conn.id] ?? ''}
                          onChange={(e) =>
                            setConnectorInputs((prev) => ({ ...prev, [conn.id]: e.target.value }))
                          }
                          placeholder={conn.inputPlaceholder}
                          className="flex-1 min-w-0 px-2.5 py-1 text-[11px] rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                        />
                        <button
                          type="button"
                          onClick={() => void handleRunLiveConnector(conn.id)}
                          disabled={loading}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-white bg-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 rounded-md disabled:opacity-50 shrink-0"
                        >
                          {loading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-2.5 h-2.5" />}
                          Run
                        </button>
                      </div>
                      {result && (
                        <p
                          className={`text-[11px] line-clamp-2 ${
                            result.error ? 'text-red-600 dark:text-red-400' : 'text-zinc-600 dark:text-zinc-300'
                          }`}
                        >
                          {result.error || result.summary}
                        </p>
                      )}
                    </article>
                  );
                })}
              </div>
            </section>

            {/* 3. Full Live 2,985 Public APIs Catalog */}
            <PublicApisExplorerView
              onSendContextToWorkspace={onSendContextToWorkspace}
              agentPoolUrls={apiHubPool.map((a) => a.url)}
              onToggleAgentPoolApi={onTogglePublicApiInPool}
            />
          </div>
        )}

        {/* TAB 0C: DIRECT NO-API APPS & QR HAND-OFF */}
        {tab === 'direct' && (
          <DirectAppsPanel
            savedApps={savedDirectApps}
            onSaveApps={onSaveDirectApps}
            onSendContextToWorkspace={onSendContextToWorkspace}
            onFlashNotice={flashNotice}
          />
        )}

        {/* TAB 1: LIVE API TOOLS */}
        {tab === 'live' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {LIVE_CONNECTORS.map((conn) => {
              const enabled = enabledConnectorIds.includes(conn.id);
              const result = connectorResults[conn.id];
              const loading = connectorLoading === conn.id;
              return (
                <article
                  key={conn.id}
                  className="p-5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-3.5 flex flex-col justify-between"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
                          {conn.category} · {conn.provider} · No key required
                        </div>
                        <h2 className="text-sm font-display font-semibold text-zinc-900 dark:text-zinc-100 mt-0.5">
                          {conn.name}
                        </h2>
                        <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1 leading-relaxed">
                          {conn.description}
                        </p>
                      </div>
                      <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-600 dark:text-zinc-300 cursor-pointer shrink-0">
                        <input
                          type="checkbox"
                          checked={enabled}
                          onChange={() => onToggleConnector(conn.id)}
                          aria-label={`Enable ${conn.name}`}
                          className="w-3.5 h-3.5 accent-zinc-900 dark:accent-zinc-100"
                        />
                        {enabled ? 'Active' : 'Off'}
                      </label>
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={connectorInputs[conn.id] ?? ''}
                        onChange={(e) =>
                          setConnectorInputs((prev) => ({ ...prev, [conn.id]: e.target.value }))
                        }
                        placeholder={conn.inputPlaceholder}
                        aria-label={`${conn.name} ${conn.inputLabel}`}
                        className="flex-1 min-w-0 px-3 py-1.5 text-xs rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                      />
                      <button
                        type="button"
                        onClick={() => void handleRunLiveConnector(conn.id)}
                        disabled={loading}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 rounded-md hover:opacity-90 disabled:opacity-50 shrink-0"
                      >
                        {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3 h-3" />}
                        Run
                      </button>
                    </div>

                    {result && (
                      <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-2 text-xs">
                        {result.error ? (
                          <p className="text-red-600 dark:text-red-400">{result.error}</p>
                        ) : (
                          <>
                            <p className="font-medium text-zinc-800 dark:text-zinc-200">{result.summary}</p>
                            {result.items && result.items.length > 0 && (
                              <ul className="space-y-1.5 pt-1 border-t border-zinc-200/70 dark:border-zinc-800 max-h-40 overflow-y-auto">
                                {result.items.slice(0, 5).map((item) => (
                                  <li key={item.url} className="flex items-start justify-between gap-2 text-[11px]">
                                    {isSafeHttpUrl(item.url) ? (
                                      <a
                                        href={item.url}
                                        target="_blank"
                                        rel="noreferrer noopener"
                                        className="text-blue-600 dark:text-blue-400 hover:underline truncate min-w-0"
                                      >
                                        {item.name}
                                      </a>
                                    ) : (
                                      <span className="truncate">{item.name}</span>
                                    )}
                                    <span className="font-mono text-zinc-500 shrink-0 tabular-nums">
                                      {item.stars !== undefined
                                        ? `★ ${item.stars.toLocaleString()}`
                                        : item.score !== undefined
                                          ? `${item.score} pts`
                                          : ''}
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            )}
                            <div className="flex items-center justify-between pt-1.5 border-t border-zinc-200/70 dark:border-zinc-800">
                              <button
                                type="button"
                                onClick={() =>
                                  onSendContextToWorkspace(
                                    `Analyze and build a helpful deliverable using this live ${conn.name} result:\n\n${JSON.stringify(
                                      result.items ?? result.data ?? result.summary,
                                      null,
                                      2
                                    ).slice(0, 2600)}`
                                  )
                                }
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                              >
                                Send result to Workspace
                                <ArrowUpRight className="w-3 h-3" />
                              </button>
                              {isSafeHttpUrl(conn.docsUrl) && (
                                <a
                                  href={conn.docsUrl}
                                  target="_blank"
                                  rel="noreferrer noopener"
                                  className="text-[11px] text-zinc-500 hover:underline"
                                >
                                  API docs
                                </a>
                              )}
                            </div>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* TAB 2: GITHUB PLUGINS & MCP REGISTRY */}
        {tab === 'github' && (
          <div className="space-y-6">
            {/* Live GitHub Discovery Search */}
            <section className="p-5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-display font-semibold text-zinc-900 dark:text-zinc-100">
                    Discover live on GitHub
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Query GitHub’s live API for any MCP server, plugin, agent skill, or free API library.
                  </p>
                </div>
              </div>
              <form onSubmit={handleLiveGitHubSearch} className="flex items-center gap-2">
                <div className="relative flex-1 min-w-0">
                  <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={ghQuery}
                    onChange={(e) => setGhQuery(e.target.value)}
                    placeholder="e.g., mcp server postgres, agent skills, awesome-apis"
                    aria-label="Search GitHub repositories live"
                    className="w-full pl-8 pr-3 py-2 text-xs rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                  />
                </div>
                <button
                  type="submit"
                  disabled={ghLoading}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 rounded-md disabled:opacity-50 shrink-0"
                >
                  {ghLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Search GitHub'}
                </button>
              </form>
              {ghError && <p className="text-xs text-red-600 dark:text-red-400">{ghError}</p>}
              {ghLiveItems.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                  {ghLiveItems.map((repo) => {
                    const installed = isInstalled(repo.name);
                    return (
                      <div
                        key={repo.url}
                        className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950 flex flex-col justify-between gap-2"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            {isSafeHttpUrl(repo.url) ? (
                              <a
                                href={repo.url}
                                target="_blank"
                                rel="noreferrer noopener"
                                className="inline-flex items-center gap-1 text-xs font-mono font-semibold text-blue-600 dark:text-blue-400 hover:underline truncate max-w-full min-w-0"
                              >
                                <span className="truncate">{repo.name}</span>
                                <ExternalLink className="w-3 h-3 shrink-0" />
                              </a>
                            ) : (
                              <span className="text-xs font-mono truncate">{repo.name}</span>
                            )}
                            <span className="text-[11px] font-mono text-zinc-500 tabular-nums shrink-0">
                              ★ {(repo.stars ?? 0).toLocaleString()}
                            </span>
                          </div>
                          <p className="text-[11px] text-zinc-600 dark:text-zinc-400 line-clamp-2">
                            {repo.description}
                          </p>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="text-zinc-500 font-mono">{repo.language || 'Repo'}</span>
                          <button
                            type="button"
                            disabled={installed}
                            onClick={() => {
                              onInstallMcpTool({
                                name: repo.name,
                                server: repo.url,
                                description: repo.description || 'Discovered via live GitHub search.',
                                permissions: ['read', 'network'],
                                requiresApproval: true,
                                enabled: true,
                                endpoint: repo.url,
                              });
                              flashNotice(`Added ${repo.name} to MCP Tool Registry`);
                            }}
                            className="font-semibold text-zinc-900 dark:text-zinc-100 disabled:text-emerald-600 hover:underline"
                          >
                            {installed ? 'Installed' : '+ Add to MCP'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Curated Directory Controls */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    'All',
                    'Coding Agent',
                    'Deep Research',
                    'Document Parser',
                    'MCP Server',
                    'Plugin',
                    'Skill Pack',
                    'API Directory',
                  ] as const
                ).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setExtCategory(cat)}
                    className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      extCategory === cat
                        ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                        : 'bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={extFilter}
                onChange={(e) => setExtFilter(e.target.value)}
                placeholder="Filter curated list…"
                aria-label="Filter curated GitHub extensions"
                className="w-full sm:w-56 px-3 py-1.5 text-xs rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredExtensions.map((ext) => {
                const installed = isInstalled(ext.repo);
                const snippetOpen = expandedSnippetId === ext.id;
                return (
                  <article
                    key={ext.id}
                    className="p-4 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-2.5 flex flex-col justify-between"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-zinc-500">
                        <span>{ext.category}</span>
                        <span>{ext.requiresApproval ? 'Approval gated' : 'Read / safe'}</span>
                      </div>
                      <h3 className="text-sm font-display font-semibold text-zinc-900 dark:text-zinc-100">
                        {ext.name}
                      </h3>
                      {isSafeHttpUrl(ext.url) && (
                        <a
                          href={ext.url}
                          target="_blank"
                          rel="noreferrer noopener"
                          className="inline-flex items-center gap-1 text-[11px] font-mono text-blue-600 dark:text-blue-400 hover:underline max-w-full min-w-0"
                        >
                          <span className="truncate">{ext.repo}</span>
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </a>
                      )}
                      <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                        {ext.description}
                      </p>
                      <div className="text-[11px] text-zinc-500 pt-0.5">
                        {ext.highlights.join(' · ')}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setExpandedSnippetId(snippetOpen ? null : ext.id)}
                          className="inline-flex items-center gap-1 text-[11px] text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                        >
                          {snippetOpen ? 'Hide config' : 'Config snippet'}
                          {snippetOpen ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                        </button>
                        <button
                          type="button"
                          disabled={installed}
                          onClick={() => handleInstallExtension(ext)}
                          className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors ${
                            installed
                              ? 'text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40'
                              : 'text-white bg-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 hover:opacity-90'
                          }`}
                        >
                          {installed ? 'Installed in MCP' : 'Install to MCP'}
                        </button>
                      </div>
                      {snippetOpen && (
                        <div className="relative">
                          <pre className="p-2.5 pr-9 rounded-md bg-zinc-950 text-zinc-100 font-mono text-[11px] overflow-x-auto leading-relaxed">
                            {ext.mcpConfigSnippet}
                          </pre>
                          <button
                            type="button"
                            onClick={() => void copySnippet(ext.id, ext.mcpConfigSnippet)}
                            aria-label={`Copy config for ${ext.name}`}
                            className="absolute top-2 right-2 p-1 rounded text-zinc-400 hover:text-white"
                          >
                            {copiedId === ext.id ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 3: AGENT SKILLS (SKILL.md) */}
        {tab === 'skills' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {skills.map((skill) => {
                const open = expandedSkillId === skill.id;
                const md = formatSkillMarkdown(skill);
                return (
                  <article
                    key={skill.id}
                    className="p-4 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-[11px] font-mono text-zinc-500 truncate">
                          {skill.slug} · {skill.sourceRepo}
                        </div>
                        <h3 className="text-sm font-display font-semibold text-zinc-900 dark:text-zinc-100 mt-0.5">
                          {skill.name}
                        </h3>
                        <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1 leading-relaxed">
                          {skill.summary}
                        </p>
                      </div>
                      <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-600 dark:text-zinc-300 cursor-pointer shrink-0">
                        <input
                          type="checkbox"
                          checked={skill.enabled}
                          onChange={() => onToggleSkill(skill.id)}
                          aria-label={`Toggle skill ${skill.name}`}
                          className="w-3.5 h-3.5 accent-zinc-900 dark:accent-zinc-100"
                        />
                        {skill.enabled ? 'On' : 'Off'}
                      </label>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                      <button
                        type="button"
                        onClick={() => setExpandedSkillId(open ? null : skill.id)}
                        className="inline-flex items-center gap-1 text-[11px] text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                      >
                        {open ? 'Hide SKILL.md' : 'Inspect SKILL.md'}
                        {open ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                      </button>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => downloadMarkdown(`${skill.slug}-SKILL.md`, md)}
                          className="inline-flex items-center gap-1 text-[11px] text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                        >
                          <Download className="w-3 h-3" />
                          SKILL.md
                        </button>
                        {skill.isCustom && (
                          <button
                            type="button"
                            onClick={() => onDeleteSkill(skill.id)}
                            aria-label={`Delete skill ${skill.name}`}
                            className="text-zinc-400 hover:text-red-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    {open && (
                      <pre className="p-3 rounded-md bg-zinc-950 text-zinc-100 font-mono text-[11px] whitespace-pre-wrap overflow-x-auto leading-relaxed">
                        {md}
                      </pre>
                    )}
                  </article>
                );
              })}
            </div>

            {/* Create Custom Skill */}
            <form
              onSubmit={handleAddCustomSkill}
              className="p-5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-3"
            >
              <h2 className="text-sm font-display font-semibold text-zinc-900 dark:text-zinc-100">
                Create custom Agent Skill (SKILL.md)
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={newSkillName}
                  onChange={(e) => setNewSkillName(e.target.value)}
                  placeholder="Skill name (e.g., Biology Tutor)"
                  aria-label="Custom skill name"
                  className="px-3 py-2 text-xs rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                />
                <input
                  type="text"
                  value={newSkillSummary}
                  onChange={(e) => setNewSkillSummary(e.target.value)}
                  placeholder="Short trigger summary"
                  aria-label="Custom skill summary"
                  className="px-3 py-2 text-xs rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                />
              </div>
              <textarea
                rows={3}
                value={newSkillRules}
                onChange={(e) => setNewSkillRules(e.target.value)}
                placeholder="One instruction per line (injected automatically whenever this skill is toggled On)…"
                aria-label="Custom skill instructions"
                className="w-full px-3 py-2 text-xs rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 resize-y"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 rounded-md"
              >
                <Plus className="w-3.5 h-3.5" />
                Add & Enable Skill
              </button>
            </form>
          </div>
        )}

        {/* TAB 4: CUSTOM REST / MCP CONNECTOR */}
        {tab === 'custom' && (
          <form
            onSubmit={handleRegisterCustomConnector}
            className="max-w-2xl p-6 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-4"
          >
            <div>
              <h2 className="text-base font-display font-semibold text-zinc-900 dark:text-zinc-100">
                Register custom HTTPS API or MCP endpoint
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                Every endpoint URL is validated on the server before registration to allow only safe public HTTPS hosts.
              </p>
            </div>
            <label className="block space-y-1 text-xs">
              <span className="font-medium text-zinc-700 dark:text-zinc-300">Connector name</span>
              <input
                type="text"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="e.g., My Notion MCP Gateway"
                className="w-full px-3 py-2 rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="font-medium text-zinc-700 dark:text-zinc-300">Public HTTPS endpoint URL</span>
              <input
                type="url"
                value={customUrl}
                onChange={(e) => setCustomUrl(e.target.value)}
                placeholder="https://api.example.com/mcp"
                className="w-full px-3 py-2 font-mono rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="font-medium text-zinc-700 dark:text-zinc-300">Description</span>
              <input
                type="text"
                value={customDesc}
                onChange={(e) => setCustomDesc(e.target.value)}
                placeholder="What tools or data does this connector provide?"
                className="w-full px-3 py-2 rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
              />
            </label>
            <div className="space-y-1.5 text-xs">
              <span className="font-medium text-zinc-700 dark:text-zinc-300">Least-privilege permissions</span>
              <div className="flex flex-wrap gap-3">
                {ALL_PERMS.map((perm) => (
                  <label key={perm} className="inline-flex items-center gap-1.5 cursor-pointer text-zinc-600 dark:text-zinc-300">
                    <input
                      type="checkbox"
                      checked={customPerms.includes(perm)}
                      onChange={() =>
                        setCustomPerms((prev) =>
                          prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]
                        )
                      }
                      className="w-3.5 h-3.5 accent-zinc-900 dark:accent-zinc-100"
                    />
                    <span className="font-mono text-[11px]">{perm}</span>
                  </label>
                ))}
              </div>
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={customApproval}
                onChange={(e) => setCustomApproval(e.target.checked)}
                className="w-3.5 h-3.5 accent-zinc-900 dark:accent-zinc-100"
              />
              Require human approval before executing actions
            </label>
            {customError && <p className="text-xs text-red-600 dark:text-red-400">{customError}</p>}
            <button
              type="submit"
              disabled={customChecking}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 rounded-md disabled:opacity-50"
            >
              {customChecking ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
              Validate & Register Connector
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
