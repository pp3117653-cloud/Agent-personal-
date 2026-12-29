import { useState } from 'react';
import {
  Plus,
  Trash2,
  CheckCircle2,
  Circle,
  Play,
  Bookmark,
  Bell,
  Info,
  Pencil,
  Check,
  X,
  UserCheck,
} from 'lucide-react';
import type {
  AgentIdentityProfile,
  MemoryNote,
  MemoryTier,
  ReminderCadence,
  ReminderItem,
} from '../types/agent';
import { isMemoryExpired, summarizeTierMemories } from '../utils/memoryEngine';

interface MemoryRemindersViewProps {
  memoryEnabled: boolean;
  onToggleMemoryEnabled: (enabled: boolean) => void;
  memoryNotes: MemoryNote[];
  onAddNote: (label: string, content: string, tier: MemoryTier, ttlDays?: number) => void;
  onUpdateNote: (id: string, label: string, content: string, tier: MemoryTier) => void;
  onToggleNote: (id: string) => void;
  onDeleteNote: (id: string) => void;
  onPruneExpired: () => void;
  onClearAllMemory: () => void;
  identity: AgentIdentityProfile;
  onUpdateIdentity: (next: AgentIdentityProfile) => void;
  reminders: ReminderItem[];
  onAddReminder: (title: string, dueAt: string, cadence: ReminderCadence, prompt?: string) => void;
  onToggleReminder: (id: string) => void;
  onDeleteReminder: (id: string) => void;
  onRunReminder: (reminder: ReminderItem) => void;
}

const TIERS: ('all' | MemoryTier)[] = ['all', 'episodic', 'semantic', 'procedural', 'long-term'];

