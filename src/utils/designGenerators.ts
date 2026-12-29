export interface DesignPalette {
  id: string;
  name: string;
  bg: string;
  surface: string;
  primary: string;
  accent: string;
  text: string;
  muted: string;
}

export const DESIGN_PALETTES: DesignPalette[] = [
  {
    id: 'midnight-cobalt',
    name: 'Midnight Cobalt',
    bg: '#0B1120',
    surface: '#131D36',
    primary: '#3B82F6',
    accent: '#38BDF8',
    text: '#F8FAFC',
    muted: '#94A3B8',
  },
  {
    id: 'swiss-editorial',
    name: 'Swiss Editorial',
    bg: '#F8F7F4',
    surface: '#EFECE6',
    primary: '#111827',
    accent: '#DC2626',
    text: '#111827',
    muted: '#57534E',
  },
  {
    id: 'forest-studio',
    name: 'Forest Studio',
    bg: '#0F1F1A',
    surface: '#173028',
    primary: '#10B981',
    accent: '#A7F3D0',
    text: '#ECFDF5',
    muted: '#86B6A5',
  },
  {
    id: 'warm-sand',
    name: 'Architectural Sand',
    bg: '#FAF8F5',
    surface: '#F0ECE4',
    primary: '#1C1917',
    accent: '#B45309',
    text: '#1C1917',
    muted: '#78716C',
  },
  {
    id: 'carbon-mono',
    name: 'Carbon Monochrome',
    bg: '#111113',
    surface: '#1C1C20',
    primary: '#FFFFFF',
    accent: '#A1A1AA',
    text: '#FAFAFA',
    muted: '#A1A1AA',
  },
  {
    id: 'cobalt-paper',
    name: 'Blueprint Paper',
    bg: '#F4F7FB',
    surface: '#E5ECF6',
    primary: '#1D4ED8',
    accent: '#0F172A',
    text: '#0F172A',
    muted: '#475569',
  },
];

export interface PosterFormat {
  id: string;
  label: string;
  width: number;
  height: number;
}

export const POSTER_FORMATS: PosterFormat[] = [
  { id: 'poster-4x5', label: 'Poster 4:5', width: 1080, height: 1350 },
  { id: 'square-1x1', label: 'Square 1:1', width: 1080, height: 1080 },
  { id: 'story-9x16', label: 'Reel / Story 9:16', width: 1080, height: 1920 },
  { id: 'thumb-16x9', label: 'Thumbnail 16:9', width: 1280, height: 720 },
  { id: 'banner-3x1', label: 'Banner 3:1', width: 1500, height: 500 },
];

export type PosterLayout =
  | 'minimal-type'
  | 'geometric-orbital'
  | 'split-grid'
  | 'swiss-poster'
  | 'editorial-frame';

export interface PosterSpec {
  kicker: string;
  headline: string;
  subheadline: string;
  meta: string;
  cta: string;
  formatId: string;
  paletteId: string;
  layout: PosterLayout;
  scale: 's' | 'm' | 'l' | 'xl';
  showGrid: boolean;
}

export function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function wrapTextLines(text: string, maxChars: number, maxLines: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let current = '';
  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars || !current) {
      current = candidate;
    } else if (lines.length < maxLines - 1) {
      lines.push(current);
      current = word;
    } else {
      // Last allowed line: append ellipsis only if truly truncated
      lines.push(`${current}…`);
      current = '';
      break;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, maxLines);
}

