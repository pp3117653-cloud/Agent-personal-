import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  GOOGLE_WORKSPACE_SCOPES,
  encodeMimeMessageBase64Url,
  type CalendarEventSummary,
  type DriveFileSummary,
  type GmailSummary,
  type GoogleTaskSummary,
} from './googleWorkspaceHelpers';

const app: FirebaseApp = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
for (const scope of GOOGLE_WORKSPACE_SCOPES) {
  provider.addScope(scope);
}

// Keep OAuth access token strictly in memory — NEVER localStorage or sessionStorage.
let isSigningIn = false;
let cachedAccessToken: string | null = null;

export class WorkspaceAuthError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function initGoogleWorkspaceAuth(
  onAuthSuccess: (user: User, token: string) => void,
  onAuthFailure: () => void
) {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user && cachedAccessToken) {
      onAuthSuccess(user, cachedAccessToken);
    } else if (!isSigningIn) {
      cachedAccessToken = null;
      onAuthFailure();
    }
  });
}

export async function signInWithGoogleWorkspace(): Promise<{ user: User; accessToken: string }> {
  isSigningIn = true;
  try {
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Google sign-in did not return a Workspace access token. Please try again.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export async function signOutGoogleWorkspace(): Promise<void> {
  await auth.signOut();
  cachedAccessToken = null;
}

export function getWorkspaceAccessToken(): string | null {
  return cachedAccessToken;
}

async function googleFetch(url: string, token: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init?.headers ?? {}),
    },
  });
  if (res.status === 401) {
    cachedAccessToken = null;
    throw new WorkspaceAuthError(401, 'Your Google session expired. Please sign in again.');
  }
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new WorkspaceAuthError(
      res.status,
      `Google API error (${res.status})${detail ? `: ${detail.slice(0, 180)}` : ''}`
    );
  }
  return res;
}

// ---------------------------------------------------------------------------
// Gmail
// ---------------------------------------------------------------------------
export async function listGmailMessages(token: string, maxResults = 8): Promise<GmailSummary[]> {
  const listRes = await googleFetch(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=${maxResults}`,
    token
  );
  const listData = (await listRes.json()) as { messages?: Array<{ id: string; threadId: string }> };
  const stubs = listData.messages ?? [];
  if (stubs.length === 0) return [];

  const details = await Promise.all(
    stubs.slice(0, maxResults).map(async (stub) => {
      const r = await googleFetch(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(stub.id)}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date`,
        token
      );
      const msg = (await r.json()) as {
        id: string;
        threadId: string;
        snippet?: string;
        payload?: { headers?: Array<{ name: string; value: string }> };
      };
      const headers = msg.payload?.headers ?? [];
      const h = (name: string) =>
        headers.find((item) => item.name.toLowerCase() === name.toLowerCase())?.value ?? '';
      return {
        id: msg.id,
        threadId: msg.threadId,
        from: h('From') || '(unknown sender)',
        subject: h('Subject') || '(no subject)',
        date: h('Date'),
        snippet: msg.snippet ?? '',
      } satisfies GmailSummary;
    })
  );
  return details;
}

export async function sendGmailMessage(
  token: string,
  params: { to: string; subject: string; body: string }
): Promise<{ id: string }> {
  const raw = encodeMimeMessageBase64Url(params);
  const res = await googleFetch(
    'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
    token,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ raw }),
    }
  );
  return (await res.json()) as { id: string };
}

