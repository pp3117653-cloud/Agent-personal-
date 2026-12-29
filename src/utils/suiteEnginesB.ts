// Group 6: Hardware Gear Ratio + Sculta Script Generator
export const FASTENER_SPECS = [
  { size: 'M2', pitchMm: 0.4, clearanceMm: 2.2, tapDrillMm: 1.6, heatInsertMm: 3.2 },
  { size: 'M2.5', pitchMm: 0.45, clearanceMm: 2.7, tapDrillMm: 2.05, heatInsertMm: 3.8 },
  { size: 'M3', pitchMm: 0.5, clearanceMm: 3.3, tapDrillMm: 2.5, heatInsertMm: 4.5 },
  { size: 'M4', pitchMm: 0.7, clearanceMm: 4.3, tapDrillMm: 3.3, heatInsertMm: 5.6 },
  { size: 'M5', pitchMm: 0.8, clearanceMm: 5.3, tapDrillMm: 4.2, heatInsertMm: 6.4 },
  { size: 'M6', pitchMm: 1.0, clearanceMm: 6.4, tapDrillMm: 5.0, heatInsertMm: 8.0 },
  { size: 'M8', pitchMm: 1.25, clearanceMm: 8.4, tapDrillMm: 6.8, heatInsertMm: 10.0 },
] as const;

export function computeGearPair(teethA: number, teethB: number, moduleMm: number, thicknessMm = 8): {
  ratio: number;
  pitchDiaA: number;
  pitchDiaB: number;
  centerDistanceMm: number;
  scultaScript: string;
} {
  const zA = Math.max(6, Math.round(teethA));
  const zB = Math.max(6, Math.round(teethB));
  const mod = Math.max(0.5, moduleMm);
  const thick = Math.max(2, thicknessMm);
  const pitchDiaA = Number((zA * mod).toFixed(2));
  const pitchDiaB = Number((zB * mod).toFixed(2));
  const centerDistanceMm = Number((((zA + zB) * mod) / 2).toFixed(2));
  const ratio = Number((zB / zA).toFixed(2));
  const scultaScript = [
    'units("mm")',
    `teeth_a = ${zA}`,
    `teeth_b = ${zB}`,
    `mod_mm = ${mod}`,
    `thick_mm = ${thick}`,
    `pinion = gear(teeth=teeth_a, module=mod_mm, thickness=thick_mm) | cut(cyl(d=6, h=thick_mm+2)) | mat("steel", color=(0.72,0.76,0.82), metallic=0.85, roughness=0.25)`,
    `driven = gear(teeth=teeth_b, module=mod_mm, thickness=thick_mm) | cut(cyl(d=8, h=thick_mm+2)) | move(x=${centerDistanceMm}) | mat("brass", color=(0.86,0.68,0.28), metallic=0.85, roughness=0.28)`,
  ].join('\n');
  return { ratio, pitchDiaA, pitchDiaB, centerDistanceMm, scultaScript };
}

// Group 6: CSV Cleaner, Stats, IQR Outliers & Linear Trend Forecast
export interface CsvAnalysisResult {
  rowCount: number;
  duplicateRows: number;
  missingCells: number;
  numericColumn: string | null;
  mean: number;
  median: number;
  stdDev: number;
  min: number;
  max: number;
  outliers: number[];
  forecastNext3: number[];
}

