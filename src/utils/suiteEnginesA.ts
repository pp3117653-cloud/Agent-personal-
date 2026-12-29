import type { MemoryNote } from '../types/agent';
import type { FlashcardItem } from './suiteStorage';

// Group 1: Token & latency estimator
export function estimateTokensAndLatency(text: string): {
  chars: number;
  words: number;
  tokens: number;
  estSeconds: number;
} {
  const chars = text.length;
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  const tokens = Math.ceil(chars / 4);
  const estSeconds = Number((0.6 + tokens / 650).toFixed(2));
  return { chars, words, tokens, estSeconds };
}

// Group 2: Sculta parametric variable extractor & rewriter
export interface ScultaParam {
  name: string;
  value: number;
  lineIndex: number;
}

export function extractScultaParams(code: string): ScultaParam[] {
  const lines = code.split('\n');
  const params: ScultaParam[] = [];
  lines.forEach((line, lineIndex) => {
    const m = line.match(/^\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*=\s*(-?\d+(?:\.\d+)?)\s*(?:#.*|\/\/.*)?$/);
    if (m) {
      params.push({
        name: m[1],
        value: Number(m[2]),
        lineIndex,
      });
    }
  });
  return params;
}

export function updateScultaParam(code: string, name: string, nextValue: number): string {
  const lines = code.split('\n');
  return lines
    .map((line) => {
      const m = line.match(/^(\s*)([a-zA-Z_][a-zA-Z0-9_]*)(\s*=\s*)(-?\d+(?:\.\d+)?)(\s*(?:#.*|\/\/.*)?)$/);
      if (m && m[2] === name) {
        return `${m[1]}${m[2]}${m[3]}${Number(nextValue.toFixed(2))}${m[5]}`;
      }
      return line;
    })
    .join('\n');
}

// Group 2: 3D Printability & BOM Mass Calculator
export const CAD_MATERIALS = [
  { id: 'pla', label: 'PLA Filament', densityGcm3: 1.24, costPerKg: 22 },
  { id: 'petg', label: 'PETG Filament', densityGcm3: 1.27, costPerKg: 26 },
  { id: 'abs', label: 'ABS Filament', densityGcm3: 1.04, costPerKg: 24 },
  { id: 'al6061', label: 'Aluminum 6061', densityGcm3: 2.7, costPerKg: 14 },
  { id: 'steel', label: 'Stainless 304', densityGcm3: 8.0, costPerKg: 9 },
  { id: 'ti64', label: 'Titanium Ti-6Al-4V', densityGcm3: 4.43, costPerKg: 110 },
] as const;

export type CadMaterialId = (typeof CAD_MATERIALS)[number]['id'];

export function computeCadBomEstimate(input: {
  xMm: number;
  yMm: number;
  zMm: number;
  fillFraction: number;
  materialId: CadMaterialId;
}): {
  bboxCm3: number;
  solidCm3: number;
  massGrams: number;
  estMaterialCostUsd: number;
  estPrintMinutes: number;
} {
  const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
  const x = Math.max(0.1, input.xMm);
  const y = Math.max(0.1, input.yMm);
  const z = Math.max(0.1, input.zMm);
  const fill = clamp(input.fillFraction, 0.05, 1);
  const mat = CAD_MATERIALS.find((m) => m.id === input.materialId) ?? CAD_MATERIALS[0];
  const bboxCm3 = (x * y * z) / 1000;
  const solidCm3 = bboxCm3 * fill;
  const massGrams = solidCm3 * mat.densityGcm3;
  const estMaterialCostUsd = (massGrams / 1000) * mat.costPerKg;
  const estPrintMinutes = Math.round(solidCm3 * 2.8 + z * 0.45);
  return {
    bboxCm3: Number(bboxCm3.toFixed(1)),
    solidCm3: Number(solidCm3.toFixed(1)),
    massGrams: Number(massGrams.toFixed(1)),
    estMaterialCostUsd: Number(estMaterialCostUsd.toFixed(2)),
    estPrintMinutes,
  };
}

// Group 3: JSON -> TypeScript interface & Zod schema
function inferTsType(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) {
    if (value.length === 0) return 'unknown[]';
    const unique = Array.from(new Set(value.map(inferTsType)));
    return unique.length === 1 ? `${unique[0]}[]` : `(${unique.join(' | ')})[]`;
  }
  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .map(([k, v]) => `  ${/^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(k) ? k : JSON.stringify(k)}: ${inferTsType(v)};`);
    return entries.length ? `{\n${entries.join('\n')}\n}` : 'Record<string, unknown>';
  }
  return typeof value;
}

function inferZodType(value: unknown): string {
  if (value === null) return 'z.null()';
  if (Array.isArray(value)) {
    if (value.length === 0) return 'z.array(z.unknown())';
    return `z.array(${inferZodType(value[0])})`;
  }
  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .map(([k, v]) => `  ${/^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(k) ? k : JSON.stringify(k)}: ${inferZodType(v)},`);
    return `z.object({\n${entries.join('\n')}\n})`;
  }
  if (typeof value === 'string') return 'z.string()';
  if (typeof value === 'number') return 'z.number()';
  if (typeof value === 'boolean') return 'z.boolean()';
  return 'z.unknown()';
}

export function jsonToTypeScriptAndZod(rawJson: string, rootName = 'Payload'): {
  ok: true;
  formatted: string;
  ts: string;
  zod: string;
} | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(rawJson);
    const formatted = JSON.stringify(parsed, null, 2);
    const safeName = rootName.replace(/[^a-zA-Z0-9_]/g, '') || 'Payload';
    const tsBody = inferTsType(parsed);
    const ts = tsBody.startsWith('{') ? `export interface ${safeName} ${tsBody}` : `export type ${safeName} = ${tsBody};`;
    const zod = `export const ${safeName}Schema = ${inferZodType(parsed)};`;
    return { ok: true, formatted, ts, zod };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Invalid JSON' };
  }
}

