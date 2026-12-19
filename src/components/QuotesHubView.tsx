import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  Copy,
  Download,
  Pencil,
  Quote,
  Search,
  Tag,
  Trash2,
} from 'lucide-react';
import {
  QUOTE_CATEGORIES,
  type Book,
  type QuoteCard,
  type QuoteCategory,
} from '../types';
import {
  downloadTextFile,
  exportAllQuotesToMarkdown,
  formatAbntQuote,
} from '../utils/exportUtils';
import { QuoteModal } from './QuoteModal';
import { useDialog } from './DialogProvider';

interface QuotesHubViewProps {
  books: Book[];
  quotes: QuoteCard[];
  onSaveQuote: (q: QuoteCard) => void;
  onDeleteQuote: (id: string) => void;
  onJumpToBookPage: (book: Book, page: number) => void;
}

export const QuotesHubView: React.FC<QuotesHubViewProps> = ({
  books,
  quotes,
  onSaveQuote,
  onDeleteQuote,
  onJumpToBookPage,
}) => {
  const { confirm } = useDialog();
  const [search, setSearch] = useState('');
  const [selectedBookId, setSelectedBookId] = useState<string>('all');
  const [selectedCategory, setSelectedCategory] = useState<QuoteCategory | 'all'>('all');
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingQuote, setEditingQuote] = useState<QuoteCard | null>(null);

  const booksById = useMemo(() => new Map(books.map((b) => [b.id, b])), [books]);

  const allTags = useMemo(() => {
    const set = new Set<string>();
    quotes.forEach((q) => q.tags.forEach((t) => set.add(t)));
    return Array.from(set).sort();
  }, [quotes]);

  const filteredQuotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return quotes.filter((card) => {
      if (selectedBookId !== 'all' && card.bookId !== selectedBookId) return false;
      if (selectedCategory !== 'all' && card.category !== selectedCategory) return false;
      if (selectedTag && !card.tags.includes(selectedTag)) return false;
      if (q) {
        const book = booksById.get(card.bookId);
        const hay = [
          card.quote,
          card.commentary,
          ...card.tags,
          book?.title ?? '',
          book?.author ?? '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [quotes, search, selectedBookId, selectedCategory, selectedTag, booksById]);

  const handleExportMd = () => {
    const md = exportAllQuotesToMarkdown(filteredQuotes, booksById);
    downloadTextFile(md, `fichamento-geral-${new Date().toISOString().slice(0, 10)}.md`);
  };

  return (
    <div className="p-4 sm:p-6 md:p-10 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-700 mb-1">
            Fichamento Local
          </p>
          <h1 className="font-display text-4xl md:text-5xl text-stone-900 leading-none">
            Central de Citações
          </h1>
          <p className="text-stone-500 text-sm mt-2">
            {quotes.length === 0
              ? 'Suas citações fichadas em todos os livros aparecerão organizadas aqui.'
              : `${quotes.length} ${quotes.length === 1 ? 'citação fichada' : 'citações fichadas'} em sua biblioteca.`}
          </p>
        </div>

        {quotes.length > 0 && (
          <button
            onClick={handleExportMd}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-amber-50 text-sm font-medium shadow-xs cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Exportar Markdown (.md)
          </button>
        )}
      </div>

      {quotes.length === 0 ? (
        <div className="bg-white/70 border border-stone-200 rounded-3xl p-14 text-center">
          <div className="w-14 h-14 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center mx-auto mb-4">
            <Quote className="w-7 h-7" />
          </div>
          <h2 className="font-display text-2xl text-stone-900 mb-2">
            Nenhuma citação fichada ainda
          </h2>
          <p className="text-stone-500 text-sm max-w-md mx-auto leading-relaxed">
            Abra um livro na sua estante, selecione qualquer trecho do PDF e clique em{' '}
            <strong>Fichar</strong> para guardar a citação com página, categoria, tags e seu
            comentário.
          </p>
        </div>
      ) : (
        <>
          {/* Filters Bar */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-5">
            <div className="relative">
              <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar citação, comentário ou tag..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-amber-400"
              />
            </div>

            <select
              value={selectedBookId}
              onChange={(e) => setSelectedBookId(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl bg-white border border-stone-200 text-sm text-stone-700 focus:outline-none focus:ring-2 focus:ring-amber-400"
            >
              <option value="all">Todos os livros</option>
              {books.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.title}
                </option>
              ))}
            </select>

            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value as QuoteCategory | 'all')}
              className="px-3.5 py-2.5 rounded-xl bg-white border border-stone-200 text-sm text-stone-700 focus:outline-none focus:ring-2 focus:ring-amber-400"
            >
              <option value="all">Todas as categorias</option>
              {(Object.keys(QUOTE_CATEGORIES) as QuoteCategory[]).map((cat) => (
                <option key={cat} value={cat}>
                  {QUOTE_CATEGORIES[cat].label}
                </option>
              ))}
            </select>
          </div>

          {/* Tags Strip */}
          {allTags.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 mb-6">
              <span className="text-xs text-stone-400 flex items-center gap-1">
                <Tag className="w-3.5 h-3.5" /> Temas:
              </span>
              <button
                onClick={() => setSelectedTag(null)}
                className={`px-2.5 py-1 rounded-full text-xs cursor-pointer ${
                  selectedTag === null
                    ? 'bg-amber-200 text-amber-950 font-medium'
                    : 'bg-stone-200/70 text-stone-600 hover:bg-stone-200'
                }`}
              >
                Todos
              </button>
              {allTags.map((t) => (
                <button
                  key={t}
                  onClick={() => setSelectedTag(selectedTag === t ? null : t)}
                  className={`px-2.5 py-1 rounded-full text-xs cursor-pointer ${
                    selectedTag === t
                      ? 'bg-amber-200 text-amber-950 font-medium'
                      : 'bg-stone-200/70 text-stone-600 hover:bg-stone-200'
                  }`}
                >
                  #{t}
                </button>
              ))}
            </div>
          )}

          {/* Quote Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {filteredQuotes.map((card) => {
              const book = booksById.get(card.bookId);
              const cat = QUOTE_CATEGORIES[card.category] ?? QUOTE_CATEGORIES.conceito;
              return (
                <article
                  key={card.id}
                  className="bg-white rounded-2xl border border-stone-200/90 p-5 shadow-2xs hover:shadow-md transition flex flex-col"
                >
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="min-w-0">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-semibold border mb-1.5 ${cat.badgeClass}`}
                      >
                        {cat.label}
                      </span>
                      <h3 className="font-editorial font-semibold text-sm text-stone-900 truncate">
                        {book?.title ?? 'Livro removido'}
                      </h3>
                      <p className="text-[11px] text-stone-500">
                        {book?.author ?? ''} · Página {card.pageNumber}
                      </p>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => {
                          navigator.clipboard?.writeText(formatAbntQuote(card, book));
                          setCopiedId(card.id);
                          setTimeout(() => setCopiedId(null), 1600);
                        }}
                        title="Copiar citação com referência"
                        className="p-1.5 rounded-lg hover:bg-stone-100 text-stone-500 hover:text-stone-900 cursor-pointer"
                      >
                        {copiedId === card.id ? (
                          <Check className="w-4 h-4 text-emerald-600" />
                        ) : (
                          <Copy className="w-4 h-4" />
                        )}
                      </button>
                      <button
                        onClick={() => setEditingQuote(card)}
                        title="Editar"
                        className="p-1.5 rounded-lg hover:bg-stone-100 text-stone-500 hover:text-stone-900 cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        onClick={async () => {
                          const ok = await confirm({
                            title: 'Excluir fichamento',
                            message: 'Tem certeza que deseja excluir este fichamento de citação?',
                            detail: 'Esta ação não pode ser desfeita.',
                            confirmLabel: 'Excluir fichamento',
                            cancelLabel: 'Cancelar',
                            variant: 'danger',
                            icon: 'trash',
                          });
                          if (ok) {
                            onDeleteQuote(card.id);
                          }
                        }}
                        title="Excluir"
                        className="p-1.5 rounded-lg hover:bg-rose-50 text-stone-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {card.title && (
                    <h4 className="font-semibold text-sm text-stone-900 mb-2 leading-snug">
                      {card.title}
                    </h4>
                  )}

                  <blockquote className="font-editorial text-base text-stone-800 leading-relaxed border-l-3 border-amber-400 pl-3.5 py-0.5 italic mb-3">
                    "{card.quote}"
                  </blockquote>

                  {card.commentary && (
                    <p className="text-xs text-stone-600 leading-relaxed bg-stone-50 rounded-xl p-3 mb-3">
                      {card.commentary}
                    </p>
                  )}

                  <div className="mt-auto pt-3 border-t border-stone-100 flex items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1">
                      {card.tags.map((t) => (
                        <span
                          key={t}
                          className="px-2 py-0.5 rounded-full bg-stone-100 text-stone-600 text-[10px] font-medium"
                        >
                          #{t}
                        </span>
                      ))}
                    </div>

                    {book && (
                      <button
                        onClick={() => onJumpToBookPage(book, card.pageNumber)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-amber-800 hover:text-amber-950 shrink-0 cursor-pointer"
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        Ir para p. {card.pageNumber}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}

      {editingQuote && (
        <QuoteModal
          bookId={editingQuote.bookId}
          bookTitle={booksById.get(editingQuote.bookId)?.title ?? 'Livro'}
          initialPage={editingQuote.pageNumber}
          existing={editingQuote}
          onSave={onSaveQuote}
          onClose={() => setEditingQuote(null)}
        />
      )}
    </div>
  );
};
