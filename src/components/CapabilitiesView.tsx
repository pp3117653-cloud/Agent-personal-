import { useMemo, useState } from 'react';
import { ArrowUpRight, Info, Layers, Search, Workflow } from 'lucide-react';
import { AGENT_LIMITS, CAPABILITY_SECTIONS } from '../data/capabilities';
import {
  AGENT_SCOPE_BOUNDARIES,
  BUILD_FROM_ZERO_BLUEPRINTS,
  CATALOG_CATEGORIES,
  CATALOG_GROUPS,
  COMBINED_STARTUP_WORKFLOW_PROMPT,
  COMBINED_STARTUP_WORKFLOW_STEPS,
  CORE_PILLARS,
  EXECUTION_METHODS,
  buildCatalogTaskPrompt,
  filterCatalogCategories,
} from '../data/capabilityCatalog';
import type { CatalogGroup } from '../types/agent';

interface CapabilitiesViewProps {
  onUsePrompt: (prompt: string, category: string) => void;
}

type CapabilitiesTab = 'packs' | 'catalog' | 'workflows';

const PACK_CATEGORIES = [
  'All',
  'Everyday & Automation',
  'Research & Writing',
  'Data & Slides',
  'Code & Web',
  'Media & 3D',
] as const;

const TOTAL_CATALOG_TASKS = CATALOG_CATEGORIES.reduce((sum, c) => sum + c.tasks.length, 0);

const ROLES_LINE =
  'Researcher · Programmer · Business Strategist · Designer · Teacher · Analyst · Personal Assistant · Digital Operator';