export function generatePosterSvg(spec: PosterSpec): string {
  const format = POSTER_FORMATS.find((f) => f.id === spec.formatId) ?? POSTER_FORMATS[0];
  const palette = DESIGN_PALETTES.find((p) => p.id === spec.paletteId) ?? DESIGN_PALETTES[0];
  const { width: w, height: h } = format;
  const pad = Math.round(Math.min(w, h) * 0.085);
  const scaleMul = { s: 0.8, m: 0.94, l: 1.08, xl: 1.22 }[spec.scale];
  const isWide = w / h >= 1.7;

  const headlineSize = Math.round(Math.min(w, h) * (isWide ? 0.14 : 0.09) * scaleMul);
  const subSize = Math.round(Math.min(w, h) * (isWide ? 0.044 : 0.03));
  const kickerSize = Math.round(Math.min(w, h) * (isWide ? 0.032 : 0.022));
  const metaSize = Math.round(Math.min(w, h) * (isWide ? 0.032 : 0.021));

  const usableWidth = isWide ? w * 0.62 - pad : w - pad * 2;
  const maxHeadlineChars = Math.max(10, Math.floor(usableWidth / (headlineSize * 0.63)));
  const maxSubChars = Math.max(20, Math.floor((w - pad * 2) / (subSize * 0.56)));
  const headlineLines = wrapTextLines(spec.headline || 'Untitled Concept', maxHeadlineChars, isWide ? 2 : 4);
  const subLines = wrapTextLines(spec.subheadline || '', maxSubChars, isWide ? 2 : 3);

  const gridOverlay = spec.showGrid
    ? `<g opacity="0.16" stroke="${palette.accent}" stroke-width="1">
        <line x1="${w * 0.25}" y1="0" x2="${w * 0.25}" y2="${h}" />
        <line x1="${w * 0.5}" y1="0" x2="${w * 0.5}" y2="${h}" />
        <line x1="${w * 0.75}" y1="0" x2="${w * 0.75}" y2="${h}" />
        <line x1="0" y1="${h * 0.25}" x2="${w}" y2="${h * 0.25}" />
        <line x1="0" y1="${h * 0.5}" x2="${w}" y2="${h * 0.5}" />
        <line x1="0" y1="${h * 0.75}" x2="${w}" y2="${h * 0.75}" />
        <rect x="${pad}" y="${pad}" width="${w - pad * 2}" height="${h - pad * 2}" fill="none" stroke-dasharray="8 8" />
      </g>`
    : '';

  let motif = '';
  if (spec.layout === 'geometric-orbital') {
    const cx = isWide ? w * 0.8 : w * 0.5;
    const cy = isWide ? h * 0.5 : h * 0.34;
    const r = Math.min(w, h) * (isWide ? 0.32 : 0.24);
    motif = `<g>
      <circle cx="${cx}" cy="${cy}" r="${r * 1.15}" fill="${palette.primary}" opacity="0.12" />
      <ellipse cx="${cx}" cy="${cy}" rx="${r * 1.15}" ry="${r * 0.42}" transform="rotate(-24 ${cx} ${cy})" fill="none" stroke="${palette.accent}" stroke-width="3" opacity="0.8" />
      <ellipse cx="${cx}" cy="${cy}" rx="${r * 1.15}" ry="${r * 0.42}" transform="rotate(34 ${cx} ${cy})" fill="none" stroke="${palette.primary}" stroke-width="3" opacity="0.7" />
      <circle cx="${cx}" cy="${cy}" r="${r * 0.22}" fill="${palette.accent}" />
    </g>`;
  } else if (spec.layout === 'split-grid') {
    motif = `<g>
      <rect x="${isWide ? w * 0.66 : 0}" y="${isWide ? 0 : h * 0.62}" width="${isWide ? w * 0.34 : w}" height="${isWide ? h : h * 0.38}" fill="${palette.surface}" />
      <rect x="${isWide ? w * 0.72 : pad}" y="${isWide ? pad : h * 0.68}" width="${isWide ? w * 0.22 : w * 0.34}" height="${isWide ? h * 0.36 : h * 0.14}" rx="12" fill="${palette.primary}" opacity="0.85" />
      <circle cx="${isWide ? w * 0.83 : w * 0.78}" cy="${isWide ? h * 0.72 : h * 0.76}" r="${Math.min(w, h) * 0.11}" fill="${palette.accent}" opacity="0.9" />
    </g>`;
  } else if (spec.layout === 'swiss-poster') {
    const unit = Math.min(w, h) * 0.14;
    motif = `<g>
      <rect x="${w - pad - unit * 2.2}" y="${pad}" width="${unit * 2.2}" height="${unit * 0.35}" fill="${palette.accent}" />
      <circle cx="${w - pad - unit}" cy="${isWide ? h * 0.56 : h * 0.28}" r="${unit}" fill="${palette.primary}" opacity="0.9" />
      <rect x="${pad}" y="${pad}" width="${Math.round(unit * 0.6)}" height="${Math.round(unit * 0.12)}" fill="${palette.accent}" />
    </g>`;
  } else if (spec.layout === 'editorial-frame') {
    motif = `<g>
      <rect x="${Math.round(pad * 0.55)}" y="${Math.round(pad * 0.55)}" width="${w - Math.round(pad * 1.1)}" height="${h - Math.round(pad * 1.1)}" fill="none" stroke="${palette.muted}" stroke-width="2" opacity="0.45" />
      <line x1="${pad}" y1="${h - pad * 1.5}" x2="${w - pad}" y2="${h - pad * 1.5}" stroke="${palette.accent}" stroke-width="3" opacity="0.8" />
    </g>`;
  } else {
    motif = `<g>
      <rect x="${pad}" y="${pad}" width="${Math.round(Math.min(w, h) * 0.08)}" height="6" fill="${palette.accent}" />
    </g>`;
  }

  const headlineTop =
    spec.layout === 'geometric-orbital' && !isWide
      ? h * 0.58
      : isWide
        ? h * 0.36
        : h * 0.34;

  const lineHeight = Math.round(headlineSize * 1.06);
  const headlineMarkup = headlineLines
    .map(
      (line, i) =>
        `<text x="${pad}" y="${Math.round(headlineTop + i * lineHeight)}" fill="${palette.text}" font-family="'Bricolage Grotesque', system-ui, sans-serif" font-weight="800" font-size="${headlineSize}" letter-spacing="-0.025em">${escapeXml(line)}</text>`
    )
    .join('\n  ');

  const subTop = headlineTop + headlineLines.length * lineHeight + Math.round(subSize * 0.65);
  const subMarkup = subLines
    .map(
      (line, i) =>
        `<text x="${pad}" y="${Math.round(subTop + i * subSize * 1.38)}" fill="${palette.muted}" font-family="'DM Sans', system-ui, sans-serif" font-weight="400" font-size="${subSize}">${escapeXml(line)}</text>`
    )
    .join('\n  ');

  const kickerY = pad + kickerSize + (spec.layout === 'minimal-type' || spec.layout === 'swiss-poster' ? 28 : 8);
  const footerY = h - pad;
  const ctaMarkup = spec.cta.trim()
    ? `<text x="${w - pad}" y="${footerY}" text-anchor="end" fill="${palette.accent}" font-family="'DM Sans', system-ui, sans-serif" font-weight="700" font-size="${metaSize}">${escapeXml(spec.cta.trim())}</text>`
    : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect width="${w}" height="${h}" fill="${palette.bg}" />
  ${motif}
  <text x="${pad}" y="${kickerY}" fill="${palette.accent}" font-family="'JetBrains Mono', monospace" font-weight="600" font-size="${kickerSize}" letter-spacing="0.08em">${escapeXml(spec.kicker.toUpperCase())}</text>
  ${headlineMarkup}
  ${subMarkup}
  <text x="${pad}" y="${footerY}" fill="${palette.muted}" font-family="'JetBrains Mono', monospace" font-size="${metaSize}">${escapeXml(spec.meta)}</text>
  ${ctaMarkup}
  ${gridOverlay}
</svg>`;
}

// Color math & WCAG Contrast Ratio
function normalizeHex(hex: string): string {
  const cleaned = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    return `#${cleaned[0]}${cleaned[0]}${cleaned[1]}${cleaned[1]}${cleaned[2]}${cleaned[2]}`.toUpperCase();
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `#${cleaned}`.toUpperCase();
  }
  return '#111827';
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const norm = normalizeHex(hex).slice(1);
  return {
    r: parseInt(norm.slice(0, 2), 16),
    g: parseInt(norm.slice(2, 4), 16),
    b: parseInt(norm.slice(4, 6), 16),
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return `#${clamp(r).toString(16).padStart(2, '0')}${clamp(g).toString(16).padStart(2, '0')}${clamp(b).toString(16).padStart(2, '0')}`.toUpperCase();
}

