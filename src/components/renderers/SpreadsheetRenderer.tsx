import { useMemo, useState } from 'react';
import { Download, FileSpreadsheet, AlertCircle } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import type { Artifact, SpreadsheetWorkbook } from '../../types/agent';
import { colIndexToLabel, evaluateSheetMatrix } from '../../utils/spreadsheetEngine';
import { exportSheetCsv, exportWorkbookXlsx } from '../../utils/exporters';

const CHART_COLORS = ['#2563EB', '#059669', '#D97706', '#7C3AED', '#DC2626', '#0891B2'];

interface SpreadsheetRendererProps {
  artifact: Artifact;
}

export function SpreadsheetRenderer({ artifact }: SpreadsheetRendererProps) {
  const initial = useMemo<{ workbook: SpreadsheetWorkbook | null; error: string | null }>(() => {
    try {
      const parsed = JSON.parse(artifact.content) as SpreadsheetWorkbook;
      if (!parsed || !Array.isArray(parsed.sheets) || parsed.sheets.length === 0) {
        return { workbook: null, error: 'Spreadsheet JSON must contain a non-empty "sheets" array.' };
      }
      return { workbook: parsed, error: null };
    } catch (err) {
      return {
        workbook: null,
        error: err instanceof Error ? `Invalid spreadsheet JSON: ${err.message}` : 'Invalid JSON.',
      };
    }
  }, [artifact.content]);

  const [workbook, setWorkbook] = useState<SpreadsheetWorkbook | null>(initial.workbook);
  const [sheetIdx, setSheetIdx] = useState(0);
  const [editingCell, setEditingCell] = useState<{ r: number; c: number } | null>(null);
  const [editDraft, setEditDraft] = useState('');

  if (initial.error || !workbook) {
    return (
      <div className="p-6">
        <div className="flex items-start gap-2 px-3 py-2 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-md">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{initial.error || 'Could not load spreadsheet.'}</span>
        </div>
      </div>
    );
  }

  const sheet = workbook.sheets[sheetIdx] ?? workbook.sheets[0];
  const evaluated = evaluateSheetMatrix(sheet);

  const commitCellEdit = (r: number, c: number) => {
    const raw = editDraft.trim();
    const nextVal: string | number =
      raw === '' ? '' : !raw.startsWith('=') && !Number.isNaN(Number(raw)) ? Number(raw) : raw;

    setWorkbook((prev) => {
      if (!prev) return prev;
      const nextSheets = prev.sheets.map((s, idx) => {
        if (idx !== sheetIdx) return s;
        const nextRows = s.rows.map((row, ri) =>
          ri === r ? row.map((cell, ci) => (ci === c ? nextVal : cell)) : row
        );
        return { ...s, rows: nextRows };
      });
      return { ...prev, sheets: nextSheets };
    });
    setEditingCell(null);
  };

  // Build chart dataset (skip rows whose label is "Total" or "Average" so totals don't distort bars)
  const chartCfg = sheet.chart;
  const chartData = chartCfg
    ? evaluated
        .filter((row) => {
          const lbl = String(row[chartCfg.labelColumn] ?? '').trim();
          return lbl && !/^(total|summary|average|avg|grand total)$/i.test(lbl);
        })
        .map((row) => {
          const item: Record<string, string | number> = {
            name: String(row[chartCfg.labelColumn] ?? ''),
          };
          for (const colIdx of chartCfg.valueColumns) {
            const colName = sheet.columns[colIdx] ?? `Col ${colIdx + 1}`;
            const num = Number(row[colIdx]);
            item[colName] = Number.isFinite(num) ? num : 0;
          }
          return item;
        })
    : [];

  return (
    <div className="flex flex-col h-full">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
        <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
          <FileSpreadsheet className="w-3.5 h-3.5" />
          <span className="tabular-nums">{sheet.rows.length} rows × {sheet.columns.length} cols</span>
          <span aria-hidden="true">·</span>
          <span>Click any cell to edit live formulas</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => exportSheetCsv(workbook, sheetIdx, artifact.filename)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700 rounded-md hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>
          <button
            type="button"
            onClick={() => exportWorkbookXlsx(workbook, artifact.filename)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 rounded-md hover:bg-zinc-800 dark:hover:bg-white transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Download Excel (.xlsx)
          </button>
        </div>
      </div>

      {workbook.sheets.length > 1 && (
        <div className="flex items-center gap-1 px-4 pt-2 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50">
          {workbook.sheets.map((s, idx) => (
            <button
              key={s.name}
              type="button"
              onClick={() => setSheetIdx(idx)}
              className={`px-3 py-1.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
                idx === sheetIdx
                  ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                  : 'border-transparent text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100'
              }`}
            >
              {s.name}
            </button>
          ))}
        </div>
      )}

      <div className="flex-1 overflow-auto p-4 space-y-6 bg-zinc-50 dark:bg-zinc-950/60">
        {workbook.summary && (
          <p className="text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed max-w-3xl">
            {workbook.summary}
          </p>
        )}

        <div className="overflow-x-auto bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-zinc-100 dark:bg-zinc-800/80 text-zinc-600 dark:text-zinc-300">
                <th className="w-10 px-2 py-2 text-center font-mono text-[11px] font-medium border-b border-r border-zinc-200 dark:border-zinc-700">
                  #
                </th>
                {sheet.columns.map((col, cIdx) => (
                  <th
                    key={col + cIdx}
                    className="px-3 py-2 text-left font-semibold border-b border-r border-zinc-200 dark:border-zinc-700 last:border-r-0 whitespace-nowrap"
                  >
                    <span className="font-mono text-[10px] text-zinc-400 mr-1.5">
                      {colIndexToLabel(cIdx)}
                    </span>
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sheet.rows.map((row, rIdx) => {
                const isTotalRow = /^total|grand total/i.test(String(row[0] ?? ''));
                return (
                  <tr
                    key={rIdx}
                    className={
                      isTotalRow
                        ? 'bg-zinc-50 dark:bg-zinc-800/50 font-semibold'
                        : 'hover:bg-zinc-50/80 dark:hover:bg-zinc-800/30'
                    }
                  >
                    <td className="px-2 py-2 text-center font-mono text-[11px] text-zinc-400 border-b border-r border-zinc-200 dark:border-zinc-800 tabular-nums">
                      {rIdx + 1}
                    </td>
                    {sheet.columns.map((_col, cIdx) => {
                      const rawVal = row[cIdx];
                      const displayVal = evaluated[rIdx]?.[cIdx] ?? '';
                      const isNumeric = typeof displayVal === 'number';
                      const isFormula = typeof rawVal === 'string' && rawVal.trim().startsWith('=');
                      const isEditing = editingCell?.r === rIdx && editingCell?.c === cIdx;

                      return (
                        <td
                          key={cIdx}
                          className={`border-b border-r border-zinc-200 dark:border-zinc-800 last:border-r-0 p-0 ${
                            isNumeric ? 'text-right tabular-nums font-mono' : 'text-left'
                          }`}
                        >
                          {isEditing ? (
                            <input
                              type="text"
                              autoFocus
                              value={editDraft}
                              onChange={(e) => setEditDraft(e.target.value)}
                              onBlur={() => commitCellEdit(rIdx, cIdx)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') commitCellEdit(rIdx, cIdx);
                                if (e.key === 'Escape') setEditingCell(null);
                              }}
                              aria-label={`Edit cell ${colIndexToLabel(cIdx)}${rIdx + 1}`}
                              className="w-full px-3 py-1.5 text-xs font-mono bg-blue-50 dark:bg-blue-950/60 text-zinc-900 dark:text-zinc-100 outline-none ring-2 ring-inset ring-blue-500"
                            />
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingCell({ r: rIdx, c: cIdx });
                                setEditDraft(rawVal !== undefined ? String(rawVal) : '');
                              }}
                              title={isFormula ? `Formula: ${rawVal}` : 'Click to edit'}
                              className={`w-full px-3 py-1.5 text-xs block ${
                                isNumeric ? 'text-right' : 'text-left'
                              } ${
                                isFormula ? 'text-blue-700 dark:text-blue-400' : 'text-zinc-800 dark:text-zinc-200'
                              }`}
                            >
                              {isNumeric ? displayVal.toLocaleString() : String(displayVal)}
                            </button>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {chartCfg && chartData.length > 0 && (
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg p-5">
            <h4 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mb-4">
              {chartCfg.title}
            </h4>
            <div className="w-full h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                {chartCfg.type === 'line' ? (
                  <LineChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    {chartCfg.valueColumns.map((colIdx, idx) => {
                      const colName = sheet.columns[colIdx] ?? `Col ${colIdx + 1}`;
                      return (
                        <Line
                          key={colName}
                          type="monotone"
                          dataKey={colName}
                          stroke={CHART_COLORS[idx % CHART_COLORS.length]}
                          strokeWidth={2}
                          dot={{ r: 3 }}
                        />
                      );
                    })}
                  </LineChart>
                ) : chartCfg.type === 'pie' ? (
                  <PieChart>
                    <Pie
                      data={chartData}
                      dataKey={sheet.columns[chartCfg.valueColumns[0]] ?? 'value'}
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      outerRadius={90}
                      label
                    >
                      {chartData.map((_entry, idx) => (
                        <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                  </PieChart>
                ) : (
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    {chartCfg.valueColumns.map((colIdx, idx) => {
                      const colName = sheet.columns[colIdx] ?? `Col ${colIdx + 1}`;
                      return (
                        <Bar
                          key={colName}
                          dataKey={colName}
                          fill={CHART_COLORS[idx % CHART_COLORS.length]}
                          radius={[4, 4, 0, 0]}
                        />
                      );
                    })}
                  </BarChart>
                )}
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
