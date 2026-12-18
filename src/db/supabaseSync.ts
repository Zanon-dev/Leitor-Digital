import { supabase } from '../lib/supabase';
import {
  MAX_CLOUD_PDF_BOOKS,
  MAX_CLOUD_PDF_SIZE_BYTES,
  type Book,
  type BookFormat,
  type CatalogBookEntry,
  type CatalogHighlight,
  type CatalogNote,
  type CatalogReadStatus,
  type DailyReadingLog,
  type Folder,
  type FolderColor,
  type Highlight,
  type HighlightColor,
  type InkPoint,
  type InkStroke,
  type NormalizedRect,
  type NoteColor,
  type PageNote,
  type QuoteCard,
  type QuoteCategory,
  type ReadingGoals,
} from '../types';
import {
  getBookFile,
  getDB,
  getReadingGoals,
  listReadingLogs,
  saveReadingGoals,
} from './database';

function getBookFormat(book: Pick<Book, 'format' | 'fileName'>): BookFormat {
  if (book.format === 'epub') return 'epub';
  if (book.fileName.toLowerCase().endsWith('.epub')) return 'epub';
  return 'pdf';
}

function getStoragePath(
  userId: string,
  book: Pick<Book, 'id' | 'format' | 'fileName'>
): string {
  const ext = getBookFormat(book);
  return `${userId}/${book.id}.${ext}`;
}

function getBookContentType(book: Pick<Book, 'format' | 'fileName'>): string {
  return getBookFormat(book) === 'epub' ? 'application/epub+zip' : 'application/pdf';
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
    storage_path: b.pdfInCloud ? getStoragePath(userId, b) : null,
    format: getBookFormat(b),
    epub_cfi: b.epubCfi ?? null,
    pdf_in_cloud: Boolean(b.pdfInCloud),
    added_at: b.addedAt,
    last_opened_at: b.lastOpenedAt,
    finished_at: b.finishedAt ?? null,
  };
}

