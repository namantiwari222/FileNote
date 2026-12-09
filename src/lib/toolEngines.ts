import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';
import { createWorker } from 'tesseract.js';
import * as mammoth from 'mammoth';
import html2canvas from 'html2canvas';
import {
  AlignmentType,
  Document,
  HeadingLevel,
  ImageRun,
  Packer,
  Paragraph,
  TextRun,
} from 'docx';
import type { CropMargins, LoadedFile, ToolId, ToolRunResult } from '../types/tools';
import {
  base64ToUint8Array,
  baseName,
  fmtBytes,
  makeZip,
  parseRanges,
  pdfjsLib,
} from './pdfUtils';

const pdfBlob = (bytes: Uint8Array) =>
  new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });

function toWinAnsiSafe(text: string): string {
  // Replace unsupported Unicode characters so StandardFonts.Helvetica never throws
  return text.replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ');
}

function fileFromBytes(bytes: Uint8Array, name: string, type = 'application/pdf'): File {
  return new File([new Uint8Array(bytes)], name, { type });
}

async function renderHtmlPagesToPdf(html: string): Promise<Uint8Array> {
  const host = document.createElement('div');
  host.style.position = 'fixed';
  host.style.left = '-99999px';
  host.style.top = '0';
  host.style.width = '794px'; // A4 width at 96 DPI
  host.style.background = '#ffffff';
  host.style.color = '#111827';
  host.style.fontFamily = '"Plus Jakarta Sans", Arial, sans-serif';
  host.style.fontSize = '14px';
  host.style.lineHeight = '1.6';
  host.style.padding = '56px 56px';
  host.style.boxSizing = 'border-box';

  const style = document.createElement('style');
  style.textContent = `
    .doc-root h1 { font-size: 24px; font-weight: 700; margin: 0 0 12px; color: #111827; }
    .doc-root h2 { font-size: 19px; font-weight: 700; margin: 18px 0 8px; color: #1f2937; }
    .doc-root h3 { font-size: 16px; font-weight: 600; margin: 14px 0 6px; color: #1f2937; }
    .doc-root p { margin: 0 0 10px; }
    .doc-root ul, .doc-root ol { margin: 0 0 12px; padding-left: 24px; }
    .doc-root li { margin-bottom: 4px; }
    .doc-root table { width: 100%; border-collapse: collapse; margin: 14px 0; font-size: 13px; }
    .doc-root th, .doc-root td { border: 1px solid #cbd5e1; padding: 7px 10px; text-align: left; vertical-align: top; }
    .doc-root th { background: #f1f5f9; font-weight: 600; }
    .doc-root img { max-width: 100%; height: auto; margin: 10px 0; border-radius: 4px; }
    .doc-root blockquote { border-left: 3px solid #94a3b8; margin: 10px 0; padding-left: 12px; color: #475569; }
  `;

  const container = document.createElement('div');
  container.className = 'doc-root';
  container.innerHTML = html;

  host.appendChild(style);
  host.appendChild(container);
  document.body.appendChild(host);

  try {
    // Wait for embedded data-URI images to decode
    const imgs = Array.from(container.querySelectorAll('img'));
    await Promise.all(
      imgs.map(
        (img) =>
          new Promise<void>((resolve) => {
            if (img.complete) return resolve();
            img.onload = () => resolve();
            img.onerror = () => resolve();
          })
      )
    );

    const canvas = await html2canvas(host, {
      scale: 2,
      useCORS: true,
      backgroundColor: '#ffffff',
      width: 794,
      windowWidth: 794,
    });

    const outDoc = await PDFDocument.create();
    const pageW = 595.28; // A4 points
    const pageH = 841.89;
    const pxPerPage = Math.floor((canvas.width * pageH) / pageW);

    let yOffset = 0;
    while (yOffset < canvas.height) {
      const sliceH = Math.min(pxPerPage, canvas.height - yOffset);
      const pageCanvas = document.createElement('canvas');
      pageCanvas.width = canvas.width;
      pageCanvas.height = pxPerPage;
      const ctx = pageCanvas.getContext('2d')!;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
      ctx.drawImage(canvas, 0, yOffset, canvas.width, sliceH, 0, 0, canvas.width, sliceH);

      const jpgBytes = await new Promise<Uint8Array>((resolve) => {
        pageCanvas.toBlob(async (blob) => {
          resolve(new Uint8Array(await blob!.arrayBuffer()));
        }, 'image/jpeg', 0.92);
      });

      const img = await outDoc.embedJpg(jpgBytes);
      const pg = outDoc.addPage([pageW, pageH]);
      pg.drawImage(img, { x: 0, y: 0, width: pageW, height: pageH });

      yOffset += sliceH;
    }

    return await outDoc.save();
  } finally {
    host.remove();
  }
}