export function CapabilitiesView({ onUsePrompt }: CapabilitiesViewProps) {
  const [activeTab, setActiveTab] = useState<CapabilitiesTab>('packs');
  const [packFilter, setPackFilter] = useState<(typeof PACK_CATEGORIES)[number]>('All');
  const [catalogGroup, setCatalogGroup] = useState<'All' | CatalogGroup>('All');
  const [catalogQuery, setCatalogQuery] = useState('');

  const visiblePacks =
    packFilter === 'All'
      ? CAPABILITY_SECTIONS
      : CAPABILITY_SECTIONS.filter((s) => s.category === packFilter);

  const filteredCatalog = useMemo(
    () => filterCatalogCategories(CATALOG_CATEGORIES, catalogQuery, catalogGroup),
    [catalogQuery, catalogGroup]
  );

  const filteredTaskCount = filteredCatalog.reduce((sum, c) => sum + c.tasks.length, 0);

  return (
    <div className="h-full overflow-y-auto px-6 py-8 sm:px-10 bg-zinc-50 dark:bg-zinc-950">
      <div className="max-w-5xl mx-auto space-y-7">
        {/* Header */}
        <div className="space-y-2.5 max-w-4xl">
          <h1 className="text-2xl sm:text-3xl font-display font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
            Capabilities & Starter Prompts
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-2xl">
            Give Atelier Agent a small task or an entire project. Every image, video, audio track, 3D scene, deck, spreadsheet, document, and web app is written as code and automatically rendered inside this workspace.
          </p>
          <p className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 tracking-tight">
            {ROLES_LINE}
          </p>
        </div>

        {/* Primary View Tabs */}
        <div
          role="tablist"
          aria-label="Capabilities sections"
          className="flex flex-wrap items-center gap-1 border-b border-zinc-200 dark:border-zinc-800"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'packs'}
            onClick={() => setActiveTab('packs')}
            className={`px-3.5 py-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 -mb-px ${
              activeTab === 'packs'
                ? 'border-zinc-900 dark:border-zinc-100 text-zinc-900 dark:text-zinc-50'
                : 'border-transparent text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
            }`}
          >
            Studio Packs ({CAPABILITY_SECTIONS.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'catalog'}
            onClick={() => setActiveTab('catalog')}
            className={`px-3.5 py-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 -mb-px ${
              activeTab === 'catalog'
                ? 'border-zinc-900 dark:border-zinc-100 text-zinc-900 dark:text-zinc-50'
                : 'border-transparent text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
            }`}
          >
            A–Z Catalog ({TOTAL_CATALOG_TASKS})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'workflows'}
            onClick={() => setActiveTab('workflows')}
            className={`px-3.5 py-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 -mb-px ${
              activeTab === 'workflows'
                ? 'border-zinc-900 dark:border-zinc-100 text-zinc-900 dark:text-zinc-50'
                : 'border-transparent text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
            }`}
          >
            Overview & Workflows
          </button>
        </div>

        {/* TAB 1: STUDIO PACKS */}
        {activeTab === 'packs' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center gap-1.5">
              {PACK_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setPackFilter(cat)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    packFilter === cat
                      ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                      : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/60 dark:hover:bg-zinc-800'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {visiblePacks.map((section) => (
                <section
                  key={section.id}
                  className="flex flex-col justify-between p-5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-4"
                >
                  <div className="space-y-2">
                    <div className="text-xs font-mono text-zinc-400 tabular-nums">
                      {section.number} · {section.category}
                    </div>
                    <h2 className="text-base font-display font-semibold text-zinc-900 dark:text-zinc-100">
                      {section.title}
                    </h2>
                    <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                      {section.summary}
                    </p>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 pt-1">
                      Output: {section.deliverables.join(' · ')}
                    </p>
                  </div>

                  <div className="space-y-2 pt-3 border-t border-zinc-100 dark:border-zinc-800">
                    {section.examples.map((ex) => (
                      <button
                        key={ex.label}
                        type="button"
                        onClick={() => onUsePrompt(ex.prompt, section.category)}
                        className="w-full group flex items-start justify-between gap-3 p-2.5 text-left rounded-lg hover:bg-zinc-50 dark:hover:bg-zinc-800/60 border border-transparent hover:border-zinc-200 dark:hover:border-zinc-700 transition-colors"
                      >
                        <div className="min-w-0">
                          <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 block">
                            Try: {ex.label}
                          </span>
                          <span className="text-[11px] text-zinc-500 dark:text-zinc-400 line-clamp-2 leading-snug mt-0.5 block">
                            {ex.prompt}
                          </span>
                        </div>
                        <ArrowUpRight className="w-4 h-4 text-zinc-400 group-hover:text-blue-600 shrink-0 mt-0.5 transition-colors" />
                      </button>
                    ))}
                  </div>
                </section>
              ))}
            </div>

            <LimitsNotice />
          </div>
        )}

        {/* TAB 2: A-Z 200-TASK CATALOG */}
        {activeTab === 'catalog' && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={catalogQuery}
                  onChange={(e) => setCatalogQuery(e.target.value)}
                  placeholder="Search 200 tasks (e.g. YouTube, SQL, budget, SOP)..."
                  aria-label="Search capability catalog"
                  className="w-full pl-9 pr-3 py-2 text-xs bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-zinc-900/15 dark:focus:ring-zinc-100/20"
                />
              </div>
              <div className="text-xs font-mono text-zinc-500 dark:text-zinc-400 tabular-nums shrink-0">
                Showing {filteredTaskCount} of {TOTAL_CATALOG_TASKS} tasks · {filteredCatalog.length} categories
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {CATALOG_GROUPS.map((grp) => (
                <button
                  key={grp}
                  type="button"
                  onClick={() => setCatalogGroup(grp)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    catalogGroup === grp
                      ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                      : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/60 dark:hover:bg-zinc-800'
                  }`}
                >
                  {grp}
                </button>
              ))}
            </div>

            {filteredCatalog.length === 0 ? (
              <div className="p-8 text-center bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-2">
                <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
                  No catalog tasks match "{catalogQuery}"
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setCatalogQuery('');
                    setCatalogGroup('All');
                  }}
                  className="text-xs text-blue-600 dark:text-blue-400 hover:underline"
                >
                  Reset search & group filter
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredCatalog.map((cat) => (
                  <section
                    key={cat.code}
                    className="p-5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <h2 className="text-sm font-display font-semibold text-zinc-900 dark:text-zinc-100">
                          <span className="font-mono text-zinc-400 mr-2">{cat.code}.</span>
                          {cat.title}
                        </h2>
                        <span className="text-[11px] font-mono text-zinc-400 shrink-0 tabular-nums">
                          {cat.tasks.length} items
                        </span>
                      </div>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        {cat.group}
                      </div>
                    </div>

                    <ul className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                      {cat.tasks.map((task) => (
                        <li key={task.num}>
                          <button
                            type="button"
                            onClick={() =>
                              onUsePrompt(buildCatalogTaskPrompt(cat.title, task.text), cat.title)
                            }
                            className="w-full group flex items-start justify-between gap-2.5 py-2 text-left hover:bg-zinc-50 dark:hover:bg-zinc-800/50 -mx-2 px-2 rounded-md transition-colors"
                          >
                            <span className="text-xs text-zinc-700 dark:text-zinc-300 leading-snug">
                              <span className="font-mono text-[11px] text-zinc-400 tabular-nums mr-2 inline-block w-6">
                                {String(task.num).padStart(3, '0')}
                              </span>
                              {task.text}
                            </span>
                            <ArrowUpRight className="w-3.5 h-3.5 text-zinc-300 dark:text-zinc-600 group-hover:text-blue-600 shrink-0 mt-0.5 transition-colors" />
                          </button>
                        </li>
                      ))}
                    </ul>

                    {cat.note && (
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 italic pt-2 border-t border-zinc-100 dark:border-zinc-800">
                        {cat.note}
                      </p>
                    )}
                  </section>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: OVERVIEW, WORKFLOWS, METHODS & BOUNDARIES */}
        {activeTab === 'workflows' && (
          <div className="space-y-8">
            {/* 6 Core Pillars At a Glance */}
            <section className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
                <h2 className="text-base font-display font-semibold text-zinc-900 dark:text-zinc-100">
                  6 core categories at a glance
                </h2>
                <span className="text-xs text-zinc-500 dark:text-zinc-400">
                  No fixed task limit — from a quick answer to a full report, web app, or scheduled check.
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {CORE_PILLARS.map((pillar) => (
                  <article
                    key={pillar.number}
                    className="flex flex-col justify-between p-5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-4"
                  >
                    <div className="space-y-2.5">
                      <div className="text-[11px] font-mono text-zinc-400 tabular-nums">
                        {pillar.number} · {pillar.category}
                      </div>
                      <h3 className="text-sm font-display font-semibold text-zinc-900 dark:text-zinc-100">
                        {pillar.title}
                      </h3>
                      <ul className="space-y-1.5 text-xs text-zinc-600 dark:text-zinc-400 list-disc pl-4 leading-relaxed">
                        {pillar.bullets.map((bullet) => (
                          <li key={bullet}>{bullet}</li>
                        ))}
                      </ul>
                      {pillar.note && (
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 italic pt-1">
                          {pillar.note}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => onUsePrompt(pillar.starterPrompt, pillar.category)}
                      className="w-full flex items-center justify-between gap-2 pt-3 border-t border-zinc-100 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                    >
                      <span>Try: {pillar.starterLabel}</span>
                      <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                    </button>
                  </article>
                ))}
              </div>
            </section>

            {/* Build From Zero Blueprints */}
            <section className="space-y-3">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-zinc-500" />
                <h2 className="text-base font-display font-semibold text-zinc-900 dark:text-zinc-100">
                  What you can build from zero
                </h2>
              </div>
              <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
                <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {BUILD_FROM_ZERO_BLUEPRINTS.map((bp) => (
                    <button
                      key={bp.goal}
                      type="button"
                      onClick={() => onUsePrompt(bp.prompt, bp.category)}
                      className="w-full group flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-5 py-3.5 text-left hover:bg-zinc-50 dark:hover:bg-zinc-800/50 transition-colors"
                    >
                      <div className="sm:w-52 shrink-0 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                        {bp.goal}
                      </div>
                      <div className="flex-1 text-xs text-zinc-600 dark:text-zinc-400">
                        {bp.produces}
                      </div>
                      <div className="flex items-center gap-1 text-[11px] font-medium text-zinc-500 group-hover:text-blue-600 shrink-0 transition-colors">
                        Start blueprint
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* Combined 14-Step AI Startup Workflow */}
            <section className="p-6 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs font-mono text-zinc-500 dark:text-zinc-400">
                    <Workflow className="w-3.5 h-3.5" />
                    Combined Multi-Step Workflow Example
                  </div>
                  <h2 className="text-base font-display font-semibold text-zinc-900 dark:text-zinc-100">
                    Launch an AI startup — from idea to scaling strategy
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onUsePrompt(COMBINED_STARTUP_WORKFLOW_PROMPT, 'Strategy & Business')
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-lg hover:opacity-90 transition-opacity shrink-0"
                >
                  Run full workflow
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
              <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-5 gap-y-2.5">
                {COMBINED_STARTUP_WORKFLOW_STEPS.map((step, idx) => (
                  <li
                    key={step}
                    className="flex items-baseline gap-2.5 text-xs text-zinc-700 dark:text-zinc-300"
                  >
                    <span className="font-mono text-[11px] text-zinc-400 tabular-nums shrink-0 w-5">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </section>

            {/* 12 Execution Methods Table */}
            <section className="space-y-3">
              <h2 className="text-base font-display font-semibold text-zinc-900 dark:text-zinc-100">
                How tasks are executed
              </h2>
              <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[560px]">
                  <thead>
                    <tr className="border-b border-zinc-200 dark:border-zinc-800 text-[11px] font-mono uppercase tracking-wider text-zinc-500">
                      <th className="py-2.5 px-4 w-12">#</th>
                      <th className="py-2.5 px-4 w-44">Method</th>
                      <th className="py-2.5 px-4">What it handles</th>
                      <th className="py-2.5 px-4 w-36 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80 text-xs">
                    {EXECUTION_METHODS.map((m) => (
                      <tr key={m.num}>
                        <td className="py-2.5 px-4 font-mono text-[11px] text-zinc-400 tabular-nums">
                          {String(m.num).padStart(2, '0')}
                        </td>
                        <td className="py-2.5 px-4 font-semibold text-zinc-900 dark:text-zinc-100">
                          {m.method}
                        </td>
                        <td className="py-2.5 px-4 text-zinc-600 dark:text-zinc-400">
                          {m.description}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-[11px] text-zinc-500 dark:text-zinc-400 text-right whitespace-nowrap">
                          {m.availability}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Honest Scope & Boundaries */}
            <section className="space-y-3">
              <h2 className="text-base font-display font-semibold text-zinc-900 dark:text-zinc-100">
                What Atelier Agent can and cannot guarantee
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {AGENT_SCOPE_BOUNDARIES.map((item) => (
                  <div
                    key={item.heading}
                    className="p-4 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-1.5"
                  >
                    <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      {item.heading}
                    </h3>
                    <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                      {item.detail}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            <LimitsNotice />
          </div>
        )}
      </div>
    </div>
  );
}

function LimitsNotice() {
  return (
    <section className="p-5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-3">
      <div className="flex items-center gap-2 text-sm font-display font-semibold text-zinc-900 dark:text-zinc-100">
        <Info className="w-4 h-4 text-zinc-500" />
        Main limits & availability
      </div>
      <ul className="space-y-1.5 text-xs text-zinc-600 dark:text-zinc-400 list-disc pl-5 leading-relaxed">
        {AGENT_LIMITS.map((item) => (
          <li key={item}>{item}</li>
        ))}
        <li>
          Financial, legal, and fitness outputs are for education and analysis only — not licensed professional advice.
        </li>
      </ul>
    </section>
  );
}
