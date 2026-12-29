import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Copy,
  Download,
  FolderPlus,
  Pause,
  Play,
} from 'lucide-react';
import type { ArtifactType } from '../types/agent';
import {
  DESIGN_PALETTES,
  DESIGN_SYSTEM_PRESETS,
  POSTER_FORMATS,
  computeContrastRatio,
  generateDesignTokensCss,
  generateLogoMarks,
  generateMotionCanvasScript,
  generatePosterSvg,
  generateTonalScale,
  wcagRating,
  type MotionStyle,
  type PosterLayout,
} from '../utils/designGenerators';

type StudioTab = 'poster' | 'brand' | 'motion' | 'systems';

interface DesignStudioViewProps {
  onSaveArtifact: (payload: {
    type: ArtifactType;
    title: string;
    filename: string;
    content: string;
    width?: number;
    height?: number;
    duration?: number;
    fps?: number;
  }) => void;
  onUsePrompt: (prompt: string) => void;
}

const LAYOUT_OPTIONS: Array<{ id: PosterLayout; label: string }> = [
  { id: 'geometric-orbital', label: 'Orbital' },
  { id: 'swiss-poster', label: 'Swiss' },
  { id: 'split-grid', label: 'Split Grid' },
  { id: 'editorial-frame', label: 'Editorial' },
  { id: 'minimal-type', label: 'Minimal' },
];

const MOTION_STYLES: Array<{ id: MotionStyle; label: string }> = [
  { id: 'kinetic-title', label: 'Kinetic Title' },
  { id: 'pulse-rings', label: 'Pulse Rings' },
  { id: 'geometric-sweep', label: 'Geometric Sweep' },
  { id: 'editorial-wipe', label: 'Editorial Wipe' },
];

function useSvgBlobUrl(svg: string): string {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const next = URL.createObjectURL(blob);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [svg]);
  return url;
}

function downloadTextFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

