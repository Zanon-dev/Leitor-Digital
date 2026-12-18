export type HighlightColor = 'yellow' | 'green' | 'blue' | 'pink' | 'orange';
export type NoteColor = 'amber' | 'cream' | 'sky' | 'emerald' | 'rose';
export type FolderColor = 'amber' | 'stone' | 'sky' | 'emerald' | 'rose' | 'violet';
export type QuoteCategory = 'conceito' | 'argumento' | 'referencia' | 'duvida' | 'inspiracao';
export type ReaderTheme = 'paper' | 'light' | 'dark';
export type ReaderTool = 'select' | 'highlight' | 'note' | 'pen' | 'marker' | 'eraser';
export type BookFormat = 'pdf' | 'epub';

export interface Folder {
  id: string;
  name: string;
  color: FolderColor;
  createdAt: number;
}

export interface NormalizedRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const MAX_CLOUD_PDF_BOOKS = 5;
export const MAX_CLOUD_PDF_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB

export interface Book {
  id: string;
  title: string;
  author: string;
  fileName: string;
  fileSize: number;
  totalPages: number;
  currentPage: number;
  coverDataUrl?: string;
  folderId?: string | null;
  tags: string[];
  format?: BookFormat;
  epubCfi?: string;
  pdfInCloud?: boolean;
  addedAt: number;
  lastOpenedAt: number;
  finishedAt?: number;
}

export interface BookFile {
  bookId: string;
  data: ArrayBuffer;
}

export interface Highlight {
  id: string;
  bookId: string;
  pageNumber: number;
  color: HighlightColor;
  text: string;
  rects: NormalizedRect[];
  cfiRange?: string;
  note?: string;
  createdAt: number;
}

