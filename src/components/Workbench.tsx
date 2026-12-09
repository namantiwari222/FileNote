import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowUp, Check, Copy, Download, Upload, X } from 'lucide-react';
import { PDFDocument } from 'pdf-lib';
import type { CropMargins, LoadedFile, ToolMeta, ToolRunResult } from '../types/tools';
import { downloadBlob, fmtBytes } from '../lib/pdfUtils';
import { runTool } from '../lib/toolEngines';
import { ToolCircleLogo } from './ToolLogos';
import { CropPreview } from './CropPreview';

interface WorkbenchProps {
  tool: ToolMeta;
  onBack: () => void;
}

const DEFAULT_OPTIONS: Record<string, Record<string, string>> = {
  'split-pdf': { mode: 'range', range: '1-3' },
  'remove-pages': { range: '2' },
  'rotate-pdf': { angle: '90', range: '' },
  'page-numbers': { pos: 'bc', start: '1', size: '11' },
  watermark: { text: 'CONFIDENTIAL', size: '64', opacity: '25' },
  'images-to-pdf': { size: 'fit' },
  'pdf-to-jpg': { scale: '1.5' },
  'ocr-pdf': { lang: 'eng' },
  'crop-pdf': { range: '' },
  'protect-pdf': { password: '', confirmPassword: '', allowPrint: 'true', allowCopy: 'true' },
  'unlock-pdf': { password: '' },
};

