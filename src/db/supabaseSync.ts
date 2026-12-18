import { supabase } from '../lib/supabase';
import type {
  Book,
  DailyReadingLog,
  Folder,
  FolderColor,
  Highlight,
  HighlightColor,
  InkPoint,
  InkStroke,
  NormalizedRect,
  NoteColor,
  PageNote,
  QuoteCard,
  QuoteCategory,
  ReadingGoals,
} from '../types';
import {
  getBookFile,
  getDB,
  getReadingGoals,
  listReadingLogs,
  saveReadingGoals,
} from './database';

function getStoragePath(userId: string, bookId: string): string {
  return `${userId}/${bookId}.pdf`;
}

// --- Mappers (App <-> Supabase snake_case) ---
function toDbFolder(userId: string, f: Folder) {
  return {
    id: f.id,
    user_id: userId,
    name: f.name,
    color: f.color,
    created_at: f.createdAt,
  };
}

function fromDbFolder(row: Record<string, unknown>): Folder {
  return {
    id: String(row.id),
    name: String(row.name),
    color: (row.color as FolderColor) ?? 'amber',
    createdAt: Number(row.created_at),
  };
}

function toDbBook(userId: string, b: Book) {
  return {
    id: b.id,
    user_id: userId,
    title: b.title,
    author: b.author,
    file_name: b.fileName,
    file_size: b.fileSize,
    total_pages: b.totalPages,
    current_page: b.currentPage,
    cover_data_url: b.coverDataUrl ?? null,
    folder_id: b.folderId ?? null,
    tags: b.tags ?? [],
    storage_path: getStoragePath(userId, b.id),
    added_at: b.addedAt,
    last_opened_at: b.lastOpenedAt,
    finished_at: b.finishedAt ?? null,
  };
}

function fromDbBook(row: Record<string, unknown>): Book {
  return {
    id: String(row.id),
    title: String(row.title),
    author: String(row.author ?? ''),
    fileName: String(row.file_name),
    fileSize: Number(row.file_size ?? 0),
    totalPages: Number(row.total_pages ?? 1),
    currentPage: Number(row.current_page ?? 1),
    coverDataUrl: row.cover_data_url ? String(row.cover_data_url) : undefined,
    folderId: row.folder_id ? String(row.folder_id) : null,
    tags: Array.isArray(row.tags) ? (row.tags as string[]) : [],
    addedAt: Number(row.added_at),
    lastOpenedAt: Number(row.last_opened_at),
    finishedAt: row.finished_at != null ? Number(row.finished_at) : undefined,
  };
}

function toDbHighlight(userId: string, h: Highlight) {
  return {
    id: h.id,
    user_id: userId,
    book_id: h.bookId,
    page_number: h.pageNumber,
    color: h.color,
    text: h.text,
    rects: h.rects,
    note: h.note ?? null,
    created_at: h.createdAt,
  };
}

function fromDbHighlight(row: Record<string, unknown>): Highlight {
  return {
    id: String(row.id),
    bookId: String(row.book_id),
    pageNumber: Number(row.page_number),
    color: (row.color as HighlightColor) ?? 'yellow',
    text: String(row.text),
    rects: Array.isArray(row.rects) ? (row.rects as NormalizedRect[]) : [],
    note: row.note ? String(row.note) : undefined,
    createdAt: Number(row.created_at),
  };
}

function toDbNote(userId: string, n: PageNote) {
  return {
    id: n.id,
    user_id: userId,
    book_id: n.bookId,
    page_number: n.pageNumber,
    x: n.x,
    y: n.y,
    width: n.width,
    height: n.height,
    title: n.title,
    content: n.content,
    color: n.color,
    minimized: n.minimized,
    created_at: n.createdAt,
    updated_at: n.updatedAt,
  };
}

function fromDbNote(row: Record<string, unknown>): PageNote {
  return {
    id: String(row.id),
    bookId: String(row.book_id),
    pageNumber: Number(row.page_number),
    x: Number(row.x),
    y: Number(row.y),
    width: Number(row.width),
    height: Number(row.height),
    title: String(row.title ?? ''),
    content: String(row.content ?? ''),
    color: (row.color as NoteColor) ?? 'amber',
    minimized: Boolean(row.minimized),
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at),
  };
}

function toDbStroke(userId: string, s: InkStroke) {
  return {
    id: s.id,
    user_id: userId,
    book_id: s.bookId,
    page_number: s.pageNumber,
    tool: s.tool,
    color: s.color,
    width: s.width,
    points: s.points,
    created_at: s.createdAt,
  };
}

