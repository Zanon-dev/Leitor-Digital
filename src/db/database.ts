import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import {
  DEFAULT_READING_GOALS,
  type Book,
  type BookFile,
  type CatalogBookEntry,
  type DailyReadingLog,
  type Folder,
  type Highlight,
  type InkStroke,
  type LocalBackupPayload,
  type PageNote,
  type QuoteCard,
  type ReadingGoals,
} from '../types';
import {
  cloudDeleteBook,
  cloudDeleteCatalogEntry,
  cloudDeleteFolder,
  cloudDeleteHighlight,
  cloudDeleteNote,
  cloudDeleteQuote,
  cloudDeleteStroke,
  cloudDownloadBookFile,
  cloudRemoveBookPdf,
  cloudUploadBookPdf,
  cloudUpsertBook,
  cloudUpsertCatalogEntry,
  cloudUpsertDailyLog,
  cloudUpsertFolder,
  cloudUpsertHighlight,
  cloudUpsertNote,
  cloudUpsertQuote,
  cloudUpsertReadingGoals,
  cloudUpsertStroke,
} from './supabaseSync';

interface FolioDB extends DBSchema {
  books: {
    key: string;
    value: Book;
    indexes: { 'by-lastOpened': number };
  };
  folders: {
    key: string;
    value: Folder;
  };
  files: {
    key: string;
    value: BookFile;
  };
  highlights: {
    key: string;
    value: Highlight;
    indexes: { 'by-book': string };
  };
  notes: {
    key: string;
    value: PageNote;
    indexes: { 'by-book': string };
  };
  strokes: {
    key: string;
    value: InkStroke;
    indexes: { 'by-book': string };
  };
  quotes: {
    key: string;
    value: QuoteCard;
    indexes: { 'by-book': string };
  };
  settings: {
    key: string;
    value: { key: string; value: ReadingGoals };
  };
  readingLogs: {
    key: string;
    value: DailyReadingLog;
  };
  catalogEntries: {
    key: string;
    value: CatalogBookEntry;
  };
}

const DB_NAME = 'folio-leitor-digital-db';
const DB_VERSION = 4;

let dbPromise: Promise<IDBPDatabase<FolioDB>> | null = null;

export function getDB(): Promise<IDBPDatabase<FolioDB>> {
  if (!dbPromise) {
    dbPromise = openDB<FolioDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('books')) {
          const bookStore = db.createObjectStore('books', { keyPath: 'id' });
          bookStore.createIndex('by-lastOpened', 'lastOpenedAt');
        }
        if (!db.objectStoreNames.contains('folders')) {
          db.createObjectStore('folders', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('files')) {
          db.createObjectStore('files', { keyPath: 'bookId' });
        }
        if (!db.objectStoreNames.contains('highlights')) {
          const store = db.createObjectStore('highlights', { keyPath: 'id' });
          store.createIndex('by-book', 'bookId');
        }
        if (!db.objectStoreNames.contains('notes')) {
          const store = db.createObjectStore('notes', { keyPath: 'id' });
          store.createIndex('by-book', 'bookId');
        }
        if (!db.objectStoreNames.contains('strokes')) {
          const store = db.createObjectStore('strokes', { keyPath: 'id' });
          store.createIndex('by-book', 'bookId');
        }
        if (!db.objectStoreNames.contains('quotes')) {
          const store = db.createObjectStore('quotes', { keyPath: 'id' });
          store.createIndex('by-book', 'bookId');
        }
        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('readingLogs')) {
          db.createObjectStore('readingLogs', { keyPath: 'date' });
        }
        if (!db.objectStoreNames.contains('catalogEntries')) {
          db.createObjectStore('catalogEntries', { keyPath: 'id' });
        }
      },
    });
  }
  return dbPromise;
}

// --- Folders ---
export async function listFolders(): Promise<Folder[]> {
  const db = await getDB();
  const folders = await db.getAll('folders');
  return folders.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}

export async function saveFolder(folder: Folder): Promise<void> {
  const db = await getDB();
  await db.put('folders', folder);
  void cloudUpsertFolder(folder);
}

export async function deleteFolder(folderId: string): Promise<void> {
  const db = await getDB();
  const tx = db.transaction(['folders', 'books'], 'readwrite');
  await tx.objectStore('folders').delete(folderId);
  const allBooks = await tx.objectStore('books').getAll();
  for (const book of allBooks) {
    if (book.folderId === folderId) {
      await tx.objectStore('books').put({ ...book, folderId: null });
    }
  }
  await tx.done;
  void cloudDeleteFolder(folderId);
}

// --- Books ---
export async function listBooks(): Promise<Book[]> {
  const db = await getDB();
  const books = await db.getAll('books');
  return books.sort((a, b) => b.lastOpenedAt - a.lastOpenedAt);
}

