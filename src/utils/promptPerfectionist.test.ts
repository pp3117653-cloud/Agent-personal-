import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  detectPromptDomain,
  enhancePromptAsPerfectionist,
  isAlreadyDetailedPrompt,
} from './promptPerfectionist';

describe('promptPerfectionist engine', () => {
  it('classifies short casual commands into accurate specialist domains', () => {
    assert.equal(detectPromptDomain('make a poster for bake sale'), 'design-media');
    assert.equal(detectPromptDomain('5s promo video for tech fest'), 'video-motion');
    assert.equal(detectPromptDomain('monthly budget sheet'), 'spreadsheet-data');
    assert.equal(detectPromptDomain('pitch deck for coffee startup'), 'presentation');
    assert.equal(detectPromptDomain('build a pomodoro timer web app'), 'code-webapp');
    assert.equal(detectPromptDomain('create a lo-fi audio loop'), 'audio-3d');
    assert.equal(detectPromptDomain('research scholarships 2027'), 'research');
    assert.equal(detectPromptDomain('write an email to my teacher'), 'writing-doc');
    assert.equal(detectPromptDomain('explain photosynthesis simply'), 'general');
    assert.equal(detectPromptDomain('poster for bake sale friday 3pm budget Rs. 5,000'), 'design-media');
    assert.equal(detectPromptDomain('budget tracker spreadsheet for our bake sale poster'), 'spreadsheet-data');
  });

  it('returns the exact raw prompt unchanged when level is off', () => {
    const raw = 'make a poster';
    const result = enhancePromptAsPerfectionist(raw, 'off');
    assert.equal(result.enhanced, raw);
    assert.equal(result.level, 'off');
    assert.equal(result.addedSpecs.length, 0);
  });

  it('upgrades short commands with domain specs, exact-detail preservation, and self-review', () => {
    const raw = 'make a flyer for "Robotics Night" Friday 6 PM budget Rs. 15,000';
    const sharp = enhancePromptAsPerfectionist(raw, 'sharp');
    const perfect = enhancePromptAsPerfectionist(raw, 'perfectionist', 2);

    assert.ok(sharp.enhanced.includes(raw));
    assert.ok(perfect.enhanced.includes('[PERFECTIONIST BRIEF · DESIGN & GRAPHICS]'));
    assert.ok(perfect.enhanced.includes(raw));
    assert.ok(perfect.enhanced.includes('2 attached files'));
    assert.ok(perfect.enhanced.includes('Preserve every specified date'));
    assert.ok(perfect.enhanced.includes('Preserve exact amounts'));
    assert.ok(perfect.enhanced.includes('Keep quoted titles'));
    assert.ok(perfect.enhanced.includes('MANDATORY SELF-REVIEW'));
    assert.ok(perfect.enhanced.length > sharp.enhanced.length);
  });

  it('avoids bloating already detailed structured prompts', () => {
    const longDetailed = `# Goal\nBuild a comprehensive quarterly analytics dashboard.\n- Include KPI summary cards\n- Include monthly trend line chart\n- Include filterable region table\n- Ensure responsive layout for mobile and desktop viewports\n- Include CSV export functionality for filtered rows\n- Use high contrast color palette and crisp monospace numerals for all currency values\n- Add keyboard navigation and ARIA labels on interactive controls\n- Provide clear empty and loading states across every widget and filter option`;
    assert.equal(isAlreadyDetailedPrompt(longDetailed), true);
    const result = enhancePromptAsPerfectionist(longDetailed, 'perfectionist');
    assert.equal(result.alreadyDetailed, true);
    assert.ok(result.enhanced.includes('FINAL PERFECTIONIST AUDIT'));
    assert.ok(!result.enhanced.includes('[PERFECTIONIST BRIEF'));
  });
});
