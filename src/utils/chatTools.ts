import type { AutoRoutePlan } from './autoRouter';
import { validateExternalEndpointUrl } from './urlGuard';

export type ChatToolId = 'browser' | 'sculta' | 'swarm' | 'sandbox' | 'web' | 'design';

export type ChatWorkbenchTab =
  | 'files'
  | 'browser'
  | 'sculta'
  | 'swarm'
  | 'sandbox'
  | 'design'
  | 'suite'
  | 'connect'
  | 'settings';

export interface ChatToolDescriptor {
  id: ChatToolId;
  label: string;
  shortHint: string;
  slash: string;
}

export const CHAT_TOOLS: ChatToolDescriptor[] = [
  { id: 'browser', label: 'Browser', shortHint: 'Read a public webpage', slash: '/browse' },
  { id: 'sculta', label: 'Sculta 3D', shortHint: 'Build watertight 3D CAD', slash: '/3d' },
  { id: 'swarm', label: 'Swarm', shortHint: 'Run specialist agents together', slash: '/swarm' },
  { id: 'sandbox', label: 'Code', shortHint: 'Generate runnable sandbox code', slash: '/code' },
  { id: 'web', label: 'Web', shortHint: 'Live grounded web search', slash: '/web' },
  { id: 'design', label: 'Design', shortHint: 'Render poster, slide or media', slash: '/design' },
];

export interface SlashCommandItem {
  command: string;
  label: string;
  description: string;
  kind: 'tool' | 'workbench' | 'action';
  toolId?: ChatToolId;
  workbenchTab?: ChatWorkbenchTab;
  settingsTab?: 'model' | 'memory' | 'safety' | 'backup' | 'guide';
  actionId?: 'export-backup' | 'new-chat' | 'connect-model';
}

export const SLASH_COMMANDS: SlashCommandItem[] = [
  { command: '/browse', label: 'Agent Browser', description: 'Toggle live web reader for this message', kind: 'tool', toolId: 'browser', workbenchTab: 'browser' },
  { command: '/3d', label: 'Sculta 3D CAD', description: 'Toggle watertight Rust 3D CAD generation', kind: 'tool', toolId: 'sculta', workbenchTab: 'sculta' },
  { command: '/swarm', label: 'Agent Swarm', description: 'Deploy multiple specialist agents in parallel', kind: 'tool', toolId: 'swarm', workbenchTab: 'swarm' },
  { command: '/code', label: 'Code Sandbox', description: 'Generate runnable JS/Python & open Code pane', kind: 'tool', toolId: 'sandbox', workbenchTab: 'sandbox' },
  { command: '/web', label: 'Live Web Search', description: 'Force live grounded web search', kind: 'tool', toolId: 'web' },
  { command: '/design', label: 'Design & Media', description: 'Render visual posters, reels, or slides', kind: 'tool', toolId: 'design', workbenchTab: 'design' },
  { command: '/files', label: 'Open Files', description: 'Show Deliverables right beside Chat', kind: 'workbench', workbenchTab: 'files' },
  { command: '/suite', label: 'All 200 Suite', description: 'Open all 10 Groups & live Labs right inside Chat', kind: 'workbench', workbenchTab: 'suite' },
  { command: '/apps', label: 'Open Connect & APIs', description: 'Open Extensions & Public APIs inside Chat', kind: 'workbench', workbenchTab: 'connect' },
  { command: '/model', label: 'AI Model Settings', description: 'Configure Base URL, API Key & Model ID', kind: 'workbench', workbenchTab: 'settings', settingsTab: 'model' },
  { command: '/memory', label: 'Memory & Identity', description: 'Open Memory & Reminders inside Chat', kind: 'workbench', workbenchTab: 'settings', settingsTab: 'memory' },
  { command: '/safety', label: 'Safety & Traces', description: 'Open rate limits & traces inside Chat', kind: 'workbench', workbenchTab: 'settings', settingsTab: 'safety' },
  { command: '/backup', label: 'Backup & Data', description: 'Export or restore JSON backup inside Chat', kind: 'workbench', workbenchTab: 'settings', settingsTab: 'backup' },
  { command: '/export', label: 'Export JSON Backup', description: 'Download portable backup now (keys excluded)', kind: 'action', actionId: 'export-backup' },
  { command: '/new', label: 'New Chat', description: 'Start a fresh conversation', kind: 'action', actionId: 'new-chat' },
];

export interface MergedExecutionPlan {
  browserUrl: string | null;
  shouldRunSculta: boolean;
  shouldRunSwarm: boolean;
  swarmAgentCount: number;
  shouldEnableWebSearch: boolean;
  shouldIncludeSandboxHint: boolean;
  shouldIncludeDesignHint: boolean;
  activeToolLabels: string[];
}

