import React, { useEffect, useRef, useState } from 'react';
import ePub, { type Book as EpubInstance, type NavItem, type Rendition } from 'epubjs';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Highlighter,
  List,
  Minus,
  Plus,
  Quote,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import {
  HIGHLIGHT_COLORS,
  type Book,
  type Highlight,
  type HighlightColor,
  type QuoteCard,
  type ReaderTheme,
  type ReadingGoals,
} from '../types';
import {
  deleteHighlight,
  deleteQuote,
  getBookFile,
  getHighlightsByBook,
  getQuotesByBook,
  recordReadingActivity,
  saveHighlight,
  saveLocalBookFile,
  saveQuote,
  updateBook,
} from '../db/database';
import { QuoteModal } from './QuoteModal';

interface EpubReaderViewProps {
  book: Book;
  readingGoals: ReadingGoals;
  onBack: () => void;
  onBookUpdated: (book: Book) => void;
  onDataChanged: () => void;
}

const THEME_STYLES: Record<
  ReaderTheme,
  {
    label: string;
    wrapper: string;
    header: string;
    text: string;
    muted: string;
    bodyBg: string;
    bodyColor: string;
  }
> = {
  paper: {
    label: 'Papel',
    wrapper: 'bg-[#F5EFE6]',
    header: 'bg-[#EFE6D8]/95 border-[#E2D6C3]',
    text: 'text-stone-900',
    muted: 'text-stone-500',
    bodyBg: '#FAF6EE',
    bodyColor: '#292524',
  },
  light: {
    label: 'Claro',
    wrapper: 'bg-stone-100',
    header: 'bg-white/95 border-stone-200',
    text: 'text-stone-900',
    muted: 'text-stone-500',
    bodyBg: '#FFFFFF',
    bodyColor: '#1C1917',
  },
  dark: {
    label: 'Escuro',
    wrapper: 'bg-stone-950',
    header: 'bg-stone-900/95 border-stone-800',
    text: 'text-stone-100',
    muted: 'text-stone-400',
    bodyBg: '#1C1917',
    bodyColor: '#E7E5E4',
  },
};

