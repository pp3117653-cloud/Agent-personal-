import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Pause, Play, Plus, RotateCcw, Trash2, Upload, Volume2 } from 'lucide-react';
import type { ChatToolId } from '../utils/chatTools';
import { CHAT_TOOLS } from '../utils/chatTools';
import type { KanbanColumn } from '../utils/suiteStorage';
import {
  buildAtelierBundle,
  downloadTextFile,
  verifyAtelierBundle,
} from '../utils/suiteStorage';
import {
  FASTENER_SPECS,
  UNIT_GROUPS,
  allocateBudget,
  analyzeCsvData,
  analyzeReadability,
  buildSrtCaptions,
  computeGearPair,
  computeInvoiceTotals,
  convertUnit,
  formatCitation,
  runMonteCarlo,
  scaleRecipeText,
  scanContractClauses,
  type UnitCategoryId,
} from '../utils/suiteEnginesB';
import type { SuiteLabSharedProps } from './AtelierSuiteLabsA';

const inputCls =
  'w-full px-2.5 py-1.5 text-xs rounded-lg border border-hairline bg-panel text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-[#2554E8]/25 focus:border-[#2554E8]';
const btnPrimary =
  'inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#14161A] dark:bg-[#F2F4F8] text-white dark:text-[#0A0C10] hover:opacity-90 transition-opacity whitespace-nowrap';
const btnSubtle =
  'inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-hairline bg-panel text-ink-secondary hover:text-ink hover:border-strong transition-colors whitespace-nowrap';

