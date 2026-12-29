import { useState } from 'react';
import { CheckCircle2, AlertCircle, Loader2, Play, ShieldAlert } from 'lucide-react';
import type { ParsedToolAction } from '../utils/pairedApps';
import { isValidDirectBridgeUrl } from '../data/directAppConnectors';
import {
  createCalendarEvent,
  createDriveTextFile,
  createGoogleTask,
  listCalendarEvents,
  listDriveFiles,
  listGmailMessages,
  listGoogleTasks,
  sendGmailMessage,
} from '../utils/googleWorkspace';

interface ToolActionCardProps {
  action: ParsedToolAction;
  localBridgeUrl: string;
  googleAccessToken?: string | null;
}

const MUTATING_GOOGLE_ACTIONS = new Set([
  'gmail.send',
  'calendar.create_event',
  'drive.create_file',
  'tasks.create',
]);

export function ToolActionCard({
  action,
  localBridgeUrl,
  googleAccessToken,
}: ToolActionCardProps) {
  const [confirming, setConfirming] = useState(false);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<{
    ok: boolean;
    summary: string;
    data?: unknown;
    error?: string;
  } | null>(null);

  const needsTwoStepConfirm =
    action.provider === 'google-workspace' && MUTATING_GOOGLE_ACTIONS.has(action.action);

  const handleApproveAndRun = async () => {
    if (needsTwoStepConfirm && !confirming) {
      setConfirming(true);
      return;
    }
    setConfirming(false);
    setRunning(true);
    setResult(null);
    try {
      if (action.provider === 'google-workspace') {
        if (!googleAccessToken) {
          setResult({
            ok: false,
            summary: 'Google Workspace is not signed in.',
            error: 'Open Extensions → Paired Apps (Live) and click "Sign in with Google" first.',
          });
          return;
        }
        const p = action.params;
        if (action.action === 'gmail.list_messages') {
          const items = await listGmailMessages(googleAccessToken, 5);
          setResult({ ok: true, summary: `Fetched ${items.length} recent Gmail message(s).`, data: items });
          return;
        }
        if (action.action === 'gmail.send') {
          const to = String(p.to ?? '').trim();
          const subject = String(p.subject ?? '').trim();
          const body = String(p.body ?? '').trim();
          if (!to || !subject || !body) {
            setResult({ ok: false, summary: 'Missing email fields (to, subject, body).' });
            return;
          }
          await sendGmailMessage(googleAccessToken, { to, subject, body });
          setResult({ ok: true, summary: `Email sent to ${to} via Gmail.` });
          return;
        }
        if (action.action === 'calendar.list_events') {
          const items = await listCalendarEvents(googleAccessToken, 8);
          setResult({ ok: true, summary: `Fetched ${items.length} upcoming Calendar event(s).`, data: items });
          return;
        }
        if (action.action === 'calendar.create_event') {
          const summary = String(p.summary ?? '').trim();
          const startIso = String(p.startIso ?? '').trim();
          const endIso = String(p.endIso ?? '').trim();
          if (!summary || !startIso || !endIso) {
            setResult({ ok: false, summary: 'Missing event fields (summary, startIso, endIso).' });
            return;
          }
          const ev = await createCalendarEvent(googleAccessToken, {
            summary,
            startIso,
            endIso,
            description: p.description ? String(p.description) : undefined,
          });
          setResult({ ok: true, summary: `Created Calendar event "${ev.summary}".`, data: ev });
          return;
        }
        if (action.action === 'drive.list_files') {
          const items = await listDriveFiles(googleAccessToken, 10);
          setResult({ ok: true, summary: `Fetched ${items.length} app file(s) from Google Drive.`, data: items });
          return;
        }
        if (action.action === 'drive.create_file') {
          const name = String(p.name ?? '').trim();
          const content = String(p.content ?? '');
          if (!name || !content) {
            setResult({ ok: false, summary: 'Missing Drive file fields (name, content).' });
            return;
          }
          const created = await createDriveTextFile(googleAccessToken, { name, content });
          setResult({ ok: true, summary: `Saved "${created.name}" to Google Drive.`, data: created });
          return;
        }
        if (action.action === 'tasks.list') {
          const items = await listGoogleTasks(googleAccessToken, 15);
          setResult({ ok: true, summary: `Fetched ${items.length} Google Task(s).`, data: items });
          return;
        }
        if (action.action === 'tasks.create') {
          const title = String(p.title ?? '').trim();
          if (!title) {
            setResult({ ok: false, summary: 'Missing task title.' });
            return;
          }
          const created = await createGoogleTask(googleAccessToken, {
            title,
            notes: p.notes ? String(p.notes) : undefined,
          });
          setResult({ ok: true, summary: `Created Google Task "${created.title}".`, data: created });
          return;
        }
        setResult({ ok: false, summary: `Unsupported Google Workspace action: ${action.action}` });
        return;
      }

      if (action.provider === 'whatsapp-bridge') {
        const check = isValidDirectBridgeUrl(localBridgeUrl);
        if (!check.ok || !check.normalized) {
          setResult({ ok: false, summary: 'Invalid local bridge URL.', error: check.error });
          return;
        }
        if (action.action === 'whatsapp.list_messages') {
          const r = await fetch(`${check.normalized}/messages`);
          const d = (await r.json()) as { ok?: boolean; messages?: unknown[]; error?: string };
          setResult({
            ok: Boolean(r.ok && d.ok),
            summary: `Fetched ${d.messages?.length ?? 0} recent WhatsApp message(s).`,
            data: d.messages,
            error: d.error,
          });
          return;
        }
        const r = await fetch(`${check.normalized}/send`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(action.params),
        });
        const d = (await r.json()) as { ok?: boolean; summary?: string; error?: string };
        setResult({
          ok: Boolean(r.ok && d.ok),
          summary: d.summary || (d.ok ? 'Message sent via local WhatsApp bridge.' : 'Send failed.'),
          error: d.error,
        });
        return;
      }

      const res = await fetch('/api/paired/action', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: action.provider,
          action: action.action,
          params: action.params,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        summary?: string;
        data?: unknown;
        error?: string;
      };
      setResult({
        ok: Boolean(res.ok && data.ok),
        summary: data.summary || (data.ok ? 'Action completed.' : 'Action could not run.'),
        data: data.data,
        error: data.error,
      });
    } catch (err) {
      setResult({
        ok: false,
        summary: 'Unable to execute action.',
        error: err instanceof Error ? err.message : 'Network error.',
      });
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 space-y-2.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-mono text-zinc-500">
            <ShieldAlert className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>
              Approval required · {action.provider} · {action.action}
            </span>
          </div>
          <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 mt-0.5">
            {action.title}
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {confirming && (
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              Cancel
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleApproveAndRun()}
            disabled={running || Boolean(result?.ok)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 rounded-md hover:opacity-90 disabled:opacity-50 shrink-0"
          >
            {running ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : result?.ok ? (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
            ) : (
              <Play className="w-3.5 h-3.5" />
            )}
            {running
              ? 'Running…'
              : result?.ok
                ? 'Done'
                : confirming
                  ? 'Confirm & Execute'
                  : needsTwoStepConfirm
                    ? 'Review & Confirm'
                    : 'Approve & Run'}
          </button>
        </div>
      </div>

      {Object.keys(action.params).length > 0 && (
        <pre className="p-2 rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-[11px] font-mono text-zinc-700 dark:text-zinc-300 overflow-x-auto whitespace-pre-wrap">
          {JSON.stringify(action.params, null, 2)}
        </pre>
      )}

      {result && (
        <div
          className={`flex items-start gap-2 p-2.5 rounded-lg border text-xs ${
            result.ok
              ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/60 text-emerald-800 dark:text-emerald-300'
              : 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-900/60 text-red-800 dark:text-red-300'
          }`}
        >
          {result.ok ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <div className="min-w-0 space-y-1">
            <div className="font-semibold">{result.summary}</div>
            {result.error && <div className="text-[11px]">{result.error}</div>}
            {result.data !== undefined && (
              <pre className="text-[10px] font-mono max-h-24 overflow-auto whitespace-pre-wrap">
                {JSON.stringify(result.data, null, 2)}
              </pre>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
