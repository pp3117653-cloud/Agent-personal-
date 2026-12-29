import React, { useMemo, useState } from 'react';
import { ArrowUpRight, Play, Search } from 'lucide-react';
import type { MemoryNote } from '../types/agent';
import type { ChatToolId, ChatWorkbenchTab } from '../utils/chatTools';
import {
  SUITE_FEATURES,
  SUITE_GROUPS,
  type SuiteGroupId,
} from '../data/suiteCatalog';
import type { SuiteStateData } from '../utils/suiteStorage';
import {
  LabGroup1,
  LabGroup2,
  LabGroup3,
  LabGroup4,
  LabGroup5,
} from './AtelierSuiteLabsA';
import {
  LabGroup10,
  LabGroup6,
  LabGroup7,
  LabGroup8,
  LabGroup9,
} from './AtelierSuiteLabsB';

export interface AtelierSuiteViewProps {
  suiteState: SuiteStateData;
  onUpdateSuiteState: (updater: (prev: SuiteStateData) => SuiteStateData) => void;
  memoryNotes: MemoryNote[];
  onRunInChat: (prompt: string, tools: ChatToolId[], browserUrl?: string) => void;
  onOpenWorkbenchTab?: (tab: ChatWorkbenchTab) => void;
  onOpenScultaCode?: (code: string) => void;
  workspaceBackupFactory: () => unknown;
  onImportBundleSuite: (suite: SuiteStateData) => void;
  compact?: boolean;
}