export async function saveBookWithFile(book: Book, data: ArrayBuffer): Promise<void> {
  const db = await getDB();
  const tx = db.transaction(['books', 'files'], 'readwrite');
  await tx.objectStore('books').put(book);
  await tx.objectStore('files').put({ bookId: book.id, data });
  await tx.done;
  void cloudUpsertBook(book, data);
}

export async function updateBook(book: Book): Promise<void> {
  const db = await getDB();
  await db.put('books', book);
  void cloudUpsertBook(book);
}

export async function getBookFile(bookId: string): Promise<ArrayBuffer | null> {
  const db = await getDB();
  const record = await db.get('files', bookId);
  if (record) return record.data;
  return cloudDownloadBookFile(bookId);
}

export async function saveLocalBookFile(bookId: string, data: ArrayBuffer): Promise<void> {
  const db = await getDB();
  await db.put('files', { bookId, data });
}

export async function setBookPdfInCloud(
  book: Book,
  enable: boolean
): Promise<{
  ok: boolean;
  book: Book;
  reason?: 'quota' | 'size' | 'missing_local' | 'auth' | 'error';
}> {
  const db = await getDB();
  if (!enable) {
    const removed = await cloudRemoveBookPdf(book);
    if (!removed) return { ok: false, book, reason: 'error' };
    const updated = { ...book, pdfInCloud: false };
    await db.put('books', updated);
    return { ok: true, book: updated };
  }

  const fileRecord = await db.get('files', book.id);
  if (!fileRecord) {
    return { ok: false, book, reason: 'missing_local' };
  }

  const res = await cloudUploadBookPdf(book, fileRecord.data);
  if (!res.ok) {
    return { ok: false, book, reason: res.reason };
  }
  const updated = { ...book, pdfInCloud: true };
  await db.put('books', updated);
  return { ok: true, book: updated };
}

export async function deleteBookCascade(bookId: string): Promise<void> {
  const db = await getDB();
  const tx = db.transaction(
    ['books', 'files', 'highlights', 'notes', 'strokes', 'quotes'],
    'readwrite'
  );
  await tx.objectStore('books').delete(bookId);
  await tx.objectStore('files').delete(bookId);

  const stores: Array<'highlights' | 'notes' | 'strokes' | 'quotes'> = [
    'highlights',
    'notes',
    'strokes',
    'quotes',
  ];
  for (const storeName of stores) {
    const index = tx.objectStore(storeName).index('by-book');
    const keys = await index.getAllKeys(bookId);
    for (const key of keys) {
      await tx.objectStore(storeName).delete(key);
    }
  }
  await tx.done;
  void cloudDeleteBook(bookId);
}

// --- Highlights ---
export async function getHighlightsByBook(bookId: string): Promise<Highlight[]> {
  const db = await getDB();
  const list = await db.getAllFromIndex('highlights', 'by-book', bookId);
  return list.sort((a, b) => a.pageNumber - b.pageNumber || a.createdAt - b.createdAt);
}

export async function getAllHighlights(): Promise<Highlight[]> {
  const db = await getDB();
  return db.getAll('highlights');
}

export async function saveHighlight(highlight: Highlight): Promise<void> {
  const db = await getDB();
  await db.put('highlights', highlight);
  void cloudUpsertHighlight(highlight);
}

export async function deleteHighlight(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('highlights', id);
  void cloudDeleteHighlight(id);
}

// --- On-page Notes ---
export async function getNotesByBook(bookId: string): Promise<PageNote[]> {
  const db = await getDB();
  const list = await db.getAllFromIndex('notes', 'by-book', bookId);
  return list.sort((a, b) => a.pageNumber - b.pageNumber || a.createdAt - b.createdAt);
}

export async function getAllNotes(): Promise<PageNote[]> {
  const db = await getDB();
  return db.getAll('notes');
}

export async function saveNote(note: PageNote): Promise<void> {
  const db = await getDB();
  await db.put('notes', note);
  void cloudUpsertNote(note);
}

export async function deleteNote(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('notes', id);
  void cloudDeleteNote(id);
}

// --- Ink Strokes ---
export async function getStrokesByBook(bookId: string): Promise<InkStroke[]> {
  const db = await getDB();
  return db.getAllFromIndex('strokes', 'by-book', bookId);
}

export async function saveStroke(stroke: InkStroke): Promise<void> {
  const db = await getDB();
  await db.put('strokes', stroke);
  void cloudUpsertStroke(stroke);
}

export async function deleteStroke(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('strokes', id);
  void cloudDeleteStroke(id);
}

// --- Quote Cards (Fichamentos) ---
export async function getQuotesByBook(bookId: string): Promise<QuoteCard[]> {
  const db = await getDB();
  const list = await db.getAllFromIndex('quotes', 'by-book', bookId);
  return list.sort((a, b) => a.pageNumber - b.pageNumber || b.createdAt - a.createdAt);
}

