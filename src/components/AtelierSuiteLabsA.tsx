import React, { useMemo, useState } from 'react';
import { Download, Play, Plus, RotateCcw, ShieldCheck, Trash2 } from 'lucide-react';
import type { MemoryNote } from '../types/agent';
import type { ChatToolId } from '../utils/chatTools';
import { CHAT_TOOLS } from '../utils/chatTools';
import type { SuiteStateData } from '../utils/suiteStorage';
import { downloadTextFile } from '../utils/suiteStorage';
import {
  CAD_MATERIALS,
  buildMemoryWikiMarkdown,
  computeCadBomEstimate,
  computeContrastRatio,
  estimateTokensAndLatency,
  extractScultaParams,
  findMemoryOverlaps,
  jsonToTypeScriptAndZod,
  parseOpenApiEndpoints,
  redactPii,
  reviewFlashcard,
  scanSecrets,
  testRegexSafe,
  updateScultaParam,
  type CadMaterialId,
} from '../utils/suiteEnginesA';
import { measureStorageUsage } from '../utils/suiteEnginesB';

export interface SuiteLabSharedProps {
  suiteState: SuiteStateData;
  onUpdateSuiteState: (updater: (prev: SuiteStateData) => SuiteStateData) => void;
  memoryNotes: MemoryNote[];
  onRunInChat: (prompt: string, tools: ChatToolId[], browserUrl?: string) => void;
  onOpenScultaCode?: (code: string) => void;
  compact?: boolean;
}

const inputCls =
  'w-full px-2.5 py-1.5 text-xs rounded-lg border border-hairline bg-panel text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-[#2554E8]/25 focus:border-[#2554E8]';
const btnPrimary =
  'inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#14161A] dark:bg-[#F2F4F8] text-white dark:text-[#0A0C10] hover:opacity-90 transition-opacity whitespace-nowrap';
const btnSubtle =
  'inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-hairline bg-panel text-ink-secondary hover:text-ink hover:border-strong transition-colors whitespace-nowrap';

