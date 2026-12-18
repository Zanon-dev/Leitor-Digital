import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type {
  Book,
  BookFile,
  Folder,
  Highlight,
  InkStroke,
  LocalBackupPayload,
  PageNote,
  QuoteCard,
} from '../types';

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
}

const DB_NAME = 'folio-leitor-digital-db';
const DB_VERSION = 2;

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
}

export async function updateBook(book: Book): Promise<void> {
  const db = await getDB();
  await db.put('books', book);
}

export async function getBookFile(bookId: string): Promise<ArrayBuffer | null> {
  const db = await getDB();
  const record = await db.get('files', bookId);
  return record ? record.data : null;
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
}

export async function deleteHighlight(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('highlights', id);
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
}

export async function deleteNote(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('notes', id);
}

// --- Ink Strokes ---
export async function getStrokesByBook(bookId: string): Promise<InkStroke[]> {
  const db = await getDB();
  return db.getAllFromIndex('strokes', 'by-book', bookId);
}

export async function saveStroke(stroke: InkStroke): Promise<void> {
  const db = await getDB();
  await db.put('strokes', stroke);
}

export async function deleteStroke(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('strokes', id);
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
}

export async function deleteQuote(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('quotes', id);
}

// --- Local Backup & Export ---
export async function exportLocalBackup(): Promise<LocalBackupPayload> {
  const db = await getDB();
  const [books, folders, highlights, notes, strokes, quotes] = await Promise.all([
    db.getAll('books'),
    db.getAll('folders'),
    db.getAll('highlights'),
    db.getAll('notes'),
    db.getAll('strokes'),
    db.getAll('quotes'),
  ]);
  return {
    version: 2,
    exportedAt: Date.now(),
    books,
    folders,
    highlights,
    notes,
    strokes,
    quotes,
  };
}

export async function importLocalBackup(payload: LocalBackupPayload): Promise<{
  highlights: number;
  notes: number;
  quotes: number;
  strokes: number;
}> {
  const db = await getDB();
  const tx = db.transaction(['folders', 'highlights', 'notes', 'strokes', 'quotes'], 'readwrite');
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
  await tx.done;
  return {
    highlights: payload.highlights?.length ?? 0,
    notes: payload.notes?.length ?? 0,
    quotes: payload.quotes?.length ?? 0,
    strokes: payload.strokes?.length ?? 0,
  };
}
