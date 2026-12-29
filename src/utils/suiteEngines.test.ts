import test from 'node:test';
import assert from 'node:assert/strict';
import { SUITE_FEATURES, SUITE_GROUPS, getFeaturesByGroup } from '../data/suiteCatalog';
import {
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
} from './suiteEnginesA';
import {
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
} from './suiteEnginesB';
import { DEFAULT_SUITE_STATE, buildAtelierBundle, verifyAtelierBundle } from './suiteStorage';

test('suiteCatalog contains exactly 10 groups and all 200 unique features (1..200)', () => {
  assert.equal(SUITE_GROUPS.length, 10);
  assert.equal(SUITE_FEATURES.length, 200);
  const ids = SUITE_FEATURES.map((f) => f.id).sort((a, b) => a - b);
  assert.equal(ids[0], 1);
  assert.equal(ids[199], 200);
  assert.equal(new Set(ids).size, 200);
  SUITE_GROUPS.forEach((g) => {
    assert.equal(getFeaturesByGroup(g.id).length, 20, `Group ${g.id} should have 20 features`);
  });
});

test('Group 1-5 engines compute accurate outputs and enforce safety', () => {
  const est = estimateTokensAndLatency('Hello world from Atelier Agent');
  assert.equal(est.words, 5);
  assert.ok(est.tokens > 0);

  const sampleCad = 'width = 80\nheight = 40\nbox(width, height, 10)';
  const params = extractScultaParams(sampleCad);
  assert.equal(params.length, 2);
  assert.ok(updateScultaParam(sampleCad, 'width', 95.5).includes('width = 95.5'));

  const bom = computeCadBomEstimate({ xMm: 100, yMm: 50, zMm: 20, fillFraction: 0.4, materialId: 'pla' });
  assert.equal(bom.bboxCm3, 100);
  assert.equal(bom.solidCm3, 40);
  assert.ok(bom.massGrams > 40);

  const tsOut = jsonToTypeScriptAndZod('{"id": 1, "name": "box"}', 'Part');
  assert.equal(tsOut.ok, true);
  if (tsOut.ok) {
    assert.match(tsOut.ts, /export interface Part/);
    assert.match(tsOut.zod, /z\.number\(\)/);
  }

  const rx = testRegexSafe('\\d+', 'g', 'a1 b22 c333');
  assert.equal(rx.ok, true);
  if (rx.ok) assert.equal(rx.matches.length, 3);

  const contrast = computeContrastRatio('#14161A', '#F5F4F0');
  assert.ok(contrast && contrast.aaNormal && contrast.aaaNormal);

  const openapi = parseOpenApiEndpoints(
    JSON.stringify({ info: { title: 'Demo' }, paths: { '/items': { get: { summary: 'List' }, delete: { summary: 'Remove' } } } })
  );
  assert.equal(openapi.ok, true);
  if (openapi.ok) {
    assert.equal(openapi.endpoints.length, 2);
    assert.equal(openapi.endpoints[0].safeReadOnly, true);
    assert.equal(openapi.endpoints[1].safeReadOnly, false);
  }

  const reviewed = reviewFlashcard(DEFAULT_SUITE_STATE.flashcards[0], 'easy');
  assert.equal(reviewed.reps, 1);
  assert.ok(reviewed.intervalDays >= 3);

  const overlaps = findMemoryOverlaps([
    { id: '1', label: 'Units', content: 'Prefer metric millimeters for robotics CAD brackets', tier: 'semantic', enabled: true, updatedAt: '' },
    { id: '2', label: 'Exports', content: 'Always export robotics brackets in millimeters', tier: 'semantic', enabled: true, updatedAt: '' },
  ]);
  assert.equal(overlaps.length, 1);

  const redacted = redactPii('Email me at alice@example.com or 555-123-4567.');
  assert.equal(redacted.count, 2);
  assert.ok(!redacted.redacted.includes('alice@example.com'));
  assert.ok(scanSecrets('OPENAI_KEY=sk-1234567890abcdefghijklmnop').length >= 1);
});

test('Group 6-10 engines compute gear pairs, CSV stats, readability, simulations, and verified bundles', async () => {
  const gears = computeGearPair(12, 36, 2, 8);
  assert.equal(gears.ratio, 3);
  assert.equal(gears.centerDistanceMm, 48);
  assert.match(gears.scultaScript, /units\("mm"\)/);

  const csv = analyzeCsvData('month,sales\n1,10\n2,12\n3,14\n4,16\n4,16\n5,100');
  assert.equal(csv.duplicateRows, 1);
  assert.equal(csv.numericColumn, 'sales');
  assert.ok(csv.outliers.includes(100));
  assert.equal(csv.forecastNext3.length, 3);

  const read = analyzeReadability('Short clear text makes engineering easier. Everyone reads fast.');
  assert.ok(read.words >= 9 && read.gradeLevel > 0);
  assert.match(formatCitation('bibtex', { author: 'Ada Lovelace', title: 'Notes', year: '1843', url: '' }), /@online/);
  assert.match(buildSrtCaptions('Hello\nWorld', 2), /00:00:02,000 --> 00:00:04,000/);

  const risk = scanContractClauses('This agreement will automatically renew with unlimited liability.');
  assert.equal(risk.length, 2);

  const inv = computeInvoiceTotals([{ label: 'CAD', qty: 2, unitPrice: 100 }], 10, 10);
  assert.equal(inv.total, 198);

  assert.equal(convertUnit('length', 1, 'in', 'mm'), 25.4);
  assert.equal(convertUnit('temperature', 0, '°C', '°F'), 32);

  const mc = runMonteCarlo({ low: 10, mode: 20, high: 40, trials: 1000, seed: 7 });
  assert.ok(mc.p10 <= mc.p50 && mc.p50 <= mc.p90);
  assert.equal(mc.bins.length, 10);

  const alloc = allocateBudget(1000, [{ name: 'A', weight: 3 }, { name: 'B', weight: 1 }]);
  assert.equal(alloc[0].amount, 750);

  assert.match(scaleRecipeText('2 cups flour\n100 g sugar', 1.5), /3 cups flour/);

  const bundle = await buildAtelierBundle({ tasks: [] }, DEFAULT_SUITE_STATE);
  const raw = JSON.stringify(bundle);
  const verified = await verifyAtelierBundle(raw);
  assert.equal(verified.ok, true);
  if (verified.ok) assert.equal(verified.checksumValid, true);

  const tampered = await verifyAtelierBundle(raw.replace('Research + Swarm', 'Tampered Preset'));
  assert.equal(tampered.ok, true);
  if (tampered.ok) assert.equal(tampered.checksumValid, false);
});
