import * as XLSX from 'xlsx';
import PptxGenJS from 'pptxgenjs';
import type { PresentationDeck, SpreadsheetWorkbook } from '../types/agent';
import { evaluateSheetMatrix, sheetToCsv } from './spreadsheetEngine';

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadTextFile(content: string, filename: string, mime = 'text/plain;charset=utf-8'): void {
  downloadBlob(new Blob([content], { type: mime }), filename);
}

export function downloadDataUrl(dataUrl: string, filename: string): void {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export async function svgToPngDataUrl(svgString: string, width = 1080, height = 1080): Promise<string> {
  return new Promise((resolve, reject) => {
    const cleanSvg = svgString.trim();
    const blob = new Blob([cleanSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(url);
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        URL.revokeObjectURL(url);
        resolve(canvas.toDataURL('image/png'));
      } catch (e) {
        URL.revokeObjectURL(url);
        reject(e);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to rasterize SVG image'));
    };
    img.src = url;
  });
}

export function exportWorkbookXlsx(workbook: SpreadsheetWorkbook, filename: string): void {
  const wb = XLSX.utils.book_new();
  for (const sheet of workbook.sheets) {
    const evaluated = evaluateSheetMatrix(sheet);
    const aoa: (string | number)[][] = [sheet.columns, ...evaluated];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    const safeName = (sheet.name || 'Sheet1').slice(0, 31);
    XLSX.utils.book_append_sheet(wb, ws, safeName);
  }
  const safeFile = filename.endsWith('.xlsx') ? filename : `${filename.replace(/\.[^.]+$/, '')}.xlsx`;
  XLSX.writeFile(wb, safeFile);
}

export function exportSheetCsv(workbook: SpreadsheetWorkbook, sheetIndex: number, filename: string): void {
  const sheet = workbook.sheets[sheetIndex] ?? workbook.sheets[0];
  if (!sheet) return;
  const csv = sheetToCsv(sheet);
  const safeFile = filename.endsWith('.csv') ? filename : `${filename.replace(/\.[^.]+$/, '')}.csv`;
  downloadTextFile(csv, safeFile, 'text/csv;charset=utf-8');
}

export async function exportDeckPptx(deck: PresentationDeck, filename: string): Promise<void> {
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_16x9';
  pptx.title = deck.title;

  const palettes = {
    slate: { bg: '0F172A', card: '1E293B', text: 'F8FAFC', muted: 'CBD5E1', accent: '38BDF8' },
    cobalt: { bg: 'FFFFFF', card: 'F1F5F9', text: '0F172A', muted: '475569', accent: '2563EB' },
    emerald: { bg: 'FFFFFF', card: 'ECFDF5', text: '064E3B', muted: '047857', accent: '059669' },
    sand: { bg: 'FAF8F5', card: 'F2ECE3', text: '1C1917', muted: '57534E', accent: 'B45309' },
  };
  const pal = palettes[deck.theme ?? 'cobalt'];

  for (const slideData of deck.slides) {
    const slide = pptx.addSlide();
    slide.background = { color: pal.bg };

    if (slideData.layout === 'title') {
      slide.addShape(pptx.ShapeType.rect, {
        x: 0.7,
        y: 1.6,
        w: 0.9,
        h: 0.08,
        fill: { color: pal.accent },
      });
      slide.addText(slideData.title, {
        x: 0.7,
        y: 1.9,
        w: 8.6,
        h: 1.5,
        fontSize: 38,
        bold: true,
        color: pal.text,
        fontFace: 'Arial',
      });
      if (slideData.subtitle) {
        slide.addText(slideData.subtitle, {
          x: 0.7,
          y: 3.6,
          w: 8.2,
          h: 0.8,
          fontSize: 18,
          color: pal.muted,
          fontFace: 'Arial',
        });
      }
    } else if (slideData.layout === 'metric' && slideData.metric) {
      slide.addText(slideData.title, {
        x: 0.7,
        y: 0.65,
        w: 8.6,
        h: 0.6,
        fontSize: 26,
        bold: true,
        color: pal.text,
      });
      slide.addText(slideData.metric.value, {
        x: 0.7,
        y: 1.8,
        w: 8.6,
        h: 1.2,
        fontSize: 56,
        bold: true,
        color: pal.accent,
      });
      slide.addText(slideData.metric.label, {
        x: 0.7,
        y: 3.1,
        w: 8.6,
        h: 0.5,
        fontSize: 20,
        bold: true,
        color: pal.text,
      });
      if (slideData.metric.context) {
        slide.addText(slideData.metric.context, {
          x: 0.7,
          y: 3.7,
          w: 8.0,
          h: 0.8,
          fontSize: 15,
          color: pal.muted,
        });
      }
    } else {
      slide.addText(slideData.title, {
        x: 0.7,
        y: 0.55,
        w: 8.6,
        h: 0.65,
        fontSize: 26,
        bold: true,
        color: pal.text,
      });
      if (slideData.subtitle) {
        slide.addText(slideData.subtitle, {
          x: 0.7,
          y: 1.2,
          w: 8.6,
          h: 0.4,
          fontSize: 14,
          color: pal.muted,
        });
      }
      if (slideData.bullets?.length) {
        slide.addText(
          slideData.bullets.map((b) => ({
            text: b,
            options: { bullet: true, breakLine: true },
          })),
          {
            x: 0.7,
            y: slideData.subtitle ? 1.8 : 1.45,
            w: 8.6,
            h: 3.2,
            fontSize: 17,
            color: pal.text,
            lineSpacingMultiple: 1.35,
          }
        );
      }
    }

    if (slideData.notes) {
      slide.addNotes(slideData.notes);
    }
  }

  const safeFile = filename.endsWith('.pptx') ? filename : `${filename.replace(/\.[^.]+$/, '')}.pptx`;
  await pptx.writeFile({ fileName: safeFile });
}

export function exportDocumentAsWord(markdown: string, title: string, filename: string): void {
  const escaped = markdown
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  const lines = escaped.split(/\r?\n/);
  const htmlBody = lines
    .map((line) => {
      if (line.startsWith('### ')) return `<h3>${line.slice(4)}</h3>`;
      if (line.startsWith('## ')) return `<h2>${line.slice(3)}</h2>`;
      if (line.startsWith('# ')) return `<h1>${line.slice(2)}</h1>`;
      if (line.startsWith('- ') || line.startsWith('* ')) return `<li>${line.slice(2)}</li>`;
      if (!line.trim()) return '<br/>';
      return `<p>${line.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')}</p>`;
    })
    .join('\n');

  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${title}</title>
  <style>body{font-family:Arial,sans-serif;max-width:720px;margin:32px auto;line-height:1.6;color:#111}h1,h2,h3{margin-top:20px}</style>
  </head><body>${htmlBody}</body></html>`;
  const safeFile = filename.replace(/\.[^.]+$/, '') + '.doc';
  downloadBlob(new Blob([html], { type: 'application/msword;charset=utf-8' }), safeFile);
}

/**
 * Encodes an AudioBuffer into a downloadable 16-bit PCM WAV Blob.
 */
export function audioBufferToWavBlob(buffer: AudioBuffer): Blob {
  const numChannels = Math.min(2, buffer.numberOfChannels);
  const sampleRate = buffer.sampleRate;
  const format = 1; // PCM
  const bitDepth = 16;
  const bytesPerSample = bitDepth / 8;
  const blockAlign = numChannels * bytesPerSample;
  const dataLength = buffer.length * blockAlign;
  const arrayBuffer = new ArrayBuffer(44 + dataLength);
  const view = new DataView(arrayBuffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataLength, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, format, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitDepth, true);
  writeStr(36, 'data');
  view.setUint32(40, dataLength, true);

  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c += 1) {
    channels.push(buffer.getChannelData(c));
  }

  let offset = 44;
  for (let i = 0; i < buffer.length; i += 1) {
    for (let c = 0; c < numChannels; c += 1) {
      const sample = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}
