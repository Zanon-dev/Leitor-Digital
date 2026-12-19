import React, { useEffect, useMemo, useState } from 'react';
import {
  BookMarked,
  BookOpen,
  CheckCircle2,
  Clock,
  Compass,
  Highlighter,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Star,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';
import {
  HIGHLIGHT_COLORS,
  type CatalogBookEntry,
  type CatalogHighlight,
  type CatalogNote,
  type CatalogReadStatus,
  type HighlightColor,
} from '../types';
import {
  fetchOpenLibraryWorkDetails,
  fetchTrendingOpenLibraryBooks,
  searchOpenLibraryBooks,
  type OpenLibraryBookItem,
} from '../utils/openLibraryApi';

interface CatalogViewProps {
  mode: 'explore' | 'diary';
  entries: CatalogBookEntry[];
  onSaveEntry: (entry: CatalogBookEntry) => Promise<void>;
  onDeleteEntry: (id: string) => Promise<void>;
  onGoToExplore?: () => void;
}

const QUICK_TOPICS = [
  'Machado de Assis',
  'Clarice Lispector',
  'Ficção Científica',
  'Filosofia',
  'Dostoiévski',
  'Distopia',
];

const STATUS_META: Record<
  CatalogReadStatus,
  { label: string; badgeClass: string; icon: React.ReactNode }
> = {
  none: {
    label: 'Sem status',
    badgeClass: 'bg-stone-100 text-stone-600 border-stone-200',
    icon: null,
  },
  want_to_read: {
    label: 'Quero ler',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    icon: <Clock className="w-3 h-3" />,
  },
  reading: {
    label: 'Lendo',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
    icon: <BookOpen className="w-3 h-3" />,
  },
  read: {
    label: 'Lido',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    icon: <CheckCircle2 className="w-3 h-3" />,
  },
};

const StarIconHalfOrFull: React.FC<{ value: number; starIndex: number; sizeClass?: string }> = ({
  value,
  starIndex,
  sizeClass = 'w-3.5 h-3.5',
}) => {
  const isFull = value >= starIndex;
  const isHalf = !isFull && value >= starIndex - 0.5;

  if (isFull) {
    return <Star className={`${sizeClass} fill-amber-400 text-amber-400`} />;
  }
  if (isHalf) {
    return (
      <span className={`relative inline-block ${sizeClass}`}>
        <Star className={`${sizeClass} text-stone-300`} />
        <span className="absolute inset-y-0 left-0 w-1/2 overflow-hidden">
          <Star className={`${sizeClass} fill-amber-400 text-amber-400`} />
        </span>
      </span>
    );
  }
  return <Star className={`${sizeClass} text-stone-300`} />;
};

export const CatalogView: React.FC<CatalogViewProps> = ({
  mode,
  entries,
  onSaveEntry,
  onDeleteEntry,
  onGoToExplore,
}) => {
  const [diaryFilter, setDiaryFilter] = useState<CatalogReadStatus | 'all'>('all');

  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState<OpenLibraryBookItem[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const [selectedBook, setSelectedBook] = useState<CatalogBookEntry | null>(null);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);

  // Modal inline form states
  const [reviewDraft, setReviewDraft] = useState('');
  const [newHighlightText, setNewHighlightText] = useState('');
  const [newHighlightPage, setNewHighlightPage] = useState('');
  const [newHighlightColor, setNewHighlightColor] = useState<HighlightColor>('yellow');
  const [newNoteTitle, setNewNoteTitle] = useState('');
  const [newNoteContent, setNewNoteContent] = useState('');

  const entriesMap = useMemo(() => new Map(entries.map((e) => [e.id, e])), [entries]);
  const isFirstSearchRef = React.useRef(true);
  const skipNextDebounceRef = React.useRef(false);

  const runSearch = async (term: string, signal?: AbortSignal) => {
    const trimmed = term.trim();
    setIsSearching(true);
    setSearchError(null);
    try {
      const results = trimmed
        ? await searchOpenLibraryBooks(trimmed, signal)
        : await fetchTrendingOpenLibraryBooks(signal);
      if (!signal?.aborted) {
        setSearchResults(results);
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setSearchError('Não foi possível consultar o catálogo da Open Library no momento.');
      }
    } finally {
      if (!signal?.aborted) {
        setIsSearching(false);
      }
    }
  };

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length === 1) {
      return;
    }

    const controller = new AbortController();

    if (trimmed.length === 0 || isFirstSearchRef.current || skipNextDebounceRef.current) {
      isFirstSearchRef.current = false;
      skipNextDebounceRef.current = false;
      void runSearch(trimmed, controller.signal);
      return () => controller.abort();
    }

    const timer = window.setTimeout(() => {
      void runSearch(trimmed, controller.signal);
    }, 500);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const openBookModal = async (item: OpenLibraryBookItem | CatalogBookEntry) => {
    const existing = entriesMap.get(item.id);
    const base: CatalogBookEntry = existing ?? {
      id: item.id,
      title: item.title,
      authors: item.authors,
      publishYear: item.publishYear,
      coverUrl: 'coverLargeUrl' in item ? item.coverLargeUrl || item.coverUrl : item.coverUrl,
      description: 'description' in item ? item.description : undefined,
      subjects: item.subjects,
      pageCount: item.pageCount,
      status: 'none',
      rating: 0,
      review: '',
      notes: [],
      highlights: [],
      updatedAt: Date.now(),
    };

    setSelectedBook(base);
    setReviewDraft(base.review);
    setNewHighlightText('');
    setNewHighlightPage('');
    setNewNoteTitle('');
    setNewNoteContent('');

    if (!base.description) {
      setIsLoadingDetails(true);
      const details = await fetchOpenLibraryWorkDetails(base.id);
      setIsLoadingDetails(false);
      if (details.description || details.subjects) {
        setSelectedBook((prev) =>
          prev && prev.id === base.id
            ? {
                ...prev,
                description: details.description ?? prev.description,
                subjects:
                  details.subjects && details.subjects.length > 0 ? details.subjects : prev.subjects,
              }
            : prev
        );
      }
    }
  };

  const persistSelected = async (updated: CatalogBookEntry) => {
    const next = { ...updated, updatedAt: Date.now() };
    setSelectedBook(next);
    await onSaveEntry(next);
  };

  const handleSetStatus = async (status: CatalogReadStatus) => {
    if (!selectedBook) return;
    const nextStatus = selectedBook.status === status ? 'none' : status;
    await persistSelected({
      ...selectedBook,
      status: nextStatus,
      readAt: nextStatus === 'read' ? selectedBook.readAt ?? Date.now() : selectedBook.readAt,
    });
  };

  const handleSetRating = async (stars: number) => {
    if (!selectedBook) return;
    const nextRating = selectedBook.rating === stars ? 0 : stars;
    await persistSelected({ ...selectedBook, rating: nextRating });
  };

  const handleSaveReview = async () => {
    if (!selectedBook) return;
    await persistSelected({ ...selectedBook, review: reviewDraft.trim() });
  };

  const handleAddHighlight = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBook || !newHighlightText.trim()) return;
    const h: CatalogHighlight = {
      id: crypto.randomUUID(),
      text: newHighlightText.trim(),
      page: newHighlightPage.trim() || undefined,
      color: newHighlightColor,
      createdAt: Date.now(),
    };
    await persistSelected({
      ...selectedBook,
      highlights: [h, ...selectedBook.highlights],
    });
    setNewHighlightText('');
    setNewHighlightPage('');
  };

  const handleDeleteHighlight = async (hid: string) => {
    if (!selectedBook) return;
    await persistSelected({
      ...selectedBook,
      highlights: selectedBook.highlights.filter((h) => h.id !== hid),
    });
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBook || (!newNoteTitle.trim() && !newNoteContent.trim())) return;
    const now = Date.now();
    const note: CatalogNote = {
      id: crypto.randomUUID(),
      title: newNoteTitle.trim() || 'Nota de leitura',
      content: newNoteContent.trim(),
      createdAt: now,
      updatedAt: now,
    };
    await persistSelected({
      ...selectedBook,
      notes: [note, ...selectedBook.notes],
    });
    setNewNoteTitle('');
    setNewNoteContent('');
  };

  const handleDeleteNote = async (nid: string) => {
    if (!selectedBook) return;
    await persistSelected({
      ...selectedBook,
      notes: selectedBook.notes.filter((n) => n.id !== nid),
    });
  };

  const filteredDiary = useMemo(() => {
    if (diaryFilter === 'all') return entries;
    return entries.filter((e) => e.status === diaryFilter);
  }, [entries, diaryFilter]);

  const readCount = entries.filter((e) => e.status === 'read').length;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 md:px-10 py-6 md:py-10">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-700 mb-1">
            {mode === 'explore' ? 'Catálogo (Open Library)' : 'Diário de Leitura'}
          </p>
          <h1 className="font-display text-4xl md:text-5xl text-stone-900 leading-none">
            {mode === 'explore' ? 'Explorar Livros' : 'Meu Diário'}
          </h1>
          <p className="text-stone-500 text-sm mt-2">
            {mode === 'explore'
              ? 'Pesquise milhões de títulos, avalie com estrelas, marque como lido e registre notas e grifos.'
              : `${entries.length} ${entries.length === 1 ? 'livro registrado' : 'livros registrados'}${readCount > 0 ? ` · ${readCount} ${readCount === 1 ? 'lido' : 'lidos'}` : ''}.`}
          </p>
        </div>
      </div>

      {mode === 'explore' ? (
        <>
          {/* Search Input (Debounced 500ms) */}
          <div className="relative mb-4">
            <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Digite para pesquisar livro, autor ou assunto (ex.: Dom Casmurro, Tolkien, Filosofia)..."
              className="w-full pl-10 pr-10 py-3 rounded-xl bg-white border border-stone-300/80 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/40"
            />
            {isSearching ? (
              <Loader2 className="w-4 h-4 text-amber-600 animate-spin absolute right-3.5 top-1/2 -translate-y-1/2" />
            ) : (
              query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  title="Limpar pesquisa"
                  className="p-1 text-stone-400 hover:text-stone-700 absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )
            )}
          </div>

          {/* Quick Topics */}
          <div className="flex flex-nowrap sm:flex-wrap overflow-x-auto no-scrollbar pb-1 sm:pb-0 items-center gap-2 mb-6">
            <span className="text-xs text-stone-500 inline-flex items-center gap-1 shrink-0">
              <Sparkles className="w-3.5 h-3.5 text-amber-600" />
              Sugestões:
            </span>
            {QUICK_TOPICS.map((topic) => (
              <button
                key={topic}
                onClick={() => {
                  skipNextDebounceRef.current = true;
                  setQuery(topic);
                }}
                className="px-3 py-1.5 sm:py-1 rounded-full text-xs font-medium bg-white border border-stone-200 text-stone-700 hover:border-amber-400 hover:bg-amber-50/60 transition cursor-pointer shrink-0"
              >
                {topic}
              </button>
            ))}
          </div>

          {searchError && (
            <div className="mb-6 p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
              {searchError}
            </div>
          )}

          {!query.trim() && !isSearching && searchResults.length > 0 && (
            <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-stone-500 mb-4">
              Populares da semana
            </h2>
          )}

          {isSearching ? (
            <div className="py-20 text-center text-stone-500">
              <Loader2 className="w-7 h-7 animate-spin mx-auto mb-3 text-amber-600" />
              <p className="text-sm">Consultando catálogo da Open Library...</p>
            </div>
          ) : searchResults.length === 0 ? (
            <div className="py-20 text-center text-stone-500 bg-white rounded-2xl border border-stone-200">
              <p className="text-sm">Nenhum livro encontrado para "{query}".</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3 sm:gap-5">
              {searchResults.map((item) => {
                const tracked = entriesMap.get(item.id);
                return (
                  <button
                    key={item.id}
                    onClick={() => void openBookModal(item)}
                    className="group text-left bg-white rounded-2xl border border-stone-200/80 overflow-hidden shadow-2xs hover:shadow-md hover:-translate-y-0.5 transition flex flex-col cursor-pointer"
                  >
                    <div className="aspect-[2/3] w-full bg-stone-100 relative overflow-hidden">
                      {item.coverUrl ? (
                        <img
                          src={item.coverUrl}
                          alt={item.title}
                          loading="lazy"
                          className="w-full h-full object-cover group-hover:scale-[1.03] transition duration-300"
                        />
                      ) : (
                        <div className="w-full h-full p-3 flex flex-col justify-between bg-gradient-to-br from-stone-800 to-stone-900 text-amber-50">
                          <span className="text-[10px] uppercase tracking-wider text-amber-300/80">
                            {item.publishYear ?? 'Livro'}
                          </span>
                          <p className="font-display text-sm leading-snug line-clamp-4">
                            {item.title}
                          </p>
                        </div>
                      )}

                      {tracked && tracked.status !== 'none' && (
                        <span
                          className={`absolute top-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border shadow-2xs ${STATUS_META[tracked.status].badgeClass}`}
                        >
                          {STATUS_META[tracked.status].icon}
                          {STATUS_META[tracked.status].label}
                        </span>
                      )}

                      {tracked && tracked.rating > 0 && (
                        <span className="absolute bottom-2 right-2 inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-stone-900/85 text-amber-300 text-[11px] font-semibold">
                          <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                          {tracked.rating}
                        </span>
                      )}
                    </div>

                    <div className="p-3 flex-1 flex flex-col justify-between">
                      <div>
                        <h3 className="font-semibold text-xs text-stone-900 line-clamp-2 leading-snug">
                          {item.title}
                        </h3>
                        <p className="text-[11px] text-stone-500 line-clamp-1 mt-1">
                          {item.authors[0]}
                        </p>
                      </div>
                      <div className="flex items-center justify-between mt-2 text-[10px] text-stone-400">
                        <span>{item.publishYear ?? '—'}</span>
                        {tracked && (tracked.notes.length > 0 || tracked.highlights.length > 0) && (
                          <span className="text-amber-700 font-medium">
                            {tracked.highlights.length}g · {tracked.notes.length}n
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </>
      ) : (
        <>
          {/* Diary Filters */}
          <div className="flex flex-wrap items-center gap-2 mb-6">
            {(['all', 'read', 'reading', 'want_to_read'] as const).map((st) => (
              <button
                key={st}
                onClick={() => setDiaryFilter(st)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition cursor-pointer ${
                  diaryFilter === st
                    ? 'bg-stone-900 text-amber-50'
                    : 'bg-white border border-stone-200 text-stone-700 hover:bg-stone-100'
                }`}
              >
                {st === 'all' ? `Todos (${entries.length})` : STATUS_META[st].label}
              </button>
            ))}
          </div>

          {filteredDiary.length === 0 ? (
            <div className="py-16 text-center bg-white rounded-2xl border border-stone-200">
              <BookMarked className="w-10 h-10 text-stone-300 mx-auto mb-3" />
              <p className="text-stone-700 font-medium text-sm">Seu diário ainda está vazio.</p>
              <p className="text-stone-500 text-xs mt-1 mb-4">
                Pesquise livros na aba Explorar para avaliar, marcar como lido e anotar.
              </p>
              {onGoToExplore && (
                <button
                  onClick={onGoToExplore}
                  className="px-4 py-2 rounded-xl bg-stone-900 text-amber-50 text-xs font-medium cursor-pointer inline-flex items-center gap-1.5"
                >
                  <Compass className="w-3.5 h-3.5" />
                  Ir para Explorar Livros
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredDiary.map((entry) => (
                <div
                  key={entry.id}
                  onClick={() => void openBookModal(entry)}
                  className="bg-white rounded-2xl border border-stone-200/80 p-4 flex gap-4 hover:shadow-md transition cursor-pointer"
                >
                  <div className="w-20 h-28 shrink-0 rounded-xl overflow-hidden bg-stone-100">
                    {entry.coverUrl ? (
                      <img
                        src={entry.coverUrl}
                        alt={entry.title}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full bg-stone-800 text-amber-100 p-2 flex items-end text-[10px] font-medium">
                        {entry.title}
                      </div>
                    )}
                  </div>

                  <div className="flex-1 min-w-0 flex flex-col justify-between">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-semibold text-sm text-stone-900 line-clamp-2">
                          {entry.title}
                        </h3>
                        {entry.status !== 'none' && (
                          <span
                            className={`shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${STATUS_META[entry.status].badgeClass}`}
                          >
                            {STATUS_META[entry.status].label}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-stone-500 truncate mt-0.5">
                        {entry.authors.join(', ')} {entry.publishYear ? `· ${entry.publishYear}` : ''}
                      </p>

                      {entry.rating > 0 && (
                        <div className="flex items-center gap-0.5 mt-2">
                          {[1, 2, 3, 4, 5].map((s) => (
                            <StarIconHalfOrFull key={s} value={entry.rating} starIndex={s} />
                          ))}
                          <span className="text-[11px] font-medium text-stone-500 ml-1">
                            {entry.rating}
                          </span>
                        </div>
                      )}

                      {entry.review && (
                        <p className="text-xs text-stone-600 line-clamp-2 mt-2 italic">
                          "{entry.review}"
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-3 text-[11px] text-stone-500 mt-2">
                      <span className="inline-flex items-center gap-1">
                        <Highlighter className="w-3 h-3 text-amber-600" />
                        {entry.highlights.length} grifos
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <StickyNote className="w-3 h-3 text-sky-600" />
                        {entry.notes.length} notas
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* Book Detail Modal (Letterboxd-style) */}
      {selectedBook && (
        <div
          className="fixed inset-0 z-50 bg-stone-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setSelectedBook(null)}
        >
          <div
            className="bg-[#FAF7F2] w-full max-w-4xl h-[92dvh] sm:h-auto sm:max-h-[90vh] rounded-t-3xl sm:rounded-3xl shadow-2xl border border-stone-200 overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-4 sm:px-6 py-3.5 sm:py-4 bg-white border-b border-stone-200 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-display text-xl sm:text-2xl text-stone-900 truncate">
                  {selectedBook.title}
                </h2>
                <p className="text-xs text-stone-500 truncate">
                  {selectedBook.authors.join(', ')}
                  {selectedBook.publishYear ? ` · ${selectedBook.publishYear}` : ''}
                  {selectedBook.pageCount ? ` · ~${selectedBook.pageCount} págs.` : ''}
                </p>
              </div>
              <button
                onClick={() => setSelectedBook(null)}
                className="p-2 rounded-xl hover:bg-stone-100 text-stone-500 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 pb-safe space-y-6">
              {/* Top Section: Cover + Metadata + Rating/Status */}
              <div className="flex flex-col sm:flex-row gap-6">
                <div className="w-36 h-52 shrink-0 rounded-2xl overflow-hidden bg-stone-200 shadow-md mx-auto sm:mx-0">
                  {selectedBook.coverUrl ? (
                    <img
                      src={selectedBook.coverUrl}
                      alt={selectedBook.title}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full bg-stone-800 text-amber-100 p-4 flex items-end text-xs font-medium">
                      {selectedBook.title}
                    </div>
                  )}
                </div>

                <div className="flex-1 space-y-4">
                  {/* Status Buttons */}
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500 mb-2">
                      Status de leitura
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {(['want_to_read', 'reading', 'read'] as CatalogReadStatus[]).map((st) => {
                        const active = selectedBook.status === st;
                        return (
                          <button
                            key={st}
                            onClick={() => void handleSetStatus(st)}
                            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                              active
                                ? 'bg-stone-900 text-amber-50 border-stone-900'
                                : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-100'
                            }`}
                          >
                            {STATUS_META[st].icon}
                            {STATUS_META[st].label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Star Rating (supports 0.5 increments) */}
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500 mb-1.5">
                      Sua avaliação
                    </p>
                    <div className="flex items-center gap-1.5 sm:gap-1">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <div
                          key={s}
                          className="relative w-10 h-10 sm:w-7 sm:h-7 flex items-center justify-center hover:scale-110 transition"
                        >
                          <StarIconHalfOrFull
                            value={selectedBook.rating}
                            starIndex={s}
                            sizeClass="w-8 h-8 sm:w-6 sm:h-6 pointer-events-none"
                          />
                          <button
                            type="button"
                            onClick={() => void handleSetRating(s - 0.5)}
                            title={`${s - 0.5} estrelas`}
                            aria-label={`${s - 0.5} estrelas`}
                            className="absolute inset-y-0 left-0 w-1/2 cursor-pointer"
                          />
                          <button
                            type="button"
                            onClick={() => void handleSetRating(s)}
                            title={`${s} ${s === 1 ? 'estrela' : 'estrelas'}`}
                            aria-label={`${s} ${s === 1 ? 'estrela' : 'estrelas'}`}
                            className="absolute inset-y-0 right-0 w-1/2 cursor-pointer"
                          />
                        </div>
                      ))}
                      {selectedBook.rating > 0 && (
                        <span className="text-xs font-semibold text-stone-700 ml-2">
                          {selectedBook.rating}/5
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Description */}
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500 mb-1">
                      Sinopse / Descrição
                    </p>
                    {isLoadingDetails ? (
                      <p className="text-xs text-stone-400 inline-flex items-center gap-1.5">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Carregando descrição...
                      </p>
                    ) : selectedBook.description ? (
                      <p className="text-xs text-stone-700 leading-relaxed whitespace-pre-line max-h-36 overflow-y-auto pr-1">
                        {selectedBook.description}
                      </p>
                    ) : (
                      <p className="text-xs text-stone-400 italic">
                        Descrição não disponível na Open Library para esta edição.
                      </p>
                    )}
                  </div>

                  {selectedBook.subjects && selectedBook.subjects.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {selectedBook.subjects.slice(0, 6).map((subj) => (
                        <span
                          key={subj}
                          className="px-2 py-0.5 rounded-full bg-stone-200/70 text-stone-700 text-[10px]"
                        >
                          {subj}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Personal Review */}
              <div className="bg-white rounded-2xl p-4 border border-stone-200">
                <p className="text-xs font-semibold text-stone-800 mb-2">Sua resenha / opinião</p>
                <textarea
                  value={reviewDraft}
                  onChange={(e) => setReviewDraft(e.target.value)}
                  rows={3}
                  placeholder="O que você achou deste livro?"
                  className="w-full rounded-xl border border-stone-200 p-3 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                />
                <div className="flex justify-end mt-2">
                  <button
                    onClick={() => void handleSaveReview()}
                    className="px-4 py-1.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-amber-50 text-xs font-medium cursor-pointer"
                  >
                    Salvar resenha
                  </button>
                </div>
              </div>

              {/* Highlights & Notes 2-column grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {/* Highlights */}
                <div className="bg-white rounded-2xl p-4 border border-stone-200 space-y-3">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-600 flex items-center gap-1.5">
                    <Highlighter className="w-4 h-4 text-amber-600" />
                    Grifos ({selectedBook.highlights.length})
                  </h3>

                  <form onSubmit={handleAddHighlight} className="space-y-2">
                    <textarea
                      value={newHighlightText}
                      onChange={(e) => setNewHighlightText(e.target.value)}
                      rows={2}
                      placeholder="Cole ou digite um trecho marcante..."
                      className="w-full rounded-xl border border-stone-200 p-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <input
                        type="text"
                        value={newHighlightPage}
                        onChange={(e) => setNewHighlightPage(e.target.value)}
                        placeholder="Pág. (opcional)"
                        className="w-28 rounded-lg border border-stone-200 px-2.5 py-1.5 text-xs"
                      />
                      <div className="flex items-center gap-1.5 sm:gap-1">
                        {(Object.keys(HIGHLIGHT_COLORS) as HighlightColor[]).map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => setNewHighlightColor(c)}
                            className={`w-6 h-6 sm:w-4 sm:h-4 rounded-full cursor-pointer ${
                              newHighlightColor === c ? 'ring-2 ring-stone-900 ring-offset-1' : ''
                            }`}
                            style={{ backgroundColor: HIGHLIGHT_COLORS[c].swatch }}
                          />
                        ))}
                      </div>
                      <button
                        type="submit"
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-medium cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Grifar
                      </button>
                    </div>
                  </form>

                  <div className="space-y-2 max-h-56 overflow-y-auto">
                    {selectedBook.highlights.map((h) => (
                      <div
                        key={h.id}
                        className="p-2.5 rounded-xl border border-stone-200/80 bg-stone-50 flex items-start justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 mb-1">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: HIGHLIGHT_COLORS[h.color].swatch }}
                            />
                            {h.page && (
                              <span className="text-[10px] text-stone-500">Pág. {h.page}</span>
                            )}
                          </div>
                          <p className="text-xs text-stone-800 italic">"{h.text}"</p>
                        </div>
                        <button
                          onClick={() => void handleDeleteHighlight(h.id)}
                          className="p-1 text-stone-400 hover:text-rose-600 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Notes */}
                <div className="bg-white rounded-2xl p-4 border border-stone-200 space-y-3">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-600 flex items-center gap-1.5">
                    <StickyNote className="w-4 h-4 text-sky-600" />
                    Notas ({selectedBook.notes.length})
                  </h3>

                  <form onSubmit={handleAddNote} className="space-y-2">
                    <input
                      type="text"
                      value={newNoteTitle}
                      onChange={(e) => setNewNoteTitle(e.target.value)}
                      placeholder="Título da nota..."
                      className="w-full rounded-xl border border-stone-200 px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-sky-500/30"
                    />
                    <textarea
                      value={newNoteContent}
                      onChange={(e) => setNewNoteContent(e.target.value)}
                      rows={2}
                      placeholder="Escreva suas reflexões sobre o livro..."
                      className="w-full rounded-xl border border-stone-200 p-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-sky-500/30"
                    />
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 text-amber-50 text-xs font-medium cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Adicionar nota
                      </button>
                    </div>
                  </form>

                  <div className="space-y-2 max-h-56 overflow-y-auto">
                    {selectedBook.notes.map((n) => (
                      <div
                        key={n.id}
                        className="p-2.5 rounded-xl border border-stone-200/80 bg-stone-50 flex items-start justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-stone-900">{n.title}</p>
                          {n.content && (
                            <p className="text-xs text-stone-700 mt-0.5 whitespace-pre-line">
                              {n.content}
                            </p>
                          )}
                        </div>
                        <button
                          onClick={() => void handleDeleteNote(n.id)}
                          className="p-1 text-stone-400 hover:text-rose-600 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {entriesMap.has(selectedBook.id) && (
                <div className="flex justify-end pt-2">
                  <button
                    onClick={async () => {
                      await onDeleteEntry(selectedBook.id);
                      setSelectedBook(null);
                    }}
                    className="inline-flex items-center gap-1.5 text-xs text-rose-600 hover:text-rose-700 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remover livro do meu diário
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
