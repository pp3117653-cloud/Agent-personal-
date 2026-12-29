import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Mail,
  Calendar,
  FolderOpen,
  CheckSquare,
  RefreshCw,
  LogOut,
  ArrowUpRight,
  ExternalLink,
  Loader2,
  Send,
  Plus,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  WorkspaceAuthError,
  createCalendarEvent,
  createDriveTextFile,
  createGoogleTask,
  listCalendarEvents,
  listDriveFiles,
  listGmailMessages,
  listGoogleTasks,
  sendGmailMessage,
  toggleGoogleTaskStatus,
} from '../utils/googleWorkspace';
import type {
  CalendarEventSummary,
  DriveFileSummary,
  GmailSummary,
  GoogleTaskSummary,
} from '../utils/googleWorkspaceHelpers';
import { isSafeHttpUrl } from '../utils/urlGuard';

type WorkspaceTab = 'gmail' | 'calendar' | 'drive' | 'tasks';

interface PendingConfirmation {
  title: string;
  description: string;
  details: Array<{ label: string; value: string }>;
  confirmLabel: string;
  run: () => Promise<string>;
}

interface GoogleWorkspacePanelProps {
  isCheckingAuth: boolean;
  isSigningIn: boolean;
  authError: string;
  userEmail: string | null;
  userName: string | null;
  accessToken: string | null;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onAuthExpired: () => void;
  onSendContextToWorkspace: (promptText: string) => void;
  onFlashNotice: (msg: string) => void;
}

