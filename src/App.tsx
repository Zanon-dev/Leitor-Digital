import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BookMarked, BookOpen, Download, HardDrive, Library } from 'lucide-react';
import type { Book, Folder, Highlight, PageNote, QuoteCard } from './types';
import {
  deleteBookCascade,
  deleteFolder,
  deleteQuote,
  getAllHighlights,
  getAllNotes,
  getAllQuotes,
  listBooks,
  listFolders,
  saveBookWithFile,
  saveFolder,
  saveQuote,
  updateBook,
} from './db/database';
import { extractPdfMetadata } from './utils/pdfUtils';
import { LibraryView } from './components/LibraryView';
import { ReaderView } from './components/ReaderView';
import { QuotesHubView } from './components/QuotesHubView';
import { BackupView } from './components/BackupView';

type AppTab = 'library' | 'quotes' | 'backup';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('library');
  const [books, setBooks] = useState<Book[]>([]);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [highlights, setHighlights] = useState<Highlight[]>([]);
  const [notes, setNotes] = useState<PageNote[]>([]);
  const [quotes, setQuotes] = useState<QuoteCard[]>([]);
  const [activeBook, setActiveBook] = useState<{ book: Book; initialPage?: number } | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<string | null>(null);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(display-mode: standalone)').matches
      : false
  );

  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setInstallPrompt(null);
      setIsInstalled(true);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  const handleInstallPwa = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const { outcome } = await installPrompt.userChoice;
    if (outcome === 'accepted') {
      setInstallPrompt(null);
      setIsInstalled(true);
    }
  };

  const refreshAll = useCallback(async () => {
    const [b, f, h, n, q] = await Promise.all([
      listBooks(),
      listFolders(),
      getAllHighlights(),
      getAllNotes(),
      getAllQuotes(),
    ]);
    setBooks(b);
    setFolders(f);
    setHighlights(h);
    setNotes(n);
    setQuotes(q);
  }, []);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  const statsByBook = useMemo(() => {
    const map = new Map<string, { highlights: number; notes: number; quotes: number }>();
    const ensure = (id: string) => {
      let item = map.get(id);
      if (!item) {
        item = { highlights: 0, notes: 0, quotes: 0 };
        map.set(id, item);
      }
      return item;
    };
    highlights.forEach((h) => ensure(h.bookId).highlights++);
    notes.forEach((n) => ensure(n.bookId).notes++);
    quotes.forEach((q) => ensure(q.bookId).quotes++);
    return map;
  }, [highlights, notes, quotes]);

  const handleUploadFiles = async (fileList: FileList | File[], folderId?: string | null) => {
    const files = Array.from(fileList).filter(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );
    if (files.length === 0) return;

    setIsUploading(true);
    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        setUploadProgress(`Importando ${i + 1}/${files.length}...`);
        const arrayBuffer = await file.arrayBuffer();
        const meta = await extractPdfMetadata(arrayBuffer, file.name);
        const now = Date.now();
        const book: Book = {
          id: crypto.randomUUID(),
          title: meta.title,
          author: meta.author,
          fileName: file.name,
          fileSize: file.size,
          totalPages: meta.totalPages,
          currentPage: 1,
          coverDataUrl: meta.coverDataUrl,
          folderId: folderId ?? null,
          tags: [],
          addedAt: now,
          lastOpenedAt: now,
        };
        await saveBookWithFile(book, arrayBuffer);
      }
      await refreshAll();
    } catch (err) {
      console.error('Erro ao importar PDF:', err);
      alert('Ocorreu um erro ao importar um dos arquivos PDF. Verifique se o arquivo é válido.');
    } finally {
      setIsUploading(false);
      setUploadProgress(null);
    }
  };

  const handleSaveFolder = async (folder: Folder) => {
    await saveFolder(folder);
    await refreshAll();
  };

  const handleDeleteFolder = async (folderId: string) => {
    await deleteFolder(folderId);
    await refreshAll();
  };

  const handleUpdateBook = async (updated: Book) => {
    setBooks((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
    await updateBook(updated);
  };

  const handleDeleteBook = async (book: Book) => {
    await deleteBookCascade(book.id);
    await refreshAll();
  };

  const handleSaveQuoteGlobal = async (q: QuoteCard) => {
    await saveQuote(q);
    await refreshAll();
  };

  const handleDeleteQuoteGlobal = async (id: string) => {
    await deleteQuote(id);
    await refreshAll();
  };

  // If a book is open, render the full-screen tablet ReaderView
  if (activeBook) {
    return (
      <ReaderView
        book={activeBook.book}
        initialPage={activeBook.initialPage}
        onBack={() => {
          setActiveBook(null);
          refreshAll();
        }}
        onBookUpdated={(updated) => {
          setBooks((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
        }}
        onDataChanged={refreshAll}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-[#f6f3ec] text-stone-900">
      {/* Left App Sidebar Navigation */}
      <aside className="md:w-64 bg-[#efeae0] border-b md:border-b-0 md:border-r border-stone-300/70 p-4 md:p-5 flex md:flex-col justify-between gap-4 shrink-0">
        <div>
          <div className="flex items-center gap-2.5 px-2 mb-0 md:mb-8">
            <div className="w-9 h-9 rounded-xl bg-stone-900 text-amber-300 flex items-center justify-center shadow-sm">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <span className="font-display text-2xl leading-none block text-stone-900">Fólio</span>
              <span className="text-[10px] uppercase tracking-widest text-stone-500 font-semibold">
                Leitor & Fichamento
              </span>
            </div>
          </div>

          <nav className="hidden md:flex flex-col gap-1">
            {(
              [
                ['library', Library, 'Minha Biblioteca', books.length],
                ['quotes', BookMarked, 'Fichamentos', quotes.length],
                ['backup', HardDrive, 'Dados Locais', null],
              ] as const
            ).map(([key, Icon, label, count]) => (
              <button
                key={key}
                onClick={() => setActiveTab(key)}
                className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition cursor-pointer ${
                  activeTab === key
                    ? 'bg-stone-900 text-amber-50 shadow-xs'
                    : 'text-stone-700 hover:bg-stone-200/70'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="w-4 h-4" />
                  {label}
                </span>
                {count !== null && (
                  <span
                    className={`text-xs px-2 py-0.5 rounded-full ${
                      activeTab === key ? 'bg-amber-400/20 text-amber-200' : 'bg-stone-300/60 text-stone-600'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            ))}
          </nav>
        </div>

        {/* Mobile Nav Pills */}
        <nav className="flex md:hidden items-center gap-1">
          {(
            [
              ['library', Library, 'Estante'],
              ['quotes', BookMarked, 'Citações'],
              ['backup', HardDrive, 'Backup'],
            ] as const
          ).map(([key, Icon, label]) => (
            <button
              key={key}
              onClick={() => setActiveTab(key)}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium cursor-pointer ${
                activeTab === key ? 'bg-stone-900 text-amber-50' : 'text-stone-700 hover:bg-stone-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </nav>

        <div className="hidden md:flex flex-col gap-3">
          {installPrompt && !isInstalled && (
            <button
              onClick={handleInstallPwa}
              className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-stone-950 text-xs font-semibold shadow-xs transition cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Instalar na Área de Trabalho
            </button>
          )}
          <div className="p-3.5 rounded-2xl bg-[#f7f4ec] border border-stone-300/60 text-xs text-stone-600 leading-relaxed">
            <p className="font-semibold text-stone-800 mb-1">100% Offline & Privado</p>
            Seus PDFs, grifos, blocos de notas e fichamentos ficam salvos apenas no seu dispositivo.
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 overflow-y-auto">
        {activeTab === 'library' && (
          <LibraryView
            books={books}
            folders={folders}
            statsByBook={statsByBook}
            isUploading={isUploading}
            uploadProgress={uploadProgress}
            onUploadFiles={handleUploadFiles}
            onOpenBook={(book) => setActiveBook({ book })}
            onUpdateBook={handleUpdateBook}
            onDeleteBook={handleDeleteBook}
            onSaveFolder={handleSaveFolder}
            onDeleteFolder={handleDeleteFolder}
          />
        )}

        {activeTab === 'quotes' && (
          <QuotesHubView
            books={books}
            quotes={quotes}
            onSaveQuote={handleSaveQuoteGlobal}
            onDeleteQuote={handleDeleteQuoteGlobal}
            onJumpToBookPage={(book, page) => setActiveBook({ book, initialPage: page })}
          />
        )}

        {activeTab === 'backup' && (
          <BackupView
            books={books}
            totalHighlights={highlights.length}
            totalNotes={notes.length}
            totalQuotes={quotes.length}
            onRestored={refreshAll}
          />
        )}
      </main>
    </div>
  );
}

export default App;
