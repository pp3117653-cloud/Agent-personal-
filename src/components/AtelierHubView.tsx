import React, { useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Blocks,
  Box,
  Compass,
  FolderOpen,
  Globe,
  HardDriveDownload,
  Layers,
  MessageSquare,
  Palette,
  Plus,
  Send,
  ShieldCheck,
  TerminalSquare,
} from 'lucide-react';
import type { AgentTask } from '../types/agent';
import type { BrowserBookmark } from '../utils/workspaceBackup';

export type HubTargetView =
  | 'workspace'
  | 'browser'
  | 'sculta'
  | 'swarm'
  | 'sandbox'
  | 'design'
  | 'library'
  | 'extensions'
  | 'memory'
  | 'system'
  | 'backup'
  | 'capabilities';

export interface AtelierHubViewProps {
  engineLabel: string;
  tasks: AgentTask[];
  artifactCount: number;
  connectedCount: number;
  enabledSkillCount: number;
  memoryCount: number;
  savedScultaCount: number;
  bookmarks: BrowserBookmark[];
  onNavigate: (target: HubTargetView) => void;
  onQuickPrompt: (prompt: string) => void;
  onSelectTask: (task: AgentTask) => void;
  onNewTask: () => void;
  onOpenConnectModel: () => void;
  onOpenBookmark: (url: string) => void;
  onExportBackup: () => void;
}

const STUDIO_ROOMS: Array<{
  id: HubTargetView;
  title: string;
  description: string;
  detail: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'browser',
    title: 'Agent Browser',
    description: 'Clean Markdown web reader, numbered element handles, and Auto-Browse Co-Pilot.',
    detail: 'Web Studio',
    icon: Globe,
  },
  {
    id: 'sculta',
    title: 'Sculta 3D',
    description: 'Pure-Rust WASM CAD studio with watertight assemblies, blueprints, and GLB/STEP export.',
    detail: '6 assemblies · 6 parts',
    icon: Box,
  },
  {
    id: 'swarm',
    title: 'Agent Swarm',
    description: 'Deploy 1 to 100 specialist agents in parallel with bounded concurrency and synthesis.',
    detail: 'Multi-Agent',
    icon: Layers,
  },
  {
    id: 'sandbox',
    title: 'Code Sandbox',
    description: 'Isolated JavaScript and Python runtime for testing scripts and saving deliverables.',
    detail: 'Execution',
    icon: TerminalSquare,
  },
  {
    id: 'design',
    title: 'Design Studio',
    description: 'Templates and live rendering tools for posters, flyers, slides, and visual media.',
    detail: 'Media',
    icon: Palette,
  },
  {
    id: 'library',
    title: 'Deliverables',
    description: 'Every generated poster, reel, spreadsheet, slide deck, and document in one gallery.',
    detail: 'Library',
    icon: FolderOpen,
  },
];

