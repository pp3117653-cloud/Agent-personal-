export const GOOGLE_WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/tasks',
] as const;

export interface GmailSummary {
  id: string;
  threadId: string;
  from: string;
  subject: string;
  date: string;
  snippet: string;
}

export interface CalendarEventSummary {
  id: string;
  summary: string;
  start: string;
  end: string;
  location?: string;
  htmlLink?: string;
}

export interface DriveFileSummary {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  webViewLink?: string;
}

export interface GoogleTaskSummary {
  id: string;
  title: string;
  notes?: string;
  status: 'needsAction' | 'completed';
  due?: string;
}

/**
 * Encodes a plain-text RFC 2822 email as UTF-8 base64url for Gmail API users.messages.send.
 * Strips CR/LF from header fields to prevent header injection.
 */
export function encodeMimeMessageBase64Url(params: {
  to: string;
  subject: string;
  body: string;
}): string {
  const safeTo = params.to.replace(/[\r\n]+/g, ' ').trim();
  const safeSubject = params.subject.replace(/[\r\n]+/g, ' ').trim();
  const mime = [
    `To: ${safeTo}`,
    `Subject: ${safeSubject}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: 8bit',
    '',
    params.body,
  ].join('\r\n');

  const bytes = new TextEncoder().encode(mime);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const base64 =
    typeof btoa === 'function'
      ? btoa(binary)
      : Buffer.from(bytes).toString('base64');
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function buildGoogleWorkspacePromptSection(
  connected: boolean,
  email?: string | null
): string {
  if (!connected) {
    return `\n\nGOOGLE WORKSPACE STATUS: Not signed in yet. If the user asks to read/send Gmail, manage Google Calendar, create Google Drive files, or update Google Tasks, direct them to Extensions → Paired Apps (Live) and click "Sign in with Google" (no manual secrets required).`;
  }
  return `\n\nGOOGLE WORKSPACE CONNECTED (${email || 'Google account'}) — ZERO SECRETS, LIVE OAUTH:
The user authorized direct access to Gmail, Google Calendar, Google Drive (app files), and Google Tasks.
When the user asks to read or change their Google Workspace data, emit a <tool_action> block so Atelier Agent displays an explicit Review & Confirm card (never claim an action already executed):
- List recent emails: <tool_action provider="google-workspace" action="gmail.list_messages" title="Read Recent Gmail Messages">{}</tool_action>
- Send email: <tool_action provider="google-workspace" action="gmail.send" title="Send Gmail Message">{"to":"name@example.com","subject":"...","body":"..."}</tool_action>
- List calendar events: <tool_action provider="google-workspace" action="calendar.list_events" title="List Upcoming Calendar Events">{}</tool_action>
- Create calendar event: <tool_action provider="google-workspace" action="calendar.create_event" title="Create Calendar Event">{"summary":"...","startIso":"2026-12-29T10:00:00Z","endIso":"2026-12-29T11:00:00Z","description":"..."}</tool_action>
- List app Drive files: <tool_action provider="google-workspace" action="drive.list_files" title="List Google Drive Files">{}</tool_action>
- Save text file to Drive: <tool_action provider="google-workspace" action="drive.create_file" title="Save File to Google Drive">{"name":"notes.txt","content":"..."}</tool_action>
- List Google Tasks: <tool_action provider="google-workspace" action="tasks.list" title="List Google Tasks">{}</tool_action>
- Create Google Task: <tool_action provider="google-workspace" action="tasks.create" title="Create Google Task">{"title":"...","notes":"..."}</tool_action>`;
}