async function extractPdfPageImagePng(
  page: pdfjsLib.PDFPageProxy
): Promise<{ bytes: Uint8Array; width: number; height: number }[]> {
  const results: { bytes: Uint8Array; width: number; height: number }[] = [];
  try {
    const opList = await page.getOperatorList();
    const seen = new Set<string>();
    const OPS = pdfjsLib.OPS;

    for (let i = 0; i < opList.fnArray.length; i++) {
      const fn = opList.fnArray[i];
      if (fn !== OPS.paintImageXObject && fn !== OPS.paintInlineImageXObject) continue;

      const args = opList.argsArray[i];
      const imgObj =
        fn === OPS.paintInlineImageXObject
          ? args[0]
          : await new Promise<Record<string, unknown> | null>((resolve) => {
              const name = String(args[0]);
              if (seen.has(name)) return resolve(null);
              seen.add(name);
              try {
                if (page.objs.has(name)) {
                  page.objs.get(name, (obj: unknown) =>
                    resolve((obj as Record<string, unknown>) || null)
                  );
                } else {
                  resolve(null);
                }
              } catch {
                resolve(null);
              }
            });

      if (!imgObj || !imgObj.data || !imgObj.width || !imgObj.height) continue;
      const w = Number(imgObj.width);
      const h = Number(imgObj.height);
      if (w < 12 || h < 12) continue;

      const raw = imgObj.data as Uint8ClampedArray | Uint8Array;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;

      const rgba = new Uint8ClampedArray(w * h * 4);
      if (raw.length === w * h * 4) {
        rgba.set(raw);
      } else if (raw.length === w * h * 3) {
        for (let p = 0, q = 0; p < raw.length; p += 3, q += 4) {
          rgba[q] = raw[p];
          rgba[q + 1] = raw[p + 1];
          rgba[q + 2] = raw[p + 2];
          rgba[q + 3] = 255;
        }
      } else if (raw.length === w * h) {
        for (let p = 0, q = 0; p < raw.length; p++, q += 4) {
          rgba[q] = raw[p];
          rgba[q + 1] = raw[p];
          rgba[q + 2] = raw[p];
          rgba[q + 3] = 255;
        }
      } else {
        continue;
      }

      ctx.putImageData(new ImageData(rgba, w, h), 0, 0);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (blob) {
        results.push({ bytes: new Uint8Array(await blob.arrayBuffer()), width: w, height: h });
      }
    }
  } catch {
    // Graceful fallback if image object extraction is unsupported on a stream
  }
  return results;
}

export interface ToolRunContext {
  files: LoadedFile[];
  options: Record<string, string>;
  cropMargins: CropMargins;
  onProgress: (fraction: number, statusText?: string) => void;
}

