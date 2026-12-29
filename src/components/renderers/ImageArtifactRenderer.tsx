import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, RefreshCw, AlertCircle } from 'lucide-react';
import type { Artifact } from '../../types/agent';
import { downloadDataUrl, downloadTextFile, svgToPngDataUrl } from '../../utils/exporters';

interface ImageArtifactRendererProps {
  artifact: Artifact;
  onRendered?: (dataUrl: string) => void;
}

function buildCanvasSandboxDoc(code: string, width: number, height: number): string {
  const safeCode = code.replace(/<\/script>/gi, '<\\/script>');
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  html, body { margin: 0; padding: 0; background: transparent; overflow: hidden; width: 100%; height: 100%; }
  canvas { width: 100%; height: 100%; object-fit: contain; display: block; }
</style>
</head>
<body>
<canvas id="c" width="${width}" height="${height}"></canvas>
<script>
  try {
    const canvas = document.getElementById('c');
    const ctx = canvas.getContext('2d');
    const width = ${width};
    const height = ${height};
    ${safeCode}
    const dataUrl = canvas.toDataURL('image/png');
    const notify = () => parent.postMessage({ kind: 'atelier-image-rendered', id: ${JSON.stringify(width + 'x' + height)}, dataUrl, width, height }, '*');
    notify();
    window.addEventListener('load', notify);
    setTimeout(notify, 150);
  } catch (err) {
    parent.postMessage({ kind: 'atelier-image-error', error: String(err && err.message ? err.message : err) }, '*');
  }
</script>
</body>
</html>`;
}

export function ImageArtifactRenderer({ artifact, onRendered }: ImageArtifactRendererProps) {
  const width = artifact.meta.width ?? 1080;
  const height = artifact.meta.height ?? 1080;
  const isSvg = artifact.type === 'image-svg';

  const [pngUrl, setPngUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [runKey, setRunKey] = useState(0);
  const [exporting, setExporting] = useState(false);
  const onRenderedRef = useRef(onRendered);
  onRenderedRef.current = onRendered;

  // Safe Blob URL for SVG rendering (avoids dangerouslySetInnerHTML)
  const svgBlobUrl = useMemo(() => {
    if (!isSvg) return null;
    const content = artifact.content.trim();
    const wrapped = content.startsWith('<svg')
      ? content
      : `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}">${content}</svg>`;
    return URL.createObjectURL(new Blob([wrapped], { type: 'image/svg+xml;charset=utf-8' }));
  }, [isSvg, artifact.content, width, height]);

  useEffect(() => {
    if (!svgBlobUrl) return;
    let active = true;
    svgToPngDataUrl(artifact.content, width, height)
      .then((url) => {
        if (!active) return;
        setPngUrl(url);
        setError(null);
        onRenderedRef.current?.(url);
      })
      .catch(() => {
        if (active) setPngUrl(null);
      });
    return () => {
      active = false;
      URL.revokeObjectURL(svgBlobUrl);
    };
  }, [svgBlobUrl, artifact.content, width, height]);

  // Listen for Canvas2D sandbox messages
  useEffect(() => {
    if (isSvg) return;
    const handleMsg = (event: MessageEvent) => {
      const data = event.data;
      if (!data || typeof data !== 'object') return;
      if (data.kind === 'atelier-image-rendered' && typeof data.dataUrl === 'string') {
        setPngUrl(data.dataUrl);
        setError(null);
        onRenderedRef.current?.(data.dataUrl);
      } else if (data.kind === 'atelier-image-error') {
        setError(String(data.error || 'Failed to execute canvas code.'));
      }
    };
    window.addEventListener('message', handleMsg);
    return () => window.removeEventListener('message', handleMsg);
  }, [isSvg]);

  const canvasSrcDoc = useMemo(() => {
    if (isSvg) return '';
    return buildCanvasSandboxDoc(artifact.content, width, height);
  }, [isSvg, artifact.content, width, height, runKey]);

  const handleDownloadPng = async () => {
    setExporting(true);
    try {
      const url = pngUrl ?? (isSvg ? await svgToPngDataUrl(artifact.content, width, height) : null);
      if (url) {
        const pngName = artifact.filename.replace(/\.[^.]+$/, '') + '.png';
        downloadDataUrl(url, pngName);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to export PNG.');
    } finally {
      setExporting(false);
    }
  };

  const handleDownloadSvg = () => {
    const svgName = artifact.filename.endsWith('.svg')
      ? artifact.filename
      : artifact.filename.replace(/\.[^.]+$/, '') + '.svg';
    downloadTextFile(artifact.content, svgName, 'image/svg+xml;charset=utf-8');
  };

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
        <div className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums whitespace-nowrap">
          <span>{isSvg ? 'SVG vector' : 'Canvas2D render'}</span>
          <span className="mx-1.5" aria-hidden="true">·</span>
          <span>{width} × {height} px</span>
        </div>
        <div className="flex items-center gap-2">
          {!isSvg && (
            <button
              type="button"
              onClick={() => setRunKey((k) => k + 1)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700 rounded-md hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Re-render
            </button>
          )}
          {isSvg && (
            <button
              type="button"
              onClick={handleDownloadSvg}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700 rounded-md hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              SVG
            </button>
          )}
          <button
            type="button"
            onClick={handleDownloadPng}
            disabled={exporting || (!pngUrl && !isSvg)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 rounded-md hover:bg-zinc-800 dark:hover:bg-white disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            {exporting ? 'Exporting...' : 'Download PNG'}
          </button>
        </div>
      </div>

      {error && (
        <div className="mx-4 mt-3 flex items-start gap-2 px-3 py-2 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-md">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <div className="flex-1 overflow-auto p-6 flex items-center justify-center bg-[radial-gradient(#e4e4e7_1px,transparent_1px)] dark:bg-[radial-gradient(#27272a_1px,transparent_1px)] [background-size:16px_16px]">
        {isSvg ? (
          <div className="max-w-full max-h-full shadow-sm border border-zinc-200 dark:border-zinc-800 bg-white overflow-hidden rounded-lg">
            {svgBlobUrl && (
              <img
                src={svgBlobUrl}
                alt={artifact.title}
                referrerPolicy="no-referrer"
                className="block max-w-full max-h-[68vh] w-auto h-auto object-contain"
              />
            )}
          </div>
        ) : (
          <div
            className="relative shadow-md border border-zinc-200 dark:border-zinc-800 overflow-hidden rounded-lg"
            style={{
              aspectRatio: `${width} / ${height}`,
              height: 'min(70vh, 640px)',
              maxWidth: '100%',
            }}
          >
            <iframe
              key={runKey}
              title={`Image render preview for ${artifact.title}`}
              sandbox="allow-scripts"
              srcDoc={canvasSrcDoc}
              className="w-full h-full border-0 block"
            />
          </div>
        )}
      </div>
    </div>
  );
}
