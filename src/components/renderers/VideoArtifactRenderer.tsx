import { useEffect, useMemo, useRef, useState } from 'react';
import { Play, Pause, RotateCcw, Download, Film, AlertCircle } from 'lucide-react';
import type { Artifact } from '../../types/agent';
import { downloadBlob } from '../../utils/exporters';

interface VideoArtifactRendererProps {
  artifact: Artifact;
}

function buildVideoSandboxDoc(code: string, width: number, height: number, duration: number, fps: number): string {
  const safeCode = code.replace(/<\/script>/gi, '<\\/script>');
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  html, body { margin: 0; padding: 0; background: #09090b; overflow: hidden; display: flex; align-items: center; justify-content: center; width: 100%; height: 100%; }
  canvas { max-width: 100%; max-height: 100%; width: auto; height: auto; display: block; }
</style>
</head>
<body>
<canvas id="v" width="${width}" height="${height}"></canvas>
<script>
  const canvas = document.getElementById('v');
  const ctx = canvas.getContext('2d');
  const width = ${width};
  const height = ${height};
  const duration = ${duration};
  const fps = ${fps};

  let playing = true;
  let elapsed = 0;
  let lastTs = null;
  let recording = false;

  let renderFrame;
  try {
    renderFrame = new Function('ctx', 'width', 'height', 't', 'duration', ${JSON.stringify(safeCode)});
    renderFrame(ctx, width, height, 0, duration);
  } catch (err) {
    parent.postMessage({ kind: 'atelier-video-error', error: String(err && err.message ? err.message : err) }, '*');
  }

  function tick(ts) {
    if (!renderFrame) return;
    if (lastTs !== null && playing && !recording) {
      elapsed += (ts - lastTs) / 1000;
      if (elapsed > duration) elapsed = 0;
    }
    lastTs = ts;
    if (playing && !recording) {
      try {
        renderFrame(ctx, width, height, elapsed, duration);
      } catch (err) {
        playing = false;
        parent.postMessage({ kind: 'atelier-video-error', error: String(err && err.message ? err.message : err) }, '*');
      }
      parent.postMessage({ kind: 'atelier-video-time', t: elapsed }, '*');
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);

  window.addEventListener('message', (e) => {
    const cmd = e.data;
    if (!cmd || typeof cmd !== 'object') return;
    if (cmd.cmd === 'play') { playing = true; lastTs = null; }
    if (cmd.cmd === 'pause') { playing = false; }
    if (cmd.cmd === 'restart') { elapsed = 0; lastTs = null; if (renderFrame) renderFrame(ctx, width, height, 0, duration); parent.postMessage({ kind: 'atelier-video-time', t: 0 }, '*'); }
    if (cmd.cmd === 'seek' && typeof cmd.t === 'number') {
      elapsed = Math.max(0, Math.min(duration, cmd.t));
      if (renderFrame) renderFrame(ctx, width, height, elapsed, duration);
      parent.postMessage({ kind: 'atelier-video-time', t: elapsed }, '*');
    }
    if (cmd.cmd === 'encode') {
      if (typeof MediaRecorder === 'undefined' || !canvas.captureStream) {
        parent.postMessage({ kind: 'atelier-video-error', error: 'MediaRecorder is not supported in this browser.' }, '*');
        return;
      }
      recording = true;
      playing = false;
      const mimeCandidates = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
      const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || 'video/webm';
      const stream = canvas.captureStream(fps);
      const chunks = [];
      const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 3500000 });
      recorder.ondataavailable = (ev) => { if (ev.data && ev.data.size > 0) chunks.push(ev.data); };
      recorder.onstop = () => {
        recording = false;
        playing = true;
        const blob = new Blob(chunks, { type: 'video/webm' });
        const reader = new FileReader();
        reader.onload = () => {
          parent.postMessage({ kind: 'atelier-video-encoded', dataUrl: reader.result, size: blob.size, mimeType }, '*');
        };
        reader.readAsDataURL(blob);
      };
      recorder.start();
      const totalFrames = Math.max(1, Math.round(duration * fps));
      let frameIdx = 0;
      const stepMs = 1000 / fps;
      function stepFrame() {
        const t = Math.min(duration, frameIdx / fps);
        try {
          renderFrame(ctx, width, height, t, duration);
        } catch (err) {
          recorder.stop();
          recording = false;
          parent.postMessage({ kind: 'atelier-video-error', error: String(err && err.message ? err.message : err) }, '*');
          return;
        }
        parent.postMessage({ kind: 'atelier-video-progress', progress: Math.round((frameIdx / totalFrames) * 100), t }, '*');
        frameIdx++;
        if (frameIdx <= totalFrames) {
          setTimeout(stepFrame, stepMs);
        } else {
          recorder.stop();
        }
      }
      stepFrame();
    }
  });
</script>
</body>
</html>`;
}

export function VideoArtifactRenderer({ artifact }: VideoArtifactRendererProps) {
  const width = artifact.meta.width ?? 1280;
  const height = artifact.meta.height ?? 720;
  const duration = artifact.meta.duration ?? 5;
  const fps = artifact.meta.fps ?? 30;

  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [playing, setPlaying] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [encoding, setEncoding] = useState(false);
  const [encodeProgress, setEncodeProgress] = useState(0);
  const [encodedUrl, setEncodedUrl] = useState<string | null>(null);
  const [encodedSize, setEncodedSize] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);

  const srcDoc = useMemo(
    () => buildVideoSandboxDoc(artifact.content, width, height, duration, fps),
    [artifact.content, width, height, duration, fps]
  );

  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      const data = e.data;
      if (!data || typeof data !== 'object') return;
      if (data.kind === 'atelier-video-time' && typeof data.t === 'number') {
        setCurrentTime(data.t);
      } else if (data.kind === 'atelier-video-progress') {
        setEncodeProgress(Number(data.progress) || 0);
        if (typeof data.t === 'number') setCurrentTime(data.t);
      } else if (data.kind === 'atelier-video-encoded' && typeof data.dataUrl === 'string') {
        setEncoding(false);
        setEncodeProgress(100);
        setEncodedUrl(data.dataUrl);
        setEncodedSize(Number(data.size) || 0);
      } else if (data.kind === 'atelier-video-error') {
        setEncoding(false);
        setError(String(data.error || 'Video render error.'));
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, []);

  const postCmd = (payload: Record<string, unknown>) => {
    iframeRef.current?.contentWindow?.postMessage(payload, '*');
  };

  const togglePlay = () => {
    const next = !playing;
    setPlaying(next);
    postCmd({ cmd: next ? 'play' : 'pause' });
  };

  const handleRestart = () => {
    setCurrentTime(0);
    postCmd({ cmd: 'restart' });
  };

  const handleSeek = (t: number) => {
    setCurrentTime(t);
    postCmd({ cmd: 'seek', t });
  };

  const handleEncodeWebM = () => {
    setError(null);
    setEncoding(true);
    setEncodeProgress(0);
    postCmd({ cmd: 'encode' });
  };

  const handleDownloadWebM = async () => {
    if (!encodedUrl) return;
    const res = await fetch(encodedUrl);
    const blob = await res.blob();
    const name = artifact.filename.endsWith('.webm')
      ? artifact.filename
      : artifact.filename.replace(/\.[^.]+$/, '') + '.webm';
    downloadBlob(blob, name);
  };

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
        <div className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums whitespace-nowrap">
          <span>{width} × {height}</span>
          <span className="mx-1.5" aria-hidden="true">·</span>
          <span>{duration}s</span>
          <span className="mx-1.5" aria-hidden="true">·</span>
          <span>{fps} fps</span>
        </div>
        <div className="flex items-center gap-2">
          {encodedUrl && (
            <button
              type="button"
              onClick={handleDownloadWebM}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Download WebM ({Math.max(1, Math.round(encodedSize / 1024))} KB)
            </button>
          )}
          <button
            type="button"
            onClick={handleEncodeWebM}
            disabled={encoding}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 rounded-md hover:bg-zinc-800 dark:hover:bg-white disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
          >
            <Film className="w-3.5 h-3.5" />
            {encoding ? `Rendering ${encodeProgress}%` : encodedUrl ? 'Re-render WebM' : 'Render WebM'}
          </button>
        </div>
      </div>

      {error && (
        <div className="mx-4 mt-3 flex items-start gap-2 px-3 py-2 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-md">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <div className="flex-1 overflow-auto p-5 flex flex-col items-center justify-center gap-4 bg-zinc-50 dark:bg-zinc-950/60">
        <div
          className="relative w-full max-w-[760px] bg-zinc-950 rounded-lg overflow-hidden border border-zinc-200 dark:border-zinc-800 shadow-sm"
          style={{ aspectRatio: `${width} / ${height}`, maxHeight: '56vh' }}
        >
          <iframe
            ref={iframeRef}
            title={`Video preview for ${artifact.title}`}
            sandbox="allow-scripts"
            srcDoc={srcDoc}
            className="w-full h-full border-0"
          />
        </div>

        {/* Transport Controls */}
        <div className="w-full max-w-[760px] flex items-center gap-3 px-4 py-2.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg">
          <button
            type="button"
            onClick={togglePlay}
            aria-label={playing ? 'Pause video preview' : 'Play video preview'}
            className="w-8 h-8 inline-flex items-center justify-center rounded-md text-zinc-900 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors shrink-0"
          >
            {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={handleRestart}
            aria-label="Restart video preview"
            className="w-8 h-8 inline-flex items-center justify-center rounded-md text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors shrink-0"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          <input
            type="range"
            min={0}
            max={duration}
            step={0.05}
            value={Math.min(duration, currentTime)}
            onChange={(e) => handleSeek(Number(e.target.value))}
            aria-label="Video timeline scrubber"
            className="flex-1 accent-blue-600 cursor-pointer"
          />
          <span className="text-xs font-mono tabular-nums text-zinc-600 dark:text-zinc-400 whitespace-nowrap shrink-0">
            {currentTime.toFixed(1)}s / {duration.toFixed(1)}s
          </span>
        </div>

        {encoding && (
          <div className="w-full max-w-[760px]">
            <div className="h-1.5 w-full bg-zinc-200 dark:bg-zinc-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-blue-600 transition-all duration-150"
                style={{ width: `${encodeProgress}%` }}
              />
            </div>
            <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400">
              Encoding animation frames into a downloadable WebM video in your browser…
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