export const Workbench: React.FC<WorkbenchProps> = ({ tool, onBack }) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [files, setFiles] = useState<LoadedFile[]>([]);
  const [options, setOptions] = useState<Record<string, string>>(
    () => ({ ...(DEFAULT_OPTIONS[tool.id] || {}) })
  );
  const [cropMargins, setCropMargins] = useState<CropMargins>({
    top: 5,
    right: 5,
    bottom: 5,
    left: 5,
  });
  const [isDragging, setIsDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusLabel, setStatusLabel] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ToolRunResult | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setFiles([]);
    setOptions({ ...(DEFAULT_OPTIONS[tool.id] || {}) });
    setCropMargins({ top: 5, right: 5, bottom: 5, left: 5 });
    setError(null);
    setResult(null);
    setProgress(0);
    setStatusLabel('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [tool.id]);

  const setOpt = (key: string, value: string) => {
    setOptions((prev) => ({ ...prev, [key]: value }));
  };

  const addFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setError(null);
    const incoming = Array.from(fileList);
    const loaded: LoadedFile[] = [];

    for (const f of incoming) {
      try {
        const bytes = new Uint8Array(await f.arrayBuffer());
        let pages = 0;

        if (tool.kind === 'pdf') {
          if (!/\.pdf$/i.test(f.name) && f.type !== 'application/pdf') {
            throw new Error('Only PDF files work here.');
          }
          if (tool.id === 'repair-pdf') {
            try {
              const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
              pages = doc.getPageCount();
            } catch {
              pages = 0; // Damaged PDFs will be analyzed and recovered by Repair engine
            }
          } else if (tool.id === 'unlock-pdf') {
            try {
              const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
              pages = doc.getPageCount();
            } catch {
              pages = 0;
            }
          } else {
            const doc = await PDFDocument.load(bytes);
            pages = doc.getPageCount();
          }
        } else if (tool.kind === 'img') {
          if (!/\.(jpe?g|png)$/i.test(f.name) && !/^image\/(jpeg|png)$/.test(f.type)) {
            throw new Error('Only JPG and PNG images work here.');
          }
        } else if (tool.kind === 'word') {
          if (!/\.(docx?)$/i.test(f.name)) {
            throw new Error('Only DOC and DOCX Word files work here.');
          }
        }

        loaded.push({
          id: `${f.name}-${f.size}-${Math.random().toString(36).slice(2)}`,
          name: f.name,
          type: f.type,
          bytes,
          pages,
        });
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        if (/encrypt/i.test(msg)) {
          setError(`${f.name} is password protected. Use Unlock PDF first.`);
        } else {
          setError(`${f.name} could not be opened. ${msg}`);
        }
      }
    }

    if (loaded.length > 0) {
      setFiles((prev) => (tool.multi ? [...prev, ...loaded] : [loaded[0]]));
      setResult(null);
    }
  };

  const moveFile = (index: number, delta: -1 | 1) => {
    setFiles((prev) => {
      const next = [...prev];
      const target = index + delta;
      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const removeFile = (index: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== index));
    setResult(null);
  };

  const handleRun = async () => {
    setBusy(true);
    setError(null);
    setResult(null);
    setProgress(0.08);
    setStatusLabel('Working on your file…');
    try {
      const res = await runTool(tool.id, {
        files,
        options,
        cropMargins,
        onProgress: (p, label) => {
          setProgress(Math.max(0.05, Math.min(1, p)));
          if (label) setStatusLabel(label);
        },
      });
      setResult(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyText = async () => {
    if (!result?.extractedText) return;
    try {
      await navigator.clipboard.writeText(result.extractedText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored if blocked
    }
  };

  const acceptHint =
    tool.kind === 'img'
      ? 'JPG or PNG images, as many as you like.'
      : tool.kind === 'word'
      ? 'DOC or DOCX Word documents.'
      : tool.id === 'repair-pdf'
      ? 'Upload your damaged or corrupted PDF for structural analysis and recovery.'
      : tool.id === 'unlock-pdf'
      ? 'Upload a password-protected PDF you have permission to unlock.'
      : 'PDF files processed securely without saving permanent copies.';

  return (
    <section className="mx-auto w-full max-w-4xl py-6">
      <button
        type="button"
        onClick={onBack}
        className="mb-4 inline-flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-semibold text-[#e6dfff] transition-colors hover:text-[#f4a88e]"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>All tools</span>
      </button>

      <div className="workbench-panel rounded-3xl p-6 sm:p-8">
        <div className="mb-6 flex items-center gap-4">
          <ToolCircleLogo toolId={tool.id} size={56} />
          <div>
            <h1 className="text-2xl font-bold text-white sm:text-3xl">{tool.name}</h1>
            <p className="mt-1 text-sm text-[#c8bfe6] sm:text-base">{tool.blurb}</p>
          </div>
        </div>

        {/* Dropzone */}
        <div
          role="button"
          tabIndex={0}
          aria-label="Choose files"
          onClick={() => fileInputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          onDragEnter={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            setIsDragging(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            if (e.dataTransfer?.files?.length) addFiles(e.dataTransfer.files);
          }}
          className={`drop-zone flex cursor-pointer flex-col items-center justify-center rounded-2xl px-5 py-9 text-center ${
            isDragging ? 'drag-over' : ''
          }`}
        >
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-white/10 text-[#f4a88e]">
            <Upload className="h-5 w-5" />
          </div>
          <p className="text-lg font-bold text-white">
            {tool.multi ? 'Drop files here or click to choose' : 'Drop a file here or click to choose'}
          </p>
          <p className="mt-1 text-xs text-[#c8bfe6] sm:text-sm">{acceptHint}</p>
          <input
            ref={fileInputRef}
            type="file"
            accept={tool.accept}
            multiple={tool.multi}
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) addFiles(e.target.files);
              e.target.value = '';
            }}
          />
        </div>

        {/* Selected Files List */}
        {files.length > 0 && (
          <ul className="mt-5 grid gap-2.5" aria-label="Selected files">
            {files.map((f, idx) => (
              <li
                key={f.id}
                className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#1c163a]/80 px-4 py-3"
              >
                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-white" title={f.name}>
                  {f.name}
                </span>
                <span className="font-mono-num shrink-0 text-xs text-[#c8bfe6]">
                  {f.pages > 0 ? `${f.pages} pg · ` : ''}
                  {fmtBytes(f.bytes.length)}
                </span>
                {tool.multi && files.length > 1 && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      aria-label="Move up"
                      onClick={() => moveFile(idx, -1)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-white hover:bg-white/15 disabled:opacity-30"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === files.length - 1}
                      aria-label="Move down"
                      onClick={() => moveFile(idx, 1)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-white hover:bg-white/15 disabled:opacity-30"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  aria-label={`Remove ${f.name}`}
                  onClick={() => removeFile(idx)}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-[#e6dfff] hover:bg-rose-500/20 hover:text-rose-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}

        {/* Tool-Specific Options */}
        {files.length > 0 && (
          <>
            {tool.id === 'split-pdf' && (
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <label className="grid gap-1.5 text-xs font-semibold text-[#e6dfff]">
                  <span>How to split</span>
                  <select
                    value={options.mode || 'range'}
                    onChange={(e) => setOpt('mode', e.target.value)}
                    className="rounded-xl border border-white/15 bg-[#1b1536] px-3 py-2.5 text-sm text-white"
                  >
                    <option value="range">Extract page ranges into one file</option>
                    <option value="each">One file per page (ZIP)</option>
                  </select>
                </label>
                {options.mode !== 'each' && (
                  <label className="grid gap-1.5 text-xs font-semibold text-[#e6dfff]">
                    <span>Pages to keep</span>
                    <input
                      type="text"
                      value={options.range || ''}
                      onChange={(e) => setOpt('range', e.target.value)}
                      placeholder="1-3, 5, 8-"
                      className="rounded-xl border border-white/15 bg-[#1b1536] px-3 py-2.5 text-sm text-white"
                    />
                  </label>
                )}
              </div>
            )}

            {tool.id === 'remove-pages' && (
              <div className="mt-5">
                <label className="grid max-w-sm gap-1.5 text-xs font-semibold text-[#e6dfff]">
                  <span>Pages to remove (e.g. 2, 4-6)</span>
                  <input
                    type="text"
                    value={options.range || ''}
                    onChange={(e) => setOpt('range', e.target.value)}
                    className="rounded-xl border border-white/15 bg-[#1b1536] px-3 py-2.5 text-sm text-white"
                  />
                </label>
              </div>
            )}

            {tool.id === 'rotate-pdf' && (
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <label className="grid gap-1.5 text-xs font-semibold text-[#e6dfff]">
                  <span>Rotate by</span>
                  <select
                    value={options.angle || '90'}
                    onChange={(e) => setOpt('angle', e.target.value)}
                    className="rounded-xl border border-white/15 bg-[#1b1536] px-3 py-2.5 text-sm text-white"
                  >
                    <option value="90">90° clockwise</option>
                    <option value="180">180°</option>
                    <option value="270">90° counter-clockwise</option>
                  </select>
                </label>
                <label className="grid gap-1.5 text-xs font-semibold text-[#e6dfff]">
                  <span>Pages (blank rotates every page)</span>
                  <input
                    type="text"
                    value={options.range || ''}
                    onChange={(e) => setOpt('range', e.target.value)}
                    placeholder="All pages"
                    className="rounded-xl border border-white/15 bg-[#1b1536] px-3 py-2.5 text-sm text-white"
                  />
                </label>
              </div>
            )}

            {tool.id === 'page-numbers' && (
              <div className="mt-5 grid gap-4 sm:grid-cols-3">
                <label className="grid gap-1.5 text-xs font-semibold text-[#e6dfff]">
                  <span>Position</span>
                  <select
                    value={options.pos || 'bc'}
                    onChange={(e) => setOpt('pos', e.target.value)}
                    className="rounded-xl border border-white/15 bg-[#1b1536] px-3 py-2.5 text-sm text-white"
                  >
                    <option value="bc">Bottom center</option>
                    <option value="br">Bottom right</option>
                    <option value="bl">Bottom left</option>
                    <option value="tr">Top right</option>
                    <option value="tc">Top center</option>
                  </select>
                </label>
                <label className="grid gap-1.5 text-xs font-semibold text-[#e6dfff]">
                  <span>Start at</span>
                  <input
                    type="number"
                    value={options.start || '1'}
                    onChange={(e) => setOpt('start', e.target.value)}
                    className="font-mono-num rounded-xl border border-white/15 bg-[#1b1536] px-3 py-2.5 text-sm text-white"
                  />
                </label>
                <label className="grid gap-1.5 text-xs font-semibold text-[#e6dfff]">
                  <span>Text size</span>
                  <input
                    type="number"
                    value={options.size || '11'}
                    onChange={(e) => setOpt('size', e.target.value)}
                    className="font-mono-num rounded-xl border border-white/15 bg-[#1b1536] px-3 py-2.5 text-sm text-white"
                  />
                </label>
              </div>
            )}

            {tool.id === 'watermark' && (
              <div className="mt-5 grid gap-4 sm:grid-cols-3">
                <label className="grid gap-1.5 text-xs font-semibold text-[#e6dfff]">
                  <span>Watermark text</span>
                  <input
                    type="text"
                    value={options.text || ''}
                    onChange={(e) => setOpt('text', e.target.value)}
                    className="rounded-xl border border-white/15 bg-[#1b1536] px-3 py-2.5 text-sm text-white"
                  />
                </label>
                <label className="grid gap-1.5 text-xs font-semibold text-[#e6dfff]">
                  <span>Text size</span>
                  <input
                    type="number"
                    value={options.size || '64'}
                    onChange={(e) => setOpt('size', e.target.value)}
                    className="font-mono-num rounded-xl border border-white/15 bg-[#1b1536] px-3 py-2.5 text-sm text-white"
                  />
                </label>
                <label className="grid gap-1.5 text-xs font-semibold text-[#e6dfff]">
                  <span>Opacity (10–100)</span>
                  <input
                    type="number"
                    min={10}
                    max={100}
                    value={options.opacity || '25'}
                    onChange={(e) => setOpt('opacity', e.target.value)}
                    className="font-mono-num rounded-xl border border-white/15 bg-[#1b1536] px-3 py-2.5 text-sm text-white"
                  />
                </label>
              </div>
            )}

            {tool.id === 'images-to-pdf' && (
              <div className="mt-5">
                <label className="grid max-w-xs gap-1.5 text-xs font-semibold text-[#e6dfff]">
                  <span>Page size</span>
                  <select
                    value={options.size || 'fit'}
                    onChange={(e) => setOpt('size', e.target.value)}
                    className="rounded-xl border border-white/15 bg-[#1b1536] px-3 py-2.5 text-sm text-white"
                  >
                    <option value="fit">Same as each image</option>
                    <option value="a4">A4 with margin</option>
                  </select>
                </label>
              </div>
            )}

            {tool.id === 'pdf-to-jpg' && (
              <div className="mt-5">
                <label className="grid max-w-xs gap-1.5 text-xs font-semibold text-[#e6dfff]">
                  <span>Image quality</span>
                  <select
                    value={options.scale || '1.5'}
                    onChange={(e) => setOpt('scale', e.target.value)}
                    className="rounded-xl border border-white/15 bg-[#1b1536] px-3 py-2.5 text-sm text-white"
                  >
                    <option value="1.5">Standard (1.5×)</option>
                    <option value="2.2">High resolution (2.2×)</option>
                    <option value="1">Compact (1.0×)</option>
                  </select>
                </label>
              </div>
            )}

            {tool.id === 'ocr-pdf' && (
              <div className="mt-5">
                <label className="grid max-w-xs gap-1.5 text-xs font-semibold text-[#e6dfff]">
                  <span>Document language</span>
                  <select
                    value={options.lang || 'eng'}
                    onChange={(e) => setOpt('lang', e.target.value)}
                    className="rounded-xl border border-white/15 bg-[#1b1536] px-3 py-2.5 text-sm text-white"
                  >
                    <option value="eng">English</option>
                    <option value="spa">Spanish</option>
                    <option value="fra">French</option>
                    <option value="deu">German</option>
                    <option value="hin">Hindi</option>
                    <option value="por">Portuguese</option>
                  </select>
                </label>
              </div>
            )}

            {tool.id === 'crop-pdf' && (
              <>
                <div className="mt-5">
                  <label className="grid max-w-sm gap-1.5 text-xs font-semibold text-[#e6dfff]">
                    <span>Pages to crop (leave blank for all pages)</span>
                    <input
                      type="text"
                      value={options.range || ''}
                      onChange={(e) => setOpt('range', e.target.value)}
                      placeholder="All pages (or e.g. 1-3, 5)"
                      className="rounded-xl border border-white/15 bg-[#1b1536] px-3 py-2.5 text-sm text-white"
                    />
                  </label>
                </div>
                <CropPreview
                  bytes={files[0].bytes}
                  totalPages={files[0].pages || 1}
                  margins={cropMargins}
                  onChange={setCropMargins}
                />
              </>
            )}

            {tool.id === 'protect-pdf' && (
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <label className="grid gap-1.5 text-xs font-semibold text-[#e6dfff]">
                  <span>Set password</span>
                  <input
                    type="password"
                    value={options.password || ''}
                    onChange={(e) => setOpt('password', e.target.value)}
                    placeholder="Enter strong password"
                    className="rounded-xl border border-white/15 bg-[#1b1536] px-3 py-2.5 text-sm text-white"
                  />
                </label>
                <label className="grid gap-1.5 text-xs font-semibold text-[#e6dfff]">
                  <span>Confirm password</span>
                  <input
                    type="password"
                    value={options.confirmPassword || ''}
                    onChange={(e) => setOpt('confirmPassword', e.target.value)}
                    placeholder="Re-enter password"
                    className="rounded-xl border border-white/15 bg-[#1b1536] px-3 py-2.5 text-sm text-white"
                  />
                </label>
                <label className="flex items-center gap-2.5 text-xs font-medium text-[#e6dfff]">
                  <input
                    type="checkbox"
                    checked={options.allowPrint !== 'false'}
                    onChange={(e) => setOpt('allowPrint', e.target.checked ? 'true' : 'false')}
                    className="h-4 w-4 rounded accent-[#b497ff]"
                  />
                  <span>Allow printing</span>
                </label>
                <label className="flex items-center gap-2.5 text-xs font-medium text-[#e6dfff]">
                  <input
                    type="checkbox"
                    checked={options.allowCopy !== 'false'}
                    onChange={(e) => setOpt('allowCopy', e.target.checked ? 'true' : 'false')}
                    className="h-4 w-4 rounded accent-[#b497ff]"
                  />
                  <span>Allow copying text and graphics</span>
                </label>
              </div>
            )}

            {tool.id === 'unlock-pdf' && (
              <div className="mt-5">
                <label className="grid max-w-sm gap-1.5 text-xs font-semibold text-[#e6dfff]">
                  <span>Current PDF password</span>
                  <input
                    type="password"
                    value={options.password || ''}
                    onChange={(e) => setOpt('password', e.target.value)}
                    placeholder="Enter password to unlock"
                    className="rounded-xl border border-white/15 bg-[#1b1536] px-3 py-2.5 text-sm text-white"
                  />
                </label>
              </div>
            )}
          </>
        )}

        {/* Action Buttons */}
        {files.length > 0 && (
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={busy || files.length < tool.minFiles}
              onClick={handleRun}
              className="btn-dusk inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-bold whitespace-nowrap shrink-0"
            >
              {busy ? 'Processing…' : tool.cta}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setFiles([]);
                setResult(null);
                setError(null);
              }}
              className="rounded-full border border-white/15 bg-white/5 px-5 py-3 text-sm font-semibold text-[#e6dfff] hover:bg-white/10 whitespace-nowrap shrink-0"
            >
              Clear
            </button>
          </div>
        )}

        {files.length > 0 && files.length < tool.minFiles && (
          <div className="mt-4 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-[#c8bfe6]">
            Add at least {tool.minFiles} files to continue.
          </div>
        )}

        {/* Progress */}
        {busy && (
          <div className="mt-5 rounded-2xl border border-white/10 bg-[#161130] p-4" aria-live="polite">
            <div className="mb-2 flex items-center justify-between text-xs font-medium text-[#e6dfff]">
              <span>{statusLabel || 'Working on your file…'}</span>
              <span className="font-mono-num">{Math.round(progress * 100)}%</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#b497ff] to-[#f4a88e] transition-all duration-200"
                style={{ width: `${Math.round(progress * 100)}%` }}
              />
            </div>
          </div>
        )}

        {/* Error */}
        {error && (
          <div
            role="alert"
            className="mt-5 rounded-2xl border border-rose-400/35 bg-rose-950/50 px-4 py-3 text-sm font-medium text-rose-200"
          >
            {error}
          </div>
        )}

        {/* Output Result */}
        {result && (
          <div className="mt-6 rounded-2xl border border-[#b497ff]/35 bg-gradient-to-br from-[#241b48]/95 to-[#2d1d3d]/95 p-5">
            <h2 className="text-lg font-bold text-white">Ready to save</h2>
            <p className="mt-1 text-sm text-[#e6dfff]">{result.note}</p>

            <div className="mt-4 flex flex-wrap items-center gap-3">
              {result.outputs.map((out) => (
                <button
                  key={out.name}
                  type="button"
                  onClick={() => downloadBlob(out.blob, out.name)}
                  className="btn-dusk inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-bold whitespace-nowrap shrink-0"
                >
                  <Download className="h-4 w-4" />
                  <span>{out.label ? `Save ${out.label}` : `Save ${out.name}`}</span>
                  <span className="font-mono-num text-xs opacity-75">
                    ({fmtBytes(out.blob.size)})
                  </span>
                </button>
              ))}
            </div>

            {result.diagnostics && (
              <div className="mt-5 grid gap-3 rounded-xl border border-white/10 bg-[#140f2a]/70 p-4 text-xs text-[#c8bfe6] sm:grid-cols-2">
                <div>
                  <p className="font-semibold text-white">Structural findings</p>
                  <ul className="mt-1.5 list-disc space-y-1 pl-4">
                    {result.diagnostics.issues.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className="font-semibold text-white">Recovery actions</p>
                  <ul className="mt-1.5 list-disc space-y-1 pl-4">
                    {result.diagnostics.actions.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            {result.extractedText && (
              <div className="mt-5 rounded-xl border border-white/10 bg-[#140f2a]/80 p-4">
                <div className="mb-2 flex items-center justify-between gap-3">
                  <span className="text-xs font-semibold text-white">
                    Extracted text preview
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyText}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1 text-xs font-medium text-[#f6f3ff] hover:bg-white/15"
                  >
                    {copied ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copied ? 'Copied' : 'Copy text'}</span>
                  </button>
                </div>
                <pre className="max-h-56 overflow-auto whitespace-pre-wrap font-mono text-xs leading-relaxed text-[#e6dfff]">
                  {result.extractedText}
                </pre>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
