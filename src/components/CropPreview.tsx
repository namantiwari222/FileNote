import React, { useEffect, useRef, useState } from 'react';
import type { CropMargins } from '../types/tools';
import { pdfjsLib } from '../lib/pdfUtils';

interface CropPreviewProps {
  bytes: Uint8Array;
  totalPages: number;
  margins: CropMargins;
  onChange: (next: CropMargins) => void;
}

type DragEdge = 'top' | 'right' | 'bottom' | 'left' | null;

export const CropPreview: React.FC<CropPreviewProps> = ({
  bytes,
  totalPages,
  margins,
  onChange,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const [pageNum, setPageNum] = useState(1);
  const [pagePts, setPagePts] = useState<{ w: number; h: number }>({ w: 595, h: 842 });
  const [dragEdge, setDragEdge] = useState<DragEdge>(null);

  useEffect(() => {
    setPageNum(1);
  }, [bytes]);

  useEffect(() => {
    let cancelled = false;
    async function render() {
      const pdf = await pdfjsLib.getDocument({ data: bytes.slice(0) }).promise;
      const safePage = Math.min(Math.max(1, pageNum), pdf.numPages);
      const pg = await pdf.getPage(safePage);
      const baseVp = pg.getViewport({ scale: 1 });
      const targetWidth = 420;
      const scale = targetWidth / baseVp.width;
      const vp = pg.getViewport({ scale });

      if (cancelled || !canvasRef.current) return;
      const canvas = canvasRef.current;
      canvas.width = Math.ceil(vp.width);
      canvas.height = Math.ceil(vp.height);
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await pg.render({ canvasContext: ctx, viewport: vp, canvas }).promise;
      if (!cancelled) {
        setPagePts({ w: Math.round(baseVp.width), h: Math.round(baseVp.height) });
      }
    }
    render().catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [bytes, pageNum]);

  useEffect(() => {
    if (!dragEdge) return;

    function onPointerMove(e: PointerEvent) {
      if (!frameRef.current) return;
      const rect = frameRef.current.getBoundingClientRect();
      const xPct = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
      const yPct = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));

      const next = { ...margins };
      if (dragEdge === 'top') {
        next.top = Math.round(Math.max(0, Math.min(90 - margins.bottom, yPct)));
      } else if (dragEdge === 'bottom') {
        next.bottom = Math.round(Math.max(0, Math.min(90 - margins.top, 100 - yPct)));
      } else if (dragEdge === 'left') {
        next.left = Math.round(Math.max(0, Math.min(90 - margins.right, xPct)));
      } else if (dragEdge === 'right') {
        next.right = Math.round(Math.max(0, Math.min(90 - margins.left, 100 - xPct)));
      }
      onChange(next);
    }

    function onPointerUp() {
      setDragEdge(null);
    }

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [dragEdge, margins, onChange]);

  const clampMargin = (val: number, opposite: number) =>
    Math.max(0, Math.min(45, Math.min(90 - opposite, Number.isFinite(val) ? val : 0)));

  const outW = Math.max(1, Math.round(pagePts.w * (1 - (margins.left + margins.right) / 100)));
  const outH = Math.max(1, Math.round(pagePts.h * (1 - (margins.top + margins.bottom) / 100)));

  return (
    <div className="mt-5 rounded-2xl border border-white/15 bg-[#120e25]/70 p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-white">Live Crop Preview</h3>
          <p className="font-mono-num text-xs text-[#c8bfe6]">
            Resulting area: {outW} × {outH} pt (original {pagePts.w} × {pagePts.h} pt)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onChange({ top: 0, right: 0, bottom: 0, left: 0 })}
            className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-[#f6f3ff] hover:bg-white/10"
          >
            Reset
          </button>
          <button
            type="button"
            onClick={() => onChange({ top: 8, right: 8, bottom: 8, left: 8 })}
            className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-[#f6f3ff] hover:bg-white/10"
          >
            Trim 8%
          </button>
          <button
            type="button"
            onClick={() => onChange({ top: 14, right: 14, bottom: 14, left: 14 })}
            className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-[#f6f3ff] hover:bg-white/10"
          >
            Trim 14%
          </button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_220px] lg:items-start">
        <div className="flex flex-col items-center">
          <div
            ref={frameRef}
            className="relative inline-block max-w-full overflow-hidden rounded-lg border border-white/25 bg-white shadow-xl select-none"
          >
            <canvas ref={canvasRef} className="block max-h-[420px] w-auto max-w-full" />

            {/* Shaded crop masks */}
            <div
              className="pointer-events-none absolute inset-x-0 top-0 bg-[#0d091d]/65"
              style={{ height: `${margins.top}%` }}
            />
            <div
              className="pointer-events-none absolute inset-x-0 bottom-0 bg-[#0d091d]/65"
              style={{ height: `${margins.bottom}%` }}
            />
            <div
              className="pointer-events-none absolute left-0 bg-[#0d091d]/65"
              style={{
                top: `${margins.top}%`,
                bottom: `${margins.bottom}%`,
                width: `${margins.left}%`,
              }}
            />
            <div
              className="pointer-events-none absolute right-0 bg-[#0d091d]/65"
              style={{
                top: `${margins.top}%`,
                bottom: `${margins.bottom}%`,
                width: `${margins.right}%`,
              }}
            />

            {/* Active crop frame + drag handles */}
            <div
              className="absolute border-2 border-[#f4a88e]"
              style={{
                top: `${margins.top}%`,
                right: `${margins.right}%`,
                bottom: `${margins.bottom}%`,
                left: `${margins.left}%`,
              }}
            >
              <button
                type="button"
                aria-label="Drag top crop boundary"
                onPointerDown={(e) => {
                  e.preventDefault();
                  setDragEdge('top');
                }}
                className="absolute -top-2 left-1/2 h-4 w-10 -translate-x-1/2 cursor-ns-resize rounded-full bg-[#f4a88e] shadow"
              />
              <button
                type="button"
                aria-label="Drag bottom crop boundary"
                onPointerDown={(e) => {
                  e.preventDefault();
                  setDragEdge('bottom');
                }}
                className="absolute -bottom-2 left-1/2 h-4 w-10 -translate-x-1/2 cursor-ns-resize rounded-full bg-[#f4a88e] shadow"
              />
              <button
                type="button"
                aria-label="Drag left crop boundary"
                onPointerDown={(e) => {
                  e.preventDefault();
                  setDragEdge('left');
                }}
                className="absolute top-1/2 -left-2 h-10 w-4 -translate-y-1/2 cursor-ew-resize rounded-full bg-[#b497ff] shadow"
              />
              <button
                type="button"
                aria-label="Drag right crop boundary"
                onPointerDown={(e) => {
                  e.preventDefault();
                  setDragEdge('right');
                }}
                className="absolute top-1/2 -right-2 h-10 w-4 -translate-y-1/2 cursor-ew-resize rounded-full bg-[#b497ff] shadow"
              />
            </div>
          </div>

          {totalPages > 1 && (
            <div className="mt-3 flex items-center gap-3 text-xs text-[#c8bfe6]">
              <button
                type="button"
                disabled={pageNum <= 1}
                onClick={() => setPageNum((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 font-medium text-white disabled:opacity-40"
              >
                Prev page
              </button>
              <span className="font-mono-num">
                Page {pageNum} of {totalPages}
              </span>
              <button
                type="button"
                disabled={pageNum >= totalPages}
                onClick={() => setPageNum((p) => Math.min(totalPages, p + 1))}
                className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 font-medium text-white disabled:opacity-40"
              >
                Next page
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-1">
          {(['top', 'right', 'bottom', 'left'] as const).map((side) => {
            const opposite =
              side === 'top'
                ? margins.bottom
                : side === 'bottom'
                ? margins.top
                : side === 'left'
                ? margins.right
                : margins.left;
            return (
              <label key={side} className="grid gap-1 text-xs font-semibold text-[#e6dfff]">
                <span className="capitalize">{side} margin (%)</span>
                <input
                  type="number"
                  min={0}
                  max={45}
                  value={margins[side]}
                  onChange={(e) =>
                    onChange({
                      ...margins,
                      [side]: clampMargin(Number(e.target.value), opposite),
                    })
                  }
                  className="font-mono-num rounded-xl border border-white/15 bg-[#1b1536] px-3 py-2 text-sm text-white focus:border-[#f4a88e] focus:outline-none"
                />
              </label>
            );
          })}
        </div>
      </div>
    </div>
  );
};
