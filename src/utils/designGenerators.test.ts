import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DESIGN_PALETTES,
  DESIGN_SYSTEM_PRESETS,
  POSTER_FORMATS,
  computeContrastRatio,
  escapeXml,
  generateDesignTokensCss,
  generateLogoMarks,
  generateMotionCanvasScript,
  generatePosterSvg,
  generateTonalScale,
  wcagRating,
} from './designGenerators.ts';

describe('designGenerators core math & escaping', () => {
  it('computes exact WCAG contrast ratios and ratings', () => {
    assert.equal(computeContrastRatio('#000000', '#FFFFFF'), 21);
    assert.equal(wcagRating(21), 'AAA');
    assert.equal(wcagRating(5.0), 'AA');
    assert.equal(wcagRating(3.5), 'AA Large');
    assert.equal(wcagRating(2.1), 'Fail');
  });

  it('generates 6-step tonal scales and valid CSS tokens', () => {
    const scale = generateTonalScale('#3B82F6');
    assert.equal(scale.length, 6);
    assert.equal(scale[3].step, '500');
    assert.equal(scale[3].hex, '#3B82F6');

    const css = generateDesignTokensCss('Nova Studio', '#3B82F6', '#10B981');
    assert.ok(css.includes('--color-primary-500: #3B82F6;'));
    assert.ok(css.includes('--color-accent-500: #10B981;'));
    assert.ok(css.includes('.dark'));
  });

  it('escapes XML/HTML injection payloads inside generated SVGs and logos', () => {
    assert.equal(escapeXml('<script>"x"</script>'), '&lt;script&gt;&quot;x&quot;&lt;/script&gt;');
    const svg = generatePosterSvg({
      kicker: '<img src=x>',
      headline: 'Hello <script>alert(1)</script>',
      subheadline: 'Safe & clean',
      meta: '2026',
      cta: 'Join',
      formatId: POSTER_FORMATS[0].id,
      paletteId: DESIGN_PALETTES[0].id,
      layout: 'geometric-orbital',
      scale: 'm',
      showGrid: true,
    });
    assert.ok(svg.startsWith('<svg '));
    assert.ok(!svg.includes('<script>'));
    assert.ok(svg.includes('&lt;script&gt;'));

    const logos = generateLogoMarks('Atelier', '#111827', '#3B82F6');
    assert.equal(logos.length, 3);
    for (const logo of logos) {
      assert.ok(logo.svg.startsWith('<svg '));
    }
  });

  it('generates executable motion scripts and includes 6 layout presets', () => {
    const script = generateMotionCanvasScript('Launch Day', 'Live Friday', 'midnight-cobalt', 'pulse-rings');
    assert.ok(script.includes('ctx.fillText("Launch Day"'));
    assert.ok(script.includes('Math.PI * 2'));
    assert.equal(DESIGN_SYSTEM_PRESETS.length, 6);
  });
});