export function MemoryRemindersView({
  memoryEnabled,
  onToggleMemoryEnabled,
  memoryNotes,
  onAddNote,
  onUpdateNote,
  onToggleNote,
  onDeleteNote,
  onPruneExpired,
  onClearAllMemory,
  identity,
  onUpdateIdentity,
  reminders,
  onAddReminder,
  onToggleReminder,
  onDeleteReminder,
  onRunReminder,
}: MemoryRemindersViewProps) {
  const [noteLabel, setNoteLabel] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [noteTier, setNoteTier] = useState<MemoryTier>('procedural');
  const [noteTtlDays, setNoteTtlDays] = useState<string>('0');
  const [tierFilter, setTierFilter] = useState<'all' | MemoryTier>('all');
  const [summaryText, setSummaryText] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editLabel, setEditLabel] = useState('');
  const [editContent, setEditContent] = useState('');
  const [editTier, setEditTier] = useState<MemoryTier>('procedural');

  const [remTitle, setRemTitle] = useState('');
  const [remDue, setRemDue] = useState('');
  const [remCadence, setRemCadence] = useState<ReminderCadence>('weekly');
  const [remPrompt, setRemPrompt] = useState('');

  const handleCreateNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteLabel.trim() || !noteContent.trim()) return;
    const ttl = Number(noteTtlDays);
    onAddNote(noteLabel.trim(), noteContent.trim(), noteTier, ttl > 0 ? ttl : undefined);
    setNoteLabel('');
    setNoteContent('');
  };

  const handleSaveEdit = (id: string) => {
    if (!editLabel.trim() || !editContent.trim()) return;
    onUpdateNote(id, editLabel.trim(), editContent.trim(), editTier);
    setEditingId(null);
  };

  const handleSummarize = () => {
    const targetTier: MemoryTier = tierFilter === 'all' ? 'episodic' : tierFilter;
    const summary = summarizeTierMemories(memoryNotes, targetTier);
    setSummaryText(
      summary
        ? `[${targetTier} summary] ${summary}`
        : `No active notes in the ${targetTier} tier yet.`
    );
  };

  const handleCreateReminder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!remTitle.trim()) return;
    onAddReminder(
      remTitle.trim(),
      remDue || new Date(Date.now() + 86_400_000).toISOString().slice(0, 16),
      remCadence,
      remPrompt.trim() || undefined
    );
    setRemTitle('');
    setRemDue('');
    setRemPrompt('');
  };

  const activeNotesCount = memoryNotes.filter((n) => n.enabled && !isMemoryExpired(n)).length;
  const expiredCount = memoryNotes.filter((n) => isMemoryExpired(n)).length;
  const visibleNotes =
    tierFilter === 'all'
      ? memoryNotes
      : memoryNotes.filter((n) => (n.tier ?? 'procedural') === tierFilter);

  return (
    <div className="h-full overflow-y-auto px-6 py-8 sm:px-10 bg-zinc-50 dark:bg-zinc-950">
      <div className="max-w-5xl mx-auto space-y-8">
        <div className="space-y-2 max-w-2xl">
          <h1 className="text-2xl sm:text-3xl font-display font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
            Memory, Identity & Reminders
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
            Manage consent-gated 4-tier memory (episodic, semantic, procedural, long-term), persistent preferences and goals, and local reminders. Atelier Agent is an AI software assistant — it is not human and does not possess consciousness.
          </p>
        </div>

        {/* Persistent Identity, Preferences & Goals */}
        <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center text-zinc-700 dark:text-zinc-200">
              <UserCheck className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-display font-semibold text-zinc-900 dark:text-zinc-100">
                Assistant Identity & User Goals
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Goals and preferences are injected only when memory consent is enabled below.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1 text-xs">
              <span className="font-medium text-zinc-700 dark:text-zinc-300">Assistant name</span>
              <input
                type="text"
                value={identity.displayName}
                onChange={(e) => onUpdateIdentity({ ...identity, displayName: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-medium text-zinc-700 dark:text-zinc-300">Communication tone</span>
              <select
                value={identity.tone}
                onChange={(e) =>
                  onUpdateIdentity({
                    ...identity,
                    tone: e.target.value as AgentIdentityProfile['tone'],
                  })
                }
                className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
              >
                <option value="concise">Concise & direct</option>
                <option value="warm">Warm & encouraging</option>
                <option value="analytical">Analytical & precise</option>
                <option value="teaching">Step-by-step teaching</option>
              </select>
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-medium text-zinc-700 dark:text-zinc-300">Current goals</span>
              <input
                type="text"
                placeholder="e.g. Launch MVP website and finish quarterly report"
                value={identity.userGoals}
                onChange={(e) => onUpdateIdentity({ ...identity, userGoals: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-medium text-zinc-700 dark:text-zinc-300">Standing preferences</span>
              <input
                type="text"
                placeholder="e.g. Metric units, Rs. currency, concise bullet points"
                value={identity.preferences}
                onChange={(e) => onUpdateIdentity({ ...identity, preferences: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
              />
            </label>
          </div>
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          {/* 4-Tier Governed Memory Lifecycle */}
          <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center text-zinc-700 dark:text-zinc-200">
                  <Bookmark className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-base font-display font-semibold text-zinc-900 dark:text-zinc-100">
                    Governed Memory (4 Tiers)
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                    {memoryEnabled
                      ? `${activeNotesCount} active note${activeNotesCount === 1 ? '' : 's'} consented`
                      : 'Consent off — memory paused'}
                  </p>
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 cursor-pointer whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={memoryEnabled}
                  onChange={(e) => onToggleMemoryEnabled(e.target.checked)}
                  className="w-4 h-4 accent-blue-600"
                />
                Consent
              </label>
            </div>

            <form
              onSubmit={handleCreateNote}
              className="space-y-2.5 pt-2 border-t border-zinc-100 dark:border-zinc-800"
            >
              <input
                type="text"
                placeholder="Label (e.g. Currency, Audience, Coding convention)"
                aria-label="Memory note label"
                value={noteLabel}
                onChange={(e) => setNoteLabel(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <div className="grid grid-cols-2 gap-2.5">
                <select
                  aria-label="Memory tier"
                  value={noteTier}
                  onChange={(e) => setNoteTier(e.target.value as MemoryTier)}
                  className="px-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                >
                  <option value="episodic">Episodic (events)</option>
                  <option value="semantic">Semantic (facts)</option>
                  <option value="procedural">Procedural (habits)</option>
                  <option value="long-term">Long-term (goals)</option>
                </select>
                <select
                  aria-label="Memory expiry"
                  value={noteTtlDays}
                  onChange={(e) => setNoteTtlDays(e.target.value)}
                  className="px-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                >
                  <option value="0">Never expire</option>
                  <option value="7">Expire in 7 days</option>
                  <option value="30">Expire in 30 days</option>
                  <option value="90">Expire in 90 days</option>
                </select>
              </div>
              <textarea
                rows={2}
                placeholder="Preference, fact, or project detail to recall when consented…"
                aria-label="Memory note content"
                value={noteContent}
                onChange={(e) => setNoteContent(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
              />
              <button
                type="submit"
                disabled={!noteLabel.trim() || !noteContent.trim()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 rounded-md hover:bg-zinc-800 dark:hover:bg-white disabled:opacity-40 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                Save Note
              </button>
            </form>

            {/* Tier filter & lifecycle controls */}
            <div className="space-y-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
              <div className="flex flex-wrap items-center gap-1">
                {TIERS.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTierFilter(t)}
                    className={`px-2 py-1 text-[11px] font-medium capitalize rounded transition-colors ${
                      tierFilter === t
                        ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                        : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={handleSummarize}
                  className="text-blue-600 dark:text-blue-400 hover:underline"
                >
                  Summarize tier
                </button>
                {expiredCount > 0 && (
                  <button
                    type="button"
                    onClick={onPruneExpired}
                    className="text-amber-600 dark:text-amber-400 hover:underline"
                  >
                    Prune expired ({expiredCount})
                  </button>
                )}
                {memoryNotes.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearAllMemory}
                    className="text-red-600 dark:text-red-400 hover:underline"
                  >
                    Delete all memory
                  </button>
                )}
              </div>
              {summaryText && (
                <div className="p-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-600 dark:text-zinc-400">
                  {summaryText}
                </div>
              )}
            </div>

            <div className="space-y-2 pt-1">
              {visibleNotes.length === 0 ? (
                <p className="text-xs text-zinc-500 dark:text-zinc-400 py-4 text-center">
                  No saved notes in this tier yet.
                </p>
              ) : (
                visibleNotes.map((note) => {
                  const expired = isMemoryExpired(note);
                  const isEditing = editingId === note.id;
                  return (
                    <div
                      key={note.id}
                      className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-950/50"
                    >
                      {isEditing ? (
                        <div className="space-y-2">
                          <input
                            type="text"
                            value={editLabel}
                            onChange={(e) => setEditLabel(e.target.value)}
                            className="w-full px-2.5 py-1.5 text-xs rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                          />
                          <select
                            value={editTier}
                            onChange={(e) => setEditTier(e.target.value as MemoryTier)}
                            className="w-full px-2.5 py-1.5 text-xs rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                          >
                            <option value="episodic">Episodic</option>
                            <option value="semantic">Semantic</option>
                            <option value="procedural">Procedural</option>
                            <option value="long-term">Long-term</option>
                          </select>
                          <textarea
                            rows={2}
                            value={editContent}
                            onChange={(e) => setEditContent(e.target.value)}
                            className="w-full px-2.5 py-1.5 text-xs rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 resize-none"
                          />
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleSaveEdit(note.id)}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded"
                            >
                              <Check className="w-3 h-3" /> Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] text-zinc-500"
                            >
                              <X className="w-3 h-3" /> Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-start justify-between gap-2.5">
                          <label className="flex items-start gap-2.5 flex-1 min-w-0 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={note.enabled}
                              onChange={() => onToggleNote(note.id)}
                              aria-label={`Include memory note ${note.label}`}
                              className="w-4 h-4 accent-blue-600 mt-0.5 shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-baseline gap-2">
                                <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                                  {note.label}
                                </span>
                                <span className="text-[10px] font-mono text-zinc-400">
                                  {note.tier ?? 'procedural'}
                                  {expired ? ' · expired' : ''}
                                </span>
                              </div>
                              <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5 leading-relaxed">
                                {note.content}
                              </p>
                            </div>
                          </label>
                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(note.id);
                                setEditLabel(note.label);
                                setEditContent(note.content);
                                setEditTier(note.tier ?? 'procedural');
                              }}
                              aria-label={`Edit memory note ${note.label}`}
                              className="w-7 h-7 inline-flex items-center justify-center rounded text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteNote(note.id)}
                              aria-label={`Delete memory note ${note.label}`}
                              className="w-7 h-7 inline-flex items-center justify-center rounded text-zinc-400 hover:text-red-600"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </section>

          {/* Local Reminders & Recurring Checks */}
          <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 space-y-5">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center text-zinc-700 dark:text-zinc-200">
                <Bell className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-base font-display font-semibold text-zinc-900 dark:text-zinc-100">
                  Reminders & Checks
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                  {reminders.filter((r) => !r.completed).length} active reminder
                  {reminders.filter((r) => !r.completed).length === 1 ? '' : 's'}
                </p>
              </div>
            </div>

            <form
              onSubmit={handleCreateReminder}
              className="space-y-2.5 pt-2 border-t border-zinc-100 dark:border-zinc-800"
            >
              <input
                type="text"
                placeholder="Reminder title (e.g. Check 2027 scholarship deadlines)"
                aria-label="Reminder title"
                value={remTitle}
                onChange={(e) => setRemTitle(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="datetime-local"
                  aria-label="Reminder due date"
                  value={remDue}
                  onChange={(e) => setRemDue(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <select
                  aria-label="Reminder cadence"
                  value={remCadence}
                  onChange={(e) => setRemCadence(e.target.value as ReminderCadence)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="once">One-time</option>
                  <option value="daily">Daily check</option>
                  <option value="weekly">Weekly check</option>
                </select>
              </div>
              <input
                type="text"
                placeholder="Optional prompt to run when you click Run now"
                aria-label="Reminder prompt"
                value={remPrompt}
                onChange={(e) => setRemPrompt(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <button
                type="submit"
                disabled={!remTitle.trim()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 rounded-md hover:bg-zinc-800 dark:hover:bg-white disabled:opacity-40 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Reminder
              </button>
            </form>

            <div className="space-y-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
              {reminders.length === 0 ? (
                <p className="text-xs text-zinc-500 dark:text-zinc-400 py-4 text-center">
                  No reminders scheduled yet. Add a deadline or recurring check above.
                </p>
              ) : (
                reminders.map((rem) => (
                  <div
                    key={rem.id}
                    className="flex items-start justify-between gap-3 p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-950/50"
                  >
                    <div className="flex items-start gap-2.5 flex-1 min-w-0">
                      <button
                        type="button"
                        onClick={() => onToggleReminder(rem.id)}
                        aria-label={`Mark reminder ${rem.title} ${rem.completed ? 'incomplete' : 'complete'}`}
                        className="mt-0.5 text-zinc-500 hover:text-emerald-600 shrink-0"
                      >
                        {rem.completed ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        ) : (
                          <Circle className="w-4 h-4" />
                        )}
                      </button>
                      <div className="min-w-0">
                        <div
                          className={`text-xs font-semibold ${
                            rem.completed
                              ? 'line-through text-zinc-400'
                              : 'text-zinc-900 dark:text-zinc-100'
                          }`}
                        >
                          {rem.title}
                        </div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums mt-0.5">
                          {rem.cadence} · Due {rem.dueAt.replace('T', ' ')}
                        </div>
                        {rem.prompt && (
                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 line-clamp-2">
                            {rem.prompt}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {rem.prompt && (
                        <button
                          type="button"
                          onClick={() => onRunReminder(rem)}
                          aria-label={`Run reminder ${rem.title} now`}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-900/60 rounded hover:bg-blue-50 dark:hover:bg-blue-950/40 whitespace-nowrap"
                        >
                          <Play className="w-3 h-3" />
                          Run now
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteReminder(rem.id)}
                        aria-label={`Delete reminder ${rem.title}`}
                        className="w-7 h-7 inline-flex items-center justify-center rounded text-zinc-400 hover:text-red-600 hover:bg-zinc-100 dark:hover:bg-zinc-800 shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="flex items-start gap-2 pt-2 text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
              <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>
                Memory and reminders are stored only in your browser. Data is never retained without explicit consent above.
              </span>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
