import { useMemo, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  Play,
  Square,
  Sparkles,
  Download,
  RotateCcw,
  ArrowUpRight,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Layers,
  X,
  Copy,
  Check,
  Info,
} from 'lucide-react';
import {
  SWARM_MAX_AGENTS,
  SWARM_MIN_AGENTS,
  buildSwarmPlan,
  buildSynthesisPrompt,
  clampAgentCount,
  exportSwarmMarkdown,
  runWithBoundedConcurrency,
  type SwarmAgentTask,
  type SwarmDivision,
} from '../utils/swarmEngine';

interface SwarmStudioViewProps {
  activeModelLabel: string;
  onRunModelPrompt: (systemInstruction: string, userPrompt: string, signal?: AbortSignal) => Promise<string>;
  onSendSynthesisToWorkspace: (title: string, markdown: string) => void;
}

const PRESET_COUNTS = [1, 4, 10, 25, 50, 100] as const;

const ALL_DIVISIONS: Array<'All' | SwarmDivision> = [
  'All',
  'Strategy & Planning',
  'Research & Evidence',
  'Architecture & Engineering',
  'Content & Design',
  'Data & Economics',
  'QA, Security & Risk',
  'Synthesis & Delivery',
];

function downloadMarkdownFile(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function SwarmStudioView({
  activeModelLabel,
  onRunModelPrompt,
  onSendSynthesisToWorkspace,
}: SwarmStudioViewProps) {
  const [mission, setMission] = useState(
    'Design a complete launch strategy, technical architecture, pricing model, marketing assets, and risk plan for a local AI study tutor web app.'
  );
  const [agentCount, setAgentCount] = useState<number>(6);
  const [concurrency, setConcurrency] = useState<number>(3);
  const [divisionFilter, setDivisionFilter] = useState<'All' | SwarmDivision>('All');
  const [tasks, setTasks] = useState<SwarmAgentTask[]>(() =>
    buildSwarmPlan(
      'Design a complete launch strategy, technical architecture, pricing model, marketing assets, and risk plan for a local AI study tutor web app.',
      6
    )
  );
  const [running, setRunning] = useState(false);
  const [planningAi, setPlanningAi] = useState(false);
  const [synthesizing, setSynthesizing] = useState(false);
  const [synthesisOutput, setSynthesisOutput] = useState<string>('');
  const [statusNote, setStatusNote] = useState<string>('');
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string>('');
  const abortRef = useRef<AbortController | null>(null);

  const stats = useMemo(() => {
    let queued = 0;
    let runningCount = 0;
    let completed = 0;
    let failed = 0;
    for (const t of tasks) {
      if (t.status === 'queued' || t.status === 'cancelled') queued += 1;
      else if (t.status === 'running') runningCount += 1;
      else if (t.status === 'completed') completed += 1;
      else if (t.status === 'failed') failed += 1;
    }
    return { queued, runningCount, completed, failed, total: tasks.length };
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    if (divisionFilter === 'All') return tasks;
    return tasks.filter((t) => t.division === divisionFilter);
  }, [tasks, divisionFilter]);

  const selectedAgent = useMemo(
    () => tasks.find((t) => t.id === selectedAgentId) ?? null,
    [tasks, selectedAgentId]
  );

  const handlePlanChange = (nextCount: number) => {
    const clamped = clampAgentCount(nextCount);
    setAgentCount(clamped);
    if (!running) {
      setTasks(buildSwarmPlan(mission, clamped));
      setSynthesisOutput('');
      setStatusNote(`Decomposed mission into ${clamped} specialist agent${clamped === 1 ? '' : 's'}.`);
    }
  };

  const handleRegeneratePlan = () => {
    if (running) return;
    const plan = buildSwarmPlan(mission, agentCount);
    setTasks(plan);
    setSynthesisOutput('');
    setStatusNote(`Planned ${plan.length} structured agent lanes across waves 1–3.`);
  };

  const handleAiSmartSplit = async () => {
    if (running || planningAi || !mission.trim()) return;
    setPlanningAi(true);
    setStatusNote('Asking active model to design custom sub-agent briefs…');
    try {
      const cap = Math.min(agentCount, 24);
      const reply = await onRunModelPrompt(
        'You are a multi-agent task planner. Respond ONLY with a raw JSON array (no markdown fences) where each item has keys: "role" (string), "division" (one of Strategy & Planning, Research & Evidence, Architecture & Engineering, Content & Design, Data & Economics, QA, Security & Risk), and "focus" (one crisp sentence).',
        `Split this mission into exactly ${cap} non-overlapping specialist sub-agents:\n"${mission.trim()}"`
      );
      const start = reply.indexOf('[');
      const end = reply.lastIndexOf(']');
      if (start === -1 || end === -1) throw new Error('Model did not return a JSON array.');
      const parsed = JSON.parse(reply.slice(start, end + 1)) as Array<{
        role?: string;
        division?: SwarmDivision;
        focus?: string;
      }>;
      const base = buildSwarmPlan(mission, agentCount);
      const merged = base.map((task, idx) => {
        if (idx === base.length - 1 && base.length > 1) return task;
        const spec = parsed[idx % parsed.length];
        if (!spec?.role || !spec?.focus) return task;
        return {
          ...task,
          role: String(spec.role).slice(0, 60),
          focus: String(spec.focus).slice(0, 260),
          prompt: `You are Agent ${task.id} (${spec.role}) in a ${agentCount}-agent swarm.\nMission: "${mission.trim()}"\nYour assignment: ${spec.focus}\n\nProvide concise, actionable output (150–280 words).`,
        };
      });
      setTasks(merged);
      setSynthesisOutput('');
      setStatusNote(`AI customized briefs for ${merged.length} agents.`);
    } catch (err) {
      setStatusNote(
        `AI Smart Split fallback: ${err instanceof Error ? err.message : 'Unable to parse custom plan.'} Built-in structured split remains ready.`
      );
    } finally {
      setPlanningAi(false);
    }
  };

  const executeSingleAgent = async (agent: SwarmAgentTask, signal?: AbortSignal) => {
    const start = Date.now();
    setTasks((prev) =>
      prev.map((t) =>
        t.id === agent.id ? { ...t, status: 'running', error: undefined } : t
      )
    );
    try {
      const output = await onRunModelPrompt(
        `You are specialist sub-agent ${agent.id} (${agent.role}) in the ${agent.division} division. Stay strictly focused on your assigned lane, preserve user facts verbatim, and deliver concise concrete work.`,
        agent.prompt,
        signal
      );
      setTasks((prev) =>
        prev.map((t) =>
          t.id === agent.id
            ? {
                ...t,
                status: 'completed',
                output,
                durationMs: Date.now() - start,
              }
            : t
        )
      );
    } catch (err) {
      const aborted = signal?.aborted;
      setTasks((prev) =>
        prev.map((t) =>
          t.id === agent.id
            ? {
                ...t,
                status: aborted ? 'cancelled' : 'failed',
                error: aborted
                  ? 'Cancelled by user.'
                  : err instanceof Error
                    ? err.message
                    : 'Agent request failed.',
                durationMs: Date.now() - start,
              }
            : t
        )
      );
    }
  };

  const handleRunSwarm = async () => {
    if (running || tasks.length === 0) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setRunning(true);
    setStatusNote(`Running ${tasks.length} agents with ${concurrency} parallel workers…`);

    const pending = tasks.filter((t) => t.status !== 'completed');
    const queue = pending.length > 0 ? pending : tasks;

    await runWithBoundedConcurrency(
      queue,
      concurrency,
      async (agent) => {
        if (controller.signal.aborted) return;
        await executeSingleAgent(agent, controller.signal);
      },
      controller.signal
    );

    setRunning(false);
    abortRef.current = null;
    setStatusNote(
      controller.signal.aborted
        ? 'Swarm run stopped. Completed outputs are preserved.'
        : 'Swarm batch finished. Click Synthesize Final Report to merge every agent output.'
    );
  };

  const handleStopSwarm = () => {
    abortRef.current?.abort();
    setStatusNote('Stopping active workers…');
  };

  const handleSynthesize = async () => {
    const completedCount = tasks.filter((t) => t.status === 'completed').length;
    if (completedCount === 0 || synthesizing) {
      setStatusNote('Run at least one agent before synthesizing.');
      return;
    }
    setSynthesizing(true);
    setStatusNote(`Synthesizing ${completedCount} completed agent output(s)…`);
    try {
      const prompt = buildSynthesisPrompt(mission, tasks);
      const result = await onRunModelPrompt(
        'You are the Chief Orchestrator & Lead Synthesizer. Merge peer agent outputs cleanly, resolve contradictions, highlight verified assumptions vs open risks, and deliver an executive-ready Markdown report.',
        prompt
      );
      setSynthesisOutput(result);
      setStatusNote('Final synthesized deliverable ready!');
    } catch (err) {
      setStatusNote(
        `Synthesis failed: ${err instanceof Error ? err.message : 'Unable to reach model.'}`
      );
    } finally {
      setSynthesizing(false);
    }
  };

  const handleCopyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(''), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="h-full overflow-y-auto px-6 py-8 sm:px-10 bg-zinc-50 dark:bg-zinc-950">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="space-y-2 max-w-2xl">
            <h1 className="text-2xl sm:text-3xl font-display font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
              Agent Swarm (1–100 Agents)
            </h1>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Split any complex goal across <strong>1 to 100 specialized sub-agents</strong> running in a bounded parallel worker pool on <strong>{activeModelLabel}</strong>, inspect every agent’s work, then synthesize one unified deliverable.
            </p>
          </div>
          <div className="text-xs font-mono text-zinc-500 tabular-nums shrink-0">
            {stats.completed} / {stats.total} done
            {stats.runningCount > 0 ? ` · ${stats.runningCount} active` : ''}
            {stats.failed > 0 ? ` · ${stats.failed} failed` : ''}
          </div>
        </div>

        {/* Mission & Controls Card */}
        <section className="p-5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="swarm-mission-input"
              className="block text-xs font-semibold text-zinc-900 dark:text-zinc-100"
            >
              Mission / Big Objective
            </label>
            <textarea
              id="swarm-mission-input"
              rows={2}
              value={mission}
              disabled={running}
              onChange={(e) => setMission(e.target.value)}
              placeholder="Describe the large coding, research, business, or product job to divide across agents…"
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-60"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-[1.5fr_1fr] gap-5 pt-1">
            {/* Agent Count Slider & Presets */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <label htmlFor="swarm-count-slider" className="font-semibold text-zinc-900 dark:text-zinc-100">
                  Number of agents: <span className="font-mono text-blue-600 dark:text-blue-400">{agentCount}</span>
                </label>
                <div className="flex flex-wrap gap-1">
                  {PRESET_COUNTS.map((n) => (
                    <button
                      key={n}
                      type="button"
                      disabled={running}
                      onClick={() => handlePlanChange(n)}
                      className={`px-2 py-0.5 text-[11px] font-mono rounded border transition-colors ${
                        agentCount === n
                          ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 border-zinc-900 dark:border-zinc-100'
                          : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
              <input
                id="swarm-count-slider"
                type="range"
                min={SWARM_MIN_AGENTS}
                max={SWARM_MAX_AGENTS}
                value={agentCount}
                disabled={running}
                onChange={(e) => handlePlanChange(Number(e.target.value))}
                className="w-full accent-blue-600"
              />
            </div>

            {/* Concurrency Selector */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                  Parallel workers: <span className="font-mono">{concurrency}</span>
                </span>
                <span className="text-[11px] text-zinc-500">Protects API rate limits</span>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {[1, 2, 3, 4, 5].map((w) => (
                  <button
                    key={w}
                    type="button"
                    disabled={running}
                    onClick={() => setConcurrency(w)}
                    className={`py-1.5 text-xs font-mono rounded-md border transition-colors ${
                      concurrency === w
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                    }`}
                  >
                    {w}×
                  </button>
                ))}
              </div>
            </div>
          </div>

          {agentCount > 12 && (
            <div className="p-3 rounded-lg border border-blue-200 dark:border-blue-900/60 bg-blue-50/70 dark:bg-blue-950/30 flex items-start gap-2 text-xs text-blue-900 dark:text-blue-200">
              <Info className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Running <strong>{agentCount}</strong> live model calls processes in batches of <strong>{concurrency}×</strong>. Use <strong>Stop</strong> anytime—completed agent outputs stay saved so you can synthesize partial results.
              </span>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={running}
                onClick={handleRegeneratePlan}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-zinc-200 dark:border-zinc-700 rounded-md hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-50"
              >
                <Layers className="w-3.5 h-3.5" />
                Plan Agents
              </button>
              <button
                type="button"
                disabled={running || planningAi}
                onClick={() => void handleAiSmartSplit()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-zinc-200 dark:border-zinc-700 rounded-md hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-50"
              >
                {planningAi ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                AI Smart Split
              </button>
              <button
                type="button"
                disabled={stats.completed === 0 || synthesizing}
                onClick={() => void handleSynthesize()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-zinc-200 dark:border-zinc-700 rounded-md hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-50"
              >
                {synthesizing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                Synthesize Report
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadMarkdownFile(
                    `swarm-${tasks.length}-agents-report.md`,
                    exportSwarmMarkdown(mission, tasks, synthesisOutput)
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-zinc-200 dark:border-zinc-700 rounded-md hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <Download className="w-3.5 h-3.5" />
                Export MD
              </button>
            </div>

            {running ? (
              <button
                type="button"
                onClick={handleStopSwarm}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-red-600 rounded-md hover:bg-red-700"
              >
                <Square className="w-3.5 h-3.5" />
                Stop Swarm
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleRunSwarm()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 rounded-md hover:opacity-90"
              >
                <Play className="w-3.5 h-3.5" />
                Run {tasks.length} Agent{tasks.length === 1 ? '' : 's'}
              </button>
            )}
          </div>

          {statusNote && (
            <p className="text-xs font-mono text-zinc-500 dark:text-zinc-400">{statusNote}</p>
          )}
        </section>

        {/* Synthesized Deliverable */}
        {synthesisOutput && (
          <section className="p-5 bg-white dark:bg-zinc-900 border border-emerald-200 dark:border-emerald-900/60 rounded-xl space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-display font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                Final Synthesized Deliverable
              </h2>
              <button
                type="button"
                onClick={() =>
                  onSendSynthesisToWorkspace(
                    `Swarm Report (${tasks.length} agents)`,
                    synthesisOutput
                  )
                }
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
              >
                Open in Workspace
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="prose prose-sm dark:prose-invert max-w-none text-xs leading-relaxed">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{synthesisOutput}</ReactMarkdown>
            </div>
          </section>
        )}

        {/* Division Filters */}
        <div className="flex flex-wrap gap-1.5">
          {ALL_DIVISIONS.map((div) => (
            <button
              key={div}
              type="button"
              onClick={() => setDivisionFilter(div)}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                divisionFilter === div
                  ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                  : 'bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300'
              }`}
            >
              {div}
            </button>
          ))}
        </div>

        {/* Agent Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {filteredTasks.map((agent) => {
            const isRunning = agent.status === 'running';
            const isDone = agent.status === 'completed';
            const isFailed = agent.status === 'failed';
            return (
              <button
                key={agent.id}
                type="button"
                onClick={() => setSelectedAgentId(agent.id)}
                className={`p-3.5 text-left rounded-xl border transition-colors flex flex-col justify-between gap-2 bg-white dark:bg-zinc-900 ${
                  isRunning
                    ? 'border-blue-500 ring-1 ring-blue-500/30'
                    : isDone
                      ? 'border-emerald-300 dark:border-emerald-800'
                      : isFailed
                        ? 'border-red-300 dark:border-red-800'
                        : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600'
                }`}
              >
                <div className="space-y-1 w-full">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                    <span className="text-zinc-500">
                      {agent.id} · W{agent.wave}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 ${
                        isRunning
                          ? 'text-blue-600 dark:text-blue-400'
                          : isDone
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : isFailed
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-zinc-400'
                      }`}
                    >
                      {isRunning && <Loader2 className="w-3 h-3 animate-spin" />}
                      {isDone && <CheckCircle2 className="w-3 h-3" />}
                      {isFailed && <AlertCircle className="w-3 h-3" />}
                      {agent.status}
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                    {agent.role}
                  </div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                    {agent.division}
                  </div>
                </div>
                <p className="text-[11px] text-zinc-600 dark:text-zinc-400 line-clamp-2 leading-snug">
                  {agent.output?.slice(0, 140) || agent.error || agent.focus}
                </p>
                {agent.durationMs !== undefined && (
                  <div className="text-[10px] font-mono text-zinc-400">
                    {(agent.durationMs / 1000).toFixed(1)}s
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Agent Output Inspector Modal */}
      {selectedAgent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="swarm-agent-modal-title"
        >
          <div className="w-full max-w-2xl max-h-[85vh] flex flex-col bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-xl overflow-hidden">
            <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-zinc-200 dark:border-zinc-800">
              <div>
                <div className="text-[11px] font-mono text-zinc-500">
                  {selectedAgent.id} · {selectedAgent.division} · Wave {selectedAgent.wave} · {selectedAgent.status}
                </div>
                <h2
                  id="swarm-agent-modal-title"
                  className="text-base font-display font-semibold text-zinc-900 dark:text-zinc-100"
                >
                  {selectedAgent.role}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedAgentId(null)}
                aria-label="Close agent inspector"
                className="w-8 h-8 inline-flex items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              <div className="space-y-1">
                <div className="text-[11px] font-semibold text-zinc-500 uppercase tracking-wide">
                  Assigned Brief
                </div>
                <pre className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-[11px] font-mono text-zinc-700 dark:text-zinc-300 whitespace-pre-wrap">
                  {selectedAgent.prompt}
                </pre>
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-zinc-500 uppercase tracking-wide">
                    Agent Output
                  </span>
                  {selectedAgent.output && (
                    <button
                      type="button"
                      onClick={() => void handleCopyText(selectedAgent.id, selectedAgent.output!)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      {copiedId === selectedAgent.id ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      {copiedId === selectedAgent.id ? 'Copied' : 'Copy'}
                    </button>
                  )}
                </div>
                {selectedAgent.output ? (
                  <div className="p-3.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 prose prose-sm dark:prose-invert max-w-none text-xs">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{selectedAgent.output}</ReactMarkdown>
                  </div>
                ) : selectedAgent.error ? (
                  <div className="p-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
                    {selectedAgent.error}
                  </div>
                ) : (
                  <p className="text-xs text-zinc-500">Not executed yet. Run the swarm or run this single agent below.</p>
                )}
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60">
              <button
                type="button"
                disabled={selectedAgent.status === 'running'}
                onClick={() => void executeSingleAgent(selectedAgent)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 rounded-md hover:opacity-90 disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {selectedAgent.output ? 'Re-run agent' : 'Run agent'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