export function GoogleWorkspacePanel({
  isCheckingAuth,
  isSigningIn,
  authError,
  userEmail,
  userName,
  accessToken,
  onSignIn,
  onSignOut,
  onAuthExpired,
  onSendContextToWorkspace,
  onFlashNotice,
}: GoogleWorkspacePanelProps) {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('gmail');
  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState('');

  // Live API data (never mocked or pre-populated)
  const [emails, setEmails] = useState<GmailSummary[]>([]);
  const [events, setEvents] = useState<CalendarEventSummary[]>([]);
  const [driveFiles, setDriveFiles] = useState<DriveFileSummary[]>([]);
  const [tasks, setTasks] = useState<GoogleTaskSummary[]>([]);
  const [loadedTabs, setLoadedTabs] = useState<Record<WorkspaceTab, boolean>>({
    gmail: false,
    calendar: false,
    drive: false,
    tasks: false,
  });

  // Compose forms
  const [mailTo, setMailTo] = useState('');
  const [mailSubject, setMailSubject] = useState('');
  const [mailBody, setMailBody] = useState('');

  const [evSummary, setEvSummary] = useState('');
  const [evStart, setEvStart] = useState('');
  const [evEnd, setEvEnd] = useState('');
  const [evDesc, setEvDesc] = useState('');

  const [driveName, setDriveName] = useState('atelier-notes.txt');
  const [driveContent, setDriveContent] = useState('');

  const [taskTitle, setTaskTitle] = useState('');
  const [taskNotes, setTaskNotes] = useState('');

  // Mandatory explicit confirmation modal for every mutating Workspace API call
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmation | null>(null);
  const [confirmRunning, setConfirmRunning] = useState(false);

  const loadTab = useCallback(
    async (tab: WorkspaceTab) => {
      if (!accessToken) return;
      setLoading(true);
      setApiError('');
      try {
        if (tab === 'gmail') {
          setEmails(await listGmailMessages(accessToken, 8));
        } else if (tab === 'calendar') {
          setEvents(await listCalendarEvents(accessToken, 10));
        } else if (tab === 'drive') {
          setDriveFiles(await listDriveFiles(accessToken, 12));
        } else {
          setTasks(await listGoogleTasks(accessToken, 15));
        }
        setLoadedTabs((prev) => ({ ...prev, [tab]: true }));
      } catch (err) {
        if (err instanceof WorkspaceAuthError && err.status === 401) {
          onAuthExpired();
          setApiError('Your Google session expired. Please sign in again.');
        } else {
          setApiError(err instanceof Error ? err.message : 'Unable to load Google Workspace data.');
        }
      } finally {
        setLoading(false);
      }
    },
    [accessToken, onAuthExpired]
  );

  const prevTokenRef = useRef<string | null>(null);

  useEffect(() => {
    if (!accessToken) {
      if (prevTokenRef.current !== null) {
        setEmails([]);
        setEvents([]);
        setDriveFiles([]);
        setTasks([]);
        setLoadedTabs({ gmail: false, calendar: false, drive: false, tasks: false });
      }
      prevTokenRef.current = null;
      return;
    }
    prevTokenRef.current = accessToken;
    if (!loadedTabs[activeTab]) {
      void loadTab(activeTab);
    }
  }, [accessToken, activeTab, loadedTabs, loadTab]);

  const executeConfirmedAction = async () => {
    if (!pendingConfirm) return;
    setConfirmRunning(true);
    setApiError('');
    try {
      const successMsg = await pendingConfirm.run();
      setPendingConfirm(null);
      onFlashNotice(successMsg);
      await loadTab(activeTab);
    } catch (err) {
      if (err instanceof WorkspaceAuthError && err.status === 401) {
        onAuthExpired();
      }
      setApiError(err instanceof Error ? err.message : 'Action failed.');
      setPendingConfirm(null);
    } finally {
      setConfirmRunning(false);
    }
  };

  // Signed-out zero-secret connect card
  if (!accessToken) {
    return (
      <section className="p-6 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
              <ShieldCheck className="w-3.5 h-3.5" />
              Direct One-Click Authorization · Zero Secrets Required
            </div>
            <h2 className="text-lg font-display font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
              Connect Google Workspace
            </h2>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Sign in directly with Google to let Atelier Agent read and send emails in{' '}
              <strong>Gmail</strong>, view and schedule events in <strong>Google Calendar</strong>,
              save files in <strong>Google Drive</strong>, and manage <strong>Google Tasks</strong>—with
              your permission and an explicit confirmation dialog before any change is made.
            </p>
          </div>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => void onSignIn()}
              disabled={isSigningIn || isCheckingAuth}
              className="gsi-material-button inline-flex items-center gap-3 px-4 py-2.5 bg-white text-[#1f1f1f] border border-[#747775] rounded-full text-sm font-medium hover:bg-[#f7f8f8] disabled:opacity-60 transition-colors shadow-2xs cursor-pointer"
            >
              <span className="w-5 h-5 shrink-0 inline-flex items-center justify-center">
                <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" className="w-5 h-5 block">
                  <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                  <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                  <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                  <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                  <path fill="none" d="M0 0h48v48H0z" />
                </svg>
              </span>
              <span>{isSigningIn ? 'Signing in…' : 'Sign in with Google'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-zinc-100 dark:border-zinc-800 text-xs">
          <div className="flex items-center gap-2 text-zinc-600 dark:text-zinc-400">
            <Mail className="w-3.5 h-3.5 shrink-0" />
            <span>Gmail (read &amp; send)</span>
          </div>
          <div className="flex items-center gap-2 text-zinc-600 dark:text-zinc-400">
            <Calendar className="w-3.5 h-3.5 shrink-0" />
            <span>Google Calendar</span>
          </div>
          <div className="flex items-center gap-2 text-zinc-600 dark:text-zinc-400">
            <FolderOpen className="w-3.5 h-3.5 shrink-0" />
            <span>Google Drive (app files)</span>
          </div>
          <div className="flex items-center gap-2 text-zinc-600 dark:text-zinc-400">
            <CheckSquare className="w-3.5 h-3.5 shrink-0" />
            <span>Google Tasks</span>
          </div>
        </div>

        {authError && (
          <div className="flex items-start gap-2 p-3 text-xs rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-300">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{authError}</span>
          </div>
        )}
      </section>
    );
  }

  return (
    <section className="p-5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-4">
      {/* Connected Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Google Workspace Connected · Token held in memory only
          </div>
          <h2 className="text-base font-display font-bold text-zinc-900 dark:text-zinc-100">
            {userName || userEmail || 'Google Account'}
          </h2>
          {userEmail && <p className="text-xs font-mono text-zinc-500">{userEmail}</p>}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void loadTab(activeTab)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
            Refresh
          </button>
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-600 dark:text-red-400 rounded-md border border-zinc-200 dark:border-zinc-700 hover:bg-red-50 dark:hover:bg-red-950/30"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign out
          </button>
        </div>
      </div>

      {/* Service Tabs */}
      <div className="flex flex-wrap gap-1 border-b border-zinc-200 dark:border-zinc-800">
        {(
          [
            { id: 'gmail', label: 'Gmail', icon: Mail },
            { id: 'calendar', label: 'Calendar', icon: Calendar },
            { id: 'drive', label: 'Drive', icon: FolderOpen },
            { id: 'tasks', label: 'Tasks', icon: CheckSquare },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors -mb-px ${
                active
                  ? 'border-zinc-900 dark:border-zinc-100 text-zinc-900 dark:text-zinc-50'
                  : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {apiError && (
        <div className="flex items-start gap-2 p-3 text-xs rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-300">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{apiError}</span>
        </div>
      )}

      {/* GMAIL TAB */}
      {activeTab === 'gmail' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">Recent Inbox Messages</h3>
            {loading && !loadedTabs.gmail ? (
              <div className="space-y-2">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-16 rounded-lg bg-zinc-100 dark:bg-zinc-800/70 animate-pulse" />
                ))}
              </div>
            ) : emails.length === 0 ? (
              <p className="text-xs text-zinc-500 p-4 rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800">
                No recent messages found in your inbox.
              </p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {emails.map((msg) => (
                  <div
                    key={msg.id}
                    className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950 space-y-1"
                  >
                    <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                      {msg.subject}
                    </div>
                    <div className="text-[11px] font-mono text-zinc-500 truncate">{msg.from}</div>
                    <p className="text-[11px] text-zinc-600 dark:text-zinc-400 line-clamp-2">{msg.snippet}</p>
                    <button
                      type="button"
                      onClick={() =>
                        onSendContextToWorkspace(
                          `Summarize and draft a reply to this Gmail message:\nFrom: ${msg.from}\nSubject: ${msg.subject}\nSnippet: ${msg.snippet}`
                        )
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline pt-0.5"
                    >
                      Draft reply in Workspace
                      <ArrowUpRight className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!mailTo.trim() || !mailSubject.trim() || !mailBody.trim()) return;
              setPendingConfirm({
                title: 'Confirm sending Gmail message',
                description: 'This will send a real email from your connected Google account.',
                details: [
                  { label: 'To', value: mailTo.trim() },
                  { label: 'Subject', value: mailSubject.trim() },
                  { label: 'Body', value: mailBody.trim() },
                ],
                confirmLabel: 'Send Email',
                run: async () => {
                  await sendGmailMessage(accessToken, {
                    to: mailTo.trim(),
                    subject: mailSubject.trim(),
                    body: mailBody.trim(),
                  });
                  setMailTo('');
                  setMailSubject('');
                  setMailBody('');
                  return 'Email sent via Gmail.';
                },
              });
            }}
            className="space-y-2.5 p-4 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950"
          >
            <h3 className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">Send Email (requires confirmation)</h3>
            <input
              type="email"
              value={mailTo}
              onChange={(e) => setMailTo(e.target.value)}
              placeholder="Recipient email"
              required
              className="w-full px-3 py-1.5 text-xs rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900"
            />
            <input
              type="text"
              value={mailSubject}
              onChange={(e) => setMailSubject(e.target.value)}
              placeholder="Subject"
              required
              className="w-full px-3 py-1.5 text-xs rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900"
            />
            <textarea
              rows={4}
              value={mailBody}
              onChange={(e) => setMailBody(e.target.value)}
              placeholder="Message body…"
              required
              className="w-full px-3 py-1.5 text-xs rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 resize-y"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 rounded-md"
            >
              <Send className="w-3.5 h-3.5" />
              Review &amp; Send
            </button>
          </form>
        </div>
      )}

      {/* CALENDAR TAB */}
      {activeTab === 'calendar' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">Upcoming Events</h3>
            {loading && !loadedTabs.calendar ? (
              <div className="space-y-2">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-14 rounded-lg bg-zinc-100 dark:bg-zinc-800/70 animate-pulse" />
                ))}
              </div>
            ) : events.length === 0 ? (
              <p className="text-xs text-zinc-500 p-4 rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800">
                No upcoming events on your primary calendar.
              </p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {events.map((ev) => (
                  <div
                    key={ev.id}
                    className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                        {ev.summary}
                      </span>
                      {ev.htmlLink && isSafeHttpUrl(ev.htmlLink) && (
                        <a
                          href={ev.htmlLink}
                          target="_blank"
                          rel="noreferrer noopener"
                          className="text-blue-600 dark:text-blue-400 shrink-0"
                        >
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                    <div className="text-[11px] font-mono text-zinc-500">{ev.start}</div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!evSummary.trim() || !evStart || !evEnd) return;
              const startIso = new Date(evStart).toISOString();
              const endIso = new Date(evEnd).toISOString();
              setPendingConfirm({
                title: 'Confirm creating Google Calendar event',
                description: 'This will add a new event to your primary Google Calendar.',
                details: [
                  { label: 'Title', value: evSummary.trim() },
                  { label: 'Start', value: startIso },
                  { label: 'End', value: endIso },
                ],
                confirmLabel: 'Create Event',
                run: async () => {
                  await createCalendarEvent(accessToken, {
                    summary: evSummary.trim(),
                    startIso,
                    endIso,
                    description: evDesc.trim() || undefined,
                  });
                  setEvSummary('');
                  setEvStart('');
                  setEvEnd('');
                  setEvDesc('');
                  return 'Calendar event created.';
                },
              });
            }}
            className="space-y-2.5 p-4 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950"
          >
            <h3 className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">New Event (requires confirmation)</h3>
            <input
              type="text"
              value={evSummary}
              onChange={(e) => setEvSummary(e.target.value)}
              placeholder="Event title"
              required
              className="w-full px-3 py-1.5 text-xs rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="datetime-local"
                value={evStart}
                onChange={(e) => setEvStart(e.target.value)}
                required
                aria-label="Event start time"
                className="px-3 py-1.5 text-xs rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900"
              />
              <input
                type="datetime-local"
                value={evEnd}
                onChange={(e) => setEvEnd(e.target.value)}
                required
                aria-label="Event end time"
                className="px-3 py-1.5 text-xs rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900"
              />
            </div>
            <input
              type="text"
              value={evDesc}
              onChange={(e) => setEvDesc(e.target.value)}
              placeholder="Optional description"
              className="w-full px-3 py-1.5 text-xs rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 rounded-md"
            >
              <Plus className="w-3.5 h-3.5" />
              Review &amp; Schedule
            </button>
          </form>
        </div>
      )}

      {/* DRIVE TAB */}
      {activeTab === 'drive' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">App Files in Google Drive</h3>
            {loading && !loadedTabs.drive ? (
              <div className="space-y-2">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-12 rounded-lg bg-zinc-100 dark:bg-zinc-800/70 animate-pulse" />
                ))}
              </div>
            ) : driveFiles.length === 0 ? (
              <p className="text-xs text-zinc-500 p-4 rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800">
                No files created by this app in Drive yet.
              </p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {driveFiles.map((file) => (
                  <div
                    key={file.id}
                    className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                        {file.name}
                      </div>
                      <div className="text-[11px] font-mono text-zinc-500 truncate">{file.mimeType}</div>
                    </div>
                    {file.webViewLink && isSafeHttpUrl(file.webViewLink) && (
                      <a
                        href={file.webViewLink}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 dark:text-blue-400 shrink-0"
                      >
                        Open
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!driveName.trim() || !driveContent.trim()) return;
              setPendingConfirm({
                title: 'Confirm saving file to Google Drive',
                description: 'This will create a new text file in your Google Drive.',
                details: [
                  { label: 'Filename', value: driveName.trim() },
                  { label: 'Size', value: `${driveContent.length} characters` },
                ],
                confirmLabel: 'Save to Drive',
                run: async () => {
                  await createDriveTextFile(accessToken, {
                    name: driveName.trim(),
                    content: driveContent,
                  });
                  setDriveContent('');
                  return `Saved "${driveName.trim()}" to Google Drive.`;
                },
              });
            }}
            className="space-y-2.5 p-4 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950"
          >
            <h3 className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">Create Drive File (requires confirmation)</h3>
            <input
              type="text"
              value={driveName}
              onChange={(e) => setDriveName(e.target.value)}
              placeholder="notes.txt"
              required
              className="w-full px-3 py-1.5 text-xs font-mono rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900"
            />
            <textarea
              rows={4}
              value={driveContent}
              onChange={(e) => setDriveContent(e.target.value)}
              placeholder="File content…"
              required
              className="w-full px-3 py-1.5 text-xs rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 resize-y"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 rounded-md"
            >
              <Plus className="w-3.5 h-3.5" />
              Review &amp; Save
            </button>
          </form>
        </div>
      )}

      {/* TASKS TAB */}
      {activeTab === 'tasks' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">Your Google Tasks</h3>
            {loading && !loadedTabs.tasks ? (
              <div className="space-y-2">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-12 rounded-lg bg-zinc-100 dark:bg-zinc-800/70 animate-pulse" />
                ))}
              </div>
            ) : tasks.length === 0 ? (
              <p className="text-xs text-zinc-500 p-4 rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800">
                No tasks in your default Google Tasks list yet.
              </p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {tasks.map((task) => {
                  const done = task.status === 'completed';
                  return (
                    <div
                      key={task.id}
                      className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950 flex items-start gap-2.5"
                    >
                      <input
                        type="checkbox"
                        checked={done}
                        onChange={() =>
                          setPendingConfirm({
                            title: done ? 'Reopen Google Task?' : 'Mark Google Task complete?',
                            description: `This will update "${task.title}" in your Google Tasks.`,
                            details: [{ label: 'Task', value: task.title }],
                            confirmLabel: done ? 'Reopen Task' : 'Mark Complete',
                            run: async () => {
                              await toggleGoogleTaskStatus(accessToken, task.id, !done);
                              return done ? 'Task reopened.' : 'Task marked complete.';
                            },
                          })
                        }
                        aria-label={`Toggle task ${task.title}`}
                        className="mt-0.5 w-3.5 h-3.5 accent-zinc-900 dark:accent-zinc-100 cursor-pointer"
                      />
                      <div className="min-w-0">
                        <div className={`text-xs font-medium ${done ? 'line-through text-zinc-400' : 'text-zinc-900 dark:text-zinc-100'}`}>
                          {task.title}
                        </div>
                        {task.notes && <p className="text-[11px] text-zinc-500 mt-0.5">{task.notes}</p>}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!taskTitle.trim()) return;
              setPendingConfirm({
                title: 'Confirm creating Google Task',
                description: 'This will add a new item to your default Google Tasks list.',
                details: [
                  { label: 'Title', value: taskTitle.trim() },
                  ...(taskNotes.trim() ? [{ label: 'Notes', value: taskNotes.trim() }] : []),
                ],
                confirmLabel: 'Create Task',
                run: async () => {
                  await createGoogleTask(accessToken, {
                    title: taskTitle.trim(),
                    notes: taskNotes.trim() || undefined,
                  });
                  setTaskTitle('');
                  setTaskNotes('');
                  return 'Google Task created.';
                },
              });
            }}
            className="space-y-2.5 p-4 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950"
          >
            <h3 className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">New Task (requires confirmation)</h3>
            <input
              type="text"
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              placeholder="Task title"
              required
              className="w-full px-3 py-1.5 text-xs rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900"
            />
            <textarea
              rows={3}
              value={taskNotes}
              onChange={(e) => setTaskNotes(e.target.value)}
              placeholder="Optional notes…"
              className="w-full px-3 py-1.5 text-xs rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 resize-y"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 rounded-md"
            >
              <Plus className="w-3.5 h-3.5" />
              Review &amp; Add Task
            </button>
          </form>
        </div>
      )}

      {/* Mandatory Explicit Confirmation Modal */}
      {pendingConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={pendingConfirm.title}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
        >
          <div className="w-full max-w-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl p-5 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-display font-bold text-zinc-900 dark:text-zinc-50">
                  {pendingConfirm.title}
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                  {pendingConfirm.description}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPendingConfirm(null)}
                aria-label="Cancel confirmation"
                className="p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 p-3 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs">
              {pendingConfirm.details.map((d) => (
                <div key={d.label} className="space-y-0.5">
                  <div className="text-[11px] font-mono text-zinc-500">{d.label}</div>
                  <div className="text-zinc-800 dark:text-zinc-200 whitespace-pre-wrap break-words">
                    {d.value}
                  </div>
                </div>
              ))}
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={confirmRunning}
                onClick={() => setPendingConfirm(null)}
                className="px-3.5 py-1.5 text-xs font-medium rounded-md border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={confirmRunning}
                onClick={() => void executeConfirmedAction()}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 rounded-md hover:opacity-90 disabled:opacity-50"
              >
                {confirmRunning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                {pendingConfirm.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
