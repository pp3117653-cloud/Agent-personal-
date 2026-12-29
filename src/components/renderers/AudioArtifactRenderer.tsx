import { useEffect, useMemo, useRef, useState } from 'react';
import { Play, Pause, Download, RefreshCw, AlertCircle, Volume2 } from 'lucide-react';
import type { Artifact } from '../../types/agent';
import { audioBufferToWavBlob, downloadBlob } from '../../utils/exporters';

interface AudioArtifactRendererProps {
  artifact: Artifact;
}

export function AudioArtifactRenderer({ artifact }: AudioArtifactRendererProps) {
  const duration = artifact.meta.duration ?? 8;
  const [wavBlob, setWavBlob] = useState<Blob | null>(null);
  const [wavUrl, setWavUrl] = useState<string | null>(null);
  const [peaks, setPeaks] = useState<number[]>([]);
  const [rendering, setRendering] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [renderKey, setRenderKey] = useState(0);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Isolate agent audio synthesis inside a sandboxed iframe and receive WAV bytes via postMessage
  const srcDoc = useMemo(() => {
    const safeCode = artifact.content.replace(/<\/script>/gi, '<\\/script>');
    return `<!doctype html><html><body><script>
      (async () => {
        try {
          const sampleRate = 44100;
          const duration = ${duration};
          const ctx = new OfflineAudioContext(2, Math.ceil(sampleRate * duration), sampleRate);
          const fn = new Function('ctx', 'duration', ${JSON.stringify(safeCode)});
          await fn(ctx, duration);
          const buffer = await ctx.startRendering();
          const left = buffer.getChannelData(0);
          const right = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : left;

          // Build waveform peaks (120 bars)
          const bars = 120;
          const step = Math.floor(left.length / bars);
          const peaks = [];
          for (let i = 0; i < bars; i++) {
            let max = 0;
            for (let j = 0; j < step; j++) {
              const v = Math.abs(left[i * step + j] || 0);
              if (v > max) max = v;
            }
            peaks.push(Math.round(max * 1000) / 1000);
          }

          // Transfer compact Int16 interleaved PCM
          const pcm = new Int16Array(left.length * 2);
          for (let i = 0; i < left.length; i++) {
            const l = Math.max(-1, Math.min(1, left[i]));
            const r = Math.max(-1, Math.min(1, right[i]));
            pcm[i * 2] = l < 0 ? l * 0x8000 : l * 0x7fff;
            pcm[i * 2 + 1] = r < 0 ? r * 0x8000 : r * 0x7fff;
          }
          parent.postMessage({ kind: 'atelier-audio-rendered', pcm: pcm.buffer, sampleRate, length: left.length, peaks }, '*', [pcm.buffer]);
        } catch (err) {
          parent.postMessage({ kind: 'atelier-audio-error', error: String(err && err.message ? err.message : err) }, '*');
        }
      })();
    </script></body></html>`;
  }, [artifact.content, duration, renderKey]);

  useEffect(() => {
    setRendering(true);
    setError(null);
    const onMsg = (e: MessageEvent) => {
      const d = e.data;
      if (!d || typeof d !== 'object') return;
      if (d.kind === 'atelier-audio-rendered' && d.pcm) {
        const sampleRate = Number(d.sampleRate) || 44100;
        const length = Number(d.length) || 0;
        const pcm = new Int16Array(d.pcm);
        const tempCtx = new OfflineAudioContext(2, Math.max(1, length), sampleRate);
        const buf = tempCtx.createBuffer(2, Math.max(1, length), sampleRate);
        const l = buf.getChannelData(0);
        const r = buf.getChannelData(1);
        for (let i = 0; i < length; i += 1) {
          l[i] = pcm[i * 2] / 0x8000;
          r[i] = pcm[i * 2 + 1] / 0x8000;
        }
        const blob = audioBufferToWavBlob(buf);
        const url = URL.createObjectURL(blob);
        setWavBlob(blob);
        setWavUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return url;
        });
        setPeaks(Array.isArray(d.peaks) ? d.peaks : []);
        setRendering(false);
      } else if (d.kind === 'atelier-audio-error') {
        setError(String(d.error || 'Failed to synthesize audio.'));
        setRendering(false);
      }
    };
    window.addEventListener('message', onMsg);
    return () => {
      window.removeEventListener('message', onMsg);
    };
  }, [renderKey, artifact.id]);

  // Draw waveform canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const bars = peaks.length ? peaks : Array.from({ length: 80 }, () => 0.15);
    const barWidth = w / bars.length;
    const progress = duration > 0 ? currentTime / duration : 0;

    bars.forEach((amp, i) => {
      const barH = Math.max(4, amp * (h - 16));
      const x = i * barWidth + 1;
      const y = (h - barH) / 2;
      const passed = i / bars.length <= progress;
      ctx.fillStyle = passed ? '#2563EB' : '#A1A1AA';
      ctx.fillRect(x, y, Math.max(2, barWidth - 2.5), barH);
    });
  }, [peaks, currentTime, duration]);

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el || !wavUrl) return;
    if (playing) {
      el.pause();
      setPlaying(false);
    } else {
      void el.play();
      setPlaying(true);
    }
  };

  const handleDownloadWav = () => {
    if (!wavBlob) return;
    const name = artifact.filename.endsWith('.wav')
      ? artifact.filename
      : artifact.filename.replace(/\.[^.]+$/, '') + '.wav';
    downloadBlob(wavBlob, name);
  };

  return (
    <div className="flex flex-col h-full">
      <iframe
        key={renderKey}
        title={`Audio synthesizer worker for ${artifact.title}`}
        sandbox="allow-scripts"
        srcDoc={srcDoc}
        className="hidden"
      />

      <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
        <div className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums whitespace-nowrap">
          <span>WAV Stereo PCM</span>
          <span className="mx-1.5" aria-hidden="true">·</span>
          <span>44.1 kHz</span>
          <span className="mx-1.5" aria-hidden="true">·</span>
          <span>{duration.toFixed(1)}s</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setRenderKey((k) => k + 1)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700 rounded-md hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Re-synthesize
          </button>
          <button
            type="button"
            onClick={handleDownloadWav}
            disabled={!wavBlob}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 rounded-md hover:bg-zinc-800 dark:hover:bg-white disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Download WAV
          </button>
        </div>
      </div>

      {error && (
        <div className="mx-4 mt-3 flex items-start gap-2 px-3 py-2 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-md">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <div className="flex-1 p-6 flex items-center justify-center bg-zinc-50 dark:bg-zinc-950/60">
        <div className="w-full max-w-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-6 space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center text-zinc-700 dark:text-zinc-200">
              <Volume2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                {artifact.title}
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {rendering ? 'Synthesizing waveform from code…' : `Ready · ${wavBlob ? Math.round(wavBlob.size / 1024) : 0} KB stereo WAV`}
              </p>
            </div>
          </div>

          <canvas
            ref={canvasRef}
            width={640}
            height={110}
            className="w-full h-[110px] rounded-md bg-zinc-50 dark:bg-zinc-950 border border-zinc-100 dark:border-zinc-800"
          />

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={togglePlay}
              disabled={!wavUrl || rendering}
              aria-label={playing ? 'Pause audio' : 'Play audio'}
              className="w-10 h-10 inline-flex items-center justify-center rounded-full bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:bg-zinc-800 dark:hover:bg-white disabled:opacity-50 transition-colors shrink-0"
            >
              {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
            </button>
            <input
              type="range"
              min={0}
              max={duration}
              step={0.05}
              value={Math.min(duration, currentTime)}
              onChange={(e) => {
                const t = Number(e.target.value);
                setCurrentTime(t);
                if (audioRef.current) audioRef.current.currentTime = t;
              }}
              aria-label="Audio scrubber"
              className="flex-1 accent-blue-600 cursor-pointer"
            />
            <span className="text-xs font-mono tabular-nums text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
              {currentTime.toFixed(1)}s / {duration.toFixed(1)}s
            </span>
          </div>

          {wavUrl && (
            <audio
              ref={audioRef}
              src={wavUrl}
              onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
              onEnded={() => {
                setPlaying(false);
                setCurrentTime(0);
              }}
              className="hidden"
            />
          )}
        </div>
      </div>
    </div>
  );
}