export function analyzeCsvData(rawCsv: string): CsvAnalysisResult {
  const lines = rawCsv
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) {
    return {
      rowCount: 0,
      duplicateRows: 0,
      missingCells: 0,
      numericColumn: null,
      mean: 0,
      median: 0,
      stdDev: 0,
      min: 0,
      max: 0,
      outliers: [],
      forecastNext3: [],
    };
  }
  const headers = lines[0].split(',').map((h) => h.trim());
  const dataLines = lines.slice(1);
  const seen = new Set<string>();
  let duplicateRows = 0;
  let missingCells = 0;

  const colNumbers: number[][] = headers.map(() => []);
  for (const line of dataLines) {
    if (seen.has(line)) duplicateRows += 1;
    seen.add(line);
    const cells = line.split(',').map((c) => c.trim());
    headers.forEach((_, idx) => {
      const val = cells[idx] ?? '';
      if (!val) {
        missingCells += 1;
      } else {
        const num = Number(val);
        if (Number.isFinite(num)) colNumbers[idx].push(num);
      }
    });
  }

  const indexLike = /^(id|index|row|month|year|day|week|quarter|period|time)$/i;
  let bestColIdx = -1;
  let bestScore = -1;
  colNumbers.forEach((arr, idx) => {
    if (arr.length === 0) return;
    const bonus = indexLike.test(headers[idx]) ? 0 : 0.5;
    const score = arr.length + bonus;
    if (score >= bestScore) {
      bestScore = score;
      bestColIdx = idx;
    }
  });

  if (bestColIdx < 0 || colNumbers[bestColIdx].length === 0) {
    return {
      rowCount: dataLines.length,
      duplicateRows,
      missingCells,
      numericColumn: null,
      mean: 0,
      median: 0,
      stdDev: 0,
      min: 0,
      max: 0,
      outliers: [],
      forecastNext3: [],
    };
  }

  const values = colNumbers[bestColIdx];
  const sorted = [...values].sort((a, b) => a - b);
  const n = sorted.length;
  const mean = values.reduce((a, b) => a + b, 0) / n;
  const median = n % 2 === 0 ? (sorted[n / 2 - 1] + sorted[n / 2]) / 2 : sorted[Math.floor(n / 2)];
  const variance = values.reduce((s, v) => s + (v - mean) ** 2, 0) / n;
  const stdDev = Math.sqrt(variance);
  const q1 = sorted[Math.floor(n * 0.25)];
  const q3 = sorted[Math.floor(n * 0.75)];
  const iqr = q3 - q1;
  const outliers = values.filter((v) => v < q1 - 1.5 * iqr || v > q3 + 1.5 * iqr);

  // Least-squares linear trend forecast
  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumX2 = 0;
  values.forEach((y, x) => {
    sumX += x;
    sumY += y;
    sumXY += x * y;
    sumX2 += x * x;
  });
  const denom = n * sumX2 - sumX * sumX;
  const slope = denom !== 0 ? (n * sumXY - sumX * sumY) / denom : 0;
  const intercept = (sumY - slope * sumX) / n;
  const forecastNext3 = [n, n + 1, n + 2].map((x) => Number((intercept + slope * x).toFixed(2)));

  return {
    rowCount: dataLines.length,
    duplicateRows,
    missingCells,
    numericColumn: headers[bestColIdx],
    mean: Number(mean.toFixed(2)),
    median: Number(median.toFixed(2)),
    stdDev: Number(stdDev.toFixed(2)),
    min: sorted[0],
    max: sorted[n - 1],
    outliers,
    forecastNext3,
  };
}

// Group 7: Reading-level Analyzer
function countSyllables(word: string): number {
  const clean = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!clean) return 0;
  if (clean.length <= 3) return 1;
  const stripped = clean.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '');
  const groups = stripped.match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups ? groups.length : 1);
}

export function analyzeReadability(text: string): {
  words: number;
  sentences: number;
  gradeLevel: number;
  readingSeconds: number;
  label: string;
} {
  const wordsArr = text.trim() ? text.trim().split(/\s+/) : [];
  const words = wordsArr.length;
  const sentences = Math.max(1, (text.match(/[.!?]+/g) ?? []).length || (words > 0 ? 1 : 0));
  if (words === 0) {
    return { words: 0, sentences: 0, gradeLevel: 0, readingSeconds: 0, label: 'Empty' };
  }
  const syllables = wordsArr.reduce((sum, w) => sum + countSyllables(w), 0);
  const fk = 0.39 * (words / sentences) + 11.8 * (syllables / words) - 15.59;
  const gradeLevel = Math.max(1, Number(fk.toFixed(1)));
  const readingSeconds = Math.ceil((words / 220) * 60);
  const label = gradeLevel <= 6 ? 'Easy' : gradeLevel <= 10 ? 'Plain & clear' : gradeLevel <= 13 ? 'Technical / College' : 'Dense / Academic';
  return { words, sentences, gradeLevel, readingSeconds, label };
}

// Group 7: Citation Formatter
export function formatCitation(
  style: 'apa' | 'mla' | 'ieee' | 'bibtex',
  input: { author: string; title: string; year: string; url: string; site?: string }
): string {
  const author = input.author.trim() || 'Unknown Author';
  const title = input.title.trim() || 'Untitled Source';
  const year = input.year.trim() || String(new Date().getFullYear());
  const url = input.url.trim();
  const site = input.site?.trim() || 'Web';
  if (style === 'apa') return `${author} (${year}). ${title}. ${site}.${url ? ` ${url}` : ''}`;
  if (style === 'mla') return `${author}. "${title}." ${site}, ${year}${url ? `, ${url}` : ''}.`;
  if (style === 'ieee') return `${author}, "${title}," ${site}, ${year}.${url ? ` [Online]. Available: ${url}` : ''}`;
  const key = `${author.split(/\s+/)[0].toLowerCase().replace(/[^a-z]/g, '') || 'ref'}${year}`;
  return `@online{${key},\n  author = {${author}},\n  title = {${title}},\n  year = {${year}},\n  organization = {${site}},${url ? `\n  url = {${url}},` : ''}\n}`;
}

