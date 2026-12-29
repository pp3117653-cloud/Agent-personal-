import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, AlertCircle, MessageSquareText } from 'lucide-react';
import type { Artifact, PresentationDeck } from '../../types/agent';
import { exportDeckPptx } from '../../utils/exporters';

interface PresentationRendererProps {
  artifact: Artifact;
}

const THEME_STYLES = {
  slate: {
    canvas: 'bg-slate-900 text-slate-50 border-slate-800',
    muted: 'text-slate-300',
    accent: 'bg-sky-400',
    accentText: 'text-sky-400',
  },
  cobalt: {
    canvas: 'bg-white text-slate-900 border-zinc-200',
    muted: 'text-slate-600',
    accent: 'bg-blue-600',
    accentText: 'text-blue-600',
  },
  emerald: {
    canvas: 'bg-emerald-50 text-emerald-950 border-emerald-200',
    muted: 'text-emerald-800',
    accent: 'bg-emerald-600',
    accentText: 'text-emerald-700',
  },
  sand: {
    canvas: 'bg-[#FAF8F5] text-stone-900 border-stone-200',
    muted: 'text-stone-600',
    accent: 'bg-amber-700',
    accentText: 'text-amber-700',
  },
};

export function PresentationRenderer({ artifact }: PresentationRendererProps) {
  const parsed = useMemo<{ deck: PresentationDeck | null; error: string | null }>(() => {
    try {
      const data = JSON.parse(artifact.content) as PresentationDeck;
      if (!data || !Array.isArray(data.slides) || data.slides.length === 0) {
        return { deck: null, error: 'Presentation JSON must include a non-empty "slides" array.' };
      }
      return { deck: data, error: null };
    } catch (err) {
      return {
        deck: null,
        error: err instanceof Error ? `Invalid presentation JSON: ${err.message}` : 'Invalid JSON.',
      };
    }
  }, [artifact.content]);

  const [slideIdx, setSlideIdx] = useState(0);
  const [showNotes, setShowNotes] = useState(true);
  const [exporting, setExporting] = useState(false);

  if (parsed.error || !parsed.deck) {
    return (
      <div className="p-6">
        <div className="flex items-start gap-2 px-3 py-2 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-md">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{parsed.error || 'Unable to parse presentation.'}</span>
        </div>
      </div>
    );
  }

  const deck = parsed.deck;
  const slide = deck.slides[slideIdx] ?? deck.slides[0];
  const theme = THEME_STYLES[deck.theme ?? 'cobalt'];

  const handleExport = async () => {
    setExporting(true);
    try {
      await exportDeckPptx(deck, artifact.filename);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
        <div className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums whitespace-nowrap">
          <span>Slide {slideIdx + 1} of {deck.slides.length}</span>
          {deck.audience && (
            <>
              <span className="mx-1.5" aria-hidden="true">·</span>
              <span>{deck.audience}</span>
            </>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowNotes((n) => !n)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
              showNotes
                ? 'bg-zinc-100 dark:bg-zinc-800 border-zinc-300 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100'
                : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
            }`}
          >
            <MessageSquareText className="w-3.5 h-3.5" />
            Speaker Notes
          </button>
          <button
            type="button"
            onClick={handleExport}
            disabled={exporting}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 rounded-md hover:bg-zinc-800 dark:hover:bg-white disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            {exporting ? 'Exporting…' : 'Download .pptx'}
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto p-5 flex flex-col items-center gap-4 bg-zinc-100 dark:bg-zinc-950/60">
        {/* 16:9 Slide Canvas */}
        <div
          className={`w-full max-w-[780px] aspect-[16/9] rounded-xl border shadow-sm p-8 sm:p-10 flex flex-col justify-between ${theme.canvas}`}
        >
          {slide.layout === 'title' ? (
            <div className="my-auto space-y-4">
              <div className={`h-1.5 w-14 rounded-full ${theme.accent}`} />
              <h2 className="text-3xl sm:text-4xl font-display font-bold tracking-tight leading-tight">
                {slide.title}
              </h2>
              {slide.subtitle && (
                <p className={`text-base sm:text-lg max-w-xl leading-relaxed ${theme.muted}`}>
                  {slide.subtitle}
                </p>
              )}
            </div>
          ) : slide.layout === 'metric' && slide.metric ? (
            <div className="my-auto space-y-3">
              <h3 className="text-lg font-display font-semibold">{slide.title}</h3>
              <div className={`text-5xl sm:text-6xl font-display font-bold tabular-nums ${theme.accentText}`}>
                {slide.metric.value}
              </div>
              <p className="text-lg font-medium">{slide.metric.label}</p>
              {slide.metric.context && (
                <p className={`text-sm max-w-lg leading-relaxed ${theme.muted}`}>
                  {slide.metric.context}
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <div className={`h-1 w-10 rounded-full mb-3 ${theme.accent}`} />
                <h3 className="text-2xl sm:text-3xl font-display font-semibold tracking-tight">
                  {slide.title}
                </h3>
                {slide.subtitle && (
                  <p className={`text-sm mt-1 ${theme.muted}`}>{slide.subtitle}</p>
                )}
              </div>
              {slide.bullets && slide.bullets.length > 0 && (
                <ul className="space-y-2.5 text-sm sm:text-base leading-relaxed list-disc pl-5">
                  {slide.bullets.map((b, i) => (
                    <li key={i}>{b}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div className={`flex items-center justify-between text-xs pt-4 border-t border-current/10 tabular-nums ${theme.muted}`}>
            <span>{deck.title}</span>
            <span>{slideIdx + 1} / {deck.slides.length}</span>
          </div>
        </div>

        {/* Navigation controls */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setSlideIdx((i) => Math.max(0, i - 1))}
            disabled={slideIdx === 0}
            aria-label="Previous slide"
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-md hover:bg-zinc-50 dark:hover:bg-zinc-800 disabled:opacity-40 transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
            Previous
          </button>
          <div className="flex items-center gap-1.5 overflow-x-auto max-w-[320px] px-1">
            {deck.slides.map((s, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setSlideIdx(idx)}
                aria-label={`Go to slide ${idx + 1}: ${s.title}`}
                className={`w-7 h-7 rounded text-xs font-mono tabular-nums transition-colors shrink-0 ${
                  idx === slideIdx
                    ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 font-semibold'
                    : 'bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                }`}
              >
                {idx + 1}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setSlideIdx((i) => Math.min(deck.slides.length - 1, i + 1))}
            disabled={slideIdx === deck.slides.length - 1}
            aria-label="Next slide"
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-md hover:bg-zinc-50 dark:hover:bg-zinc-800 disabled:opacity-40 transition-colors"
          >
            Next
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* Speaker notes */}
        {showNotes && (
          <div className="w-full max-w-[780px] bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg p-4">
            <h4 className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 mb-1.5">
              Speaker Notes
            </h4>
            <p className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
              {slide.notes || 'No speaker notes for this slide.'}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