export const EpubReaderView: React.FC<EpubReaderViewProps> = ({
  book,
  onBack,
  onBookUpdated,
  onDataChanged,
}) => {
  const viewerRef = useRef<HTMLDivElement>(null);
  const relinkInputRef = useRef<HTMLInputElement>(null);
  const epubRef = useRef<EpubInstance | null>(null);
  const renditionRef = useRef<Rendition | null>(null);

  const [theme, setTheme] = useState<ReaderTheme>('paper');
  const [fontSize, setFontSize] = useState<number>(105);
  const [progressPct, setProgressPct] = useState<number>(
    book.totalPages > 0 ? Math.min(100, Math.max(0, Math.round((book.currentPage / book.totalPages) * 100))) : 0
  );
  const [toc, setToc] = useState<NavItem[]>([]);
  const [showToc, setShowToc] = useState(false);
  const [showSidebar, setShowSidebar] = useState(false);
  const [mobileAppearanceOpen, setMobileAppearanceOpen] = useState(false);
  const epubTouchStartRef = useRef<{ x: number; y: number; time: number } | null>(null);

  const [highlights, setHighlights] = useState<Highlight[]>([]);
  const [quotes, setQuotes] = useState<QuoteCard[]>([]);
  const [pendingSelection, setPendingSelection] = useState<{
    text: string;
    cfiRange: string;
  } | null>(null);
  const [quoteDraft, setQuoteDraft] = useState<{
    text: string;
    cfiRange?: string;
    highlightId?: string;
  } | null>(null);

  const [isReady, setIsReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isMissingLocalFile, setIsMissingLocalFile] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);

  const themeStyle = THEME_STYLES[theme];

  const applyRenditionStyles = (rendition: Rendition, t: ReaderTheme, sizePct: number) => {
    const style = THEME_STYLES[t];
    rendition.themes.default({
      body: {
        background: `${style.bodyBg} !important`,
        color: `${style.bodyColor} !important`,
        'font-family': 'Georgia, "Times New Roman", serif !important',
        'line-height': '1.7 !important',
        padding: '16px 24px !important',
      },
      'p, div, span, li': {
        color: `${style.bodyColor} !important`,
      },
      a: {
        color: t === 'dark' ? '#fbbf24 !important' : '#b45309 !important',
      },
    });
    rendition.themes.fontSize(`${sizePct}%`);
  };

  // Load EPUB + highlights + quotes
  useEffect(() => {
    let active = true;
    let epubInstance: EpubInstance | null = null;

    async function load() {
      try {
        setIsReady(false);
        setLoadError(null);
        setIsMissingLocalFile(false);

        const [buffer, hl, qt] = await Promise.all([
          getBookFile(book.id),
          getHighlightsByBook(book.id),
          getQuotesByBook(book.id),
        ]);

        if (!active) return;
        setHighlights(hl);
        setQuotes(qt);

        if (!buffer) {
          setIsMissingLocalFile(true);
          setLoadError(
            'O arquivo EPUB deste livro não está salvo na nuvem nem neste dispositivo.'
          );
          return;
        }

        if (!viewerRef.current) return;
        viewerRef.current.innerHTML = '';

        epubInstance = ePub(buffer.slice(0));
        epubRef.current = epubInstance;

        const rendition = epubInstance.renderTo(viewerRef.current, {
          width: '100%',
          height: '100%',
          flow: 'paginated',
          spread: 'none',
        });
        renditionRef.current = rendition;

        applyRenditionStyles(rendition, theme, fontSize);

        await rendition.display(book.epubCfi || undefined);
        if (!active) return;

        // Render existing highlights
        for (const h of hl) {
          if (h.cfiRange) {
            try {
              rendition.annotations.highlight(
                h.cfiRange,
                {},
                undefined,
                undefined,
                { fill: HIGHLIGHT_COLORS[h.color].bg, 'fill-opacity': '0.45' }
              );
            } catch {
              // Ignore invalid CFI
            }
          }
        }

        // Load TOC
        const nav = await epubInstance.loaded.navigation;
        if (active && nav?.toc) {
          setToc(nav.toc);
        }

        // Selection listener for highlights/quotes
        rendition.on('selected', (cfiRange: string, contents: { window: Window }) => {
          const text = contents.window.getSelection()?.toString().trim() ?? '';
          if (text.length > 0) {
            setPendingSelection({ text, cfiRange });
          }
        });

        // Touch swipe inside EPUB iframe to turn pages on mobile
        rendition.on('touchstart', (event: TouchEvent) => {
          if (event.touches.length === 1) {
            epubTouchStartRef.current = {
              x: event.touches[0].screenX,
              y: event.touches[0].screenY,
              time: Date.now(),
            };
          }
        });
        rendition.on('touchend', (event: TouchEvent) => {
          const start = epubTouchStartRef.current;
          epubTouchStartRef.current = null;
          if (!start || event.changedTouches.length !== 1) return;
          const dx = event.changedTouches[0].screenX - start.x;
          const dy = event.changedTouches[0].screenY - start.y;
          const dt = Date.now() - start.time;
          if (dt < 500 && Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.4) {
            if (dx < 0) void rendition.next();
            else void rendition.prev();
          }
        });

        // Track location updates
        rendition.on('relocated', (location: { start?: { cfi?: string; percentage?: number } }) => {
          const cfi = location?.start?.cfi;
          const pct =
            typeof location?.start?.percentage === 'number'
              ? Math.max(1, Math.min(100, Math.round(location.start.percentage * 100)))
              : undefined;

          if (pct !== undefined) {
            setProgressPct(pct);
          }

          if (cfi) {
            const updated: Book = {
              ...book,
              epubCfi: cfi,
              currentPage: pct ?? book.currentPage,
              totalPages: 100,
              lastOpenedAt: Date.now(),
              finishedAt: (pct ?? 0) >= 99 ? book.finishedAt ?? Date.now() : book.finishedAt,
            };
            void updateBook(updated);
            onBookUpdated(updated);
          }
        });

        setIsReady(true);

        // Generate locations in background so percentage works accurately
        void epubInstance.locations.generate(1600).catch(() => {});
      } catch (err) {
        console.error(err);
        if (active) setLoadError('Não foi possível abrir este arquivo EPUB.');
      }
    }

    load();
    return () => {
      active = false;
      try {
        epubInstance?.destroy();
      } catch {
        // Ignore cleanup errors
      }
      epubRef.current = null;
      renditionRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [book.id, reloadNonce]);

  // Update theme and font size live
  useEffect(() => {
    if (renditionRef.current) {
      applyRenditionStyles(renditionRef.current, theme, fontSize);
    }
  }, [theme, fontSize]);

  // Keyboard navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') void renditionRef.current?.next();
      if (e.key === 'ArrowLeft') void renditionRef.current?.prev();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Track active reading seconds
  useEffect(() => {
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible' && isReady && !loadError) {
        void recordReadingActivity({ bookId: book.id, secondsDelta: 15 }).then(onDataChanged);
      }
    }, 15000);
    return () => window.clearInterval(interval);
  }, [book.id, isReady, loadError, onDataChanged]);

  const handleSaveHighlight = async (color: HighlightColor) => {
    if (!pendingSelection) return;
    const h: Highlight = {
      id: crypto.randomUUID(),
      bookId: book.id,
      pageNumber: progressPct || 1,
      color,
      text: pendingSelection.text,
      rects: [],
      cfiRange: pendingSelection.cfiRange,
      createdAt: Date.now(),
    };
    await saveHighlight(h);
    setHighlights((prev) => [...prev, h]);
    try {
      renditionRef.current?.annotations.highlight(
        pendingSelection.cfiRange,
        {},
        undefined,
        undefined,
        { fill: HIGHLIGHT_COLORS[color].bg, 'fill-opacity': '0.45' }
      );
    } catch {
      // Ignore
    }
    setPendingSelection(null);
    onDataChanged();
  };

  const handleDeleteHighlight = async (h: Highlight) => {
    await deleteHighlight(h.id);
    setHighlights((prev) => prev.filter((item) => item.id !== h.id));
    if (h.cfiRange) {
      try {
        renditionRef.current?.annotations.remove(h.cfiRange, 'highlight');
      } catch {
        // Ignore
      }
    }
    onDataChanged();
  };

  const handleSaveQuote = async (q: QuoteCard) => {
    await saveQuote(q);
    setQuotes((prev) => [q, ...prev]);
    setQuoteDraft(null);
    onDataChanged();
  };

  return (
    <div
      className={`h-dvh w-full flex flex-col ${themeStyle.wrapper} overflow-hidden`}
      onClick={() => {
        if (mobileAppearanceOpen) setMobileAppearanceOpen(false);
      }}
    >
      {/* Top Bar */}
      <header
        className={`h-14 pt-safe shrink-0 border-b px-2.5 sm:px-4 flex items-center justify-between gap-2 sm:gap-3 backdrop-blur-md relative z-30 ${themeStyle.header}`}
      >
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
          <button
            onClick={onBack}
            className={`p-2 rounded-xl hover:bg-black/5 transition cursor-pointer shrink-0 ${themeStyle.text}`}
            title="Voltar para a biblioteca"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <h1 className={`font-semibold text-sm truncate ${themeStyle.text}`}>{book.title}</h1>
            <p className={`text-[11px] truncate ${themeStyle.muted}`}>
              {book.author} · EPUB · {progressPct}%
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Mobile Appearance Popover (Font size + Theme) */}
          <div className="relative md:hidden" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setMobileAppearanceOpen((o) => !o)}
              className={`p-2 rounded-xl border transition cursor-pointer ${
                mobileAppearanceOpen
                  ? 'bg-stone-900 text-amber-50 border-stone-900'
                  : `border-black/10 hover:bg-black/5 ${themeStyle.text}`
              }`}
              title="Fonte e tema"
              aria-label="Fonte e tema"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
            </button>

            {mobileAppearanceOpen && (
              <div className="absolute right-0 top-12 w-60 rounded-2xl bg-white text-stone-900 border border-stone-200 shadow-2xl p-3.5 space-y-3.5 z-50">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 mb-1.5">
                    Tamanho da fonte
                  </p>
                  <div className="flex items-center justify-between bg-stone-100 rounded-xl p-1">
                    <button
                      type="button"
                      onClick={() => setFontSize((s) => Math.max(80, s - 10))}
                      className="p-2 rounded-lg hover:bg-stone-200 cursor-pointer"
                      aria-label="Diminuir fonte"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="text-xs font-semibold">{fontSize}%</span>
                    <button
                      type="button"
                      onClick={() => setFontSize((s) => Math.min(160, s + 10))}
                      className="p-2 rounded-lg hover:bg-stone-200 cursor-pointer"
                      aria-label="Aumentar fonte"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 mb-1.5">
                    Tema
                  </p>
                  <div className="grid grid-cols-3 gap-1 bg-stone-100 p-1 rounded-xl">
                    {(['paper', 'light', 'dark'] as ReaderTheme[]).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setTheme(t)}
                        className={`py-1.5 rounded-lg text-xs font-medium cursor-pointer transition ${
                          theme === t ? 'bg-stone-900 text-amber-50' : 'text-stone-600'
                        }`}
                      >
                        {THEME_STYLES[t].label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Font size (Desktop/Tablet) */}
          <div className="hidden md:flex items-center gap-1 px-2 py-1 rounded-xl bg-black/5">
            <button
              onClick={() => setFontSize((s) => Math.max(80, s - 10))}
              className={`p-1 rounded-lg hover:bg-black/10 cursor-pointer ${themeStyle.text}`}
              title="Diminuir fonte"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className={`text-xs font-medium w-10 text-center ${themeStyle.text}`}>
              {fontSize}%
            </span>
            <button
              onClick={() => setFontSize((s) => Math.min(160, s + 10))}
              className={`p-1 rounded-lg hover:bg-black/10 cursor-pointer ${themeStyle.text}`}
              title="Aumentar fonte"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Theme Switcher */}
          <div className="hidden md:flex items-center gap-1 bg-black/5 p-1 rounded-xl">
            {(['paper', 'light', 'dark'] as ReaderTheme[]).map((t) => (
              <button
                key={t}
                onClick={() => setTheme(t)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
                  theme === t
                    ? 'bg-stone-900 text-amber-50 shadow-2xs'
                    : `${themeStyle.muted} hover:bg-black/5`
                }`}
              >
                {THEME_STYLES[t].label}
              </button>
            ))}
          </div>

          <button
            onClick={() => setShowToc((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition cursor-pointer ${
              showToc
                ? 'bg-amber-600 text-white border-amber-600'
                : `border-black/10 hover:bg-black/5 ${themeStyle.text}`
            }`}
          >
            <List className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Sumário</span>
          </button>

          <button
            onClick={() => setShowSidebar((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition cursor-pointer ${
              showSidebar
                ? 'bg-stone-900 text-amber-50 border-stone-900'
                : `border-black/10 hover:bg-black/5 ${themeStyle.text}`
            }`}
          >
            <Highlighter className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Grifos ({highlights.length})</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 flex min-h-0 relative">
        {/* TOC Drawer (Overlay on mobile, docked on md+) */}
        {showToc && (
          <div
            className="fixed inset-0 z-40 bg-stone-950/50 backdrop-blur-xs flex md:static md:inset-auto md:z-20 md:bg-transparent md:backdrop-blur-none"
            onClick={() => {
              if (window.innerWidth < 768) setShowToc(false);
            }}
          >
            <aside
              onClick={(e) => e.stopPropagation()}
              className="w-[82vw] max-w-xs md:w-72 h-full shrink-0 border-r border-stone-200/80 bg-white overflow-y-auto p-4 shadow-2xl md:shadow-none"
            >
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-semibold text-xs uppercase tracking-wider text-stone-500">
                  Sumário
                </h2>
                <button
                  type="button"
                  onClick={() => setShowToc(false)}
                  className="md:hidden p-1.5 rounded-lg hover:bg-stone-100 text-stone-500 cursor-pointer"
                  aria-label="Fechar sumário"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {toc.length === 0 ? (
                <p className="text-xs text-stone-400">Nenhum capítulo listado.</p>
              ) : (
                <ul className="space-y-1">
                  {toc.map((item) => (
                    <li key={item.id || item.href}>
                      <button
                        onClick={() => {
                          void renditionRef.current?.display(item.href);
                          setShowToc(false);
                        }}
                        className="w-full text-left px-2.5 py-2 rounded-lg text-xs text-stone-700 hover:bg-amber-50 hover:text-amber-900 transition cursor-pointer"
                      >
                        {item.label.trim()}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </aside>
          </div>
        )}

        {/* Reader Canvas */}
        <div className="flex-1 relative flex items-center justify-center min-w-0 p-3 md:p-6">
          {loadError ? (
            <div className="max-w-md mx-auto bg-white rounded-2xl p-8 text-center shadow-sm border border-stone-200">
              <p className="text-stone-900 font-semibold text-base mb-1">{book.title}</p>
              <p className="text-rose-600 font-medium text-sm mb-3">{loadError}</p>
              {isMissingLocalFile && (
                <div className="text-xs text-stone-500 bg-stone-50 border border-stone-200/80 rounded-xl p-3 mb-5 space-y-1">
                  <p>
                    Arquivo esperado:{' '}
                    <span className="font-mono text-stone-700">{book.fileName}</span>
                  </p>
                  <p>
                    Suas anotações sincronizadas estão seguras ({highlights.length} grifos,{' '}
                    {quotes.length} citações). Selecione o EPUB neste dispositivo para continuar
                    lendo.
                  </p>
                </div>
              )}
              <input
                ref={relinkInputRef}
                type="file"
                accept=".epub,application/epub+zip"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  const buffer = await file.arrayBuffer();
                  await saveLocalBookFile(book.id, buffer);
                  setReloadNonce((n) => n + 1);
                }}
              />
              <div className="flex flex-wrap items-center justify-center gap-2">
                {isMissingLocalFile && (
                  <button
                    onClick={() => relinkInputRef.current?.click()}
                    className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-medium cursor-pointer"
                  >
                    Selecionar EPUB local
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
          ) : (
            <>
              <button
                onClick={() => void renditionRef.current?.prev()}
                title="Página anterior"
                className={`hidden md:flex items-center justify-center w-10 h-16 rounded-xl hover:bg-black/5 transition cursor-pointer shrink-0 ${themeStyle.muted}`}
              >
                <ChevronLeft className="w-6 h-6" />
              </button>

              <div className="flex-1 h-full max-w-3xl mx-auto rounded-2xl overflow-hidden shadow-sm border border-black/10 relative">
                {!isReady && (
                  <div className="absolute inset-0 flex items-center justify-center bg-white/60 backdrop-blur-xs z-10">
                    <div className="text-center">
                      <div className="w-8 h-8 border-2 border-amber-500 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                      <p className="text-xs text-stone-500">Abrindo EPUB...</p>
                    </div>
                  </div>
                )}
                <div ref={viewerRef} className="w-full h-full" />
              </div>

              <button
                onClick={() => void renditionRef.current?.next()}
                title="Próxima página"
                className={`hidden md:flex items-center justify-center w-10 h-16 rounded-xl hover:bg-black/5 transition cursor-pointer shrink-0 ${themeStyle.muted}`}
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            </>
          )}

          {/* Selection Action Bar */}
          {pendingSelection && (
            <div className="absolute bottom-4 md:bottom-6 left-1/2 -translate-x-1/2 z-30 max-w-[calc(100vw-1.5rem)] bg-stone-900 text-white px-3 py-2 rounded-2xl shadow-xl flex items-center gap-2 border border-stone-700">
              {(Object.keys(HIGHLIGHT_COLORS) as HighlightColor[]).map((c) => (
                <button
                  key={c}
                  onClick={() => {
                    void handleSaveHighlight(c);
                  }}
                  title={`Grifar (${HIGHLIGHT_COLORS[c].label})`}
                  className="w-6 h-6 md:w-5 md:h-5 rounded-full border border-white/40 cursor-pointer hover:scale-110 transition shrink-0"
                  style={{ backgroundColor: HIGHLIGHT_COLORS[c].swatch }}
                />
              ))}
              <div className="w-px h-4 bg-stone-700 mx-1" />
              <button
                onClick={() => {
                  setQuoteDraft({
                    text: pendingSelection.text,
                    cfiRange: pendingSelection.cfiRange,
                  });
                  setPendingSelection(null);
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-semibold cursor-pointer"
              >
                <Quote className="w-3.5 h-3.5" />
                Fichar
              </button>
              <button
                onClick={() => setPendingSelection(null)}
                className="text-xs text-stone-400 hover:text-white px-1.5 cursor-pointer"
              >
                ✕
              </button>
            </div>
          )}
        </div>

        {/* Highlights & Quotes Sidebar (Overlay on mobile, docked on md+) */}
        {showSidebar && (
          <div
            className="fixed inset-0 z-40 bg-stone-950/50 backdrop-blur-xs flex justify-end md:static md:inset-auto md:z-20 md:bg-transparent md:backdrop-blur-none"
            onClick={() => {
              if (window.innerWidth < 768) setShowSidebar(false);
            }}
          >
            <aside
              onClick={(e) => e.stopPropagation()}
              className="w-[88vw] max-w-sm md:w-80 h-full shrink-0 border-l border-stone-200/80 bg-white overflow-y-auto p-4 space-y-5 shadow-2xl md:shadow-none"
            >
              <div className="flex md:hidden items-center justify-between pb-2 border-b border-stone-200">
                <span className="font-semibold text-xs uppercase tracking-wider text-stone-600">
                  Grifos e Citações
                </span>
                <button
                  type="button"
                  onClick={() => setShowSidebar(false)}
                  className="p-1.5 rounded-lg hover:bg-stone-100 text-stone-500 cursor-pointer"
                  aria-label="Fechar painel"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div>
              <h3 className="font-semibold text-xs uppercase tracking-wider text-stone-500 mb-3">
                Grifos ({highlights.length})
              </h3>
              {highlights.length === 0 ? (
                <p className="text-xs text-stone-400">
                  Selecione um trecho no texto para grifar ou fichar.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {highlights.map((h) => (
                    <div
                      key={h.id}
                      className="p-3 rounded-xl border border-stone-200 bg-stone-50/70 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-full"
                          style={{ backgroundColor: HIGHLIGHT_COLORS[h.color].swatch }}
                        />
                        <div className="flex items-center gap-1">
                          {h.cfiRange && (
                            <button
                              onClick={() => {
                                void renditionRef.current?.display(h.cfiRange!);
                                if (window.innerWidth < 768) setShowSidebar(false);
                              }}
                              className="text-[11px] text-amber-700 hover:underline cursor-pointer"
                            >
                              Ir ao trecho
                            </button>
                          )}
                          <button
                            onClick={() => void handleDeleteHighlight(h)}
                            className="p-1 text-stone-400 hover:text-rose-600 cursor-pointer"
                            title="Remover grifo"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <p className="text-xs text-stone-700 italic line-clamp-4">"{h.text}"</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h3 className="font-semibold text-xs uppercase tracking-wider text-stone-500 mb-3">
                Citações ({quotes.length})
              </h3>
              {quotes.length === 0 ? (
                <p className="text-xs text-stone-400">Nenhuma citação fichada neste livro.</p>
              ) : (
                <div className="space-y-2.5">
                  {quotes.map((q) => (
                    <div
                      key={q.id}
                      className="p-3 rounded-xl border border-amber-200/80 bg-amber-50/50 space-y-1.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-semibold uppercase text-amber-800">
                          {q.category}
                        </span>
                        <button
                          onClick={async () => {
                            await deleteQuote(q.id);
                            setQuotes((prev) => prev.filter((item) => item.id !== q.id));
                            onDataChanged();
                          }}
                          className="p-1 text-stone-400 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <p className="text-xs text-stone-800">"{q.quote}"</p>
                      {q.commentary && (
                        <p className="text-[11px] text-stone-600">{q.commentary}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
            </aside>
          </div>
        )}
      </div>

      {/* Mobile Bottom Page Turn Bar */}
      {!loadError && (
        <div
          className={`md:hidden shrink-0 border-t px-3 py-2 pb-safe flex items-center justify-between gap-3 backdrop-blur-md z-20 ${themeStyle.header}`}
        >
          <button
            type="button"
            onClick={() => void renditionRef.current?.prev()}
            className={`inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-black/5 active:bg-black/10 text-xs font-medium cursor-pointer ${themeStyle.text}`}
          >
            <ChevronLeft className="w-4 h-4" />
            Anterior
          </button>

          <span className={`text-xs font-semibold tabular-nums ${themeStyle.muted}`}>
            {progressPct}%
          </span>

          <button
            type="button"
            onClick={() => void renditionRef.current?.next()}
            className={`inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-black/5 active:bg-black/10 text-xs font-medium cursor-pointer ${themeStyle.text}`}
          >
            Próxima
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Quote Modal */}
      {quoteDraft && (
        <QuoteModal
          bookId={book.id}
          bookTitle={book.title}
          initialPage={progressPct || 1}
          initialQuote={quoteDraft.text}
          initialHighlightId={quoteDraft.highlightId}
          onClose={() => setQuoteDraft(null)}
          onSave={handleSaveQuote}
        />
      )}
    </div>
  );
};
