import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  clampAgentCount,
  buildSwarmPlan,
  buildSynthesisPrompt,
  exportSwarmMarkdown,
  runWithBoundedConcurrency,
} from './swarmEngine';

describe('swarmEngine (1-100 multi-agent orchestrator)', () => {
  it('clamps requested agent counts strictly between 1 and 100', () => {
    assert.equal(clampAgentCount(0), 1);
    assert.equal(clampAgentCount(-12), 1);
    assert.equal(clampAgentCount(1), 1);
    assert.equal(clampAgentCount(25), 25);
    assert.equal(clampAgentCount(100), 100);
    assert.equal(clampAgentCount(999), 100);
  });

  it('generates exact counts from 1 to 100 with unique IDs and synthesis wave', () => {
    const single = buildSwarmPlan('Quick bug fix', 1);
    assert.equal(single.length, 1);
    assert.equal(single[0].id, 'A-001');

    const hundred = buildSwarmPlan('Launch a nationwide edtech platform', 100);
    assert.equal(hundred.length, 100);
    const ids = new Set(hundred.map((a) => a.id));
    assert.equal(ids.size, 100);
    assert.equal(hundred[99].role, 'Master Synthesizer');
    assert.equal(hundred[99].wave, 3);
  });

  it('executes bounded concurrency without exceeding limit and honors abort signal', async () => {
    let active = 0;
    let peak = 0;
    const processed: number[] = [];
    const controller = new AbortController();

    await runWithBoundedConcurrency(
      [1, 2, 3, 4, 5, 6, 7, 8],
      3,
      async (item) => {
        active += 1;
        peak = Math.max(peak, active);
        await new Promise((r) => setTimeout(r, 10));
        processed.push(item);
        active -= 1;
        if (processed.length === 4) controller.abort();
      },
      controller.signal
    );

    assert.ok(peak <= 3);
    assert.ok(processed.length >= 4 && processed.length < 8);
  });

  it('builds clean synthesis prompts and Markdown exports', () => {
    const plan = buildSwarmPlan('Design solar drone', 3);
    plan[0].status = 'completed';
    plan[0].output = 'Frame mass under 1.2 kg.';
    const synthPrompt = buildSynthesisPrompt('Design solar drone', plan);
    assert.ok(synthPrompt.includes('Frame mass under 1.2 kg.'));
    assert.ok(synthPrompt.includes('1 of 3'));

    const md = exportSwarmMarkdown('Design solar drone', plan, 'Summary ready.');
    assert.ok(md.includes('# Multi-Agent Swarm Report (3 agents)'));
    assert.ok(md.includes('Summary ready.'));
  });
});
