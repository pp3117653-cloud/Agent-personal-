import test from 'node:test';
import assert from 'node:assert/strict';
import { parseAgentOutput } from './artifactParser';

test('parses plan steps and multiple typed artifacts cleanly', () => {
  const sample = `
<plan>
- Research visual hierarchy rules
- Write poster canvas code
- Package promo video animation
</plan>

I have designed both assets and bundled them below.

<artifact type="image-svg" title="Science Fair Poster" filename="science.svg" width="800" height="1000">
\`\`\`svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 1000"><rect width="800" height="1000" fill="#111"/></svg>
\`\`\`
</artifact>

<artifact type="video-canvas" title="Intro Reel" filename="intro.webm" width="1280" height="720" duration="6" fps="30">
ctx.fillStyle = '#000';
ctx.fillRect(0, 0, width, height);
</artifact>
`;

  const parsed = parseAgentOutput(sample, 'task-1', 'Science Fair', '2026-12-28T00:00:00.000Z');
  assert.equal(parsed.steps.length, 3);
  assert.equal(parsed.steps[0].label, 'Research visual hierarchy rules');
  assert.equal(parsed.steps[2].status, 'completed');

  assert.equal(parsed.artifacts.length, 2);
  assert.equal(parsed.artifacts[0].type, 'image-svg');
  assert.equal(parsed.artifacts[0].filename, 'science.svg');
  assert.equal(parsed.artifacts[0].meta.width, 800);
  assert.equal(parsed.artifacts[0].meta.height, 1000);
  assert.ok(parsed.artifacts[0].content.startsWith('<svg'));

  assert.equal(parsed.artifacts[1].type, 'video-canvas');
  assert.equal(parsed.artifacts[1].meta.duration, 6);
  assert.equal(parsed.artifacts[1].meta.fps, 30);

  assert.equal(parsed.prose, 'I have designed both assets and bundled them below.');
});

test('normalizes alias artifact types and generates default filenames', () => {
  const sample = `<artifact type="slides" title="Pitch Deck 2026">{"title":"Demo","slides":[]}</artifact>`;
  const parsed = parseAgentOutput(sample, 't2', 'Pitch');
  assert.equal(parsed.artifacts.length, 1);
  assert.equal(parsed.artifacts[0].type, 'presentation');
  assert.equal(parsed.artifacts[0].filename, 'pitch-deck-2026.pptx');
});

test('ignores empty artifact blocks gracefully', () => {
  const sample = `Hello!\n<artifact type="document" title="Empty">   </artifact>`;
  const parsed = parseAgentOutput(sample, 't3', 'Empty Test');
  assert.equal(parsed.artifacts.length, 0);
  assert.equal(parsed.prose, 'Hello!');
});