// Group 7: SRT Caption Builder
function formatSrtTime(totalSeconds: number): string {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = Math.floor(totalSeconds % 60);
  const ms = Math.round((totalSeconds - Math.floor(totalSeconds)) * 1000);
  const pad = (v: number, len = 2) => String(v).padStart(len, '0');
  return `${pad(h)}:${pad(m)}:${pad(s)},${pad(ms, 3)}`;
}

export function buildSrtCaptions(script: string, secPerLine = 3.2): string {
  const lines = script
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  return lines
    .map((line, idx) => {
      const start = idx * secPerLine;
      const end = start + secPerLine;
      return `${idx + 1}\n${formatSrtTime(start)} --> ${formatSrtTime(end)}\n${line}`;
    })
    .join('\n\n');
}

// Group 8: Contract / Policy Risk Scanner
export interface ClauseFinding {
  label: string;
  severity: 'high' | 'medium';
  advice: string;
}

export function scanContractClauses(text: string): ClauseFinding[] {
  const rules: Array<{ re: RegExp; label: string; severity: 'high' | 'medium'; advice: string }> = [
    { re: /auto-?renew|automatically renew/i, label: 'Auto-renewal term', severity: 'medium', advice: 'Confirm cancellation notice window and add a calendar reminder.' },
    { re: /unlimited liability|uncapped/i, label: 'Uncapped liability', severity: 'high', advice: 'Cap liability at fees paid in the prior 12 months if possible.' },
    { re: /indemnif/i, label: 'Indemnification obligation', severity: 'medium', advice: 'Ensure indemnity is mutual and tied to direct third-party claims.' },
    { re: /binding arbitration|waive.*jury|class action waiver/i, label: 'Mandatory arbitration / waiver', severity: 'medium', advice: 'Check jurisdiction and opt-out deadlines carefully.' },
    { re: /sole discretion|change these terms at any time/i, label: 'Unilateral modification', severity: 'medium', advice: 'Request advance written notice before material term changes.' },
    { re: /perpetual.*irrevocable.*license/i, label: 'Perpetual irrevocable license', severity: 'high', advice: 'Verify you are not giving away ownership of private work.' },
  ];
  return rules.filter((r) => r.re.test(text)).map(({ label, severity, advice }) => ({ label, severity, advice }));
}

// Group 8: Invoice Calculator
export interface InvoiceLine {
  label: string;
  qty: number;
  unitPrice: number;
}

export function computeInvoiceTotals(lines: InvoiceLine[], discountPct: number, taxPct: number): {
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
} {
  const subtotal = lines.reduce((sum, l) => sum + Math.max(0, l.qty) * Math.max(0, l.unitPrice), 0);
  const discount = subtotal * (Math.min(100, Math.max(0, discountPct)) / 100);
  const taxable = subtotal - discount;
  const tax = taxable * (Math.max(0, taxPct) / 100);
  return {
    subtotal: Number(subtotal.toFixed(2)),
    discount: Number(discount.toFixed(2)),
    tax: Number(tax.toFixed(2)),
    total: Number((taxable + tax).toFixed(2)),
  };
}

// Group 9: Dimensional Unit Converter
export const UNIT_GROUPS = {
  length: { label: 'Length', units: { mm: 0.001, cm: 0.01, m: 1, in: 0.0254, ft: 0.3048, km: 1000 } },
  mass: { label: 'Mass', units: { g: 0.001, kg: 1, oz: 0.0283495, lb: 0.453592 } },
  pressure: { label: 'Pressure', units: { Pa: 1, kPa: 1000, MPa: 1_000_000, bar: 100_000, psi: 6894.757 } },
  torque: { label: 'Torque', units: { 'N·m': 1, 'kg·cm': 0.0980665, 'ft·lb': 1.355818, 'in·lb': 0.112985 } },
  energy: { label: 'Energy', units: { J: 1, kJ: 1000, MJ: 1_000_000, Wh: 3600, kWh: 3_600_000 } },
} as const;

export type UnitCategoryId = keyof typeof UNIT_GROUPS | 'temperature';

export function convertUnit(category: UnitCategoryId, value: number, fromUnit: string, toUnit: string): number {
  if (category === 'temperature') {
    const c =
      fromUnit === '°C'
        ? value
        : fromUnit === '°F'
          ? (value - 32) * (5 / 9)
          : value - 273.15;
    const out = toUnit === '°C' ? c : toUnit === '°F' ? c * (9 / 5) + 32 : c + 273.15;
    return Number(out.toFixed(4));
  }
  const map = UNIT_GROUPS[category].units as Record<string, number>;
  const fromFactor = map[fromUnit] ?? 1;
  const toFactor = map[toUnit] ?? 1;
  return Number(((value * fromFactor) / toFactor).toFixed(4));
}

