import type { SpreadsheetSheet } from '../types/agent';

/**
 * Converts a spreadsheet column index (0-based) to Excel letter label (A, B, ..., Z, AA).
 */
export function colIndexToLabel(index: number): string {
  let label = '';
  let n = index;
  while (n >= 0) {
    label = String.fromCharCode((n % 26) + 65) + label;
    n = Math.floor(n / 26) - 1;
  }
  return label;
}

/**
 * Converts an Excel column letter label (A, B, ..., AA) to a 0-based index.
 */
export function colLabelToIndex(label: string): number {
  const upper = label.toUpperCase();
  let result = 0;
  for (let i = 0; i < upper.length; i += 1) {
    result = result * 26 + (upper.charCodeAt(i) - 64);
  }
  return result - 1;
}

function parseCellRef(ref: string): { row: number; col: number } | null {
  const match = ref.trim().toUpperCase().match(/^\$?([A-Z]+)\$?(\d+)$/);
  if (!match) return null;
  const col = colLabelToIndex(match[1]);
  const row = Number(match[2]) - 1;
  if (col < 0 || row < 0) return null;
  return { row, col };
}

function toNumber(val: string | number | undefined): number {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (typeof val === 'string') {
    const cleaned = val.replace(/[$,\s%]/g, '');
    if (!cleaned) return 0;
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

function expandRange(rangeStr: string): Array<{ row: number; col: number }> {
  const parts = rangeStr.split(':');
  if (parts.length !== 2) {
    const single = parseCellRef(rangeStr);
    return single ? [single] : [];
  }
  const start = parseCellRef(parts[0]);
  const end = parseCellRef(parts[1]);
  if (!start || !end) return [];

  const cells: Array<{ row: number; col: number }> = [];
  const rMin = Math.min(start.row, end.row);
  const rMax = Math.max(start.row, end.row);
  const cMin = Math.min(start.col, end.col);
  const cMax = Math.max(start.col, end.col);
  for (let r = rMin; r <= rMax; r += 1) {
    for (let c = cMin; c <= cMax; c += 1) {
      cells.push({ row: r, col: c });
    }
  }
  return cells;
}

/**
 * Evaluates a single spreadsheet arithmetic expression safely (no eval/Function).
 * Supports +, -, *, /, parentheses, and numeric literals.
 */
function evaluateSafeArithmetic(expr: string): number {
  const tokens = expr.match(/\d+(?:\.\d+)?|[()+\-*/]/g) ?? [];
  let pos = 0;

  function peek(): string | undefined {
    return tokens[pos];
  }

  function consume(): string {
    return tokens[pos++];
  }

  function parsePrimary(): number {
    const tok = peek();
    if (tok === '(') {
      consume();
      const val = parseExpression();
      if (peek() === ')') consume();
      return val;
    }
    if (tok === '-') {
      consume();
      return -parsePrimary();
    }
    if (tok === '+') {
      consume();
      return parsePrimary();
    }
    if (tok !== undefined && /^\d/.test(tok)) {
      consume();
      return Number(tok);
    }
    return 0;
  }

  function parseTerm(): number {
    let left = parsePrimary();
    while (peek() === '*' || peek() === '/') {
      const op = consume();
      const right = parsePrimary();
      left = op === '*' ? left * right : right === 0 ? 0 : left / right;
    }
    return left;
  }

  function parseExpression(): number {
    let left = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const op = consume();
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  const result = parseExpression();
  return Number.isFinite(result) ? result : 0;
}

/**
 * Evaluates cell formulas for a SpreadsheetSheet.
 * Supports SUM, AVERAGE, MIN, MAX, COUNT, IF, cell references (e.g., B2), and basic arithmetic.
 * Row numbers are 1-based matching the data rows in `sheet.rows` (row 1 = rows[0]).
 */
export function evaluateSheetCell(
  sheet: SpreadsheetSheet,
  rowIdx: number,
  colIdx: number,
  visiting: Set<string> = new Set()
): string | number {
  const raw = sheet.rows[rowIdx]?.[colIdx];
  if (raw === undefined || raw === null) return '';
  if (typeof raw === 'number') return raw;

  const trimmed = raw.trim();
  if (!trimmed.startsWith('=')) return raw;

  const key = `${rowIdx}:${colIdx}`;
  if (visiting.has(key)) return '#REF!';
  visiting.add(key);

  const getCellNumeric = (r: number, c: number): number => {
    const val = evaluateSheetCell(sheet, r, c, new Set(visiting));
    if (val === '#REF!') {
      throw new Error('#REF!');
    }
    return toNumber(val);
  };

  try {
    let expr = trimmed.slice(1).trim();

    // Resolve IF(cond, trueVal, falseVal)
    const ifMatch = expr.match(/^IF\s*\(([^,]+),([^,]+),([^)]+)\)$/i);
    if (ifMatch) {
      const condRaw = ifMatch[1].trim();
      const trueBranch = ifMatch[2].trim();
      const falseBranch = ifMatch[3].trim();
      const cmp = condRaw.match(/^(.+?)(>=|<=|!=|<>|=|>|<)(.+)$/);
      let passed = false;
      if (cmp) {
        const lhs = resolveValue(cmp[1].trim(), sheet, visiting);
        const rhs = resolveValue(cmp[3].trim(), sheet, visiting);
        if (lhs === '#REF!' || rhs === '#REF!') return '#REF!';
        const ln = toNumber(lhs);
        const rn = toNumber(rhs);
        switch (cmp[2]) {
          case '>=': passed = ln >= rn; break;
          case '<=': passed = ln <= rn; break;
          case '>': passed = ln > rn; break;
          case '<': passed = ln < rn; break;
          case '=': passed = ln === rn || String(lhs) === String(rhs); break;
          default: passed = ln !== rn; break;
        }
      }
      const chosen = passed ? trueBranch : falseBranch;
      return resolveBranchOutput(chosen, sheet, visiting);
    }

    // Replace aggregate functions like SUM(B1:B12), AVERAGE(C1:C5), MIN(...), MAX(...), COUNT(...)
    expr = expr.replace(/\b(SUM|AVERAGE|AVG|MIN|MAX|COUNT)\s*\(([^)]+)\)/gi, (_m, fn: string, argStr: string) => {
      const nums: number[] = [];
      for (const part of argStr.split(',')) {
        const trimmedPart = part.trim();
        if (trimmedPart.includes(':')) {
          for (const cell of expandRange(trimmedPart)) {
            nums.push(getCellNumeric(cell.row, cell.col));
          }
        } else {
          const ref = parseCellRef(trimmedPart);
          if (ref) nums.push(getCellNumeric(ref.row, ref.col));
          else if (/^-?\d+(\.\d+)?$/.test(trimmedPart)) nums.push(Number(trimmedPart));
        }
      }
      const upperFn = fn.toUpperCase();
      if (upperFn === 'SUM') return String(nums.reduce((a, b) => a + b, 0));
      if (upperFn === 'AVERAGE' || upperFn === 'AVG') {
        return nums.length ? String(nums.reduce((a, b) => a + b, 0) / nums.length) : '0';
      }
      if (upperFn === 'MIN') return nums.length ? String(Math.min(...nums)) : '0';
      if (upperFn === 'MAX') return nums.length ? String(Math.max(...nums)) : '0';
      if (upperFn === 'COUNT') return String(nums.length);
      return '0';
    });

    // Replace standalone cell references (e.g. B2) with their evaluated numeric values
    expr = expr.replace(/\$?([A-Z]+)\$?(\d+)/gi, (_m, colL: string, rowStr: string) => {
      const c = colLabelToIndex(colL);
      const r = Number(rowStr) - 1;
      return String(getCellNumeric(r, c));
    });

    const num = evaluateSafeArithmetic(expr);
    return Math.round(num * 100) / 100;
  } catch (err) {
    if (err instanceof Error && err.message === '#REF!') return '#REF!';
    return 0;
  }
}

function resolveValue(
  token: string,
  sheet: SpreadsheetSheet,
  visiting: Set<string>
): string | number {
  const ref = parseCellRef(token);
  if (ref) return evaluateSheetCell(sheet, ref.row, ref.col, new Set(visiting));
  if (/^".*"$/.test(token)) return token.slice(1, -1);
  return toNumber(token);
}

function resolveBranchOutput(
  branch: string,
  sheet: SpreadsheetSheet,
  visiting: Set<string>
): string | number {
  if (/^".*"$/.test(branch)) return branch.slice(1, -1);
  const ref = parseCellRef(branch);
  if (ref) return evaluateSheetCell(sheet, ref.row, ref.col, new Set(visiting));
  const numeric = branch.replace(/\$?([A-Z]+)\$?(\d+)/gi, (_m, colL: string, rowStr: string) => {
    return String(toNumber(evaluateSheetCell(sheet, Number(rowStr) - 1, colLabelToIndex(colL), new Set(visiting))));
  });
  return Math.round(evaluateSafeArithmetic(numeric) * 100) / 100;
}

export function evaluateSheetMatrix(sheet: SpreadsheetSheet): (string | number)[][] {
  return sheet.rows.map((row, rIdx) =>
    row.map((_cell, cIdx) => evaluateSheetCell(sheet, rIdx, cIdx))
  );
}

export function sheetToCsv(sheet: SpreadsheetSheet): string {
  const evaluated = evaluateSheetMatrix(sheet);
  const escape = (v: string | number) => {
    const s = String(v ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = sheet.columns.map(escape).join(',');
  const body = evaluated.map((row) => row.map(escape).join(',')).join('\n');
  return `${header}\n${body}`;
}
