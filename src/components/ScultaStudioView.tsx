import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookmarkPlus,
  BookOpen,
  Box,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileCode2,
  Layers,
  Loader2,
  Play,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  SCULTA_MULTI_ASSEMBLIES,
  SCULTA_SINGLE_PRESETS,
  type ScultaSavedModel,
  type ScultaTemplateItem,
} from '../data/scultaAssemblies';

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
  initialScript?: { code: string; scene: boolean; nonce: number } | null;
  savedModels: ScultaSavedModel[];
  onSaveModel: (model: { name: string; code: string; scene: boolean }) => void;
  onDeleteModel: (id: string) => void;
  onRunModelPrompt: (systemPrompt: string, userPrompt: string) => Promise<string>;
  onSendToWorkspace: (title: string, markdown: string) => void;
}

const VIEWS = ['quad', 'iso', 'front', 'top', 'right'] as const;
const MODES = ['shaded', 'wire', 'section', 'scale'] as const;
const EXPORT_FORMATS = ['glb', 'step', '3mf', 'stl', 'obj', 'svg', 'png'] as const;

export function ScultaStudioView({
  activeModelLabel,
  initialScript,
  savedModels,
  onSaveModel,
  onDeleteModel,
  onRunModelPrompt,
  onSendToWorkspace,
}: ScultaStudioViewProps) {
  const [galleryTab, setGalleryTab] = useState<'single' | 'assembly' | 'saved'>('assembly');
  const [selectedId, setSelectedId] = useState<string>(SCULTA_MULTI_ASSEMBLIES[1].id);
  const [selectedLabel, setSelectedLabel] = useState<string>(SCULTA_MULTI_ASSEMBLIES[1].label);
  const [code, setCode] = useState<string>(initialScript?.code || SCULTA_MULTI_ASSEMBLIES[1].code);
  const [strict, setStrict] = useState<boolean>(true);
  const [sceneMode, setSceneMode] = useState<boolean>(initialScript?.scene ?? true);
  const [view, setView] = useState<(typeof VIEWS)[number]>('quad');
  const [renderMode, setRenderMode] = useState<(typeof MODES)[number]>('shaded');
  const [previewKind, setPreviewKind] = useState<'png' | 'svg'>('png');

  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ScultaEvalResponse | null>(null);
  const [exporting, setExporting] = useState<string | null>(null);
  const [copied, setCopied] = useState<boolean>(false);
  const [saveOpen, setSaveOpen] = useState<boolean>(false);
  const [saveName, setSaveName] = useState<string>('');

  // AI prompt-to-Sculta-Pipe generator
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiLoading, setAiLoading] = useState(false);

  // Live Sculta spec drawer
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

  useEffect(() => {
    if (initialScript?.code) {
      setSelectedId('from-chat');
      setSelectedLabel('Generated in Chat');
      setCode(initialScript.code);
      setSceneMode(initialScript.scene);
      void runSculta(initialScript.code, { scene: initialScript.scene, strict: true });
      return;
    }
    void runSculta(SCULTA_MULTI_ASSEMBLIES[1].code, {
      view: 'quad',
      mode: 'shaded',
      strict: true,
      scene: true,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialScript?.nonce]);

  const loadTemplate = (tpl: ScultaTemplateItem) => {
    const isScene = tpl.category === 'assembly';
    setSelectedId(tpl.id);
    setSelectedLabel(tpl.label);
    setCode(tpl.code);
    setSceneMode(isScene);
    void runSculta(tpl.code, { scene: isScene, view, mode: renderMode, strict });
  };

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
        `You are an expert 3D CAD engineer writing Sculta-Pipe scripts for the pure-Rust sculta-3d engine.\nReturn ONLY valid executable Sculta-Pipe code (no markdown fences, no commentary). Always start with units("mm") and produce watertight solids with mat(...) color.\n\nReference spec:\n${spec.slice(0, 6000)}`,
        `Create a watertight 3D CAD model or assembly for: ${prompt}`
      );
      const cleaned = rawReply
        .replace(/^```[a-z0-9_-]*\s*/i, '')
        .replace(/```\s*$/i, '')
        .trim();
      if (!cleaned) {
        setError('AI did not return Sculta-Pipe code. Try rephrasing your part description.');
        return;
      }
      const wantsMultiPart = /\b(assembly|kit|pair|frame|set|multi|parts|mount|cubesat|organizer)\b/i.test(
        prompt
      );
      setSelectedId('ai-custom');
      setSelectedLabel(prompt.slice(0, 32));
      setCode(cleaned);
      setSceneMode(wantsMultiPart);
      setAiPrompt('');
      await runSculta(cleaned, { scene: wantsMultiPart });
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
      const slug = selectedLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'sculta-model';
      const res = await fetch('/api/sculta/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code,
          format,
          strict,
          scene: sceneMode,
          filename: slug,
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
      a.download = `${slug}.${format}`;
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

  const summaryStats = useMemo(() => {
    if (!result) return null;
    const entries = Object.entries(result.observation.parts);
    if (!entries.length) return null;
    let totalVerts = 0;
    let totalFaces = 0;
    let totalTris = 0;
    let totalVolume = 0;
    let allWatertight = true;
    for (const [, p] of entries) {
      totalVerts += p.verts;
      totalFaces += p.faces;
      totalTris += p.tris;
      totalVolume += p.volume;
      if (!p.watertight) allWatertight = false;
    }
    const primary = entries[0][1];
    return {
      partsCount: entries.length,
      allWatertight,
      totalVerts,
      totalFaces,
      totalTris,
      totalVolume,
      primarySize: primary.size,
      tags: primary.tags,
      partNames: entries.map(([name]) => name),
    };
  }, [result]);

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
              Built-in Rust WASM CAD · Multi-part assemblies · Watertight GLB, STEP, 3MF, STL, OBJ, SVG
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => {
              setSaveName(selectedLabel === 'Generated in Chat' ? '' : selectedLabel);
              setSaveOpen((o) => !o);
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <BookmarkPlus className="w-3.5 h-3.5" />
            Save
          </button>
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
                `Sculta 3D: ${selectedLabel}`,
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

      {/* Inline Save Model Bar */}
      {saveOpen && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!saveName.trim()) return;
            onSaveModel({ name: saveName.trim(), code, scene: sceneMode });
            setSelectedLabel(saveName.trim());
            setSaveOpen(false);
            setGalleryTab('saved');
          }}
          className="px-4 sm:px-6 py-2.5 bg-blue-50/60 dark:bg-blue-950/25 border-b border-blue-200/70 dark:border-blue-900/50 flex items-center gap-2 shrink-0"
        >
          <input
            type="text"
            value={saveName}
            onChange={(e) => setSaveName(e.target.value)}
            placeholder="Name this 3D model to save locally..."
            className="flex-1 max-w-sm px-3 py-1.5 text-xs rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-blue-500"
          />
          <button
            type="submit"
            disabled={!saveName.trim()}
            className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-40"
          >
            Save to Browser
          </button>
          <button
            type="button"
            onClick={() => setSaveOpen(false)}
            className="px-2 py-1.5 text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
          >
            Cancel
          </button>
        </form>
      )}

      {/* Main Split Workspace */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* Left: AI Prompt + Gallery (Single / Multi-Part Assemblies / Saved) + Code Editor */}
        <div className="lg:w-[440px] xl:w-[480px] shrink-0 border-b lg:border-b-0 lg:border-r border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#0D1016] flex flex-col min-h-0">
          {/* AI Text-to-CAD Input */}
          <form
            onSubmit={handleGenerateWithAi}
            className="p-4 border-b border-zinc-200/80 dark:border-zinc-800/80 space-y-2 shrink-0"
          >
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-zinc-800 dark:text-zinc-200 inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                Describe a 3D part or assembly
              </span>
              <span className="text-[11px] text-zinc-400 truncate max-w-[130px]">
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

          {/* Gallery Tabs: Multi-Part Assemblies | Single Parts | Saved */}
          <div className="px-4 py-3 border-b border-zinc-200/80 dark:border-zinc-800/80 space-y-2.5 shrink-0">
            <div className="grid grid-cols-3 gap-1 bg-zinc-100 dark:bg-zinc-900 p-0.5 rounded-lg">
              {(
                [
                  { id: 'assembly' as const, label: `Assemblies (${SCULTA_MULTI_ASSEMBLIES.length})` },
                  { id: 'single' as const, label: `Parts (${SCULTA_SINGLE_PRESETS.length})` },
                  { id: 'saved' as const, label: `Saved (${savedModels.length})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setGalleryTab(tab.id)}
                  className={`py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                    galleryTab === tab.id
                      ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-2xs'
                      : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {galleryTab === 'assembly' && (
              <div className="grid grid-cols-2 gap-1.5">
                {SCULTA_MULTI_ASSEMBLIES.map((tpl) => {
                  const active = selectedId === tpl.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => loadTemplate(tpl)}
                      className={`text-left p-2.5 rounded-xl border transition-all ${
                        active
                          ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 border-zinc-900 dark:border-zinc-100'
                          : 'bg-zinc-50 dark:bg-zinc-900/70 text-zinc-800 dark:text-zinc-200 border-zinc-200 dark:border-zinc-800 hover:border-blue-400 dark:hover:border-blue-600'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-semibold truncate">{tpl.label}</span>
                        <span
                          className={`text-[10px] font-mono shrink-0 ${
                            active ? 'text-zinc-300 dark:text-zinc-600' : 'text-zinc-400'
                          }`}
                        >
                          {tpl.partsCount}p
                        </span>
                      </div>
                      <div
                        className={`text-[10px] mt-0.5 truncate ${
                          active ? 'text-zinc-300 dark:text-zinc-600' : 'text-zinc-500'
                        }`}
                      >
                        {tpl.tag}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {galleryTab === 'single' && (
              <div className="flex flex-wrap gap-1.5">
                {SCULTA_SINGLE_PRESETS.map((preset) => {
                  const active = selectedId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => loadTemplate(preset)}
                      className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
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
            )}

            {galleryTab === 'saved' && (
              <div className="space-y-1.5 max-h-[140px] overflow-y-auto pr-0.5">
                {savedModels.length === 0 ? (
                  <div className="text-xs text-zinc-500 py-3 text-center">
                    No saved models yet. Click <strong>Save</strong> above to keep custom scripts locally.
                  </div>
                ) : (
                  savedModels.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedId(m.id);
                          setSelectedLabel(m.name);
                          setCode(m.code);
                          setSceneMode(m.scene);
                          void runSculta(m.code, { scene: m.scene });
                        }}
                        className="flex-1 min-w-0 text-left"
                      >
                        <div className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">
                          {m.name}
                        </div>
                        <div className="text-[10px] text-zinc-500">
                          {m.scene ? 'Multi-part scene' : 'Single part'}
                        </div>
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete saved model ${m.name}`}
                        onClick={() => onDeleteModel(m.id)}
                        className="p-1 text-zinc-400 hover:text-red-600 rounded"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}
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
              className="flex-1 min-h-[160px] w-full p-4 bg-zinc-50 dark:bg-[#090B10] text-xs font-mono text-zinc-900 dark:text-zinc-100 leading-relaxed focus:outline-none resize-none"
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
          {summaryStats && result && (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              <div className="p-4 rounded-2xl bg-white dark:bg-[#11141B] border border-zinc-200/85 dark:border-zinc-800/85 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 inline-flex items-center gap-1.5 whitespace-nowrap">
                    <CheckCircle2
                      className={`w-4 h-4 shrink-0 ${
                        summaryStats.allWatertight ? 'text-emerald-600' : 'text-amber-500'
                      }`}
                    />
                    {summaryStats.allWatertight ? 'Watertight Manifold' : 'Check Manifold'}
                    {summaryStats.partsCount > 1 && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-mono text-zinc-500 ml-1 whitespace-nowrap">
                        <Layers className="w-3 h-3 shrink-0" />
                        {summaryStats.partsCount} parts
                      </span>
                    )}
                  </span>
                  <span className="text-[11px] font-mono text-zinc-500">
                    {result.observation.elapsed_ms.toFixed(1)} ms
                  </span>
                </div>
                <dl className="grid grid-cols-3 gap-2 text-xs">
                  {[
                    ['Vertices', summaryStats.totalVerts.toLocaleString()],
                    ['Faces', summaryStats.totalFaces.toLocaleString()],
                    ['Triangles', summaryStats.totalTris.toLocaleString()],
                    ['Volume', summaryStats.totalVolume.toFixed(1)],
                    ['Parts', String(summaryStats.partsCount)],
                    [
                      'Primary Size',
                      `${summaryStats.primarySize[0].toFixed(0)}×${summaryStats.primarySize[1].toFixed(0)}×${summaryStats.primarySize[2].toFixed(0)}`,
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
                <div className="text-[11px] text-zinc-500 font-mono truncate">
                  {summaryStats.partsCount > 1
                    ? `Parts: ${summaryStats.partNames.join(', ')}`
                    : `Tags: ${Object.entries(summaryStats.tags)
                        .map(([k, v]) => `${k}(${v})`)
                        .join(' · ')}`}
                </div>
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
