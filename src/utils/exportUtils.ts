import {
  QUOTE_CATEGORIES,
  type Book,
  type Highlight,
  type PageNote,
  type QuoteCard,
} from '../types';

export function downloadTextFile(content: string, fileName: string, mimeType = 'text/markdown;charset=utf-8') {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function formatAbntQuote(quote: QuoteCard, book?: Book): string {
  const author = book?.author ? book.author.toUpperCase() : 'AUTOR DESCONHECIDO';
  const title = book?.title ?? 'Obra sem título';
  return `"${quote.quote.trim()}" (${author}, ${title}, p. ${quote.pageNumber}).`;
}

export function exportBookStudyToMarkdown(
  book: Book,
  quotes: QuoteCard[],
  highlights: Highlight[],
  notes: PageNote[]
): string {
  const lines: string[] = [];
  lines.push(`# Fichamento: ${book.title}`);
  lines.push(`**Autor:** ${book.author}  `);
  lines.push(`**Progresso:** Página ${book.currentPage} de ${book.totalPages}  `);
  lines.push(`**Exportado em:** ${new Date().toLocaleDateString('pt-BR')}`);
  lines.push('');

  if (quotes.length > 0) {
    lines.push('## Citações Fichadas');
    lines.push('');
    for (const q of quotes) {
      const cat = QUOTE_CATEGORIES[q.category]?.label ?? q.category;
      const tags = q.tags.length > 0 ? ` | Tags: ${q.tags.map((t) => `#${t}`).join(' ')}` : '';
      const titleSuffix = q.title ? ` — ${q.title}` : '';
      lines.push(`### Página ${q.pageNumber} — ${cat}${titleSuffix}${tags}`);
      lines.push(`> "${q.quote.trim()}"`);
      if (q.commentary.trim()) {
        lines.push('');
        lines.push(`**Comentário:** ${q.commentary.trim()}`);
      }
      lines.push('');
    }
  }

  if (notes.length > 0) {
    lines.push('## Blocos de Anotações na Página');
    lines.push('');
    for (const n of notes) {
      lines.push(`### Página ${n.pageNumber} — ${n.title || 'Anotação'}`);
      lines.push(n.content.trim() || '_Sem texto_');
      lines.push('');
    }
  }

  if (highlights.length > 0) {
    lines.push('## Grifos');
    lines.push('');
    for (const h of highlights) {
      lines.push(`- **p. ${h.pageNumber}:** "${h.text.trim()}"`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

export function exportAllQuotesToMarkdown(quotes: QuoteCard[], booksById: Map<string, Book>): string {
  const lines: string[] = [];
  lines.push('# Fichamento Geral — Leitor digital');
  lines.push(`Exportado em ${new Date().toLocaleDateString('pt-BR')} (${quotes.length} citações)`);
  lines.push('');

  const grouped = new Map<string, QuoteCard[]>();
  for (const q of quotes) {
    const arr = grouped.get(q.bookId) ?? [];
    arr.push(q);
    grouped.set(q.bookId, arr);
  }

  for (const [bookId, list] of grouped.entries()) {
    const book = booksById.get(bookId);
    lines.push(`## ${book ? `${book.title} — ${book.author}` : 'Livro removido'}`);
    lines.push('');
    const sorted = [...list].sort((a, b) => a.pageNumber - b.pageNumber);
    for (const q of sorted) {
      const cat = QUOTE_CATEGORIES[q.category]?.label ?? q.category;
      const tags = q.tags.length > 0 ? ` (${q.tags.map((t) => `#${t}`).join(', ')})` : '';
      const titlePrefix = q.title ? ` **${q.title}** —` : '';
      lines.push(`- **p. ${q.pageNumber}** [${cat}]${titlePrefix}${tags}:`);
      lines.push(`  > "${q.quote.trim()}"`);
      if (q.commentary.trim()) {
        lines.push(`  - *Nota:* ${q.commentary.trim()}`);
      }
    }
    lines.push('');
  }

  return lines.join('\n');
}
