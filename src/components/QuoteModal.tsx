import React, { useEffect, useState } from 'react';
import { BookMarked, CheckCircle2, Highlighter, X } from 'lucide-react';
import { QUOTE_CATEGORIES, type QuoteCard, type QuoteCategory } from '../types';

interface QuoteModalProps {
  bookId: string;
  bookTitle: string;
  initialPage: number;
  initialQuote?: string;
  initialHighlightId?: string;
  existing?: QuoteCard | null;
  layout?: 'side' | 'center';
  justSavedFromHighlight?: boolean;
  onSave: (quote: QuoteCard) => void;
  onClose: () => void;
}

export const QuoteModal: React.FC<QuoteModalProps> = ({
  bookId,
  bookTitle,
  initialPage,
  initialQuote = '',
  initialHighlightId,
  existing,
  layout = 'center',
  justSavedFromHighlight = false,
  onSave,
  onClose,
}) => {
  const [title, setTitle] = useState(existing?.title ?? '');
  const [quote, setQuote] = useState(existing?.quote ?? initialQuote);
  const [commentary, setCommentary] = useState(existing?.commentary ?? '');
  const [pageNumber, setPageNumber] = useState(existing?.pageNumber ?? initialPage);
  const [category, setCategory] = useState<QuoteCategory>(existing?.category ?? 'conceito');
  const [tagsInput, setTagsInput] = useState(existing?.tags.join(', ') ?? '');

  // Sync fields when a highlight in the PDF populates or updates the active quote
  useEffect(() => {
    if (existing) {
      setTitle(existing.title ?? '');
      setQuote(existing.quote);
      setCommentary(existing.commentary);
      setPageNumber(existing.pageNumber);
      setCategory(existing.category);
      setTagsInput(existing.tags.join(', '));
    } else {
      setQuote(initialQuote);
      setPageNumber(initialPage);
    }
  }, [existing, initialQuote, initialPage]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quote.trim()) return;
    const now = Date.now();
    const tags = tagsInput
      .split(',')
      .map((t) => t.trim().replace(/^#/, ''))
      .filter(Boolean);

    const card: QuoteCard = {
      id: existing?.id ?? crypto.randomUUID(),
      bookId,
      pageNumber: Math.max(1, Number(pageNumber) || 1),
      title: title.trim() || undefined,
      quote: quote.trim(),
      commentary: commentary.trim(),
      category,
      tags,
      highlightId: existing?.highlightId ?? initialHighlightId,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    onSave(card);
    onClose();
  };

  const formContent = (
    <form
      onClick={(e) => e.stopPropagation()}
      onSubmit={handleSubmit}
      className={
        layout === 'side'
          ? 'bg-[#faf7f0] border-l border-stone-200 shadow-2xl w-full max-w-md h-full flex flex-col overflow-hidden animate-dialog-panel'
          : 'bg-[#faf7f0] border border-stone-200 rounded-2xl shadow-2xl w-full max-w-xl p-6 animate-dialog-panel'
      }
    >
      <div className={layout === 'side' ? 'p-5 pb-4 border-b border-stone-200/80' : 'mb-5'}>
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-700 mb-1">
              <BookMarked className="w-3.5 h-3.5 shrink-0" />
              {existing ? 'Editar Fichamento' : 'Novo Fichamento de Citação'}
            </div>
            <h3 className="font-editorial text-lg font-semibold text-stone-900 line-clamp-1">
              {bookTitle}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="p-1.5 rounded-lg hover:bg-stone-200/70 text-stone-500 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {layout === 'side' && !existing && (
          <div className="hidden lg:flex mt-3 items-start gap-2 px-3 py-2 rounded-xl bg-amber-100/80 border border-amber-300/70 text-amber-950 text-xs leading-relaxed">
            <Highlighter className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <span>
              Grife qualquer trecho no livro ao lado para preenchê-lo e salvá-lo automaticamente nas suas citações.
            </span>
          </div>
        )}

        {justSavedFromHighlight && (
          <div className="mt-3 flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-100/80 border border-emerald-300/70 text-emerald-900 text-xs font-medium">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>Trecho grifado e salvo nas citações! Você pode adicionar título ou comentário abaixo.</span>
          </div>
        )}
      </div>

      <div className={layout === 'side' ? 'flex-1 overflow-y-auto p-5 space-y-4' : 'space-y-4'}>
        <div>
          <label className="block text-xs font-medium text-stone-600 mb-1.5">
            Título <span className="text-stone-400 font-normal">(opcional)</span>
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ex: Definição de autonomia, Ideia central do cap. 3..."
            className="w-full px-3.5 py-2 rounded-xl bg-white border border-stone-200 text-sm text-stone-800 focus:outline-none focus:ring-2 focus:ring-amber-400"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-stone-600 mb-1.5">
            Trecho / Citação
          </label>
          <textarea
            value={quote}
            onChange={(e) => setQuote(e.target.value)}
            rows={4}
            placeholder="Grife um trecho no livro ao lado ou digite a citação..."
            className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-stone-200 font-editorial text-sm text-stone-800 leading-relaxed focus:outline-none focus:ring-2 focus:ring-amber-400"
            required
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1.5">Página</label>
            <input
              type="number"
              min={1}
              value={pageNumber}
              onChange={(e) => setPageNumber(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-xl bg-white border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-amber-400"
              required
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-stone-600 mb-1.5">Categoria</label>
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(QUOTE_CATEGORIES) as QuoteCategory[]).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition cursor-pointer ${
                    category === cat
                      ? QUOTE_CATEGORIES[cat].badgeClass + ' ring-2 ring-stone-900/15'
                      : 'bg-white border-stone-200 text-stone-600 hover:bg-stone-50'
                  }`}
                >
                  {QUOTE_CATEGORIES[cat].label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-stone-600 mb-1.5">
            Seu comentário / síntese (opcional)
          </label>
          <textarea
            value={commentary}
            onChange={(e) => setCommentary(e.target.value)}
            rows={3}
            placeholder="Por que essa citação importa? Como ela se conecta às suas ideias?"
            className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-stone-200 text-sm text-stone-800 focus:outline-none focus:ring-2 focus:ring-amber-400"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-stone-600 mb-1.5">
            Tags / Temas (separados por vírgula)
          </label>
          <input
            type="text"
            value={tagsInput}
            onChange={(e) => setTagsInput(e.target.value)}
            placeholder="epistemologia, capítulo 2, tese"
            className="w-full px-3.5 py-2 rounded-xl bg-white border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-amber-400"
          />
        </div>
      </div>

      <div
        className={
          layout === 'side'
            ? 'px-5 py-4 pb-safe bg-[#f3efe5]/85 border-t border-stone-200/80 flex justify-end gap-2 shrink-0'
            : 'flex justify-end gap-2 mt-6 pt-4 border-t border-stone-200/80'
        }
      >
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 rounded-xl text-sm text-stone-600 hover:bg-stone-200/60 cursor-pointer"
        >
          {justSavedFromHighlight ? 'Fechar' : 'Cancelar'}
        </button>
        <button
          type="submit"
          className="px-5 py-2 rounded-xl text-sm font-medium bg-stone-900 text-amber-50 hover:bg-stone-800 cursor-pointer shadow-xs"
        >
          {existing ? 'Salvar alterações' : 'Salvar fichamento'}
        </button>
      </div>
    </form>
  );

  if (layout === 'side') {
    return (
      <div
        className="fixed inset-0 lg:inset-y-0 lg:left-auto lg:right-0 z-50 lg:z-40 w-full lg:max-w-md bg-stone-950/50 lg:bg-transparent backdrop-blur-xs lg:backdrop-blur-none pointer-events-auto flex justify-end"
        onClick={onClose}
      >
        {formContent}
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-stone-900/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div className="w-full max-w-xl max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        {formContent}
      </div>
    </div>
  );
};
