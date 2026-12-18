import React, { useState } from 'react';
import { BookMarked, X } from 'lucide-react';
import { QUOTE_CATEGORIES, type QuoteCard, type QuoteCategory } from '../types';

interface QuoteModalProps {
  bookId: string;
  bookTitle: string;
  initialPage: number;
  initialQuote?: string;
  initialHighlightId?: string;
  existing?: QuoteCard | null;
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
  onSave,
  onClose,
}) => {
  const [quote, setQuote] = useState(existing?.quote ?? initialQuote);
  const [commentary, setCommentary] = useState(existing?.commentary ?? '');
  const [pageNumber, setPageNumber] = useState(existing?.pageNumber ?? initialPage);
  const [category, setCategory] = useState<QuoteCategory>(existing?.category ?? 'conceito');
  const [tagsInput, setTagsInput] = useState(existing?.tags.join(', ') ?? '');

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

  return (
    <div
      className="fixed inset-0 z-50 bg-stone-900/45 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <form
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
        className="bg-[#faf7f0] border border-stone-200 rounded-2xl shadow-2xl w-full max-w-xl p-6"
      >
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-700 mb-1">
              <BookMarked className="w-3.5 h-3.5" />
              {existing ? 'Editar Fichamento' : 'Novo Fichamento de Citação'}
            </div>
            <h3 className="font-editorial text-lg font-semibold text-stone-900 line-clamp-1">
              {bookTitle}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-stone-200/70 text-stone-500 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1.5">
              Trecho / Citação
            </label>
            <textarea
              value={quote}
              onChange={(e) => setQuote(e.target.value)}
              rows={4}
              placeholder="Cole ou digite a citação exata do livro..."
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

        <div className="flex justify-end gap-2 mt-6 pt-4 border-t border-stone-200/80">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-sm text-stone-600 hover:bg-stone-200/60 cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="px-5 py-2 rounded-xl text-sm font-medium bg-stone-900 text-amber-50 hover:bg-stone-800 cursor-pointer shadow-xs"
          >
            Salvar fichamento
          </button>
        </div>
      </form>
    </div>
  );
};
