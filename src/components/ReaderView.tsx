import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  ArrowLeft,
  BookMarked,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Eraser,
  Highlighter,
  Lamp,
  Maximize,
  Minimize,
  Moon,
  MousePointer2,
  PanelRightClose,
  PanelRightOpen,
  PenTool,
  Pencil,
  Plus,
  ScrollText,
  SlidersHorizontal,
  StickyNote,
  Sun,
  Target,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  HIGHLIGHT_COLORS,
  NOTE_COLORS,
  QUOTE_CATEGORIES,
  type Book,
  type DailyReadingLog,
  type Highlight,
  type HighlightColor,
  type InkStroke,
  type NoteColor,
  type PageNote,
  type QuoteCard,
  type ReaderTheme,
  type ReaderTool,
  type ReadingGoals,
} from '../types';
import {
  deleteHighlight,
  deleteNote,
  deleteQuote,
  deleteStroke,
  getBookFile,
  getHighlightsByBook,
  getNotesByBook,
  getQuotesByBook,
  getStrokesByBook,
  recordReadingActivity,
  saveHighlight,
  saveLocalBookFile,
  saveNote,
  saveQuote,
  saveStroke,
  updateBook,
} from '../db/database';
import { pdfjsLib } from '../utils/pdfUtils';
import {
  downloadTextFile,
  exportBookStudyToMarkdown,
  formatAbntQuote,
} from '../utils/exportUtils';
import { PdfPageView } from './PdfPageView';
import { QuoteModal } from './QuoteModal';

interface ReaderViewProps {
  book: Book;
  initialPage?: number;
  readingGoals?: ReadingGoals;
  todayLog?: DailyReadingLog | null;
  onReadingActivity?: (log: DailyReadingLog) => void;
  onBack: () => void;
  onBookUpdated: (book: Book) => void;
  onDataChanged: () => void;
}

type DrawerTab = 'highlights' | 'notes' | 'quotes';
type ViewMode = 'single' | 'scroll';

const INK_COLORS = [
  { label: 'Preto', hex: '#1c1917' },
  { label: 'Azul', hex: '#1d4ed8' },
  { label: 'Vermelho', hex: '#dc2626' },
  { label: 'Verde', hex: '#15803d' },
];

const THEME_STYLES: Record<
  ReaderTheme,
  { canvasBg: string; topBar: string; drawer: string; text: string; muted: string; border: string }
> = {
  paper: {
    canvasBg: 'bg-[#ede7da]',
    topBar: 'bg-[#f6f2e9]/95 text-stone-800 border-stone-300/70',
    drawer: 'bg-[#faf7f0] text-stone-800 border-stone-200',
    text: 'text-stone-900',
    muted: 'text-stone-500',
    border: 'border-stone-200',
  },
  light: {
    canvasBg: 'bg-stone-100',
    topBar: 'bg-white/95 text-stone-800 border-stone-200',
    drawer: 'bg-white text-stone-800 border-stone-200',
    text: 'text-stone-900',
    muted: 'text-stone-500',
    border: 'border-stone-200',
  },
  dark: {
    canvasBg: 'bg-[#18181b]',
    topBar: 'bg-[#222226]/95 text-stone-100 border-stone-700/80',
    drawer: 'bg-[#222226] text-stone-100 border-stone-700/80',
    text: 'text-stone-100',
    muted: 'text-stone-400',
    border: 'border-stone-700/80',
  },
};

