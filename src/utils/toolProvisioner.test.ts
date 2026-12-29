import assert from 'node:assert/strict';
import test from 'node:test';
import {
  analyzeTaskToolNeeds,
  buildAdaptiveToolPrompt,
  describeToolsForUnlock,
} from './toolProvisioner';

test('analyzeTaskToolNeeds grants focused 3D tools and defers unrelated tools', () => {
  const plan = analyzeTaskToolNeeds({
    prompt: 'Design a beveled 3D mounting bracket with 4 bolt holes in Sculta CAD',
  });
  assert.ok(plan.grantedTools.includes('sculta_spec'));
  assert.ok(plan.grantedTools.includes('sculta_render'));
  assert.ok(plan.grantedTools.includes('request_tools'));
  assert.equal(plan.usedFallbackStarter, false);
  assert.ok(plan.deferredTools.includes('reminder_create'));
});

test('analyzeTaskToolNeeds grants web + API tools for live queries', () => {
  const plan = analyzeTaskToolNeeds({
    prompt: 'Fetch the latest USD to EUR exchange rate from a live API and search news',
  });
  assert.ok(plan.grantedTools.includes('api_call'));
  assert.ok(plan.grantedTools.includes('api_search'));
  assert.ok(plan.grantedTools.includes('web_search'));
  assert.ok(plan.grantedTools.includes('request_tools'));
});

test('analyzeTaskToolNeeds falls back to lightweight starter kit plus request_tools', () => {
  const plan = analyzeTaskToolNeeds({
    prompt: 'Help me brainstorm a catchy tagline for my science club',
  });
  assert.equal(plan.usedFallbackStarter, true);
  assert.ok(plan.grantedTools.includes('request_tools'));
  assert.ok(plan.deferredTools.length >= 8);
});

test('buildAdaptiveToolPrompt lists granted schemas and deferred on-demand directory', () => {
  const prompt = buildAdaptiveToolPrompt({
    grantedTools: ['sculta_render', 'request_tools'],
    worldState: {
      currentPath: '/chat',
      deliverablesCount: 9,
      memoryCount: 3,
      remindersCount: 1,
      connectedPairedCount: 2,
      armedApiCount: 18,
      savedScultaCount: 4,
    },
  });
  assert.ok(prompt.includes('sculta_render'));
  assert.ok(prompt.includes('Available on demand'));
  assert.ok(prompt.includes('9 saved deliverables'));
  assert.ok(prompt.includes('18 armed live APIs'));
});

test('describeToolsForUnlock separates valid and unknown tool names', () => {
  const res = describeToolsForUnlock(['api_call', 'memory_save', 'fake_tool']);
  assert.deepEqual(res.unlocked, ['api_call', 'memory_save']);
  assert.deepEqual(res.unknown, ['fake_tool']);
  assert.ok(res.schemaBlock.includes('api_call'));
  assert.ok(res.schemaBlock.includes('memory_save'));
});
