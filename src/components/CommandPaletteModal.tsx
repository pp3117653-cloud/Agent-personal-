import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookmarkCheck,
  Blocks,
  Box,
  Compass,
  Download,
  FolderOpen,
  Globe,
  LayoutGrid,
  Layers,
  HardDriveDownload,
  MessageSquare,
  Moon,
  Network,
  Palette,
  Plus,
  Search,
  Settings2,
  ShieldCheck,
  Sun,
  TerminalSquare,
  Upload,
} from 'lucide-react';
import { AGENT_TOOLS } from '../utils/agentRouter';
import type { AgentTask } from '../types/agent';

export type CommandNavTarget =
  | 'hub'
  | 'workspace'
  | 'browser'
  | 'sculta'
  | 'swarm'
  | 'sandbox'
  | 'design'
  | 'suite'
  | 'extensions'
  | 'library'
  | 'routes'
  | 'capabilities'
  | 'memory'
  | 'system'
  | 'backup';

export interface CommandPaletteModalProps {
  open: boolean;
  darkMode: boolean;
  tasks: AgentTask[];
  onClose: () => void;
  onNavigate: (view: CommandNavTarget) => void;
  onNewTask: () => void;
  onSelectTask: (task: AgentTask) => void;
  onOpenConnectModel: () => void;
  onToggleTheme: () => void;
  onExportBackup: () => void;
  onTriggerImportBackup: () => void;
}

interface PaletteItem {
  id: string;
  group: 'Studios' | 'Actions' | 'Recent Tasks';
  label: string;
  hint?: string;
  icon: React.ComponentType<{ className?: string }>;
  keywords: string;
  run: () => void;
}

