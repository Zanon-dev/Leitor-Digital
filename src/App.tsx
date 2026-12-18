import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import {
  BookMarked,
  BookOpen,
  Cloud,
  Download,
  HardDrive,
  Library,
  LogIn,
  LogOut,
  RefreshCw,
  Target,
} from 'lucide-react';
import { supabase } from './lib/supabase';
import { syncWithSupabase } from './db/supabaseSync';
import {
  DEFAULT_READING_GOALS,
  type Book,
  type DailyReadingLog,
  type Folder,
  type Highlight,
  type PageNote,
  type QuoteCard,
  type ReadingGoals,
} from './types';
import {
  deleteBookCascade,
  deleteFolder,
  deleteQuote,
  getAllHighlights,
  getAllNotes,
  getAllQuotes,
  getLocalDateKey,
  getReadingGoals,
  listBooks,
  listFolders,
  listReadingLogs,
  recordReadingActivity,
  saveBookWithFile,
  saveFolder,
  saveQuote,
  saveReadingGoals,
  updateBook,
} from './db/database';
import { extractPdfMetadata } from './utils/pdfUtils';
import { LibraryView } from './components/LibraryView';
import { ReaderView } from './components/ReaderView';
import { QuotesHubView } from './components/QuotesHubView';
import { BackupView } from './components/BackupView';
import { GoalsView } from './components/GoalsView';
import { AuthView } from './components/AuthView';
import { useDialog } from './components/DialogProvider';

