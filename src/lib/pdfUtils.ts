import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { ToolFamilyId, ToolMeta } from '../types/tools';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export { pdfjsLib };

export const TOOL_FAMILIES: { id: ToolFamilyId; name: string }[] = [
  { id: 'organize', name: 'Organize' },
  { id: 'optimize', name: 'Optimize' },
  { id: 'convert', name: 'Convert' },
  { id: 'edit', name: 'Edit' },
  { id: 'secure', name: 'Security' },
];

export const TOOLS_CATALOG: ToolMeta[] = [
  {
    id: 'merge-pdf',
    family: 'organize',
    name: 'Merge PDF',
    blurb: 'Join several PDFs into one document in the exact order you choose.',
    accept: '.pdf,application/pdf',
    multi: true,
    minFiles: 2,
    kind: 'pdf',
    cta: 'Merge PDFs',
  },
  {
    id: 'split-pdf',
    family: 'organize',
    name: 'Split PDF',
    blurb: 'Extract custom page ranges or burst every page into its own file.',
    accept: '.pdf,application/pdf',
    multi: false,
    minFiles: 1,
    kind: 'pdf',
    cta: 'Split PDF',
  },
  {
    id: 'remove-pages',
    family: 'organize',
    name: 'Remove pages',
    blurb: 'Delete unwanted pages cleanly while keeping the rest intact.',
    accept: '.pdf,application/pdf',
    multi: false,
    minFiles: 1,
    kind: 'pdf',
    cta: 'Remove pages',
  },
  {
    id: 'ocr-pdf',
    family: 'optimize',
    name: 'OCR PDF',
    blurb: 'Recognize text from scanned PDFs and download a searchable PDF or text file.',
    accept: '.pdf,application/pdf',
    multi: false,
    minFiles: 1,
    kind: 'pdf',
    cta: 'Run OCR',
  },
  {
    id: 'compress-pdf',
    family: 'optimize',
    name: 'Compress PDF',
    blurb: 'Repack object streams and report exactly how much space you saved.',
    accept: '.pdf,application/pdf',
    multi: false,
    minFiles: 1,
    kind: 'pdf',
    cta: 'Compress PDF',
  },
  {
    id: 'repair-pdf',
    family: 'optimize',
    name: 'Repair PDF',
    blurb: 'Analyze damaged PDF structures, fix cross-reference errors, and recover pages.',
    accept: '.pdf,application/pdf',
    multi: false,
    minFiles: 1,
    kind: 'pdf',
    cta: 'Repair PDF',
  },
  {
    id: 'images-to-pdf',
    family: 'convert',
    name: 'JPG to PDF',
    blurb: 'Combine JPG and PNG images into a clean, fitted or A4 PDF.',
    accept: '.jpg,.jpeg,.png,image/jpeg,image/png',
    multi: true,
    minFiles: 1,
    kind: 'img',
    cta: 'Create PDF',
  },
  {
    id: 'pdf-to-jpg',
    family: 'convert',
    name: 'PDF to JPG',
    blurb: 'Render every page of your PDF as a crisp JPG image or ZIP archive.',
    accept: '.pdf,application/pdf',
    multi: false,
    minFiles: 1,
    kind: 'pdf',
    cta: 'Convert to JPG',
  },
  {
    id: 'word-to-pdf',
    family: 'convert',
    name: 'Word to PDF',
    blurb: 'Convert DOC and DOCX documents into PDF while preserving tables and images.',
    accept: '.doc,.docx,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    multi: false,
    minFiles: 1,
    kind: 'word',
    cta: 'Convert to PDF',
  },
  {
    id: 'pdf-to-word',
    family: 'convert',
    name: 'PDF to Word',
    blurb: 'Extract text, headings, and embedded images into an editable DOCX document.',
    accept: '.pdf,application/pdf',
    multi: false,
    minFiles: 1,
    kind: 'pdf',
    cta: 'Convert to Word',
  },
  {
    id: 'rotate-pdf',
    family: 'edit',
    name: 'Rotate PDF',
    blurb: 'Turn every page or selected ranges by 90°, 180°, or 270°.',
    accept: '.pdf,application/pdf',
    multi: false,
    minFiles: 1,
    kind: 'pdf',
    cta: 'Rotate PDF',
  },
  {
    id: 'page-numbers',
    family: 'edit',
    name: 'Add page numbers',
    blurb: 'Stamp custom-sized page numbers at your preferred margin corner.',
    accept: '.pdf,application/pdf',
    multi: false,
    minFiles: 1,
    kind: 'pdf',
    cta: 'Add page numbers',
  },
  {
    id: 'watermark',
    family: 'edit',
    name: 'Add watermark',
    blurb: 'Stamp diagonal custom text across every page with adjustable opacity.',
    accept: '.pdf,application/pdf',
    multi: false,
    minFiles: 1,
    kind: 'pdf',
    cta: 'Add watermark',
  },
  {
    id: 'crop-pdf',
    family: 'edit',
    name: 'Crop PDF',
    blurb: 'Preview pages live and adjust crop boundaries to remove unwanted margins.',
    accept: '.pdf,application/pdf',
    multi: false,
    minFiles: 1,
    kind: 'pdf',
    cta: 'Crop PDF',
  },
  {
    id: 'protect-pdf',
    family: 'secure',
    name: 'Protect PDF',
    blurb: 'Encrypt your PDF with 128-bit password protection and permission controls.',
    accept: '.pdf,application/pdf',
    multi: false,
    minFiles: 1,
    kind: 'pdf',
    cta: 'Protect PDF',
  },
  {
    id: 'unlock-pdf',
    family: 'secure',
    name: 'Unlock PDF',
    blurb: 'Remove password protection from a PDF when you know the required password.',
    accept: '.pdf,application/pdf',
    multi: false,
    minFiles: 1,
    kind: 'pdf',
    cta: 'Unlock PDF',
  },
];

