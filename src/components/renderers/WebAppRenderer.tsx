import { useEffect, useMemo, useState } from 'react';
import { Monitor, Smartphone, RotateCw, Download, Play, Terminal } from 'lucide-react';
import type { Artifact } from '../../types/agent';
import { downloadTextFile } from '../../utils/exporters';

interface WebAppRendererProps {
  artifact: Artifact;
}

export function WebAppRenderer({ artifact }: WebAppRendererProps) {
  const isCodeOnly = artifact.type === 'code';
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [reloadKey, setReloadKey] = useState(0);
  const [runLogs, setRunLogs] = useState<string[] | null>(null);
  const [runningJs, setRunningJs] = useState(false);

  const lang = (artifact.meta.language || '').toLowerCase() || (artifact.filename.split('.').pop() ?? 'txt');
  const isRunnableJs = isCodeOnly && (lang === 'js' || lang === 'javascript');

  useEffect(() => {
    if (!isRunnableJs) return;
    const onMsg = (e: MessageEvent) => {
      if (e.data && e.data.kind === 'atelier-code-logs' && Array.isArray(e.data.logs)) {
        setRunLogs(e.data.logs.map(String));
        setRunningJs(false);
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [isRunnableJs]);

  const jsRunnerDoc = useMemo(() => {
    if (!runningJs || !isRunnableJs) return '';
    const safeCode = artifact.content.replace(/<\/script>/gi, '<\\/script>');
    return `<!doctype html><html><body><script>
      const logs = [];
      const origLog = console.log;
      console.log = (...args) => { logs.push(args.map((a) => typeof a === 'object' ? JSON.stringify(a) : String(a)).join(' ')); };
      try {
        ${safeCode}
      } catch (err) {
        logs.push('ERROR: ' + (err && err.message ? err.message : String(err)));
      }
      parent.postMessage({ kind: 'atelier-code-logs', logs: logs.length ? logs : ['(Script finished with no console output)'] }, '*');
    </script></body></html>`;
  }, [runningJs, isRunnableJs, artifact.content, reloadKey]);

  const handleDownload = () => {
    const mime = isCodeOnly ? 'text/plain;charset=utf-8' : 'text/html;charset=utf-8';
    downloadTextFile(artifact.content, artifact.filename, mime);
  };

  if (isCodeOnly) {
    return (
      <div className="flex flex-col h-full">
        {runningJs && (
          <iframe
            key={reloadKey}
            title="JavaScript code runner sandbox"
            sandbox="allow-scripts"
            srcDoc={jsRunnerDoc}
            className="hidden"
          />
        )}
        <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
          <span className="text-xs font-mono text-zinc-500 dark:text-zinc-400">
            {artifact.filename} · {lang}
          </span>
          <div className="flex items-center gap-2">
            {isRunnableJs && (
              <button
                type="button"
                onClick={() => {
                  setRunLogs(null);
                  setRunningJs(true);
                  setReloadKey((k) => k + 1);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                <Play className="w-3.5 h-3.5" />
                Run Script
              </button>
            )}
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 rounded-md hover:bg-zinc-800 dark:hover:bg-white transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Download File
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-auto p-4 space-y-4 bg-zinc-950">
          <pre className="text-xs leading-relaxed font-mono text-zinc-100 whitespace-pre overflow-x-auto">
            {artifact.content}
          </pre>
          {runLogs && (
            <div className="border-t border-zinc-800 pt-3">
              <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-400 mb-2">
                <Terminal className="w-3.5 h-3.5" />
                Console Output
              </div>
              <pre className="p-3 rounded-lg bg-zinc-900 text-emerald-400 font-mono text-xs whitespace-pre-wrap">
                {runLogs.join('\n')}
              </pre>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
        <div className="flex items-center gap-1 p-0.5 bg-zinc-100 dark:bg-zinc-800 rounded-md">
          <button
            type="button"
            onClick={() => setViewport('desktop')}
            aria-label="Desktop preview width"
            className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded transition-colors ${
              viewport === 'desktop'
                ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs'
                : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100'
            }`}
          >
            <Monitor className="w-3.5 h-3.5" />
            Desktop
          </button>
          <button
            type="button"
            onClick={() => setViewport('mobile')}
            aria-label="Mobile preview width"
            className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded transition-colors ${
              viewport === 'mobile'
                ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs'
                : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            Mobile
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setReloadKey((k) => k + 1)}
            aria-label="Reload preview"
            className="w-8 h-8 inline-flex items-center justify-center rounded-md border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors shrink-0"
          >
            <RotateCw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 rounded-md hover:bg-zinc-800 dark:hover:bg-white transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Download HTML
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto p-4 flex justify-center bg-zinc-100 dark:bg-zinc-950/60">
        <iframe
          key={reloadKey}
          title={`Live preview for ${artifact.title}`}
          sandbox="allow-scripts allow-forms"
          srcDoc={artifact.content}
          className={`h-full min-h-[420px] bg-white border border-zinc-200 dark:border-zinc-800 rounded-lg shadow-sm transition-all duration-200 ${
            viewport === 'mobile' ? 'w-[390px] max-w-full' : 'w-full'
          }`}
        />
      </div>
    </div>
  );
}
