import type {
  AgentIdentityProfile,
  AgentTask,
  MemoryNote,
  ReminderItem,
} from '../types/agent';
import type { AgentSkill } from '../data/extensionsCatalog';
import type { ScultaSavedModel } from '../data/scultaAssemblies';

export interface BrowserBookmark {
  id: string;
  title: string;
  url: string;
  savedAt: string;
}

export interface WorkspaceBackupPayload {
  schema: 'atelier-agent-backup';
  version: 1;
  exportedAt: string;
  tasks: AgentTask[];
  memoryNotes: MemoryNote[];
  reminders: ReminderItem[];
  identity?: AgentIdentityProfile;
  skills?: AgentSkill[];
  customScultaModels?: ScultaSavedModel[];
  browserBookmarks?: BrowserBookmark[];
}

export interface BackupParseResult {
  ok: true;
  payload: WorkspaceBackupPayload;
  summary: string;
}

export interface BackupParseError {
  ok: false;
  error: string;
}

/**
 * Builds a clean, secret-free JSON backup payload. Never includes API keys,
 * auth headers, or OAuth access tokens.
 */
export function buildWorkspaceBackup(input: {
  tasks: AgentTask[];
  memoryNotes: MemoryNote[];
  reminders: ReminderItem[];
  identity?: AgentIdentityProfile;
  skills?: AgentSkill[];
  customScultaModels?: ScultaSavedModel[];
  browserBookmarks?: BrowserBookmark[];
}): WorkspaceBackupPayload {
  // Strip any transient rendered data URLs to keep backup portable and compact.
  const compactTasks = input.tasks.map((task) => ({
    ...task,
    artifacts: task.artifacts.map((art) => {
      const { renderedImageUrl: _unused, ...rest } = art;
      void _unused;
      return rest;
    }),
  }));

  return {
    schema: 'atelier-agent-backup',
    version: 1,
    exportedAt: new Date().toISOString(),
    tasks: compactTasks,
    memoryNotes: input.memoryNotes,
    reminders: input.reminders,
    identity: input.identity,
    skills: input.skills,
    customScultaModels: input.customScultaModels ?? [],
    browserBookmarks: input.browserBookmarks ?? [],
  };
}

/**
 * Safely parses and validates an imported backup JSON string before applying it.
 */
export function parseWorkspaceBackupJson(raw: string): BackupParseResult | BackupParseError {
  if (!raw || raw.length > 15 * 1024 * 1024) {
    return { ok: false, error: 'Backup file is empty or exceeds the 15 MB limit.' };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, error: 'That file is not valid JSON.' };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Backup file must contain a JSON object.' };
  }
  const obj = parsed as Record<string, unknown>;
  if (obj.schema !== 'atelier-agent-backup' || obj.version !== 1) {
    return { ok: false, error: 'Unsupported backup file format (expected Atelier Agent backup v1).' };
  }
  if (!Array.isArray(obj.tasks) || !Array.isArray(obj.memoryNotes) || !Array.isArray(obj.reminders)) {
    return { ok: false, error: 'Backup file is missing required tasks, memory, or reminders lists.' };
  }

  const tasks = obj.tasks as AgentTask[];
  const memoryNotes = obj.memoryNotes as MemoryNote[];
  const reminders = obj.reminders as ReminderItem[];
  const customScultaModels = Array.isArray(obj.customScultaModels)
    ? (obj.customScultaModels as ScultaSavedModel[])
    : [];
  const browserBookmarks = Array.isArray(obj.browserBookmarks)
    ? (obj.browserBookmarks as BrowserBookmark[])
    : [];

  return {
    ok: true,
    payload: {
      schema: 'atelier-agent-backup',
      version: 1,
      exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
      tasks,
      memoryNotes,
      reminders,
      identity:
        obj.identity && typeof obj.identity === 'object' && !Array.isArray(obj.identity)
          ? (obj.identity as AgentIdentityProfile)
          : undefined,
      skills: Array.isArray(obj.skills) ? (obj.skills as AgentSkill[]) : undefined,
      customScultaModels,
      browserBookmarks,
    },
    summary: `${tasks.length} task(s), ${memoryNotes.length} memory note(s), ${customScultaModels.length} Sculta model(s), and ${browserBookmarks.length} bookmark(s)`,
  };
}

export function triggerJsonDownload(payload: WorkspaceBackupPayload): string {
  const dateStr = new Date().toISOString().slice(0, 10);
  const filename = `atelier-agent-backup-${dateStr}.json`;
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
  return filename;
}