function fromDbStroke(row: Record<string, unknown>): InkStroke {
  return {
    id: String(row.id),
    bookId: String(row.book_id),
    pageNumber: Number(row.page_number),
    tool: row.tool === 'marker' ? 'marker' : 'pen',
    color: String(row.color),
    width: Number(row.width),
    points: Array.isArray(row.points) ? (row.points as InkPoint[]) : [],
    createdAt: Number(row.created_at),
  };
}

function toDbQuote(userId: string, q: QuoteCard) {
  return {
    id: q.id,
    user_id: userId,
    book_id: q.bookId,
    page_number: q.pageNumber,
    title: q.title ?? null,
    quote: q.quote,
    commentary: q.commentary,
    category: q.category,
    tags: q.tags ?? [],
    highlight_id: q.highlightId ?? null,
    created_at: q.createdAt,
    updated_at: q.updatedAt,
  };
}

function fromDbQuote(row: Record<string, unknown>): QuoteCard {
  return {
    id: String(row.id),
    bookId: String(row.book_id),
    pageNumber: Number(row.page_number),
    title: row.title ? String(row.title) : undefined,
    quote: String(row.quote),
    commentary: String(row.commentary ?? ''),
    category: (row.category as QuoteCategory) ?? 'conceito',
    tags: Array.isArray(row.tags) ? (row.tags as string[]) : [],
    highlightId: row.highlight_id ? String(row.highlight_id) : undefined,
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at),
  };
}

function toDbGoals(userId: string, g: ReadingGoals) {
  return {
    user_id: userId,
    enabled: g.enabled,
    daily_pages_enabled: g.dailyPagesEnabled,
    daily_pages_target: g.dailyPagesTarget,
    daily_minutes_enabled: g.dailyMinutesEnabled,
    daily_minutes_target: g.dailyMinutesTarget,
    yearly_books_enabled: g.yearlyBooksEnabled,
    yearly_books_target: g.yearlyBooksTarget,
    updated_at: g.updatedAt,
  };
}

function fromDbGoals(row: Record<string, unknown>): ReadingGoals {
  return {
    enabled: row.enabled !== undefined ? Boolean(row.enabled) : true,
    dailyPagesEnabled: Boolean(row.daily_pages_enabled),
    dailyPagesTarget: Number(row.daily_pages_target ?? 20),
    dailyMinutesEnabled: Boolean(row.daily_minutes_enabled),
    dailyMinutesTarget: Number(row.daily_minutes_target ?? 30),
    yearlyBooksEnabled: Boolean(row.yearly_books_enabled),
    yearlyBooksTarget: Number(row.yearly_books_target ?? 12),
    updatedAt: Number(row.updated_at ?? 0),
  };
}

function toDbDailyLog(userId: string, l: DailyReadingLog) {
  return {
    user_id: userId,
    date: l.date,
    pages_read: l.pagesRead,
    seconds_read: l.secondsRead,
    book_ids: l.bookIds,
    updated_at: l.updatedAt,
  };
}

function fromDbDailyLog(row: Record<string, unknown>): DailyReadingLog {
  return {
    date: String(row.date),
    pagesRead: Number(row.pages_read ?? 0),
    secondsRead: Number(row.seconds_read ?? 0),
    bookIds: Array.isArray(row.book_ids) ? (row.book_ids as string[]) : [],
    updatedAt: Number(row.updated_at ?? 0),
  };
}

async function getCurrentUserId(): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.user?.id ?? null;
}

