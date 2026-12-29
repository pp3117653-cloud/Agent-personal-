import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { X, Copy, Check, ExternalLink, Download, QrCode, Smartphone } from 'lucide-react';
import { isSafeLaunchUrl } from '../data/directAppConnectors';

interface DirectQrModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle: string;
  targetUrl: string;
  messagePreview?: string;
  hint?: string;
}

export function DirectQrModal({
  open,
  onClose,
  title,
  subtitle,
  targetUrl,
  messagePreview,
  hint,
}: DirectQrModalProps) {
  const [dataUrl, setDataUrl] = useState<string>('');
  const [qrError, setQrError] = useState<string>('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedMsg, setCopiedMsg] = useState(false);

  const safeUrl = isSafeLaunchUrl(targetUrl) ? targetUrl : '';

  useEffect(() => {
    if (!open || !safeUrl) {
      setDataUrl('');
      setQrError('');
      return;
    }
    let cancelled = false;
    setQrError('');
    QRCode.toDataURL(safeUrl, {
      errorCorrectionLevel: 'M',
      margin: 2,
      width: 320,
      color: {
        dark: '#09090b',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (!cancelled) setDataUrl(url);
      })
      .catch((err) => {
        if (!cancelled) {
          setQrError(err instanceof Error ? err.message : 'Unable to generate QR code.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [open, safeUrl]);

  if (!open) return null;

  const handleCopyLink = async () => {
    if (!safeUrl) return;
    try {
      await navigator.clipboard.writeText(safeUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleCopyMessage = async () => {
    if (!messagePreview) return;
    try {
      await navigator.clipboard.writeText(messagePreview);
      setCopiedMsg(true);
      setTimeout(() => setCopiedMsg(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDownloadPng = () => {
    if (!dataUrl) return;
    const a = document.createElement('a');
    const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'direct-app';
    a.href = dataUrl;
    a.download = `${slug}-qr.png`;
    a.click();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="direct-qr-modal-title"
    >
      <div className="w-full max-w-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-xl overflow-hidden">
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-zinc-200 dark:border-zinc-800">
          <div className="min-w-0">
            <h2
              id="direct-qr-modal-title"
              className="text-sm font-display font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2"
            >
              <QrCode className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <span className="truncate">{title}</span>
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close QR hand-off modal"
            className="w-8 h-8 inline-flex items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex flex-col items-center justify-center p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950">
            {dataUrl ? (
              <img
                src={dataUrl}
                alt={`Scannable QR code for ${title}`}
                className="w-56 h-56 rounded-lg bg-white p-2 border border-zinc-200"
              />
            ) : qrError ? (
              <p className="text-xs text-red-600 dark:text-red-400 text-center py-8">{qrError}</p>
            ) : (
              <p className="text-xs text-zinc-500 text-center py-8">
                {safeUrl ? 'Generating scannable QR…' : 'Enter a valid destination link or handle first.'}
              </p>
            )}
            <div className="mt-3 flex items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400 text-center">
              <Smartphone className="w-3.5 h-3.5 shrink-0" />
              <span>{hint || 'Scan with your phone camera to open directly — no API key needed.'}</span>
            </div>
          </div>

          {safeUrl && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Direct link encoded in QR
              </div>
              <div className="p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-[11px] font-mono text-zinc-700 dark:text-zinc-300 break-all max-h-20 overflow-y-auto">
                {safeUrl}
              </div>
            </div>
          )}

          {messagePreview && messagePreview.trim().length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  Message draft (paste if app does not pre-fill)
                </span>
                <button
                  type="button"
                  onClick={handleCopyMessage}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline"
                >
                  {copiedMsg ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  {copiedMsg ? 'Copied' : 'Copy text'}
                </button>
              </div>
              <div className="p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-xs text-zinc-700 dark:text-zinc-300 max-h-24 overflow-y-auto whitespace-pre-wrap">
                {messagePreview}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyLink}
                disabled={!safeUrl}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-zinc-200 dark:border-zinc-700 rounded-md hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-50"
              >
                {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedLink ? 'Copied' : 'Copy link'}
              </button>
              <button
                type="button"
                onClick={handleDownloadPng}
                disabled={!dataUrl}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-zinc-200 dark:border-zinc-700 rounded-md hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                Save QR
              </button>
            </div>
            {safeUrl && (
              <a
                href={safeUrl}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 rounded-md hover:opacity-90"
              >
                Open app
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
