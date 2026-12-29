export type SwarmAgentStatus =
  | 'queued'
  | 'running'
  | 'completed'
  | 'failed'
  | 'cancelled';

export type SwarmDivision =
  | 'Strategy & Planning'
  | 'Research & Evidence'
  | 'Architecture & Engineering'
  | 'Content & Design'
  | 'Data & Economics'
  | 'QA, Security & Risk'
  | 'Synthesis & Delivery';

export interface SwarmAgentTask {
  id: string;
  index: number;
  role: string;
  division: SwarmDivision;
  wave: number;
  focus: string;
  prompt: string;
  status: SwarmAgentStatus;
  output?: string;
  error?: string;
  durationMs?: number;
}

export const SWARM_MIN_AGENTS = 1;
export const SWARM_MAX_AGENTS = 100;

interface RoleTemplate {
  division: SwarmDivision;
  role: string;
  wave: number;
  focus: string;
}

const ROLE_TEMPLATES: RoleTemplate[] = [
  { division: 'Strategy & Planning', role: 'Lead Orchestrator', wave: 1, focus: 'Frame the overarching goal, milestones, constraints, and success criteria.' },
  { division: 'Research & Evidence', role: 'Domain Researcher', wave: 1, focus: 'Map core concepts, benchmarks, and verifiable background facts.' },
  { division: 'Architecture & Engineering', role: 'Systems Architect', wave: 1, focus: 'Design modular components, data flow, APIs, and state boundaries.' },
  { division: 'Content & Design', role: 'Creative Director', wave: 1, focus: 'Define narrative angle, visual hierarchy, tone, and audience hook.' },
  { division: 'Data & Economics', role: 'Financial & Metrics Analyst', wave: 2, focus: 'Estimate costs, revenue drivers, KPIs, and unit-economics assumptions.' },
  { division: 'QA, Security & Risk', role: 'Risk & Red-Team Reviewer', wave: 2, focus: 'Identify failure modes, edge cases, security risks, and mitigations.' },
  { division: 'Research & Evidence', role: 'Competitor Analyst', wave: 1, focus: 'Compare alternatives, differentiation gaps, and positioning.' },
  { division: 'Architecture & Engineering', role: 'Implementation Engineer', wave: 2, focus: 'Produce concrete executable code, schemas, or step-by-step build specs.' },
  { division: 'Content & Design', role: 'Copy & Messaging Writer', wave: 2, focus: 'Draft crisp headlines, announcements, summaries, and user-facing copy.' },
  { division: 'QA, Security & Risk', role: 'Verification & Test Lead', wave: 2, focus: 'Define acceptance checks, test cases, and regression safeguards.' },
  { division: 'Strategy & Planning', role: 'Stakeholder Analyst', wave: 1, focus: 'Evaluate impact across users, buyers, operators, and decision makers.' },
  { division: 'Data & Economics', role: 'Forecasting Modeler', wave: 2, focus: 'Outline base, upside, and downside scenarios with clear assumptions.' },
];

export function clampAgentCount(raw: number): number {
  if (!Number.isFinite(raw)) return 4;
  return Math.min(SWARM_MAX_AGENTS, Math.max(SWARM_MIN_AGENTS, Math.round(raw)));
}

