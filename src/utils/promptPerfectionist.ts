import type { PerfectionistLevel } from '../types/agent';

export type PromptDomain =
  | 'design-media'
  | 'video-motion'
  | 'spreadsheet-data'
  | 'presentation'
  | 'code-webapp'
  | 'audio-3d'
  | 'research'
  | 'writing-doc'
  | 'general';

export interface PerfectionistEnhancement {
  original: string;
  enhanced: string;
  level: PerfectionistLevel;
  domain: PromptDomain;
  domainLabel: string;
  alreadyDetailed: boolean;
  addedSpecs: string[];
}

interface DomainBlueprint {
  label: string;
  keywords: RegExp;
  deliverableSpec: string;
  qualityBar: string[];
  selfReview: string[];
}

const DOMAIN_BLUEPRINTS: Record<PromptDomain, DomainBlueprint> = {
  'video-motion': {
    label: 'Motion & Video',
    keywords: /\b(video|reel|animation|animate|promo\s+reel|kinetic|trailer|motion|intro|outro|webm|mp4)\b/i,
    deliverableSpec:
      'Emit a complete `<artifact type="video-canvas">` script (1280×720 or requested aspect ratio, 30 fps, 5s unless specified) implementing smooth `renderFrame(ctx, width, height, t, duration)` motion graphics.',
    qualityBar: [
      'Choreograph smooth easing (ease-out / cubic), clear focal anchor, and legible beat-by-beat pacing (hook → core message → CTA/outro).',
      'Maintain strong foreground/background contrast, safe margins (≥8%), and zero clipped or overlapping text at every timestamp `t`.',
      'Use a cohesive 2–3 color palette with subtle ambient depth (rings, grid, or geometry) — no visual clutter or harsh strobing.',
    ],
    selfReview: [
      'Mentally scrub t = 0s, 0.25×duration, 0.5×duration, 0.75×duration, and end frame to confirm every glyph stays inside bounds.',
      'Confirm zero undefined variables, valid Canvas2D calls, and smooth looping/closing frame.',
    ],
  },
  'design-media': {
    label: 'Design & Graphics',
    keywords: /\b(poster|flyer|banner|logo|icon|svg|thumbnail|infographic|diagram|cover|social\s+post|story|card|brand|illustration|artwork|image|png|draw|visual)\b/i,
    deliverableSpec:
      'Emit a finished `<artifact type="image-svg">` (crisp scalable vector) or `<artifact type="image-canvas">` (painterly/procedural PNG) at an appropriate standard aspect ratio (e.g., 1080×1350 for posters, 1080×1080 for square, 1280×720 for thumbnails).',
    qualityBar: [
      'Enforce studio-grade visual hierarchy: clear kicker → dominant headline → concise supporting copy → clean footer/CTA metadata.',
      'Calculate line breaks and safe padding (≥8% margin) so no text ever crowds or clips near edges.',
      'Apply a restrained, cohesive color palette with WCAG AA+ readability, balanced negative space, and geometric precision.',
    ],
    selfReview: [
      'Verify valid XML/SVG syntax (escaped `&`, `<`, `>`), matching `viewBox`, and crisp proportions.',
      'Confirm every fact, date, name, and number from the user command appears accurately with zero invented details.',
    ],
  },
  'spreadsheet-data': {
    label: 'Spreadsheet & Analysis',
    keywords: /\b(spreadsheet|excel|xlsx|csv|budget|tracker|savings|sheet|table|pivot|forecast|financial|profit|revenue|expense|cost|calculate|formula|chart|data|analytics|metrics|kpi)\b/i,
    deliverableSpec:
      'Emit a valid JSON `<artifact type="spreadsheet">` workbook containing structured columns, realistic clearly-labeled rows (or exact user figures), live Excel formulas (`=SUM`, `=AVERAGE`, `=IF`, arithmetic), and a matching chart.',
    qualityBar: [
      'Never hardcode totals, averages, margins, or percentages — compute every derived cell with live 1-based Excel formulas.',
      'Include a concise executive summary highlighting the key takeaways, assumptions, and action items.',
      'Verify consistent currency/units, sensible rounding, and clear category labels; flag any assumptions explicitly.',
    ],
    selfReview: [
      'Check every formula reference aligns with the exact 1-based row indices (Row 1 = `rows[0]`) and column letters.',
      'Verify valid JSON with zero trailing commas, no circular references, and accurate chart column indices.',
    ],
  },
  presentation: {
    label: 'Presentation Deck',
    keywords: /\b(slide|slides|deck|pitch|presentation|pptx|powerpoint|keynote)\b/i,
    deliverableSpec:
      'Emit a valid JSON `<artifact type="presentation">` slide deck with varied layouts (`title`, `metric`, `bullets`, `split`, `closing`), crisp slide titles, scannable bullets, and practical speaker notes for every slide.',
    qualityBar: [
      'Structure a persuasive narrative arc: hook/problem → insight/solution → proof/metrics → plan → clear next steps.',
      'Keep slides concise (≤5 short bullets, strong headline takeaways) — put extra depth inside speaker notes.',
      'Pick a cohesive theme (`cobalt`, `slate`, `emerald`, or `sand`) suited to the audience.',
    ],
    selfReview: [
      'Confirm valid JSON structure and balanced slide count (typically 6–10 slides unless requested otherwise).',
      'Ensure no repetitive filler bullets and no fabricated statistics.',
    ],
  },
  'code-webapp': {
    label: 'App & Engineering',
    keywords: /\b(app|website|webpage|web\s+app|html|css|javascript|typescript|python|sql|script|code|api|dashboard|game|timer|calculator|quiz|portfolio|landing\s+page|tracker\s+app|tool|debug|refactor|build|component)\b/i,
    deliverableSpec:
      'Emit a complete, self-contained runnable deliverable (`<artifact type="webapp">` for interactive browser UIs/tools, or `<artifact type="code">` with explicit language for scripts/modules). Zero placeholders or TODOs.',
    qualityBar: [
      'Design a polished, responsive layout with strong typographic hierarchy, accessible contrast, clear hover/focus states, and intuitive empty/error handling.',
      'Write clean, modular, edge-case-safe logic with proper input validation, keyboard accessibility, and graceful fallbacks.',
      'Use safe DOM practices (no raw unsanitized HTML injection) and persist user state cleanly in `localStorage` where appropriate.',
    ],
    selfReview: [
      'Mentally trace every user flow, button click, edge case (empty input, zero/negative values, mobile width), and event listener.',
      'Confirm zero syntax errors, zero undefined variables, and immediate first-load usability.',
    ],
  },
  'audio-3d': {
    label: 'Audio & 3D Scene',
    keywords: /\b(audio|music|beat|loop|sound|synth|song|melody|wav|chime|podcast\s+intro|3d|three\.?js|model|mesh|scooter|sculpt|scene|render\s+3d)\b/i,
    deliverableSpec:
      'Emit a complete executable `<artifact type="audio-webaudio">` synthesizer script (playable & downloadable `.wav`) or `<artifact type="model-3d">` procedural Three.js scene with interactive orbitable camera.',
    qualityBar: [
      'For audio: balance gain staging (avoid clipping), smooth attack/release envelopes, cohesive musical key/tempo, and clean loop boundaries.',
      'For 3D: compose well-proportioned grouped geometry, believable PBR materials/roughness, three-point lighting, grounding shadows, and gentle idle animation.',
    ],
    selfReview: [
      'Verify all Web Audio nodes connect to `ctx.destination` or all Three.js meshes attach cleanly to `scene`.',
      'Confirm zero NaN coordinates, clipping gains, or runtime API typos.',
    ],
  },
  research: {
    label: 'Research & Strategy',
    keywords: /\b(research|compare|comparison|market|competitor|scholarships?|news|latest|current|fact[- ]?check|source|cite|citation|analyze|analysis|pros\s+and\s+cons|benchmark|strategy|business\s+model|business\s+plan)\b/i,
    deliverableSpec:
      'Deliver a well-structured `<artifact type="document">` report (plus concise chat summary) organized with Executive Summary, structured comparison tables, trade-offs, recommendation, and verifiable sources.',
    qualityBar: [
      'Clearly separate verified facts, reasoned estimates, and open unknowns — never fabricate statistics, URLs, or citations.',
      'Cover key risks, constraints, costs, alternatives, and concrete prioritized next steps.',
      'Write in clear, crisp, decision-ready prose tailored to the user’s implied goal and audience.',
    ],
    selfReview: [
      'Confirm every recommendation connects directly to evidence or explicit reasoning.',
      'Check dates, numbers, and internal consistency across prose and tables.',
    ],
  },
  'writing-doc': {
    label: 'Writing & Documents',
    keywords: /\b(write|draft|email|essay|proposal|resume|cv|cover\s+letter|report|letter|contract|script|post|caption|bio|story|summary|summarize|rewrite|proofread|translate|sop|checklist|plan|schedule|itinerary|guide|study\s+plan)\b/i,
    deliverableSpec:
      'Provide a ready-to-use finished draft inside `<artifact type="document">` (Markdown cleanly exportable to Word/HTML/PDF) and a brief note highlighting key choices or optional variations.',
    qualityBar: [
      'Match tone, clarity, structure, and length precisely to the audience and purpose.',
      'Eliminate filler, vague clichés, and awkward phrasing; use sharp headings, scannable bullets, and strong verbs.',
      'Preserve every name, date, figure, and requirement given by the user without omitting details.',
    ],
    selfReview: [
      'Proofread grammar, spelling, readability, formatting consistency, and logical flow from opening line to closing CTA.',
    ],
  },
  general: {
    label: 'Precision Task',
    keywords: /.*/,
    deliverableSpec:
      'Produce the most useful finished result directly — include a crisp `<plan>` for multi-step work and emit a downloadable `<artifact>` whenever a document, table, chart, visual, deck, or runnable script adds real value.',
    qualityBar: [
      'Interpret the user’s goal generously and address implicit essentials (audience, edge cases, practical next steps) without rambling.',
      'Explain complex ideas clearly using concrete examples, structured sections, and accurate terminology.',
      'Stay strictly accurate: state assumptions plainly, avoid filler, and never fabricate facts or claim actions you did not execute.',
    ],
    selfReview: [
      'Verify every part of the user’s request is fully answered with complete, actionable, error-free output.',
    ],
  },
};