// Group 9: Deterministic-seeded Monte Carlo Uncertainty Simulator
function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function runMonteCarlo(input: {
  low: number;
  mode: number;
  high: number;
  trials?: number;
  seed?: number;
}): {
  p10: number;
  p50: number;
  p90: number;
  mean: number;
  bins: number[];
} {
  const low = Math.min(input.low, input.mode, input.high);
  const high = Math.max(input.low, input.mode, input.high);
  const mode = Math.min(high, Math.max(low, input.mode));
  const trials = Math.min(10000, Math.max(200, Math.round(input.trials ?? 2000)));
  const rng = createSeededRng(input.seed ?? 42);
  const samples: number[] = [];
  const span = Math.max(1e-6, high - low);
  const fc = (mode - low) / span;

  for (let i = 0; i < trials; i += 1) {
    const u = rng();
    const x =
      u < fc
        ? low + Math.sqrt(u * span * Math.max(1e-6, mode - low))
        : high - Math.sqrt((1 - u) * span * Math.max(1e-6, high - mode));
    samples.push(x);
  }
  samples.sort((a, b) => a - b);
  const mean = samples.reduce((s, v) => s + v, 0) / trials;
  const bins = new Array<number>(10).fill(0);
  samples.forEach((v) => {
    const idx = Math.min(9, Math.max(0, Math.floor(((v - low) / span) * 10)));
    bins[idx] += 1;
  });
  return {
    p10: Number(samples[Math.floor(trials * 0.1)].toFixed(2)),
    p50: Number(samples[Math.floor(trials * 0.5)].toFixed(2)),
    p90: Number(samples[Math.floor(trials * 0.9)].toFixed(2)),
    mean: Number(mean.toFixed(2)),
    bins,
  };
}

// Group 9: Weighted Budget Allocator
export function allocateBudget(total: number, weights: Array<{ name: string; weight: number }>): Array<{ name: string; pct: number; amount: number }> {
  const safeTotal = Math.max(0, total);
  const sumW = weights.reduce((s, w) => s + Math.max(0, w.weight), 0) || 1;
  return weights.map((w) => {
    const frac = Math.max(0, w.weight) / sumW;
    return {
      name: w.name,
      pct: Number((frac * 100).toFixed(1)),
      amount: Number((safeTotal * frac).toFixed(2)),
    };
  });
}

// Group 10: Recipe / Quantity Scaler
export function scaleRecipeText(text: string, factor: number): string {
  const f = Math.max(0.1, factor);
  return text.replace(/(^|\s)(\d+(?:\.\d+)?)(?=\s|[a-zA-Z])/gm, (_, lead: string, num: string) => {
    const scaled = Number((Number(num) * f).toFixed(2));
    return `${lead}${scaled}`;
  });
}

// Group 5/10: LocalStorage usage inspector
export function measureStorageUsage(): {
  totalBytes: number;
  entries: Array<{ key: string; bytes: number }>;
} {
  if (typeof localStorage === 'undefined') return { totalBytes: 0, entries: [] };
  const entries: Array<{ key: string; bytes: number }> = [];
  let totalBytes = 0;
  for (let i = 0; i < localStorage.length; i += 1) {
    const key = localStorage.key(i);
    if (!key) continue;
    const value = localStorage.getItem(key) ?? '';
    const bytes = (key.length + value.length) * 2;
    totalBytes += bytes;
    entries.push({ key, bytes });
  }
  entries.sort((a, b) => b.bytes - a.bytes);
  return { totalBytes, entries };
}

// Group 10: Context-window token budget trimmer
export function estimateContextBudget(messages: Array<{ content: string }>, maxTokens = 8000): {
  totalTokens: number;
  usedPct: number;
  fitCount: number;
  droppedCount: number;
} {
  let acc = 0;
  let fitCount = 0;
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const est = Math.ceil(messages[i].content.length / 4);
    if (acc + est <= maxTokens) {
      acc += est;
      fitCount += 1;
    } else {
      break;
    }
  }
  return {
    totalTokens: messages.reduce((s, m) => s + Math.ceil(m.content.length / 4), 0),
    usedPct: Math.min(100, Number(((acc / Math.max(1, maxTokens)) * 100).toFixed(1))),
    fitCount,
    droppedCount: Math.max(0, messages.length - fitCount),
  };
}