// --- Full Bidirectional Sync on Login ---
export async function syncWithSupabase(userId: string): Promise<void> {
  if (!supabase) return;

  const [
    foldersRes,
    booksRes,
    highlightsRes,
    notesRes,
    strokesRes,
    quotesRes,
    goalsRes,
    logsRes,
  ] = await Promise.all([
    supabase.from('folders').select('*').eq('user_id', userId),
    supabase.from('books').select('*').eq('user_id', userId),
    supabase.from('highlights').select('*').eq('user_id', userId),
    supabase.from('page_notes').select('*').eq('user_id', userId),
    supabase.from('ink_strokes').select('*').eq('user_id', userId),
    supabase.from('quote_cards').select('*').eq('user_id', userId),
    supabase.from('reading_goals').select('*').eq('user_id', userId).maybeSingle(),
    supabase.from('daily_reading_logs').select('*').eq('user_id', userId),
  ]);

  const db = await getDB();

  // Merge remote -> local IndexedDB, and push local-only items -> remote
  const remoteFolders = (foldersRes.data ?? []).map(fromDbFolder);
  const localFolders = await db.getAll('folders');
  const remoteFolderIds = new Set(remoteFolders.map((f) => f.id));
  const localOnlyFolders = localFolders.filter((f) => !remoteFolderIds.has(f.id));
  if (localOnlyFolders.length > 0) {
    await supabase.from('folders').upsert(localOnlyFolders.map((f) => toDbFolder(userId, f)));
  }

  const remoteBooks = (booksRes.data ?? []).map(fromDbBook);
  const localBooks = await db.getAll('books');
  const remoteBookIds = new Set(remoteBooks.map((b) => b.id));
  const localOnlyBooks = localBooks.filter((b) => !remoteBookIds.has(b.id));
  if (localOnlyBooks.length > 0) {
    await supabase.from('books').upsert(localOnlyBooks.map((b) => toDbBook(userId, b)));
    for (const b of localOnlyBooks) {
      const fileData = await getBookFile(b.id);
      if (fileData) {
        await supabase.storage
          .from('book-files')
          .upload(getStoragePath(userId, b.id), fileData, {
            contentType: 'application/pdf',
            upsert: true,
          });
      }
    }
  }

  const remoteHighlights = (highlightsRes.data ?? []).map(fromDbHighlight);
  const localHighlights = await db.getAll('highlights');
  const remoteHighlightIds = new Set(remoteHighlights.map((h) => h.id));
  const localOnlyHighlights = localHighlights.filter((h) => !remoteHighlightIds.has(h.id));
  if (localOnlyHighlights.length > 0) {
    await supabase
      .from('highlights')
      .upsert(localOnlyHighlights.map((h) => toDbHighlight(userId, h)));
  }

  const remoteNotes = (notesRes.data ?? []).map(fromDbNote);
  const localNotes = await db.getAll('notes');
  const remoteNoteIds = new Set(remoteNotes.map((n) => n.id));
  const localOnlyNotes = localNotes.filter((n) => !remoteNoteIds.has(n.id));
  if (localOnlyNotes.length > 0) {
    await supabase.from('page_notes').upsert(localOnlyNotes.map((n) => toDbNote(userId, n)));
  }

  const remoteStrokes = (strokesRes.data ?? []).map(fromDbStroke);
  const localStrokes = await db.getAll('strokes');
  const remoteStrokeIds = new Set(remoteStrokes.map((s) => s.id));
  const localOnlyStrokes = localStrokes.filter((s) => !remoteStrokeIds.has(s.id));
  if (localOnlyStrokes.length > 0) {
    await supabase.from('ink_strokes').upsert(localOnlyStrokes.map((s) => toDbStroke(userId, s)));
  }

  const remoteQuotes = (quotesRes.data ?? []).map(fromDbQuote);
  const localQuotes = await db.getAll('quotes');
  const remoteQuoteIds = new Set(remoteQuotes.map((q) => q.id));
  const localOnlyQuotes = localQuotes.filter((q) => !remoteQuoteIds.has(q.id));
  if (localOnlyQuotes.length > 0) {
    await supabase.from('quote_cards').upsert(localOnlyQuotes.map((q) => toDbQuote(userId, q)));
  }

  // Write remote items into local IndexedDB (keep newer local book currentPage if higher/newer)
  const localBooksMap = new Map(localBooks.map((b) => [b.id, b]));
  const tx = db.transaction(
    ['folders', 'books', 'highlights', 'notes', 'strokes', 'quotes', 'readingLogs'],
    'readwrite'
  );
  for (const f of remoteFolders) await tx.objectStore('folders').put(f);
  for (const b of remoteBooks) {
    const local = localBooksMap.get(b.id);
    if (local && local.lastOpenedAt > b.lastOpenedAt) {
      await tx.objectStore('books').put(local);
    } else {
      await tx.objectStore('books').put(b);
    }
  }
  for (const h of remoteHighlights) await tx.objectStore('highlights').put(h);
  for (const n of remoteNotes) await tx.objectStore('notes').put(n);
  for (const s of remoteStrokes) await tx.objectStore('strokes').put(s);
  for (const q of remoteQuotes) await tx.objectStore('quotes').put(q);

  const remoteLogs = (logsRes.data ?? []).map(fromDbDailyLog);
  const localLogs = await listReadingLogs();
  const remoteLogDates = new Set(remoteLogs.map((l) => l.date));
  const localOnlyLogs = localLogs.filter((l) => !remoteLogDates.has(l.date));
  if (localOnlyLogs.length > 0) {
    await supabase
      .from('daily_reading_logs')
      .upsert(localOnlyLogs.map((l) => toDbDailyLog(userId, l)));
  }
  for (const l of remoteLogs) {
    await tx.objectStore('readingLogs').put(l);
  }
  await tx.done;

  // Reading goals
  const localGoals = await getReadingGoals();
  if (goalsRes.data) {
    const remoteGoals = fromDbGoals(goalsRes.data);
    if (remoteGoals.updatedAt >= localGoals.updatedAt) {
      await saveReadingGoals(remoteGoals);
    } else {
      await supabase.from('reading_goals').upsert(toDbGoals(userId, localGoals));
    }
  } else if (localGoals.updatedAt > 0) {
    await supabase.from('reading_goals').upsert(toDbGoals(userId, localGoals));
  }
}

