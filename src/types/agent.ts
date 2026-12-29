export type ArtifactType =
  | 'image-svg'
  | 'image-canvas'
  | 'video-canvas'
  | 'audio-webaudio'
  | 'model-3d'
  | 'presentation'
  | 'spreadsheet'
  | 'document'
  | 'webapp'
  | 'code';

export interface ArtifactMeta {
  width?: number;
  height?: number;
  duration?: number;
  fps?: number;
  language?: string;
  aspectRatio?: string;
  autoRender?: boolean;
}

export interface Artifact {
  id: string;
  type: ArtifactType;
  title: string;
  filename: string;
  content: string;
  meta: ArtifactMeta;
  createdAt: string;
  taskId: string;
  taskTitle: string;
  renderedImageUrl?: string;
}

export type StepStatus = 'pending' | 'running' | 'completed' | 'error';

export interface ExecutionStep {
  id: string;
  label: string;
  detail?: string;
  status: StepStatus;
}

export interface Citation {
  title: string;
  url: string;
}

export interface Attachment {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  textContent?: string;
  dataUrl?: string;
}

export type PerfectionistLevel = 'off' | 'sharp' | 'perfectionist';

export interface AgentMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sentPrompt?: string;
  perfectionistLevel?: PerfectionistLevel;
  createdAt: string;
  attachments?: Attachment[];
  steps?: ExecutionStep[];
  artifactIds?: string[];
  citations?: Citation[];
  error?: string;
  modelLabel?: string;
  autoRouteSummary?: string;
  suggestedStudio?: 'swarm' | 'sandbox' | 'browser' | 'sculta';
  autoSwarmReports?: Array<{ id: string; role: string; division: string; output: string }>;
  autoBrowserSnapshot?: {
    url: string;
    title: string;
    estimatedTokens: number;
    tokenSavingsPct: number;
    elementCount: number;
    injectionCount: number;
  };
  autoScultaPreview?: {
    code: string;
    scene: boolean;
    pngDataUrl: string;
    watertight: boolean;
    verts: number;
    tris: number;
    partsCount: number;
    elapsedMs: number;
    sizeLabel: string;
  };
}

export interface AgentTask {
  id: string;
  title: string;
  category: string;
  createdAt: string;
  updatedAt: string;
  status: 'idle' | 'running' | 'completed' | 'error';
  messages: AgentMessage[];
  artifacts: Artifact[];
}

export type ModelMode = 'built-in' | 'custom-direct' | 'custom-relay';

export interface ModelConfig {
  mode: ModelMode;
  baseUrl: string;
  modelName: string;
  systemPromptOverride: string;
  enableWebSearch: boolean;
  autoRenderMedia: boolean;
  customHeadersJson: string;
}

export interface SpreadsheetSheet {
  name: string;
  columns: string[];
  rows: (string | number)[][];
  chart?: {
    type: 'bar' | 'line' | 'pie';
    title: string;
    labelColumn: number;
    valueColumns: number[];
  };
}

export interface SpreadsheetWorkbook {
  title: string;
  currency?: string;
  summary?: string;
  sheets: SpreadsheetSheet[];
}

export interface PresentationSlide {
  title: string;
  subtitle?: string;
  layout?: 'title' | 'bullets' | 'split' | 'metric' | 'closing';
  bullets?: string[];
  metric?: { value: string; label: string; context?: string };
  notes?: string;
  accentColor?: string;
  visualSvg?: string;
}

export interface PresentationDeck {
  title: string;
  audience?: string;
  theme?: 'slate' | 'cobalt' | 'emerald' | 'sand';
  slides: PresentationSlide[];
}

export interface CapabilityExample {
  label: string;
  prompt: string;
}

export interface CapabilitySection {
  id: string;
  number: string;
  title: string;
  category:
    | 'Research & Writing'
    | 'Data & Slides'
    | 'Code & Web'
    | 'Media & 3D'
    | 'Business & Learning'
    | 'Everyday & Automation';
  summary: string;
  deliverables: string[];
  examples: CapabilityExample[];
}

export type MemoryTier = 'episodic' | 'semantic' | 'procedural' | 'long-term';

export interface MemoryNote {
  id: string;
  label: string;
  content: string;
  tier?: MemoryTier;
  enabled: boolean;
  expiresAt?: string;
  updatedAt: string;
}

export interface AgentIdentityProfile {
  displayName: string;
  tone: 'concise' | 'warm' | 'analytical' | 'teaching';
  userGoals: string;
  preferences: string;
}

export type ReminderCadence = 'once' | 'daily' | 'weekly';

export interface ReminderItem {
  id: string;
  title: string;
  prompt?: string;
  dueAt: string;
  cadence: ReminderCadence;
  completed: boolean;
  createdAt: string;
}

export type SpecialistRole = 'researcher' | 'builder' | 'analyst' | 'reviewer';

export type McpPermission = 'read' | 'compute' | 'render' | 'network' | 'external_action';

export interface McpToolDescriptor {
  id: string;
  name: string;
  server: string;
  description: string;
  permissions: McpPermission[];
  requiresApproval: boolean;
  enabled: boolean;
  endpoint?: string;
}

export interface SafetyFinding {
  code: string;
  severity: 'low' | 'medium' | 'high';
  message: string;
}

export interface SafetyCheckResult {
  safe: boolean;
  riskScore: number;
  blocked: boolean;
  requiresApproval: boolean;
  findings: SafetyFinding[];
  sanitizedText: string;
}

export type FeedbackRating = 'up' | 'down';

export interface TraceRecord {
  id: string;
  timestamp: string;
  model: string;
  role: SpecialistRole;
  latencyMs: number;
  status: 'ok' | 'error' | 'blocked' | 'cancelled';
  safetyFlag?: string;
  approxTokens: number;
  artifactCount: number;
  feedback?: FeedbackRating;
  note?: string;
}

export interface EvalCaseResult {
  id: string;
  suite: 'unit' | 'agent' | 'adversarial' | 'lifecycle' | 'feedback';
  name: string;
  passed: boolean;
  detail: string;
}

export type RepoDecision = 'Selected' | 'Pattern Adopted' | 'Reference' | 'Excluded';

export interface RepoEvaluationEntry {
  num: number;
  repo: string;
  url: string;
  summary: string;
  pillar:
    | 'Primary Agent'
    | 'Stateful Orchestration'
    | 'Realtime Voice/Video'
    | 'Memory System'
    | 'Observability'
    | 'Evaluation'
    | 'Safety & Guardrails'
    | 'MCP & Tools'
    | 'Multi-Agent & Alt Stack';
  decision: RepoDecision;
  rationale: string;
}

export type CatalogGroup =
  | 'Strategy & Business'
  | 'Tech & AI'
  | 'Creative & Content'
  | 'Learning & Life'
  | 'Data, Docs & Research'
  | 'Apps & Advanced';

export interface CatalogTaskCategory {
  code: string;
  title: string;
  group: CatalogGroup;
  note?: string;
  tasks: { num: number; text: string }[];
}

export interface ExecutionMethod {
  num: number;
  method: string;
  description: string;
  availability: 'Built-in' | 'Code-rendered' | 'Web search' | 'Local tool' | 'Connected tool';
}

export interface BuildFromZeroBlueprint {
  goal: string;
  produces: string;
  category: string;
  prompt: string;
}

export interface AgentScopeBoundary {
  heading: string;
  detail: string;
}

export interface CorePillar {
  number: string;
  title: string;
  category: string;
  bullets: string[];
  note?: string;
  starterLabel: string;
  starterPrompt: string;
}



