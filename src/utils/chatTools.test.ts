import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_AGENT_SKILLS } from '../data/extensionsCatalog';
import { planAutoRoute } from './autoRouter';
import { mergeToolOverrides, parseLeadingSlashCommands } from './chatTools';

describe('chatTools (simultaneous multi-tool & slash commands)', () => {
  it('allows running Browser, Sculta 3D, Swarm, Web, and Code together at once', () => {
    const autoPlan = planAutoRoute('Design a modular sensor station', {
      skills: DEFAULT_AGENT_SKILLS,
    });
    const merged = mergeToolOverrides(
      autoPlan,
      ['browser', 'sculta', 'swarm', 'sandbox', 'web', 'design'],
      'news.ycombinator.com'
    );
    assert.equal(merged.browserUrl, 'https://news.ycombinator.com');
    assert.equal(merged.shouldRunSculta, true);
    assert.equal(merged.shouldRunSwarm, true);
    assert.ok(merged.swarmAgentCount >= 4);
    assert.equal(merged.shouldIncludeSandboxHint, true);
    assert.equal(merged.shouldIncludeDesignHint, true);
    assert.equal(merged.shouldEnableWebSearch, true);
    assert.equal(merged.activeToolLabels.length, 6);
  });

  it('rejects private/loopback manual browser URLs safely', () => {
    const merged = mergeToolOverrides(null, ['browser'], 'http://127.0.0.1:8080/secret');
    assert.equal(merged.browserUrl, null);
  });

  it('parses stacked slash commands with inline URL right from chat text', () => {
    const parsed = parseLeadingSlashCommands(
      '/browse https://example.com /swarm /3d Design a tabletop stand'
    );
    assert.deepEqual(parsed.tools, ['browser', 'swarm', 'sculta']);
    assert.equal(parsed.extractedUrl, 'https://example.com');
    assert.equal(parsed.cleanedPrompt, 'Design a tabletop stand');
  });
});