// ---------------------------------------------------------------------------
// Google Calendar
// ---------------------------------------------------------------------------
export async function listCalendarEvents(
  token: string,
  maxResults = 10
): Promise<CalendarEventSummary[]> {
  const timeMin = new Date().toISOString();
  const res = await googleFetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?singleEvents=true&orderBy=startTime&timeMin=${encodeURIComponent(timeMin)}&maxResults=${maxResults}`,
    token
  );
  const data = (await res.json()) as {
    items?: Array<{
      id: string;
      summary?: string;
      location?: string;
      htmlLink?: string;
      start?: { dateTime?: string; date?: string };
      end?: { dateTime?: string; date?: string };
    }>;
  };
  return (data.items ?? []).map((ev) => ({
    id: ev.id,
    summary: ev.summary || '(untitled event)',
    start: ev.start?.dateTime || ev.start?.date || '',
    end: ev.end?.dateTime || ev.end?.date || '',
    location: ev.location,
    htmlLink: ev.htmlLink,
  }));
}

export async function createCalendarEvent(
  token: string,
  params: { summary: string; startIso: string; endIso: string; description?: string }
): Promise<CalendarEventSummary> {
  const res = await googleFetch(
    'https://www.googleapis.com/calendar/v3/calendars/primary/events',
    token,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        summary: params.summary,
        description: params.description || undefined,
        start: { dateTime: params.startIso },
        end: { dateTime: params.endIso },
      }),
    }
  );
  const ev = (await res.json()) as {
    id: string;
    summary?: string;
    htmlLink?: string;
    start?: { dateTime?: string };
    end?: { dateTime?: string };
  };
  return {
    id: ev.id,
    summary: ev.summary || params.summary,
    start: ev.start?.dateTime || params.startIso,
    end: ev.end?.dateTime || params.endIso,
    htmlLink: ev.htmlLink,
  };
}

// ---------------------------------------------------------------------------
// Google Drive (drive.file scope — least privilege)
// ---------------------------------------------------------------------------
export async function listDriveFiles(token: string, maxResults = 12): Promise<DriveFileSummary[]> {
  const res = await googleFetch(
    `https://www.googleapis.com/drive/v3/files?pageSize=${maxResults}&orderBy=modifiedTime%20desc&fields=files(id,name,mimeType,modifiedTime,webViewLink)&q=trashed%3Dfalse`,
    token
  );
  const data = (await res.json()) as { files?: DriveFileSummary[] };
  return data.files ?? [];
}

export async function createDriveTextFile(
  token: string,
  params: { name: string; content: string; mimeType?: string }
): Promise<DriveFileSummary> {
  const boundary = `atelier_drive_${Date.now()}`;
  const mimeType = params.mimeType || 'text/plain';
  const metadata = JSON.stringify({ name: params.name, mimeType });
  const body = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    metadata,
    `--${boundary}`,
    `Content-Type: ${mimeType}; charset=UTF-8`,
    '',
    params.content,
    `--${boundary}--`,
  ].join('\r\n');

  const res = await googleFetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,modifiedTime,webViewLink',
    token,
    {
      method: 'POST',
      headers: {
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
    }
  );
  return (await res.json()) as DriveFileSummary;
}

// ---------------------------------------------------------------------------
// Google Tasks
// ---------------------------------------------------------------------------
export async function listGoogleTasks(token: string, maxResults = 15): Promise<GoogleTaskSummary[]> {
  const res = await googleFetch(
    `https://tasks.googleapis.com/tasks/v1/lists/@default/tasks?showCompleted=true&maxResults=${maxResults}`,
    token
  );
  const data = (await res.json()) as { items?: GoogleTaskSummary[] };
  return data.items ?? [];
}

export async function createGoogleTask(
  token: string,
  params: { title: string; notes?: string; due?: string }
): Promise<GoogleTaskSummary> {
  const res = await googleFetch(
    'https://tasks.googleapis.com/tasks/v1/lists/@default/tasks',
    token,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: params.title,
        notes: params.notes || undefined,
        due: params.due || undefined,
      }),
    }
  );
  return (await res.json()) as GoogleTaskSummary;
}

export async function toggleGoogleTaskStatus(
  token: string,
  taskId: string,
  completed: boolean
): Promise<GoogleTaskSummary> {
  const res = await googleFetch(
    `https://tasks.googleapis.com/tasks/v1/lists/@default/tasks/${encodeURIComponent(taskId)}`,
    token,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status: completed ? 'completed' : 'needsAction',
      }),
    }
  );
  return (await res.json()) as GoogleTaskSummary;
}