export function LabGroup1({ suiteState, onUpdateSuiteState, onRunInChat, compact = false }: SuiteLabSharedProps) {
  const [presetName, setPresetName] = useState('');
  const [presetTools, setPresetTools] = useState<ChatToolId[]>(['browser', 'swarm']);
  const [watchLabel, setWatchLabel] = useState('');
  const [watchUrl, setWatchUrl] = useState('');
  const [tokenText, setTokenText] = useState(
    'Compare two public docs, summarize the top differences, and propose a crisp implementation plan.'
  );

  const tokenStats = useMemo(() => estimateTokensAndLatency(tokenText), [tokenText]);

  const togglePresetTool = (id: ChatToolId) =>
    setPresetTools((prev) => (prev.includes(id) ? prev.filter((t) => t !== id) : [...prev, id]));

  const addPreset = () => {
    const clean = presetName.trim();
    if (!clean || presetTools.length === 0) return;
    onUpdateSuiteState((prev) => ({
      ...prev,
      presets: [
        { id: `preset-${Date.now()}`, name: clean.slice(0, 36), tools: presetTools },
        ...prev.presets,
      ],
    }));
    setPresetName('');
  };

  const addWatch = () => {
    const url = watchUrl.trim();
    if (!/^https?:\/\//i.test(url)) return;
    onUpdateSuiteState((prev) => ({
      ...prev,
      watchlist: [
        {
          id: `wl-${Date.now()}`,
          label: (watchLabel.trim() || new URL(url).hostname).slice(0, 48),
          url,
        },
        ...prev.watchlist,
      ],
    }));
    setWatchLabel('');
    setWatchUrl('');
  };

  return (
    <div className={`grid grid-cols-1 ${compact ? '' : 'lg:grid-cols-3'} gap-4`}>
      <section className="p-4 rounded-xl border border-hairline bg-panel space-y-3">
        <div className="text-xs font-semibold text-ink">Tool Combo Presets (#6)</div>
        <div className="flex gap-2">
          <input
            aria-label="New preset name"
            value={presetName}
            onChange={(e) => setPresetName(e.target.value)}
            placeholder="Preset name (e.g. Deep Brief)"
            className={inputCls}
          />
          <button type="button" onClick={addPreset} className={btnPrimary}>
            <Plus className="w-3.5 h-3.5" />
            Save
          </button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {CHAT_TOOLS.map((t) => {
            const on = presetTools.includes(t.id);
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => togglePresetTool(t.id)}
                className={`px-2 py-1 text-[11px] font-medium rounded-md border transition-colors ${
                  on
                    ? 'border-[#2554E8] dark:border-[#5687FF] bg-[#2554E8]/10 text-[#2554E8] dark:text-[#7DA4FF]'
                    : 'border-hairline text-ink-secondary hover:text-ink'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
        <div className="divide-y divide-[#E4E1D9] dark:divide-[#212734]">
          {suiteState.presets.map((p) => (
            <div key={p.id} className="py-2 flex items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <div className="font-medium text-ink truncate">{p.name}</div>
                <div className="text-[11px] text-ink-muted truncate">{p.tools.join(' + ')}</div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => onRunInChat(`Use the "${p.name}" workflow on my next goal.`, p.tools)}
                  className={btnSubtle}
                  aria-label={`Apply preset ${p.name}`}
                >
                  <Play className="w-3 h-3" />
                  Use
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSuiteState((prev) => ({
                      ...prev,
                      presets: prev.presets.filter((item) => item.id !== p.id),
                    }))
                  }
                  aria-label={`Delete preset ${p.name}`}
                  className="p-1.5 text-ink-muted hover:text-red-600"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="p-4 rounded-xl border border-hairline bg-panel space-y-3">
        <div className="text-xs font-semibold text-ink">URL Watchlist (#13)</div>
        <div className="space-y-2">
          <input
            aria-label="Watchlist site label"
            value={watchLabel}
            onChange={(e) => setWatchLabel(e.target.value)}
            placeholder="Label (optional)"
            className={inputCls}
          />
          <div className="flex gap-2">
            <input
              aria-label="Watchlist HTTPS URL"
              value={watchUrl}
              onChange={(e) => setWatchUrl(e.target.value)}
              placeholder="https://example.com/docs"
              className={inputCls}
            />
            <button type="button" onClick={addWatch} className={btnPrimary}>
              Add
            </button>
          </div>
        </div>
        <div className="divide-y divide-[#E4E1D9] dark:divide-[#212734]">
          {suiteState.watchlist.map((w) => (
            <div key={w.id} className="py-2 flex items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <div className="font-medium text-ink truncate">{w.label}</div>
                <div className="text-[11px] font-mono text-ink-muted truncate">{w.url}</div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    onRunInChat(`Read ${w.url} and summarize what is notable right now.`, ['browser'], w.url)
                  }
                  className={btnSubtle}
                >
                  Read
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSuiteState((prev) => ({
                      ...prev,
                      watchlist: prev.watchlist.filter((item) => item.id !== w.id),
                    }))
                  }
                  aria-label={`Remove ${w.label} from watchlist`}
                  className="p-1.5 text-ink-muted hover:text-red-600"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="p-4 rounded-xl border border-hairline bg-panel space-y-3">
        <div className="text-xs font-semibold text-ink">Token & Latency Estimator (#9)</div>
        <textarea
          rows={5}
          aria-label="Prompt text for token estimate"
          value={tokenText}
          onChange={(e) => setTokenText(e.target.value)}
          className={`${inputCls} resize-none`}
        />
        <div className="grid grid-cols-2 gap-2 pt-1 text-xs tabular-nums">
          <div>
            <div className="text-[11px] text-ink-muted">Estimated tokens</div>
            <div className="font-mono font-semibold text-ink">{tokenStats.tokens.toLocaleString()}</div>
          </div>
          <div>
            <div className="text-[11px] text-ink-muted">Words / chars</div>
            <div className="font-mono font-semibold text-ink">
              {tokenStats.words} · {tokenStats.chars}
            </div>
          </div>
          <div className="col-span-2 pt-1 border-t border-hairline flex items-center justify-between text-[11px] text-ink-secondary">
            <span>Est. first-pass latency</span>
            <span className="font-mono text-ink">~{tokenStats.estSeconds}s</span>
          </div>
        </div>
      </section>
    </div>
  );
}

const DEFAULT_PARAM_SCRIPT = `units("mm")
width = 80
depth = 50
height = 24
wall = 3
base = box(width, depth, height) | bevel(2) | mat("anodized", color=(0.18,0.22,0.28), metallic=0.8, roughness=0.35)`;

export function LabGroup2({
  suiteState,
  onUpdateSuiteState,
  onRunInChat,
  onOpenScultaCode,
  compact = false,
}: SuiteLabSharedProps) {
  const [script, setScript] = useState(DEFAULT_PARAM_SCRIPT);
  const [dims, setDims] = useState({ x: 80, y: 50, z: 24, fill: 0.35 });
  const [materialId, setMaterialId] = useState<CadMaterialId>('pla');
  const [roleName, setRoleName] = useState('');
  const [roleDiv, setRoleDiv] = useState('Engineering');
  const [roleInst, setRoleInst] = useState('');

  const params = useMemo(() => extractScultaParams(script), [script]);
  const bom = useMemo(
    () =>
      computeCadBomEstimate({
        xMm: dims.x,
        yMm: dims.y,
        zMm: dims.z,
        fillFraction: dims.fill,
        materialId,
      }),
    [dims, materialId]
  );

  const addRole = () => {
    if (!roleName.trim() || !roleInst.trim()) return;
    onUpdateSuiteState((prev) => ({
      ...prev,
      customRoles: [
        {
          id: `role-${Date.now()}`,
          name: roleName.trim().slice(0, 40),
          division: roleDiv.trim() || 'Specialist',
          instruction: roleInst.trim().slice(0, 240),
        },
        ...prev.customRoles,
      ],
    }));
    setRoleName('');
    setRoleInst('');
  };

  return (
    <div className={`grid grid-cols-1 ${compact ? '' : 'lg:grid-cols-3'} gap-4`}>
      <section className="p-4 rounded-xl border border-hairline bg-panel space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-semibold text-ink">Parametric CAD Sliders (#22)</div>
          {onOpenScultaCode && (
            <button type="button" onClick={() => onOpenScultaCode(script)} className={btnSubtle}>
              Open in 3D
            </button>
          )}
        </div>
        <div className="space-y-2.5">
          {params.slice(0, 6).map((p) => (
            <label key={p.name} className="block space-y-1 text-[11px]">
              <div className="flex justify-between text-ink-secondary">
                <span className="font-mono">{p.name}</span>
                <span className="font-mono tabular-nums text-ink">{p.value} mm</span>
              </div>
              <input
                type="range"
                min={Math.max(1, Math.floor(p.value * 0.25))}
                max={Math.max(20, Math.ceil(p.value * 2.5))}
                step={0.5}
                value={p.value}
                onChange={(e) => setScript((cur) => updateScultaParam(cur, p.name, Number(e.target.value)))}
                className="w-full accent-[#2554E8]"
              />
            </label>
          ))}
        </div>
        <textarea
          rows={4}
          aria-label="Sculta parametric script"
          value={script}
          onChange={(e) => setScript(e.target.value)}
          className={`${inputCls} font-mono text-[11px]`}
        />
      </section>

      <section className="p-4 rounded-xl border border-hairline bg-panel space-y-3">
        <div className="text-xs font-semibold text-ink">BOM & Printability Estimator (#26–27)</div>
        <div className="grid grid-cols-2 gap-2">
          {(['x', 'y', 'z'] as const).map((axis) => (
            <label key={axis} className="text-[11px] text-ink-secondary space-y-1">
              <span>{axis.toUpperCase()} (mm)</span>
              <input
                type="number"
                min={1}
                value={dims[axis]}
                onChange={(e) => setDims((d) => ({ ...d, [axis]: Number(e.target.value) || 1 }))}
                className={inputCls}
              />
            </label>
          ))}
          <label className="text-[11px] text-ink-secondary space-y-1">
            <span>Fill / solid ratio</span>
            <input
              type="number"
              min={0.05}
              max={1}
              step={0.05}
              value={dims.fill}
              onChange={(e) => setDims((d) => ({ ...d, fill: Number(e.target.value) || 0.25 }))}
              className={inputCls}
            />
          </label>
        </div>
        <select
          aria-label="Material selection"
          value={materialId}
          onChange={(e) => setMaterialId(e.target.value as CadMaterialId)}
          className={inputCls}
        >
          {CAD_MATERIALS.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label} ({m.densityGcm3} g/cm³)
            </option>
          ))}
        </select>
        <div className="pt-2 border-t border-hairline grid grid-cols-2 gap-y-2 text-xs tabular-nums">
          <span className="text-ink-muted">Solid volume</span>
          <span className="font-mono text-right text-ink">{bom.solidCm3} cm³</span>
          <span className="text-ink-muted">Estimated mass</span>
          <span className="font-mono text-right text-ink">{bom.massGrams} g</span>
          <span className="text-ink-muted">Material cost</span>
          <span className="font-mono text-right text-ink">${bom.estMaterialCostUsd}</span>
          <span className="text-ink-muted">FDM print time</span>
          <span className="font-mono text-right text-ink">~{bom.estPrintMinutes} min</span>
        </div>
      </section>

      <section className="p-4 rounded-xl border border-hairline bg-panel space-y-3">
        <div className="text-xs font-semibold text-ink">Custom Swarm Roles (#32)</div>
        <div className="grid grid-cols-2 gap-2">
          <input
            aria-label="Role name"
            value={roleName}
            onChange={(e) => setRoleName(e.target.value)}
            placeholder="Role name"
            className={inputCls}
          />
          <input
            aria-label="Role division"
            value={roleDiv}
            onChange={(e) => setRoleDiv(e.target.value)}
            placeholder="Division"
            className={inputCls}
          />
        </div>
        <div className="flex gap-2">
          <input
            aria-label="Role instruction"
            value={roleInst}
            onChange={(e) => setRoleInst(e.target.value)}
            placeholder="Focused instructions..."
            className={inputCls}
          />
          <button type="button" onClick={addRole} className={btnPrimary}>
            Add
          </button>
        </div>
        <div className="divide-y divide-[#E4E1D9] dark:divide-[#212734] max-h-40 overflow-y-auto">
          {suiteState.customRoles.map((r) => (
            <div key={r.id} className="py-2 flex items-start justify-between gap-2 text-xs">
              <div className="min-w-0">
                <div className="font-medium text-ink">
                  {r.name} <span className="text-ink-muted font-normal">· {r.division}</span>
                </div>
                <p className="text-[11px] text-ink-secondary line-clamp-2">{r.instruction}</p>
              </div>
              <button
                type="button"
                onClick={() => onRunInChat(`Act as ${r.name} (${r.division}): ${r.instruction}`, ['swarm'])}
                className={btnSubtle}
              >
                Run
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export function LabGroup3({ compact = false }: { compact?: boolean } = {}) {
  const [jsonInput, setJsonInput] = useState('{\n  "id": 101,\n  "name": "CubeSat Frame",\n  "watertight": true,\n  "massGrams": 184.5\n}');
  const [schemaMode, setSchemaMode] = useState<'ts' | 'zod'>('ts');
  const [rxPattern, setRxPattern] = useState('\\b[A-Z][a-z]+\\b');
  const [rxSample, setRxSample] = useState('Atelier builds clean Sculta CAD and Swarm workflows.');
  const [fg, setFg] = useState('#14161A');
  const [bg, setBg] = useState('#F5F4F0');

  const schemaOut = useMemo(() => jsonToTypeScriptAndZod(jsonInput, 'ModelSpec'), [jsonInput]);
  const rxOut = useMemo(() => testRegexSafe(rxPattern, 'g', rxSample), [rxPattern, rxSample]);
  const contrast = useMemo(() => computeContrastRatio(fg, bg), [fg, bg]);

  return (
    <div className={`grid grid-cols-1 ${compact ? '' : 'lg:grid-cols-3'} gap-4`}>
      <section className="p-4 rounded-xl border border-hairline bg-panel space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-semibold text-ink">JSON → TypeScript & Zod (#44)</div>
          <div className="inline-flex rounded-md border border-hairline p-0.5 bg-subtle">
            {(['ts', 'zod'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setSchemaMode(m)}
                className={`px-2 py-0.5 text-[10px] font-medium rounded ${
                  schemaMode === m ? 'bg-panel text-ink shadow-2xs' : 'text-ink-muted'
                }`}
              >
                {m.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
        <textarea
          rows={4}
          aria-label="Sample JSON payload"
          value={jsonInput}
          onChange={(e) => setJsonInput(e.target.value)}
          className={`${inputCls} font-mono text-[11px]`}
        />
        <pre className="p-2.5 rounded-lg bg-subtle border border-hairline font-mono text-[10px] text-ink overflow-x-auto max-h-36">
          {schemaOut.ok ? (schemaMode === 'ts' ? schemaOut.ts : schemaOut.zod) : schemaOut.error}
        </pre>
      </section>

      <section className="p-4 rounded-xl border border-hairline bg-panel space-y-2.5">
        <div className="text-xs font-semibold text-ink">Safe Regex Tester (#44)</div>
        <input
          aria-label="Regex pattern"
          value={rxPattern}
          onChange={(e) => setRxPattern(e.target.value)}
          className={`${inputCls} font-mono`}
        />
        <textarea
          rows={3}
          aria-label="Regex sample text"
          value={rxSample}
          onChange={(e) => setRxSample(e.target.value)}
          className={inputCls}
        />
        <div className="text-[11px] text-ink-secondary">
          {rxOut.ok
            ? `${rxOut.matches.length} match${rxOut.matches.length === 1 ? '' : 'es'}: ${rxOut.matches
                .map((m) => m.match)
                .join(', ') || 'none'}`
            : rxOut.error}
        </div>
      </section>

      <section className="p-4 rounded-xl border border-hairline bg-panel space-y-3">
        <div className="text-xs font-semibold text-ink">WCAG Contrast Checker (#59)</div>
        <div className="grid grid-cols-2 gap-2">
          <label className="text-[11px] text-ink-secondary space-y-1">
            <span>Foreground</span>
            <input type="text" value={fg} onChange={(e) => setFg(e.target.value)} className={`${inputCls} font-mono`} />
          </label>
          <label className="text-[11px] text-ink-secondary space-y-1">
            <span>Background</span>
            <input type="text" value={bg} onChange={(e) => setBg(e.target.value)} className={`${inputCls} font-mono`} />
          </label>
        </div>
        <div
          className="p-3 rounded-lg border border-hairline text-xs font-medium text-center"
          style={{ color: fg, backgroundColor: bg }}
        >
          Sample crisp typography AaBbCc 123
        </div>
        {contrast ? (
          <div className="text-[11px] text-ink-secondary flex flex-wrap gap-x-3 gap-y-1 tabular-nums">
            <span className="font-mono font-semibold text-ink">{contrast.ratio}:1</span>
            <span>AA Normal: {contrast.aaNormal ? 'Pass' : 'Fail'}</span>
            <span>AA Large: {contrast.aaLarge ? 'Pass' : 'Fail'}</span>
            <span>AAA: {contrast.aaaNormal ? 'Pass' : 'Fail'}</span>
          </div>
        ) : (
          <div className="text-[11px] text-red-600">Enter valid hex colors like #14161A.</div>
        )}
      </section>
    </div>
  );
}

const SAMPLE_OPENAPI = `{
  "info": { "title": "Public Catalog API" },
  "paths": {
    "/items": { "get": { "summary": "List catalog items" }, "post": { "summary": "Create item" } },
    "/items/{id}": { "get": { "summary": "Fetch single item" }, "delete": { "summary": "Delete item" } }
  }
}`;

export function LabGroup4({ suiteState, onUpdateSuiteState, memoryNotes, compact = false }: SuiteLabSharedProps) {
  const [specRaw, setSpecRaw] = useState(SAMPLE_OPENAPI);
  const [revealed, setRevealed] = useState(false);
  const [cardIndex, setCardIndex] = useState(0);
  const [newFront, setNewFront] = useState('');
  const [newBack, setNewBack] = useState('');

  const parsedSpec = useMemo(() => parseOpenApiEndpoints(specRaw), [specRaw]);
  const overlaps = useMemo(() => findMemoryOverlaps(memoryNotes), [memoryNotes]);
  const activeCard = suiteState.flashcards[cardIndex % Math.max(1, suiteState.flashcards.length)];

  const addCard = () => {
    if (!newFront.trim() || !newBack.trim()) return;
    onUpdateSuiteState((prev) => ({
      ...prev,
      flashcards: [
        {
          id: `fc-${Date.now()}`,
          front: newFront.trim(),
          back: newBack.trim(),
          intervalDays: 1,
          ease: 2.5,
          reps: 0,
          dueAt: new Date().toISOString(),
        },
        ...prev.flashcards,
      ],
    }));
    setNewFront('');
    setNewBack('');
  };

  const gradeCard = (quality: 'again' | 'good' | 'easy') => {
    if (!activeCard) return;
    onUpdateSuiteState((prev) => ({
      ...prev,
      flashcards: prev.flashcards.map((c) => (c.id === activeCard.id ? reviewFlashcard(c, quality) : c)),
    }));
    setRevealed(false);
    setCardIndex((i) => i + 1);
  };

  return (
    <div className={`grid grid-cols-1 ${compact ? '' : 'lg:grid-cols-3'} gap-4`}>
      <section className="p-4 rounded-xl border border-hairline bg-panel space-y-2.5">
        <div className="text-xs font-semibold text-ink">OpenAPI Endpoint Parser (#61)</div>
        <textarea
          rows={4}
          aria-label="OpenAPI JSON spec"
          value={specRaw}
          onChange={(e) => setSpecRaw(e.target.value)}
          className={`${inputCls} font-mono text-[10px]`}
        />
        {parsedSpec.ok ? (
          <div className="divide-y divide-[#E4E1D9] dark:divide-[#212734] text-[11px] max-h-32 overflow-y-auto">
            {parsedSpec.endpoints.map((ep, i) => (
              <div key={`${ep.method}-${ep.path}-${i}`} className="py-1.5 flex items-center justify-between gap-2">
                <span className="font-mono text-ink truncate">
                  {ep.method} {ep.path}
                </span>
                <span className={ep.safeReadOnly ? 'text-emerald-700 dark:text-emerald-400 shrink-0' : 'text-amber-700 dark:text-amber-400 shrink-0'}>
                  {ep.safeReadOnly ? 'Read-safe' : 'Confirm write'}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-[11px] text-red-600">{parsedSpec.error}</div>
        )}
      </section>

      <section className="p-4 rounded-xl border border-hairline bg-panel space-y-3">
        <div className="text-xs font-semibold text-ink">SM-2 Flashcards (#78)</div>
        {activeCard && (
          <div className="p-3 rounded-lg bg-subtle border border-hairline space-y-2">
            <div className="text-xs font-medium text-ink">{activeCard.front}</div>
            {revealed ? (
              <p className="text-[11px] text-ink-secondary">{activeCard.back}</p>
            ) : (
              <button type="button" onClick={() => setRevealed(true)} className={btnSubtle}>
                Show answer
              </button>
            )}
            {revealed && (
              <div className="flex gap-1.5 pt-1">
                {(['again', 'good', 'easy'] as const).map((q) => (
                  <button key={q} type="button" onClick={() => gradeCard(q)} className={btnSubtle}>
                    {q === 'again' ? 'Again' : q === 'good' ? 'Good' : 'Easy'}
                  </button>
                ))}
              </div>
            )}
            <div className="text-[10px] font-mono text-ink-muted">
              Next interval: {activeCard.intervalDays}d · Ease {activeCard.ease}
            </div>
          </div>
        )}
        <div className="grid grid-cols-1 gap-1.5">
          <input
            aria-label="New flashcard front"
            value={newFront}
            onChange={(e) => setNewFront(e.target.value)}
            placeholder="Question..."
            className={inputCls}
          />
          <div className="flex gap-2">
            <input
              aria-label="New flashcard back"
              value={newBack}
              onChange={(e) => setNewBack(e.target.value)}
              placeholder="Answer..."
              className={inputCls}
            />
            <button type="button" onClick={addCard} className={btnPrimary}>
              Add
            </button>
          </div>
        </div>
      </section>

      <section className="p-4 rounded-xl border border-hairline bg-panel space-y-3">
        <div className="text-xs font-semibold text-ink">Memory Wiki & Overlap Check (#74, #80)</div>
        <div className="text-xs text-ink-secondary space-y-1">
          <div>{memoryNotes.length} saved memory notes</div>
          <div>
            {overlaps.length === 0
              ? 'No overlapping duplicate notes detected.'
              : `${overlaps.length} possible overlapping note pair${overlaps.length === 1 ? '' : 's'} found.`}
          </div>
        </div>
        <button
          type="button"
          onClick={() => downloadTextFile(buildMemoryWikiMarkdown(memoryNotes), 'atelier-memory-wiki.md', 'text/markdown;charset=utf-8')}
          className={btnPrimary}
        >
          <Download className="w-3.5 h-3.5" />
          Export Markdown Wiki
        </button>
      </section>
    </div>
  );
}

export function LabGroup5({ compact = false }: { compact?: boolean } = {}) {
  const [sample, setSample] = useState(
    'Contact alice@example.com or (555) 123-4567 about SSN 123-45-6789.'
  );
  const [refreshTick, setRefreshTick] = useState(0);

  const pii = useMemo(() => redactPii(sample), [sample]);
  const secrets = useMemo(() => scanSecrets(sample), [sample]);
  const storage = useMemo(() => measureStorageUsage(), [refreshTick]);

  return (
    <div className={`grid grid-cols-1 ${compact ? '' : 'lg:grid-cols-2'} gap-4`}>
      <section className="p-4 rounded-xl border border-hairline bg-panel space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-semibold text-ink flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#2554E8] dark:text-[#5687FF]" />
            PII Redactor & Secret Scan (#84, #88)
          </div>
          <span className="text-[11px] font-mono text-ink-muted">{pii.count} masked</span>
        </div>
        <textarea
          rows={4}
          aria-label="Draft text to scan and redact"
          value={sample}
          onChange={(e) => setSample(e.target.value)}
          className={inputCls}
        />
        <div className="p-2.5 rounded-lg bg-subtle border border-hairline text-xs font-mono text-ink whitespace-pre-wrap">
          {pii.redacted}
        </div>
        <div className="text-[11px] text-ink-secondary">
          {secrets.length === 0 ? 'Secret scan: clean (no key patterns found).' : `Flagged: ${secrets.join(' · ')}`}
        </div>
      </section>

      <section className="p-4 rounded-xl border border-hairline bg-panel space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-semibold text-ink">LocalStorage Health Gauge (#99)</div>
          <button type="button" onClick={() => setRefreshTick((t) => t + 1)} className={btnSubtle}>
            <RotateCcw className="w-3 h-3" />
            Refresh
          </button>
        </div>
        <div className="text-xs font-mono tabular-nums text-ink">
          {(storage.totalBytes / 1024).toFixed(1)} KB used across {storage.entries.length} keys (typical browser limit ~5,120 KB)
        </div>
        <div className="h-2 w-full rounded-full bg-subtle overflow-hidden">
          <div
            className="h-full bg-[#2554E8] dark:bg-[#5687FF]"
            style={{ width: `${Math.min(100, (storage.totalBytes / (5 * 1024 * 1024)) * 100)}%` }}
          />
        </div>
        <div className="divide-y divide-[#E4E1D9] dark:divide-[#212734] max-h-36 overflow-y-auto text-[11px]">
          {storage.entries.slice(0, 8).map((entry) => (
            <div key={entry.key} className="py-1.5 flex items-center justify-between gap-2">
              <span className="font-mono text-ink-secondary truncate">{entry.key}</span>
              <span className="font-mono tabular-nums text-ink shrink-0">
                {(entry.bytes / 1024).toFixed(1)} KB
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