// Group 3: Safe Regex tester
export function testRegexSafe(pattern: string, flags: string, sample: string): {
  ok: true;
  matches: Array<{ match: string; index: number }>;
} | { ok: false; error: string } {
  if (!pattern) return { ok: true, matches: [] };
  if (pattern.length > 200) return { ok: false, error: 'Regex pattern too long (max 200 chars).' };
  try {
    const cleanFlags = flags.replace(/[^gimsu]/g, '');
    const re = new RegExp(pattern, cleanFlags.includes('g') ? cleanFlags : `${cleanFlags}g`);
    const matches: Array<{ match: string; index: number }> = [];
    let m: RegExpExecArray | null;
    while ((m = re.exec(sample)) !== null && matches.length < 25) {
      matches.push({ match: m[0], index: m.index });
      if (m[0].length === 0) re.lastIndex += 1;
    }
    return { ok: true, matches };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Invalid regex' };
  }
}

// Group 3: WCAG AA/AAA Color Contrast Checker
function hexToRgb(hex: string): [number, number, number] | null {
  const clean = hex.trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(clean)) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
    ];
  }
  if (/^[0-9a-f]{6}$/i.test(clean)) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }
  return null;
}

function relativeLuminance([r, g, b]: [number, number, number]): number {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function computeContrastRatio(fgHex: string, bgHex: string): {
  ratio: number;
  aaNormal: boolean;
  aaLarge: boolean;
  aaaNormal: boolean;
} | null {
  const fg = hexToRgb(fgHex);
  const bg = hexToRgb(bgHex);
  if (!fg || !bg) return null;
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const ratio = Number(((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)).toFixed(2));
  return {
    ratio,
    aaNormal: ratio >= 4.5,
    aaLarge: ratio >= 3,
    aaaNormal: ratio >= 7,
  };
}

// Group 4: OpenAPI read-only endpoint extractor
export interface OpenApiEndpoint {
  method: string;
  path: string;
  summary: string;
  safeReadOnly: boolean;
}

export function parseOpenApiEndpoints(rawJson: string): {
  ok: true;
  title: string;
  endpoints: OpenApiEndpoint[];
} | { ok: false; error: string } {
  try {
    const spec = JSON.parse(rawJson) as {
      info?: { title?: string };
      paths?: Record<string, Record<string, { summary?: string; operationId?: string }>>;
    };
    if (!spec.paths || typeof spec.paths !== 'object') {
      return { ok: false, error: 'OpenAPI JSON is missing a "paths" object.' };
    }
    const endpoints: OpenApiEndpoint[] = [];
    for (const [path, methods] of Object.entries(spec.paths)) {
      if (!methods || typeof methods !== 'object') continue;
      for (const [method, meta] of Object.entries(methods)) {
        const upper = method.toUpperCase();
        if (!['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD'].includes(upper)) continue;
        endpoints.push({
          method: upper,
          path,
          summary: meta?.summary || meta?.operationId || 'No description',
          safeReadOnly: upper === 'GET' || upper === 'HEAD',
        });
      }
    }
    return {
      ok: true,
      title: spec.info?.title || 'Imported API',
      endpoints,
    };
  } catch {
    return { ok: false, error: 'Invalid OpenAPI JSON.' };
  }
}

// Group 4: SM-2 Spaced-Repetition Scheduler
export function reviewFlashcard(card: FlashcardItem, quality: 'again' | 'good' | 'easy'): FlashcardItem {
  let { intervalDays, ease, reps } = card;
  if (quality === 'again') {
    reps = 0;
    intervalDays = 1;
    ease = Math.max(1.3, Number((ease - 0.2).toFixed(2)));
  } else if (quality === 'good') {
    reps += 1;
    intervalDays = reps === 1 ? 1 : reps === 2 ? 4 : Math.max(1, Math.round(intervalDays * ease));
  } else {
    reps += 1;
    ease = Number((ease + 0.15).toFixed(2));
    intervalDays = reps === 1 ? 3 : Math.max(2, Math.round(intervalDays * (ease + 0.3)));
  }
  const dueDate = new Date(Date.now() + intervalDays * 86_400_000).toISOString();
  return { ...card, intervalDays, ease, reps, dueAt: dueDate };
}

// Group 4: Memory duplicate/overlap finder
export function findMemoryOverlaps(notes: MemoryNote[]): Array<{ aId: string; bId: string; sharedWords: string[] }> {
  const tokenize = (s: string) =>
    new Set(
      s
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 4)
    );
  const overlaps: Array<{ aId: string; bId: string; sharedWords: string[] }> = [];
  for (let i = 0; i < notes.length; i += 1) {
    const tA = tokenize(`${notes[i].label} ${notes[i].content}`);
    for (let j = i + 1; j < notes.length; j += 1) {
      const tB = tokenize(`${notes[j].label} ${notes[j].content}`);
      const shared = [...tA].filter((w) => tB.has(w));
      if (shared.length >= 2) {
        overlaps.push({ aId: notes[i].id, bId: notes[j].id, sharedWords: shared.slice(0, 5) });
      }
    }
  }
  return overlaps;
}