export async function runTool(toolId: ToolId, ctx: ToolRunContext): Promise<ToolRunResult> {
  const { files, options, cropMargins, onProgress } = ctx;

  switch (toolId) {
    case 'merge-pdf': {
      const out = await PDFDocument.create();
      for (let i = 0; i < files.length; i++) {
        const src = await PDFDocument.load(files[i].bytes);
        const copied = await out.copyPages(src, src.getPageIndices());
        copied.forEach((p) => out.addPage(p));
        onProgress((i + 1) / files.length);
      }
      return {
        outputs: [{ name: 'merged.pdf', blob: pdfBlob(await out.save()) }],
        note: `Combined ${files.length} PDF files into a single document.`,
      };
    }

    case 'split-pdf': {
      const f = files[0];
      const src = await PDFDocument.load(f.bytes);
      const total = src.getPageCount();
      if (options.mode === 'each') {
        const entries: { name: string; bytes: Uint8Array }[] = [];
        for (let i = 0; i < total; i++) {
          const d = await PDFDocument.create();
          const [p] = await d.copyPages(src, [i]);
          d.addPage(p);
          entries.push({ name: `${baseName(f.name)}-page-${i + 1}.pdf`, bytes: await d.save() });
          onProgress((i + 1) / total);
        }
        return {
          outputs: [{ name: `${baseName(f.name)}-pages.zip`, blob: makeZip(entries) }],
          note: `Split into ${total} individual PDF files inside a ZIP archive.`,
        };
      }

      const pages = parseRanges(options.range || '1-3', total);
      const d = await PDFDocument.create();
      const copied = await d.copyPages(
        src,
        pages.map((p) => p - 1)
      );
      copied.forEach((p) => d.addPage(p));
      return {
        outputs: [{ name: `${baseName(f.name)}-extract.pdf`, blob: pdfBlob(await d.save()) }],
        note: `Extracted ${pages.length} page${pages.length === 1 ? '' : 's'} into a new PDF.`,
      };
    }

    case 'remove-pages': {
      const f = files[0];
      const doc = await PDFDocument.load(f.bytes);
      const total = doc.getPageCount();
      const rm = parseRanges(options.range || '2', total);
      if (rm.length >= total) {
        throw new Error('That would remove every page. Keep at least one page.');
      }
      for (const p of rm.slice().reverse()) {
        doc.removePage(p - 1);
      }
      return {
        outputs: [{ name: `${baseName(f.name)}-trimmed.pdf`, blob: pdfBlob(await doc.save()) }],
        note: `Removed ${rm.length} page${rm.length === 1 ? '' : 's'}. ${total - rm.length} remaining.`,
      };
    }

    case 'rotate-pdf': {
      const f = files[0];
      const doc = await PDFDocument.load(f.bytes);
      const total = doc.getPageCount();
      const pages = options.range?.trim()
        ? parseRanges(options.range, total)
        : doc.getPageIndices().map((i) => i + 1);
      const angle = Number(options.angle || 90);
      for (const p of pages) {
        const pg = doc.getPage(p - 1);
        pg.setRotation(degrees((pg.getRotation().angle + angle) % 360));
      }
      return {
        outputs: [{ name: `${baseName(f.name)}-rotated.pdf`, blob: pdfBlob(await doc.save()) }],
        note: `Rotated ${pages.length} page${pages.length === 1 ? '' : 's'} by ${angle}°.`,
      };
    }

    case 'page-numbers': {
      const f = files[0];
      const doc = await PDFDocument.load(f.bytes);
      const font = await doc.embedFont(StandardFonts.Helvetica);
      const size = Math.max(6, Math.min(48, Number(options.size) || 11));
      const start = Math.floor(Number(options.start) || 1);
      const pos = options.pos || 'bc';
      doc.getPages().forEach((pg, i) => {
        const { width: w, height: h } = pg.getSize();
        const t = String(start + i);
        const tw = font.widthOfTextAtSize(t, size);
        const x = pos.endsWith('l') ? 36 : pos.endsWith('r') ? w - 36 - tw : (w - tw) / 2;
        const y = pos.startsWith('t') ? h - 36 : 28;
        pg.drawText(t, { x, y, size, font, color: rgb(0.12, 0.1, 0.25) });
      });
      return {
        outputs: [{ name: `${baseName(f.name)}-numbered.pdf`, blob: pdfBlob(await doc.save()) }],
        note: `Added page numbers starting at ${start}.`,
      };
    }

    case 'watermark': {
      const f = files[0];
      const text = (options.text || '').trim();
      if (!text) throw new Error('Enter the watermark text to stamp on each page.');
      const doc = await PDFDocument.load(f.bytes);
      const font = await doc.embedFont(StandardFonts.HelveticaBold);
      const size = Math.max(10, Math.min(200, Number(options.size) || 64));
      const op = Math.max(0.1, Math.min(1, (Number(options.opacity) || 25) / 100));
      const th = Math.PI / 4;
      const safe = toWinAnsiSafe(text);
      doc.getPages().forEach((pg) => {
        const { width: w, height: h } = pg.getSize();
        const tw = font.widthOfTextAtSize(safe, size);
        pg.drawText(safe, {
          x: w / 2 - (tw / 2) * Math.cos(th) + (size / 3) * Math.sin(th),
          y: h / 2 - (tw / 2) * Math.sin(th) - (size / 3) * Math.cos(th),
          size,
          font,
          rotate: degrees(45),
          color: rgb(0.5, 0.35, 0.94),
          opacity: op,
        });
      });
      return {
        outputs: [{ name: `${baseName(f.name)}-watermarked.pdf`, blob: pdfBlob(await doc.save()) }],
        note: 'Stamped diagonal watermark across every page.',
      };
    }

    case 'compress-pdf': {
      const f = files[0];
      const doc = await PDFDocument.load(f.bytes);
      const bytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
      const note =
        bytes.length < f.bytes.length
          ? `Saved ${fmtBytes(f.bytes.length - bytes.length)} (${Math.round((1 - bytes.length / f.bytes.length) * 100)}% smaller). Quality is unchanged.`
          : 'This file is already compact, so it came out at roughly the same size.';
      return {
        outputs: [{ name: `${baseName(f.name)}-compressed.pdf`, blob: pdfBlob(bytes) }],
        note,
      };
    }

    case 'images-to-pdf': {
      const doc = await PDFDocument.create();
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        const isPng = /png$/i.test(f.name) || f.type === 'image/png';
        const img = isPng ? await doc.embedPng(f.bytes) : await doc.embedJpg(f.bytes);
        if (options.size !== 'a4') {
          const s = Math.min(1, 1400 / Math.max(img.width, img.height)) * 0.75;
          const pg = doc.addPage([img.width * s, img.height * s]);
          pg.drawImage(img, { x: 0, y: 0, width: img.width * s, height: img.height * s });
        } else {
          const land = img.width > img.height;
          const W = land ? 841.89 : 595.28;
          const H = land ? 595.28 : 841.89;
          const m = 28;
          const sc = Math.min((W - 2 * m) / img.width, (H - 2 * m) / img.height);
          const w = img.width * sc;
          const h = img.height * sc;
          const pg = doc.addPage([W, H]);
          pg.drawImage(img, { x: (W - w) / 2, y: (H - h) / 2, width: w, height: h });
        }
        onProgress((i + 1) / files.length);
      }
      return {
        outputs: [{ name: 'images.pdf', blob: pdfBlob(await doc.save()) }],
        note: `Created a ${files.length}-page PDF from your images.`,
      };
    }

    case 'pdf-to-jpg': {
      const f = files[0];
      const scale = Number(options.scale || 1.5);
      const pdf = await pdfjsLib.getDocument({ data: f.bytes.slice(0) }).promise;
      const entries: { name: string; bytes: Uint8Array }[] = [];
      const blobs: Blob[] = [];
      for (let i = 1; i <= pdf.numPages; i++) {
        const pg = await pdf.getPage(i);
        const vp = pg.getViewport({ scale });
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(vp.width);
        canvas.height = Math.ceil(vp.height);
        const ctx = canvas.getContext('2d')!;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await pg.render({ canvasContext: ctx, viewport: vp, canvas }).promise;
        const blob = await new Promise<Blob>((r) => canvas.toBlob((b) => r(b!), 'image/jpeg', 0.88));
        blobs.push(blob);
        entries.push({
          name: `${baseName(f.name)}-page-${i}.jpg`,
          bytes: new Uint8Array(await blob.arrayBuffer()),
        });
        onProgress(i / pdf.numPages, `Rendering page ${i} of ${pdf.numPages}…`);
      }
      return {
        outputs:
          entries.length === 1
            ? [{ name: entries[0].name, blob: blobs[0] }]
            : [{ name: `${baseName(f.name)}-images.zip`, blob: makeZip(entries) }],
        note: `Exported ${entries.length} page${entries.length === 1 ? '' : 's'} as JPG.`,
      };
    }

    case 'ocr-pdf': {
      const f = files[0];
      const lang = options.lang || 'eng';
      onProgress(0.05, 'Initializing OCR engine…');
      const pdf = await pdfjsLib.getDocument({ data: f.bytes.slice(0) }).promise;
      const worker = await createWorker(lang);

      const searchableDoc = await PDFDocument.create();
      const font = await searchableDoc.embedFont(StandardFonts.Helvetica);
      const pageTexts: string[] = [];

      try {
        for (let i = 1; i <= pdf.numPages; i++) {
          onProgress(
            (i - 0.8) / pdf.numPages,
            `Recognizing text on page ${i} of ${pdf.numPages}…`
          );
          const pg = await pdf.getPage(i);
          const baseVp = pg.getViewport({ scale: 1 });
          const renderScale = 2.0;
          const vp = pg.getViewport({ scale: renderScale });

          const canvas = document.createElement('canvas');
          canvas.width = Math.ceil(vp.width);
          canvas.height = Math.ceil(vp.height);
          const ctx = canvas.getContext('2d')!;
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await pg.render({ canvasContext: ctx, viewport: vp, canvas }).promise;

          const ocrRes = await worker.recognize(canvas, {}, { text: true, blocks: true });
          const recognizedText = (ocrRes.data.text || '').trim();
          pageTexts.push(
            pdf.numPages > 1 ? `--- Page ${i} ---\n${recognizedText}` : recognizedText
          );

          // Embed page image and overlay invisible aligned word boxes for searchability
          const jpgBlob = await new Promise<Blob>((r) =>
            canvas.toBlob((b) => r(b!), 'image/jpeg', 0.86)
          );
          const jpgBytes = new Uint8Array(await jpgBlob.arrayBuffer());
          const jpgImg = await searchableDoc.embedJpg(jpgBytes);

          const outPage = searchableDoc.addPage([baseVp.width, baseVp.height]);
          outPage.drawImage(jpgImg, {
            x: 0,
            y: 0,
            width: baseVp.width,
            height: baseVp.height,
          });

          const blocks = ocrRes.data.blocks || [];
          for (const block of blocks) {
            for (const para of block.paragraphs || []) {
              for (const line of para.lines || []) {
                for (const word of line.words || []) {
                  const safeWord = toWinAnsiSafe((word.text || '').trim());
                  if (!safeWord) continue;
                  const boxH = Math.max(6, (word.bbox.y1 - word.bbox.y0) / renderScale);
                  const fontSize = Math.max(4, Math.min(48, boxH * 0.85));
                  const x = word.bbox.x0 / renderScale;
                  const y = baseVp.height - word.bbox.y1 / renderScale;
                  outPage.drawText(safeWord, {
                    x,
                    y,
                    size: fontSize,
                    font,
                    opacity: 0.001,
                    color: rgb(0, 0, 0),
                  });
                }
              }
            }
          }

          onProgress(i / pdf.numPages, `Completed page ${i} of ${pdf.numPages}`);
        }
      } finally {
        await worker.terminate();
      }

      const fullText = pageTexts.join('\n\n').trim() || '(No readable text detected on these pages.)';
      const searchableBytes = await searchableDoc.save();
      const textBlob = new Blob([fullText], { type: 'text/plain;charset=utf-8' });

      return {
        outputs: [
          {
            name: `${baseName(f.name)}-searchable.pdf`,
            blob: pdfBlob(searchableBytes),
            label: 'Searchable PDF',
          },
          {
            name: `${baseName(f.name)}-ocr.txt`,
            blob: textBlob,
            label: 'Extracted Text (.txt)',
          },
        ],
        extractedText: fullText,
        note: `OCR recognized text across ${pdf.numPages} page${pdf.numPages === 1 ? '' : 's'} while preserving reading order.`,
      };
    }

    case 'repair-pdf': {
      const f = files[0];
      onProgress(0.25, 'Analyzing PDF structure and cross-reference table…');
      const form = new FormData();
      form.append('file', fileFromBytes(f.bytes, f.name));
      const resp = await fetch('/api/repair-pdf', { method: 'POST', body: form });
      const data = await resp.json();
      if (!resp.ok || !data.ok) {
        throw new Error(data.error || 'Could not repair this PDF.');
      }
      onProgress(1, 'Recovery complete');
      const repairedBytes = base64ToUint8Array(data.fileBase64);
      return {
        outputs: [{ name: `${baseName(f.name)}-repaired.pdf`, blob: pdfBlob(repairedBytes) }],
        diagnostics: data.report,
        note: `Recovered ${data.report.pages} page${data.report.pages === 1 ? '' : 's'} and rebuilt the PDF structure.`,
      };
    }

    case 'word-to-pdf': {
      const f = files[0];
      const isDocx = /\.docx$/i.test(f.name);
      onProgress(0.2, 'Reading Word document structure…');

      let htmlContent = '';
      if (isDocx) {
        const res = await mammoth.convertToHtml({
          arrayBuffer: f.bytes.slice(0).buffer,
        });
        htmlContent = res.value || '<p>(Empty document)</p>';
      } else {
        const form = new FormData();
        form.append(
          'file',
          fileFromBytes(f.bytes, f.name, 'application/msword')
        );
        const resp = await fetch('/api/doc-extract', { method: 'POST', body: form });
        const data = await resp.json();
        if (!resp.ok || !data.ok) {
          throw new Error(data.error || 'Failed to read legacy .doc file.');
        }
        const esc = (s: string) =>
          s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const parts: string[] = [];
        if (data.headers) parts.push(`<p style="color:#64748b;font-size:12px;">${esc(data.headers)}</p>`);
        for (const p of data.paragraphs as string[]) {
          parts.push(p.trim() ? `<p>${esc(p)}</p>` : '<p>&nbsp;</p>');
        }
        if (data.footers) parts.push(`<p style="color:#64748b;font-size:12px;margin-top:24px;">${esc(data.footers)}</p>`);
        htmlContent = parts.join('\n') || '<p>(Empty document)</p>';
      }

      onProgress(0.65, 'Rendering formatted pages to PDF…');
      const pdfBytes = await renderHtmlPagesToPdf(htmlContent);
      onProgress(1, 'Done');
      return {
        outputs: [{ name: `${baseName(f.name)}.pdf`, blob: pdfBlob(pdfBytes) }],
        note: 'Converted your Word document into an A4 PDF preserving formatting, tables, and images.',
      };
    }

    case 'pdf-to-word': {
      const f = files[0];
      const pdf = await pdfjsLib.getDocument({ data: f.bytes.slice(0) }).promise;
      const children: Paragraph[] = [];

      for (let i = 1; i <= pdf.numPages; i++) {
        onProgress((i - 0.5) / pdf.numPages, `Extracting structure from page ${i} of ${pdf.numPages}…`);
        const pg = await pdf.getPage(i);
        const textContent = await pg.getTextContent();

        interface RawItem {
          str: string;
          x: number;
          y: number;
          fontSize: number;
          fontName: string;
        }

        const items: RawItem[] = [];
        for (const item of textContent.items) {
          if (!('str' in item)) continue;
          const str = item.str;
          if (!str) continue;
          const tr = item.transform;
          const fontSize = Math.hypot(tr[0], tr[1]) || 11;
          items.push({
            str,
            x: tr[4],
            y: tr[5],
            fontSize,
            fontName: item.fontName || '',
          });
        }

        // Compute median body font size for heading detection
        const sizes = items
          .filter((it) => it.str.trim().length > 0)
          .map((it) => it.fontSize)
          .sort((a, b) => a - b);
        const medianSize = sizes.length ? sizes[Math.floor(sizes.length / 2)] : 11;

        // Sort top-to-bottom then left-to-right into lines
        items.sort((a, b) => {
          if (Math.abs(b.y - a.y) > 3) return b.y - a.y;
          return a.x - b.x;
        });

        const lines: { y: number; maxSize: number; parts: RawItem[] }[] = [];
        for (const it of items) {
          const last = lines[lines.length - 1];
          if (last && Math.abs(last.y - it.y) <= Math.max(3, it.fontSize * 0.45)) {
            last.parts.push(it);
            last.maxSize = Math.max(last.maxSize, it.fontSize);
          } else {
            lines.push({ y: it.y, maxSize: it.fontSize, parts: [it] });
          }
        }

        for (const line of lines) {
          line.parts.sort((a, b) => a.x - b.x);
          const runs: TextRun[] = [];
          let prevEndX: number | null = null;
          for (const part of line.parts) {
            const text = part.str;
            if (!text) continue;
            if (prevEndX !== null && part.x - prevEndX > part.fontSize * 0.35 && !text.startsWith(' ')) {
              runs.push(new TextRun({ text: ' ' }));
            }
            const isBold = /bold|black|heavy/i.test(part.fontName);
            const isItalic = /italic|oblique/i.test(part.fontName);
            runs.push(
              new TextRun({
                text,
                bold: isBold,
                italics: isItalic,
                size: Math.round(Math.max(16, Math.min(48, part.fontSize * 2))),
              })
            );
            prevEndX = part.x + text.length * part.fontSize * 0.48;
          }

          const lineText = line.parts.map((p) => p.str).join('').trim();
          if (!lineText) continue;

          if (line.maxSize >= medianSize * 1.45 && lineText.length < 140) {
            children.push(new Paragraph({ heading: HeadingLevel.HEADING_1, children: runs, spacing: { before: 200, after: 120 } }));
          } else if (line.maxSize >= medianSize * 1.2 && lineText.length < 140) {
            children.push(new Paragraph({ heading: HeadingLevel.HEADING_2, children: runs, spacing: { before: 160, after: 80 } }));
          } else {
            children.push(new Paragraph({ children: runs, spacing: { after: 100 } }));
          }
        }

        // Extract embedded raster images on this page
        const images = await extractPdfPageImagePng(pg);
        if (images.length > 0) {
          for (const img of images) {
            const maxW = 480;
            const scale = img.width > maxW ? maxW / img.width : 1;
            children.push(
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 120, after: 120 },
                children: [
                  new ImageRun({
                    data: img.bytes,
                    type: 'png',
                    transformation: {
                      width: Math.round(img.width * scale),
                      height: Math.round(img.height * scale),
                    },
                  }),
                ],
              })
            );
          }
        } else if (lines.length === 0) {
          // Scanned page fallback: render page visual so scanned PDFs still convert cleanly
          const vp = pg.getViewport({ scale: 1.5 });
          const canvas = document.createElement('canvas');
          canvas.width = Math.ceil(vp.width);
          canvas.height = Math.ceil(vp.height);
          const ctx = canvas.getContext('2d')!;
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await pg.render({ canvasContext: ctx, viewport: vp, canvas }).promise;
          const pngBlob = await new Promise<Blob>((r) => canvas.toBlob((b) => r(b!), 'image/png'));
          const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());
          const maxW = 500;
          const sc = canvas.width > maxW ? maxW / canvas.width : 1;
          children.push(
            new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [
                new ImageRun({
                  data: pngBytes,
                  type: 'png',
                  transformation: {
                    width: Math.round(canvas.width * sc),
                    height: Math.round(canvas.height * sc),
                  },
                }),
              ],
            })
          );
        }

        if (i < pdf.numPages) {
          children.push(new Paragraph({ pageBreakBefore: true, children: [] }));
        }
        onProgress(i / pdf.numPages);
      }

      if (children.length === 0) {
        children.push(new Paragraph({ children: [new TextRun('')] }));
      }

      const wordDoc = new Document({
        sections: [{ children }],
      });
      const docxBlob = await Packer.toBlob(wordDoc);
      return {
        outputs: [{ name: `${baseName(f.name)}.docx`, blob: docxBlob }],
        note: `Converted ${pdf.numPages} page${pdf.numPages === 1 ? '' : 's'} into an editable DOCX document.`,
      };
    }

    case 'crop-pdf': {
      const f = files[0];
      const doc = await PDFDocument.load(f.bytes);
      const total = doc.getPageCount();
      const targetPages = options.range?.trim()
        ? parseRanges(options.range, total)
        : doc.getPageIndices().map((i) => i + 1);

      const t = Math.max(0, Math.min(45, cropMargins.top)) / 100;
      const r = Math.max(0, Math.min(45, cropMargins.right)) / 100;
      const b = Math.max(0, Math.min(45, cropMargins.bottom)) / 100;
      const l = Math.max(0, Math.min(45, cropMargins.left)) / 100;

      if (l + r >= 0.95 || t + b >= 0.95) {
        throw new Error('Crop margins are too large—leave at least 5% of the page visible.');
      }

      for (const pNum of targetPages) {
        const pg = doc.getPage(pNum - 1);
        const box = pg.getCropBox() || pg.getMediaBox();
        const newX = box.x + box.width * l;
        const newY = box.y + box.height * b;
        const newW = box.width * (1 - l - r);
        const newH = box.height * (1 - t - b);
        pg.setCropBox(newX, newY, newW, newH);
        pg.setMediaBox(newX, newY, newW, newH);
      }

      return {
        outputs: [{ name: `${baseName(f.name)}-cropped.pdf`, blob: pdfBlob(await doc.save()) }],
        note: `Cropped ${targetPages.length} page${targetPages.length === 1 ? '' : 's'} to your selected boundaries.`,
      };
    }

    case 'protect-pdf': {
      const f = files[0];
      const pw = options.password || '';
      const confirm = options.confirmPassword || '';
      if (!pw.trim()) throw new Error('Enter a password to protect this PDF.');
      if (pw !== confirm) throw new Error('Passwords do not match. Check both fields and try again.');

      onProgress(0.35, 'Encrypting PDF with 128-bit password protection…');
      const form = new FormData();
      form.append('file', fileFromBytes(f.bytes, f.name));
      form.append('userPassword', pw);
      form.append('allowPrint', options.allowPrint === 'false' ? 'false' : 'true');
      form.append('allowCopy', options.allowCopy === 'false' ? 'false' : 'true');

      const resp = await fetch('/api/protect-pdf', { method: 'POST', body: form });
      const data = await resp.json();
      if (!resp.ok || !data.ok) {
        throw new Error(data.error || 'Failed to encrypt PDF.');
      }
      onProgress(1, 'Encrypted');
      return {
        outputs: [
          {
            name: `${baseName(f.name)}-protected.pdf`,
            blob: pdfBlob(base64ToUint8Array(data.fileBase64)),
          },
        ],
        note: 'Password protection applied. Opening this file now requires your password.',
      };
    }

    case 'unlock-pdf': {
      const f = files[0];
      const pw = options.password || '';
      if (!pw) throw new Error('Enter the password for this PDF.');

      onProgress(0.35, 'Verifying password and decrypting PDF…');
      const form = new FormData();
      form.append('file', fileFromBytes(f.bytes, f.name));
      form.append('password', pw);

      const resp = await fetch('/api/unlock-pdf', { method: 'POST', body: form });
      const data = await resp.json();
      if (!resp.ok || !data.ok) {
        throw new Error(data.error || 'Could not unlock this PDF.');
      }
      onProgress(1, 'Unlocked');
      return {
        outputs: [
          {
            name: `${baseName(f.name)}-unlocked.pdf`,
            blob: pdfBlob(base64ToUint8Array(data.fileBase64)),
          },
        ],
        note: 'Password protection has been removed from your PDF.',
      };
    }
  }
}
