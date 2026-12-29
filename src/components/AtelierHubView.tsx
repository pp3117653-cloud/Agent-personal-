import React, { useEffect, useRef, useState } from 'react';
import {
  AppWindow,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  Blocks,
  Box,
  Compass,
  FolderOpen,
  Globe,
  HardDriveDownload,
  Layers,
  MessageSquare,
  Mic,
  Network,
  Palette,
  Plus,
  Presentation,
  ShieldCheck,
  Telescope,
  TerminalSquare,
  Wrench,
} from 'lucide-react';
import type { AgentTask } from '../types/agent';
import type { BrowserBookmark } from '../utils/workspaceBackup';
import { CHAT_TOOLS, type ChatToolId } from '../utils/chatTools';

export type HubTargetView =
  | 'workspace'
  | 'browser'
  | 'sculta'
  | 'swarm'
  | 'sandbox'
  | 'design'
  | 'library'
  | 'extensions'
  | 'routes'
  | 'memory'
  | 'system'
  | 'backup'
  | 'capabilities'
  | 'suite';

export interface AtelierHubViewProps {
  engineLabel: string;
  tasks: AgentTask[];
  artifactCount: number;
  connectedCount: number;
  enabledSkillCount: number;
  memoryCount: number;
  savedScultaCount: number;
  bookmarks: BrowserBookmark[];
  autoApiEnabled: boolean;
  armedApiCount: number;
  agentToolsEnabled: boolean;
  totalToolsCount: number;
  selectedChatTools: ChatToolId[];
  onToggleChatTool: (id: ChatToolId) => void;
  onToggleAutoApi: () => void;
  onToggleAgentTools: () => void;
  onNavigate: (target: HubTargetView) => void;
  onQuickPrompt: (prompt: string, tools?: ChatToolId[]) => void;
  onSelectTask: (task: AgentTask) => void;
  onNewTask: () => void;
  onOpenConnectModel: () => void;
  onOpenBookmark: (url: string) => void;
  onExportBackup: () => void;
}

const HERO_ACTION_CARDS: Array<{
  id: string;
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  iconColorClass: string;
  iconBgClass: string;
  prompt: string;
  tools: ChatToolId[];
}> = [
  {
    id: 'websites',
    title: 'Build a Website',
    description: 'Interactive web app or landing page rendered live',
    icon: AppWindow,
    iconColorClass: 'text-[#2563EB] dark:text-[#60A5FA]',
    iconBgClass: 'bg-[#EFF6FF] dark:bg-[#1E293B]',
    prompt: 'Build a clean, interactive landing page and app preview for my project with responsive layout and working controls.',
    tools: ['sandbox', 'design'],
  },
  {
    id: 'slides',
    title: 'Design Slides & Docs',
    description: 'Structured presentation deck, poster, or report',
    icon: Presentation,
    iconColorClass: 'text-[#DC5C52] dark:text-[#F87171]',
    iconBgClass: 'bg-[#FEF2F2] dark:bg-[#2B1D1E]',
    prompt: 'Create a polished 6-slide presentation deck with clear visual hierarchy, concise bullet points, and a matching summary note.',
    tools: ['design'],
  },
  {
    id: 'research',
    title: 'Deep Research',
    description: 'Search the live web and synthesize verified sources',
    icon: Telescope,
    iconColorClass: 'text-[#16A34A] dark:text-[#4ADE80]',
    iconBgClass: 'bg-[#F0FDF4] dark:bg-[#16261C]',
    prompt: 'Research the latest developments and compare the top options with clear citations, key takeaways, and a short recommendation.',
    tools: ['browser', 'web'],
  },
];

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
    description: 'Real-time reader, Live Frame, diff log, and Auto-Browse Co-Pilot.',
    detail: 'Web Studio',
    icon: Globe,
  },
  {
    id: 'sculta',
    title: 'Sculta 3D',
    description: 'Pure-Rust WASM CAD with assemblies, blueprints, and GLB/STEP export.',
    detail: '6 assemblies · 6 parts',
    icon: Box,
  },
  {
    id: 'swarm',
    title: 'Agent Swarm',
    description: 'Deploy specialist agents in parallel with bounded concurrency.',
    detail: 'Multi-Agent',
    icon: Layers,
  },
  {
    id: 'sandbox',
    title: 'Code Sandbox',
    description: 'Isolated JavaScript and Python runtime with artifact saving.',
    detail: 'Execution',
    icon: TerminalSquare,
  },
  {
    id: 'design',
    title: 'Design Studio',
    description: 'Live templates for posters, slides, visuals, and media reels.',
    detail: 'Media',
    icon: Palette,
  },
  {
    id: 'library',
    title: 'Deliverables',
    description: 'Every generated poster, reel, spreadsheet, slide deck, and document.',
    detail: 'Library',
    icon: FolderOpen,
  },
];

