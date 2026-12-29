import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  AGENT_SCOPE_BOUNDARIES,
  BUILD_FROM_ZERO_BLUEPRINTS,
  CATALOG_CATEGORIES,
  COMBINED_STARTUP_WORKFLOW_STEPS,
  CORE_PILLARS,
  EXECUTION_METHODS,
  buildCatalogTaskPrompt,
  filterCatalogCategories,
} from './capabilityCatalog.ts';

describe('capabilityCatalog integrity', () => {
  it('contains 26 lettered categories A-Z and 200 sequential tasks', () => {
    assert.equal(CATALOG_CATEGORIES.length, 26);
    const nums = CATALOG_CATEGORIES.flatMap((c) => c.tasks.map((t) => t.num));
    assert.equal(nums.length, 200);
    for (let i = 0; i < 200; i++) {
      assert.equal(nums[i], i + 1, `Expected task #${i + 1} at index ${i}`);
    }
  });

  it('includes 6 core pillars, 12 methods, 10 blueprints, 14 workflow steps, and 6 scope items', () => {
    assert.equal(CORE_PILLARS.length, 6);
    for (const pillar of CORE_PILLARS) {
      assert.ok(pillar.bullets.length >= 3);
      assert.ok(pillar.starterPrompt.length > 20);
    }
    assert.equal(EXECUTION_METHODS.length, 12);
    assert.equal(BUILD_FROM_ZERO_BLUEPRINTS.length, 10);
    assert.equal(COMBINED_STARTUP_WORKFLOW_STEPS.length, 14);
    assert.equal(AGENT_SCOPE_BOUNDARIES.length, 6);
  });

  it('filters catalog by query and group accurately', () => {
    const byQuery = filterCatalogCategories(CATALOG_CATEGORIES, 'compound interest', 'All');
    assert.equal(byQuery.length, 1);
    assert.equal(byQuery[0].code, 'H');
    assert.equal(byQuery[0].tasks.length, 1);
    assert.equal(byQuery[0].tasks[0].num, 69);

    const byGroup = filterCatalogCategories(CATALOG_CATEGORIES, '', 'Apps & Advanced');
    assert.deepEqual(
      byGroup.map((c) => c.code),
      ['W', 'X', 'Z']
    );

    const byCategoryTitle = filterCatalogCategories(CATALOG_CATEGORIES, 'cybersecurity', 'All');
    assert.equal(byCategoryTitle.length, 1);
    assert.equal(byCategoryTitle[0].code, 'S');
    assert.equal(byCategoryTitle[0].tasks.length, 6);

    const byCategoryCode = filterCatalogCategories(CATALOG_CATEGORIES, 'z', 'All');
    assert.ok(byCategoryCode.some((c) => c.code === 'Z' && c.tasks.length === 5));
  });

  it('builds a clean workspace prompt for a catalog task', () => {
    const prompt = buildCatalogTaskPrompt('Finance & Economics', 'Calculate compound interest.');
    assert.match(prompt, /calculate compound interest/i);
    assert.match(prompt, /Finance & Economics/);
  });
});