export interface PageNote {
  id: string;
  bookId: string;
  pageNumber: number;
  x: number;
  y: number;
  width: number;
  height: number;
  title: string;
  content: string;
  color: NoteColor;
  minimized: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface InkPoint {
  x: number;
  y: number;
}

export interface InkStroke {
  id: string;
  bookId: string;
  pageNumber: number;
  tool: 'pen' | 'marker';
  color: string;
  width: number;
  points: InkPoint[];
  createdAt: number;
}

export interface QuoteCard {
  id: string;
  bookId: string;
  pageNumber: number;
  title?: string;
  quote: string;
  commentary: string;
  category: QuoteCategory;
  tags: string[];
  highlightId?: string;
  createdAt: number;
  updatedAt: number;
}

export interface ReadingGoals {
  enabled: boolean;
  dailyPagesEnabled: boolean;
  dailyPagesTarget: number;
  dailyMinutesEnabled: boolean;
  dailyMinutesTarget: number;
  yearlyBooksEnabled: boolean;
  yearlyBooksTarget: number;
  updatedAt: number;
}

export interface DailyReadingLog {
  date: string; // Local YYYY-MM-DD
  pagesRead: number;
  secondsRead: number;
  bookIds: string[];
  updatedAt: number;
}

export type CatalogReadStatus = 'none' | 'want_to_read' | 'reading' | 'read';

export interface CatalogHighlight {
  id: string;
  text: string;
  page?: string;
  color: HighlightColor;
  createdAt: number;
}

export interface CatalogNote {
  id: string;
  title: string;
  content: string;
  createdAt: number;
  updatedAt: number;
}

export interface CatalogBookEntry {
  id: string;
  title: string;
  authors: string[];
  publishYear?: number;
  coverUrl?: string;
  description?: string;
  subjects?: string[];
  pageCount?: number;
  status: CatalogReadStatus;
  rating: number;
  review: string;
  readAt?: number;
  notes: CatalogNote[];
  highlights: CatalogHighlight[];
  updatedAt: number;
}

export const DEFAULT_READING_GOALS: ReadingGoals = {
  enabled: true,
  dailyPagesEnabled: true,
  dailyPagesTarget: 20,
  dailyMinutesEnabled: true,
  dailyMinutesTarget: 30,
  yearlyBooksEnabled: true,
  yearlyBooksTarget: 12,
  updatedAt: 0,
};

export interface LocalBackupPayload {
  version: number;
  exportedAt: number;
  books: Book[];
  folders?: Folder[];
  highlights: Highlight[];
  notes: PageNote[];
  strokes: InkStroke[];
  quotes: QuoteCard[];
  readingGoals?: ReadingGoals;
  readingLogs?: DailyReadingLog[];
}

export const FOLDER_COLORS: Record<
  FolderColor,
  { label: string; swatch: string; icon: string; activeBg: string; pillBg: string }
> = {
  amber: {
    label: 'Âmbar',
    swatch: '#f59e0b',
    icon: '#d97706',
    activeBg: 'bg-amber-100 border-amber-400 text-amber-950',
    pillBg: 'bg-amber-50/80 border-amber-200/80 text-stone-800 hover:border-amber-400',
  },
  stone: {
    label: 'Grafite',
    swatch: '#57534e',
    icon: '#57534e',
    activeBg: 'bg-stone-200 border-stone-500 text-stone-950',
    pillBg: 'bg-stone-100/90 border-stone-300/80 text-stone-800 hover:border-stone-400',
  },
  sky: {
    label: 'Azul',
    swatch: '#0ea5e9',
    icon: '#0284c7',
    activeBg: 'bg-sky-100 border-sky-400 text-sky-950',
    pillBg: 'bg-sky-50/80 border-sky-200/80 text-stone-800 hover:border-sky-400',
  },
  emerald: {
    label: 'Verde',
    swatch: '#10b981',
    icon: '#059669',
    activeBg: 'bg-emerald-100 border-emerald-400 text-emerald-950',
    pillBg: 'bg-emerald-50/80 border-emerald-200/80 text-stone-800 hover:border-emerald-400',
  },
  rose: {
    label: 'Rosa',
    swatch: '#f43f5e',
    icon: '#e11d48',
    activeBg: 'bg-rose-100 border-rose-400 text-rose-950',
    pillBg: 'bg-rose-50/80 border-rose-200/80 text-stone-800 hover:border-rose-400',
  },
  violet: {
    label: 'Violeta',
    swatch: '#8b5cf6',
    icon: '#7c3aed',
    activeBg: 'bg-violet-100 border-violet-400 text-violet-950',
    pillBg: 'bg-violet-50/80 border-violet-200/80 text-stone-800 hover:border-violet-400',
  },
};

export const HIGHLIGHT_COLORS: Record<
  HighlightColor,
  { label: string; bg: string; swatch: string; border: string }
> = {
  yellow: {
    label: 'Amarelo',
    bg: 'rgba(254, 240, 138, 0.85)',
    swatch: '#facc15',
    border: '#eab308',
  },
  green: {
    label: 'Verde',
    bg: 'rgba(134, 239, 172, 0.75)',
    swatch: '#4ade80',
    border: '#22c55e',
  },
  blue: {
    label: 'Azul',
    bg: 'rgba(147, 197, 253, 0.72)',
    swatch: '#60a5fa',
    border: '#3b82f6',
  },
  pink: {
    label: 'Rosa',
    bg: 'rgba(249, 168, 212, 0.72)',
    swatch: '#f472b6',
    border: '#ec4899',
  },
  orange: {
    label: 'Laranja',
    bg: 'rgba(253, 186, 116, 0.78)',
    swatch: '#fb923c',
    border: '#f97316',
  },
};

export const NOTE_COLORS: Record<
  NoteColor,
  { label: string; cardBg: string; headerBg: string; border: string; swatch: string; pin: string }
> = {
  amber: {
    label: 'Post-it',
    cardBg: '#fef9c3',
    headerBg: '#fef08a',
    border: '#eab308',
    swatch: '#fde047',
    pin: '#ca8a04',
  },
  cream: {
    label: 'Papel',
    cardBg: '#faf7f0',
    headerBg: '#f0e9db',
    border: '#c7bba3',
    swatch: '#e8dec8',
    pin: '#78716c',
  },
  sky: {
    label: 'Azul',
    cardBg: '#e0f2fe',
    headerBg: '#bae6fd',
    border: '#38bdf8',
    swatch: '#7dd3fc',
    pin: '#0284c7',
  },
  emerald: {
    label: 'Menta',
    cardBg: '#dcfce7',
    headerBg: '#bbf7d0',
    border: '#4ade80',
    swatch: '#86efac',
    pin: '#16a34a',
  },
  rose: {
    label: 'Rosa',
    cardBg: '#ffe4e6',
    headerBg: '#fecdd3',
    border: '#fb7185',
    swatch: '#fda4af',
    pin: '#e11d48',
  },
};

export const QUOTE_CATEGORIES: Record<
  QuoteCategory,
  { label: string; badgeClass: string }
> = {
  conceito: {
    label: 'Conceito-chave',
    badgeClass: 'bg-amber-100 text-amber-900 border-amber-300',
  },
  argumento: {
    label: 'Argumento',
    badgeClass: 'bg-sky-100 text-sky-900 border-sky-300',
  },
  referencia: {
    label: 'Referência',
    badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  },
  duvida: {
    label: 'Dúvida / Crítica',
    badgeClass: 'bg-rose-100 text-rose-900 border-rose-300',
  },
  inspiracao: {
    label: 'Inspiração',
    badgeClass: 'bg-violet-100 text-violet-900 border-violet-300',
  },
};
