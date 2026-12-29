import type { ChatToolId } from './chatTools';

export interface ToolComboPreset {
  id: string;
  name: string;
  tools: ChatToolId[];
  defaultUrl?: string;
}

export interface WatchlistEntry {
  id: string;
  label: string;
  url: string;
  lastCheckedAt?: string;
  lastCharCount?: number;
}

export interface CustomSwarmRole {
  id: string;
  name: string;
  division: string;
  instruction: string;
}

export interface FlashcardItem {
  id: string;
  front: string;
  back: string;
  intervalDays: number;
  ease: number;
  reps: number;
  dueAt: string;
}

export type KanbanColumn = 'backlog' | 'doing' | 'review' | 'done';

export interface KanbanItem {
  id: string;
  title: string;
  column: KanbanColumn;
  tag?: string;
}

export interface CustomSlashMacro {
  id: string;
  command: string;
  label: string;
  prompt: string;
  tools: ChatToolId[];
}

export interface SuiteStateData {
  presets: ToolComboPreset[];
  watchlist: WatchlistEntry[];
  customRoles: CustomSwarmRole[];
  flashcards: FlashcardItem[];
  kanban: KanbanItem[];
  macros: CustomSlashMacro[];
  scratchpad: string;
}

export const SUITE_STORAGE_KEYS = {
  presets: 'atelier_suite_presets_v1',
  watchlist: 'atelier_suite_watchlist_v1',
  customRoles: 'atelier_suite_roles_v1',
  flashcards: 'atelier_suite_flashcards_v1',
  kanban: 'atelier_suite_kanban_v1',
  macros: 'atelier_suite_macros_v1',
  scratchpad: 'atelier_suite_scratchpad_v1',
} as const;

export const DEFAULT_SUITE_STATE: SuiteStateData = {
  presets: [
    {
      id: 'preset-research-swarm',
      name: 'Research + Swarm',
      tools: ['browser', 'web', 'swarm'],
    },
    {
      id: 'preset-cad-engineer',
      name: '3D CAD + Code',
      tools: ['sculta', 'sandbox'],
    },
    {
      id: 'preset-launch-kit',
      name: 'Launch Kit (All)',
      tools: ['web', 'swarm', 'design', 'sandbox'],
    },
  ],
  watchlist: [
    {
      id: 'wl-hn',
      label: 'Hacker News',
      url: 'https://news.ycombinator.com',
    },
  ],
  customRoles: [
    {
      id: 'role-critic',
      name: 'Reliability Critic',
      division: 'QA',
      instruction: 'Challenge hidden assumptions, cite edge cases, and suggest simpler fallbacks.',
    },
  ],
  flashcards: [
    {
      id: 'fc-manifold',
      front: 'What makes a 3D mesh watertight (manifold)?',
      back: 'Every edge is shared by exactly two faces with consistent outward normals and zero holes.',
      intervalDays: 1,
      ease: 2.5,
      reps: 0,
      dueAt: new Date().toISOString(),
    },
    {
      id: 'fc-ssrf',
      front: 'Why do server-side web proxies validate URLs against private IPs?',
      back: 'To prevent SSRF attacks that could read internal services or cloud metadata endpoints.',
      intervalDays: 1,
      ease: 2.5,
      reps: 0,
      dueAt: new Date().toISOString(),
    },
  ],
  kanban: [
    { id: 'kb-1', title: 'Review 3D CubeSat clearance tolerances', column: 'backlog', tag: 'CAD' },
    { id: 'kb-2', title: 'Combine Browser + Swarm for competitor matrix', column: 'doing', tag: 'Research' },
    { id: 'kb-3', title: 'Export .atelier backup with SHA-256 checksum', column: 'done', tag: 'Safety' },
  ],
  macros: [
    {
      id: 'mac-audit',
      command: '/audit',
      label: 'Full Reliability Audit',
      prompt: 'Audit this for edge cases, security risks, and missing verification steps.',
      tools: ['swarm', 'sandbox'],
    },
  ],
  scratchpad: 'Quick notes, target dimensions, or URLs stay saved locally right here.',
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function loadSuiteState(): SuiteStateData {
  if (typeof localStorage === 'undefined') return DEFAULT_SUITE_STATE;
  return {
    presets: readJson(SUITE_STORAGE_KEYS.presets, DEFAULT_SUITE_STATE.presets),
    watchlist: readJson(SUITE_STORAGE_KEYS.watchlist, DEFAULT_SUITE_STATE.watchlist),
    customRoles: readJson(SUITE_STORAGE_KEYS.customRoles, DEFAULT_SUITE_STATE.customRoles),
    flashcards: readJson(SUITE_STORAGE_KEYS.flashcards, DEFAULT_SUITE_STATE.flashcards),
    kanban: readJson(SUITE_STORAGE_KEYS.kanban, DEFAULT_SUITE_STATE.kanban),
    macros: readJson(SUITE_STORAGE_KEYS.macros, DEFAULT_SUITE_STATE.macros),
    scratchpad: (() => {
      try {
        return localStorage.getItem(SUITE_STORAGE_KEYS.scratchpad) ?? DEFAULT_SUITE_STATE.scratchpad;
      } catch {
        return DEFAULT_SUITE_STATE.scratchpad;
      }
    })(),
  };
}

export function saveSuiteState(state: SuiteStateData): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(SUITE_STORAGE_KEYS.presets, JSON.stringify(state.presets));
    localStorage.setItem(SUITE_STORAGE_KEYS.watchlist, JSON.stringify(state.watchlist));
    localStorage.setItem(SUITE_STORAGE_KEYS.customRoles, JSON.stringify(state.customRoles));
    localStorage.setItem(SUITE_STORAGE_KEYS.flashcards, JSON.stringify(state.flashcards));
    localStorage.setItem(SUITE_STORAGE_KEYS.kanban, JSON.stringify(state.kanban));
    localStorage.setItem(SUITE_STORAGE_KEYS.macros, JSON.stringify(state.macros));
    localStorage.setItem(SUITE_STORAGE_KEYS.scratchpad, state.scratchpad);
  } catch {
    // ignore storage quota errors gracefully
  }
}