export function CommandPaletteModal({
  open,
  darkMode,
  tasks,
  onClose,
  onNavigate,
  onNewTask,
  onSelectTask,
  onOpenConnectModel,
  onToggleTheme,
  onExportBackup,
  onTriggerImportBackup,
}: CommandPaletteModalProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [open]);

  const items = useMemo<PaletteItem[]>(() => {
    const base: PaletteItem[] = [
      {
        id: 'nav-hub',
        group: 'Studios',
        label: 'Home Hub',
        hint: 'All rooms & overview',
        icon: LayoutGrid,
        keywords: 'home hub overview dashboard start rooms',
        run: () => onNavigate('hub'),
      },
      {
        id: 'nav-workspace',
        group: 'Studios',
        label: 'Chat Workspace',
        hint: 'Unified AI chat',
        icon: MessageSquare,
        keywords: 'chat home workspace prompt auto',
        run: () => onNavigate('workspace'),
      },
      {
        id: 'nav-suite',
        group: 'Studios',
        label: 'All 200 Suite (Groups 1–10)',
        hint: 'All 10 labs & 200 features',
        icon: LayoutGrid,
        keywords: 'suite 200 10 groups labs preset kanban monte carlo gear pii flashcard bundle',
        run: () => onNavigate('suite'),
      },
      {
        id: 'nav-browser',
        group: 'Studios',
        label: 'Agent Browser',
        hint: 'AI web reader & Auto-Browse',
        icon: Globe,
        keywords: 'web browser url scrape search',
        run: () => onNavigate('browser'),
      },
      {
        id: 'nav-sculta',
        group: 'Studios',
        label: 'Sculta 3D Studio',
        hint: 'Rust WASM CAD & assemblies',
        icon: Box,
        keywords: '3d cad rust sculta glb stl step assembly gear',
        run: () => onNavigate('sculta'),
      },
      {
        id: 'nav-swarm',
        group: 'Studios',
        label: 'Agent Swarm',
        hint: '1–100 parallel agents',
        icon: Layers,
        keywords: 'swarm multi agent team parallel',
        run: () => onNavigate('swarm'),
      },
      {
        id: 'nav-sandbox',
        group: 'Studios',
        label: 'Code Sandbox',
        hint: 'Isolated JS/Python runtime',
        icon: TerminalSquare,
        keywords: 'code sandbox quickjs python execute',
        run: () => onNavigate('sandbox'),
      },
      {
        id: 'nav-design',
        group: 'Studios',
        label: 'Design Studio',
        hint: 'Posters, slides & media',
        icon: Palette,
        keywords: 'design poster flyer slide media studio',
        run: () => onNavigate('design'),
      },
      {
        id: 'nav-extensions',
        group: 'Studios',
        label: 'Extensions & Public APIs',
        hint: 'Apps, skills & live APIs',
        icon: Blocks,
        keywords: 'extensions apis google workspace whatsapp skills mcp',
        run: () => onNavigate('extensions'),
      },
      {
        id: 'nav-library',
        group: 'Studios',
        label: 'Deliverables Library',
        hint: 'All generated files',
        icon: FolderOpen,
        keywords: 'files library downloads artifacts deliverables',
        run: () => onNavigate('library'),
      },
      {
        id: 'nav-capabilities',
        group: 'Studios',
        label: 'Capabilities Guide',
        hint: 'Examples & tips',
        icon: Compass,
        keywords: 'guide help capabilities examples',
        run: () => onNavigate('capabilities'),
      },
      {
        id: 'nav-routes',
        group: 'Studios',
        label: 'Connected Routes & Tools',
        hint: `${AGENT_TOOLS.length} AI tools & all URLs`,
        icon: Network,
        keywords: 'routes tools map api endpoints dispatcher url',
        run: () => onNavigate('routes'),
      },
      {
        id: 'nav-memory',
        group: 'Studios',
        label: 'Memory & Identity',
        hint: 'Preferences & reminders',
        icon: BookmarkCheck,
        keywords: 'memory identity reminders notes profile',
        run: () => onNavigate('memory'),
      },
      {
        id: 'nav-system',
        group: 'Studios',
        label: 'Safety & Traces',
        hint: 'Rate limits & audit log',
        icon: ShieldCheck,
        keywords: 'system safety rate limit security traces',
        run: () => onNavigate('system'),
      },
      {
        id: 'nav-backup',
        group: 'Studios',
        label: 'Backup & Local Data',
        hint: 'Export & restore JSON',
        icon: HardDriveDownload,
        keywords: 'backup data local storage export import json',
        run: () => onNavigate('backup'),
      },
      {
        id: 'act-new-task',
        group: 'Actions',
        label: 'New Task',
        hint: 'Start fresh conversation',
        icon: Plus,
        keywords: 'new task chat fresh start',
        run: onNewTask,
      },
      {
        id: 'act-connect-model',
        group: 'Actions',
        label: 'Connect Model',
        hint: 'API Key, Base URL & Model ID',
        icon: Settings2,
        keywords: 'model api key groq openai openrouter deepseek ollama lm studio',
        run: onOpenConnectModel,
      },
      {
        id: 'act-theme',
        group: 'Actions',
        label: darkMode ? 'Switch to Light Theme' : 'Switch to Dark Theme',
        icon: darkMode ? Sun : Moon,
        keywords: 'theme dark light appearance mode',
        run: onToggleTheme,
      },
      {
        id: 'act-export-backup',
        group: 'Actions',
        label: 'Export JSON Backup',
        hint: 'Saves tasks, models & bookmarks',
        icon: Download,
        keywords: 'export backup json download save',
        run: onExportBackup,
      },
      {
        id: 'act-import-backup',
        group: 'Actions',
        label: 'Import JSON Backup',
        hint: 'Restore from backup file',
        icon: Upload,
        keywords: 'import restore backup json load',
        run: onTriggerImportBackup,
      },
    ];

    const taskItems: PaletteItem[] = tasks.slice(0, 8).map((t) => ({
      id: `task-${t.id}`,
      group: 'Recent Tasks',
      label: t.title,
      hint: `${t.artifacts.length} file${t.artifacts.length === 1 ? '' : 's'}`,
      icon: MessageSquare,
      keywords: `${t.title} ${t.category}`,
      run: () => onSelectTask(t),
    }));

    return [...base, ...taskItems];
  }, [
    darkMode,
    tasks,
    onNavigate,
    onNewTask,
    onSelectTask,
    onOpenConnectModel,
    onToggleTheme,
    onExportBackup,
    onTriggerImportBackup,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q) ||
        item.keywords.toLowerCase().includes(q) ||
        (item.hint?.toLowerCase().includes(q) ?? false)
    );
  }, [items, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((i) => (filtered.length ? (i + 1) % filtered.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((i) =>
          filtered.length ? (i - 1 + filtered.length) % filtered.length : 0
        );
      } else if (e.key === 'Enter' && filtered[activeIndex]) {
        e.preventDefault();
        filtered[activeIndex].run();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, filtered, activeIndex, onClose]);

  if (!open) return null;

  const grouped = (['Studios', 'Actions', 'Recent Tasks'] as const)
    .map((groupName) => ({
      name: groupName,
      rows: filtered
        .map((item, idx) => ({ item, idx }))
        .filter(({ item }) => item.group === groupName),
    }))
    .filter((g) => g.rows.length > 0);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4 bg-black/50 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="modal-enter w-full max-w-lg rounded-2xl bg-white dark:bg-[#11141B] border border-zinc-200/90 dark:border-zinc-800/90 shadow-2xl overflow-hidden"
      >
        <div className="px-4 py-3 border-b border-zinc-200/80 dark:border-zinc-800 flex items-center gap-2.5">
          <Search className="w-4 h-4 text-zinc-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to a studio, run an action, or search tasks..."
            className="flex-1 bg-transparent text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none"
          />
          <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-500">
            ESC
          </kbd>
        </div>

        <div className="max-h-[55vh] overflow-y-auto p-2 space-y-2">
          {grouped.length === 0 ? (
            <div className="py-8 text-center text-xs text-zinc-500">
              No matching studios, actions, or tasks.
            </div>
          ) : (
            grouped.map((group) => (
              <div key={group.name} className="space-y-0.5">
                <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                  {group.name}
                </div>
                {group.rows.map(({ item, idx }) => {
                  const Icon = item.icon;
                  const active = idx === activeIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => {
                        item.run();
                        onClose();
                      }}
                      className={`w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-lg text-left transition-colors ${
                        active
                          ? 'bg-zinc-100 dark:bg-zinc-800/90 text-zinc-900 dark:text-zinc-50'
                          : 'text-zinc-700 dark:text-zinc-300'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2.5 min-w-0">
                        <Icon
                          className={`w-4 h-4 shrink-0 ${
                            active ? 'text-blue-600 dark:text-blue-400' : 'text-zinc-400'
                          }`}
                        />
                        <span className="text-xs font-medium truncate">{item.label}</span>
                        {item.hint && (
                          <span className="text-[11px] text-zinc-400 truncate hidden sm:inline">
                            {item.hint}
                          </span>
                        )}
                      </span>
                      {active && <ArrowRight className="w-3.5 h-3.5 text-zinc-400 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        <div className="px-4 py-2 border-t border-zinc-200/70 dark:border-zinc-800/70 bg-zinc-50/70 dark:bg-[#0D1016] flex items-center justify-between text-[11px] text-zinc-500">
          <span>Use ↑ ↓ to navigate, Enter to run</span>
          <span className="font-mono">⌘K / Ctrl+K</span>
        </div>
      </div>
    </div>
  );
}
