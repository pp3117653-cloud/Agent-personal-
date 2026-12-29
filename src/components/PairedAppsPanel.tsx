import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Check,
  Download,
  ExternalLink,
  Link2,
  Loader2,
  Play,
  QrCode,
  RefreshCw,
  Send,
  Unplug,
  AlertTriangle,
  ArrowUpRight,
} from 'lucide-react';
import {
  generateLocalWhatsAppBridgeScript,
  type PairedProviderStatus,
} from '../utils/pairedApps';
import { isValidDirectBridgeUrl } from '../data/directAppConnectors';
import { isSafeHttpUrl } from '../utils/urlGuard';
import { GoogleWorkspacePanel } from './GoogleWorkspacePanel';

interface PairedAppsPanelProps {
  providers: PairedProviderStatus[];
  redirectUri: string;
  onRefreshStatus: () => Promise<void>;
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
  onFlashNotice: (msg: string) => void;
}

interface ActionOutput {
  ok: boolean;
  summary: string;
  data?: unknown;
  error?: string;
}

interface LocalMessage {
  id: string;
  from: string;
  pushName: string;
  text: string;
  timestamp: string;
}

export function PairedAppsPanel({
  providers,
  redirectUri,
  onRefreshStatus,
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
  onFlashNotice,
}: PairedAppsPanelProps) {
  const [connectingId, setConnectingId] = useState<string | null>(null);
  const [pairError, setPairError] = useState<string>('');
  const [copiedUri, setCopiedUri] = useState(false);
  const [actionRunning, setActionRunning] = useState<string | null>(null);
  const [actionOutputs, setActionOutputs] = useState<Record<string, ActionOutput>>({});

  // Local WhatsApp QR Bridge state
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [bridgeMsg, setBridgeMsg] = useState<string>('');
  const [bridgeChecking, setBridgeChecking] = useState(false);
  const [localMessages, setLocalMessages] = useState<LocalMessage[]>([]);
  const [waTo, setWaTo] = useState('');
  const [waText, setWaText] = useState('');
  const [waSending, setWaSending] = useState(false);

  const popupRef = useRef<Window | null>(null);
  const pollTimerRef = useRef<number | null>(null);
  const qrPollRef = useRef<number | null>(null);

  const stopOAuthPolling = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const stopQrPolling = useCallback(() => {
    if (qrPollRef.current !== null) {
      window.clearInterval(qrPollRef.current);
      qrPollRef.current = null;
    }
  }, []);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (!popupRef.current || event.source !== popupRef.current) return;
      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        stopOAuthPolling();
        popupRef.current = null;
        setConnectingId(null);
        setPairError('');
        void onRefreshStatus();
        onFlashNotice(`Successfully paired ${String(event.data?.provider ?? 'account')}!`);
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
        stopOAuthPolling();
        popupRef.current = null;
        setConnectingId(null);
        setPairError(String(event.data?.error || 'Pairing failed.'));
      }
    };
    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      stopOAuthPolling();
      stopQrPolling();
    };
  }, [onRefreshStatus, onFlashNotice, stopOAuthPolling, stopQrPolling]);

  const handleCopyRedirectUri = async () => {
    const uri = redirectUri || `${window.location.origin}/auth/callback`;
    try {
      await navigator.clipboard.writeText(uri);
      setCopiedUri(true);
      setTimeout(() => setCopiedUri(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleConnectProvider = async (providerId: string) => {
    setPairError('');
    setConnectingId(providerId);
    try {
      const res = await fetch(`/api/auth/url?provider=${encodeURIComponent(providerId)}`, {
        credentials: 'include',
      });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        setConnectingId(null);
        setPairError(data.error || 'Could not start pairing flow.');
        return;
      }

      const popup = window.open(data.url, 'atelier_oauth_popup', 'width=600,height=720');
      if (!popup) {
        setConnectingId(null);
        setPairError('Popups are blocked. Allow popups for this site and click Connect again.');
        return;
      }

      popupRef.current = popup;
      stopOAuthPolling();
      pollTimerRef.current = window.setInterval(async () => {
        if (!popup.closed) return;
        stopOAuthPolling();
        popupRef.current = null;
        setConnectingId(null);
        await onRefreshStatus();
      }, 500);
    } catch (err) {
      setConnectingId(null);
      setPairError(err instanceof Error ? err.message : 'Unable to start pairing.');
    }
  };

  const handleDisconnectProvider = async (providerId: string, name: string) => {
    setPairError('');
    try {
      const res = await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: providerId }),
      });
      if (!res.ok) {
        setPairError(`Could not disconnect ${name}.`);
        return;
      }
      await onRefreshStatus();
      onFlashNotice(`Disconnected ${name}.`);
    } catch {
      setPairError(`Failed to disconnect ${name}.`);
    }
  };

  const handleRunCapability = async (providerId: string, actionId: string) => {
    setActionRunning(`${providerId}:${actionId}`);
    try {
      const res = await fetch('/api/paired/action', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: providerId, action: actionId, params: {} }),
      });
      const data = (await res.json()) as ActionOutput;
      setActionOutputs((prev) => ({ ...prev, [providerId]: data }));
    } catch (err) {
      setActionOutputs((prev) => ({
        ...prev,
        [providerId]: {
          ok: false,
          summary: 'Request failed.',
          error: err instanceof Error ? err.message : 'Network error.',
        },
      }));
    } finally {
      setActionRunning(null);
    }
  };

  const pollLocalBridgeOnce = useCallback(
    async (baseUrl: string, showOfflineMsg: boolean) => {
      try {
        const qrRes = await fetch(`${baseUrl}/qr`, { signal: AbortSignal.timeout(4000) });
        if (!qrRes.ok) {
          throw new Error(`HTTP ${qrRes.status}`);
        }
        const data = (await qrRes.json()) as {
          connected?: boolean;
          user?: string | null;
          qrDataUrl?: string | null;
        };
        onLocalBridgeState(Boolean(data.connected), data.user ?? null);
        setQrDataUrl(data.qrDataUrl ?? null);
        if (data.connected) {
          setBridgeMsg(`Paired live with WhatsApp as ${data.user || 'Linked Device'}.`);
          stopQrPolling();
          try {
            const msgRes = await fetch(`${baseUrl}/messages`, { signal: AbortSignal.timeout(4000) });
            if (msgRes.ok) {
              const md = (await msgRes.json()) as { messages?: LocalMessage[] };
              setLocalMessages(Array.isArray(md.messages) ? md.messages : []);
            }
          } catch {
            // optional messages endpoint
          }
        } else if (data.qrDataUrl) {
          setBridgeMsg('Scan this live WhatsApp Web QR code using WhatsApp → Linked Devices on your phone.');
        } else {
          setBridgeMsg('Bridge reachable — waiting for WhatsApp QR code to generate…');
        }
        return true;
      } catch {
        onLocalBridgeState(false, null);
        setQrDataUrl(null);
        if (showOfflineMsg) {
          setBridgeMsg(
            `No local bridge responded at ${baseUrl}. Download atelier-whatsapp-bridge.mjs below and run it on your computer to see a live scannable WhatsApp QR here.`
          );
        }
        stopQrPolling();
        return false;
      }
    },
    [onLocalBridgeState, stopQrPolling]
  );

  const handlePairLocalBridge = async () => {
    const check = isValidDirectBridgeUrl(localBridgeUrl);
    if (!check.ok || !check.normalized) {
      setBridgeMsg(check.error || 'Invalid local bridge URL.');
      return;
    }
    setBridgeChecking(true);
    setBridgeMsg('');
    const ok = await pollLocalBridgeOnce(check.normalized, true);
    setBridgeChecking(false);
    if (ok) {
      stopQrPolling();
      qrPollRef.current = window.setInterval(() => {
        void pollLocalBridgeOnce(check.normalized!, false);
      }, 3000);
    }
  };

  const handleDownloadBridgeScript = () => {
    const blob = new Blob([generateLocalWhatsAppBridgeScript()], {
      type: 'text/javascript;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'atelier-whatsapp-bridge.mjs';
    a.click();
    URL.revokeObjectURL(url);
    onFlashNotice('Downloaded atelier-whatsapp-bridge.mjs');
  };

  const handleSendLocalWhatsApp = async (e: React.FormEvent) => {
    e.preventDefault();
    const check = isValidDirectBridgeUrl(localBridgeUrl);
    if (!check.ok || !check.normalized) return;
    setWaSending(true);
    setBridgeMsg('');
    try {
      const res = await fetch(`${check.normalized}/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to: waTo, text: waText }),
      });
      const data = (await res.json()) as { ok?: boolean; summary?: string; error?: string };
      if (!res.ok || !data.ok) {
        setBridgeMsg(data.error || 'Could not send message.');
      } else {
        setBridgeMsg(data.summary || 'Message sent!');
        setWaText('');
        onFlashNotice('Sent WhatsApp message via your local bridge.');
      }
    } catch (err) {
      setBridgeMsg(err instanceof Error ? err.message : 'Send failed.');
    } finally {
      setWaSending(false);
    }
  };

  const displayRedirect = redirectUri || `${window.location.origin}/auth/callback`;

  return (
    <div className="space-y-6">
      {/* Section 0: Direct One-Click Google Workspace Sign-In (Zero Secrets!) */}
      <GoogleWorkspacePanel
        isCheckingAuth={googleCheckingAuth}
        isSigningIn={googleSigningIn}
        authError={googleAuthError}
        userEmail={googleUserEmail}
        userName={googleUserName}
        accessToken={googleAccessToken}
        onSignIn={onGoogleSignIn}
        onSignOut={onGoogleSignOut}
        onAuthExpired={onGoogleAuthExpired}
        onSendContextToWorkspace={onSendContextToWorkspace}
        onFlashNotice={onFlashNotice}
      />

      {/* Section A: Real Local QR Pairing (WhatsApp, Zero API) */}
      <section className="p-5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="text-[11px] font-mono text-zinc-500 flex items-center gap-2">
              <QrCode className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span>Zero-API Live QR Pairing · Runs on your own computer</span>
            </div>
            <h2 className="text-base font-display font-semibold text-zinc-900 dark:text-zinc-100">
              Pair WhatsApp with a Live QR Code
            </h2>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-2xl">
              To let your AI genuinely read & send WhatsApp messages without an API key, run the downloadable companion bridge locally on your PC — this panel automatically displays its <strong>real WhatsApp Web QR code</strong> and connects directly over localhost.
            </p>
          </div>
          <div className="text-xs font-mono shrink-0">
            {localBridgeConnected ? (
              <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Paired{localBridgeUser ? `: ${localBridgeUser}` : ''}
              </span>
            ) : (
              <span className="text-zinc-500">Not paired</span>
            )}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <input
            type="url"
            value={localBridgeUrl}
            onChange={(e) => onLocalBridgeUrlChange(e.target.value)}
            placeholder="http://127.0.0.1:3001"
            aria-label="Local WhatsApp QR bridge URL"
            className="flex-1 px-3 py-2 text-xs font-mono rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
          />
          <button
            type="button"
            onClick={handlePairLocalBridge}
            disabled={bridgeChecking}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 rounded-md disabled:opacity-50 whitespace-nowrap"
          >
            {bridgeChecking ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <QrCode className="w-3.5 h-3.5" />}
            Pair Live QR
          </button>
          <button
            type="button"
            onClick={handleDownloadBridgeScript}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-zinc-200 dark:border-zinc-700 rounded-md hover:bg-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Download Bridge (.mjs)
          </button>
        </div>

        {bridgeMsg && (
          <p
            className={`text-xs ${
              localBridgeConnected
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-zinc-600 dark:text-zinc-400'
            }`}
          >
            {bridgeMsg}
          </p>
        )}

        {qrDataUrl && !localBridgeConnected && (
          <div className="flex flex-col items-center p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 gap-2">
            <img
              src={qrDataUrl}
              alt="Live WhatsApp Web pairing QR code from your local bridge"
              className="w-56 h-56 rounded-lg bg-white p-2 border border-zinc-200"
            />
            <p className="text-[11px] text-zinc-500 text-center">
              Open WhatsApp on your phone → Linked Devices → Link a Device → scan this QR.
            </p>
          </div>
        )}

        {localBridgeConnected && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2 border-t border-zinc-100 dark:border-zinc-800">
            <form onSubmit={handleSendLocalWhatsApp} className="space-y-2.5">
              <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                Send WhatsApp message (approval required)
              </div>
              <input
                type="text"
                value={waTo}
                onChange={(e) => setWaTo(e.target.value)}
                placeholder="Phone with country code (e.g., 94771234567)"
                className="w-full px-3 py-1.5 text-xs font-mono rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
              />
              <textarea
                rows={2}
                value={waText}
                onChange={(e) => setWaText(e.target.value)}
                placeholder="Message text to send…"
                className="w-full px-3 py-1.5 text-xs rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 resize-none"
              />
              <button
                type="submit"
                disabled={waSending || !waTo.trim() || !waText.trim()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 rounded-md hover:bg-emerald-700 disabled:opacity-50"
              >
                {waSending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                Approve & Send
              </button>
            </form>

            <div className="space-y-2">
              <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                Recent incoming messages ({localMessages.length})
              </div>
              {localMessages.length === 0 ? (
                <p className="text-xs text-zinc-500">No incoming messages captured since bridge started.</p>
              ) : (
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {localMessages.slice(0, 6).map((m) => (
                    <div
                      key={m.id}
                      className="p-2 rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-xs"
                    >
                      <div className="font-semibold text-zinc-800 dark:text-zinc-200">{m.pushName}</div>
                      <div className="text-zinc-600 dark:text-zinc-400 truncate">{m.text}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        <div className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-[11px] font-mono text-zinc-600 dark:text-zinc-400 flex flex-col gap-1">
          <span className="font-sans font-semibold text-zinc-700 dark:text-zinc-300">
            Quick start (3 commands on your PC):
          </span>
          <code>mkdir atelier-wa-bridge &amp;&amp; cd atelier-wa-bridge &amp;&amp; npm init -y &amp;&amp; npm pkg set type=module</code>
          <code>npm install @whiskeysockets/baileys qrcode pino</code>
          <code>node ~/Downloads/atelier-whatsapp-bridge.mjs</code>
        </div>
      </section>

      {/* Section B: Official Third-Party OAuth Pairing (LinkedIn, Instagram/Meta, GitHub, Slack, Discord, Notion) */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h2 className="text-base font-display font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
              <Link2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              Official OAuth App Pairing (AI Tool Access)
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Once connected, your AI can read accounts and propose actions (with an <strong>Approve &amp; Run</strong> button) right inside Workspace. Tokens stay strictly on the server in an encrypted session cookie.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void onRefreshStatus()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium border border-zinc-200 dark:border-zinc-700 rounded-md hover:bg-zinc-100 dark:hover:bg-zinc-800 self-start"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh status
          </button>
        </div>

        {/* Exact Callback URL box */}
        <div className="p-3.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-zinc-500">OAuth Callback URL (add this in each app’s developer dashboard)</div>
            <div className="text-xs font-mono text-zinc-800 dark:text-zinc-200 truncate">{displayRedirect}</div>
          </div>
          <button
            type="button"
            onClick={handleCopyRedirectUri}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium border border-zinc-200 dark:border-zinc-700 rounded-md hover:bg-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap shrink-0"
          >
            {copiedUri ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedUri ? 'Copied' : 'Copy URI'}
          </button>
        </div>

        {pairError && (
          <div className="p-3 rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 flex items-start gap-2 text-xs text-amber-900 dark:text-amber-300">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{pairError}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {providers.map((p) => {
            const output = actionOutputs[p.id];
            const isConnecting = connectingId === p.id;
            return (
              <article
                key={p.id}
                className="p-5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[11px] font-mono text-zinc-500">
                        {p.connected
                          ? `Connected${p.accountLabel ? ` · ${p.accountLabel}` : ''}`
                          : p.configured
                            ? 'Ready to pair'
                            : 'Setup needed in Secrets'}
                      </div>
                      <h3 className="text-sm font-display font-semibold text-zinc-900 dark:text-zinc-100 mt-0.5">
                        {p.name}
                      </h3>
                    </div>
                    {p.connected ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Paired
                      </span>
                    ) : null}
                  </div>

                  <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    {p.description}
                  </p>

                  {!p.configured && (
                    <div className="p-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-600 dark:text-zinc-400 space-y-1">
                      <div>
                        Add <code className="font-mono text-zinc-900 dark:text-zinc-200">{p.clientIdEnv}</code> &amp;{' '}
                        <code className="font-mono text-zinc-900 dark:text-zinc-200">{p.clientSecretEnv}</code> in{' '}
                        <strong>Settings → Secrets</strong>.
                      </div>
                      {isSafeHttpUrl(p.dashboardUrl) && (
                        <a
                          href={p.dashboardUrl}
                          target="_blank"
                          rel="noreferrer noopener"
                          className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline font-medium"
                        >
                          Open developer dashboard
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  )}

                  {p.connected && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {p.capabilities
                        .filter((c) => !c.approvalRequired)
                        .map((cap) => {
                          const running = actionRunning === `${p.id}:${cap.id}`;
                          return (
                            <button
                              key={cap.id}
                              type="button"
                              disabled={running}
                              onClick={() => void handleRunCapability(p.id, cap.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium border border-zinc-200 dark:border-zinc-700 rounded-md hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-50"
                            >
                              {running ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Play className="w-3 h-3" />
                              )}
                              {cap.label}
                            </button>
                          );
                        })}
                    </div>
                  )}

                  {output && (
                    <div
                      className={`p-2.5 rounded-lg border text-[11px] space-y-1 ${
                        output.ok
                          ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-300'
                          : 'border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 text-red-800 dark:text-red-300'
                      }`}
                    >
                      <div className="font-semibold">{output.summary}</div>
                      {output.error && <div>{output.error}</div>}
                      {output.data !== undefined && (
                        <pre className="font-mono text-[10px] max-h-24 overflow-auto whitespace-pre-wrap opacity-90">
                          {JSON.stringify(output.data, null, 2)}
                        </pre>
                      )}
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onSendContextToWorkspace(
                        p.connected
                          ? `Use my paired ${p.name} account to ${p.capabilities[0]?.label.toLowerCase() ?? 'check status'} and summarize the result.`
                          : `Draft a crisp ${p.name} post or message I can send once I pair ${p.name}.`
                      )
                    }
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    Ask AI to use {p.name}
                    <ArrowUpRight className="w-3 h-3" />
                  </button>

                  {p.connected ? (
                    <button
                      type="button"
                      onClick={() => void handleDisconnectProvider(p.id, p.name)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium border border-zinc-200 dark:border-zinc-700 rounded-md hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    >
                      <Unplug className="w-3.5 h-3.5" />
                      Disconnect
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={!p.configured || isConnecting}
                      onClick={() => void handleConnectProvider(p.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 rounded-md disabled:opacity-40 hover:opacity-90"
                    >
                      {isConnecting ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Link2 className="w-3.5 h-3.5" />
                      )}
                      {isConnecting ? 'Waiting…' : p.configured ? 'Connect' : 'Add Secrets'}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
