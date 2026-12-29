import {
  computeContrastRatio,
  estimateTokensAndLatency,
  jsonToTypeScriptAndZod,
  redactPii,
  scanSecrets,
} from './suiteEnginesA';
import {
  allocateBudget,
  analyzeCsvData,
  analyzeReadability,
  computeGearPair,
  convertUnit,
  type UnitCategoryId,
} from './suiteEnginesB';

/**
 * Pure-logic dispatcher letting the AI model invoke key All 200 Suite engines directly from Chat.
 */
export function runClientSuiteTool(
  toolId: string,
  params: Record<string, unknown> = {}
): { ok: boolean; tool: string; result?: unknown; error?: string } {
  const id = toolId.trim().toLowerCase();
  try {
    switch (id) {
      case 'unit_convert': {
        const category = String(params.category ?? 'length') as UnitCategoryId;
        const value = Number(params.value ?? 1);
        const fromUnit = String(params.fromUnit ?? 'm');
        const toUnit = String(params.toUnit ?? 'ft');
        return {
          ok: true,
          tool: id,
          result: { category, value, fromUnit, toUnit, converted: convertUnit(category, value, fromUnit, toUnit) },
        };
      }
      case 'gear_pair': {
        const teethA = Number(params.teethA ?? 16);
        const teethB = Number(params.teethB ?? 32);
        const moduleMm = Number(params.moduleMm ?? 2);
        const thicknessMm = Number(params.thicknessMm ?? 8);
        return {
          ok: true,
          tool: id,
          result: computeGearPair(teethA, teethB, moduleMm, thicknessMm),
        };
      }
      case 'csv_stats': {
        const csv = String(params.csv ?? '');
        if (!csv.trim()) return { ok: false, tool: id, error: 'Provide CSV text in params.csv.' };
        return { ok: true, tool: id, result: analyzeCsvData(csv) };
      }
      case 'readability': {
        const text = String(params.text ?? '');
        if (!text.trim()) return { ok: false, tool: id, error: 'Provide text in params.text.' };
        return { ok: true, tool: id, result: analyzeReadability(text) };
      }
      case 'contrast': {
        const fg = String(params.fg ?? '#111111');
        const bg = String(params.bg ?? '#ffffff');
        return { ok: true, tool: id, result: computeContrastRatio(fg, bg) };
      }
      case 'json_to_ts': {
        const json = String(params.json ?? '{}');
        const rootName = String(params.rootName ?? 'Payload');
        return { ok: true, tool: id, result: jsonToTypeScriptAndZod(json, rootName) };
      }
      case 'redact_pii': {
        const text = String(params.text ?? '');
        return { ok: true, tool: id, result: redactPii(text) };
      }
      case 'secret_scan': {
        const text = String(params.text ?? '');
        return { ok: true, tool: id, result: { findings: scanSecrets(text) } };
      }
      case 'token_estimate': {
        const text = String(params.text ?? '');
        return { ok: true, tool: id, result: estimateTokensAndLatency(text) };
      }
      case 'budget_split': {
        const total = Number(params.total ?? 1000);
        const weights = Array.isArray(params.weights)
          ? (params.weights as Array<{ name: string; weight: number }>).filter(
              (w) => w && typeof w.name === 'string' && Number.isFinite(Number(w.weight))
            )
          : [
              { name: 'Essentials', weight: 50 },
              { name: 'Growth', weight: 30 },
              { name: 'Reserve', weight: 20 },
            ];
        return { ok: true, tool: id, result: allocateBudget(total, weights) };
      }
      default:
        return {
          ok: false,
          tool: id,
          error:
            'Unknown suite tool. Supported: unit_convert, gear_pair, csv_stats, readability, contrast, json_to_ts, redact_pii, secret_scan, token_estimate, budget_split.',
        };
    }
  } catch (err) {
    return {
      ok: false,
      tool: id,
      error: err instanceof Error ? err.message : 'Suite calculation failed.',
    };
  }
}