const TOOL_DOT_COLORS: Record<ChatToolId, string> = {
  browser: 'bg-[#16A34A]',
  sculta: 'bg-[#D97706]',
  swarm: 'bg-[#7C3AED]',
  sandbox: 'bg-[#2563EB]',
  web: 'bg-[#0891B2]',
  design: 'bg-[#DC5C52]',
};

export function AtelierHubView({
  tasks,
  artifactCount,
  connectedCount,
  enabledSkillCount,
  memoryCount,
  savedScultaCount,
  bookmarks,
  autoApiEnabled,
  armedApiCount,
  agentToolsEnabled,
  totalToolsCount,
  selectedChatTools,
  onToggleChatTool,
  onToggleAutoApi,
  onToggleAgentTools,
  onNavigate,
  onQuickPrompt,
  onSelectTask,
  onExportBackup,
}: AtelierHubViewProps) {
  const [quickInput, setQuickInput] = useState('');
  const [toolsPopoverOpen, setToolsPopoverOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!toolsPopoverOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setToolsPopoverOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [toolsPopoverOpen]);

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const cleaned = quickInput.trim();
    if (!cleaned) return;
    setQuickInput('');
    setToolsPopoverOpen(false);
    onQuickPrompt(cleaned);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  return (
    <div className="h-full overflow-y-auto bg-canvas">
      {/* Above-the-fold serene centered canvas */}
      <div className="min-h-[calc(100vh-56px)] flex flex-col items-center justify-center px-4 sm:px-8 pt-6 pb-16">
        <div className="w-full max-w-[760px] flex flex-col items-center">
          {/* Subtle live workspace summary link (truthful, no fake offers) */}
          <button
            type="button"
            onClick={() => onNavigate('routes')}
            className="mb-6 inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-[#EAEAE6] dark:border-[#262B35] bg-[#FAFAFA] dark:bg-[#17191E] hover:bg-[#F3F3F0] dark:hover:bg-[#1E222A] text-xs text-ink-secondary hover:text-ink transition-colors"
          >
            <span className="tabular-nums">
              {totalToolsCount} AI tools · {armedApiCount} live APIs connected
            </span>
            <ArrowRight className="w-3 h-3 text-ink-muted" />
          </button>

          {/* Signature Editorial Serif Headline */}
          <h1 className="font-serif-editorial text-center text-[clamp(2.25rem,5vw,3.35rem)] font-normal leading-[1.12] text-ink text-balance mb-9">
            What can I do for you?
          </h1>

          {/* Layered Two-Sheet Floating Composer */}
          <form
            onSubmit={handleSubmit}
            className="w-full rounded-[28px] bg-[#F5F5F3] dark:bg-[#17191E] border border-[#EAEAE6] dark:border-[#262B35] p-1.5 shadow-[0_8px_32px_rgba(15,17,21,0.05)] dark:shadow-[0_10px_36px_rgba(0,0,0,0.35)]"
          >
            {/* Upper subtle mode bar inside the outer sheet */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 text-xs">
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={onToggleAutoApi}
                  aria-pressed={autoApiEnabled}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full transition-colors whitespace-nowrap ${
                    autoApiEnabled
                      ? 'text-ink font-medium hover:bg-black/5 dark:hover:bg-white/5'
                      : 'text-ink-muted hover:text-ink hover:bg-black/5 dark:hover:bg-white/5'
                  }`}
                >
                  <Globe className="w-3.5 h-3.5 text-ink-secondary" />
                  <span>{autoApiEnabled ? `Live APIs (${armedApiCount})` : 'Live APIs off'}</span>
                </button>
                <span className="text-ink-muted/50 select-none" aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={onToggleAgentTools}
                  aria-pressed={agentToolsEnabled}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full transition-colors whitespace-nowrap ${
                    agentToolsEnabled
                      ? 'text-ink font-medium hover:bg-black/5 dark:hover:bg-white/5'
                      : 'text-ink-muted hover:text-ink hover:bg-black/5 dark:hover:bg-white/5'
                  }`}
                >
                  <Wrench className="w-3.5 h-3.5 text-ink-secondary" />
                  <span>{agentToolsEnabled ? `All ${totalToolsCount} tools` : 'Tools off'}</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('routes')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-ink-secondary hover:text-ink hover:bg-black/5 dark:hover:bg-white/5 transition-colors whitespace-nowrap"
              >
                <Network className="w-3.5 h-3.5" />
                <span>Routes</span>
              </button>
            </div>

            {/* Pure inner composer sheet */}
            <div className="rounded-[22px] bg-white dark:bg-[#111317] border border-[#EBEBE7] dark:border-[#262B35] px-4 pt-3.5 pb-3 focus-within:border-[#CFCFC8] dark:focus-within:border-[#3B4252] transition-colors">
              <textarea
                rows={3}
                value={quickInput}
                onChange={(e) => setQuickInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Assign a task or ask anything…"
                aria-label="Assign a task or ask anything"
                className="w-full resize-none bg-transparent text-[15px] leading-relaxed text-ink placeholder:text-[#9A9EA6] dark:placeholder:text-[#6B7280] focus:outline-none min-h-[76px]"
              />

              <div className="flex items-center justify-between gap-3 pt-2">
                {/* Left actions: Attach / Add + Stacked Tools Popover */}
                <div className="flex items-center gap-2 relative" ref={popoverRef}>
                  <button
                    type="button"
                    onClick={() => onNavigate('workspace')}
                    title="Open full chat with file attachments"
                    aria-label="Open full chat with attachments"
                    className="w-8 h-8 rounded-full border border-[#E5E5E0] dark:border-[#2B303C] bg-white dark:bg-[#17191E] text-ink-secondary hover:text-ink hover:bg-[#F5F5F3] dark:hover:bg-[#22262F] inline-flex items-center justify-center transition-colors shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setToolsPopoverOpen((o) => !o)}
                    aria-expanded={toolsPopoverOpen}
                    aria-label="Toggle connected studios and tools"
                    className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-full border border-[#E5E5E0] dark:border-[#2B303C] bg-white dark:bg-[#17191E] hover:bg-[#F5F5F3] dark:hover:bg-[#22262F] transition-colors shrink-0"
                  >
                    <span className="flex items-center -space-x-1" aria-hidden="true">
                      <span className="w-3.5 h-3.5 rounded-full bg-[#2563EB] ring-2 ring-white dark:ring-[#17191E]" />
                      <span className="w-3.5 h-3.5 rounded-full bg-[#DC5C52] ring-2 ring-white dark:ring-[#17191E]" />
                      <span className="w-3.5 h-3.5 rounded-full bg-[#16A34A] ring-2 ring-white dark:ring-[#17191E]" />
                    </span>
                    <span className="text-xs font-medium text-ink-secondary tabular-nums">
                      {selectedChatTools.length > 0
                        ? `${selectedChatTools.length} on`
                        : `+${CHAT_TOOLS.length}`}
                    </span>
                  </button>

                  {toolsPopoverOpen && (
                    <div
                      role="dialog"
                      aria-label="Pick tools for this task"
                      className="absolute top-full left-0 mt-2 w-64 rounded-2xl bg-white dark:bg-[#191C22] border border-[#E5E5E0] dark:border-[#2B303C] shadow-lg p-2 z-30 modal-enter"
                    >
                      <div className="px-2.5 py-1.5 text-[11px] font-medium text-ink-muted">
                        Combine studios on one prompt
                      </div>
                      <div className="space-y-0.5">
                        {CHAT_TOOLS.map((tool) => {
                          const active = selectedChatTools.includes(tool.id);
                          return (
                            <button
                              key={tool.id}
                              type="button"
                              onClick={() => onToggleChatTool(tool.id)}
                              className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left text-xs transition-colors ${
                                active
                                  ? 'bg-[#F1F1EE] dark:bg-[#232730] text-ink font-medium'
                                  : 'text-ink-secondary hover:bg-[#F7F7F5] dark:hover:bg-[#20242C] hover:text-ink'
                              }`}
                            >
                              <span className="flex items-center gap-2 min-w-0">
                                <span
                                  className={`w-2 h-2 rounded-full shrink-0 ${TOOL_DOT_COLORS[tool.id]}`}
                                  aria-hidden="true"
                                />
                                <span className="truncate">{tool.label}</span>
                              </span>
                              <span className="text-[11px] text-ink-muted shrink-0">
                                {active ? 'On' : 'Off'}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                      <div className="mt-1.5 pt-1.5 border-t border-hairline px-1">
                        <button
                          type="button"
                          onClick={() => {
                            setToolsPopoverOpen(false);
                            onNavigate('suite');
                          }}
                          className="w-full text-left px-2 py-1.5 text-[11px] font-medium text-[#2554E8] dark:text-[#5C8DFF] hover:bg-[#F5F5F3] dark:hover:bg-[#232730] rounded-lg"
                        >
                          Open All 200 Suite →
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Right actions: Mic + Chat Workspace + Send ↑ */}
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onNavigate('workspace')}
                    title="Open Chat workspace"
                    aria-label="Open Chat workspace"
                    className="w-8 h-8 rounded-full text-ink-secondary hover:text-ink hover:bg-[#F5F5F3] dark:hover:bg-[#22262F] inline-flex items-center justify-center transition-colors shrink-0"
                  >
                    <MessageSquare className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('workspace')}
                    title="Voice input inside Chat"
                    aria-label="Open voice input in Chat"
                    className="w-8 h-8 rounded-full text-ink-secondary hover:text-ink hover:bg-[#F5F5F3] dark:hover:bg-[#22262F] inline-flex items-center justify-center transition-colors shrink-0"
                  >
                    <Mic className="w-4 h-4" />
                  </button>
                  <button
                    type="submit"
                    disabled={!quickInput.trim()}
                    aria-label="Send task"
                    className={`w-8 h-8 rounded-full inline-flex items-center justify-center transition-all shrink-0 ${
                      quickInput.trim()
                        ? 'bg-[#1C1D1F] dark:bg-[#F2F3F5] text-white dark:text-[#111317] hover:opacity-90'
                        : 'bg-[#ECECE9] dark:bg-[#232730] text-[#9A9EA6] dark:text-[#5C6370]'
                    }`}
                  >
                    <ArrowUp className="w-4 h-4 stroke-[2.2]" />
                  </button>
                </div>
              </div>
            </div>
          </form>

          {/* Clean 3-Card Quick Start Row (matching the serene icon cards from the reference) */}
          <div className="w-full grid grid-cols-1 sm:grid-cols-3 gap-3.5 mt-6">
            {HERO_ACTION_CARDS.map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => onQuickPrompt(card.prompt, card.tools)}
                  className="group text-left p-4 rounded-2xl bg-white dark:bg-[#17191E] border border-[#EAEAE6] dark:border-[#262B35] hover:border-[#D2D2CA] dark:hover:border-[#394150] hover:shadow-[0_4px_18px_rgba(15,17,21,0.04)] transition-all space-y-3"
                >
                  <span
                    className={`w-9 h-9 rounded-xl ${card.iconBgClass} ${card.iconColorClass} inline-flex items-center justify-center transition-transform group-hover:-translate-y-0.5`}
                  >
                    <Icon className="w-[18px] h-[18px]" />
                  </span>
                  <div className="space-y-0.5">
                    <div className="text-[13.5px] font-medium text-ink">{card.title}</div>
                    <p className="text-xs text-ink-muted leading-snug">{card.description}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Below-the-fold: Full Studio Directory, Recent Chats & System Links */}
      <div className="max-w-[1040px] mx-auto px-6 sm:px-10 py-14 border-t border-hairline space-y-12">
        {/* Studios */}
        <section className="space-y-4">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2 className="text-base font-medium text-ink">Dedicated Studios</h2>
              <p className="text-xs text-ink-muted mt-0.5">
                Step directly into any full-screen room whenever you want focused controls.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('suite')}
              className="text-xs font-medium text-ink-secondary hover:text-ink transition-colors whitespace-nowrap"
            >
              All 200 Suite →
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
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
                  className="group text-left p-4 rounded-2xl bg-[#FAFAFA] dark:bg-[#17191E] border border-[#ECECE8] dark:border-[#262B35] hover:bg-white dark:hover:bg-[#1B1E25] hover:border-[#D4D4CC] dark:hover:border-[#363D4B] transition-all flex flex-col justify-between gap-5"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <Icon className="w-4 h-4 text-ink-secondary group-hover:text-ink transition-colors" />
                      <ArrowUpRight className="w-3.5 h-3.5 text-ink-muted group-hover:text-ink transition-colors" />
                    </div>
                    <div>
                      <h3 className="text-sm font-medium text-ink">{room.title}</h3>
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

        {/* Bottom Split: Recent Chats & Manage */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 pt-2">
          <div className="lg:col-span-7 space-y-3">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-base font-medium text-ink">Recent tasks</h2>
              <button
                type="button"
                onClick={() => onNavigate('workspace')}
                className="inline-flex items-center gap-1 text-xs text-ink-secondary hover:text-ink transition-colors"
              >
                Open chat
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>
            <div className="divide-y divide-[#EAEAE6] dark:divide-[#262B35] border-y border-[#EAEAE6] dark:border-[#262B35]">
              {tasks.slice(0, 5).map((task) => (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => onSelectTask(task)}
                  className="w-full py-3 flex items-center justify-between gap-4 text-left hover:px-2 rounded-lg hover:bg-[#F7F7F5] dark:hover:bg-[#191C22] transition-all"
                >
                  <div className="min-w-0 flex items-center gap-3">
                    <MessageSquare className="w-4 h-4 text-ink-muted shrink-0" />
                    <div className="min-w-0">
                      <div className="text-[13.5px] font-medium text-ink truncate">{task.title}</div>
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
                  No saved tasks yet. Type a task above to create your first deliverable.
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-5 space-y-3">
            <h2 className="text-base font-medium text-ink">Manage & Connect</h2>
            <div className="divide-y divide-[#EAEAE6] dark:divide-[#262B35] border-y border-[#EAEAE6] dark:border-[#262B35]">
              {[
                {
                  id: 'extensions' as const,
                  label: 'Plugins & Public APIs',
                  meta: `${connectedCount} connected · ${enabledSkillCount} skills active`,
                  icon: Blocks,
                },
                {
                  id: 'routes' as const,
                  label: 'Routes & AI Tools',
                  meta: `${totalToolsCount} AI tools · 24 API routes · 16 URLs`,
                  icon: Network,
                },
                {
                  id: 'memory' as const,
                  label: 'Memory & Automations',
                  meta: `${memoryCount} active note${memoryCount === 1 ? '' : 's'}`,
                  icon: Compass,
                },
                {
                  id: 'system' as const,
                  label: 'Safety & Traces',
                  meta: 'Rate limits & audit log',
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
                    className="w-full py-3 flex items-center justify-between gap-3 text-left hover:px-2 rounded-lg hover:bg-[#F7F7F5] dark:hover:bg-[#191C22] transition-all"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Icon className="w-4 h-4 text-ink-muted shrink-0" />
                      <div className="min-w-0">
                        <div className="text-[13.5px] font-medium text-ink">{item.label}</div>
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
              className="text-xs font-medium text-ink-secondary hover:text-ink underline underline-offset-4 decoration-[#D4D4CC] dark:decoration-[#353B48] transition-colors pt-1"
            >
              Export JSON backup (API keys excluded)
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