export const ReaderView: React.FC<ReaderViewProps> = ({
  book,
  initialPage,
  readingGoals,
  todayLog,
  onReadingActivity,
  onBack,
  onBookUpdated,
  onDataChanged,
}) => {
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isMissingLocalPdf, setIsMissingLocalPdf] = useState(false);
  const relinkInputRef = useRef<HTMLInputElement>(null);
  const [currentPage, setCurrentPage] = useState<number>(initialPage ?? book.currentPage ?? 1);
  const [pageInput, setPageInput] = useState<string>(String(initialPage ?? book.currentPage ?? 1));
  const [scale, setScale] = useState<number>(1.25);
  const [theme, setTheme] = useState<ReaderTheme>('paper');
  const [viewMode, setViewMode] = useState<ViewMode>('single');
  const [warmPageFilter, setWarmPageFilter] = useState<boolean>(() => {
    try {
      return localStorage.getItem('folio-warm-page-filter') === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('folio-warm-page-filter', String(warmPageFilter));
    } catch {
      // ignore storage errors
    }
  }, [warmPageFilter]);

  // Tablet tool state
  const [tool, setTool] = useState<ReaderTool>('select');
  const [activeHighlightColor, setActiveHighlightColor] = useState<HighlightColor>('yellow');
  const [activeNoteColor, setActiveNoteColor] = useState<NoteColor>('amber');
  const [activeInkColor, setActiveInkColor] = useState<string>('#1d4ed8');

  // Book annotations
  const [highlights, setHighlights] = useState<Highlight[]>([]);
  const [notes, setNotes] = useState<PageNote[]>([]);
  const [strokes, setStrokes] = useState<InkStroke[]>([]);
  const [quotes, setQuotes] = useState<QuoteCard[]>([]);

  // UI state
  const [drawerOpen, setDrawerOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [mobileToolsOpen, setMobileToolsOpen] = useState(false);
  const [mobileOptionsOpen, setMobileOptionsOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() =>
    typeof document !== 'undefined' ? Boolean(document.fullscreenElement) : false
  );
  const basePageWidthRef = useRef<number>(612);
  const touchStartRef = useRef<{ x: number; y: number; time: number } | null>(null);

  const fitToWidth = useCallback(() => {
    if (typeof window === 'undefined') return;
    const containerW = scrollContainerRef.current?.clientWidth || window.innerWidth;
    const horizontalPadding = window.innerWidth < 768 ? 16 : 96;
    const available = Math.max(260, containerW - horizontalPadding);
    const nextScale = Math.max(0.45, Math.min(2.0, +(available / basePageWidthRef.current).toFixed(2)));
    setScale(nextScale);
  }, []);

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch (err) {
      console.error('Erro ao alternar tela cheia:', err);
    }
  };
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('quotes');
  const [focusedNoteId, setFocusedNoteId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [quoteModalState, setQuoteModalState] = useState<{
    open: boolean;
    initialText?: string;
    pageNumber: number;
    highlightId?: string;
    existing?: QuoteCard | null;
    justSavedFromHighlight?: boolean;
  }>({ open: false, pageNumber: 1 });

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const pageRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const visitedPagesRef = useRef<Set<number>>(new Set([initialPage ?? book.currentPage ?? 1]));
  const finishedAtRef = useRef<number | undefined>(book.finishedAt);
  const onReadingActivityRef = useRef(onReadingActivity);
  onReadingActivityRef.current = onReadingActivity;

  // Load PDF binary + all local annotations from IndexedDB
  useEffect(() => {
    let active = true;
    let loadedPdf: PDFDocumentProxy | null = null;

    async function load() {
      try {
        setLoadError(null);
        setIsMissingLocalPdf(false);
        const [buffer, hl, nt, st, qt] = await Promise.all([
          getBookFile(book.id),
          getHighlightsByBook(book.id),
          getNotesByBook(book.id),
          getStrokesByBook(book.id),
          getQuotesByBook(book.id),
        ]);

        if (!active) return;
        setHighlights(hl);
        setNotes(nt);
        setStrokes(st);
        setQuotes(qt);

        if (!buffer) {
          setIsMissingLocalPdf(true);
          setLoadError(
            'O arquivo PDF deste livro não está salvo na nuvem nem neste dispositivo.'
          );
          return;
        }

        const task = pdfjsLib.getDocument({ data: buffer.slice(0) });
        loadedPdf = await task.promise;
        if (!active) {
          await loadedPdf.destroy();
          return;
        }
        setPdf(loadedPdf);
        // Auto fit-to-width on mobile viewports so the PDF page fits cleanly without horizontal overflow
        try {
          const firstPage = await loadedPdf.getPage(Math.min(loadedPdf.numPages, initialPage ?? book.currentPage ?? 1));
          const vp = firstPage.getViewport({ scale: 1 });
          basePageWidthRef.current = vp.width || 612;
          if (active && typeof window !== 'undefined' && window.innerWidth < 768) {
            const available = Math.max(280, window.innerWidth - 16);
            setScale(Math.max(0.45, Math.min(1.25, +(available / basePageWidthRef.current).toFixed(2))));
          }
        } catch {
          // ignore viewport inspection error
        }
      } catch (err) {
        console.error(err);
        if (active) setLoadError('Não foi possível abrir este arquivo PDF.');
      }
    }

    load();
    return () => {
      active = false;
      loadedPdf?.destroy();
    };
  }, [book.id]);

  const totalPages = pdf?.numPages ?? book.totalPages ?? 1;

  // Persist current page to IndexedDB + record unique page reads for daily goal
  useEffect(() => {
    setPageInput(String(currentPage));
    const isNowFinished = totalPages > 0 && currentPage >= totalPages;
    if (isNowFinished && !finishedAtRef.current) {
      finishedAtRef.current = Date.now();
    }
    const updated: Book = {
      ...book,
      currentPage,
      lastOpenedAt: Date.now(),
      finishedAt: finishedAtRef.current,
    };
    updateBook(updated);
    onBookUpdated(updated);

    if (!visitedPagesRef.current.has(currentPage)) {
      visitedPagesRef.current.add(currentPage);
      if (readingGoals?.enabled !== false) {
        recordReadingActivity({ pagesDelta: 1, bookId: book.id }).then((log) => {
          onReadingActivityRef.current?.(log);
        });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPage, totalPages, readingGoals?.enabled]);

  // Track active reading time (every 15 seconds while tab is visible)
  useEffect(() => {
    if (readingGoals?.enabled === false) return;
    const INTERVAL_SECONDS = 15;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        recordReadingActivity({ secondsDelta: INTERVAL_SECONDS, bookId: book.id }).then((log) => {
          onReadingActivityRef.current?.(log);
        });
      }
    }, INTERVAL_SECONDS * 1000);
    return () => window.clearInterval(timer);
  }, [book.id, readingGoals?.enabled]);

  const goToPage = useCallback(
    (page: number) => {
      const clamped = Math.max(1, Math.min(totalPages, page));
      setCurrentPage(clamped);
      if (viewMode === 'scroll') {
        const el = pageRefs.current.get(clamped);
        el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else {
        scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [totalPages, viewMode]
  );

  // Keyboard navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || quoteModalState.open) return;

      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        goToPage(currentPage + 1);
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        goToPage(currentPage - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentPage, goToPage, quoteModalState.open]);

  // CRUD handlers (all persisted to IndexedDB)
  const handleAddHighlight = async (h: Highlight) => {
    setHighlights((prev) =>
      [...prev, h].sort((a, b) => a.pageNumber - b.pageNumber || a.createdAt - b.createdAt)
    );
    await saveHighlight(h);

    if (quoteModalState.open && !quoteModalState.existing) {
      const now = Date.now();
      const autoCard: QuoteCard = {
        id: crypto.randomUUID(),
        bookId: book.id,
        pageNumber: h.pageNumber,
        quote: h.text.trim(),
        commentary: '',
        category: 'conceito',
        tags: [],
        highlightId: h.id,
        createdAt: now,
        updatedAt: now,
      };
      await handleSaveQuote(autoCard);
      setQuoteModalState({
        open: true,
        pageNumber: h.pageNumber,
        initialText: h.text,
        highlightId: h.id,
        existing: autoCard,
        justSavedFromHighlight: true,
      });
      return;
    }

    onDataChanged();
  };

  const handleUpdateHighlight = async (h: Highlight) => {
    setHighlights((prev) => prev.map((item) => (item.id === h.id ? h : item)));
    await saveHighlight(h);
  };

  const handleDeleteHighlight = async (id: string) => {
    setHighlights((prev) => prev.filter((item) => item.id !== id));
    await deleteHighlight(id);
    onDataChanged();
  };

  const handleAddNote = async (n: PageNote) => {
    setNotes((prev) =>
      [...prev, n].sort((a, b) => a.pageNumber - b.pageNumber || a.createdAt - b.createdAt)
    );
    setFocusedNoteId(n.id);
    await saveNote(n);
    onDataChanged();
  };

  const handleUpdateNote = async (n: PageNote) => {
    setNotes((prev) => prev.map((item) => (item.id === n.id ? n : item)));
    await saveNote(n);
  };

  const handleDeleteNote = async (id: string) => {
    setNotes((prev) => prev.filter((item) => item.id !== id));
    await deleteNote(id);
    onDataChanged();
  };

  const handleAddStroke = async (s: InkStroke) => {
    setStrokes((prev) => [...prev, s]);
    await saveStroke(s);
  };

  const handleDeleteStroke = async (id: string) => {
    setStrokes((prev) => prev.filter((item) => item.id !== id));
    await deleteStroke(id);
  };

  const handleSaveQuote = async (q: QuoteCard) => {
    setQuotes((prev) => {
      const exists = prev.some((item) => item.id === q.id);
      const next = exists ? prev.map((item) => (item.id === q.id ? q : item)) : [q, ...prev];
      return next.sort((a, b) => a.pageNumber - b.pageNumber || b.createdAt - a.createdAt);
    });
    await saveQuote(q);
    setDrawerOpen(true);
    setDrawerTab('quotes');
    onDataChanged();
  };

  const handleDeleteQuote = async (id: string) => {
    setQuotes((prev) => prev.filter((item) => item.id !== id));
    await deleteQuote(id);
    onDataChanged();
  };

  const createBlankNoteOnCurrentPage = () => {
    const now = Date.now();
    const note: PageNote = {
      id: crypto.randomUUID(),
      bookId: book.id,
      pageNumber: currentPage,
      x: 0.62,
      y: 0.1 + ((notes.filter((n) => n.pageNumber === currentPage).length * 0.08) % 0.5),
      width: 0.32,
      height: 0.22,
      title: `Anotação p. ${currentPage}`,
      content: '',
      color: activeNoteColor,
      minimized: false,
      createdAt: now,
      updatedAt: now,
    };
    handleAddNote(note);
  };

  const handleExportMarkdown = () => {
    const md = exportBookStudyToMarkdown(book, quotes, highlights, notes);
    const safeName = book.title.toLowerCase().replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '');
    downloadTextFile(md, `fichamento-${safeName || 'livro'}.md`);
  };

  const pagesToRender = useMemo(() => {
    if (viewMode === 'single') return [currentPage];
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }, [viewMode, currentPage, totalPages]);

  const themeStyle = THEME_STYLES[theme];

  return (
    <div
      className={`h-dvh flex flex-col overflow-hidden ${themeStyle.canvasBg}`}
      onClick={() => {
        if (mobileOptionsOpen) setMobileOptionsOpen(false);
      }}
    >
      {/* Top Bar */}
      <header
        className={`h-14 pt-safe px-2.5 md:px-4 border-b backdrop-blur-md flex items-center justify-between gap-2 shrink-0 z-30 relative ${themeStyle.topBar}`}
      >
        <div className="flex items-center gap-1.5 md:gap-2 min-w-0 flex-1 md:flex-initial">
          <button
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-2 md:px-2.5 py-1.5 rounded-lg hover:bg-black/5 text-xs font-medium cursor-pointer shrink-0"
            title="Voltar para a biblioteca"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">Biblioteca</span>
          </button>
          <div className="h-5 w-px bg-current opacity-15 hidden sm:block" />
          <div className="min-w-0">
            <h1 className="font-editorial font-semibold text-sm md:text-base truncate leading-tight">
              {book.title}
            </h1>
            <p className={`text-[11px] truncate ${themeStyle.muted}`}>{book.author}</p>
          </div>
        </div>

        {/* Center Page Navigation (Desktop; mobile uses bottom reader bar) */}
        <div className="hidden md:flex items-center gap-1.5 shrink-0">
          <button
            onClick={() => goToPage(currentPage - 1)}
            disabled={currentPage <= 1}
            className="p-1.5 rounded-lg hover:bg-black/5 disabled:opacity-30 cursor-pointer"
            title="Página anterior"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              goToPage(Number(pageInput) || currentPage);
            }}
            className="flex items-center gap-1 text-xs"
          >
            <input
              type="text"
              data-compact-input
              value={pageInput}
              onChange={(e) => setPageInput(e.target.value)}
              onBlur={() => goToPage(Number(pageInput) || currentPage)}
              className="w-11 text-center py-1 rounded-md bg-black/5 border border-current/15 font-medium focus:outline-none focus:ring-2 focus:ring-amber-400"
            />
            <span className={themeStyle.muted}>/ {totalPages}</span>
          </form>
          <button
            onClick={() => goToPage(currentPage + 1)}
            disabled={currentPage >= totalPages}
            className="p-1.5 rounded-lg hover:bg-black/5 disabled:opacity-30 cursor-pointer"
            title="Próxima página"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* Right Controls: Goal Pill, Zoom, View Mode, Theme, Export, Drawer */}
        <div className="flex items-center gap-1 shrink-0">
          {/* Mobile Options Popover Trigger */}
          <div className="relative md:hidden" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setMobileOptionsOpen((o) => !o)}
              className={`p-2 rounded-lg hover:bg-black/5 cursor-pointer ${
                mobileOptionsOpen ? 'bg-amber-500/15 text-amber-700' : ''
              }`}
              title="Opções de leitura"
              aria-label="Opções de leitura"
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>

            {mobileOptionsOpen && (
              <div
                className={`absolute right-0 top-12 w-64 rounded-2xl border shadow-2xl p-3.5 space-y-3.5 z-50 ${themeStyle.drawer}`}
              >
                {/* Zoom */}
                <div>
                  <p className={`text-[10px] font-semibold uppercase tracking-wider mb-1.5 ${themeStyle.muted}`}>
                    Zoom
                  </p>
                  <div className="flex items-center justify-between gap-1 bg-black/5 rounded-xl p-1">
                    <button
                      type="button"
                      onClick={() => setScale((s) => Math.max(0.45, +(s - 0.12).toFixed(2)))}
                      className="p-2 rounded-lg hover:bg-black/10 cursor-pointer"
                      aria-label="Diminuir zoom"
                    >
                      <ZoomOut className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={fitToWidth}
                      className="px-2 py-1 rounded-lg text-xs font-semibold hover:bg-black/10 cursor-pointer"
                      title="Ajustar à largura da tela"
                    >
                      {Math.round(scale * 100)}% · Ajustar
                    </button>
                    <button
                      type="button"
                      onClick={() => setScale((s) => Math.min(2.5, +(s + 0.12).toFixed(2)))}
                      className="p-2 rounded-lg hover:bg-black/10 cursor-pointer"
                      aria-label="Aumentar zoom"
                    >
                      <ZoomIn className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Theme */}
                <div>
                  <p className={`text-[10px] font-semibold uppercase tracking-wider mb-1.5 ${themeStyle.muted}`}>
                    Tema
                  </p>
                  <div className="grid grid-cols-3 gap-1 bg-black/5 rounded-xl p-1">
                    {(
                      [
                        ['paper', 'Papel'],
                        ['light', 'Claro'],
                        ['dark', 'Noturno'],
                      ] as const
                    ).map(([tKey, tLabel]) => (
                      <button
                        key={tKey}
                        type="button"
                        onClick={() => setTheme(tKey)}
                        className={`py-1.5 rounded-lg text-xs font-medium cursor-pointer transition ${
                          theme === tKey ? 'bg-stone-900 text-amber-50 shadow-2xs' : ''
                        }`}
                      >
                        {tLabel}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Toggles */}
                <div className="space-y-1.5 pt-1 border-t border-current/10">
                  <button
                    type="button"
                    onClick={() => setViewMode((v) => (v === 'single' ? 'scroll' : 'single'))}
                    className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl hover:bg-black/5 text-xs font-medium cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2">
                      {viewMode === 'single' ? <ScrollText className="w-4 h-4" /> : <BookOpen className="w-4 h-4" />}
                      {viewMode === 'single' ? 'Rolagem contínua' : 'Página única'}
                    </span>
                    <span className={`text-[10px] ${themeStyle.muted}`}>
                      {viewMode === 'single' ? 'Única' : 'Contínua'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setWarmPageFilter((v) => !v)}
                    className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs font-medium cursor-pointer ${
                      warmPageFilter ? 'bg-amber-300/60 text-amber-950' : 'hover:bg-black/5'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Lamp className="w-4 h-4" />
                      Filtro amarelo
                    </span>
                    <span className="text-[10px] font-semibold">{warmPageFilter ? 'Ativo' : 'Off'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      handleExportMarkdown();
                      setMobileOptionsOpen(false);
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl hover:bg-black/5 text-xs font-medium cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    Exportar fichamento (.md)
                  </button>
                </div>
              </div>
            )}
          </div>

          {readingGoals?.enabled && (readingGoals.dailyPagesEnabled || readingGoals.dailyMinutesEnabled) && (() => {
            const pagesToday = todayLog?.pagesRead ?? 0;
            const minutesToday = Math.floor((todayLog?.secondsRead ?? 0) / 60);
            const pagesMet =
              readingGoals.dailyPagesEnabled && pagesToday >= readingGoals.dailyPagesTarget;
            const minsMet =
              readingGoals.dailyMinutesEnabled && minutesToday >= readingGoals.dailyMinutesTarget;
            const allEnabledMet =
              (!readingGoals.dailyPagesEnabled || pagesMet) &&
              (!readingGoals.dailyMinutesEnabled || minsMet);

            return (
              <div
                title="Progresso da sua meta diária de leitura"
                className={`hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium mr-1 border ${
                  allEnabledMet
                    ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-700'
                    : theme === 'dark'
                      ? 'bg-white/5 border-white/10 text-stone-300'
                      : 'bg-black/5 border-black/10 text-stone-700'
                }`}
              >
                {allEnabledMet ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                ) : (
                  <Target className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                )}
                <span>
                  {readingGoals.dailyPagesEnabled && `${pagesToday}/${readingGoals.dailyPagesTarget} págs`}
                  {readingGoals.dailyPagesEnabled && readingGoals.dailyMinutesEnabled && ' · '}
                  {readingGoals.dailyMinutesEnabled && `${minutesToday}/${readingGoals.dailyMinutesTarget}m`}
                </span>
              </div>
            );
          })()}

          <div className="hidden md:flex items-center gap-0.5 bg-black/5 rounded-lg p-0.5 mr-1">
            <button
              onClick={() => setScale((s) => Math.max(0.6, +(s - 0.15).toFixed(2)))}
              className="p-1.5 rounded-md hover:bg-black/10 cursor-pointer"
              title="Diminuir zoom"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="text-[11px] font-medium px-1.5 min-w-[44px] text-center">
              {Math.round(scale * 100)}%
            </span>
            <button
              onClick={() => setScale((s) => Math.min(2.5, +(s + 0.15).toFixed(2)))}
              className="p-1.5 rounded-md hover:bg-black/10 cursor-pointer"
              title="Aumentar zoom"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            onClick={() => setViewMode((v) => (v === 'single' ? 'scroll' : 'single'))}
            className="hidden md:inline-flex p-2 rounded-lg hover:bg-black/5 cursor-pointer"
            title={viewMode === 'single' ? 'Alternar para rolagem contínua' : 'Alternar para página única'}
          >
            {viewMode === 'single' ? (
              <ScrollText className="w-4 h-4" />
            ) : (
              <BookOpen className="w-4 h-4" />
            )}
          </button>

          <button
            onClick={() => setWarmPageFilter((v) => !v)}
            aria-pressed={warmPageFilter}
            className={`hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
              warmPageFilter
                ? 'bg-amber-300/80 text-amber-950 border border-amber-500/60 shadow-2xs'
                : 'hover:bg-black/5'
            }`}
            title={
              warmPageFilter
                ? 'Desligar filtro amarelo nas páginas'
                : 'Ligar filtro amarelo nas páginas'
            }
          >
            <Lamp className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Filtro amarelo</span>
          </button>

          <button
            onClick={() =>
              setTheme((t) => (t === 'paper' ? 'light' : t === 'light' ? 'dark' : 'paper'))
            }
            className="hidden md:inline-flex p-2 rounded-lg hover:bg-black/5 cursor-pointer"
            title={`Tema: ${theme === 'paper' ? 'Papel' : theme === 'light' ? 'Claro' : 'Noturno'}`}
          >
            {theme === 'dark' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
          </button>

          <button
            onClick={toggleFullscreen}
            className={`hidden md:inline-flex p-2 rounded-lg hover:bg-black/5 cursor-pointer ${
              isFullscreen ? 'bg-amber-500/15 text-amber-700' : ''
            }`}
            title={isFullscreen ? 'Sair da tela cheia (Esc)' : 'Tela cheia'}
          >
            {isFullscreen ? (
              <Minimize className="w-4 h-4" />
            ) : (
              <Maximize className="w-4 h-4" />
            )}
          </button>

          <button
            onClick={handleExportMarkdown}
            className="hidden md:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg hover:bg-black/5 text-xs font-medium cursor-pointer"
            title="Exportar fichamento e notas em Markdown"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Exportar .md</span>
          </button>

          <button
            onClick={() => setDrawerOpen((o) => !o)}
            className={`p-2 rounded-lg hover:bg-black/5 cursor-pointer ${
              drawerOpen ? 'bg-amber-500/15 text-amber-700' : ''
            }`}
            title={drawerOpen ? 'Ocultar painel de estudo' : 'Abrir painel de estudo'}
          >
            {drawerOpen ? (
              <PanelRightClose className="w-4 h-4" />
            ) : (
              <PanelRightOpen className="w-4 h-4" />
            )}
          </button>
        </div>
      </header>

      {/* Main Workspace: PDF Canvas + Study Drawer */}
      <div className="flex-1 flex min-h-0 relative">
        {/* PDF Reading Area */}
        <div
          ref={scrollContainerRef}
          onTouchStart={(e) => {
            if (viewMode !== 'single' || tool !== 'select' || e.touches.length !== 1) return;
            touchStartRef.current = {
              x: e.touches[0].clientX,
              y: e.touches[0].clientY,
              time: Date.now(),
            };
          }}
          onTouchEnd={(e) => {
            const start = touchStartRef.current;
            touchStartRef.current = null;
            if (!start || viewMode !== 'single' || tool !== 'select' || e.changedTouches.length !== 1) return;
            const sel = window.getSelection();
            if (sel && !sel.isCollapsed) return;
            const container = scrollContainerRef.current;
            if (container && container.scrollWidth > container.clientWidth + 16) return;
            const dx = e.changedTouches[0].clientX - start.x;
            const dy = e.changedTouches[0].clientY - start.y;
            const dt = Date.now() - start.time;
            if (dt < 500 && Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy) * 1.5) {
              if (dx < 0 && currentPage < totalPages) goToPage(currentPage + 1);
              else if (dx > 0 && currentPage > 1) goToPage(currentPage - 1);
            }
          }}
          className="flex-1 overflow-auto px-2 sm:px-4 md:pl-20 md:pr-10 pt-4 md:pt-6 pb-10 md:pb-14 relative"
        >
          {loadError ? (
            <div className="max-w-md mx-auto mt-16 bg-white rounded-2xl p-8 text-center shadow-sm border border-stone-200">
              <p className="text-stone-900 font-semibold text-base mb-1">{book.title}</p>
              <p className="text-rose-600 font-medium text-sm mb-3">{loadError}</p>
              {isMissingLocalPdf && (
                <div className="text-xs text-stone-500 bg-stone-50 border border-stone-200/80 rounded-xl p-3 mb-5 space-y-1">
                  <p>
                    Arquivo esperado:{' '}
                    <span className="font-mono text-stone-700">{book.fileName}</span>
                  </p>
                  <p>
                    Suas anotações sincronizadas estão seguras ({highlights.length} grifos,{' '}
                    {notes.length} notas, {quotes.length} citações). Selecione o PDF neste
                    dispositivo para continuar lendo.
                  </p>
                </div>
              )}
              <input
                ref={relinkInputRef}
                type="file"
                accept="application/pdf,.pdf"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  try {
                    const buffer = await file.arrayBuffer();
                    await saveLocalBookFile(book.id, buffer);
                    const task = pdfjsLib.getDocument({ data: buffer.slice(0) });
                    const loadedPdf = await task.promise;
                    setPdf(loadedPdf);
                    try {
                      const firstPage = await loadedPdf.getPage(Math.min(loadedPdf.numPages, currentPage));
                      const vp = firstPage.getViewport({ scale: 1 });
                      basePageWidthRef.current = vp.width || 612;
                      if (typeof window !== 'undefined' && window.innerWidth < 768) {
                        const available = Math.max(280, window.innerWidth - 16);
                        setScale(Math.max(0.45, Math.min(1.25, +(available / basePageWidthRef.current).toFixed(2))));
                      }
                    } catch {
                      // ignore viewport inspection error
                    }
                    setIsMissingLocalPdf(false);
                    setLoadError(null);
                  } catch (err) {
                    console.error(err);
                    setLoadError('Não foi possível abrir o arquivo PDF selecionado.');
                  }
                }}
              />
              <div className="flex flex-wrap items-center justify-center gap-2">
                {isMissingLocalPdf && (
                  <button
                    onClick={() => relinkInputRef.current?.click()}
                    className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-medium cursor-pointer"
                  >
                    Selecionar PDF local
                  </button>
                )}
                <button
                  onClick={onBack}
                  className="px-4 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-sm cursor-pointer"
                >
                  Voltar para a biblioteca
                </button>
              </div>
            </div>
          ) : !pdf ? (
            <div className="flex items-center justify-center h-full">
              <div className="text-center">
                <div className="w-8 h-8 border-2 border-amber-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
                <p className={`text-sm ${themeStyle.muted}`}>Abrindo livro...</p>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-10">
              {pagesToRender.map((pageNum) => (
                <div
                  key={pageNum}
                  ref={(el) => {
                    if (el) pageRefs.current.set(pageNum, el);
                    else pageRefs.current.delete(pageNum);
                  }}
                >
                  <PdfPageView
                    pdf={pdf}
                    bookId={book.id}
                    pageNumber={pageNum}
                    scale={scale}
                    warmPageFilter={warmPageFilter}
                    tool={tool}
                    activeHighlightColor={activeHighlightColor}
                    activeNoteColor={activeNoteColor}
                    activeInkColor={activeInkColor}
                    highlights={highlights.filter((h) => h.pageNumber === pageNum)}
                    notes={notes.filter((n) => n.pageNumber === pageNum)}
                    strokes={strokes.filter((s) => s.pageNumber === pageNum)}
                    focusedNoteId={focusedNoteId}
                    onAddHighlight={handleAddHighlight}
                    onUpdateHighlight={handleUpdateHighlight}
                    onDeleteHighlight={handleDeleteHighlight}
                    onAddNote={handleAddNote}
                    onUpdateNote={handleUpdateNote}
                    onDeleteNote={handleDeleteNote}
                    onAddStroke={handleAddStroke}
                    onDeleteStroke={handleDeleteStroke}
                    onCreateQuoteFromSelection={(text, pNum, highlightId) => {
                      setQuoteModalState({
                        open: true,
                        initialText: text,
                        pageNumber: pNum,
                        highlightId,
                        existing: null,
                      });
                    }}
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Floating Vertical Side Tool Dock (Desktop) */}
        {pdf && (
          <div className="hidden md:flex fixed left-4 top-1/2 -translate-y-1/2 z-30 flex-col items-center gap-1.5 bg-stone-900/95 text-stone-100 backdrop-blur-md px-2 py-2.5 rounded-2xl shadow-2xl border border-stone-700/80">
            {(
              [
                ['select', MousePointer2, 'Selecionar'],
                ['highlight', Highlighter, 'Grifar'],
                ['note', StickyNote, 'Bloco de Nota'],
                ['pen', PenTool, 'Caneta'],
                ['marker', Pencil, 'Marca-texto'],
                ['eraser', Eraser, 'Borracha'],
              ] as const
            ).map(([t, Icon, label]) => (
              <button
                key={t}
                onClick={() => setTool(t)}
                title={label}
                aria-label={label}
                className={`p-2.5 rounded-xl transition cursor-pointer ${
                  tool === t
                    ? 'bg-amber-400 text-stone-950 shadow-xs'
                    : 'text-stone-300 hover:text-white hover:bg-white/10'
                }`}
              >
                <Icon className="w-4 h-4" />
              </button>
            ))}

            {/* Dynamic Color Picker for active tool */}
            {(tool === 'highlight' || tool === 'marker') && (
              <div className="flex flex-col items-center gap-1.5 pt-2 mt-1 border-t border-stone-700">
                {(Object.keys(HIGHLIGHT_COLORS) as HighlightColor[]).map((c) => (
                  <button
                    key={c}
                    onClick={() => setActiveHighlightColor(c)}
                    title={HIGHLIGHT_COLORS[c].label}
                    className={`w-4 h-4 rounded-full cursor-pointer transition-transform ${
                      activeHighlightColor === c
                        ? 'scale-125 ring-2 ring-white'
                        : 'opacity-75 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: HIGHLIGHT_COLORS[c].swatch }}
                  />
                ))}
              </div>
            )}

            {tool === 'note' && (
              <div className="flex flex-col items-center gap-1.5 pt-2 mt-1 border-t border-stone-700">
                {(Object.keys(NOTE_COLORS) as NoteColor[]).map((c) => (
                  <button
                    key={c}
                    onClick={() => setActiveNoteColor(c)}
                    title={`Cor do bloco: ${NOTE_COLORS[c].label}`}
                    className={`w-4 h-4 rounded-full cursor-pointer transition-transform ${
                      activeNoteColor === c
                        ? 'scale-125 ring-2 ring-white'
                        : 'opacity-75 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: NOTE_COLORS[c].swatch }}
                  />
                ))}
              </div>
            )}

            {tool === 'pen' && (
              <div className="flex flex-col items-center gap-1.5 pt-2 mt-1 border-t border-stone-700">
                {INK_COLORS.map((c) => (
                  <button
                    key={c.hex}
                    onClick={() => setActiveInkColor(c.hex)}
                    title={c.label}
                    className={`w-4 h-4 rounded-full cursor-pointer border border-white/40 transition-transform ${
                      activeInkColor === c.hex ? 'scale-125 ring-2 ring-amber-400' : ''
                    }`}
                    style={{ backgroundColor: c.hex }}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* Right Study Drawer (Overlay on mobile/tablet, docked on lg+) */}
        {drawerOpen && (
          <div
            className="fixed inset-0 z-40 bg-stone-950/50 backdrop-blur-xs flex justify-end lg:static lg:inset-auto lg:z-20 lg:bg-transparent lg:backdrop-blur-none"
            onClick={() => {
              if (window.innerWidth < 1024) setDrawerOpen(false);
            }}
          >
            <aside
              onClick={(e) => e.stopPropagation()}
              className={`w-[90vw] max-w-sm lg:w-96 h-full border-l flex flex-col shrink-0 shadow-2xl lg:shadow-none ${themeStyle.drawer}`}
            >
              {/* Mobile Drawer Title Bar */}
              <div className={`flex lg:hidden items-center justify-between px-4 py-3 border-b ${themeStyle.border}`}>
                <span className="text-xs font-semibold uppercase tracking-wider">Painel de estudo</span>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="p-1.5 rounded-lg hover:bg-black/10 cursor-pointer"
                  aria-label="Fechar painel"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {/* Tabs */}
            <div className={`grid grid-cols-3 border-b p-1.5 gap-1 ${themeStyle.border}`}>
              {(
                [
                  ['quotes', 'Fichamentos', quotes.length],
                  ['highlights', 'Grifos', highlights.length],
                  ['notes', 'Notas', notes.length],
                ] as const
              ).map(([key, label, count]) => (
                <button
                  key={key}
                  onClick={() => setDrawerTab(key)}
                  className={`py-2 px-2 rounded-lg text-xs font-medium transition cursor-pointer flex items-center justify-center gap-1 ${
                    drawerTab === key
                      ? 'bg-stone-900 text-amber-50 shadow-xs'
                      : 'hover:bg-black/5 opacity-75'
                  }`}
                >
                  <span>{label}</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                      drawerTab === key ? 'bg-amber-400/20 text-amber-200' : 'bg-black/10'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              ))}
            </div>

            {/* Tab Content */}
            <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
              {/* QUOTES / FICHAMENTOS TAB */}
              {drawerTab === 'quotes' && (
                <>
                  <button
                    onClick={() => {
                      setTool('highlight');
                      setQuoteModalState({
                        open: true,
                        pageNumber: currentPage,
                        initialText: '',
                        existing: null,
                        justSavedFromHighlight: false,
                      });
                    }}
                    className="w-full py-2.5 px-3 rounded-xl bg-stone-900 hover:bg-stone-800 text-amber-200 border border-stone-800 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition shadow-xs"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Nova citação fichada (p. {currentPage})
                  </button>

                  {quotes.length === 0 ? (
                    <div className={`text-center py-10 px-4 text-xs leading-relaxed ${themeStyle.muted}`}>
                      Selecione qualquer trecho do livro e clique em <strong>Fichar</strong>, ou adicione
                      uma citação manualmente acima.
                    </div>
                  ) : (
                    quotes.map((q) => {
                      const cat = QUOTE_CATEGORIES[q.category] ?? QUOTE_CATEGORIES.conceito;
                      return (
                        <div
                          key={q.id}
                          className={`rounded-xl border p-3.5 space-y-2 transition ${
                            theme === 'dark'
                              ? 'bg-stone-800/70 border-stone-700'
                              : 'bg-white border-stone-200/90 shadow-2xs'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <button
                                onClick={() => {
                                  goToPage(q.pageNumber);
                                  if (window.innerWidth < 1024) setDrawerOpen(false);
                                }}
                                className="px-2 py-0.5 rounded-md bg-stone-900 text-amber-50 text-[10px] font-semibold cursor-pointer hover:bg-stone-700"
                              >
                                p. {q.pageNumber}
                              </button>
                              <span
                                className={`px-2 py-0.5 rounded-md text-[10px] font-medium border ${cat.badgeClass}`}
                              >
                                {cat.label}
                              </span>
                            </div>

                            <div className="flex items-center gap-1">
                              <button
                                onClick={() => {
                                  navigator.clipboard?.writeText(formatAbntQuote(q, book));
                                  setCopiedId(q.id);
                                  setTimeout(() => setCopiedId(null), 1500);
                                }}
                                title="Copiar citação formatada"
                                className="p-1 rounded hover:bg-black/10 opacity-70 hover:opacity-100 cursor-pointer"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() =>
                                  setQuoteModalState({
                                    open: true,
                                    pageNumber: q.pageNumber,
                                    existing: q,
                                  })
                                }
                                title="Editar fichamento"
                                className="p-1 rounded hover:bg-black/10 opacity-70 hover:opacity-100 cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => handleDeleteQuote(q.id)}
                                title="Excluir fichamento"
                                className="p-1 rounded hover:bg-rose-500/15 text-rose-500 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {q.title && (
                            <h4
                              className={`font-semibold text-sm leading-snug ${
                                theme === 'dark' ? 'text-stone-100' : 'text-stone-900'
                              }`}
                            >
                              {q.title}
                            </h4>
                          )}

                          <blockquote className="font-editorial text-sm leading-relaxed border-l-2 border-amber-400 pl-2.5 italic">
                            "{q.quote}"
                          </blockquote>

                          {q.commentary && (
                            <p className={`text-xs leading-relaxed ${themeStyle.muted}`}>
                              {q.commentary}
                            </p>
                          )}

                          {q.tags.length > 0 && (
                            <div className="flex flex-wrap gap-1 pt-1">
                              {q.tags.map((t) => (
                                <span
                                  key={t}
                                  className="px-1.5 py-0.5 rounded bg-black/5 text-[10px] opacity-80"
                                >
                                  #{t}
                                </span>
                              ))}
                            </div>
                          )}

                          {copiedId === q.id && (
                            <p className="text-[10px] text-emerald-600 font-medium">
                              Citação copiada!
                            </p>
                          )}
                        </div>
                      );
                    })
                  )}
                </>
              )}

              {/* HIGHLIGHTS TAB */}
              {drawerTab === 'highlights' && (
                <>
                  {highlights.length === 0 ? (
                    <div className={`text-center py-10 px-4 text-xs leading-relaxed ${themeStyle.muted}`}>
                      Use o modo <strong>Grifar</strong> na barra inferior para marcar texto direto ao
                      selecionar, ou selecione um trecho no modo normal.
                    </div>
                  ) : (
                    highlights.map((h) => (
                      <div
                        key={h.id}
                        onClick={() => {
                          goToPage(h.pageNumber);
                          if (window.innerWidth < 1024) setDrawerOpen(false);
                        }}
                        className={`rounded-xl border p-3 space-y-2 cursor-pointer transition hover:border-amber-400 ${
                          theme === 'dark'
                            ? 'bg-stone-800/70 border-stone-700'
                            : 'bg-white border-stone-200/90'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span
                              className="w-3 h-3 rounded-full shrink-0"
                              style={{ backgroundColor: HIGHLIGHT_COLORS[h.color].swatch }}
                            />
                            <span className="text-[11px] font-semibold">Página {h.pageNumber}</span>
                          </div>
                          <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                            <button
                              onClick={() =>
                                setQuoteModalState({
                                  open: true,
                                  initialText: h.text,
                                  pageNumber: h.pageNumber,
                                  highlightId: h.id,
                                  existing: null,
                                })
                              }
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 hover:bg-amber-200 text-[10px] font-semibold cursor-pointer"
                            >
                              <BookMarked className="w-3 h-3" />
                              Fichar
                            </button>
                            <button
                              onClick={() => handleDeleteHighlight(h.id)}
                              className="p-1 rounded hover:bg-rose-500/15 text-rose-500 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        <p className="font-editorial text-xs leading-relaxed line-clamp-4">
                          "{h.text}"
                        </p>
                      </div>
                    ))
                  )}
                </>
              )}

              {/* ON-PAGE NOTES TAB */}
              {drawerTab === 'notes' && (
                <>
                  <button
                    onClick={createBlankNoteOnCurrentPage}
                    className="w-full py-2.5 px-3 rounded-xl border border-dashed border-sky-500/70 bg-sky-500/10 hover:bg-sky-500/15 text-sky-800 dark:text-sky-300 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Novo bloco na página {currentPage}
                  </button>

                  {notes.length === 0 ? (
                    <div className={`text-center py-10 px-4 text-xs leading-relaxed ${themeStyle.muted}`}>
                      Selecione <strong>Bloco de Nota</strong> na barra inferior e clique em qualquer
                      lugar da página para posicionar um caderno flutuante.
                    </div>
                  ) : (
                    notes.map((n) => {
                      const nc = NOTE_COLORS[n.color] ?? NOTE_COLORS.amber;
                      return (
                        <div
                          key={n.id}
                          onClick={() => {
                            goToPage(n.pageNumber);
                            setFocusedNoteId(n.id);
                            if (n.minimized) {
                              handleUpdateNote({ ...n, minimized: false, updatedAt: Date.now() });
                            }
                            if (window.innerWidth < 1024) setDrawerOpen(false);
                          }}
                          className="rounded-xl border p-3 space-y-1.5 cursor-pointer transition hover:shadow-sm text-stone-800"
                          style={{ backgroundColor: nc.cardBg, borderColor: nc.border }}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold truncate">
                              {n.title || 'Anotação sem título'}
                            </span>
                            <div
                              className="flex items-center gap-1 shrink-0"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-black/10">
                                p. {n.pageNumber}
                              </span>
                              <button
                                onClick={() => handleDeleteNote(n.id)}
                                className="p-1 rounded hover:bg-rose-500/20 text-rose-700 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                          <p className="text-xs text-stone-700 line-clamp-3 whitespace-pre-wrap">
                            {n.content || 'Bloco vazio — clique para escrever'}
                          </p>
                        </div>
                      );
                    })
                  )}
                </>
              )}
            </div>
            </aside>
          </div>
        )}
      </div>

      {/* Mobile Bottom Reader Controls + Collapsible Tool Tray */}
      {pdf && (
        <div className={`md:hidden shrink-0 border-t backdrop-blur-md z-30 pb-safe ${themeStyle.topBar}`}>
          {mobileToolsOpen && (
            <div className="px-3 py-2 bg-stone-900 text-stone-100 border-b border-stone-700/80 space-y-2">
              <div className="flex items-center justify-between gap-1 overflow-x-auto no-scrollbar">
                {(
                  [
                    ['select', MousePointer2, 'Selecionar'],
                    ['highlight', Highlighter, 'Grifar'],
                    ['note', StickyNote, 'Nota'],
                    ['pen', PenTool, 'Caneta'],
                    ['marker', Pencil, 'Marcador'],
                    ['eraser', Eraser, 'Borracha'],
                  ] as const
                ).map(([t, Icon, label]) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTool(t)}
                    className={`flex flex-col items-center gap-0.5 px-2.5 py-1.5 rounded-xl text-[10px] font-medium shrink-0 cursor-pointer transition ${
                      tool === t
                        ? 'bg-amber-400 text-stone-950'
                        : 'text-stone-300 active:bg-white/10'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>

              {(tool === 'highlight' || tool === 'marker') && (
                <div className="flex items-center justify-center gap-3 pt-1.5 border-t border-stone-700/80">
                  {(Object.keys(HIGHLIGHT_COLORS) as HighlightColor[]).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setActiveHighlightColor(c)}
                      title={HIGHLIGHT_COLORS[c].label}
                      className={`w-6 h-6 rounded-full cursor-pointer transition-transform ${
                        activeHighlightColor === c ? 'scale-115 ring-2 ring-white' : 'opacity-80'
                      }`}
                      style={{ backgroundColor: HIGHLIGHT_COLORS[c].swatch }}
                    />
                  ))}
                </div>
              )}

              {tool === 'note' && (
                <div className="flex items-center justify-center gap-3 pt-1.5 border-t border-stone-700/80">
                  {(Object.keys(NOTE_COLORS) as NoteColor[]).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setActiveNoteColor(c)}
                      title={NOTE_COLORS[c].label}
                      className={`w-6 h-6 rounded-full cursor-pointer transition-transform ${
                        activeNoteColor === c ? 'scale-115 ring-2 ring-white' : 'opacity-80'
                      }`}
                      style={{ backgroundColor: NOTE_COLORS[c].swatch }}
                    />
                  ))}
                </div>
              )}

              {tool === 'pen' && (
                <div className="flex items-center justify-center gap-3 pt-1.5 border-t border-stone-700/80">
                  {INK_COLORS.map((c) => (
                    <button
                      key={c.hex}
                      type="button"
                      onClick={() => setActiveInkColor(c.hex)}
                      title={c.label}
                      className={`w-6 h-6 rounded-full cursor-pointer border border-white/40 transition-transform ${
                        activeInkColor === c.hex ? 'scale-115 ring-2 ring-amber-400' : ''
                      }`}
                      style={{ backgroundColor: c.hex }}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="px-3 py-2 flex items-center justify-between gap-2">
            {/* Page Nav */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => goToPage(currentPage - 1)}
                disabled={currentPage <= 1}
                className="p-2 rounded-xl hover:bg-black/5 disabled:opacity-30 cursor-pointer"
                aria-label="Página anterior"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  goToPage(Number(pageInput) || currentPage);
                }}
                className="flex items-center gap-1 text-xs"
              >
                <input
                  type="text"
                  inputMode="numeric"
                  data-compact-input
                  value={pageInput}
                  onChange={(e) => setPageInput(e.target.value)}
                  onBlur={() => goToPage(Number(pageInput) || currentPage)}
                  className="w-11 text-center py-1 rounded-lg bg-black/5 border border-current/15 font-semibold focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
                <span className={themeStyle.muted}>/ {totalPages}</span>
              </form>
              <button
                type="button"
                onClick={() => goToPage(currentPage + 1)}
                disabled={currentPage >= totalPages}
                className="p-2 rounded-xl hover:bg-black/5 disabled:opacity-30 cursor-pointer"
                aria-label="Próxima página"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>

            {/* Tools Toggle */}
            <button
              type="button"
              onClick={() => setMobileToolsOpen((o) => !o)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                mobileToolsOpen || tool !== 'select'
                  ? 'bg-stone-900 text-amber-300 shadow-xs'
                  : 'bg-black/5'
              }`}
            >
              <Highlighter className="w-3.5 h-3.5" />
              <span>
                {tool === 'select'
                  ? 'Ferramentas'
                  : tool === 'highlight'
                    ? 'Grifar'
                    : tool === 'note'
                      ? 'Nota'
                      : tool === 'pen'
                        ? 'Caneta'
                        : tool === 'marker'
                          ? 'Marcador'
                          : 'Borracha'}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Quote / Fichamento Modal */}
      {quoteModalState.open && (
        <QuoteModal
          bookId={book.id}
          bookTitle={book.title}
          initialPage={quoteModalState.pageNumber}
          initialQuote={quoteModalState.initialText}
          initialHighlightId={quoteModalState.highlightId}
          existing={quoteModalState.existing}
          layout="side"
          justSavedFromHighlight={quoteModalState.justSavedFromHighlight}
          onSave={handleSaveQuote}
          onClose={() => setQuoteModalState((prev) => ({ ...prev, open: false }))}
        />
      )}
    </div>
  );
};