const DOMAIN_ORDER: PromptDomain[] = [
  'video-motion',
  'spreadsheet-data',
  'presentation',
  'audio-3d',
  'code-webapp',
  'design-media',
  'research',
  'writing-doc',
  'general',
];

export function detectPromptDomain(rawText: string): PromptDomain {
  const text = rawText.trim();
  let bestDomain: PromptDomain = 'general';
  let bestScore = 0;

  for (const domain of DOMAIN_ORDER) {
    if (domain === 'general') continue;
    const rx = DOMAIN_BLUEPRINTS[domain].keywords;
    const globalRx = new RegExp(rx.source, 'gi');
    const allMatches = text.match(globalRx)?.length ?? 0;
    if (allMatches === 0) continue;
    const firstIdx = text.search(rx);
    const positionBonus = firstIdx >= 0 ? 2.5 / (1 + firstIdx / 16) : 0;
    // Slight preference for specific output formats over generic writing/research verbs
    const specificityBonus =
      domain === 'video-motion' || domain === 'presentation' || domain === 'audio-3d' ? 0.35 : 0;
    const score = allMatches + positionBonus + specificityBonus;
    if (score > bestScore) {
      bestScore = score;
      bestDomain = domain;
    }
  }
  return bestDomain;
}

export function isAlreadyDetailedPrompt(rawText: string): boolean {
  const trimmed = rawText.trim();
  const hasStructure = /(^|\n)\s*(#{1,3}\s|[-*]\s|\d+\.\s)/m.test(trimmed);
  const hasQualityTag = /\[PERFECTIONIST BRIEF\]|ACCEPTANCE CRITERIA|SELF-VERIFICATION/i.test(trimmed);
  return hasQualityTag || (trimmed.length >= 420 && hasStructure);
}

function extractExplicitDetails(rawText: string): string[] {
  const notes: string[] = [];
  if (/\b(\d{4}|monday|tuesday|wednesday|thursday|friday|saturday|sunday|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|am|pm|today|tomorrow|week|month)\b/i.test(rawText)) {
    notes.push('Preserve every specified date, time, and deadline verbatim.');
  }
  if (/(\$|€|£|rs\.?|lkr|usd|inr|\d+%|\d{1,3}(?:,\d{3})+)/i.test(rawText)) {
    notes.push('Preserve exact amounts, currencies, and percentages without altering values.');
  }
  if (/"[^"]+"|'[^']+'/.test(rawText)) {
    notes.push('Keep quoted titles, names, and exact phrasing verbatim.');
  }
  return notes;
}