export interface AtelierUniversalBundle {
  format: 'atelier-universal-bundle';
  version: 2;
  exportedAt: string;
  groupsInitialized: number;
  featureCount: number;
  workspace: unknown;
  suite: SuiteStateData;
  sha256: string;
}

export async function computeSha256Hex(text: string): Promise<string> {
  if (typeof globalThis.crypto?.subtle?.digest === 'function') {
    const encoded = new TextEncoder().encode(text);
    const hashBuffer = await globalThis.crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Deterministic lightweight fallback hash if Web Crypto is unavailable
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fnv-${(h >>> 0).toString(16).padStart(8, '0')}`;
}

export async function buildAtelierBundle(
  workspacePayload: unknown,
  suite: SuiteStateData
): Promise<AtelierUniversalBundle> {
  const core = {
    format: 'atelier-universal-bundle' as const,
    version: 2 as const,
    exportedAt: new Date().toISOString(),
    groupsInitialized: 10,
    featureCount: 200,
    workspace: workspacePayload,
    suite,
  };
  const sha256 = await computeSha256Hex(JSON.stringify(core));
  return { ...core, sha256 };
}

export async function verifyAtelierBundle(
  rawJson: string
): Promise<{ ok: true; bundle: AtelierUniversalBundle; checksumValid: boolean } | { ok: false; error: string }> {
  try {
    const parsed = JSON.parse(rawJson) as Partial<AtelierUniversalBundle>;
    if (parsed.format !== 'atelier-universal-bundle' || parsed.version !== 2 || !parsed.suite) {
      return { ok: false, error: 'Expected a valid .atelier v2 universal project bundle.' };
    }
    const { sha256 = '', ...core } = parsed;
    const expected = await computeSha256Hex(JSON.stringify(core));
    return {
      ok: true,
      bundle: parsed as AtelierUniversalBundle,
      checksumValid: expected === sha256,
    };
  } catch {
    return { ok: false, error: 'Invalid JSON inside bundle file.' };
  }
}

export function downloadTextFile(content: string, filename: string, mime = 'application/json;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