export function AtelierHubView({
  engineLabel,
  tasks,
  artifactCount,
  connectedCount,
  enabledSkillCount,
  memoryCount,
  savedScultaCount,
  bookmarks,
  onNavigate,
  onQuickPrompt,
  onSelectTask,
  onNewTask,
  onOpenConnectModel,
  onOpenBookmark,
  onExportBackup,
}: AtelierHubViewProps) {
  const [quickInput, setQuickInput] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = quickInput.trim();
    if (!cleaned) return;
    setQuickInput('');
    onQuickPrompt(cleaned);
  };

  return (
    <div className="h-full overflow-y-auto bg-canvas">
      <div className="max-w-[1160px] mx-auto px-6 sm:px-10 py-10 sm:py-14 space-y-12">
        {/* Hero / Unified Launcher */}
        <section className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <p className="text-xs font-medium text-ink-muted">
                Atelier Agent · {engineLabel}
              </p>
              <h1 className="text-3xl sm:text-4xl font-display font-bold tracking-tight text-ink text-balance">
                Every tool in its own place.
              </h1>
              <p className="text-[15px] text-ink-secondary leading-relaxed">
                Start any task from chat and let Atelier pick the right tool automatically, or step straight into a dedicated studio below.
              </p>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={onOpenConnectModel}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-strong bg-panel text-ink hover:bg-subtle transition-colors whitespace-nowrap"
              >
                Model Settings
              </button>
              <button
                type="button"
                onClick={onNewTask}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#14161A] dark:bg-[#F2F4F8] text-white dark:text-[#0A0C10] hover:opacity-90 transition-opacity whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                New Chat
              </button>
            </div>
          </div>

          <form
            onSubmit={handleSubmit}
            className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 p-2 rounded-2xl bg-panel border border-hairline shadow-xs focus-within:border-[#2554E8] dark:focus-within:border-[#5687FF] transition-colors"
          >
            <input
              type="text"
              value={quickInput}
              onChange={(e) => setQuickInput(e.target.value)}
              placeholder="Ask anything, paste a URL to browse, or describe a 3D part to build..."
              aria-label="Start a task from home"
              className="flex-1 px-3 py-2.5 bg-transparent text-sm text-ink placeholder:text-ink-muted focus:outline-none"
            />
            <button
              type="submit"
              disabled={!quickInput.trim()}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold rounded-xl bg-[#2554E8] dark:bg-[#5687FF] text-white hover:opacity-90 disabled:opacity-40 transition-opacity whitespace-nowrap shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              Run in Chat
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-ink-muted">
            <span>Try:</span>
            {[
              'Read https://news.ycombinator.com and summarize',
              'Design a 3D beveled flange with center bore',
              'Plan a 12-month savings sheet',
            ].map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => onQuickPrompt(sample)}
                className="text-ink-secondary hover:text-[#2554E8] dark:hover:text-[#5687FF] underline underline-offset-4 decoration-[#D4D0C5] dark:decoration-[#2D3546] hover:decoration-current transition-colors"
              >
                {sample}
              </button>
            ))}
          </div>
        </section>

        {/* Dedicated Studios Grid */}
        <section className="space-y-4 border-t border-hairline pt-10">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2 className="text-lg font-display font-semibold text-ink">Studios</h2>
              <p className="text-xs text-ink-secondary mt-0.5">
                Dedicated full-screen rooms for browsing, 3D CAD, multi-agent runs, code, and media.
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-ink-muted whitespace-nowrap">
              {artifactCount} deliverable{artifactCount === 1 ? '' : 's'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {STUDIO_ROOMS.map((room) => {
              const Icon = room.icon;
              const dynamicDetail =
                room.id === 'library'
                  ? `${artifactCount} file${artifactCount === 1 ? '' : 's'}`
                  : room.id === 'sculta' && savedScultaCount > 0
                    ? `6 assemblies · ${savedScultaCount} saved`
                    : room.detail;

              return (
                <button
                  key={room.id}
                  type="button"
                  onClick={() => onNavigate(room.id)}
                  className="group text-left p-5 rounded-2xl bg-panel border border-hairline hover:border-strong transition-all flex flex-col justify-between gap-6"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="w-9 h-9 rounded-xl bg-subtle text-ink inline-flex items-center justify-center group-hover:bg-[#EAF0FF] group-hover:text-[#2554E8] dark:group-hover:bg-[#5687FF]/15 dark:group-hover:text-[#5687FF] transition-colors">
                        <Icon className="w-4 h-4" />
                      </span>
                      <ArrowUpRight className="w-4 h-4 text-ink-muted group-hover:text-ink transition-colors" />
                    </div>
                    <div>
                      <h3 className="text-[15px] font-display font-semibold text-ink">
                        {room.title}
                      </h3>
                      <p className="text-xs text-ink-secondary leading-relaxed mt-1">
                        {room.description}
                      </p>
                    </div>
                  </div>
                  <div className="text-[11px] font-mono text-ink-muted">{dynamicDetail}</div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Bottom Split: Recent Chats + System & Connections */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 border-t border-hairline pt-10 pb-6">
          {/* Recent Chats */}
          <div className="lg:col-span-7 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-lg font-display font-semibold text-ink">Recent Chats</h2>
              <button
                type="button"
                onClick={() => onNavigate('workspace')}
                className="inline-flex items-center gap-1 text-xs font-medium text-ink-secondary hover:text-ink transition-colors"
              >
                Open Chat
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="divide-y divide-[#E4E1D9] dark:divide-[#212734] border-y border-hairline">
              {tasks.slice(0, 5).map((task) => (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => onSelectTask(task)}
                  className="w-full py-3.5 flex items-center justify-between gap-4 text-left hover:px-2 rounded-lg hover:bg-panel/80 transition-all"
                >
                  <div className="min-w-0 flex items-center gap-3">
                    <MessageSquare className="w-4 h-4 text-ink-muted shrink-0" />
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-ink truncate">{task.title}</div>
                      <div className="text-xs text-ink-muted mt-0.5 tabular-nums">
                        {task.category} · {task.artifacts.length} file{task.artifacts.length === 1 ? '' : 's'}
                      </div>
                    </div>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                </button>
              ))}
              {tasks.length === 0 && (
                <div className="py-8 text-sm text-ink-muted">
                  No saved chats yet. Start a task above to create your first deliverable.
                </div>
              )}
            </div>
          </div>

          {/* Connections, Settings & Data */}
          <div className="lg:col-span-5 space-y-6">
            <div className="space-y-4">
              <h2 className="text-lg font-display font-semibold text-ink">Manage & Connect</h2>
              <div className="divide-y divide-[#E4E1D9] dark:divide-[#212734] border-y border-hairline">
                {[
                  {
                    id: 'extensions' as const,
                    label: 'Connect & Public APIs',
                    meta: `${connectedCount} connected · ${enabledSkillCount} skills active`,
                    icon: Blocks,
                  },
                  {
                    id: 'memory' as const,
                    label: 'Memory & Identity',
                    meta: `${memoryCount} active note${memoryCount === 1 ? '' : 's'}`,
                    icon: Compass,
                  },
                  {
                    id: 'system' as const,
                    label: 'Safety & Traces',
                    meta: 'Rate limits and circuit breaker',
                    icon: ShieldCheck,
                  },
                  {
                    id: 'backup' as const,
                    label: 'Backup & Local Data',
                    meta: `${tasks.length} tasks · ${savedScultaCount} models · ${bookmarks.length} bookmarks`,
                    icon: HardDriveDownload,
                  },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onNavigate(item.id)}
                      className="w-full py-3.5 flex items-center justify-between gap-3 text-left hover:px-2 rounded-lg hover:bg-panel/80 transition-all"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Icon className="w-4 h-4 text-ink-muted shrink-0" />
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-ink">{item.label}</div>
                          <div className="text-xs text-ink-muted truncate">{item.meta}</div>
                        </div>
                      </div>
                      <ArrowRight className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={onExportBackup}
                className="text-xs font-medium text-[#2554E8] dark:text-[#5687FF] hover:underline"
              >
                Export JSON backup now (keys excluded)
              </button>
            </div>

            {bookmarks.length > 0 && (
              <div className="space-y-2 pt-2">
                <div className="text-xs font-medium text-ink-muted">Saved Browser Bookmarks</div>
                <div className="space-y-1.5">
                  {bookmarks.slice(0, 4).map((bm) => (
                    <button
                      key={bm.id}
                      type="button"
                      onClick={() => onOpenBookmark(bm.url)}
                      className="w-full flex items-center justify-between gap-2 text-left py-1.5 text-xs text-ink-secondary hover:text-ink transition-colors"
                    >
                      <span className="truncate">{bm.title}</span>
                      <ArrowUpRight className="w-3 h-3 shrink-0 text-ink-muted" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