function normalizeSafeUrl(raw?: string | null): string | null {
  if (!raw?.trim()) return null;
  const candidate = /^https?:\/\//i.test(raw.trim()) ? raw.trim() : `https://${raw.trim()}`;
  const check = validateExternalEndpointUrl(candidate);
  return check.valid && check.normalizedUrl ? check.normalizedUrl : null;
}

/**
 * Merges Auto-Router detections with any user multi-selected tools so multiple
 * engines (e.g. Browser + Sculta 3D + Swarm + Web Search) can run simultaneously
 * on the exact same chat message without overriding each other.
 */
export function mergeToolOverrides(
  autoPlan: AutoRoutePlan | null,
  selectedTools: ChatToolId[],
  manualBrowserUrl?: string
): MergedExecutionPlan {
  const manual = new Set(selectedTools);

  const safeManualUrl = manual.has('browser') ? normalizeSafeUrl(manualBrowserUrl) : null;
  const browserUrl = safeManualUrl ?? autoPlan?.browserUrl ?? null;

  const shouldRunSculta = manual.has('sculta') || Boolean(autoPlan?.shouldRunSculta);
  const shouldIncludeSandboxHint = manual.has('sandbox') || autoPlan?.suggestedStudio === 'sandbox';
  const shouldIncludeDesignHint = manual.has('design');
  const shouldEnableWebSearch = manual.has('web') || Boolean(autoPlan?.shouldEnableWebSearch);

  // Unlike Auto-Router (which drops swarm count to 1 for solo Sculta turns),
  // if the user explicitly checks Swarm alongside Sculta/Browser, run BOTH together.
  const autoCount = autoPlan?.recommendedAgentCount ?? 1;
  const shouldRunSwarm = manual.has('swarm') || autoCount >= 2;
  const swarmAgentCount = manual.has('swarm') ? Math.max(4, autoCount) : autoCount;

  const activeToolLabels: string[] = [];
  if (browserUrl) activeToolLabels.push('Agent Browser');
  if (shouldRunSculta) activeToolLabels.push('Sculta 3D');
  if (shouldRunSwarm) activeToolLabels.push(`Swarm (${swarmAgentCount})`);
  if (shouldIncludeSandboxHint) activeToolLabels.push('Code Sandbox');
  if (shouldIncludeDesignHint) activeToolLabels.push('Design Studio');
  if (shouldEnableWebSearch) activeToolLabels.push('Web Search');

  return {
    browserUrl,
    shouldRunSculta,
    shouldRunSwarm,
    swarmAgentCount,
    shouldEnableWebSearch,
    shouldIncludeSandboxHint,
    shouldIncludeDesignHint,
    activeToolLabels,
  };
}

/**
 * Parses leading slash commands from a chat message (allows stacking multiple,
 * e.g. "/browse https://news.ycombinator.com /swarm /3d Build a summary kiosk").
 */
export function parseLeadingSlashCommands(rawInput: string): {
  tools: ChatToolId[];
  extractedUrl: string | null;
  cleanedPrompt: string;
} {
  let rest = rawInput.trim();
  const tools = new Set<ChatToolId>();
  let extractedUrl: string | null = null;

  while (rest.startsWith('/')) {
    const match = rest.match(/^\/([a-z0-9-]+)\s*/i);
    if (!match) break;
    const token = match[1].toLowerCase();
    const mapped: Record<string, ChatToolId | undefined> = {
      browse: 'browser',
      browser: 'browser',
      '3d': 'sculta',
      sculta: 'sculta',
      cad: 'sculta',
      swarm: 'swarm',
      agents: 'swarm',
      code: 'sandbox',
      sandbox: 'sandbox',
      web: 'web',
      search: 'web',
      design: 'design',
      media: 'design',
    };
    const tool = mapped[token];
    if (!tool) break;
    tools.add(tool);
    rest = rest.slice(match[0].length);

    if (tool === 'browser') {
      const urlMatch = rest.match(/^(https?:\/\/[^\s]+|[a-z0-9.-]+\.[a-z]{2,}(?:\/[^\s]*)?)\s*/i);
      if (urlMatch) {
        const valid = normalizeSafeUrl(urlMatch[1]);
        if (valid) {
          extractedUrl = valid;
          rest = rest.slice(urlMatch[0].length);
        }
      }
    }
  }

  return {
    tools: [...tools],
    extractedUrl,
    cleanedPrompt: rest.trim() || rawInput.trim(),
  };
}