export function relativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const convert = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * convert(r) + 0.7152 * convert(g) + 0.0722 * convert(b);
}

export function computeContrastRatio(fgHex: string, bgHex: string): number {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

export function wcagRating(ratio: number): 'AAA' | 'AA' | 'AA Large' | 'Fail' {
  if (ratio >= 7) return 'AAA';
  if (ratio >= 4.5) return 'AA';
  if (ratio >= 3) return 'AA Large';
  return 'Fail';
}

export function generateTonalScale(baseHex: string): Array<{ step: string; hex: string }> {
  const { r, g, b } = hexToRgb(baseHex);
  const mix = (tr: number, tg: number, tb: number, t: number) =>
    rgbToHex(r + (tr - r) * t, g + (tg - g) * t, b + (tb - b) * t);
  return [
    { step: '50', hex: mix(255, 255, 255, 0.92) },
    { step: '100', hex: mix(255, 255, 255, 0.8) },
    { step: '300', hex: mix(255, 255, 255, 0.42) },
    { step: '500', hex: normalizeHex(baseHex) },
    { step: '700', hex: mix(15, 23, 42, 0.34) },
    { step: '900', hex: mix(10, 12, 18, 0.68) },
  ];
}

export function generateLogoMarks(
  brandName: string,
  primaryHex: string,
  accentHex: string
): Array<{ id: string; name: string; svg: string }> {
  const safeName = (brandName.trim() || 'Atelier').slice(0, 24);
  const initial = escapeXml(safeName.charAt(0).toUpperCase());
  const label = escapeXml(safeName);
  const p = normalizeHex(primaryHex);
  const a = normalizeHex(accentHex);

  return [
    {
      id: 'monogram',
      name: 'Monogram Crest',
      svg: `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240">
  <rect x="24" y="24" width="192" height="192" rx="40" fill="${p}" />
  <circle cx="172" cy="68" r="18" fill="${a}" />
  <text x="120" y="152" text-anchor="middle" fill="#FFFFFF" font-family="'Bricolage Grotesque', system-ui, sans-serif" font-weight="800" font-size="108">${initial}</text>
  <title>${label} Monogram</title>
</svg>`,
    },
    {
      id: 'orbital',
      name: 'Orbital Mark',
      svg: `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240">
  <circle cx="120" cy="120" r="88" fill="none" stroke="${p}" stroke-width="14" />
  <ellipse cx="120" cy="120" rx="92" ry="36" transform="rotate(-30 120 120)" fill="none" stroke="${a}" stroke-width="10" />
  <circle cx="120" cy="120" r="24" fill="${p}" />
  <circle cx="192" cy="78" r="12" fill="${a}" />
  <title>${label} Orbital</title>
</svg>`,
    },
    {
      id: 'modular',
      name: 'Modular Grid',
      svg: `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240">
  <rect x="36" y="36" width="76" height="76" rx="14" fill="${p}" />
  <rect x="128" y="36" width="76" height="76" rx="38" fill="${a}" />
  <rect x="36" y="128" width="76" height="76" rx="38" fill="${a}" opacity="0.5" />
  <rect x="128" y="128" width="76" height="76" rx="14" fill="${p}" />
  <title>${label} Modular Grid</title>
</svg>`,
    },
  ];
}

export function generateDesignTokensCss(
  brandName: string,
  primaryHex: string,
  accentHex: string
): string {
  const safeName = brandName.trim().replace(/[*/]/g, '') || 'Brand';
  const primaryScale = generateTonalScale(primaryHex);
  const accentScale = generateTonalScale(accentHex);
  const pLines = primaryScale.map((s) => `  --color-primary-${s.step}: ${s.hex};`).join('\n');
  const aLines = accentScale.map((s) => `  --color-accent-${s.step}: ${s.hex};`).join('\n');
  return `/* ${safeName} Design Tokens */
:root {
${pLines}
${aLines}
  --font-display: "Bricolage Grotesque", ui-sans-serif, system-ui, sans-serif;
  --font-sans: "DM Sans", ui-sans-serif, system-ui, sans-serif;
  --font-mono: "JetBrains Mono", ui-monospace, monospace;
  --radius-sm: 6px;
  --radius-md: 10px;
  --radius-lg: 14px;
}

.dark {
  --surface-canvas: #0B0D11;
  --surface-card: #12151C;
  --surface-border: #232833;
  --text-primary: #F8FAFC;
  --text-muted: #94A3B8;
}`;
}

export type MotionStyle = 'kinetic-title' | 'pulse-rings' | 'geometric-sweep' | 'editorial-wipe';

export function generateMotionCanvasScript(
  headline: string,
  subtitle: string,
  paletteId: string,
  style: MotionStyle
): string {
  const palette = DESIGN_PALETTES.find((p) => p.id === paletteId) ?? DESIGN_PALETTES[0];
  const hJson = JSON.stringify(headline || 'Design That Moves');
  const sJson = JSON.stringify(subtitle || 'Built with Atelier Design Studio');
  return `const p = Math.min(1, t / duration);
const ease = 1 - Math.pow(1 - p, 3);
ctx.fillStyle = ${JSON.stringify(palette.bg)};
ctx.fillRect(0, 0, width, height);

// Background motion layer
ctx.save();
${
  style === 'pulse-rings'
    ? `for (let i = 0; i < 4; i++) {
  const radius = ((t * 95 + i * 140) % (Math.max(width, height) * 0.72));
  ctx.beginPath();
  ctx.arc(width * 0.5, height * 0.5, radius, 0, Math.PI * 2);
  ctx.strokeStyle = i % 2 === 0 ? ${JSON.stringify(palette.primary)} : ${JSON.stringify(palette.accent)};
  ctx.globalAlpha = Math.max(0.05, 0.45 - radius / (Math.max(width, height) * 0.8));
  ctx.lineWidth = 4;
  ctx.stroke();
}`
    : style === 'geometric-sweep'
      ? `ctx.fillStyle = ${JSON.stringify(palette.surface)};
ctx.fillRect(0, 0, width * ease, height);
ctx.fillStyle = ${JSON.stringify(palette.primary)};
ctx.globalAlpha = 0.22;
ctx.beginPath();
ctx.moveTo(width * (0.2 + p * 0.6), 0);
ctx.lineTo(width, 0);
ctx.lineTo(width, height);
ctx.lineTo(width * (p * 0.5), height);
ctx.closePath();
ctx.fill();`
      : style === 'editorial-wipe'
        ? `ctx.fillStyle = ${JSON.stringify(palette.accent)};
ctx.fillRect(width * 0.08, height * 0.31, width * 0.16 * ease, 6);
ctx.fillStyle = ${JSON.stringify(palette.surface)};
ctx.globalAlpha = 0.9;
ctx.fillRect(0, height * (0.94 - ease * 0.08), width, height * 0.14);`
        : `for (let i = 0; i < 6; i++) {
  const x = width * (0.1 + i * 0.16);
  const y = height * 0.5 + Math.sin(t * 2.2 + i) * 70;
  ctx.fillStyle = i % 2 === 0 ? ${JSON.stringify(palette.primary)} : ${JSON.stringify(palette.accent)};
  ctx.globalAlpha = 0.18;
  ctx.beginPath();
  ctx.arc(x, y, 52 + i * 8, 0, Math.PI * 2);
  ctx.fill();
}`
}
ctx.restore();

// Foreground typography
const slideY = (1 - Math.min(1, t / 0.9)) * 42;
ctx.globalAlpha = Math.min(1, t / 0.6);
ctx.fillStyle = ${JSON.stringify(palette.text)};
ctx.textAlign = "center";
ctx.font = "800 " + Math.round(Math.min(width, height) * 0.095) + "px 'Bricolage Grotesque', system-ui, sans-serif";
ctx.fillText(${hJson}, width / 2, height * 0.48 + slideY);

ctx.globalAlpha = Math.min(1, Math.max(0, (t - 0.35) / 0.6));
ctx.fillStyle = ${JSON.stringify(palette.muted)};
ctx.font = "500 " + Math.round(Math.min(width, height) * 0.036) + "px 'DM Sans', system-ui, sans-serif";
ctx.fillText(${sJson}, width / 2, height * 0.58 + slideY * 0.6);

// Progress hairline
ctx.globalAlpha = 1;
ctx.fillStyle = ${JSON.stringify(palette.accent)};
ctx.fillRect(0, height - 6, width * p, 6);`;
}

export interface DesignSystemPreset {
  id: string;
  name: string;
  audience: string;
  typography: string;
  spacing: string;
  colors: [string, string, string];
  wireframe: 'dashboard' | 'editorial' | 'commerce' | 'landing' | 'mobile' | 'portfolio';
  prompt: string;
}

export const DESIGN_SYSTEM_PRESETS: DesignSystemPreset[] = [
  {
    id: 'saas-dashboard',
    name: 'Precision SaaS Dashboard',
    audience: 'Analytics, B2B consoles, planners',
    typography: 'Bricolage Grotesque + DM Sans + JetBrains Mono',
    spacing: 'Sidebar 256px · 1px hairlines · tabular-nums',
    colors: ['#0F172A', '#3B82F6', '#F8FAFC'],
    wireframe: 'dashboard',
    prompt:
      'Build a single-file responsive SaaS analytics dashboard web app with a clean sidebar, 4 KPI cards using tabular numerals, an interactive filterable table, and a crisp inline SVG line chart in a light neutral theme.',
  },
  {
    id: 'swiss-editorial',
    name: 'Swiss Editorial Broadsheet',
    audience: 'Essays, reports, annual reviews',
    typography: 'Playfair Display + Source Serif 4',
    spacing: 'Wide margins · 65ch measure · hairline rules',
    colors: ['#111827', '#DC2626', '#F8F7F4'],
    wireframe: 'editorial',
    prompt:
      'Build a single-file Swiss editorial web layout with asymmetric headline hierarchy, crisp hairline dividers, structured chapter index, pull quote, and printable stylesheet.',
  },
  {
    id: 'minimal-commerce',
    name: 'Minimal Product Showcase',
    audience: 'Retail, hardware, craft brands',
    typography: 'Plus Jakarta Sans + DM Sans',
    spacing: 'Generous whitespace · 4:3 frames · 1 primary CTA',
    colors: ['#1C1917', '#B45309', '#FAF8F5'],
    wireframe: 'commerce',
    prompt:
      'Build a responsive minimalist product showcase web app with 4 product cards, interactive variant selector, live cart drawer subtotal, and crisp warm-sand architectural styling.',
  },
  {
    id: 'event-landing',
    name: 'Event & Launch Landing Page',
    audience: 'Exhibitions, hackathons, launches',
    typography: 'Bricolage Grotesque + DM Sans',
    spacing: 'Hero focal anchor · agenda grid · clear RSVP',
    colors: ['#0B1120', '#38BDF8', '#F8FAFC'],
    wireframe: 'landing',
    prompt:
      'Build a single-file launch event landing page with a bold hero section, schedule agenda table, speaker lineup grid, and working RSVP confirmation form.',
  },
  {
    id: 'mobile-tracker',
    name: 'Mobile Touch App Layout',
    audience: 'Habits, fitness, quick utilities',
    typography: 'Manrope + JetBrains Mono',
    spacing: '44px touch targets · clean bottom navigation',
    colors: ['#0F1F1A', '#10B981', '#ECFDF5'],
    wireframe: 'mobile',
    prompt:
      'Build a mobile-first habit & progress tracker web app with 44px touch targets, bottom tab navigation, daily check-off list, and weekly completion bar summary.',
  },
  {
    id: 'creative-portfolio',
    name: 'Visual Portfolio Grid',
    audience: 'Designers, developers, students',
    typography: 'Bricolage Grotesque + DM Sans',
    spacing: '2-column showcase · filterable categories',
    colors: ['#111113', '#A1A1AA', '#FAFAFA'],
    wireframe: 'portfolio',
    prompt:
      'Build a refined single-file creative portfolio website with category filtering, interactive project detail drawer, crisp case-study cards, and a contact inquiry form.',
  },
];