export function fmtBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1048576) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1048576).toFixed(2)} MB`;
}

export function baseName(name: string): string {
  return name.replace(/\.[^.]+$/, '');
}

export function parseRanges(str: string, maxPages: number): number[] {
  const out = new Set<number>();
  for (const part of str.split(',')) {
    const t = part.trim();
    if (!t) continue;
    let a: number;
    let b: number;
    const m = t.match(/^(\d*)\s*-\s*(\d*)$/);
    if (m && (m[1] || m[2])) {
      a = m[1] ? Number(m[1]) : 1;
      b = m[2] ? Number(m[2]) : maxPages;
    } else if (/^\d+$/.test(t)) {
      a = b = Number(t);
    } else {
      throw new Error(`"${t}" is not a page number or range. Try 1-3, 5, 8-`);
    }
    if (a < 1 || b > maxPages || a > b) {
      throw new Error(`Pages must be between 1 and ${maxPages}. Check "${t}".`);
    }
    for (let i = a; i <= b; i++) out.add(i);
  }
  if (!out.size) {
    throw new Error('Enter at least one page, like 1-3, 5.');
  }
  return [...out].sort((x, y) => x - y);
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(b: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = CRC_TABLE[(c ^ b[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export function makeZip(entries: { name: string; bytes: Uint8Array }[]): Blob {
  const enc = new TextEncoder();
  const parts: BlobPart[] = [];
  const central: BlobPart[] = [];
  let off = 0;
  const d = new Date();
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();

  for (const e of entries) {
    const nm = enc.encode(e.name);
    const crc = crc32(e.bytes);
    const sz = e.bytes.length;

    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true);
    lh.setUint16(4, 20, true);
    lh.setUint16(6, 0x0800, true);
    lh.setUint16(8, 0, true);
    lh.setUint16(10, time, true);
    lh.setUint16(12, date, true);
    lh.setUint32(14, crc, true);
    lh.setUint32(18, sz, true);
    lh.setUint32(22, sz, true);
    lh.setUint16(26, nm.length, true);
    lh.setUint16(28, 0, true);
    parts.push(new Uint8Array(lh.buffer), nm, new Uint8Array(e.bytes));

    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true);
    ch.setUint16(4, 20, true);
    ch.setUint16(6, 20, true);
    ch.setUint16(8, 0x0800, true);
    ch.setUint16(10, 0, true);
    ch.setUint16(12, time, true);
    ch.setUint16(14, date, true);
    ch.setUint32(16, crc, true);
    ch.setUint32(20, sz, true);
    ch.setUint32(24, sz, true);
    ch.setUint16(28, nm.length, true);
    ch.setUint32(42, off, true);
    central.push(new Uint8Array(ch.buffer), nm);

    off += 30 + nm.length + sz;
  }

  let csz = 0;
  for (const c of central) {
    if (c instanceof Uint8Array) csz += c.length;
  }

  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, csz, true);
  end.setUint32(16, off, true);

  return new Blob([...parts, ...central, new Uint8Array(end.buffer)], {
    type: 'application/zip',
  });
}

export function base64ToUint8Array(base64: string): Uint8Array {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
