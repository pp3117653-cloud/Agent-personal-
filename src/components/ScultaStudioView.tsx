import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Box,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileCode2,
  Loader2,
  Play,
  Sparkles,
  X,
} from 'lucide-react';

interface ScultaPartInvariants {
  verts: number;
  edges: number;
  faces: number;
  tris: number;
  watertight: boolean;
  non_manifold_edges: number;
  boundary_edges: number;
  euler: number;
  genus: number;
  volume: number;
  surface_area: number;
  size: [number, number, number];
  tags: Record<string, number>;
}

interface ScultaEvalResponse {
  ok: boolean;
  observation: {
    ok: boolean;
    boolean_approximate: boolean;
    elapsed_ms: number;
    parts: Record<string, ScultaPartInvariants>;
    diff: string;
    warnings: string[];
    text: string;
  };
  view: string;
  mode: string;
  pngDataUrl: string;
  svgDataUrl: string;
  svgSizeBytes: number;
  pngSizeBytes: number;
  error?: string;
}

export interface ScultaStudioViewProps {
  activeModelLabel: string;
  onRunModelPrompt: (systemPrompt: string, userPrompt: string) => Promise<string>;
  onSendToWorkspace: (title: string, markdown: string) => void;
}

const PRESETS: Array<{ id: string; label: string; note: string; code: string }> = [
  {
    id: 'flange',
    label: 'Steel Flange',
    note: 'Beveled bracket with bore',
    code: `units("mm")
flange = box(80, 40, 8)
  | cut(cyl(10, 20))
  | bevel(vertical, 2.5)
  | mat("steel", color=(0.55, 0.68, 0.85), metallic=0.9, roughness=0.25)`,
  },
  {
    id: 'gear',
    label: 'Spur Gear',
    note: '18-tooth brass gear',
    code: `units("mm")
drive_gear = gear(18, module=2.0, h=10, bore=6)
  | mat("brass", color=(0.86, 0.68, 0.30), metallic=0.88, roughness=0.28)`,
  },
  {
    id: 'bolt',
    label: 'Threaded Bolt',
    note: 'Hex head + helical thread',
    code: `units("mm")
head = cyl(10, 6, segs=6, z0=20.5)
shaft = thread(4.2, 5.2, 1.8, 12, segs=28)
bolt = shaft
  | add(head)
  | mat("chrome", color=(0.78, 0.82, 0.88), metallic=0.95, roughness=0.18)`,
  },
  {
    id: 'hex-nut',
    label: 'Hex Nut',
    note: 'Titanium chamfered nut',
    code: `units("mm")
nut = cyl(14, 10, segs=6)
  | cut(cyl(7, 20, segs=32))
  | bevel(top_rim, 0.8)
  | mat("titanium", color=(0.68, 0.72, 0.78), metallic=0.92, roughness=0.22)`,
  },
  {
    id: 'housing',
    label: 'Pipe Housing',
    note: 'Anodized cylindrical sleeve',
    code: `units("mm")
housing = pipe(28, 19, 36, segs=40)
  | bevel(top_rim, 1.8)
  | bevel(bottom_rim, 1.8)
  | mat("anodized", color=(0.18, 0.45, 0.85), metallic=0.75, roughness=0.32)`,
  },
  {
    id: 'stand',
    label: 'Desk Stand',
    note: 'Two-part union bracket',
    code: `units("mm")
base = box(70, 50, 6) | bevel(vertical, 3)
back = box(70, 6, 55, at=(0, -18, 25)) | bevel(top_rim, 2)
stand = base
  | add(back)
  | mat("slate", color=(0.24, 0.28, 0.36), metallic=0.2, roughness=0.55)`,
  },
];

const VIEWS = ['quad', 'iso', 'front', 'top', 'right'] as const;
const MODES = ['shaded', 'wire', 'section', 'scale'] as const;
const EXPORT_FORMATS = ['glb', 'step', '3mf', 'stl', 'obj', 'svg', 'png'] as const;