// --- Granular Cloud Mutations (called safely alongside local IndexedDB writes) ---
export async function cloudUpsertFolder(folder: Folder): Promise<void> {
  const userId = await getCurrentUserId();
  if (!supabase || !userId) return;
  await supabase.from('folders').upsert(toDbFolder(userId, folder));
}

export async function cloudDeleteFolder(folderId: string): Promise<void> {
  const userId = await getCurrentUserId();
  if (!supabase || !userId) return;
  await supabase.from('folders').delete().eq('id', folderId).eq('user_id', userId);
}

export async function cloudUpsertBook(book: Book, fileBuffer?: ArrayBuffer): Promise<void> {
  const userId = await getCurrentUserId();
  if (!supabase || !userId) return;
  await supabase.from('books').upsert(toDbBook(userId, book));
  if (fileBuffer) {
    await supabase.storage
      .from('book-files')
      .upload(getStoragePath(userId, book.id), fileBuffer, {
        contentType: 'application/pdf',
        upsert: true,
      });
  }
}

export async function cloudDeleteBook(bookId: string): Promise<void> {
  const userId = await getCurrentUserId();
  if (!supabase || !userId) return;
  await supabase.from('books').delete().eq('id', bookId).eq('user_id', userId);
  await supabase.storage.from('book-files').remove([getStoragePath(userId, bookId)]);
}

export async function cloudDownloadBookFile(bookId: string): Promise<ArrayBuffer | null> {
  const userId = await getCurrentUserId();
  if (!supabase || !userId) return null;
  const { data, error } = await supabase.storage
    .from('book-files')
    .download(getStoragePath(userId, bookId));
  if (error || !data) return null;
  const buffer = await data.arrayBuffer();
  const db = await getDB();
  await db.put('files', { bookId, data: buffer });
  return buffer;
}

export async function cloudUpsertHighlight(h: Highlight): Promise<void> {
  const userId = await getCurrentUserId();
  if (!supabase || !userId) return;
  await supabase.from('highlights').upsert(toDbHighlight(userId, h));
}

export async function cloudDeleteHighlight(id: string): Promise<void> {
  const userId = await getCurrentUserId();
  if (!supabase || !userId) return;
  await supabase.from('highlights').delete().eq('id', id).eq('user_id', userId);
}

export async function cloudUpsertNote(n: PageNote): Promise<void> {
  const userId = await getCurrentUserId();
  if (!supabase || !userId) return;
  await supabase.from('page_notes').upsert(toDbNote(userId, n));
}

export async function cloudDeleteNote(id: string): Promise<void> {
  const userId = await getCurrentUserId();
  if (!supabase || !userId) return;
  await supabase.from('page_notes').delete().eq('id', id).eq('user_id', userId);
}

export async function cloudUpsertStroke(s: InkStroke): Promise<void> {
  const userId = await getCurrentUserId();
  if (!supabase || !userId) return;
  await supabase.from('ink_strokes').upsert(toDbStroke(userId, s));
}

export async function cloudDeleteStroke(id: string): Promise<void> {
  const userId = await getCurrentUserId();
  if (!supabase || !userId) return;
  await supabase.from('ink_strokes').delete().eq('id', id).eq('user_id', userId);
}

export async function cloudUpsertQuote(q: QuoteCard): Promise<void> {
  const userId = await getCurrentUserId();
  if (!supabase || !userId) return;
  await supabase.from('quote_cards').upsert(toDbQuote(userId, q));
}

export async function cloudDeleteQuote(id: string): Promise<void> {
  const userId = await getCurrentUserId();
  if (!supabase || !userId) return;
  await supabase.from('quote_cards').delete().eq('id', id).eq('user_id', userId);
}

export async function cloudUpsertReadingGoals(g: ReadingGoals): Promise<void> {
  const userId = await getCurrentUserId();
  if (!supabase || !userId) return;
  await supabase.from('reading_goals').upsert(toDbGoals(userId, g));
}

export async function cloudUpsertDailyLog(l: DailyReadingLog): Promise<void> {
  const userId = await getCurrentUserId();
  if (!supabase || !userId) return;
  await supabase.from('daily_reading_logs').upsert(toDbDailyLog(userId, l));
}
