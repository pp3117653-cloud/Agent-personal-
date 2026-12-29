import test from 'node:test';
import assert from 'node:assert/strict';
import {
  colIndexToLabel,
  colLabelToIndex,
  evaluateSheetCell,
  evaluateSheetMatrix,
  sheetToCsv,
} from './spreadsheetEngine';
import type { SpreadsheetSheet } from '../types/agent';

test('converts Excel column indices and labels bidirectionally', () => {
  assert.equal(colIndexToLabel(0), 'A');
  assert.equal(colIndexToLabel(25), 'Z');
  assert.equal(colIndexToLabel(26), 'AA');
  assert.equal(colLabelToIndex('A'), 0);
  assert.equal(colLabelToIndex('Z'), 25);
  assert.equal(colLabelToIndex('AA'), 26);
});

test('evaluates SUM, AVERAGE, arithmetic, and IF formulas', () => {
  const sheet: SpreadsheetSheet = {
    name: 'Budget',
    columns: ['Item', 'Planned', 'Actual', 'Variance', 'Status'],
    rows: [
      ['Rent', 50000, 50000, '=B1-C1', '=IF(C1<=B1,"On track","Over")'],
      ['Food', 30000, 34000, '=B2-C2', '=IF(C2<=B2,"On track","Over")'],
      ['Total', '=SUM(B1:B2)', '=SUM(C1:C2)', '=SUM(D1:D2)', '=AVERAGE(C1:C2)'],
    ],
  };

  assert.equal(evaluateSheetCell(sheet, 0, 3), 0);
  assert.equal(evaluateSheetCell(sheet, 0, 4), 'On track');
  assert.equal(evaluateSheetCell(sheet, 1, 3), -4000);
  assert.equal(evaluateSheetCell(sheet, 1, 4), 'Over');
  assert.equal(evaluateSheetCell(sheet, 2, 1), 80000);
  assert.equal(evaluateSheetCell(sheet, 2, 2), 84000);
  assert.equal(evaluateSheetCell(sheet, 2, 3), -4000);
  assert.equal(evaluateSheetCell(sheet, 2, 4), 42000);

  const matrix = evaluateSheetMatrix(sheet);
  assert.equal(matrix[2][1], 80000);
});

test('protects against circular formula references and exports valid CSV', () => {
  const sheet: SpreadsheetSheet = {
    name: 'Loop',
    columns: ['A', 'B'],
    rows: [['=B1', '=A1'], ['Hello, World', 42]],
  };
  assert.equal(evaluateSheetCell(sheet, 0, 0), '#REF!');
  const csv = sheetToCsv(sheet);
  assert.ok(csv.includes('"Hello, World",42'));
});