function fromDbBook(row: Record<string, unknown>): Book {
  const fileName = String(row.file_name);
  const format: BookFormat =
    row.format === 'epub' || fileName.toLowerCase().endsWith('.epub') ? 'epub' : 'pdf';
  return {
    id: String(row.id),
    title: String(row.title),
    author: String(row.author ?? ''),
    fileName,
    fileSize: Number(row.file_size ?? 0),
    totalPages: Number(row.total_pages ?? 1),
    currentPage: Number(row.current_page ?? 1),
    coverDataUrl: row.cover_data_url ? String(row.cover_data_url) : undefined,
    folderId: row.folder_id ? String(row.folder_id) : null,
    tags: Array.isArray(row.tags) ? (row.tags as string[]) : [],
    format,
    epubCfi: row.epub_cfi ? String(row.epub_cfi) : undefined,
    pdfInCloud: row.pdf_in_cloud != null ? Boolean(row.pdf_in_cloud) : Boolean(row.storage_path),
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
    cfi_range: h.cfiRange ?? null,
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
    cfiRange: row.cfi_range ? String(row.cfi_range) : undefined,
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

function toDbCatalogEntry(userId: string, c: CatalogBookEntry) {
  return {
    id: c.id,
    user_id: userId,
    title: c.title,
    authors: c.authors,
    publish_year: c.publishYear ?? null,
    cover_url: c.coverUrl ?? null,
    description: c.description ?? null,
    subjects: c.subjects ?? [],
    page_count: c.pageCount ?? null,
    status: c.status,
    rating: c.rating,
    review: c.review,
    read_at: c.readAt ?? null,
    notes: c.notes,
    highlights: c.highlights,
    updated_at: c.updatedAt,
  };
}

function fromDbCatalogEntry(row: Record<string, unknown>): CatalogBookEntry {
  return {
    id: String(row.id),
    title: String(row.title),
    authors: Array.isArray(row.authors) ? (row.authors as string[]) : [],
    publishYear: row.publish_year != null ? Number(row.publish_year) : undefined,
    coverUrl: row.cover_url ? String(row.cover_url) : undefined,
    description: row.description ? String(row.description) : undefined,
    subjects: Array.isArray(row.subjects) ? (row.subjects as string[]) : [],
    pageCount: row.page_count != null ? Number(row.page_count) : undefined,
    status: (row.status as CatalogReadStatus) ?? 'none',
    rating: Number(row.rating ?? 0),
    review: String(row.review ?? ''),
    readAt: row.read_at != null ? Number(row.read_at) : undefined,
    notes: Array.isArray(row.notes) ? (row.notes as CatalogNote[]) : [],
    highlights: Array.isArray(row.highlights) ? (row.highlights as CatalogHighlight[]) : [],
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
    catalogRes,
  ] = await Promise.all([
    supabase.from('folders').select('*').eq('user_id', userId),
    supabase.from('books').select('*').eq('user_id', userId),
    supabase.from('highlights').select('*').eq('user_id', userId),
    supabase.from('page_notes').select('*').eq('user_id', userId),
    supabase.from('ink_strokes').select('*').eq('user_id', userId),
    supabase.from('quote_cards').select('*').eq('user_id', userId),
    supabase.from('reading_goals').select('*').eq('user_id', userId).maybeSingle(),
    supabase.from('daily_reading_logs').select('*').eq('user_id', userId),
    supabase.from('catalog_entries').select('*').eq('user_id', userId),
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
    let cloudPdfCount = remoteBooks.filter((b) => b.pdfInCloud).length;
    const preparedLocalBooks: Book[] = [];

    for (const b of localOnlyBooks) {
      let pdfInCloud = false;
      const wantsCloud = b.pdfInCloud !== false;
      if (wantsCloud && b.fileSize <= MAX_CLOUD_PDF_SIZE_BYTES && cloudPdfCount < MAX_CLOUD_PDF_BOOKS) {
        const fileData = await getBookFile(b.id);
        if (fileData && fileData.byteLength <= MAX_CLOUD_PDF_SIZE_BYTES) {
          const { error: uploadError } = await supabase.storage
            .from('book-files')
            .upload(getStoragePath(userId, b), fileData, {
              contentType: getBookContentType(b),
              upsert: true,
            });
          if (!uploadError) {
            pdfInCloud = true;
            cloudPdfCount++;
          }
        }
      }
      const updatedLocal = { ...b, pdfInCloud };
      preparedLocalBooks.push(updatedLocal);
      if (b.pdfInCloud !== pdfInCloud) {
        await db.put('books', updatedLocal);
      }
    }

    await supabase.from('books').upsert(preparedLocalBooks.map((b) => toDbBook(userId, b)));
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
    [
      'folders',
      'books',
      'highlights',
      'notes',
      'strokes',
      'quotes',
      'readingLogs',
      'catalogEntries',
    ],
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
  const remoteCatalog = (catalogRes.data ?? []).map(fromDbCatalogEntry);
  const localCatalog = await db.getAll('catalogEntries');
  const localCatalogMap = new Map(localCatalog.map((c) => [c.id, c]));
  const remoteCatalogIds = new Set(remoteCatalog.map((c) => c.id));
  const localOnlyCatalog = localCatalog.filter((c) => !remoteCatalogIds.has(c.id));
  if (localOnlyCatalog.length > 0) {
    await supabase
      .from('catalog_entries')
      .upsert(localOnlyCatalog.map((c) => toDbCatalogEntry(userId, c)));
  }
  for (const c of remoteCatalog) {
    const local = localCatalogMap.get(c.id);
    if (local && local.updatedAt > c.updatedAt) {
      await tx.objectStore('catalogEntries').put(local);
    } else {
      await tx.objectStore('catalogEntries').put(c);
    }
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
  if (book.pdfInCloud && fileBuffer && fileBuffer.byteLength <= MAX_CLOUD_PDF_SIZE_BYTES) {
    await supabase.storage
      .from('book-files')
      .upload(getStoragePath(userId, book), fileBuffer, {
        contentType: getBookContentType(book),
        upsert: true,
      });
  }
}

export type CloudPdfUploadResult =
  | { ok: true }
  | { ok: false; reason: 'quota' | 'size' | 'auth' | 'error' };

export async function cloudUploadBookPdf(
  book: Book,
  fileBuffer: ArrayBuffer
): Promise<CloudPdfUploadResult> {
  const userId = await getCurrentUserId();
  if (!supabase || !userId) return { ok: false, reason: 'auth' };
  if (fileBuffer.byteLength > MAX_CLOUD_PDF_SIZE_BYTES) {
    return { ok: false, reason: 'size' };
  }

  const { count, error: countError } = await supabase
    .from('books')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('pdf_in_cloud', true)
    .neq('id', book.id);

  if (countError) return { ok: false, reason: 'error' };
  if ((count ?? 0) >= MAX_CLOUD_PDF_BOOKS) {
    return { ok: false, reason: 'quota' };
  }

  const { error: uploadError } = await supabase.storage
    .from('book-files')
    .upload(getStoragePath(userId, book), fileBuffer, {
      contentType: getBookContentType(book),
      upsert: true,
    });
  if (uploadError) return { ok: false, reason: 'error' };

  await supabase.from('books').upsert(toDbBook(userId, { ...book, pdfInCloud: true }));
  return { ok: true };
}

export async function cloudRemoveBookPdf(book: Book): Promise<boolean> {
  const userId = await getCurrentUserId();
  if (!supabase || !userId) return false;
  await supabase.storage.from('book-files').remove([getStoragePath(userId, book)]);
  const { error } = await supabase
    .from('books')
    .upsert(toDbBook(userId, { ...book, pdfInCloud: false }));
  return !error;
}

export async function cloudDeleteBook(bookId: string): Promise<void> {
  const userId = await getCurrentUserId();
  if (!supabase || !userId) return;
  await supabase.from('books').delete().eq('id', bookId).eq('user_id', userId);
  await supabase.storage
    .from('book-files')
    .remove([`${userId}/${bookId}.pdf`, `${userId}/${bookId}.epub`]);
}

export async function cloudDownloadBookFile(bookId: string): Promise<ArrayBuffer | null> {
  const userId = await getCurrentUserId();
  if (!supabase || !userId) return null;
  const db = await getDB();
  const book = await db.get('books', bookId);
  const path = book ? getStoragePath(userId, book) : `${userId}/${bookId}.pdf`;
  const { data, error } = await supabase.storage.from('book-files').download(path);
  if (error || !data) return null;
  const buffer = await data.arrayBuffer();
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

export async function cloudUpsertCatalogEntry(c: CatalogBookEntry): Promise<void> {
  const userId = await getCurrentUserId();
  if (!supabase || !userId) return;
  await supabase.from('catalog_entries').upsert(toDbCatalogEntry(userId, c));
}

export async function cloudDeleteCatalogEntry(id: string): Promise<void> {
  const userId = await getCurrentUserId();
  if (!supabase || !userId) return;
  await supabase.from('catalog_entries').delete().eq('id', id).eq('user_id', userId);
}
