import { useState } from 'react';
import { Search, ArrowUpRight } from 'lucide-react';
import type { Artifact, ArtifactType } from '../types/agent';
import { getArtifactIcon, getArtifactTypeLabel } from './ArtifactPanel';

interface LibraryViewProps {
  artifacts: Artifact[];
  onOpenArtifact: (artifact: Artifact) => void;
}

const FILTER_GROUPS: Array<{ label: string; types: ArtifactType[] | 'all' }> = [
  { label: 'All files', types: 'all' },
  { label: 'Images', types: ['image-svg', 'image-canvas'] },
  { label: 'Videos', types: ['video-canvas'] },
  { label: 'Audio', types: ['audio-webaudio'] },
  { label: '3D Models', types: ['model-3d'] },
  { label: 'Slides & Sheets', types: ['presentation', 'spreadsheet'] },
  { label: 'Docs & Apps', types: ['document', 'webapp', 'code'] },
];

export function LibraryView({ artifacts, onOpenArtifact }: LibraryViewProps) {
  const [query, setQuery] = useState('');
  const [groupIdx, setGroupIdx] = useState(0);

  const activeGroup = FILTER_GROUPS[groupIdx];
  const filtered = artifacts.filter((art) => {
    const matchesGroup =
      activeGroup.types === 'all' || activeGroup.types.includes(art.type);
    const q = query.trim().toLowerCase();
    const matchesQuery =
      !q ||
      art.title.toLowerCase().includes(q) ||
      art.filename.toLowerCase().includes(q) ||
      art.taskTitle.toLowerCase().includes(q);
    return matchesGroup && matchesQuery;
  });

  return (
    <div className="h-full overflow-y-auto px-6 py-8 sm:px-10 bg-zinc-50 dark:bg-zinc-950">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-display font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
              Deliverables Library
            </h1>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1 tabular-nums">
              {artifacts.length} rendered files across your workspace tasks.
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              placeholder="Search deliverables…"
              aria-label="Search deliverables"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 border-b border-zinc-200 dark:border-zinc-800 pb-4">
          {FILTER_GROUPS.map((g, idx) => (
            <button
              key={g.label}
              type="button"
              onClick={() => setGroupIdx(idx)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                idx === groupIdx
                  ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                  : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/60 dark:hover:bg-zinc-800'
              }`}
            >
              {g.label}
            </button>
          ))}
        </div>

        {filtered.length === 0 ? (
          <div className="py-16 text-center bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl">
            <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
              No deliverables match your filter
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
              Try another keyword or clear the category filter.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map((art) => {
              const Icon = getArtifactIcon(art.type);
              return (
                <button
                  key={art.id}
                  type="button"
                  onClick={() => onOpenArtifact(art)}
                  className="group text-left bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="w-9 h-9 rounded-lg bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center text-zinc-700 dark:text-zinc-200">
                        <Icon className="w-4 h-4" />
                      </div>
                      <ArrowUpRight className="w-4 h-4 text-zinc-400 group-hover:text-blue-600 transition-colors" />
                    </div>
                    {art.renderedImageUrl && (
                      <div className="w-full h-36 rounded-lg overflow-hidden border border-zinc-100 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950">
                        <img
                          src={art.renderedImageUrl}
                          alt={art.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}
                    <div>
                      <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                        {art.title}
                      </h3>
                      <p className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                        {getArtifactTypeLabel(art.type)} · {art.filename}
                      </p>
                    </div>
                  </div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate pt-3 border-t border-zinc-100 dark:border-zinc-800">
                    From: {art.taskTitle}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