export async function getAllQuotes(): Promise<QuoteCard[]> {
  const db = await getDB();
  const list = await db.getAll('quotes');
  return list.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function saveQuote(quote: QuoteCard): Promise<void> {
  const db = await getDB();
  await db.put('quotes', quote);
  void cloudUpsertQuote(quote);
}

export async function deleteQuote(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('quotes', id);
  void cloudDeleteQuote(id);
}

// --- Reading Goals & Daily Logs ---
export function getLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export async function getReadingGoals(): Promise<ReadingGoals> {
  const db = await getDB();
  const rec = await db.get('settings', 'readingGoals');
  if (!rec) return { ...DEFAULT_READING_GOALS };
  return { ...DEFAULT_READING_GOALS, ...rec.value };
}

export async function saveReadingGoals(goals: ReadingGoals): Promise<void> {
  const db = await getDB();
  const payload = { ...goals, updatedAt: Date.now() };
  await db.put('settings', {
    key: 'readingGoals',
    value: payload,
  });
  void cloudUpsertReadingGoals(payload);
}

export async function listReadingLogs(): Promise<DailyReadingLog[]> {
  const db = await getDB();
  const list = await db.getAll('readingLogs');
  return list.sort((a, b) => a.date.localeCompare(b.date));
}

export async function recordReadingActivity(params: {
  date?: string;
  pagesDelta?: number;
  secondsDelta?: number;
  bookId?: string;
}): Promise<DailyReadingLog> {
  const db = await getDB();
  const dateKey = params.date ?? getLocalDateKey();
  const tx = db.transaction('readingLogs', 'readwrite');
  const existing = await tx.store.get(dateKey);
  const bookIds = new Set(existing?.bookIds ?? []);
  if (params.bookId) bookIds.add(params.bookId);

  const updated: DailyReadingLog = {
    date: dateKey,
    pagesRead: Math.max(0, (existing?.pagesRead ?? 0) + (params.pagesDelta ?? 0)),
    secondsRead: Math.max(0, (existing?.secondsRead ?? 0) + (params.secondsDelta ?? 0)),
    bookIds: Array.from(bookIds),
    updatedAt: Date.now(),
  };
  await tx.store.put(updated);
  await tx.done;
  void cloudUpsertDailyLog(updated);
  return updated;
}

// --- Local Backup & Export ---
export async function exportLocalBackup(): Promise<LocalBackupPayload> {
  const db = await getDB();
  const [books, folders, highlights, notes, strokes, quotes, readingGoals, readingLogs] =
    await Promise.all([
      db.getAll('books'),
      db.getAll('folders'),
      db.getAll('highlights'),
      db.getAll('notes'),
      db.getAll('strokes'),
      db.getAll('quotes'),
      getReadingGoals(),
      db.getAll('readingLogs'),
    ]);
  return {
    version: 3,
    exportedAt: Date.now(),
    books,
    folders,
    highlights,
    notes,
    strokes,
    quotes,
    readingGoals,
    readingLogs,
  };
}

export async function importLocalBackup(payload: LocalBackupPayload): Promise<{
  highlights: number;
  notes: number;
  quotes: number;
  strokes: number;
}> {
  const db = await getDB();
  const tx = db.transaction(
    ['folders', 'highlights', 'notes', 'strokes', 'quotes', 'settings', 'readingLogs'],
    'readwrite'
  );
  for (const f of payload.folders ?? []) {
    await tx.objectStore('folders').put(f);
  }
  for (const h of payload.highlights ?? []) {
    await tx.objectStore('highlights').put(h);
  }
  for (const n of payload.notes ?? []) {
    await tx.objectStore('notes').put(n);
  }
  for (const s of payload.strokes ?? []) {
    await tx.objectStore('strokes').put(s);
  }
  for (const q of payload.quotes ?? []) {
    await tx.objectStore('quotes').put(q);
  }
  if (payload.readingGoals) {
    await tx.objectStore('settings').put({
      key: 'readingGoals',
      value: { ...DEFAULT_READING_GOALS, ...payload.readingGoals },
    });
  }
  for (const log of payload.readingLogs ?? []) {
    await tx.objectStore('readingLogs').put(log);
  }
  await tx.done;
  return {
    highlights: payload.highlights?.length ?? 0,
    notes: payload.notes?.length ?? 0,
    quotes: payload.quotes?.length ?? 0,
    strokes: payload.strokes?.length ?? 0,
  };
}

// --- Catalog Entries (Letterboxd-style) ---
export async function listCatalogEntries(): Promise<CatalogBookEntry[]> {
  const db = await getDB();
  const entries = await db.getAll('catalogEntries');
  return entries.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function saveCatalogEntry(entry: CatalogBookEntry): Promise<void> {
  const db = await getDB();
  await db.put('catalogEntries', entry);
  void cloudUpsertCatalogEntry(entry);
}

export async function deleteCatalogEntry(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('catalogEntries', id);
  void cloudDeleteCatalogEntry(id);
}