type AppTab = 'library' | 'quotes' | 'goals' | 'backup';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function App() {
  const { alert: showAlert } = useDialog();
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(!supabase);
  const [offlineMode, setOfflineMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('folio-offline-mode') === 'true';
    } catch {
      return false;
    }
  });
  const [isSyncing, setIsSyncing] = useState(false);
  const [activeTab, setActiveTab] = useState<AppTab>('library');
  const [books, setBooks] = useState<Book[]>([]);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [highlights, setHighlights] = useState<Highlight[]>([]);
  const [notes, setNotes] = useState<PageNote[]>([]);
  const [quotes, setQuotes] = useState<QuoteCard[]>([]);
  const [readingGoals, setReadingGoals] = useState<ReadingGoals>(DEFAULT_READING_GOALS);
  const [readingLogs, setReadingLogs] = useState<DailyReadingLog[]>([]);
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
    const [b, f, h, n, q, g, logs] = await Promise.all([
      listBooks(),
      listFolders(),
      getAllHighlights(),
      getAllNotes(),
      getAllQuotes(),
      getReadingGoals(),
      listReadingLogs(),
    ]);
    setBooks(b);
    setFolders(f);
    setHighlights(h);
    setNotes(n);
    setQuotes(q);
    setReadingGoals(g);
    setReadingLogs(logs);
  }, []);

  const todayKey = getLocalDateKey();
  const todayLog = useMemo(
    () => readingLogs.find((l) => l.date === todayKey) ?? null,
    [readingLogs, todayKey]
  );

  const handleReadingActivity = useCallback((updatedLog: DailyReadingLog) => {
    setReadingLogs((prev) => {
      const idx = prev.findIndex((l) => l.date === updatedLog.date);
      if (idx === -1) return [...prev, updatedLog];
      const next = [...prev];
      next[idx] = updatedLog;
      return next;
    });
  }, []);

  const handleSaveReadingGoals = async (goals: ReadingGoals) => {
    await saveReadingGoals(goals);
    setReadingGoals(goals);
  };

  const handleLogManualReading = async (params: { pagesDelta: number; secondsDelta: number }) => {
    const updated = await recordReadingActivity(params);
    handleReadingActivity(updated);
  };

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  useEffect(() => {
    if (!supabase) {
      setAuthReady(true);
      return;
    }
    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      setAuthReady(true);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (nextSession) {
        setOfflineMode(false);
        try {
          localStorage.removeItem('folio-offline-mode');
        } catch {
          // ignore
        }
      }
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const runCloudSync = useCallback(
    async (userId: string) => {
      setIsSyncing(true);
      try {
        await syncWithSupabase(userId);
        await refreshAll();
      } catch (err) {
        console.error('Erro ao sincronizar com Supabase:', err);
      } finally {
        setIsSyncing(false);
      }
    },
    [refreshAll]
  );

  useEffect(() => {
    if (session?.user?.id) {
      void runCloudSync(session.user.id);
    }
  }, [session?.user?.id, runCloudSync]);

  const handleContinueOffline = () => {
    setOfflineMode(true);
    try {
      localStorage.setItem('folio-offline-mode', 'true');
    } catch {
      // ignore
    }
  };

  const handleOpenLogin = () => {
    setOfflineMode(false);
    try {
      localStorage.removeItem('folio-offline-mode');
    } catch {
      // ignore
    }
  };

  const handleSignOut = async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    setSession(null);
    setOfflineMode(false);
    try {
      localStorage.removeItem('folio-offline-mode');
    } catch {
      // ignore
    }
  };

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
      await showAlert({
        title: 'Erro ao importar PDF',
        message: 'Não foi possível importar um dos arquivos selecionados.',
        detail: 'Verifique se o arquivo é um PDF válido e não está corrompido ou protegido por senha.',
        confirmLabel: 'Entendi',
        variant: 'danger',
      });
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

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#f6f3ec] flex items-center justify-center">
        <div className="text-center">
          <div className="w-8 h-8 border-2 border-amber-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-xs text-stone-500 font-medium">Carregando Fólio...</p>
        </div>
      </div>
    );
  }

  if (!session && !offlineMode) {
    return (
      <AuthView
        onContinueOffline={handleContinueOffline}
        onAuthenticated={() => {
          setOfflineMode(false);
        }}
      />
    );
  }

  // If a book is open, render the full-screen tablet ReaderView
  if (activeBook) {
    return (
      <ReaderView
        book={activeBook.book}
        initialPage={activeBook.initialPage}
        readingGoals={readingGoals}
        todayLog={todayLog}
        onReadingActivity={handleReadingActivity}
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
                ['library', Library, 'Minha Biblioteca', String(books.length)],
                ['quotes', BookMarked, 'Fichamentos', String(quotes.length)],
                [
                  'goals',
                  Target,
                  'Metas de Leitura',
                  readingGoals.enabled
                    ? readingGoals.dailyPagesEnabled
                      ? `${todayLog?.pagesRead ?? 0}/${readingGoals.dailyPagesTarget}`
                      : readingGoals.dailyMinutesEnabled
                        ? `${Math.floor((todayLog?.secondsRead ?? 0) / 60)}/${readingGoals.dailyMinutesTarget}m`
                        : null
                    : null,
                ],
                ['backup', HardDrive, 'Dados Locais', null],
              ] as const
            ).map(([key, Icon, label, badge]) => (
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
                {badge !== null && (
                  <span
                    className={`text-xs px-2 py-0.5 rounded-full ${
                      activeTab === key ? 'bg-amber-400/20 text-amber-200' : 'bg-stone-300/60 text-stone-600'
                    }`}
                  >
                    {badge}
                  </span>
                )}
              </button>
            ))}
          </nav>
        </div>

        {/* Mobile Nav Pills */}
        <nav className="flex md:hidden items-center gap-1 overflow-x-auto">
          {(
            [
              ['library', Library, 'Estante'],
              ['quotes', BookMarked, 'Citações'],
              ['goals', Target, 'Metas'],
              ['backup', HardDrive, 'Backup'],
            ] as const
          ).map(([key, Icon, label]) => (
            <button
              key={key}
              onClick={() => setActiveTab(key)}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium shrink-0 cursor-pointer ${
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
          {session?.user ? (
            <div className="p-3.5 rounded-2xl bg-[#f7f4ec] border border-stone-300/60 text-xs text-stone-600 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-semibold text-stone-800">
                  <Cloud className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Supabase conectado</span>
                </div>
                <button
                  type="button"
                  onClick={() => void runCloudSync(session.user.id)}
                  disabled={isSyncing}
                  title="Sincronizar agora"
                  className="p-1 rounded-md hover:bg-stone-200/70 text-stone-500 hover:text-stone-800 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                </button>
              </div>
              <p className="text-[11px] text-stone-500 truncate" title={session.user.email ?? ''}>
                {session.user.email}
              </p>
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-stone-200/70 hover:bg-stone-200 text-stone-700 text-xs font-medium transition cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sair da conta
              </button>
            </div>
          ) : (
            <div className="p-3.5 rounded-2xl bg-[#f7f4ec] border border-stone-300/60 text-xs text-stone-600 leading-relaxed space-y-2.5">
              <div>
                <p className="font-semibold text-stone-800 mb-1">100% Offline & Privado</p>
                Seus PDFs, grifos, blocos de notas e fichamentos ficam salvos apenas no seu dispositivo.
              </div>
              <button
                type="button"
                onClick={handleOpenLogin}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-amber-50 text-xs font-medium transition cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                Entrar / Sincronizar
              </button>
            </div>
          )}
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

        {activeTab === 'goals' && (
          <GoalsView
            books={books}
            goals={readingGoals}
            logs={readingLogs}
            onSaveGoals={handleSaveReadingGoals}
            onLogManualReading={handleLogManualReading}
            onOpenBook={(book) => setActiveBook({ book })}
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