async function downloadSvgAsPng(svg: string, width: number, height: number, filename: string) {
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.decoding = 'async';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Failed to rasterize SVG'));
      img.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(img, 0, 0, width, height);
    const pngUrl = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = pngUrl;
    a.download = filename;
    a.click();
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function DesignStudioView({ onSaveArtifact, onUsePrompt }: DesignStudioViewProps) {
  const [tab, setTab] = useState<StudioTab>('poster');
  const [savedNotice, setSavedNotice] = useState('');
  const [copiedKey, setCopiedKey] = useState('');

  // Poster Studio state
  const [kicker, setKicker] = useState('Annual Design & Tech Forum');
  const [headline, setHeadline] = useState('Shape What Comes Next');
  const [subheadline, setSubheadline] = useState(
    'Live product critiques, open prototyping, and creative engineering talks.'
  );
  const [meta, setMeta] = useState('FRIDAY · 9:00 AM · MAIN HALL');
  const [cta, setCta] = useState('Reserve Seat');
  const [formatId, setFormatId] = useState(POSTER_FORMATS[0].id);
  const [paletteId, setPaletteId] = useState(DESIGN_PALETTES[0].id);
  const [layout, setLayout] = useState<PosterLayout>('geometric-orbital');
  const [scale, setScale] = useState<'s' | 'm' | 'l' | 'xl'>('m');
  const [showGrid, setShowGrid] = useState(false);

  // Brand Kit state
  const [brandName, setBrandName] = useState('Kandy Roast');
  const [primaryHex, setPrimaryHex] = useState('#1E3A8A');
  const [accentHex, setAccentHex] = useState('#0EA5E9');

  // Motion Reel state
  const [motionTitle, setMotionTitle] = useState('Launch Day 2026');
  const [motionSub, setMotionSub] = useState('Built with Atelier Design Studio');
  const [motionStyle, setMotionStyle] = useState<MotionStyle>('pulse-rings');
  const [motionPaletteId, setMotionPaletteId] = useState(DESIGN_PALETTES[0].id);
  const [motionAspect, setMotionAspect] = useState<'16:9' | '9:16' | '1:1'>('16:9');
  const [motionDuration, setMotionDuration] = useState<3 | 5 | 8>(5);
  const [motionPlaying, setMotionPlaying] = useState(true);
  const [motionTime, setMotionTime] = useState(0);
  const motionCanvasRef = useRef<HTMLCanvasElement>(null);

  const activeFormat = POSTER_FORMATS.find((f) => f.id === formatId) ?? POSTER_FORMATS[0];
  const posterSvg = useMemo(
    () =>
      generatePosterSvg({
        kicker,
        headline,
        subheadline,
        meta,
        cta,
        formatId,
        paletteId,
        layout,
        scale,
        showGrid,
      }),
    [kicker, headline, subheadline, meta, cta, formatId, paletteId, layout, scale, showGrid]
  );
  const posterBlobUrl = useSvgBlobUrl(posterSvg);

  const primaryScale = useMemo(() => generateTonalScale(primaryHex), [primaryHex]);
  const accentScale = useMemo(() => generateTonalScale(accentHex), [accentHex]);
  const logoMarks = useMemo(
    () => generateLogoMarks(brandName, primaryHex, accentHex),
    [brandName, primaryHex, accentHex]
  );
  const tokensCss = useMemo(
    () => generateDesignTokensCss(brandName, primaryHex, accentHex),
    [brandName, primaryHex, accentHex]
  );

  const flashSaved = (msg: string) => {
    setSavedNotice(msg);
    setTimeout(() => setSavedNotice(''), 2600);
  };

  const copyValue = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(''), 1400);
    } catch {
      // clipboard denied silently
    }
  };

  // Live Motion Reel Canvas preview loop
  const motionDims =
    motionAspect === '9:16'
      ? { width: 540, height: 960 }
      : motionAspect === '1:1'
        ? { width: 720, height: 720 }
        : { width: 960, height: 540 };

  const motionScript = useMemo(
    () => generateMotionCanvasScript(motionTitle, motionSub, motionPaletteId, motionStyle),
    [motionTitle, motionSub, motionPaletteId, motionStyle]
  );

  const drawMotionFrame = useCallback(
    (tSec: number) => {
      const canvas = motionCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const palette = DESIGN_PALETTES.find((p) => p.id === motionPaletteId) ?? DESIGN_PALETTES[0];
      const { width, height } = motionDims;
      const p = Math.min(1, tSec / motionDuration);
      const ease = 1 - Math.pow(1 - p, 3);
      ctx.fillStyle = palette.bg;
      ctx.fillRect(0, 0, width, height);

      ctx.save();
      if (motionStyle === 'pulse-rings') {
        for (let i = 0; i < 4; i++) {
          const radius = (tSec * 95 + i * 140) % (Math.max(width, height) * 0.72);
          ctx.beginPath();
          ctx.arc(width * 0.5, height * 0.5, radius, 0, Math.PI * 2);
          ctx.strokeStyle = i % 2 === 0 ? palette.primary : palette.accent;
          ctx.globalAlpha = Math.max(0.06, 0.48 - radius / (Math.max(width, height) * 0.8));
          ctx.lineWidth = 4;
          ctx.stroke();
        }
      } else if (motionStyle === 'geometric-sweep') {
        ctx.fillStyle = palette.surface;
        ctx.fillRect(0, 0, width * ease, height);
        ctx.fillStyle = palette.primary;
        ctx.globalAlpha = 0.22;
        ctx.beginPath();
        ctx.moveTo(width * (0.2 + p * 0.6), 0);
        ctx.lineTo(width, 0);
        ctx.lineTo(width, height);
        ctx.lineTo(width * (p * 0.5), height);
        ctx.closePath();
        ctx.fill();
      } else if (motionStyle === 'editorial-wipe') {
        ctx.fillStyle = palette.accent;
        ctx.fillRect(width * 0.08, height * 0.31, width * 0.16 * ease, 6);
        ctx.fillStyle = palette.surface;
        ctx.globalAlpha = 0.9;
        ctx.fillRect(0, height * (0.94 - ease * 0.08), width, height * 0.14);
      } else {
        for (let i = 0; i < 6; i++) {
          const x = width * (0.1 + i * 0.16);
          const y = height * 0.5 + Math.sin(tSec * 2.2 + i) * 60;
          ctx.fillStyle = i % 2 === 0 ? palette.primary : palette.accent;
          ctx.globalAlpha = 0.18;
          ctx.beginPath();
          ctx.arc(x, y, 42 + i * 7, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();

      const slideY = (1 - Math.min(1, tSec / 0.9)) * 36;
      ctx.globalAlpha = Math.min(1, tSec / 0.55);
      ctx.fillStyle = palette.text;
      ctx.textAlign = 'center';
      ctx.font = `800 ${Math.round(Math.min(width, height) * 0.095)}px 'Bricolage Grotesque', system-ui, sans-serif`;
      ctx.fillText(motionTitle || 'Launch Day', width / 2, height * 0.48 + slideY);

      ctx.globalAlpha = Math.min(1, Math.max(0, (tSec - 0.35) / 0.6));
      ctx.fillStyle = palette.muted;
      ctx.font = `500 ${Math.round(Math.min(width, height) * 0.036)}px 'DM Sans', system-ui, sans-serif`;
      ctx.fillText(motionSub || '', width / 2, height * 0.58 + slideY * 0.6);

      ctx.globalAlpha = 1;
      ctx.fillStyle = palette.accent;
      ctx.fillRect(0, height - 6, width * p, 6);
    },
    [motionTitle, motionSub, motionPaletteId, motionStyle, motionDuration, motionDims.width, motionDims.height]
  );

  useEffect(() => {
    if (tab !== 'motion' || !motionPlaying) return;
    let rafId = 0;
    const start = performance.now() - motionTime * 1000;
    const tick = (now: number) => {
      const elapsed = ((now - start) / 1000) % motionDuration;
      drawMotionFrame(elapsed);
      setMotionTime(elapsed);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [tab, motionPlaying, motionDuration, drawMotionFrame]);

  useEffect(() => {
    if (tab === 'motion' && !motionPlaying) {
      drawMotionFrame(motionTime);
    }
  }, [tab, motionPlaying, motionTime, drawMotionFrame]);

  const contrastRows = useMemo(
    () => [
      { label: 'Primary on White', fg: primaryHex, bg: '#FFFFFF' },
      { label: 'White on Primary', fg: '#FFFFFF', bg: primaryHex },
      { label: 'Accent on Dark (#0B0D11)', fg: accentHex, bg: '#0B0D11' },
      { label: 'Primary on Dark (#0B0D11)', fg: primaryHex, bg: '#0B0D11' },
    ].map((r) => {
      const ratio = computeContrastRatio(r.fg, r.bg);
      return { ...r, ratio, rating: wcagRating(ratio) };
    }),
    [primaryHex, accentHex]
  );

  return (
    <div className="h-full overflow-y-auto px-6 py-8 sm:px-10 bg-zinc-50 dark:bg-zinc-950">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="space-y-2 max-w-2xl">
            <h1 className="text-2xl sm:text-3xl font-display font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
              Design Studio
            </h1>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Interactive vector poster creator, brand identity & WCAG contrast generator, live motion reel builder, and UI layout presets — exported as real PNG, SVG, WebM, and CSS tokens.
            </p>
          </div>
          {savedNotice && (
            <div className="text-xs font-medium text-emerald-700 dark:text-emerald-400 shrink-0">
              {savedNotice}
            </div>
          )}
        </div>

        {/* Sub-tabs */}
        <div
          role="tablist"
          aria-label="Design studio tools"
          className="flex flex-wrap items-center gap-1 border-b border-zinc-200 dark:border-zinc-800"
        >
          {(
            [
              { id: 'poster', label: 'Poster & Social' },
              { id: 'brand', label: 'Brand Kit & Contrast' },
              { id: 'motion', label: 'Motion Reels' },
              { id: 'systems', label: 'UI Layout Systems' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`px-3.5 py-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 -mb-px ${
                tab === t.id
                  ? 'border-zinc-900 dark:border-zinc-100 text-zinc-900 dark:text-zinc-50'
                  : 'border-transparent text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* TAB 1: POSTER & SOCIAL GRAPHIC DESIGNER */}
        {tab === 'poster' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Inspector */}
            <div className="lg:col-span-5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 space-y-4">
              <div className="space-y-1.5">
                <span className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">Format</span>
                <div className="flex flex-wrap gap-1.5">
                  {POSTER_FORMATS.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFormatId(f.id)}
                      className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        formatId === f.id
                          ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                          : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">Layout</span>
                <div className="flex flex-wrap gap-1.5">
                  {LAYOUT_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setLayout(opt.id)}
                      className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
                        layout === opt.id
                          ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                          : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">Palette</span>
                <div className="grid grid-cols-3 gap-2">
                  {DESIGN_PALETTES.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setPaletteId(p.id)}
                      className={`flex items-center gap-2 p-2 text-left rounded-lg border text-[11px] font-medium transition-colors ${
                        paletteId === p.id
                          ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/30 text-zinc-900 dark:text-zinc-100'
                          : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
                      }`}
                    >
                      <span
                        className="w-4 h-4 rounded-sm shrink-0 border border-black/10"
                        style={{ background: `linear-gradient(135deg, ${p.bg} 50%, ${p.accent} 50%)` }}
                      />
                      <span className="truncate">{p.name.split(' ')[0]}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                <label className="block space-y-1 text-xs">
                  <span className="font-medium text-zinc-600 dark:text-zinc-400">Kicker</span>
                  <input
                    type="text"
                    value={kicker}
                    onChange={(e) => setKicker(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                  />
                </label>
                <label className="block space-y-1 text-xs">
                  <span className="font-medium text-zinc-600 dark:text-zinc-400">Headline</span>
                  <input
                    type="text"
                    aria-label="Poster headline"
                    value={headline}
                    onChange={(e) => setHeadline(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                  />
                </label>
                <label className="block space-y-1 text-xs">
                  <span className="font-medium text-zinc-600 dark:text-zinc-400">Subheadline</span>
                  <textarea
                    rows={2}
                    value={subheadline}
                    onChange={(e) => setSubheadline(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 resize-none"
                  />
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block space-y-1 text-xs">
                    <span className="font-medium text-zinc-600 dark:text-zinc-400">Footer meta</span>
                    <input
                      type="text"
                      value={meta}
                      onChange={(e) => setMeta(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                    />
                  </label>
                  <label className="block space-y-1 text-xs">
                    <span className="font-medium text-zinc-600 dark:text-zinc-400">CTA label</span>
                    <input
                      type="text"
                      value={cta}
                      onChange={(e) => setCta(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                    />
                  </label>
                </div>
                <div className="flex items-center justify-between pt-1">
                  <div className="flex items-center gap-1">
                    <span className="text-[11px] font-medium text-zinc-500 mr-1">Type</span>
                    {(['s', 'm', 'l', 'xl'] as const).map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => setScale(sz)}
                        className={`w-7 h-7 text-[11px] font-mono uppercase rounded ${
                          scale === sz
                            ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                            : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400'
                        }`}
                      >
                        {sz}
                      </button>
                    ))}
                  </div>
                  <label className="inline-flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showGrid}
                      onChange={(e) => setShowGrid(e.target.checked)}
                      className="w-3.5 h-3.5 accent-blue-600"
                    />
                    Grid guides
                  </label>
                </div>
              </div>
            </div>

            {/* Right Preview Stage */}
            <div className="lg:col-span-7 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-mono text-zinc-500 tabular-nums">
                  {activeFormat.label} · {activeFormat.width} × {activeFormat.height} px
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      downloadTextFile(
                        `${(headline || 'poster').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.svg`,
                        posterSvg,
                        'image/svg+xml'
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-md hover:bg-zinc-50 dark:hover:bg-zinc-800"
                  >
                    <Download className="w-3.5 h-3.5" />
                    SVG
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void downloadSvgAsPng(
                        posterSvg,
                        activeFormat.width,
                        activeFormat.height,
                        `${(headline || 'poster').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-md hover:bg-zinc-50 dark:hover:bg-zinc-800"
                  >
                    <Download className="w-3.5 h-3.5" />
                    PNG
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const slug = (headline || 'poster').toLowerCase().replace(/[^a-z0-9]+/g, '-');
                      onSaveArtifact({
                        type: 'image-svg',
                        title: headline || 'Studio Poster',
                        filename: `${slug}.svg`,
                        content: posterSvg,
                        width: activeFormat.width,
                        height: activeFormat.height,
                      });
                      flashSaved('Saved poster to Deliverables Library');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-md"
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                    Save to Library
                  </button>
                </div>
              </div>

              <div
                className="flex items-center justify-center p-6 sm:p-8 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900/60 min-h-[500px]"
                style={{
                  backgroundImage:
                    'radial-gradient(rgba(100,116,139,0.22) 1px, transparent 1px)',
                  backgroundSize: '18px 18px',
                }}
              >
                {posterBlobUrl && (
                  <img
                    src={posterBlobUrl}
                    alt={headline || 'Design studio poster preview'}
                    referrerPolicy="no-referrer"
                    className="max-h-[540px] max-w-full w-auto h-auto rounded-lg shadow-xl"
                  />
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: BRAND KIT & WCAG CONTRAST */}
        {tab === 'brand' && (
          <div className="space-y-7">
            <section className="p-5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                <label className="sm:col-span-2 block space-y-1 text-xs">
                  <span className="font-medium text-zinc-600 dark:text-zinc-400">Brand name</span>
                  <input
                    type="text"
                    aria-label="Brand name"
                    value={brandName}
                    onChange={(e) => setBrandName(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                  />
                </label>
                <label className="block space-y-1 text-xs">
                  <span className="font-medium text-zinc-600 dark:text-zinc-400">Primary color</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={primaryHex}
                      onChange={(e) => setPrimaryHex(e.target.value)}
                      className="w-9 h-9 rounded cursor-pointer border border-zinc-200 dark:border-zinc-700 bg-transparent"
                    />
                    <input
                      type="text"
                      value={primaryHex}
                      onChange={(e) => setPrimaryHex(e.target.value)}
                      className="flex-1 min-w-0 px-2.5 py-2 font-mono text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                    />
                  </div>
                </label>
                <label className="block space-y-1 text-xs">
                  <span className="font-medium text-zinc-600 dark:text-zinc-400">Accent color</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={accentHex}
                      onChange={(e) => setAccentHex(e.target.value)}
                      className="w-9 h-9 rounded cursor-pointer border border-zinc-200 dark:border-zinc-700 bg-transparent"
                    />
                    <input
                      type="text"
                      value={accentHex}
                      onChange={(e) => setAccentHex(e.target.value)}
                      className="flex-1 min-w-0 px-2.5 py-2 font-mono text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                    />
                  </div>
                </label>
              </div>

              {/* Tonal scales */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2">
                {[
                  { title: 'Primary scale', list: primaryScale },
                  { title: 'Accent scale', list: accentScale },
                ].map((group) => (
                  <div key={group.title} className="space-y-2">
                    <div className="text-[11px] font-semibold text-zinc-500">{group.title}</div>
                    <div className="grid grid-cols-6 gap-1.5">
                      {group.list.map((swatch) => (
                        <button
                          key={`${group.title}-${swatch.step}`}
                          type="button"
                          onClick={() => void copyValue(`${group.title}-${swatch.step}`, swatch.hex)}
                          className="group text-left space-y-1"
                        >
                          <div
                            className="h-12 rounded-md border border-black/10"
                            style={{ backgroundColor: swatch.hex }}
                          />
                          <div className="text-[10px] font-mono text-zinc-500 tabular-nums">
                            {copiedKey === `${group.title}-${swatch.step}` ? 'Copied' : swatch.step}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* 3 Geometric Logo Marks */}
            <section className="space-y-3">
              <h2 className="text-base font-display font-semibold text-zinc-900 dark:text-zinc-100">
                Geometric logo concepts
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {logoMarks.map((mark) => (
                  <LogoCard
                    key={mark.id}
                    name={mark.name}
                    svg={mark.svg}
                    onDownload={() =>
                      downloadTextFile(
                        `${(brandName || 'brand').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${mark.id}.svg`,
                        mark.svg,
                        'image/svg+xml'
                      )
                    }
                    onSave={() => {
                      onSaveArtifact({
                        type: 'image-svg',
                        title: `${brandName} — ${mark.name}`,
                        filename: `${(brandName || 'brand').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${mark.id}.svg`,
                        content: mark.svg,
                        width: 240,
                        height: 240,
                      });
                      flashSaved(`Saved ${mark.name} to Deliverables`);
                    }}
                  />
                ))}
              </div>
            </section>

            {/* WCAG Contrast Matrix + CSS Tokens */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <section className="p-5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-3">
                <h2 className="text-sm font-display font-semibold text-zinc-900 dark:text-zinc-100">
                  WCAG AA / AAA contrast checks
                </h2>
                <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {contrastRows.map((row) => (
                    <div key={row.label} className="py-2.5 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-7 h-7 rounded-md flex items-center justify-center text-[11px] font-bold border border-black/10 shrink-0"
                          style={{ backgroundColor: row.bg, color: row.fg }}
                        >
                          Aa
                        </span>
                        <span className="text-xs text-zinc-700 dark:text-zinc-300 truncate">
                          {row.label}
                        </span>
                      </div>
                      <span className="text-xs font-mono text-zinc-600 dark:text-zinc-300 tabular-nums shrink-0">
                        {row.ratio}:1 · {row.rating}
                      </span>
                    </div>
                  ))}
                </div>
              </section>

              <section className="p-5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-display font-semibold text-zinc-900 dark:text-zinc-100">
                    Exportable CSS tokens
                  </h2>
                  <button
                    type="button"
                    onClick={() => void copyValue('css-tokens', tokensCss)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    {copiedKey === 'css-tokens' ? (
                      <>
                        <Check className="w-3.5 h-3.5" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" /> Copy CSS
                      </>
                    )}
                  </button>
                </div>
                <pre className="p-3 rounded-lg bg-zinc-950 text-zinc-100 font-mono text-[11px] overflow-x-auto max-h-48 leading-relaxed">
                  {tokensCss}
                </pre>
                <button
                  type="button"
                  onClick={() =>
                    onUsePrompt(
                      `Create a complete brand identity guide document and social media launch kit for "${brandName}" using primary color ${primaryHex} and accent color ${accentHex}, including voice & tone rules, logo usage guidance, and 3 starter poster concepts.`
                    )
                  }
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100 hover:text-blue-600"
                >
                  Generate full brand guide in Workspace
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </section>
            </div>
          </div>
        )}

        {/* TAB 3: MOTION REEL STUDIO */}
        {tab === 'motion' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 space-y-4">
              <label className="block space-y-1 text-xs">
                <span className="font-medium text-zinc-600 dark:text-zinc-400">Title</span>
                <input
                  type="text"
                  value={motionTitle}
                  onChange={(e) => setMotionTitle(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                />
              </label>
              <label className="block space-y-1 text-xs">
                <span className="font-medium text-zinc-600 dark:text-zinc-400">Subtitle</span>
                <input
                  type="text"
                  value={motionSub}
                  onChange={(e) => setMotionSub(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                />
              </label>
              <div className="space-y-1.5">
                <span className="text-[11px] font-semibold text-zinc-500">Animation style</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {MOTION_STYLES.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setMotionStyle(s.id)}
                      className={`px-2.5 py-1.5 text-xs font-medium rounded-md ${
                        motionStyle === s.id
                          ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                          : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <span className="text-[11px] font-semibold text-zinc-500">Aspect ratio</span>
                  <div className="flex gap-1">
                    {(['16:9', '9:16', '1:1'] as const).map((ar) => (
                      <button
                        key={ar}
                        type="button"
                        onClick={() => setMotionAspect(ar)}
                        className={`flex-1 py-1.5 text-[11px] font-mono rounded ${
                          motionAspect === ar
                            ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                            : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400'
                        }`}
                      >
                        {ar}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="space-y-1.5">
                  <span className="text-[11px] font-semibold text-zinc-500">Duration</span>
                  <div className="flex gap-1">
                    {([3, 5, 8] as const).map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setMotionDuration(d)}
                        className={`flex-1 py-1.5 text-[11px] font-mono rounded ${
                          motionDuration === d
                            ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                            : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400'
                        }`}
                      >
                        {d}s
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <div className="space-y-1.5">
                <span className="text-[11px] font-semibold text-zinc-500">Color palette</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {DESIGN_PALETTES.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setMotionPaletteId(p.id)}
                      className={`flex items-center gap-1.5 p-1.5 rounded-md border text-[11px] ${
                        motionPaletteId === p.id
                          ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/30'
                          : 'border-zinc-200 dark:border-zinc-800'
                      }`}
                    >
                      <span
                        className="w-3.5 h-3.5 rounded-sm shrink-0"
                        style={{ background: `linear-gradient(135deg, ${p.bg} 50%, ${p.accent} 50%)` }}
                      />
                      <span className="truncate">{p.name.split(' ')[0]}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-mono text-zinc-500 tabular-nums">
                  {motionDims.width} × {motionDims.height} · {motionDuration}s · 30 fps
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onSaveArtifact({
                      type: 'video-canvas',
                      title: `${motionTitle || 'Motion Reel'} (${motionDuration}s)`,
                      filename: `${(motionTitle || 'motion-reel').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.webm`,
                      content: motionScript,
                      width: motionAspect === '9:16' ? 720 : motionAspect === '1:1' ? 1080 : 1280,
                      height: motionAspect === '9:16' ? 1280 : motionAspect === '1:1' ? 1080 : 720,
                      duration: motionDuration,
                      fps: 30,
                    });
                    flashSaved('Saved motion reel — export WebM from the preview panel');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-md"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                  Save & Export WebM
                </button>
              </div>
              <div className="flex items-center justify-center p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900/60">
                <canvas
                  ref={motionCanvasRef}
                  width={motionDims.width}
                  height={motionDims.height}
                  className="max-h-[440px] max-w-full w-auto h-auto rounded-lg shadow-lg"
                />
              </div>
              <div className="flex items-center gap-3 px-1">
                <button
                  type="button"
                  onClick={() => setMotionPlaying((p) => !p)}
                  aria-label={motionPlaying ? 'Pause preview' : 'Play preview'}
                  className="w-8 h-8 inline-flex items-center justify-center rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900"
                >
                  {motionPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                </button>
                <input
                  type="range"
                  min={0}
                  max={motionDuration}
                  step={0.05}
                  value={motionTime}
                  aria-label="Timeline scrubber"
                  onChange={(e) => {
                    setMotionPlaying(false);
                    setMotionTime(Number(e.target.value));
                  }}
                  className="flex-1 accent-zinc-900 dark:accent-zinc-100"
                />
                <span className="text-xs font-mono text-zinc-500 tabular-nums w-12 text-right">
                  {motionTime.toFixed(1)}s
                </span>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: UI LAYOUT SYSTEMS */}
        {tab === 'systems' && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {DESIGN_SYSTEM_PRESETS.map((preset) => (
              <article
                key={preset.id}
                className="flex flex-col justify-between p-5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-4"
              >
                <div className="space-y-3">
                  <WireframePreview kind={preset.wireframe} colors={preset.colors} />
                  <div className="space-y-1">
                    <h3 className="text-sm font-display font-semibold text-zinc-900 dark:text-zinc-100">
                      {preset.name}
                    </h3>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">{preset.audience}</p>
                  </div>
                  <div className="text-[11px] text-zinc-600 dark:text-zinc-400 space-y-1 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                    <div>Type: {preset.typography}</div>
                    <div>Grid: {preset.spacing}</div>
                  </div>
                </div>
                <div className="flex items-center justify-between pt-2">
                  <div className="flex items-center gap-1">
                    {preset.colors.map((c) => (
                      <span
                        key={c}
                        className="w-4 h-4 rounded-sm border border-black/10"
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => onUsePrompt(preset.prompt)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-zinc-900 dark:text-zinc-100 hover:text-blue-600"
                  >
                    Build prototype
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function LogoCard({
  name,
  svg,
  onDownload,
  onSave,
}: {
  name: string;
  svg: string;
  onDownload: () => void;
  onSave: () => void;
}) {
  const url = useSvgBlobUrl(svg);
  return (
    <div className="p-4 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <div className="aspect-square rounded-lg bg-zinc-50 border border-zinc-200 flex items-center justify-center p-4">
          {url && <img src={url} alt={`${name} on light`} className="w-full h-full object-contain" />}
        </div>
        <div className="aspect-square rounded-lg bg-zinc-950 border border-zinc-800 flex items-center justify-center p-4">
          {url && <img src={url} alt={`${name} on dark`} className="w-full h-full object-contain" />}
        </div>
      </div>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">{name}</span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onDownload}
            className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
          >
            SVG
          </button>
          <span className="text-zinc-300 dark:text-zinc-700">·</span>
          <button
            type="button"
            onClick={onSave}
            className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline"
          >
            Save
          </button>
        </div>
      </div>
    </div>
  );
}

function WireframePreview({
  kind,
  colors,
}: {
  kind: 'dashboard' | 'editorial' | 'commerce' | 'landing' | 'mobile' | 'portfolio';
  colors: [string, string, string];
}) {
  const [dark, accent, light] = colors;
  return (
    <div
      className="h-28 rounded-lg border border-black/10 p-3 flex flex-col justify-between overflow-hidden"
      style={{ backgroundColor: light }}
    >
      {kind === 'dashboard' && (
        <div className="flex gap-2 h-full">
          <div className="w-8 rounded" style={{ backgroundColor: dark, opacity: 0.9 }} />
          <div className="flex-1 flex flex-col gap-2">
            <div className="grid grid-cols-3 gap-1.5">
              <div className="h-5 rounded bg-black/10" />
              <div className="h-5 rounded bg-black/10" />
              <div className="h-5 rounded" style={{ backgroundColor: accent, opacity: 0.7 }} />
            </div>
            <div className="flex-1 rounded bg-black/10" />
          </div>
        </div>
      )}
      {kind === 'editorial' && (
        <div className="space-y-2 h-full">
          <div className="h-1 w-10" style={{ backgroundColor: accent }} />
          <div className="h-5 w-3/4 rounded-sm" style={{ backgroundColor: dark }} />
          <div className="h-2 w-full bg-black/15" />
          <div className="h-2 w-5/6 bg-black/15" />
          <div className="grid grid-cols-2 gap-2 pt-1">
            <div className="h-6 bg-black/10 rounded-sm" />
            <div className="h-6 bg-black/10 rounded-sm" />
          </div>
        </div>
      )}
      {kind === 'commerce' && (
        <div className="grid grid-cols-2 gap-2 h-full">
          <div className="rounded bg-black/10" />
          <div className="flex flex-col justify-center gap-1.5">
            <div className="h-3 w-4/5 rounded-sm" style={{ backgroundColor: dark }} />
            <div className="h-2 w-3/5 bg-black/15" />
            <div className="h-4 w-12 rounded-sm mt-1" style={{ backgroundColor: accent }} />
          </div>
        </div>
      )}
      {kind === 'landing' && (
        <div className="flex flex-col items-center justify-center gap-2 h-full">
          <div className="h-4 w-2/3 rounded-sm" style={{ backgroundColor: accent }} />
          <div className="h-2 w-1/2 rounded-sm" style={{ backgroundColor: dark, opacity: 0.25 }} />
          <div className="h-5 w-16 rounded-sm" style={{ backgroundColor: accent, opacity: 0.85 }} />
        </div>
      )}
      {kind === 'mobile' && (
        <div className="flex justify-center h-full">
          <div className="w-16 rounded-md border border-white/20 p-1.5 flex flex-col justify-between" style={{ backgroundColor: dark }}>
            <div className="h-2 w-8 rounded-sm" style={{ backgroundColor: accent }} />
            <div className="space-y-1">
              <div className="h-2.5 bg-white/20 rounded-sm" />
              <div className="h-2.5 bg-white/20 rounded-sm" />
            </div>
            <div className="h-2 w-full bg-white/15 rounded-sm" />
          </div>
        </div>
      )}
      {kind === 'portfolio' && (
        <div className="grid grid-cols-2 gap-2 h-full">
          <div className="rounded-sm p-1.5 flex flex-col justify-end" style={{ backgroundColor: dark }}>
            <div className="h-2 w-8" style={{ backgroundColor: light }} />
          </div>
          <div className="rounded-sm p-1.5 flex flex-col justify-end" style={{ backgroundColor: accent }}>
            <div className="h-2 w-8" style={{ backgroundColor: dark }} />
          </div>
        </div>
      )}
    </div>
  );
}
