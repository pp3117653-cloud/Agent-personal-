import type { Artifact, ArtifactMeta, ArtifactType, ExecutionStep } from '../types/agent';

const VALID_ARTIFACT_TYPES = new Set<ArtifactType>([
  'image-svg',
  'image-canvas',
  'video-canvas',
  'audio-webaudio',
  'model-3d',
  'presentation',
  'spreadsheet',
  'document',
  'webapp',
  'code',
]);

export interface ParsedAgentOutput {
  prose: string;
  artifacts: Artifact[];
  steps: ExecutionStep[];
}

function parseAttributes(rawAttrs: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRegex = /([a-zA-Z0-9_-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let match: RegExpExecArray | null;
  while ((match = attrRegex.exec(rawAttrs)) !== null) {
    const key = match[1].toLowerCase();
    attrs[key] = (match[2] ?? match[3] ?? '').trim();
  }
  return attrs;
}

function stripOuterCodeFence(content: string): string {
  const trimmed = content.trim();
  const match = trimmed.match(/^```[a-zA-Z0-9_-]*\n([\s\S]*?)\n?```$/);
  return match ? match[1].trim() : trimmed;
}

function defaultFilename(type: ArtifactType, title: string, index: number): string {
  const slug =
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || `deliverable-${index + 1}`;

  const extMap: Record<ArtifactType, string> = {
    'image-svg': 'svg',
    'image-canvas': 'png',
    'video-canvas': 'webm',
    'audio-webaudio': 'wav',
    'model-3d': 'js',
    presentation: 'pptx',
    spreadsheet: 'xlsx',
    document: 'md',
    webapp: 'html',
    code: 'js',
  };
  return `${slug}.${extMap[type]}`;
}

function normalizeArtifactType(rawType: string | undefined): ArtifactType {
  const cleaned = (rawType ?? '').toLowerCase().trim();
  if (VALID_ARTIFACT_TYPES.has(cleaned as ArtifactType)) {
    return cleaned as ArtifactType;
  }
  if (cleaned === 'svg' || cleaned === 'image') return 'image-svg';
  if (cleaned === 'canvas' || cleaned === 'poster') return 'image-canvas';
  if (cleaned === 'video' || cleaned === 'animation') return 'video-canvas';
  if (cleaned === 'audio' || cleaned === 'music' || cleaned === 'sfx') return 'audio-webaudio';
  if (cleaned === '3d' || cleaned === 'threejs') return 'model-3d';
  if (cleaned === 'slides' || cleaned === 'deck' || cleaned === 'pptx') return 'presentation';
  if (cleaned === 'excel' || cleaned === 'csv' || cleaned === 'table') return 'spreadsheet';
  if (cleaned === 'markdown' || cleaned === 'report' || cleaned === 'doc') return 'document';
  if (cleaned === 'html' || cleaned === 'app' || cleaned === 'game' || cleaned === 'website') {
    return 'webapp';
  }
  return 'code';
}

function parsePositiveNumber(value: string | undefined): number | undefined {
  if (!value) return undefined;
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

/**
 * Extracts structured <plan> steps and <artifact ...> deliverables from any LLM response.
 * Works identically with the built-in engine and any custom OpenAI-compatible model.
 */
export function parseAgentOutput(
  rawText: string,
  taskId: string,
  taskTitle: string,
  nowIso: string = new Date().toISOString()
): ParsedAgentOutput {
  const steps: ExecutionStep[] = [];
  const artifacts: Artifact[] = [];

  // Extract optional <plan>...</plan> step lines
  let working = rawText.replace(/<plan>([\s\S]*?)<\/plan>/gi, (_full, inner: string) => {
    const lines = inner
      .split(/\r?\n/)
      .map((l) => l.replace(/^[-*\d.)\s]+/, '').trim())
      .filter(Boolean);
    lines.forEach((label, idx) => {
      steps.push({
        id: `${taskId}-plan-${idx + 1}`,
        label,
        status: 'completed',
      });
    });
    return '';
  });

  // Extract <artifact ...>...</artifact> blocks
  const artifactRegex = /<artifact\b([^>]*)>([\s\S]*?)<\/artifact>/gi;
  let artifactIdx = 0;

  working = working.replace(artifactRegex, (_full, rawAttrs: string, rawBody: string) => {
    const attrs = parseAttributes(rawAttrs);
    const type = normalizeArtifactType(attrs.type);
    const title = attrs.title || `Deliverable ${artifactIdx + 1}`;
    const filename = attrs.filename || defaultFilename(type, title, artifactIdx);
    const content = stripOuterCodeFence(rawBody);

    const meta: ArtifactMeta = {
      width: parsePositiveNumber(attrs.width),
      height: parsePositiveNumber(attrs.height),
      duration: parsePositiveNumber(attrs.duration),
      fps: parsePositiveNumber(attrs.fps),
      language: attrs.language || undefined,
      aspectRatio: attrs.aspect || attrs.aspectratio || undefined,
      autoRender: true,
    };

    if (content.length > 0) {
      artifacts.push({
        id: `${taskId}-art-${Date.now().toString(36)}-${artifactIdx + 1}`,
        type,
        title,
        filename,
        content,
        meta,
        createdAt: nowIso,
        taskId,
        taskTitle,
      });
      artifactIdx += 1;
    }
    return '';
  });

  // Clean up redundant blank lines in remaining prose
  const prose = working
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return { prose, artifacts, steps };
}
