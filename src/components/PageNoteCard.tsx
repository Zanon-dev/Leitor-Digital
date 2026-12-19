import React, { useEffect, useRef, useState } from 'react';
import { GripHorizontal, Maximize2, Minimize2, StickyNote, Trash2 } from 'lucide-react';
import { NOTE_COLORS, type NoteColor, type PageNote } from '../types';

interface PageNoteCardProps {
  note: PageNote;
  pageWidth: number;
  pageHeight: number;
  isFocused?: boolean;
  onUpdate: (updated: PageNote) => void;
  onDelete: (id: string) => void;
}

export const PageNoteCard: React.FC<PageNoteCardProps> = ({
  note,
  pageWidth,
  pageHeight,
  isFocused,
  onUpdate,
  onDelete,
}) => {
  const [title, setTitle] = useState(note.title);
  const [content, setContent] = useState(note.content);
  const [localRect, setLocalRect] = useState({
    x: note.x,
    y: note.y,
    width: note.width,
    height: note.height,
  });

  const dragStateRef = useRef<{
    mode: 'drag' | 'resize';
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
  } | null>(null);

  // Sync external updates (e.g. from sidebar)
  useEffect(() => {
    setTitle(note.title);
    setContent(note.content);
    setLocalRect({ x: note.x, y: note.y, width: note.width, height: note.height });
  }, [note.id, note.x, note.y, note.width, note.height, note.title, note.content]);

  const theme = NOTE_COLORS[note.color] ?? NOTE_COLORS.amber;

  const commitText = (nextTitle: string, nextContent: string) => {
    if (nextTitle !== note.title || nextContent !== note.content) {
      onUpdate({
        ...note,
        title: nextTitle,
        content: nextContent,
        updatedAt: Date.now(),
      });
    }
  };

  const startPointerAction = (mode: 'drag' | 'resize', e: React.PointerEvent) => {
    e.stopPropagation();
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragStateRef.current = {
      mode,
      startX: e.clientX,
      startY: e.clientY,
      origX: localRect.x,
      origY: localRect.y,
      origW: localRect.width,
      origH: localRect.height,
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const state = dragStateRef.current;
    if (!state || pageWidth <= 0 || pageHeight <= 0) return;
    e.stopPropagation();

    const dx = (e.clientX - state.startX) / pageWidth;
    const dy = (e.clientY - state.startY) / pageHeight;

    if (state.mode === 'drag') {
      const nextX = Math.max(0.01, Math.min(0.94, state.origX + dx));
      const nextY = Math.max(0.01, Math.min(0.94, state.origY + dy));
      setLocalRect((prev) => ({ ...prev, x: nextX, y: nextY }));
    } else {
      const nextW = Math.max(0.18, Math.min(0.85, state.origW + dx));
      const nextH = Math.max(0.12, Math.min(0.75, state.origH + dy));
      setLocalRect((prev) => ({ ...prev, width: nextW, height: nextH }));
    }
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    const state = dragStateRef.current;
    if (!state) return;
    e.stopPropagation();
    dragStateRef.current = null;
    onUpdate({
      ...note,
      ...localRect,
      updatedAt: Date.now(),
    });
  };

  if (note.minimized) {
    return (
      <div
        style={{
          left: `${localRect.x * 100}%`,
          top: `${localRect.y * 100}%`,
          backgroundColor: theme.headerBg,
          borderColor: theme.border,
        }}
        onPointerDown={(e) => startPointerAction('drag', e)}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onClick={(e) => e.stopPropagation()}
        className={`absolute z-20 flex items-center gap-1.5 pl-2 pr-1.5 py-1 rounded-full border shadow-md cursor-grab active:cursor-grabbing select-none touch-none transition-shadow ${
          isFocused ? 'ring-2 ring-stone-900' : ''
        }`}
        title={note.title || 'Bloco de anotação'}
      >
        <StickyNote className="w-3.5 h-3.5 shrink-0" style={{ color: theme.pin }} />
        <span className="text-[11px] font-medium text-stone-800 max-w-[110px] truncate">
          {note.title || 'Nota'}
        </span>
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onUpdate({ ...note, minimized: false, updatedAt: Date.now() });
          }}
          className="p-0.5 rounded-full hover:bg-black/10 text-stone-700 cursor-pointer"
          title="Expandir bloco"
        >
          <Maximize2 className="w-3 h-3" />
        </button>
      </div>
    );
  }

  return (
    <div
      style={{
        left: `${localRect.x * 100}%`,
        top: `${localRect.y * 100}%`,
        width: `${localRect.width * 100}%`,
        height: `${localRect.height * 100}%`,
        minWidth: Math.min(185, Math.max(145, Math.round(pageWidth * 0.62))),
        minHeight: 120,
        backgroundColor: theme.cardBg,
        borderColor: theme.border,
      }}
      onClick={(e) => e.stopPropagation()}
      className={`absolute z-20 rounded-xl border shadow-lg flex flex-col overflow-hidden transition-shadow ${
        isFocused ? 'ring-2 ring-stone-900 shadow-xl' : ''
      }`}
    >
      {/* Draggable Header Bar */}
      <div
        style={{ backgroundColor: theme.headerBg, borderColor: theme.border }}
        onPointerDown={(e) => startPointerAction('drag', e)}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        className="flex items-center justify-between gap-1 px-2 py-1.5 border-b cursor-grab active:cursor-grabbing select-none touch-none shrink-0"
      >
        <div className="flex items-center gap-1 min-w-0 flex-1">
          <GripHorizontal className="w-3.5 h-3.5 text-stone-500 shrink-0" />
          <input
            type="text"
            value={title}
            onPointerDown={(e) => e.stopPropagation()}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={() => commitText(title, content)}
            placeholder="Título da nota..."
            className="bg-transparent text-xs font-semibold text-stone-800 placeholder:text-stone-500/70 focus:outline-none w-full min-w-0"
          />
        </div>

        <div
          className="flex items-center gap-0.5 shrink-0"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => onUpdate({ ...note, minimized: true, updatedAt: Date.now() })}
            className="p-1 rounded hover:bg-black/10 text-stone-600 cursor-pointer"
            title="Minimizar para marcador"
          >
            <Minimize2 className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => onDelete(note.id)}
            className="p-1 rounded hover:bg-rose-500/20 text-stone-600 hover:text-rose-700 cursor-pointer"
            title="Excluir bloco"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Note Body */}
      <textarea
        value={content}
        onChange={(e) => setContent(e.target.value)}
        onBlur={() => commitText(title, content)}
        placeholder="Escreva suas anotações nesta página..."
        className="flex-1 w-full p-2.5 pb-1 bg-transparent text-xs leading-relaxed text-stone-800 placeholder:text-stone-500/70 resize-none focus:outline-none"
      />

      {/* Footer with color swatches + resize handle */}
      <div className="flex items-center justify-between px-2.5 py-1.5 shrink-0">
        <div
          className="flex items-center gap-1.5"
          onPointerDown={(e) => e.stopPropagation()}
        >
          {(Object.keys(NOTE_COLORS) as NoteColor[]).map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => onUpdate({ ...note, color: c, updatedAt: Date.now() })}
              title={NOTE_COLORS[c].label}
              className={`w-4 h-4 md:w-3 md:h-3 rounded-full border cursor-pointer transition-transform ${
                note.color === c ? 'scale-125 border-stone-800' : 'border-black/20 hover:scale-110'
              }`}
              style={{ backgroundColor: NOTE_COLORS[c].swatch }}
            />
          ))}
        </div>

        {/* Resize Handle */}
        <div
          onPointerDown={(e) => startPointerAction('resize', e)}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          title="Arraste para redimensionar"
          className="w-6 h-6 md:w-4 md:h-4 cursor-nwse-resize touch-none flex items-end justify-end"
        >
          <svg className="w-2.5 h-2.5 text-stone-500/70" viewBox="0 0 10 10">
            <path d="M9 1L1 9M9 5L5 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        </div>
      </div>
    </div>
  );
};