export function enhancePromptAsPerfectionist(
  rawText: string,
  level: PerfectionistLevel,
  attachmentCount = 0
): PerfectionistEnhancement {
  const original = rawText.trim();
  const domain = detectPromptDomain(original);
  const blueprint = DOMAIN_BLUEPRINTS[domain];

  if (!original || level === 'off') {
    return {
      original,
      enhanced: original,
      level: 'off',
      domain,
      domainLabel: blueprint.label,
      alreadyDetailed: false,
      addedSpecs: [],
    };
  }

  const alreadyDetailed = isAlreadyDetailedPrompt(original);
  const explicitRules = extractExplicitDetails(original);
  const attachmentClause =
    attachmentCount > 0
      ? `Inspect all ${attachmentCount} attached file${attachmentCount === 1 ? '' : 's'} thoroughly and ground your output in their actual contents.`
      : '';

  if (alreadyDetailed) {
    const appendixLines = [
      '---',
      'FINAL PERFECTIONIST AUDIT:',
      ...blueprint.selfReview.map((s) => `- ${s}`),
      ...(attachmentClause ? [`- ${attachmentClause}`] : []),
      '- Ensure zero placeholders, zero fabricated facts, and complete deliverable readiness on the first pass.',
    ];
    return {
      original,
      enhanced: `${original}\n\n${appendixLines.join('\n')}`,
      level,
      domain,
      domainLabel: blueprint.label,
      alreadyDetailed: true,
      addedSpecs: ['Final verification rubric appended (input was already structured).'],
    };
  }

  if (level === 'sharp') {
    const addedSpecs = [
      `Domain blueprint: ${blueprint.label}`,
      'Deliverable format & technical spec',
      'Top quality & accuracy checks',
    ];
    const parts = [
      `USER REQUEST:\n${original}`,
      `EXECUTION STANDARD (SHARP · ${blueprint.label.toUpperCase()}):\n- Deliverable: ${blueprint.deliverableSpec}\n- Quality bar: ${blueprint.qualityBar[0]}\n- Verification: ${blueprint.selfReview[0]}${attachmentClause ? `\n- Attachments: ${attachmentClause}` : ''}${explicitRules.length ? `\n- Exact details: ${explicitRules.join(' ')}` : ''}`,
    ];
    return {
      original,
      enhanced: parts.join('\n\n'),
      level,
      domain,
      domainLabel: blueprint.label,
      alreadyDetailed: false,
      addedSpecs,
    };
  }

  // Full Perfectionist Mode
  const sections: string[] = [
    `[PERFECTIONIST BRIEF · ${blueprint.label.toUpperCase()}]`,
    `CORE OBJECTIVE:\n${original}`,
    `DELIVERABLE SPECIFICATION:\n${blueprint.deliverableSpec}${attachmentClause ? `\n${attachmentClause}` : ''}`,
    `QUALITY & CRAFT STANDARDS:\n${blueprint.qualityBar.map((item) => `- ${item}`).join('\n')}${
      explicitRules.length ? `\n${explicitRules.map((r) => `- ${r}`).join('\n')}` : ''
    }`,
    `MANDATORY SELF-REVIEW BEFORE REPLYING:\n${blueprint.selfReview.map((item) => `- ${item}`).join('\n')}\n- Eliminate placeholders, TODOs, vague generalities, and broken formatting — ship a first-prize, exhibition-ready result.\n- Stay strictly honest: never fabricate citations, numbers, or actions you did not actually execute.`,
  ];

  const addedSpecs = [
    `Tailored ${blueprint.label} specification`,
    `${blueprint.qualityBar.length} craft & quality standards`,
    ...(explicitRules.length ? ['Preserved dates, figures & quoted terms'] : []),
    ...(attachmentClause ? ['Grounded attached-file inspection rule'] : []),
    'Mandatory pre-delivery self-review rubric',
  ];

  return {
    original,
    enhanced: sections.join('\n\n'),
    level,
    domain,
    domainLabel: blueprint.label,
    alreadyDetailed: false,
    addedSpecs,
  };
}