export function AtelierSuiteView({
  suiteState,
  onUpdateSuiteState,
  memoryNotes,
  onRunInChat,
  onOpenWorkbenchTab,
  onOpenScultaCode,
  workspaceBackupFactory,
  onImportBundleSuite,
  compact = false,
}: AtelierSuiteViewProps) {
  const [activeGroupId, setActiveGroupId] = useState<SuiteGroupId>(1);
  const [query, setQuery] = useState('');

  const activeGroup = useMemo(
    () => SUITE_GROUPS.find((g) => g.id === activeGroupId) ?? SUITE_GROUPS[0],
    [activeGroupId]
  );

  const visibleFeatures = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return SUITE_FEATURES.filter((f) => f.groupId === activeGroupId);
    return SUITE_FEATURES.filter(
      (f) =>
        String(f.id) === q ||
        f.title.toLowerCase().includes(q) ||
        f.summary.toLowerCase().includes(q) ||
        f.tools.some((t) => t.includes(q))
    );
  }, [activeGroupId, query]);

  const sharedLabProps = {
    suiteState,
    onUpdateSuiteState,
    memoryNotes,
    onRunInChat,
    onOpenScultaCode,
    compact,
  };

  return (
    <div className="h-full overflow-y-auto bg-canvas">
      <div className={`${compact ? 'p-4 space-y-4' : 'max-w-6xl mx-auto p-5 sm:p-6 space-y-6'}`}>
        {/* Clean Editorial Header */}
        <header
          className={`flex ${
            compact ? 'flex-col gap-3 pb-4' : 'flex-col md:flex-row md:items-end justify-between gap-4 pb-5'
          } border-b border-hairline`}
        >
          <div className="space-y-1.5 max-w-2xl">
            <div className="text-xs text-ink-muted tabular-nums">
              10 Groups initialized · 200 Features unified · Built & tested in one place
            </div>
            <h1 className={`${compact ? 'text-xl' : 'text-2xl'} font-display font-bold tracking-tight text-ink`}>
              All 200 Suite
            </h1>
            <p className="text-xs sm:text-sm text-ink-secondary leading-relaxed">
              Every capability from Groups 01–10 lives here alongside live interactive tools. Run any feature directly in Chat with its matching engines pre-selected.
            </p>
          </div>

          <div className={`relative w-full ${compact ? '' : 'md:w-72'} shrink-0`}>
            <Search className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search all 200 features or #id…"
              aria-label="Search all 200 suite features"
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-hairline bg-panel text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-[#2554E8]/25 focus:border-[#2554E8]"
            />
          </div>
        </header>

        {/* 10-Group Segmented Navigator */}
        <nav
          aria-label="Suite groups"
          className={`grid ${compact ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-5'} gap-2`}
        >
          {SUITE_GROUPS.map((group) => {
            const active = activeGroupId === group.id;
            return (
              <button
                key={group.id}
                type="button"
                onClick={() => {
                  setActiveGroupId(group.id);
                  setQuery('');
                }}
                aria-current={active ? 'true' : undefined}
                className={`p-3 rounded-xl border text-left transition-all ${
                  active
                    ? 'border-[#2554E8] dark:border-[#5687FF] bg-panel shadow-2xs'
                    : 'border-hairline bg-panel/60 hover:bg-panel hover:border-strong'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-ink-muted">
                  <span>{String(group.id).padStart(2, '0')}</span>
                  <span>{group.rangeLabel}</span>
                </div>
                <div className={`mt-1 text-xs font-semibold leading-snug ${active ? 'text-[#2554E8] dark:text-[#7DA4FF]' : 'text-ink'}`}>
                  {group.title}
                </div>
              </button>
            );
          })}
        </nav>

        {/* Active Group Interactive Lab */}
        {!query.trim() && (
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-display font-semibold text-ink">
                  {activeGroup.numberLabel}. {activeGroup.title}
                </h2>
                <p className="text-xs text-ink-secondary">{activeGroup.description}</p>
              </div>
              <div className="flex items-center gap-2">
                {onOpenWorkbenchTab && activeGroup.defaultTab !== 'suite' && (
                  <button
                    type="button"
                    onClick={() => onOpenWorkbenchTab(activeGroup.defaultTab)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-hairline bg-panel text-ink-secondary hover:text-ink hover:border-strong whitespace-nowrap"
                  >
                    Open Studio
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    onRunInChat(
                      `Help me execute a complete ${activeGroup.title} workflow combining the best tools.`,
                      activeGroup.defaultTools
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#14161A] dark:bg-[#F2F4F8] text-white dark:text-[#0A0C10] hover:opacity-90 whitespace-nowrap"
                >
                  <Play className="w-3 h-3" />
                  Run Group in Chat
                </button>
              </div>
            </div>

            {activeGroupId === 1 && <LabGroup1 {...sharedLabProps} />}
            {activeGroupId === 2 && <LabGroup2 {...sharedLabProps} />}
            {activeGroupId === 3 && <LabGroup3 compact={compact} />}
            {activeGroupId === 4 && <LabGroup4 {...sharedLabProps} />}
            {activeGroupId === 5 && <LabGroup5 compact={compact} />}
            {activeGroupId === 6 && <LabGroup6 {...sharedLabProps} />}
            {activeGroupId === 7 && <LabGroup7 compact={compact} />}
            {activeGroupId === 8 && <LabGroup8 {...sharedLabProps} />}
            {activeGroupId === 9 && <LabGroup9 compact={compact} />}
            {activeGroupId === 10 && (
              <LabGroup10
                {...sharedLabProps}
                workspaceBackupFactory={workspaceBackupFactory}
                onImportBundleSuite={onImportBundleSuite}
              />
            )}
          </section>
        )}

        {/* Feature Catalog List (20 features in active group, or search across all 200) */}
        <section className="space-y-3 pb-6">
          <div className="flex items-center justify-between gap-2 text-xs text-ink-muted">
            <span className="font-medium text-ink">
              {query.trim()
                ? `${visibleFeatures.length} match${visibleFeatures.length === 1 ? '' : 'es'} across all 200 features`
                : `Features ${activeGroup.rangeLabel} (${visibleFeatures.length})`}
            </span>
            <span>Click Run to launch directly in Chat</span>
          </div>

          {visibleFeatures.length === 0 ? (
            <div className="p-8 rounded-xl border border-hairline bg-panel text-center text-xs text-ink-muted">
              No features matched &ldquo;{query}&rdquo;. Try searching &ldquo;gear&rdquo;, &ldquo;csv&rdquo;, &ldquo;backup&rdquo;, or a number like &ldquo;174&rdquo;.
            </div>
          ) : (
            <div className="divide-y divide-[#E4E1D9] dark:divide-[#212734] rounded-xl border border-hairline bg-panel overflow-hidden">
              {visibleFeatures.map((feat) => (
                <div
                  key={feat.id}
                  className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-subtle/50 transition-colors"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-baseline gap-2.5">
                      <span className="text-[11px] font-mono tabular-nums text-ink-muted shrink-0">
                        #{String(feat.id).padStart(3, '0')}
                      </span>
                      <span className="text-sm font-medium text-ink truncate">
                        {feat.title}
                      </span>
                    </div>
                    <p className="text-xs text-ink-secondary pl-9 leading-relaxed">
                      {feat.summary}
                      {feat.tools.length > 0 && (
                        <span className="text-ink-muted"> · {feat.tools.join(' + ')}</span>
                      )}
                    </p>
                  </div>

                  <div className="pl-9 sm:pl-0 flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onRunInChat(feat.starterPrompt, feat.tools)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-hairline bg-panel text-ink hover:border-strong hover:bg-subtle transition-colors whitespace-nowrap"
                    >
                      <Play className="w-3 h-3 text-[#2554E8] dark:text-[#5687FF]" />
                      Run
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
