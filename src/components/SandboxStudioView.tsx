import { useEffect, useMemo, useState } from 'react';
import {
  Play,
  Plus,
  Trash2,
  Download,
  Sparkles,
  Wrench,
  RotateCcw,
  ExternalLink,
  Copy,
  Check,
  Loader2,
  ShieldCheck,
  FolderOpen,
  TerminalSquare,
  Globe,
  Cpu,
  AlertCircle,
  CheckCircle2,
  Save,
} from 'lucide-react';
import type { ArtifactType } from '../types/agent';
import {
  SANDBOX_GITHUB_REPOS,
  SANDBOX_PRESETS,
  isValidSandboxFilename,
  sanitizeSandboxFilename,
  type SandboxRuntimeId,
  type SandboxVirtualFile,
} from '../utils/sandboxCatalog';
import {
  runPythonInPyodide,
  runQuickJsSandbox,
  type SandboxRunResult,
} from '../utils/sandboxEngine';
import { isSafeHttpUrl } from '../utils/urlGuard';

type SandboxTab = SandboxRuntimeId | 'repos';
type QuickJsTarget = 'browser' | 'server';

interface E2bStatus {
  provider: string;
  repoUrl: string;
  configured: boolean;
  envVar: string;
  note: string;
}

interface SandboxStudioViewProps {
  activeModelLabel: string;
  onRunModelPrompt: (
    systemInstruction: string,
    userPrompt: string,
    signal?: AbortSignal
  ) => Promise<string>;
  onSaveArtifact: (payload: {
    type: ArtifactType;
    title: string;
    filename: string;
    content: string;
    width?: number;
    height?: number;
  }) => void;
}

function extractFirstCodeBlock(raw: string): string {
  const match = raw.match(/```(?:[a-zA-Z0-9_-]+)?\s*\n([\s\S]*?)```/);
  return (match ? match[1] : raw).trim();
}

