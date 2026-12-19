import React, { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { BookMarked, Copy, StickyNote, Trash2 } from 'lucide-react';
import {
  HIGHLIGHT_COLORS,
  type Highlight,
  type HighlightColor,
  type InkPoint,
  type InkStroke,
  type NormalizedRect,
  type NoteColor,
  type PageNote,
  type ReaderTool,
} from '../types';
import { pdfjsLib } from '../utils/pdfUtils';
import { PageNoteCard } from './PageNoteCard';

interface PdfPageViewProps {
  pdf: PDFDocumentProxy;
  bookId: string;
  pageNumber: number;
  scale: number;
  warmPageFilter?: boolean;
  tool: ReaderTool;
  activeHighlightColor: HighlightColor;
  activeNoteColor: NoteColor;
  activeInkColor: string;
  highlights: Highlight[];
  notes: PageNote[];
  strokes: InkStroke[];
  focusedNoteId?: string | null;
  onAddHighlight: (highlight: Highlight) => void;
  onUpdateHighlight: (highlight: Highlight) => void;
  onDeleteHighlight: (id: string) => void;
  onAddNote: (note: PageNote) => void;
  onUpdateNote: (note: PageNote) => void;
  onDeleteNote: (id: string) => void;
  onAddStroke: (stroke: InkStroke) => void;
  onDeleteStroke: (id: string) => void;
  onCreateQuoteFromSelection: (text: string, pageNumber: number, highlightId?: string) => void;
}

interface SelectionPopoverState {
  text: string;
  rects: NormalizedRect[];
  anchorX: number; // 0..1
  anchorY: number; // 0..1
}

export const PdfPageView: React.FC<PdfPageViewProps> = ({
  pdf,
  bookId,
  pageNumber,
  scale,
  warmPageFilter = false,
  tool,
  activeHighlightColor,
  activeNoteColor,
  activeInkColor,
  highlights,
  notes,
  strokes,
  focusedNoteId,
  onAddHighlight,
  onUpdateHighlight,
  onDeleteHighlight,
  onAddNote,
  onUpdateNote,
  onDeleteNote,
  onAddStroke,
  onDeleteStroke,
  onCreateQuoteFromSelection,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textLayerRef = useRef<HTMLDivElement>(null);

  const [dimensions, setDimensions] = useState<{ width: number; height: number }>({
    width: Math.round(612 * scale),
    height: Math.round(792 * scale),
  });
  const [selectionPopover, setSelectionPopover] = useState<SelectionPopoverState | null>(null);
  const [selectedHighlightId, setSelectedHighlightId] = useState<string | null>(null);
  const [draftPoints, setDraftPoints] = useState<InkPoint[] | null>(null);

  const isDrawingRef = useRef(false);
  const draftPointsRef = useRef<InkPoint[]>([]);

  // Render PDF page canvas + text layer
  useEffect(() => {
    let cancelled = false;
    let renderTask: { cancel: () => void; promise: Promise<void> } | null = null;
    let textLayerInstance: { cancel?: () => void; render: () => Promise<void> } | null = null;

    async function renderPage() {
      try {
        const page = await pdf.getPage(pageNumber);
        if (cancelled) return;

        const viewport = page.getViewport({ scale });
        const dpr = Math.min(window.devicePixelRatio || 1, 2.5);

        setDimensions({
          width: Math.round(viewport.width),
          height: Math.round(viewport.height),
        });

        const canvas = canvasRef.current;
        if (!canvas || cancelled) return;

        canvas.width = Math.round(viewport.width * dpr);
        canvas.height = Math.round(viewport.height * dpr);
        canvas.style.width = `${Math.round(viewport.width)}px`;
        canvas.style.height = `${Math.round(viewport.height)}px`;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, viewport.width, viewport.height);

        renderTask = page.render({ canvasContext: ctx, viewport });
        await renderTask.promise;
        if (cancelled) return;

        // Render selectable text layer
        const textLayerDiv = textLayerRef.current;
        if (textLayerDiv) {
          textLayerDiv.innerHTML = '';
          textLayerDiv.style.setProperty('--scale-factor', String(viewport.scale));
          textLayerDiv.style.setProperty('--total-scale-factor', String(viewport.scale));
          const textContent = await page.getTextContent();
          if (cancelled) return;

          textLayerInstance = new pdfjsLib.TextLayer({
            textContentSource: textContent,
            container: textLayerDiv,
            viewport,
          });
          await textLayerInstance.render();
        }
      } catch (err) {
        if ((err as { name?: string })?.name !== 'RenderingCancelledException') {
          console.error('Erro ao renderizar página PDF:', err);
        }
      }
    }

    renderPage();

    return () => {
      cancelled = true;
      try {
        renderTask?.cancel();
        textLayerInstance?.cancel?.();
      } catch {
        // ignore cancel errors
      }
    };
  }, [pdf, pageNumber, scale]);

  // Clear popovers on tool change
  useEffect(() => {
    setSelectionPopover(null);
    setSelectedHighlightId(null);
  }, [tool, pageNumber]);

  const handleTextMouseUp = () => {
    if (tool !== 'select' && tool !== 'highlight') return;

    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
      setSelectionPopover(null);
      return;
    }

    const text = selection.toString().replace(/\s+/g, ' ').trim();
    if (!text) {
      setSelectionPopover(null);
      return;
    }

    const range = selection.getRangeAt(0);
    const textLayer = textLayerRef.current;
    const container = containerRef.current;
    if (!textLayer || !container || !textLayer.contains(range.commonAncestorContainer)) {
      return;
    }

    const containerRect = container.getBoundingClientRect();
    if (containerRect.width === 0 || containerRect.height === 0) return;

    const rawRects = Array.from(range.getClientRects()).filter(
      (r) => r.width > 1.5 && r.height > 1.5
    );
    if (rawRects.length === 0) return;

    const rects: NormalizedRect[] = rawRects.map((r) => ({
      x: Math.max(0, (r.left - containerRect.left) / containerRect.width),
      y: Math.max(0, (r.top - containerRect.top) / containerRect.height),
      width: Math.min(1, r.width / containerRect.width),
      height: Math.min(1, r.height / containerRect.height),
    }));

    // In Quick Highlight mode: highlight immediately with 0 extra clicks!
    if (tool === 'highlight') {
      const highlight: Highlight = {
        id: crypto.randomUUID(),
        bookId,
        pageNumber,
        color: activeHighlightColor,
        text,
        rects,
        createdAt: Date.now(),
      };
      onAddHighlight(highlight);
      selection.removeAllRanges();
      setSelectionPopover(null);
      return;
    }

    // In Select mode: show floating action toolbar above selection
    const firstRect = rects[0];
    setSelectionPopover({
      text,
      rects,
      anchorX: Math.min(0.82, Math.max(0.18, firstRect.x + firstRect.width / 2)),
      anchorY: Math.max(0.06, firstRect.y),
    });
  };

  const applyHighlightFromPopover = (color: HighlightColor) => {
    if (!selectionPopover) return;
    const highlight: Highlight = {
      id: crypto.randomUUID(),
      bookId,
      pageNumber,
      color,
      text: selectionPopover.text,
      rects: selectionPopover.rects,
      createdAt: Date.now(),
    };
    onAddHighlight(highlight);
    window.getSelection()?.removeAllRanges();
    setSelectionPopover(null);
  };

  const createNoteFromSelection = () => {
    if (!selectionPopover) return;
    const now = Date.now();
    const first = selectionPopover.rects[0];
    const newNote: PageNote = {
      id: crypto.randomUUID(),
      bookId,
      pageNumber,
      x: Math.min(0.65, Math.max(0.04, first.x)),
      y: Math.min(0.72, Math.max(0.04, first.y + first.height + 0.015)),
      width: 0.32,
      height: 0.22,
      title: `Nota — p. ${pageNumber}`,
      content: `"${selectionPopover.text}"\n\n`,
      color: activeNoteColor,
      minimized: false,
      createdAt: now,
      updatedAt: now,
    };
    onAddNote(newNote);
    window.getSelection()?.removeAllRanges();
    setSelectionPopover(null);
  };

  // Listen for mouseup, touchend, and debounced selectionchange so touch selection works on mobile
  useEffect(() => {
    if (tool !== 'select' && tool !== 'highlight') return;
    let selectionTimer: number | null = null;
    const onPointerEnd = () => {
      if (selectionTimer) window.clearTimeout(selectionTimer);
      selectionTimer = window.setTimeout(() => {
        handleTextMouseUp();
      }, 60);
    };
    const onSelectionChange = () => {
      if (selectionTimer) window.clearTimeout(selectionTimer);
      selectionTimer = window.setTimeout(() => {
        const sel = window.getSelection();
        if (sel && !sel.isCollapsed) {
          handleTextMouseUp();
        }
      }, 260);
    };
    window.addEventListener('mouseup', onPointerEnd);
    window.addEventListener('touchend', onPointerEnd, { passive: true });
    document.addEventListener('selectionchange', onSelectionChange);
    return () => {
      if (selectionTimer) window.clearTimeout(selectionTimer);
      window.removeEventListener('mouseup', onPointerEnd);
      window.removeEventListener('touchend', onPointerEnd);
      document.removeEventListener('selectionchange', onSelectionChange);
    };
  });

  const handlePageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (tool === 'select' && containerRef.current) {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed) {
        const rect = containerRef.current.getBoundingClientRect();
        const relX = (e.clientX - rect.left) / rect.width;
        const relY = (e.clientY - rect.top) / rect.height;
        const hit = highlights.find((h) =>
          h.rects.some(
            (r) =>
              relX >= r.x &&
              relX <= r.x + r.width &&
              relY >= r.y &&
              relY <= r.y + r.height
          )
        );
        setSelectedHighlightId(hit ? (hit.id === selectedHighlightId ? null : hit.id) : null);
      }
      return;
    }

    setSelectedHighlightId(null);

    if (tool === 'note' && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const relX = (e.clientX - rect.left) / rect.width;
      const relY = (e.clientY - rect.top) / rect.height;
      const now = Date.now();
      const newNote: PageNote = {
        id: crypto.randomUUID(),
        bookId,
        pageNumber,
        x: Math.min(0.66, Math.max(0.03, relX - 0.14)),
        y: Math.min(0.74, Math.max(0.03, relY - 0.03)),
        width: 0.3,
        height: 0.2,
        title: `Anotação p. ${pageNumber}`,
        content: '',
        color: activeNoteColor,
        minimized: false,
        createdAt: now,
        updatedAt: now,
      };
      onAddNote(newNote);
    }
  };

  // Freehand Pen / Marker drawing handlers
  const handleInkPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (tool !== 'pen' && tool !== 'marker') return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    const pt = {
      x: (e.clientX - rect.left) / rect.width,
      y: (e.clientY - rect.top) / rect.height,
    };
    isDrawingRef.current = true;
    draftPointsRef.current = [pt];
    setDraftPoints([pt]);
  };

  const handleInkPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!isDrawingRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const pt = {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
    const prev = draftPointsRef.current[draftPointsRef.current.length - 1];
    if (prev && Math.hypot(pt.x - prev.x, pt.y - prev.y) < 0.002) return;
    draftPointsRef.current = [...draftPointsRef.current, pt];
    setDraftPoints(draftPointsRef.current);
  };

  const handleInkPointerUp = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    const pts = draftPointsRef.current;
    setDraftPoints(null);
    draftPointsRef.current = [];
    if (pts.length < 2) return;

    const stroke: InkStroke = {
      id: crypto.randomUUID(),
      bookId,
      pageNumber,
      tool: tool === 'marker' ? 'marker' : 'pen',
      color: tool === 'marker' ? HIGHLIGHT_COLORS[activeHighlightColor].swatch : activeInkColor,
      width: tool === 'marker' ? 14 : 2.5,
      points: pts,
      createdAt: Date.now(),
    };
    onAddStroke(stroke);
  };

  const pointsToSvgPath = (pts: InkPoint[]) => {
    if (pts.length === 0) return '';
    return pts
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${(p.x * 1000).toFixed(1)} ${(p.y * 1000).toFixed(1)}`)
      .join(' ');
  };

  const selectedHighlight = highlights.find((h) => h.id === selectedHighlightId) ?? null;

  return (
    <div
      ref={containerRef}
      style={{ width: dimensions.width, height: dimensions.height }}
      onClick={handlePageClick}
      className={`relative mx-auto bg-white shadow-[0_8px_30px_rgb(0,0,0,0.12)] rounded-xs ${
        tool === 'select' || tool === 'highlight' ? 'select-text' : 'select-none'
      } ${tool === 'note' ? 'cursor-crosshair' : ''}`}
    >
      {/* Layer 0: Crisp PDF Canvas */}
      <canvas ref={canvasRef} className="block rounded-xs pointer-events-none" />

      {/* Optional Warm Yellow Reading Filter over PDF Page */}
      {warmPageFilter && (
        <div
          aria-hidden="true"
          className="absolute inset-0 z-[1] rounded-xs pointer-events-none mix-blend-multiply transition-opacity"
          style={{ backgroundColor: 'rgba(251, 224, 130, 0.38)' }}
        />
      )}

      {/* Layer 1: Saved Highlights — mix-blend-multiply on container blends directly with PDF canvas so black text stays 100% crisp */}
      <div className="absolute inset-0 z-[1] pointer-events-none mix-blend-multiply">
        {highlights.map((h) => {
          const c = HIGHLIGHT_COLORS[h.color] ?? HIGHLIGHT_COLORS.yellow;
          return (
            <React.Fragment key={h.id}>
              {h.rects.map((r, idx) => (
                <div
                  key={`${h.id}-${idx}`}
                  style={{
                    left: `${r.x * 100}%`,
                    top: `${r.y * 100}%`,
                    width: `${r.width * 100}%`,
                    height: `${r.height * 100}%`,
                    backgroundColor: c.bg,
                  }}
                  className={`absolute rounded-[2px] transition-opacity ${
                    selectedHighlightId === h.id ? 'ring-1 ring-stone-900' : ''
                  }`}
                />
              ))}
            </React.Fragment>
          );
        })}
      </div>

      {/* Layer 2: PDF.js Selectable Text Layer */}
      <div
        ref={textLayerRef}
        className={`pdf-text-layer ${
          tool === 'select' || tool === 'highlight' ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
      />

      {/* Layer 3: Freehand Tablet Ink / Marker Layer */}
      <svg
        viewBox="0 0 1000 1000"
        preserveAspectRatio="none"
        onPointerDown={handleInkPointerDown}
        onPointerMove={handleInkPointerMove}
        onPointerUp={handleInkPointerUp}
        className={`absolute inset-0 w-full h-full z-[3] touch-none mix-blend-multiply ${
          tool === 'pen' || tool === 'marker'
            ? 'pointer-events-auto cursor-crosshair'
            : tool === 'eraser'
              ? 'pointer-events-auto cursor-cell'
              : 'pointer-events-none'
        }`}
      >
        {strokes.map((s) => (
          <path
            key={s.id}
            d={pointsToSvgPath(s.points)}
            fill="none"
            stroke={s.color}
            strokeWidth={s.width}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity={s.tool === 'marker' ? 0.36 : 0.9}
            onClick={(e) => {
              if (tool === 'eraser') {
                e.stopPropagation();
                onDeleteStroke(s.id);
              }
            }}
            className={tool === 'eraser' ? 'cursor-pointer hover:stroke-rose-500' : ''}
          />
        ))}

        {draftPoints && draftPoints.length > 1 && (
          <path
            d={pointsToSvgPath(draftPoints)}
            fill="none"
            stroke={
              tool === 'marker' ? HIGHLIGHT_COLORS[activeHighlightColor].swatch : activeInkColor
            }
            strokeWidth={tool === 'marker' ? 14 : 2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity={tool === 'marker' ? 0.36 : 0.9}
          />
        )}
      </svg>

      {/* Layer 4: Draggable & Resizable On-Page Annotation Blocks */}
      {notes.map((note) => (
        <PageNoteCard
          key={note.id}
          note={note}
          pageWidth={dimensions.width}
          pageHeight={dimensions.height}
          isFocused={focusedNoteId === note.id}
          onUpdate={onUpdateNote}
          onDelete={onDeleteNote}
        />
      ))}

      {/* Floating Text Selection Popover (fixed bottom pill on mobile, anchored above text on desktop) */}
      {selectionPopover && (
        <div
          style={{
            ['--anchor-x' as string]: `${selectionPopover.anchorX * 100}%`,
            ['--anchor-y' as string]: `${selectionPopover.anchorY * 100}%`,
          }}
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => e.stopPropagation()}
          className="fixed bottom-20 left-1/2 -translate-x-1/2 z-40 max-w-[calc(100vw-1.5rem)] md:absolute md:bottom-auto md:left-[var(--anchor-x)] md:top-[var(--anchor-y)] md:-translate-y-[115%] bg-stone-900 text-stone-100 rounded-2xl md:rounded-xl shadow-2xl px-3 py-2 md:px-2.5 md:py-1.5 flex items-center gap-2 border border-stone-700"
        >
          <div className="flex items-center gap-1.5 md:gap-1 pr-2 border-r border-stone-700">
            {(Object.keys(HIGHLIGHT_COLORS) as HighlightColor[]).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => applyHighlightFromPopover(c)}
                title={`Grifar em ${HIGHLIGHT_COLORS[c].label}`}
                className="w-6 h-6 md:w-4 md:h-4 rounded-full hover:scale-125 active:scale-110 transition-transform cursor-pointer border border-white/30"
                style={{ backgroundColor: HIGHLIGHT_COLORS[c].swatch }}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              onCreateQuoteFromSelection(selectionPopover.text, pageNumber);
              window.getSelection()?.removeAllRanges();
              setSelectionPopover(null);
            }}
            className="inline-flex items-center gap-1 text-xs font-medium text-amber-300 hover:text-amber-200 px-2 py-1 md:px-1.5 md:py-0.5 rounded-lg md:rounded hover:bg-white/10 cursor-pointer whitespace-nowrap"
          >
            <BookMarked className="w-3.5 h-3.5" />
            Fichar
          </button>

          <button
            type="button"
            onClick={createNoteFromSelection}
            className="inline-flex items-center gap-1 text-xs font-medium text-sky-300 hover:text-sky-200 px-2 py-1 md:px-1.5 md:py-0.5 rounded-lg md:rounded hover:bg-white/10 cursor-pointer whitespace-nowrap"
          >
            <StickyNote className="w-3.5 h-3.5" />
            Nota
          </button>

          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(selectionPopover.text);
              setSelectionPopover(null);
            }}
            title="Copiar texto"
            className="p-1.5 md:p-1 text-stone-300 hover:text-white rounded hover:bg-white/10 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Floating Selected Highlight Popover */}
      {selectedHighlight && selectedHighlight.rects[0] && (
        <div
          style={{
            ['--hl-x' as string]: `${Math.min(0.82, Math.max(0.18, selectedHighlight.rects[0].x + selectedHighlight.rects[0].width / 2)) * 100}%`,
            ['--hl-y' as string]: `${Math.max(0.06, selectedHighlight.rects[0].y) * 100}%`,
          }}
          onClick={(e) => e.stopPropagation()}
          className="fixed bottom-20 left-1/2 -translate-x-1/2 z-40 max-w-[calc(100vw-1.5rem)] md:absolute md:bottom-auto md:left-[var(--hl-x)] md:top-[var(--hl-y)] md:-translate-y-[115%] bg-stone-900 text-stone-100 rounded-2xl md:rounded-xl shadow-2xl px-3 py-2 md:px-2.5 md:py-1.5 flex items-center gap-2 border border-stone-700"
        >
          <div className="flex items-center gap-1.5 md:gap-1 pr-2 border-r border-stone-700">
            {(Object.keys(HIGHLIGHT_COLORS) as HighlightColor[]).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => {
                  onUpdateHighlight({ ...selectedHighlight, color: c });
                  setSelectedHighlightId(null);
                }}
                className={`w-6 h-6 md:w-4 md:h-4 rounded-full hover:scale-125 transition-transform cursor-pointer border ${
                  selectedHighlight.color === c ? 'border-white scale-110' : 'border-white/25'
                }`}
                style={{ backgroundColor: HIGHLIGHT_COLORS[c].swatch }}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              onCreateQuoteFromSelection(selectedHighlight.text, pageNumber, selectedHighlight.id);
              setSelectedHighlightId(null);
            }}
            className="inline-flex items-center gap-1 text-xs font-medium text-amber-300 hover:text-amber-200 px-2 py-1 md:px-1.5 md:py-0.5 rounded-lg md:rounded hover:bg-white/10 cursor-pointer whitespace-nowrap"
          >
            <BookMarked className="w-3.5 h-3.5" />
            Fichar
          </button>

          <button
            type="button"
            onClick={() => {
              onDeleteHighlight(selectedHighlight.id);
              setSelectedHighlightId(null);
            }}
            title="Remover grifo"
            className="p-1.5 md:p-1 text-rose-400 hover:text-rose-300 rounded hover:bg-white/10 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Subtle Page Number Footer */}
      <div className="absolute -bottom-6 left-1/2 -translate-x-1/2 text-[11px] font-medium text-stone-400 pointer-events-none">
        Página {pageNumber}
      </div>
    </div>
  );
};
