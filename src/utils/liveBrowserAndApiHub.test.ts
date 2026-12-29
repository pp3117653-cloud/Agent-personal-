import test from 'node:test';
import assert from 'node:assert/strict';
import { computeSnapshotDiff } from './liveBrowserDiff';
import {
  autoSelectApisForPrompt,
  buildDefaultApiHubPool,
  publicApiToUnifiedEntry,
  type UnifiedApiEntry,
} from './apiHub';

test('computeSnapshotDiff detects unchanged, added, and removed Markdown lines cleanly', () => {
  const same = computeSnapshotDiff('# Title\nLine one\nLine two', '# Title\n  Line one \n\nLine two');
  assert.equal(same.changed, false);
  assert.equal(same.addedCount, 0);
  assert.equal(same.removedCount, 0);

  const changed = computeSnapshotDiff(
    '# News\nStory A\nStory B',
    '# News\nStory A\nStory C\nStory D'
  );
  assert.equal(changed.changed, true);
  assert.equal(changed.addedCount, 2);
  assert.equal(changed.removedCount, 1);
  assert.deepEqual(changed.addedLines, ['Story C', 'Story D']);
  assert.deepEqual(changed.removedLines, ['Story B']);
  assert.equal(changed.summary, '+2 new · −1 removed');
});

test('autoSelectApisForPrompt picks matching keyless APIs and ignores unrelated coding prompts', () => {
  const pool = buildDefaultApiHubPool();
  assert.ok(pool.length >= 6);

  const weatherPick = autoSelectApisForPrompt('Check live weather forecast and temperature today', pool);
  assert.ok(weatherPick.length >= 1);
  assert.ok(weatherPick.some((c) => /meteo|weather/i.test(c.label)));

  const fxPick = autoSelectApisForPrompt('Convert USD to EUR exchange rate right now', pool);
  assert.ok(fxPick.some((c) => /frankfurter|fx|currency/i.test(c.label)));

  const unrelated = autoSelectApisForPrompt('Design a minimalist SVG logo for a bakery', pool);
  assert.equal(unrelated.length, 0);
});

test('autoSelectApisForPrompt includes enabled custom/public APIs and skips disabled or auth-gated APIs', () => {
  const custom: UnifiedApiEntry = {
    id: 'custom:seismic',
    source: 'custom',
    name: 'Global Seismic Feed',
    category: 'Science',
    description: 'Real-time volcano and tremor telemetry JSON',
    url: 'https://example.org/seismic.json',
    auth: 'No',
    keywords: ['volcano', 'tremor', 'seismic'],
    enabled: true,
  };
  const gated = publicApiToUnifiedEntry({
    id: 'test-private-volcano',
    name: 'Private Volcano API',
    description: 'Volcano alerts',
    category: 'Science',
    url: 'https://example.org/private-volcano',
    auth: 'apiKey',
    authRaw: 'apiKey',
    https: true,
    cors: 'yes',
  });
  const picked = autoSelectApisForPrompt('Show latest volcano tremor alerts', [custom, gated]);
  assert.equal(picked.length, 1);
  assert.equal(picked[0].id, 'custom:seismic');

  const excluded = autoSelectApisForPrompt('Show latest volcano tremor alerts', [custom], {
    excludeUrls: ['https://example.org/seismic.json'],
  });
  assert.equal(excluded.length, 0);
});