function triggerDownload(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function getDefaultEntryFile(runtime: SandboxRuntimeId): string {
  if (runtime === 'python') return 'main.py';
  if (runtime === 'html') return 'index.html';
  return 'main.js';
}

export function SandboxStudioView({
  activeModelLabel,
  onRunModelPrompt,
  onSaveArtifact,
}: SandboxStudioViewProps) {
  const [tab, setTab] = useState<SandboxTab>('quickjs');
  const [filesByRuntime, setFilesByRuntime] = useState<Record<SandboxRuntimeId, SandboxVirtualFile[]>>(() => ({
    quickjs: SANDBOX_PRESETS.find((p) => p.id === 'qjs-isolation')!.files.map((f) => ({ ...f })),
    python: SANDBOX_PRESETS.find((p) => p.id === 'py-stats')!.files.map((f) => ({ ...f })),
    html: SANDBOX_PRESETS.find((p) => p.id === 'html-canvas')!.files.map((f) => ({ ...f })),
  }));
  const [activeFileByRuntime, setActiveFileByRuntime] = useState<Record<SandboxRuntimeId, string>>({
    quickjs: 'main.js',
    python: 'main.py',
    html: 'index.html',
  });

  // Runtime controls
  const [timeoutMs, setTimeoutMs] = useState(2500);
  const [memoryLimitMb, setMemoryLimitMb] = useState(32);
  const [quickJsTarget, setQuickJsTarget] = useState<QuickJsTarget>('browser');

  // Execution state
  const [running, setRunning] = useState(false);
  const [statusNote, setStatusNote] = useState('');
  const [lastResult, setLastResult] = useState<SandboxRunResult | null>(null);
  const [htmlPreviewKey, setHtmlPreviewKey] = useState(0);
  const [notice, setNotice] = useState('');

  // Virtual file creator
  const [addingFile, setAddingFile] = useState(false);
  const [newFilename, setNewFilename] = useState('');

  // AI helper state
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');

  // GitHub repos & E2B status
  const [copiedId, setCopiedId] = useState('');
  const [e2bStatus, setE2bStatus] = useState<E2bStatus | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/sandbox/e2b/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: E2bStatus | null) => {
        if (active && data) setE2bStatus(data);
      })
      .catch(() => {
        // ignore offline state
      });
    return () => {
      active = false;
    };
  }, []);

  const flashNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(''), 2800);
  };

  const activeRuntime: SandboxRuntimeId = tab === 'repos' ? 'quickjs' : tab;
  const currentFiles = filesByRuntime[activeRuntime];
  const activeFilename =
    activeFileByRuntime[activeRuntime] &&
    currentFiles.some((f) => f.name === activeFileByRuntime[activeRuntime])
      ? activeFileByRuntime[activeRuntime]
      : currentFiles[0]?.name ?? getDefaultEntryFile(activeRuntime);
  const activeFile = currentFiles.find((f) => f.name === activeFilename) ?? currentFiles[0];

  const runtimePresets = useMemo(
    () => SANDBOX_PRESETS.filter((p) => p.runtime === activeRuntime),
    [activeRuntime]
  );

  const lineCount = useMemo(
    () => (activeFile ? activeFile.content.split('\n').length : 0),
    [activeFile]
  );

  const updateActiveFileContent = (content: string) => {
    setFilesByRuntime((prev) => ({
      ...prev,
      [activeRuntime]: prev[activeRuntime].map((f) =>
        f.name === activeFilename ? { ...f, content } : f
      ),
    }));
  };

  const handleLoadPreset = (presetId: string) => {
    const preset = SANDBOX_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setFilesByRuntime((prev) => ({
      ...prev,
      [preset.runtime]: preset.files.map((f) => ({ ...f })),
    }));
    setActiveFileByRuntime((prev) => ({
      ...prev,
      [preset.runtime]: preset.files[0]?.name ?? getDefaultEntryFile(preset.runtime),
    }));
    setLastResult(null);
    setAiError('');
    if (preset.runtime === 'html') setHtmlPreviewKey((k) => k + 1);
    flashNotice(`Loaded preset "${preset.label}"`);
  };

  const handleAddFile = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = sanitizeSandboxFilename(newFilename);
    if (!isValidSandboxFilename(cleaned)) return;
    if (currentFiles.some((f) => f.name === cleaned)) {
      flashNotice(`File "${cleaned}" already exists`);
      return;
    }
    setFilesByRuntime((prev) => ({
      ...prev,
      [activeRuntime]: [...prev[activeRuntime], { name: cleaned, content: '' }],
    }));
    setActiveFileByRuntime((prev) => ({ ...prev, [activeRuntime]: cleaned }));
    setNewFilename('');
    setAddingFile(false);
  };

  const handleDeleteFile = (name: string) => {
    if (currentFiles.length <= 1) return;
    const remaining = currentFiles.filter((f) => f.name !== name);
    setFilesByRuntime((prev) => ({ ...prev, [activeRuntime]: remaining }));
    if (activeFilename === name) {
      setActiveFileByRuntime((prev) => ({ ...prev, [activeRuntime]: remaining[0].name }));
    }
  };

  const syncReturnedFiles = (runtime: SandboxRuntimeId, map: Record<string, string>) => {
    const nextFiles: SandboxVirtualFile[] = Object.entries(map).map(([name, content]) => ({
      name,
      content,
    }));
    if (nextFiles.length > 0) {
      setFilesByRuntime((prev) => ({ ...prev, [runtime]: nextFiles }));
    }
  };

  const handleRun = async () => {
    if (activeRuntime === 'html') {
      setHtmlPreviewKey((k) => k + 1);
      flashNotice('Reloaded sandboxed HTML preview');
      return;
    }

    const entryFile =
      currentFiles.find((f) => f.name === activeFilename && (f.name.endsWith('.js') || f.name.endsWith('.py'))) ??
      currentFiles.find((f) => f.name === getDefaultEntryFile(activeRuntime)) ??
      currentFiles[0];
    if (!entryFile) return;

    const filesMap = Object.fromEntries(currentFiles.map((f) => [f.name, f.content]));
    setRunning(true);
    setStatusNote('');
    setAiError('');

    try {
      if (activeRuntime === 'quickjs') {
        if (quickJsTarget === 'server') {
          setStatusNote('Executing inside server-side QuickJS Wasm VM...');
          const res = await fetch('/api/sandbox/run-js', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              code: entryFile.content,
              timeoutMs: Math.min(timeoutMs, 3000),
              memoryLimitMb: Math.min(memoryLimitMb, 32),
              files: filesMap,
            }),
          });
          const data = (await res.json()) as SandboxRunResult;
          setLastResult(data);
          if (data.files && Object.keys(data.files).length > 0) {
            syncReturnedFiles('quickjs', data.files);
          }
        } else {
          setStatusNote('Executing inside browser QuickJS Wasm VM...');
          const result = await runQuickJsSandbox(entryFile.content, {
            timeoutMs,
            memoryLimitMb,
            files: filesMap,
          });
          setLastResult(result);
          syncReturnedFiles('quickjs', result.files);
        }
      } else {
        const result = await runPythonInPyodide(entryFile.content, filesMap, (msg) =>
          setStatusNote(msg)
        );
        setLastResult(result);
        syncReturnedFiles('python', result.files);
      }
    } catch (err) {
      setLastResult({
        ok: false,
        runtime: activeRuntime,
        logs: [],
        returnValue: 'undefined',
        error: err instanceof Error ? err.message : 'Unexpected sandbox error.',
        durationMs: 0,
        files: filesMap,
        changedFiles: [],
        truncatedLogs: false,
      });
    } finally {
      setRunning(false);
      setStatusNote('');
    }
  };

  const handleAiGenerate = async (mode: 'write' | 'fix') => {
    const goal = aiPrompt.trim();
    if (mode === 'write' && !goal) return;
    setAiLoading(true);
    setAiError('');
    try {
      const langLabel =
        activeRuntime === 'python'
          ? 'Python 3 (Pyodide Wasm, standard library only)'
          : activeRuntime === 'html'
            ? 'single self-contained HTML5/CSS/JS file'
            : 'vanilla ES2020 JavaScript (QuickJS Wasm — no window/document/fetch/Node APIs; use console.log and sandboxFS.readFile/writeFile/listFiles)';
      const fileList = currentFiles.map((f) => f.name).join(', ');
      const sys = `You write clean, safe, runnable code for an isolated ${langLabel} sandbox. Available virtual files: ${fileList}. Output ONLY a single fenced code block containing the complete updated contents of ${activeFilename}. No prose outside the code block.`;
      const prompt =
        mode === 'fix'
          ? `Fix this error in ${activeFilename}.\n\nERROR:\n${lastResult?.error ?? 'Check for bugs.'}\n\nCURRENT CODE:\n\`\`\`\n${activeFile?.content ?? ''}\n\`\`\``
          : `Write code for ${activeFilename} to accomplish: ${goal}`;
      const raw = await onRunModelPrompt(sys, prompt);
      const code = extractFirstCodeBlock(raw);
      if (code) {
        updateActiveFileContent(code);
        if (activeRuntime === 'html') setHtmlPreviewKey((k) => k + 1);
        flashNotice(
          mode === 'fix'
            ? `AI updated ${activeFilename} — click Run to verify`
            : `AI generated ${activeFilename} — click Run to execute`
        );
      }
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to generate code.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleSaveToDeliverables = () => {
    if (!activeFile) return;
    const isHtml = activeFile.name.endsWith('.html');
    const isMd = activeFile.name.endsWith('.md');
    onSaveArtifact({
      type: isHtml ? 'webapp' : isMd ? 'document' : 'code',
      title: `Sandbox: ${activeFile.name}`,
      filename: activeFile.name,
      content: activeFile.content,
    });
    flashNotice(`Saved ${activeFile.name} to Deliverables Library`);
  };

  const copyCommand = async (id: string, cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedId(id);
      setTimeout(() => setCopiedId(''), 1500);
    } catch {
      // clipboard denied silently
    }
  };

  const htmlSource =
    filesByRuntime.html.find((f) => f.name.endsWith('.html'))?.content ??
    filesByRuntime.html[0]?.content ??
    '';

  return (
    <div className="h-full overflow-y-auto px-6 py-8 sm:px-10 bg-zinc-50 dark:bg-zinc-950">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="space-y-2 max-w-2xl">
            <h1 className="text-2xl sm:text-3xl font-display font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
              Code Sandbox Studio
            </h1>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Execute JavaScript, Python, and interactive web apps safely inside real open-source WebAssembly &amp; iframe sandboxes — powered by{' '}
              <span className="font-mono text-xs">justjake/quickjs-emscripten</span> and{' '}
              <span className="font-mono text-xs">pyodide/pyodide</span>.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs font-mono text-zinc-500 shrink-0">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>Isolated Wasm &amp; sandboxed iframe · AI: {activeModelLabel}</span>
          </div>
        </div>

        {notice && (
          <div className="px-3.5 py-2 text-xs font-medium text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 rounded-lg">
            {notice}
          </div>
        )}

        {/* Runtime Tabs */}
        <div
          role="tablist"
          aria-label="Sandbox runtimes"
          className="flex flex-wrap items-center gap-1 border-b border-zinc-200 dark:border-zinc-800"
        >
          {(
            [
              { id: 'quickjs', label: 'QuickJS Wasm (JS)', icon: Cpu },
              { id: 'python', label: 'Python (Pyodide Wasm)', icon: TerminalSquare },
              { id: 'html', label: 'HTML / App Preview', icon: Globe },
              { id: 'repos', label: `GitHub Sandbox Repos (${SANDBOX_GITHUB_REPOS.length})`, icon: FolderOpen },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 -mb-px ${
                  active
                    ? 'border-zinc-900 dark:border-zinc-100 text-zinc-900 dark:text-zinc-50'
                    : 'border-transparent text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                {item.label}
              </button>
            );
          })}
        </div>

        {/* LIVE SANDBOX WORKBENCH */}
        {tab !== 'repos' && (
          <div className="space-y-4">
            {/* Control Strip */}
            <div className="p-4 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-mono text-zinc-500 mr-1">Presets:</span>
                  {runtimePresets.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleLoadPreset(preset.id)}
                      className="px-2.5 py-1 text-xs font-medium rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 hover:border-zinc-400 dark:hover:border-zinc-500 transition-colors"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {activeRuntime === 'quickjs' && (
                    <>
                      <select
                        value={quickJsTarget}
                        onChange={(e) => setQuickJsTarget(e.target.value as QuickJsTarget)}
                        aria-label="QuickJS execution host"
                        className="px-2 py-1 text-xs font-mono rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-700 dark:text-zinc-200"
                      >
                        <option value="browser">Run in: Browser Wasm</option>
                        <option value="server">Run in: Server Wasm</option>
                      </select>
                      <label className="inline-flex items-center gap-1.5 text-[11px] font-mono text-zinc-500">
                        Timeout
                        <select
                          value={timeoutMs}
                          onChange={(e) => setTimeoutMs(Number(e.target.value))}
                          aria-label="Timeout milliseconds"
                          className="px-1.5 py-1 rounded border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-800 dark:text-zinc-200"
                        >
                          <option value={500}>500 ms</option>
                          <option value={1500}>1.5 s</option>
                          <option value={2500}>2.5 s</option>
                          <option value={5000}>5 s</option>
                        </select>
                      </label>
                      <label className="inline-flex items-center gap-1.5 text-[11px] font-mono text-zinc-500">
                        RAM
                        <select
                          value={memoryLimitMb}
                          onChange={(e) => setMemoryLimitMb(Number(e.target.value))}
                          aria-label="Memory limit MB"
                          className="px-1.5 py-1 rounded border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-800 dark:text-zinc-200"
                        >
                          <option value={8}>8 MB</option>
                          <option value={32}>32 MB</option>
                          <option value={64}>64 MB</option>
                        </select>
                      </label>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={handleSaveToDeliverables}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                  >
                    <Save className="w-3.5 h-3.5" />
                    Save File
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRun()}
                    disabled={running}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 rounded-md hover:opacity-90 disabled:opacity-50"
                  >
                    {running ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                    {activeRuntime === 'html' ? 'Reload Preview' : running ? 'Running…' : 'Run Sandbox'}
                  </button>
                </div>
              </div>

              {/* AI Code Assistant Strip */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-3 border-t border-zinc-100 dark:border-zinc-800">
                <input
                  type="text"
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && aiPrompt.trim() && !aiLoading) {
                      void handleAiGenerate('write');
                    }
                  }}
                  placeholder={`Ask ${activeModelLabel} to write or update ${activeFilename} (e.g., "sort scores & compute median")…`}
                  aria-label="AI sandbox code prompt"
                  className="flex-1 min-w-0 px-3 py-1.5 text-xs rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950"
                />
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={aiLoading || !aiPrompt.trim()}
                    onClick={() => void handleAiGenerate('write')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-45"
                  >
                    {aiLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                    AI Write
                  </button>
                  {lastResult && !lastResult.ok && lastResult.error && (
                    <button
                      type="button"
                      disabled={aiLoading}
                      onClick={() => void handleAiGenerate('fix')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 rounded-md hover:opacity-90 disabled:opacity-45"
                    >
                      <Wrench className="w-3.5 h-3.5" />
                      AI Fix Error
                    </button>
                  )}
                </div>
              </div>
              {aiError && <p className="text-xs text-red-600 dark:text-red-400">{aiError}</p>}
            </div>

            {/* Split Editor + Live Output */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 min-h-[500px]">
              {/* Left: Virtual FS + Editor */}
              <div className="flex flex-col bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
                <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 overflow-x-auto">
                  <div className="flex items-center gap-1 min-w-0">
                    {currentFiles.map((file) => {
                      const active = file.name === activeFilename;
                      return (
                        <div
                          key={file.name}
                          className={`group inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-mono transition-colors shrink-0 ${
                            active
                              ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-700 font-semibold'
                              : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => setActiveFileByRuntime((prev) => ({ ...prev, [activeRuntime]: file.name }))}
                          >
                            {file.name}
                          </button>
                          {currentFiles.length > 1 && (
                            <button
                              type="button"
                              aria-label={`Remove ${file.name}`}
                              onClick={() => handleDeleteFile(file.name)}
                              className="opacity-50 hover:opacity-100 hover:text-red-600 ml-0.5"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                    {addingFile ? (
                      <form onSubmit={handleAddFile} className="inline-flex items-center gap-1 ml-1">
                        <input
                          type="text"
                          autoFocus
                          value={newFilename}
                          onChange={(e) => setNewFilename(e.target.value)}
                          placeholder="data.json"
                          aria-label="New virtual filename"
                          className="w-24 px-1.5 py-0.5 text-[11px] font-mono rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950"
                        />
                        <button
                          type="submit"
                          className="px-1.5 py-0.5 text-[11px] font-semibold rounded bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                        >
                          Add
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAddingFile(false);
                            setNewFilename('');
                          }}
                          className="text-[11px] text-zinc-500 px-1"
                        >
                          Cancel
                        </button>
                      </form>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setAddingFile(true)}
                        aria-label="Add virtual file"
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 shrink-0"
                      >
                        <Plus className="w-3 h-3" />
                        File
                      </button>
                    )}
                  </div>

                  {activeFile && (
                    <button
                      type="button"
                      onClick={() => triggerDownload(activeFile.name, activeFile.content)}
                      aria-label={`Download ${activeFile.name}`}
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 shrink-0"
                    >
                      <Download className="w-3 h-3" />
                    </button>
                  )}
                </div>

                <textarea
                  value={activeFile?.content ?? ''}
                  onChange={(e) => updateActiveFileContent(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Tab') {
                      e.preventDefault();
                      const el = e.currentTarget;
                      const start = el.selectionStart;
                      const end = el.selectionEnd;
                      const next = el.value.slice(0, start) + '  ' + el.value.slice(end);
                      updateActiveFileContent(next);
                      requestAnimationFrame(() => {
                        el.selectionStart = el.selectionEnd = start + 2;
                      });
                    } else if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                      e.preventDefault();
                      void handleRun();
                    }
                  }}
                  spellCheck={false}
                  aria-label={`Code editor for ${activeFilename}`}
                  className="flex-1 min-h-[420px] w-full p-4 font-mono text-xs leading-relaxed bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 resize-none focus:outline-none"
                />

                <div className="flex items-center justify-between px-4 py-2 border-t border-zinc-200 dark:border-zinc-800 text-[11px] font-mono text-zinc-500 bg-zinc-50 dark:bg-zinc-950/60">
                  <span>
                    {activeFilename} · {lineCount} lines · {currentFiles.length} virtual{' '}
                    {currentFiles.length === 1 ? 'file' : 'files'}
                  </span>
                  <span>Ctrl/⌘ + Enter to run</span>
                </div>
              </div>

              {/* Right: Console Output OR Sandboxed HTML Preview */}
              {activeRuntime === 'html' ? (
                <div className="flex flex-col bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
                  <div className="flex items-center justify-between px-4 py-2 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60">
                    <span className="text-[11px] font-mono text-zinc-500">
                      iframe sandbox=&quot;allow-scripts&quot; (no same-origin access)
                    </span>
                    <button
                      type="button"
                      onClick={() => setHtmlPreviewKey((k) => k + 1)}
                      className="inline-flex items-center gap-1 text-[11px] text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-50"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Reload
                    </button>
                  </div>
                  <iframe
                    key={htmlPreviewKey}
                    title="Sandboxed HTML App Preview"
                    sandbox="allow-scripts"
                    srcDoc={htmlSource}
                    className="flex-1 min-h-[450px] w-full bg-zinc-950 border-0"
                  />
                </div>
              ) : (
                <div className="flex flex-col bg-zinc-950 text-zinc-100 border border-zinc-800 rounded-xl overflow-hidden">
                  <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-b border-zinc-800">
                    <div className="flex items-center gap-2 text-xs font-mono">
                      <TerminalSquare className="w-3.5 h-3.5 text-zinc-400" />
                      <span>
                        {activeRuntime === 'python'
                          ? 'Pyodide CPython Wasm Output'
                          : `QuickJS Wasm Output (${quickJsTarget})`}
                      </span>
                    </div>
                    {lastResult && (
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-mono tabular-nums ${
                          lastResult.ok ? 'text-emerald-400' : 'text-red-400'
                        }`}
                      >
                        {lastResult.ok ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <AlertCircle className="w-3.5 h-3.5" />
                        )}
                        {lastResult.ok ? 'OK' : 'Error'} · {lastResult.durationMs} ms
                      </span>
                    )}
                  </div>

                  <div className="flex-1 min-h-[380px] max-h-[520px] overflow-y-auto p-4 font-mono text-xs space-y-2">
                    {running && (
                      <div className="flex items-center gap-2 text-blue-300">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>{statusNote || 'Executing inside isolated Wasm VM...'}</span>
                      </div>
                    )}

                    {!running && !lastResult && (
                      <div className="text-zinc-500 leading-relaxed">
                        Click <strong className="text-zinc-300">Run Sandbox</strong> to execute{' '}
                        <code className="text-zinc-300">{activeFilename}</code> inside an isolated
                        WebAssembly VM. Host cookies, DOM, Node <code className="text-zinc-300">fs</code>,
                        and network APIs are completely inaccessible inside the sandbox.
                      </div>
                    )}

                    {!running && lastResult && (
                      <>
                        {lastResult.logs.map((entry, idx) => (
                          <div
                            key={`${idx}-${entry.text.slice(0, 12)}`}
                            className={`whitespace-pre-wrap break-words leading-relaxed ${
                              entry.level === 'error'
                                ? 'text-red-400'
                                : entry.level === 'warn'
                                  ? 'text-amber-300'
                                  : 'text-zinc-200'
                            }`}
                          >
                            <span className="text-zinc-600 select-none mr-2">›</span>
                            {entry.text}
                          </div>
                        ))}

                        {lastResult.truncatedLogs && (
                          <div className="text-amber-400 text-[11px]">
                            (Log output truncated to protect browser memory.)
                          </div>
                        )}

                        {lastResult.error && (
                          <div className="p-3 rounded-lg bg-red-950/50 border border-red-900/70 text-red-300 whitespace-pre-wrap break-words">
                            {lastResult.error}
                          </div>
                        )}

                        <div className="pt-3 mt-3 border-t border-zinc-800/80 space-y-2">
                          <div className="text-[11px] text-zinc-500">Return value</div>
                          <pre className="p-2.5 rounded bg-zinc-900 text-emerald-300 whitespace-pre-wrap break-words">
                            {lastResult.returnValue}
                          </pre>
                        </div>

                        {lastResult.changedFiles.length > 0 && (
                          <div className="pt-2 space-y-1.5">
                            <div className="text-[11px] text-zinc-500">
                              Created / updated in virtual FS
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {lastResult.changedFiles.map((fname) => (
                                <button
                                  key={fname}
                                  type="button"
                                  onClick={() =>
                                    setActiveFileByRuntime((prev) => ({
                                      ...prev,
                                      [activeRuntime]: fname,
                                    }))
                                  }
                                  className="px-2 py-1 text-[11px] rounded bg-zinc-900 border border-zinc-700 text-blue-300 hover:border-blue-500"
                                >
                                  Open {fname}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 4: OPEN-SOURCE GITHUB SANDBOX REPOS & E2B STATUS */}
        {tab === 'repos' && (
          <div className="space-y-6">
            {/* Optional E2B Cloud Firecracker microVM Banner */}
            <section className="p-5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] font-mono text-zinc-500">
                    Optional Remote Cloud MicroVM · e2b-dev/e2b
                  </div>
                  <h2 className="text-sm font-display font-semibold text-zinc-900 dark:text-zinc-100 mt-0.5">
                    {e2bStatus?.configured
                      ? 'E2B Cloud Sandbox Key Detected'
                      : 'E2B Cloud Sandbox (Not Configured)'}
                  </h2>
                </div>
                <span
                  className={`text-xs font-mono ${
                    e2bStatus?.configured ? 'text-emerald-600 dark:text-emerald-400' : 'text-zinc-500'
                  }`}
                >
                  {e2bStatus?.configured ? 'Configured' : 'Local Wasm Active'}
                </span>
              </div>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                {e2bStatus?.note ??
                  'QuickJS Wasm, Pyodide Python Wasm, and sandboxed HTML previews work immediately with zero API keys.'}
              </p>
            </section>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {SANDBOX_GITHUB_REPOS.map((repo) => (
                <article
                  key={repo.id}
                  className="p-5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-3 flex flex-col justify-between"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-zinc-500">
                      <span>{repo.status}</span>
                      <span>{repo.license}</span>
                    </div>
                    <h3 className="text-sm font-display font-semibold text-zinc-900 dark:text-zinc-100">
                      {repo.name}
                    </h3>
                    {isSafeHttpUrl(repo.url) && (
                      <a
                        href={repo.url}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="inline-flex items-center gap-1 text-[11px] font-mono text-blue-600 dark:text-blue-400 hover:underline max-w-full min-w-0"
                      >
                        <span className="truncate">{repo.repo}</span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </a>
                    )}
                    <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                      {repo.description}
                    </p>
                    <p className="text-[11px] text-zinc-500 pt-0.5">
                      <strong className="text-zinc-700 dark:text-zinc-300">Isolation:</strong>{' '}
                      {repo.isolation}
                    </p>
                    <p className="text-[11px] text-zinc-500">
                      <strong className="text-zinc-700 dark:text-zinc-300">Best for:</strong>{' '}
                      {repo.bestFor}
                    </p>
                  </div>

                  <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800">
                    <div className="relative">
                      <pre className="p-2.5 pr-9 rounded-md bg-zinc-950 text-zinc-100 font-mono text-[11px] overflow-x-auto leading-relaxed">
                        {repo.setupCommand}
                      </pre>
                      <button
                        type="button"
                        onClick={() => void copyCommand(repo.id, repo.setupCommand)}
                        aria-label={`Copy setup command for ${repo.name}`}
                        className="absolute top-2 right-2 p-1 rounded text-zinc-400 hover:text-white"
                      >
                        {copiedId === repo.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