export function buildMemoryWikiMarkdown(notes: MemoryNote[]): string {
  const header = `# Atelier Memory Wiki\n\nExported: ${new Date().toISOString().slice(0, 10)}\nTotal notes: ${notes.length}\n\n`;
  if (notes.length === 0) return `${header}_No memory notes saved yet._\n`;
  const grouped = new Map<string, MemoryNote[]>();
  for (const n of notes) {
    const tier = n.tier ?? 'long-term';
    const bucket = grouped.get(tier) ?? [];
    bucket.push(n);
    grouped.set(tier, bucket);
  }
  return (
    header +
    Array.from(grouped.entries())
      .map(
        ([tier, items]) =>
          `## ${tier.charAt(0).toUpperCase() + tier.slice(1)}\n\n` +
          items
            .map((item) => `- ${item.enabled ? '[x]' : '[ ]'} **${item.label}**: ${item.content}`)
            .join('\n')
      )
      .join('\n\n') +
    '\n'
  );
}

// Group 5: PII Redactor & Secret Scanner
export function redactPii(text: string): { redacted: string; count: number } {
  let count = 0;
  const replaceCount = (input: string, regex: RegExp, label: string) =>
    input.replace(regex, () => {
      count += 1;
      return label;
    });

  let out = text;
  out = replaceCount(out, /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, '[EMAIL_REDACTED]');
  out = replaceCount(out, /\b(?:\+?1[-.\s]?)?(?:\(\d{3}\)|\d{3})[-.\s]\d{3}[-.\s]\d{4}\b/g, '[PHONE_REDACTED]');
  out = replaceCount(out, /\b\d{3}-\d{2}-\d{4}\b/g, '[SSN_REDACTED]');
  out = replaceCount(out, /\b(?:sk-[A-Za-z0-9_-]{16,}|ghp_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16})\b/g, '[SECRET_REDACTED]');
  return { redacted: out, count };
}

export function scanSecrets(text: string): string[] {
  const findings: string[] = [];
  if (/\bsk-[A-Za-z0-9_-]{16,}\b/.test(text)) findings.push('Possible OpenAI / LLM API key (sk-…)');
  if (/\bghp_[A-Za-z0-9]{20,}\b/.test(text)) findings.push('Possible GitHub Personal Access Token (ghp_…)');
  if (/\bAKIA[0-9A-Z]{16}\b/.test(text)) findings.push('Possible AWS Access Key ID (AKIA…)');
  if (/Bearer\s+[A-Za-z0-9._-]{20,}/i.test(text)) findings.push('Possible hardcoded Bearer authorization header');
  if (/PRIVATE KEY-----/.test(text)) findings.push('Possible PEM private key block');
  return findings;
}
