import { useState } from 'react';
import {
  QrCode,
  ExternalLink,
  Copy,
  Check,
  ArrowUpRight,
  Plus,
  Trash2,
  Download,
  Loader2,
  ChevronDown,
  ChevronUp,
  Info,
  AlertTriangle,
  Server,
} from 'lucide-react';
import {
  DIRECT_APPS,
  OPTIONAL_SELF_HOSTED_BRIDGES,
  buildDirectAppUrl,
  buildLocalQrBridgeGuide,
  isSafeLaunchUrl,
  isValidDirectBridgeUrl,
  type DirectAppDefinition,
  type SavedDirectApp,
} from '../data/directAppConnectors';
import { isSafeHttpUrl } from '../utils/urlGuard';
import { DirectQrModal } from './DirectQrModal';

interface DirectAppsPanelProps {
  savedApps: SavedDirectApp[];
  onSaveApps: (next: SavedDirectApp[]) => void;
  onSendContextToWorkspace: (promptText: string) => void;
  onFlashNotice: (msg: string) => void;
}

function downloadText(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function DirectAppsPanel({
  savedApps,
  onSaveApps,
  onSendContextToWorkspace,
  onFlashNotice,
}: DirectAppsPanelProps) {
  const [categoryFilter, setCategoryFilter] = useState<'All' | 'Messaging' | 'Social' | 'Email & Work'>('All');
  const [copiedKey, setCopiedKey] = useState('');
  const [draftMessages, setDraftMessages] = useState<Record<string, string>>({});
  const [draftTargets, setDraftTargets] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    for (const app of savedApps) {
      if (app.appId !== 'custom') map[app.appId] = app.target;
    }
    return map;
  });

  // QR modal state
  const [qrState, setQrState] = useState<{
    open: boolean;
    title: string;
    subtitle: string;
    targetUrl: string;
    messagePreview?: string;
    hint?: string;
  }>({ open: false, title: '', subtitle: '', targetUrl: '' });

  // Custom app shortcut creator
  const [customName, setCustomName] = useState('');
  const [customUrl, setCustomUrl] = useState('');
  const [customError, setCustomError] = useState('');

  // Optional self-hosted companion bridge
  const [bridgeOpen, setBridgeOpen] = useState(false);
  const [bridgeUrl, setBridgeUrl] = useState('http://localhost:3001');
  const [bridgeChecking, setBridgeChecking] = useState(false);
  const [bridgeStatus, setBridgeStatus] = useState<{ ok: boolean; msg: string } | null>(null);

  const getSavedRecord = (appId: DirectAppDefinition['id']) =>
    savedApps.find((s) => s.appId === appId);

  const toggleSavedApp = (app: DirectAppDefinition) => {
    const existing = getSavedRecord(app.id);
    const target = (draftTargets[app.id] ?? existing?.target ?? '').trim();
    if (existing) {
      const next = savedApps.map((s) =>
        s.id === existing.id ? { ...s, saved: !s.saved, target } : s
      );
      onSaveApps(next);
      onFlashNotice(
        !existing.saved
          ? `Saved ${app.name} direct shortcut`
          : `Removed ${app.name} from saved shortcuts`
      );
    } else {
      onSaveApps([
        ...savedApps,
        {
          id: `direct-${app.id}`,
          appId: app.id,
          name: app.name,
          target,
          saved: true,
        },
      ]);
      onFlashNotice(`Saved ${app.name} direct shortcut`);
    }
  };

  const updateTarget = (appId: DirectAppDefinition['id'], val: string) => {
    setDraftTargets((prev) => ({ ...prev, [appId]: val }));
    const existing = getSavedRecord(appId);
    if (existing) {
      onSaveApps(
        savedApps.map((s) => (s.id === existing.id ? { ...s, target: val } : s))
      );
    }
  };

  const handleOpenAndCopy = async (app: DirectAppDefinition) => {
    const target = draftTargets[app.id] ?? getSavedRecord(app.id)?.target ?? '';
    const msg = draftMessages[app.id] ?? '';
    const url = buildDirectAppUrl(app.id, target, msg);
    if (msg.trim()) {
      try {
        await navigator.clipboard.writeText(msg.trim());
        setCopiedKey(app.id);
        setTimeout(() => setCopiedKey(''), 1800);
        onFlashNotice(`Copied draft & opened ${app.name}`);
      } catch {
        // clipboard may be blocked; still open link cleanly
      }
    }
    if (isSafeLaunchUrl(url)) {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  const handleOpenQr = (app: DirectAppDefinition) => {
    const target = draftTargets[app.id] ?? getSavedRecord(app.id)?.target ?? '';
    const msg = draftMessages[app.id] ?? '';
    const url = buildDirectAppUrl(app.id, target, msg);
    setQrState({
      open: true,
      title: `${app.name} Direct QR`,
      subtitle: app.prefillNote,
      targetUrl: url,
      messagePreview: msg.trim() || undefined,
      hint: app.qrHint,
    });
  };

  const handleAddCustomShortcut = (e: React.FormEvent) => {
    e.preventDefault();
    setCustomError('');
    const name = customName.trim();
    const url = customUrl.trim();
    if (!name) {
      setCustomError('Enter an app or link name (e.g., Notion Workspace, WhatsApp Group).');
      return;
    }
    if (!isSafeHttpUrl(url)) {
      setCustomError('Enter a valid https:// link (no javascript: or insecure schemes).');
      return;
    }
    onSaveApps([
      ...savedApps,
      {
        id: `custom-app-${Date.now()}`,
        appId: 'custom',
        name,
        target: url,
        customUrl: url,
        saved: true,
      },
    ]);
    setCustomName('');
    setCustomUrl('');
    onFlashNotice(`Added ${name} direct QR shortcut`);
  };

  const handleDeleteCustom = (id: string) => {
    onSaveApps(savedApps.filter((s) => s.id !== id));
    onFlashNotice('Removed custom app shortcut');
  };

  const handleCheckLocalBridge = async () => {
    setBridgeStatus(null);
    const check = isValidDirectBridgeUrl(bridgeUrl);
    if (!check.ok || !check.normalized) {
      setBridgeStatus({ ok: false, msg: check.error || 'Invalid URL.' });
      return;
    }
    setBridgeChecking(true);
    try {
      const res = await fetch(`${check.normalized}/health`, {
        signal: AbortSignal.timeout(4000),
      });
      if (!res.ok) {
        setBridgeStatus({
          ok: false,
          msg: `Server responded HTTP ${res.status}. Ensure your local QR bridge exposes GET /health with CORS enabled.`,
        });
        return;
      }
      setBridgeStatus({
        ok: true,
        msg: `Reached your local companion bridge at ${check.normalized}.`,
      });
    } catch {
      setBridgeStatus({
        ok: false,
        msg: `No companion bridge responded at ${check.normalized}. Start your local QR bridge first, or use the built-in zero-setup QR & deep links above.`,
      });
    } finally {
      setBridgeChecking(false);
    }
  };

  const customShortcuts = savedApps.filter((s) => s.appId === 'custom');
  const filteredApps =
    categoryFilter === 'All'
      ? DIRECT_APPS
      : DIRECT_APPS.filter((a) => a.category === categoryFilter);

  return (
    <div className="space-y-6">
      {/* Transparent no-API notice */}
      <section className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex items-start gap-3">
        <Info className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
        <div className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed space-y-1">
          <p className="font-semibold text-zinc-900 dark:text-zinc-100">
            Zero-API Direct Connection & Real Phone QR Hand-off
          </p>
          <p>
            Connect <strong>WhatsApp</strong>, <strong>Instagram</strong>, <strong>Telegram</strong>, <strong>Gmail</strong>, and more without creating any API keys. Enter an optional phone number or username + message draft, then either <strong>scan a real QR code</strong> with your phone camera or click <strong>Open App</strong> to jump straight in. Atelier Agent never asks for your passwords or fakes logging into private inboxes.
          </p>
        </div>
      </section>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {(['All', 'Messaging', 'Social', 'Email & Work'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                categoryFilter === cat
                  ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                  : 'bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
        <span className="text-[11px] font-mono text-zinc-500">
          {(() => {
            const count = savedApps.filter((a) => a.saved).length;
            return `${count} saved ${count === 1 ? 'shortcut' : 'shortcuts'}`;
          })()}
        </span>
      </div>

      {/* App Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredApps.map((app) => {
          const saved = Boolean(getSavedRecord(app.id)?.saved);
          const target = draftTargets[app.id] ?? getSavedRecord(app.id)?.target ?? '';
          const msg = draftMessages[app.id] ?? '';
          return (
            <article
              key={app.id}
              className="p-5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[11px] font-mono text-zinc-500">
                      {app.category} · No API key · {app.supportsPrefillText ? 'Pre-fill + QR' : 'Copy + QR'}
                    </div>
                    <h2 className="text-sm font-display font-semibold text-zinc-900 dark:text-zinc-100 mt-0.5">
                      {app.name}
                    </h2>
                    <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1 leading-relaxed">
                      {app.description}
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-600 dark:text-zinc-300 cursor-pointer shrink-0 pt-0.5">
                    <input
                      type="checkbox"
                      checked={saved}
                      onChange={() => toggleSavedApp(app)}
                      aria-label={`Save ${app.name} shortcut`}
                      className="w-4 h-4 accent-blue-600"
                    />
                    {saved ? 'Saved' : 'Pin'}
                  </label>
                </div>

                <div className="space-y-2">
                  <div>
                    <label
                      htmlFor={`direct-target-${app.id}`}
                      className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1"
                    >
                      {app.targetLabel}
                    </label>
                    <input
                      id={`direct-target-${app.id}`}
                      type="text"
                      value={target}
                      onChange={(e) => updateTarget(app.id, e.target.value)}
                      placeholder={app.targetPlaceholder}
                      className="w-full px-3 py-1.5 text-xs font-mono rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor={`direct-msg-${app.id}`}
                      className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1"
                    >
                      Optional message draft
                    </label>
                    <textarea
                      id={`direct-msg-${app.id}`}
                      rows={2}
                      value={msg}
                      onChange={(e) =>
                        setDraftMessages((prev) => ({ ...prev, [app.id]: e.target.value }))
                      }
                      placeholder={`Write a quick ${app.name} message to beam via QR or open directly…`}
                      className="w-full px-3 py-1.5 text-xs rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 resize-none focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onSendContextToWorkspace(
                      `Write a crisp, ready-to-send ${app.name} message${target.trim() ? ` for ${target.trim()}` : ''}${msg.trim() ? ` based on this rough note: "${msg.trim()}"` : ' announcing our upcoming event or product launch'}.`
                    )
                  }
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                >
                  Draft in Workspace
                  <ArrowUpRight className="w-3 h-3" />
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleOpenQr(app)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium border border-zinc-200 dark:border-zinc-700 rounded-md hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    QR Code
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenAndCopy(app)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 rounded-md hover:opacity-90"
                  >
                    {copiedKey === app.id ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400 dark:text-emerald-600" />
                    ) : (
                      <ExternalLink className="w-3.5 h-3.5" />
                    )}
                    {copiedKey === app.id ? 'Copied!' : 'Open App'}
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* Custom Direct App Shortcut Creator */}
      <section className="p-5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-4">
        <div>
          <h2 className="text-sm font-display font-semibold text-zinc-900 dark:text-zinc-100">
            Add any other app link or group QR
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Save a direct HTTPS shortcut for Notion, Shopify, YouTube Studio, WhatsApp groups, Signal, Trello, or any other tool — zero API needed.
          </p>
        </div>

        <form onSubmit={handleAddCustomShortcut} className="grid grid-cols-1 sm:grid-cols-[1fr_1.5fr_auto] gap-2">
          <input
            type="text"
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
            placeholder="App name (e.g., WhatsApp Study Group)"
            aria-label="Custom direct app name"
            className="px-3 py-2 text-xs rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
          />
          <input
            type="url"
            value={customUrl}
            onChange={(e) => setCustomUrl(e.target.value)}
            placeholder="https://chat.whatsapp.com/... or https://notion.so/..."
            aria-label="Custom direct app HTTPS link"
            className="px-3 py-2 text-xs font-mono rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 rounded-md hover:opacity-90 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Save shortcut
          </button>
        </form>
        {customError && <p className="text-xs text-red-600 dark:text-red-400">{customError}</p>}

        {customShortcuts.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-zinc-100 dark:border-zinc-800">
            {customShortcuts.map((item) => {
              const href = item.customUrl || item.target;
              return (
                <div
                  key={item.id}
                  className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                      {item.name}
                    </div>
                    <div className="text-[11px] font-mono text-zinc-500 truncate">{href}</div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setQrState({
                          open: true,
                          title: `${item.name} QR`,
                          subtitle: 'Custom zero-API direct shortcut',
                          targetUrl: href,
                        })
                      }
                      aria-label={`Show QR code for ${item.name}`}
                      className="w-7 h-7 inline-flex items-center justify-center rounded border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                    </button>
                    {isSafeHttpUrl(href) && (
                      <a
                        href={href}
                        target="_blank"
                        rel="noreferrer noopener"
                        aria-label={`Open ${item.name}`}
                        className="w-7 h-7 inline-flex items-center justify-center rounded border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDeleteCustom(item.id)}
                      aria-label={`Delete ${item.name}`}
                      className="w-7 h-7 inline-flex items-center justify-center rounded text-zinc-400 hover:text-red-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Optional Self-Hosted QR Pairing Companion (Advanced) */}
      <section className="p-5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-3">
        <button
          type="button"
          onClick={() => setBridgeOpen((v) => !v)}
          className="w-full flex items-center justify-between gap-3 text-left"
        >
          <div className="flex items-start gap-2.5">
            <Server className="w-4 h-4 text-zinc-500 mt-0.5 shrink-0" />
            <div>
              <h2 className="text-sm font-display font-semibold text-zinc-900 dark:text-zinc-100">
                Optional: Local QR-Paired Bridge (for your own PC)
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                Advanced option to check a self-hosted WhatsApp Web QR server running on localhost.
              </p>
            </div>
          </div>
          {bridgeOpen ? (
            <ChevronUp className="w-4 h-4 text-zinc-500 shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-zinc-500 shrink-0" />
          )}
        </button>

        {bridgeOpen && (
          <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 space-y-4">
            <div className="p-3 rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 flex items-start gap-2 text-xs text-amber-900 dark:text-amber-300">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Unofficial QR-pairing libraries run on <strong>your own machine</strong>, not inside this cloud app. Automated unofficial messaging can violate WhatsApp or Instagram terms and risk account bans — use carefully and never expose an unauthenticated bridge to the internet.
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {OPTIONAL_SELF_HOSTED_BRIDGES.map((repo) => (
                <div
                  key={repo.id}
                  className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950 space-y-1"
                >
                  <div className="text-[11px] font-mono text-zinc-500">{repo.app}</div>
                  {isSafeHttpUrl(repo.url) && (
                    <a
                      href={repo.url}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      {repo.name}
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  <p className="text-[11px] text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    {repo.note}
                  </p>
                </div>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <input
                type="url"
                value={bridgeUrl}
                onChange={(e) => setBridgeUrl(e.target.value)}
                placeholder="http://localhost:3001"
                aria-label="Local companion bridge URL"
                className="flex-1 px-3 py-2 text-xs font-mono rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
              />
              <button
                type="button"
                onClick={handleCheckLocalBridge}
                disabled={bridgeChecking}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 rounded-md disabled:opacity-50"
              >
                {bridgeChecking ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                Check /health
              </button>
              <button
                type="button"
                onClick={() => downloadText('local-qr-bridge-guide.md', buildLocalQrBridgeGuide())}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium border border-zinc-200 dark:border-zinc-700 rounded-md hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <Download className="w-3.5 h-3.5" />
                Setup guide
              </button>
            </div>

            {bridgeStatus && (
              <p
                className={`text-xs ${
                  bridgeStatus.ok
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-red-600 dark:text-red-400'
                }`}
              >
                {bridgeStatus.msg}
              </p>
            )}
          </div>
        )}
      </section>

      <DirectQrModal
        open={qrState.open}
        onClose={() => setQrState((s) => ({ ...s, open: false }))}
        title={qrState.title}
        subtitle={qrState.subtitle}
        targetUrl={qrState.targetUrl}
        messagePreview={qrState.messagePreview}
        hint={qrState.hint}
      />
    </div>
  );
}
