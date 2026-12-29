import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_AGENT_SKILLS,
  GITHUB_EXTENSIONS,
  LIVE_CONNECTORS,
  buildActiveSkillsPromptSection,
  formatSkillMarkdown,
} from '../data/extensionsCatalog';

describe('extensionsCatalog integrity', () => {
  it('provides unique keyless live connectors and real GitHub HTTPS extension entries', () => {
    const connIds = new Set(LIVE_CONNECTORS.map((c) => c.id));
    assert.equal(connIds.size, LIVE_CONNECTORS.length);
    assert.ok(LIVE_CONNECTORS.length >= 6);
    for (const c of LIVE_CONNECTORS) {
      assert.equal(c.requiresKey, false);
      assert.ok(c.docsUrl.startsWith('https://'));
    }

    const repos = new Set(GITHUB_EXTENSIONS.map((e) => e.repo));
    assert.equal(repos.size, GITHUB_EXTENSIONS.length);
    assert.ok(GITHUB_EXTENSIONS.length >= 12);
    for (const e of GITHUB_EXTENSIONS) {
      assert.ok(e.url.startsWith('https://github.com/'));
    }
  });

  it('formats portable SKILL.md files with YAML frontmatter', () => {
    const md = formatSkillMarkdown(DEFAULT_AGENT_SKILLS[0]);
    assert.ok(md.startsWith('---\nname: frontend-craft'));
    assert.ok(md.includes('## Instructions'));
  });

  it('injects only enabled skills and live connectors into the prompt section', () => {
    const section = buildActiveSkillsPromptSection(DEFAULT_AGENT_SKILLS, ['github_search']);
    assert.ok(section.includes('Frontend Craft & Anti-Slop UI'));
    assert.ok(!section.includes('n8n Automation Blueprints'));
    assert.ok(section.includes('GitHub Repository Search'));
    assert.ok(section.includes('<untrusted_data>'));

    const empty = buildActiveSkillsPromptSection(
      DEFAULT_AGENT_SKILLS.map((s) => ({ ...s, enabled: false })),
      []
    );
    assert.equal(empty, '');
  });
});