export function ScultaStudioView({
  activeModelLabel,
  onRunModelPrompt,
  onSendToWorkspace,
}: ScultaStudioViewProps) {
  const [selectedPreset, setSelectedPreset] = useState<string>(PRESETS[0].id);
  const [code, setCode] = useState<string>(PRESETS[0].code);
  const [strict, setStrict] = useState<boolean>(true);
  const [sceneMode, setSceneMode] = useState<boolean>(false);
  const [view, setView] = useState<(typeof VIEWS)[number]>('quad');
  const [renderMode, setRenderMode] = useState<(typeof MODES)[number]>('shaded');
  const [previewKind, setPreviewKind] = useState<'png' | 'svg'>('png');

  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ScultaEvalResponse | null>(null);
  const [exporting, setExporting] = useState<string | null>(null);
  const [copied, setCopied] = useState<boolean>(false);

  // AI prompt-to-Sculta-Pipe generator
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiLoading, setAiLoading] = useState(false);

  // Live Sculta spec modal/drawer
  const [specOpen, setSpecOpen] = useState(false);
  const [specText, setSpecText] = useState<string>('');

  const runSculta = async (
    nextCode = code,
    opts?: { view?: string; mode?: string; strict?: boolean; scene?: boolean }
  ) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/sculta/eval', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: nextCode,
          strict: opts?.strict ?? strict,
          scene: opts?.scene ?? sceneMode,
          view: opts?.view ?? view,
          mode: opts?.mode ?? renderMode,
          size: 512,
        }),
      });
      const data = (await res.json()) as ScultaEvalResponse;
      if (!res.ok || !data?.ok) {
        setError(data?.error || `Sculta evaluation failed (HTTP ${res.status}).`);
        return;
      }
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to run Sculta Rust WASM engine.');
    } finally {
      setLoading(false);
    }
  };

  // Evaluate initial steel flange automatically on mount.
  useEffect(() => {
    void runSculta(PRESETS[0].code, { view: 'quad', mode: 'shaded', strict: true, scene: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadSpec = async (): Promise<string> => {
    if (specText) return specText;
    try {
      const res = await fetch('/api/sculta/spec');
      const data = await res.json();
      if (data?.ok && typeof data.spec === 'string') {
        setSpecText(data.spec);
        return data.spec;
      }
    } catch {
      // ignore
    }
    return '';
  };

  const handleGenerateWithAi = async (e: React.FormEvent) => {
    e.preventDefault();
    const prompt = aiPrompt.trim();
    if (!prompt || aiLoading) return;
    setAiLoading(true);
    setError(null);
    try {
      const spec = await loadSpec();
      const rawReply = await onRunModelPrompt(
        `You are an expert 3D CAD engineer writing Sculta-Pipe scripts for the pure-Rust sculta-3d engine.\nReturn ONLY valid executable Sculta-Pipe code (no markdown fences, no commentary). Always start with units("mm") and produce a watertight solid with mat(...) color.\n\nReference spec:\n${spec.slice(0, 6000)}`,
        `Create a watertight 3D CAD model for: ${prompt}`
      );
      const cleaned = rawReply
        .replace(/^```[a-z0-9_-]*\s*/i, '')
        .replace(/```\s*$/i, '')
        .trim();
      if (!cleaned) {
        setError('AI did not return Sculta-Pipe code. Try rephrasing your part description.');
        return;
      }
      setSelectedPreset('');
      setCode(cleaned);
      setAiPrompt('');
      await runSculta(cleaned);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI generation failed.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleExport = async (format: (typeof EXPORT_FORMATS)[number]) => {
    setExporting(format);
    setError(null);
    try {
      const res = await fetch('/api/sculta/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code,
          format,
          strict,
          scene: sceneMode,
          filename: selectedPreset || 'sculta-model',
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data?.error || `Export to ${format.toUpperCase()} failed.`);
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${selectedPreset || 'sculta-model'}.${format}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setExporting(null);
    }
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore
    }
  };

  const primaryPartEntry = result ? Object.entries(result.observation.parts)[0] : null;
  const primaryPart = primaryPartEntry?.[1] ?? null;

  return (
    <div className="h-full flex flex-col bg-[#f6f7f9] dark:bg-[#090b10] min-h-0">
      {/* Studio Sub-Header */}
      <div className="px-4 sm:px-6 py-3 bg-white dark:bg-[#11141B] border-b border-zinc-200/80 dark:border-zinc-800/80 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 flex items-center justify-center shrink-0">
            <Box className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
              Sculta 3D Studio
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
              Built-in pure-Rust WASM CAD engine · Watertight geometry · GLB, STEP, 3MF, STL, OBJ, SVG
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => {
              void loadSpec();
              setSpecOpen((o) => !o);
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <BookOpen className="w-3.5 h-3.5" />
            Spec
          </button>
          <button
            type="button"
            onClick={() =>
              onSendToWorkspace(
                `Sculta 3D: ${PRESETS.find((p) => p.id === selectedPreset)?.label || 'Custom CAD Part'}`,
                `# Sculta 3D CAD Model (Rust WASM)\n\n\`\`\`sculta\n${code}\n\`\`\`\n\n${result ? `\`\`\`text\n${result.observation.text}\n\`\`\`` : ''}`
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            Send to Workspace
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* Left: AI Prompt + Presets + Sculta-Pipe Editor */}
        <div className="lg:w-[440px] xl:w-[480px] shrink-0 border-b lg:border-b-0 lg:border-r border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#0D1016] flex flex-col min-h-0">
          {/* AI Text-to-CAD Input */}
          <form
            onSubmit={handleGenerateWithAi}
            className="p-4 border-b border-zinc-200/80 dark:border-zinc-800/80 space-y-2 shrink-0"
          >
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-zinc-800 dark:text-zinc-200 inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                Describe a 3D part for AI
              </span>
              <span className="text-[11px] text-zinc-400 truncate max-w-[140px]">
                {activeModelLabel}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder="e.g., beveled motor mount with 4 bolt holes"
                className="flex-1 min-w-0 px-3 py-2 text-xs rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-blue-500"
              />
              <button
                type="submit"
                disabled={!aiPrompt.trim() || aiLoading}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-40 shrink-0"
              >
                {aiLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Generate'}
              </button>
            </div>
          </form>

          {/* Presets */}
          <div className="px-4 py-3 border-b border-zinc-200/80 dark:border-zinc-800/80 shrink-0">
            <div className="text-[11px] font-medium text-zinc-500 uppercase tracking-wide mb-2">
              Watertight Presets
            </div>
            <div className="flex flex-wrap gap-1.5">
              {PRESETS.map((preset) => {
                const active = selectedPreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setSelectedPreset(preset.id);
                      setCode(preset.code);
                      void runSculta(preset.code);
                    }}
                    className={`px-2.5 py-1 text-xs font-medium rounded-lg border transition-colors ${
                      active
                        ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 border-zinc-900 dark:border-zinc-100'
                        : 'bg-zinc-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:border-blue-400 dark:hover:border-blue-600'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Code Editor */}
          <div className="flex-1 min-h-0 flex flex-col">
            <div className="px-4 py-2 border-b border-zinc-200/70 dark:border-zinc-800/70 flex items-center justify-between text-xs shrink-0">
              <span className="inline-flex items-center gap-1.5 font-medium text-zinc-700 dark:text-zinc-300">
                <FileCode2 className="w-3.5 h-3.5" />
                Sculta-Pipe Script
              </span>
              <button
                type="button"
                onClick={() => void handleCopyCode()}
                className="inline-flex items-center gap-1 text-[11px] text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
              >
                {copied ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <textarea
              value={code}
              onChange={(e) => setCode(e.target.value)}
              spellCheck={false}
              aria-label="Sculta-Pipe code editor"
              className="flex-1 min-h-[180px] w-full p-4 bg-zinc-50 dark:bg-[#090B10] text-xs font-mono text-zinc-900 dark:text-zinc-100 leading-relaxed focus:outline-none resize-none"
            />
            <div className="px-4 py-3 border-t border-zinc-200/80 dark:border-zinc-800/80 flex items-center justify-between gap-2 shrink-0 bg-white dark:bg-[#11141B]">
              <div className="flex items-center gap-3 text-xs text-zinc-600 dark:text-zinc-400">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={strict}
                    onChange={(e) => setStrict(e.target.checked)}
                    className="rounded border-zinc-300"
                  />
                  Strict
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sceneMode}
                    onChange={(e) => setSceneMode(e.target.checked)}
                    className="rounded border-zinc-300"
                  />
                  Scene
                </label>
              </div>
              <button
                type="button"
                onClick={() => void runSculta()}
                disabled={loading || !code.trim()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:bg-zinc-800 dark:hover:bg-white disabled:opacity-40"
              >
                {loading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Play className="w-3.5 h-3.5 fill-current" />
                )}
                Run & Validate
              </button>
            </div>
          </div>
        </div>

        {/* Right: Studio Render / Blueprint / Geometry Metrics / Exports */}
        <div className="flex-1 min-w-0 flex flex-col overflow-y-auto p-4 sm:p-6 space-y-4">
          {error && (
            <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Render Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 bg-zinc-200/60 dark:bg-zinc-900 p-0.5 rounded-lg">
              <button
                type="button"
                onClick={() => setPreviewKind('png')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-all ${
                  previewKind === 'png'
                    ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-50 shadow-2xs'
                    : 'text-zinc-600 dark:text-zinc-400'
                }`}
              >
                Studio PNG
              </button>
              <button
                type="button"
                onClick={() => setPreviewKind('svg')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-all ${
                  previewKind === 'svg'
                    ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-50 shadow-2xs'
                    : 'text-zinc-600 dark:text-zinc-400'
                }`}
              >
                SVG Blueprint
              </button>
            </div>

            {previewKind === 'png' && (
              <div className="flex items-center gap-2 flex-wrap">
                <select
                  value={view}
                  aria-label="Camera view"
                  onChange={(e) => {
                    const nextView = e.target.value as (typeof VIEWS)[number];
                    setView(nextView);
                    void runSculta(code, { view: nextView });
                  }}
                  className="px-2.5 py-1 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#11141B] text-zinc-800 dark:text-zinc-200"
                >
                  {VIEWS.map((v) => (
                    <option key={v} value={v}>
                      View: {v}
                    </option>
                  ))}
                </select>
                <select
                  value={renderMode}
                  aria-label="Render diagnostic mode"
                  onChange={(e) => {
                    const nextMode = e.target.value as (typeof MODES)[number];
                    setRenderMode(nextMode);
                    void runSculta(code, { mode: nextMode });
                  }}
                  className="px-2.5 py-1 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#11141B] text-zinc-800 dark:text-zinc-200"
                >
                  {MODES.map((m) => (
                    <option key={m} value={m}>
                      Mode: {m}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Preview Canvas Card */}
          <div className="rounded-2xl bg-white dark:bg-[#11141B] border border-zinc-200/85 dark:border-zinc-800/85 overflow-hidden shadow-2xs flex items-center justify-center min-h-[340px] relative">
            {loading && (
              <div className="absolute inset-0 bg-white/70 dark:bg-[#090B10]/70 backdrop-blur-[1px] flex items-center justify-center z-10">
                <div className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-medium">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Compiling Rust WASM geometry...
                </div>
              </div>
            )}
            {result ? (
              previewKind === 'png' ? (
                <img
                  src={result.pngDataUrl}
                  alt={`Sculta ${view} render`}
                  className="max-h-[460px] w-full object-contain bg-zinc-50 dark:bg-[#0D1016]"
                />
              ) : (
                <img
                  src={result.svgDataUrl}
                  alt="Sculta SVG engineering blueprint"
                  className="max-h-[460px] w-full object-contain bg-white p-4"
                />
              )
            ) : (
              <div className="text-xs text-zinc-400">Run a Sculta-Pipe script to render.</div>
            )}
          </div>

          {/* Geometry Metrics & Export Bar */}
          {primaryPart && result && (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              <div className="p-4 rounded-2xl bg-white dark:bg-[#11141B] border border-zinc-200/85 dark:border-zinc-800/85 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 inline-flex items-center gap-1.5">
                    <CheckCircle2
                      className={`w-4 h-4 ${
                        primaryPart.watertight ? 'text-emerald-600' : 'text-amber-500'
                      }`}
                    />
                    {primaryPart.watertight ? 'Watertight Manifold' : 'Check Manifold'}
                  </span>
                  <span className="text-[11px] font-mono text-zinc-500">
                    {result.observation.elapsed_ms.toFixed(1)} ms
                  </span>
                </div>
                <dl className="grid grid-cols-3 gap-2 text-xs">
                  {[
                    ['Vertices', primaryPart.verts.toLocaleString()],
                    ['Faces', primaryPart.faces.toLocaleString()],
                    ['Triangles', primaryPart.tris.toLocaleString()],
                    ['Volume', primaryPart.volume.toFixed(1)],
                    ['Surface', primaryPart.surface_area.toFixed(1)],
                    [
                      'Size',
                      `${primaryPart.size[0].toFixed(0)}×${primaryPart.size[1].toFixed(0)}×${primaryPart.size[2].toFixed(0)}`,
                    ],
                  ].map(([k, v]) => (
                    <div key={k} className="p-2 rounded-lg bg-zinc-50 dark:bg-zinc-900/70">
                      <dt className="text-[10px] text-zinc-500">{k}</dt>
                      <dd className="font-mono font-medium text-zinc-900 dark:text-zinc-100 truncate">
                        {v}
                      </dd>
                    </div>
                  ))}
                </dl>
                {Object.keys(primaryPart.tags).length > 0 && (
                  <div className="text-[11px] text-zinc-500 font-mono truncate">
                    Tags:{' '}
                    {Object.entries(primaryPart.tags)
                      .map(([k, v]) => `${k}(${v})`)
                      .join(' · ')}
                  </div>
                )}
              </div>

              <div className="p-4 rounded-2xl bg-white dark:bg-[#11141B] border border-zinc-200/85 dark:border-zinc-800/85 space-y-3">
                <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  Export CAD & 3D Files
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {EXPORT_FORMATS.map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      disabled={exporting !== null}
                      onClick={() => void handleExport(fmt)}
                      className="inline-flex items-center justify-center gap-1 px-2.5 py-2 text-xs font-mono font-semibold uppercase rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 hover:border-blue-400 dark:hover:border-blue-600 hover:bg-blue-50/50 dark:hover:bg-blue-950/30 disabled:opacity-40 transition-colors"
                    >
                      {exporting === fmt ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Download className="w-3 h-3" />
                      )}
                      {fmt}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                  Exports real binary files straight from the in-built Rust WASM engine — ready for Blender, Fusion 360, slicers, or Three.js.
                </p>
              </div>
            </div>
          )}

          {/* Optional Language Spec Drawer */}
          {specOpen && (
            <div className="rounded-2xl bg-white dark:bg-[#11141B] border border-zinc-200/85 dark:border-zinc-800/85 overflow-hidden">
              <div className="px-4 py-2.5 border-b border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  Sculta-Pipe Language Spec (Live from WASM)
                </span>
                <button
                  type="button"
                  onClick={() => setSpecOpen(false)}
                  aria-label="Close spec"
                  className="p-1 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <pre className="p-4 text-[11px] font-mono text-zinc-700 dark:text-zinc-300 whitespace-pre-wrap max-h-64 overflow-y-auto leading-relaxed">
                {specText || 'Loading Sculta spec...'}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