export function buildSwarmPlan(goal: string, requestedCount: number): SwarmAgentTask[] {
  const cleanGoal = goal.trim() || 'Analyze and solve the assigned objective.';
  const count = clampAgentCount(requestedCount);
  const tasks: SwarmAgentTask[] = [];

  for (let i = 0; i < count; i += 1) {
    const num = String(i + 1).padStart(3, '0');
    const isFinalSynthesizer = count > 1 && i === count - 1;

    if (isFinalSynthesizer) {
      tasks.push({
        id: `A-${num}`,
        index: i + 1,
        role: 'Master Synthesizer',
        division: 'Synthesis & Delivery',
        wave: 3,
        focus: 'Reconcile findings across all divisions into an executive action plan.',
        prompt: `You are Agent A-${num} (Master Synthesizer) in a ${count}-agent team working on:\n"${cleanGoal}"\n\nPrepare a crisp integration framework summarizing decisions, dependencies, unresolved questions, and immediate next steps.`,
        status: 'queued',
      });
      continue;
    }

    const template = ROLE_TEMPLATES[i % ROLE_TEMPLATES.length];
    const variantCycle = Math.floor(i / ROLE_TEMPLATES.length) + 1;
    const roleLabel =
      variantCycle === 1 ? template.role : `${template.role} #${variantCycle}`;
    const sliceNote =
      count > ROLE_TEMPLATES.length
        ? ` Focus specifically on sub-workstream ${i + 1} of ${count} so your output complements peer agents without duplicating boilerplate.`
        : '';

    tasks.push({
      id: `A-${num}`,
      index: i + 1,
      role: roleLabel,
      division: template.division,
      wave: template.wave,
      focus: `${template.focus}${sliceNote}`,
      prompt: `You are Agent A-${num} (${roleLabel} · ${template.division}) inside a ${count}-agent collaborative swarm.\nMission: "${cleanGoal}"\nYour specific lane: ${template.focus}${sliceNote}\n\nRespond concisely (150–300 words max) with concrete, non-generic insights, bullet points, exact risks/numbers where relevant, and zero fluff.`,
      status: 'queued',
    });
  }

  return tasks;
}

export function buildSynthesisPrompt(goal: string, tasks: SwarmAgentTask[]): string {
  const completed = tasks.filter((t) => t.status === 'completed' && t.output?.trim());
  const snippets = completed.map((t) => {
    const maxChars = completed.length > 20 ? 350 : 750;
    const trimmed = (t.output ?? '').trim().slice(0, maxChars);
    return `### ${t.id} — ${t.role} (${t.division})\n${trimmed}`;
  });
  return `You are the Chief Synthesizer merging outputs from ${completed.length} of ${tasks.length} specialized agents.\n\nOriginal mission: "${goal.trim()}"\n\nCombine the verified findings below into one cohesive, executive-ready deliverable with:\n1. Executive Summary\n2. Key Decisions & Architecture / Plan\n3. Trade-offs, Risks & Mitigations\n4. Action Checklist (ordered by priority)\n\nAGENT OUTPUTS:\n\n${snippets.join('\n\n')}`;
}

export function exportSwarmMarkdown(goal: string, tasks: SwarmAgentTask[], synthesis?: string): string {
  const lines = [
    `# Multi-Agent Swarm Report (${tasks.length} agents)`,
    '',
    `**Mission:** ${goal.trim()}`,
    '',
    `**Completed:** ${tasks.filter((t) => t.status === 'completed').length} / ${tasks.length}`,
    '',
  ];
  if (synthesis?.trim()) {
    lines.push('## Final Synthesized Deliverable', '', synthesis.trim(), '');
  }
  lines.push('## Individual Agent Contributions', '');
  for (const t of tasks) {
    lines.push(`### ${t.id} — ${t.role} (${t.division} · Wave ${t.wave} · ${t.status})`);
    lines.push(t.output?.trim() || t.error || '_No output yet._');
    lines.push('');
  }
  return lines.join('\n');
}

export async function runWithBoundedConcurrency<T>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<void>,
  signal?: AbortSignal
): Promise<void> {
  const limit = Math.max(1, Math.min(8, Math.round(concurrency)));
  let nextIndex = 0;

  async function runWorker(): Promise<void> {
    while (nextIndex < items.length) {
      if (signal?.aborted) return;
      const current = nextIndex;
      nextIndex += 1;
      await worker(items[current], current);
    }
  }

  const workers = Array.from({ length: Math.min(limit, items.length) }, () => runWorker());
  await Promise.all(workers);
}