export function LabGroup6({ onOpenScultaCode, compact = false }: SuiteLabSharedProps) {
  const [teethA, setTeethA] = useState(12);
  const [teethB, setTeethB] = useState(36);
  const [modMm, setModMm] = useState(2);
  const [csv, setCsv] = useState(
    'month,revenue\n1,1200\n2,1350\n3,1490\n4,1620\n4,1620\n5,1810\n6,4100'
  );

  const gear = useMemo(() => computeGearPair(teethA, teethB, modMm, 8), [teethA, teethB, modMm]);
  const stats = useMemo(() => analyzeCsvData(csv), [csv]);

  return (
    <div className={`grid grid-cols-1 ${compact ? '' : 'lg:grid-cols-3'} gap-4`}>
      <section className="p-4 rounded-xl border border-hairline bg-panel space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-semibold text-ink">Gear Ratio & Sculta (#106)</div>
          {onOpenScultaCode && (
            <button type="button" onClick={() => onOpenScultaCode(gear.scultaScript)} className={btnSubtle}>
              Build in 3D
            </button>
          )}
        </div>
        <div className="grid grid-cols-3 gap-2">
          <label className="text-[11px] text-ink-secondary space-y-1">
            <span>Teeth A</span>
            <input type="number" min={6} value={teethA} onChange={(e) => setTeethA(Number(e.target.value) || 6)} className={inputCls} />
          </label>
          <label className="text-[11px] text-ink-secondary space-y-1">
            <span>Teeth B</span>
            <input type="number" min={6} value={teethB} onChange={(e) => setTeethB(Number(e.target.value) || 6)} className={inputCls} />
          </label>
          <label className="text-[11px] text-ink-secondary space-y-1">
            <span>Module</span>
            <input type="number" min={0.5} step={0.5} value={modMm} onChange={(e) => setModMm(Number(e.target.value) || 1)} className={inputCls} />
          </label>
        </div>
        <div className="text-[11px] text-ink-secondary space-y-1 tabular-nums">
          <div>Ratio: <strong className="font-mono text-ink">{gear.ratio}:1</strong> · Center dist: <strong className="font-mono text-ink">{gear.centerDistanceMm} mm</strong></div>
          <div>Pitch diameters: <span className="font-mono text-ink">{gear.pitchDiaA} mm / {gear.pitchDiaB} mm</span></div>
        </div>
      </section>

      <section className="p-4 rounded-xl border border-hairline bg-panel space-y-2.5">
        <div className="text-xs font-semibold text-ink">Fastener Reference (#102)</div>
        <div className="overflow-x-auto">
          <table className="w-full text-[11px] tabular-nums">
            <thead>
              <tr className="text-left text-ink-muted border-b border-hairline">
                <th className="py-1 font-medium">Size</th>
                <th className="py-1 font-medium">Pitch</th>
                <th className="py-1 font-medium">Clear</th>
                <th className="py-1 font-medium">Tap</th>
                <th className="py-1 font-medium">Insert</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E1D9] dark:divide-[#212734]">
              {FASTENER_SPECS.map((f) => (
                <tr key={f.size}>
                  <td className="py-1 font-mono font-semibold text-ink">{f.size}</td>
                  <td className="py-1 font-mono text-ink-secondary">{f.pitchMm}</td>
                  <td className="py-1 font-mono text-ink-secondary">{f.clearanceMm}</td>
                  <td className="py-1 font-mono text-ink-secondary">{f.tapDrillMm}</td>
                  <td className="py-1 font-mono text-ink-secondary">{f.heatInsertMm}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="p-4 rounded-xl border border-hairline bg-panel space-y-2.5">
        <div className="text-xs font-semibold text-ink">CSV Outliers & Forecast (#111, #114)</div>
        <textarea rows={4} aria-label="CSV input" value={csv} onChange={(e) => setCsv(e.target.value)} className={`${inputCls} font-mono text-[10px]`} />
        <div className="text-[11px] text-ink-secondary space-y-1 tabular-nums">
          <div>
            Rows: <span className="font-mono text-ink">{stats.rowCount}</span> · Duplicates: <span className="font-mono text-ink">{stats.duplicateRows}</span> · Outliers: <span className="font-mono text-ink">{stats.outliers.length ? stats.outliers.join(', ') : 'none'}</span>
          </div>
          <div>
            Mean: <span className="font-mono text-ink">{stats.mean}</span> · Median: <span className="font-mono text-ink">{stats.median}</span> · SD: <span className="font-mono text-ink">{stats.stdDev}</span>
          </div>
          <div>
            Next 3 forecast: <span className="font-mono text-ink">{stats.forecastNext3.join(' → ')}</span>
          </div>
        </div>
      </section>
    </div>
  );
}

export function LabGroup7({ compact = false }: { compact?: boolean } = {}) {
  const [text, setText] = useState(
    'Clear engineering prose helps every teammate act quickly. Short sentences improve comprehension.'
  );
  const [style, setStyle] = useState<'apa' | 'mla' | 'ieee' | 'bibtex'>('apa');
  const [author, setAuthor] = useState('Ada Lovelace');
  const [title, setTitle] = useState('Sketch of the Analytical Engine');
  const [year, setYear] = useState('1843');
  const [srtInput, setSrtInput] = useState('Welcome to Atelier Agent.\nEvery tool runs together inside Chat.');

  const readability = useMemo(() => analyzeReadability(text), [text]);
  const citation = useMemo(() => formatCitation(style, { author, title, year, url: '' }), [style, author, title, year]);
  const srtOut = useMemo(() => buildSrtCaptions(srtInput, 3), [srtInput]);

  const playChime = () => {
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctx();
      [523.25, 659.25, 783.99].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        const start = ctx.currentTime + idx * 0.08;
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.exponentialRampToValueAtTime(0.09, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.35);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.36);
      });
    } catch {
      // audio context blocked or unavailable
    }
  };

  return (
    <div className={`grid grid-cols-1 ${compact ? '' : 'lg:grid-cols-3'} gap-4`}>
      <section className="p-4 rounded-xl border border-hairline bg-panel space-y-2.5">
        <div className="text-xs font-semibold text-ink">Readability Analyzer (#130)</div>
        <textarea rows={4} aria-label="Text for readability analysis" value={text} onChange={(e) => setText(e.target.value)} className={inputCls} />
        <div className="text-[11px] text-ink-secondary tabular-nums">
          Grade <strong className="font-mono text-ink">{readability.gradeLevel}</strong> ({readability.label}) · {readability.words} words · ~{readability.readingSeconds}s read
        </div>
        <button type="button" onClick={playChime} className={btnSubtle}>
          <Volume2 className="w-3.5 h-3.5" />
          Preview Web Audio Chime (#135)
        </button>
      </section>

      <section className="p-4 rounded-xl border border-hairline bg-panel space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-semibold text-ink">Citation Formatter (#124)</div>
          <select aria-label="Citation style" value={style} onChange={(e) => setStyle(e.target.value as typeof style)} className="px-2 py-1 text-[11px] rounded-md border border-hairline bg-panel text-ink">
            <option value="apa">APA</option>
            <option value="mla">MLA</option>
            <option value="ieee">IEEE</option>
            <option value="bibtex">BibTeX</option>
          </select>
        </div>
        <input aria-label="Citation author" value={author} onChange={(e) => setAuthor(e.target.value)} className={inputCls} placeholder="Author" />
        <div className="flex gap-2">
          <input aria-label="Citation title" value={title} onChange={(e) => setTitle(e.target.value)} className={inputCls} placeholder="Title" />
          <input aria-label="Citation year" value={year} onChange={(e) => setYear(e.target.value)} className={`${inputCls} w-20`} placeholder="Year" />
        </div>
        <pre className="p-2.5 rounded-lg bg-subtle border border-hairline text-[10px] font-mono whitespace-pre-wrap text-ink">
          {citation}
        </pre>
      </section>

      <section className="p-4 rounded-xl border border-hairline bg-panel space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-semibold text-ink">SRT Caption Builder (#132)</div>
          <button
            type="button"
            onClick={() => downloadTextFile(srtOut, 'captions.srt', 'text/plain;charset=utf-8')}
            className={btnSubtle}
          >
            <Download className="w-3 h-3" />
            .srt
          </button>
        </div>
        <textarea rows={3} aria-label="Caption script lines" value={srtInput} onChange={(e) => setSrtInput(e.target.value)} className={inputCls} />
        <pre className="p-2.5 rounded-lg bg-subtle border border-hairline text-[10px] font-mono whitespace-pre-wrap text-ink max-h-28 overflow-y-auto">
          {srtOut}
        </pre>
      </section>
    </div>
  );
}

const KANBAN_COLS: Array<{ id: KanbanColumn; label: string }> = [
  { id: 'backlog', label: 'Backlog' },
  { id: 'doing', label: 'Doing' },
  { id: 'review', label: 'Review' },
  { id: 'done', label: 'Done' },
];

export function LabGroup8({ suiteState, onUpdateSuiteState, compact = false }: SuiteLabSharedProps) {
  const [newTask, setNewTask] = useState('');
  const [contractText, setContractText] = useState(
    'This subscription will automatically renew unless cancelled 30 days prior, with binding arbitration.'
  );
  const [discount, setDiscount] = useState(10);
  const [tax, setTax] = useState(8);
  const [macroCmd, setMacroCmd] = useState('/ship');
  const [macroPrompt, setMacroPrompt] = useState('Write concise release notes and a pre-flight QA checklist.');
  const [macroTools, setMacroTools] = useState<ChatToolId[]>(['sandbox']);

  const clauses = useMemo(() => scanContractClauses(contractText), [contractText]);
  const invoice = useMemo(
    () =>
      computeInvoiceTotals(
        [
          { label: 'Design & Architecture', qty: 1, unitPrice: 1200 },
          { label: 'Engineering Sprint', qty: 2, unitPrice: 950 },
        ],
        discount,
        tax
      ),
    [discount, tax]
  );

  const addKanban = () => {
    if (!newTask.trim()) return;
    onUpdateSuiteState((prev) => ({
      ...prev,
      kanban: [{ id: `kb-${Date.now()}`, title: newTask.trim(), column: 'backlog' }, ...prev.kanban],
    }));
    setNewTask('');
  };

  const moveKanban = (id: string, nextCol: KanbanColumn) =>
    onUpdateSuiteState((prev) => ({
      ...prev,
      kanban: prev.kanban.map((item) => (item.id === id ? { ...item, column: nextCol } : item)),
    }));

  const addMacro = () => {
    const clean = macroCmd.trim().startsWith('/') ? macroCmd.trim().toLowerCase() : `/${macroCmd.trim().toLowerCase()}`;
    if (clean.length < 2 || !macroPrompt.trim()) return;
    onUpdateSuiteState((prev) => ({
      ...prev,
      macros: [
        { id: `mac-${Date.now()}`, command: clean, label: clean.slice(1), prompt: macroPrompt.trim(), tools: macroTools },
        ...prev.macros.filter((m) => m.command !== clean),
      ],
    }));
    setMacroCmd('');
  };

  return (
    <div className="space-y-4">
      <section className="p-4 rounded-xl border border-hairline bg-panel space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-semibold text-ink">Persistent Kanban Board (#142)</div>
          <div className="flex gap-2">
            <input aria-label="New Kanban item" value={newTask} onChange={(e) => setNewTask(e.target.value)} placeholder="Add task..." className={`${inputCls} w-52`} />
            <button type="button" onClick={addKanban} className={btnPrimary}>
              <Plus className="w-3.5 h-3.5" />
              Add
            </button>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {KANBAN_COLS.map((col) => {
            const colItems = suiteState.kanban.filter((k) => k.column === col.id);
            return (
              <div key={col.id} className="p-2.5 rounded-lg bg-subtle space-y-2">
                <div className="text-[11px] font-medium text-ink-secondary flex justify-between">
                  <span>{col.label}</span>
                  <span className="font-mono">{colItems.length}</span>
                </div>
                {colItems.map((item) => (
                  <div key={item.id} className="p-2 rounded-md bg-panel border border-hairline space-y-1.5">
                    <div className="text-xs text-ink">{item.title}</div>
                    <div className="flex items-center justify-between gap-1">
                      <select
                        aria-label={`Move ${item.title}`}
                        value={item.column}
                        onChange={(e) => moveKanban(item.id, e.target.value as KanbanColumn)}
                        className="text-[10px] rounded border border-hairline bg-panel text-ink-secondary px-1 py-0.5"
                      >
                        {KANBAN_COLS.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        aria-label={`Delete ${item.title}`}
                        onClick={() =>
                          onUpdateSuiteState((prev) => ({
                            ...prev,
                            kanban: prev.kanban.filter((k) => k.id !== item.id),
                          }))
                        }
                        className="text-ink-muted hover:text-red-600"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </section>

      <div className={`grid grid-cols-1 ${compact ? '' : 'lg:grid-cols-3'} gap-4`}>
        <section className="p-4 rounded-xl border border-hairline bg-panel space-y-2.5">
          <div className="text-xs font-semibold text-ink">Contract Risk Scanner (#144)</div>
          <textarea rows={3} aria-label="Contract clause text" value={contractText} onChange={(e) => setContractText(e.target.value)} className={inputCls} />
          <div className="space-y-1 text-[11px]">
            {clauses.length === 0 ? (
              <div className="text-ink-secondary">No risky clause keywords matched.</div>
            ) : (
              clauses.map((c) => (
                <div key={c.label} className="text-ink-secondary">
                  <strong className="text-ink">{c.label}:</strong> {c.advice}
                </div>
              ))
            )}
          </div>
        </section>

        <section className="p-4 rounded-xl border border-hairline bg-panel space-y-2.5">
          <div className="text-xs font-semibold text-ink">Invoice Calculator (#145)</div>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-[11px] text-ink-secondary space-y-1">
              <span>Discount %</span>
              <input type="number" value={discount} onChange={(e) => setDiscount(Number(e.target.value) || 0)} className={inputCls} />
            </label>
            <label className="text-[11px] text-ink-secondary space-y-1">
              <span>Tax %</span>
              <input type="number" value={tax} onChange={(e) => setTax(Number(e.target.value) || 0)} className={inputCls} />
            </label>
          </div>
          <div className="text-xs tabular-nums space-y-1 pt-1 border-t border-hairline">
            <div className="flex justify-between"><span className="text-ink-muted">Subtotal</span><span className="font-mono text-ink">${invoice.subtotal}</span></div>
            <div className="flex justify-between"><span className="text-ink-muted">Discount / Tax</span><span className="font-mono text-ink">-${invoice.discount} / +${invoice.tax}</span></div>
            <div className="flex justify-between font-semibold"><span className="text-ink">Total</span><span className="font-mono text-ink">${invoice.total}</span></div>
          </div>
        </section>

        <section className="p-4 rounded-xl border border-hairline bg-panel space-y-2.5">
          <div className="text-xs font-semibold text-ink">Custom Slash Macros (#152)</div>
          <div className="flex gap-2">
            <input aria-label="Custom slash command" value={macroCmd} onChange={(e) => setMacroCmd(e.target.value)} placeholder="/ship" className={`${inputCls} w-24 font-mono`} />
            <input aria-label="Macro prompt" value={macroPrompt} onChange={(e) => setMacroPrompt(e.target.value)} placeholder="Prompt template..." className={inputCls} />
            <button type="button" onClick={addMacro} className={btnPrimary}>
              Save
            </button>
          </div>
          <div className="flex flex-wrap gap-1">
            {CHAT_TOOLS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setMacroTools((p) => (p.includes(t.id) ? p.filter((x) => x !== t.id) : [...p, t.id]))}
                className={`px-1.5 py-0.5 text-[10px] rounded border ${macroTools.includes(t.id) ? 'border-[#2554E8] text-[#2554E8] dark:text-[#7DA4FF]' : 'border-hairline text-ink-muted'}`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="text-[11px] text-ink-muted">
            Active in Chat `/` menu: {suiteState.macros.map((m) => m.command).join(', ')}
          </div>
        </section>
      </div>
    </div>
  );
}

export function LabGroup9({ compact = false }: { compact?: boolean } = {}) {
  const [cat, setCat] = useState<UnitCategoryId>('length');
  const [val, setVal] = useState(25.4);
  const unitsForCat = cat === 'temperature' ? ['°C', '°F', 'K'] : Object.keys(UNIT_GROUPS[cat].units);
  const [fromU, setFromU] = useState('mm');
  const [toU, setToU] = useState('in');

  const [mcLow, setMcLow] = useState(8);
  const [mcMode, setMcMode] = useState(14);
  const [mcHigh, setMcHigh] = useState(26);
  const [budgetTotal, setBudgetTotal] = useState(10000);

  const converted = useMemo(() => convertUnit(cat, val, fromU, toU), [cat, val, fromU, toU]);
  const mc = useMemo(() => runMonteCarlo({ low: mcLow, mode: mcMode, high: mcHigh, trials: 2000, seed: 101 }), [mcLow, mcMode, mcHigh]);
  const maxBin = Math.max(1, ...mc.bins);
  const alloc = useMemo(
    () =>
      allocateBudget(budgetTotal, [
        { name: 'Engineering', weight: 45 },
        { name: 'Design', weight: 20 },
        { name: 'Testing', weight: 20 },
        { name: 'Reserve', weight: 15 },
      ]),
    [budgetTotal]
  );

  const handleCatChange = (next: UnitCategoryId) => {
    setCat(next);
    const list = next === 'temperature' ? ['°C', '°F', 'K'] : Object.keys(UNIT_GROUPS[next].units);
    setFromU(list[0]);
    setToU(list[1] ?? list[0]);
  };

  return (
    <div className={`grid grid-cols-1 ${compact ? '' : 'lg:grid-cols-3'} gap-4`}>
      <section className="p-4 rounded-xl border border-hairline bg-panel space-y-2.5">
        <div className="text-xs font-semibold text-ink">Dimensional Unit Converter (#176)</div>
        <select aria-label="Unit category" value={cat} onChange={(e) => handleCatChange(e.target.value as UnitCategoryId)} className={inputCls}>
          <option value="length">Length</option>
          <option value="mass">Mass</option>
          <option value="pressure">Pressure</option>
          <option value="torque">Torque</option>
          <option value="energy">Energy</option>
          <option value="temperature">Temperature</option>
        </select>
        <input type="number" aria-label="Value to convert" value={val} onChange={(e) => setVal(Number(e.target.value) || 0)} className={inputCls} />
        <div className="grid grid-cols-2 gap-2">
          <select aria-label="From unit" value={fromU} onChange={(e) => setFromU(e.target.value)} className={inputCls}>
            {unitsForCat.map((u) => <option key={u} value={u}>{u}</option>)}
          </select>
          <select aria-label="To unit" value={toU} onChange={(e) => setToU(e.target.value)} className={inputCls}>
            {unitsForCat.map((u) => <option key={u} value={u}>{u}</option>)}
          </select>
        </div>
        <div className="text-sm font-mono font-semibold text-ink tabular-nums">
          = {converted} {toU}
        </div>
      </section>

      <section className="p-4 rounded-xl border border-hairline bg-panel space-y-2.5">
        <div className="text-xs font-semibold text-ink">Monte Carlo 2,000 Trials (#174)</div>
        <div className="grid grid-cols-3 gap-2">
          <label className="text-[11px] text-ink-secondary space-y-1">
            <span>Low</span>
            <input type="number" value={mcLow} onChange={(e) => setMcLow(Number(e.target.value) || 0)} className={inputCls} />
          </label>
          <label className="text-[11px] text-ink-secondary space-y-1">
            <span>Likely</span>
            <input type="number" value={mcMode} onChange={(e) => setMcMode(Number(e.target.value) || 0)} className={inputCls} />
          </label>
          <label className="text-[11px] text-ink-secondary space-y-1">
            <span>High</span>
            <input type="number" value={mcHigh} onChange={(e) => setMcHigh(Number(e.target.value) || 1)} className={inputCls} />
          </label>
        </div>
        <svg viewBox="0 0 200 56" className="w-full h-14" aria-label="Monte Carlo histogram">
          {mc.bins.map((count, i) => {
            const h = Math.max(2, (count / maxBin) * 48);
            return (
              <rect
                key={i}
                x={i * 20 + 2}
                y={52 - h}
                width={16}
                height={h}
                rx={2}
                className="fill-[#2554E8]/80 dark:fill-[#5687FF]/85"
              />
            );
          })}
        </svg>
        <div className="text-[11px] font-mono tabular-nums text-ink-secondary flex justify-between">
          <span>P10 {mc.p10}</span>
          <span>P50 {mc.p50}</span>
          <span>P90 {mc.p90}</span>
        </div>
      </section>

      <section className="p-4 rounded-xl border border-hairline bg-panel space-y-2.5">
        <div className="text-xs font-semibold text-ink">Budget Allocator (#175)</div>
        <input type="number" aria-label="Total budget" value={budgetTotal} onChange={(e) => setBudgetTotal(Number(e.target.value) || 0)} className={inputCls} />
        <div className="divide-y divide-[#E4E1D9] dark:divide-[#212734] text-xs tabular-nums">
          {alloc.map((a) => (
            <div key={a.name} className="py-1.5 flex justify-between">
              <span className="text-ink-secondary">{a.name} ({a.pct}%)</span>
              <span className="font-mono text-ink">${a.amount.toLocaleString()}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export interface LabGroup10Props extends SuiteLabSharedProps {
  workspaceBackupFactory: () => unknown;
  onImportBundleSuite: (suite: SuiteLabSharedProps['suiteState']) => void;
}

export function LabGroup10({
  suiteState,
  onUpdateSuiteState,
  workspaceBackupFactory,
  onImportBundleSuite,
  compact = false,
}: LabGroup10Props) {
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [recipe, setRecipe] = useState('2 cups flour\n1.5 tsp yeast\n300 ml warm water');
  const [scale, setScale] = useState(1.5);
  const [bundleNotice, setBundleNotice] = useState('');
  const importRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [running]);

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');
  const scaled = useMemo(() => scaleRecipeText(recipe, scale), [recipe, scale]);

  const handleExportBundle = async () => {
    const bundle = await buildAtelierBundle(workspaceBackupFactory(), suiteState);
    const filename = `atelier-project-${new Date().toISOString().slice(0, 10)}.atelier.json`;
    downloadTextFile(JSON.stringify(bundle, null, 2), filename);
    setBundleNotice(`Exported ${filename} · SHA-256 ${bundle.sha256.slice(0, 12)}…`);
  };

  const handleImportBundle = async (file: File) => {
    const raw = await file.text();
    const res = await verifyAtelierBundle(raw);
    if (!res.ok) {
      setBundleNotice(res.error);
      return;
    }
    onImportBundleSuite(res.bundle.suite);
    setBundleNotice(
      res.checksumValid
        ? `Restored 10-group suite (checksum verified: ${res.bundle.sha256.slice(0, 12)}…).`
        : 'Restored suite data, but checksum did not match — inspect before relying on it.'
    );
  };

  return (
    <div className={`grid grid-cols-1 ${compact ? '' : 'lg:grid-cols-3'} gap-4`}>
      <section className="p-4 rounded-xl border border-hairline bg-panel space-y-3">
        <div className="text-xs font-semibold text-ink">Focus Timer & Scratchpad (#186–187)</div>
        <div className="flex items-center justify-between gap-2">
          <div className="text-2xl font-mono font-semibold tabular-nums text-ink">
            {mins}:{secs}
          </div>
          <div className="flex gap-1.5">
            <button type="button" onClick={() => setRunning((r) => !r)} className={btnPrimary}>
              {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {running ? 'Pause' : 'Start'}
            </button>
            <button
              type="button"
              onClick={() => {
                setRunning(false);
                setSecondsLeft(25 * 60);
              }}
              aria-label="Reset timer"
              className={btnSubtle}
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
        <textarea
          rows={4}
          aria-label="Persistent quick scratchpad"
          value={suiteState.scratchpad}
          onChange={(e) => onUpdateSuiteState((prev) => ({ ...prev, scratchpad: e.target.value }))}
          className={inputCls}
        />
      </section>

      <section className="p-4 rounded-xl border border-hairline bg-panel space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-semibold text-ink">Recipe & Quantity Scaler (#184)</div>
          <span className="font-mono text-[11px] text-ink-muted">×{scale}</span>
        </div>
        <input type="range" min={0.5} max={4} step={0.5} value={scale} onChange={(e) => setScale(Number(e.target.value))} className="w-full accent-[#2554E8]" />
        <textarea rows={3} aria-label="Recipe ingredients" value={recipe} onChange={(e) => setRecipe(e.target.value)} className={inputCls} />
        <pre className="p-2.5 rounded-lg bg-subtle border border-hairline text-[11px] font-mono whitespace-pre-wrap text-ink">
          {scaled}
        </pre>
      </section>

      <section className="p-4 rounded-xl border border-hairline bg-panel space-y-3">
        <div className="text-xs font-semibold text-ink">Universal .atelier Bundle (#166, #200)</div>
        <p className="text-[11px] text-ink-secondary leading-relaxed">
          Packages all 10 groups (presets, watchlist, roles, flashcards, Kanban, macros, scratchpad) with workspace data and a verified SHA-256 checksum. API keys are never included.
        </p>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => void handleExportBundle()} className={btnPrimary}>
            <Download className="w-3.5 h-3.5" />
            Export .atelier
          </button>
          <input
            ref={importRef}
            type="file"
            accept=".json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleImportBundle(file);
              e.target.value = '';
            }}
          />
          <button type="button" onClick={() => importRef.current?.click()} className={btnSubtle}>
            <Upload className="w-3.5 h-3.5" />
            Import & Verify
          </button>
        </div>
        {bundleNotice && (
          <div className="text-[11px] text-ink-secondary leading-snug">{bundleNotice}</div>
        )}
      </section>
    </div>
  );
}
