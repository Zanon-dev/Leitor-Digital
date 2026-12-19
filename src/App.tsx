import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import {
  BookMarked,
  BookOpen,
  Compass,
  Download,
  Library,
  LogIn,
  LogOut,
  Settings,
  Star,
} from 'lucide-react';
import { supabase } from './lib/supabase';
import { syncWithSupabase } from './db/supabaseSync';
import {
  DEFAULT_READING_GOALS,
  MAX_CLOUD_PDF_BOOKS,
  MAX_CLOUD_PDF_SIZE_BYTES,
  type Book,
  type CatalogBookEntry,
  type DailyReadingLog,
  type Folder,
  type Highlight,
  type PageNote,
  type QuoteCard,
  type ReadingGoals,
} from './types';
import {
  deleteBookCascade,
  deleteCatalogEntry,
  deleteFolder,
  deleteQuote,
  getAllHighlights,
  getAllNotes,
  getAllQuotes,
  getLocalDateKey,
  getReadingGoals,
  listBooks,
  listCatalogEntries,
  listFolders,
  listReadingLogs,
  recordReadingActivity,
  saveBookWithFile,
  saveCatalogEntry,
  saveFolder,
  saveQuote,
  saveReadingGoals,
  setBookPdfInCloud,
  updateBook,
} from './db/database';
import { extractPdfMetadata } from './utils/pdfUtils';
import { extractEpubMetadata } from './utils/epubUtils';
import { LibraryView } from './components/LibraryView';
import { ReaderView } from './components/ReaderView';
import { EpubReaderView } from './components/EpubReaderView';
import { QuotesHubView } from './components/QuotesHubView';
import { AuthView } from './components/AuthView';
import { LandingView } from './components/LandingView';
import { CatalogView } from './components/CatalogView';
import {
  AccountSettingsModal,
  type AccountModalTab,
} from './components/AccountSettingsModal';
import { useDialog } from './components/DialogProvider';

type AppTab = 'library' | 'catalog' | 'diary' | 'quotes';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function App() {
  const { alert: showAlert } = useDialog();
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(!supabase);
  const [showAuth, setShowAuth] = useState<boolean>(false);
  const [showAccountSettings, setShowAccountSettings] = useState(false);
  const [accountModalTab, setAccountModalTab] = useState<AccountModalTab>('profile');
  const [offlineMode, setOfflineMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('folio-offline-mode') === 'true';
    } catch {
      return false;
    }
  });
  const [activeTab, setActiveTab] = useState<AppTab>('library');
  const [books, setBooks] = useState<Book[]>([]);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [highlights, setHighlights] = useState<Highlight[]>([]);
  const [notes, setNotes] = useState<PageNote[]>([]);
  const [quotes, setQuotes] = useState<QuoteCard[]>([]);
  const [catalogEntries, setCatalogEntries] = useState<CatalogBookEntry[]>([]);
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
    const [b, f, h, n, q, g, logs, cat] = await Promise.all([
      listBooks(),
      listFolders(),
      getAllHighlights(),
      getAllNotes(),
      getAllQuotes(),
      getReadingGoals(),
      listReadingLogs(),
      listCatalogEntries(),
    ]);
    setBooks(b);
    setFolders(f);
    setHighlights(h);
    setNotes(n);
    setQuotes(q);
    setReadingGoals(g);
    setReadingLogs(logs);
    setCatalogEntries(cat);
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
      try {
        await syncWithSupabase(userId);
        await refreshAll();
      } catch (err) {
        console.error('Erro ao sincronizar com Supabase:', err);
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
    setShowAuth(true);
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
    setShowAuth(false);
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
    const files = Array.from(fileList).filter((f) => {
      const lower = f.name.toLowerCase();
      return (
        f.type === 'application/pdf' ||
        lower.endsWith('.pdf') ||
        f.type === 'application/epub+zip' ||
        lower.endsWith('.epub')
      );
    });
    if (files.length === 0) return;

    setIsUploading(true);
    try {
      let cloudPdfCount = books.filter((b) => b.pdfInCloud).length;
      let skippedByQuota = 0;
      let skippedBySize = 0;
      const isSignedIn = Boolean(session?.user);

      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const isEpub =
          file.type === 'application/epub+zip' || file.name.toLowerCase().endsWith('.epub');
        setUploadProgress(`Importando ${i + 1}/${files.length}...`);
        const arrayBuffer = await file.arrayBuffer();
        const meta = isEpub
          ? await extractEpubMetadata(arrayBuffer, file.name)
          : await extractPdfMetadata(arrayBuffer, file.name);
        const now = Date.now();

        let pdfInCloud = false;
        if (isSignedIn) {
          if (file.size > MAX_CLOUD_PDF_SIZE_BYTES) {
            skippedBySize++;
          } else if (cloudPdfCount >= MAX_CLOUD_PDF_BOOKS) {
            skippedByQuota++;
          } else {
            pdfInCloud = true;
            cloudPdfCount++;
          }
        }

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
          format: isEpub ? 'epub' : 'pdf',
          pdfInCloud,
          addedAt: now,
          lastOpenedAt: now,
        };
        await saveBookWithFile(book, arrayBuffer);
      }
      await refreshAll();

      if (isSignedIn && (skippedByQuota > 0 || skippedBySize > 0)) {
        const parts: string[] = [];
        if (skippedByQuota > 0) {
          parts.push(
            `Limite de ${MAX_CLOUD_PDF_BOOKS} PDFs na nuvem atingido (${skippedByQuota} ${skippedByQuota === 1 ? 'livro ficou' : 'livros ficaram'} apenas neste dispositivo).`
          );
        }
        if (skippedBySize > 0) {
          parts.push(
            `${skippedBySize} ${skippedBySize === 1 ? 'arquivo excede' : 'arquivos excedem'} o limite de 25 MB para PDFs na nuvem.`
          );
        }
        await showAlert({
          title: 'Livro salvo localmente',
          message: parts.join(' '),
          detail:
            'Seus metadados, grifos e notas continuam sincronizando normalmente. Você pode remover o PDF de outro livro da nuvem para liberar espaço.',
          confirmLabel: 'Entendi',
        });
      }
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

  const handleToggleBookCloudPdf = async (book: Book) => {
    const enable = !book.pdfInCloud;
    const res = await setBookPdfInCloud(book, enable);
    if (res.ok) {
      setBooks((prev) => prev.map((b) => (b.id === res.book.id ? res.book : b)));
      return;
    }

    const messages: Record<NonNullable<typeof res.reason>, { title: string; message: string }> = {
      quota: {
        title: 'Limite da nuvem atingido',
        message: `O plano gratuito permite até ${MAX_CLOUD_PDF_BOOKS} arquivos PDF na nuvem. Remova o PDF de outro livro da nuvem (ele continuará salvo localmente) para liberar vaga.`,
      },
      size: {
        title: 'Arquivo muito grande para a nuvem',
        message: 'Cada PDF sincronizado na nuvem pode ter no máximo 25 MB. Este livro continuará disponível localmente.',
      },
      missing_local: {
        title: 'PDF não encontrado neste dispositivo',
        message: 'Abra o livro e selecione o arquivo PDF local primeiro antes de enviá-lo para a nuvem.',
      },
      auth: {
        title: 'Conta não conectada',
        message: 'Faça login para gerenciar arquivos na nuvem.',
      },
      error: {
        title: 'Erro ao sincronizar PDF',
        message: 'Não foi possível atualizar o arquivo na nuvem. Tente novamente.',
      },
    };
    const info = messages[res.reason ?? 'error'];
    await showAlert({
      title: info.title,
      message: info.message,
      confirmLabel: 'Entendi',
    });
  };

  const handleSaveQuoteGlobal = async (q: QuoteCard) => {
    await saveQuote(q);
    await refreshAll();
  };

  const handleDeleteQuoteGlobal = async (id: string) => {
    await deleteQuote(id);
    await refreshAll();
  };

  const handleSaveCatalogEntry = async (entry: CatalogBookEntry) => {
    await saveCatalogEntry(entry);
    setCatalogEntries((prev) => {
      const idx = prev.findIndex((e) => e.id === entry.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = entry;
        return next.sort((a, b) => b.updatedAt - a.updatedAt);
      }
      return [entry, ...prev];
    });
  };

  const handleDeleteCatalogEntry = async (id: string) => {
    await deleteCatalogEntry(id);
    setCatalogEntries((prev) => prev.filter((e) => e.id !== id));
  };

  if (!authReady) {
    return (
      <div className="min-h-dvh bg-[#f6f3ec] flex items-center justify-center">
        <div className="text-center">
          <div className="w-8 h-8 border-2 border-amber-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-xs text-stone-500 font-medium">Carregando Leitor digital...</p>
        </div>
      </div>
    );
  }

  if (!session && !offlineMode) {
    if (!showAuth) {
      return (
        <LandingView
          onOpenAuth={() => setShowAuth(true)}
          onContinueOffline={handleContinueOffline}
          canInstallPwa={Boolean(installPrompt && !isInstalled)}
          onInstallPwa={handleInstallPwa}
        />
      );
    }

    return (
      <AuthView
        onContinueOffline={handleContinueOffline}
        onAuthenticated={() => {
          setOfflineMode(false);
          setShowAuth(false);
        }}
        onBackToLanding={() => setShowAuth(false)}
      />
    );
  }

  // If a book is open, render the full-screen reader
  if (activeBook) {
    const isEpub =
      activeBook.book.format === 'epub' ||
      activeBook.book.fileName.toLowerCase().endsWith('.epub');

    if (isEpub) {
      return (
        <EpubReaderView
          book={activeBook.book}
          readingGoals={readingGoals}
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
    <div className="min-h-dvh flex flex-col md:flex-row bg-[#f6f3ec] text-stone-900">
      {/* Left App Sidebar Navigation (Desktop) & Compact Top Header (Mobile) */}
      <aside className="sticky top-0 z-30 md:static md:w-64 bg-[#efeae0]/95 md:bg-[#efeae0] backdrop-blur-md md:backdrop-blur-none border-b md:border-b-0 md:border-r border-stone-300/70 px-4 py-3 md:p-5 pt-safe flex md:flex-col justify-between items-center md:items-stretch gap-3 md:gap-4 shrink-0">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 md:px-2 mb-0 md:mb-8">
            <div className="w-8 h-8 md:w-9 md:h-9 rounded-xl bg-stone-900 text-amber-300 flex items-center justify-center shadow-sm shrink-0">
              <BookOpen className="w-4 h-4 md:w-5 md:h-5" />
            </div>
            <div className="min-w-0">
              <span className="font-display text-xl md:text-2xl leading-none block text-stone-900 truncate">
                Leitor digital
              </span>
              <span className="text-[9px] md:text-[10px] uppercase tracking-widest text-stone-500 font-semibold block truncate">
                Leitor & Fichamento
              </span>
            </div>
          </div>

          <nav className="hidden md:flex flex-col gap-1">
            {(
              [
                ['library', Library, 'Minha Biblioteca', String(books.length)],
                ['catalog', Compass, 'Explorar Livros', null],
                ['diary', Star, 'Meu Diário', String(catalogEntries.length)],
                ['quotes', BookMarked, 'Fichamentos', String(quotes.length)],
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

        {/* Mobile Top-Right Actions (Install PWA + Account / Login) */}
        <div className="flex md:hidden items-center gap-1.5 shrink-0">
          {installPrompt && !isInstalled && (
            <button
              type="button"
              onClick={handleInstallPwa}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-400 active:bg-amber-300 text-stone-950 text-xs font-semibold shadow-2xs cursor-pointer"
              title="Instalar aplicativo"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Instalar</span>
            </button>
          )}
          {session?.user ? (
            <button
              type="button"
              onClick={() => {
                setAccountModalTab('profile');
                setShowAccountSettings(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-stone-900 text-amber-50 text-xs font-medium cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5" />
              Conta
            </button>
          ) : (
            <button
              type="button"
              onClick={handleOpenLogin}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-stone-900 text-amber-50 text-xs font-medium cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" />
              Entrar
            </button>
          )}
        </div>

        <div className="hidden md:flex flex-col gap-3">
          <a
            href="https://www.buymeacoffee.com/zanondev"
            target="_blank"
            rel="noopener noreferrer"
            className="block w-fit mx-auto hover:opacity-95 transition-opacity"
            title="Apoie o desenvolvedor"
          >
            <img
              src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png"
              alt="Buy Me a Coffee"
              className="h-11 w-auto rounded-xl shadow-xs"
            />
          </a>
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
            <div className="group p-3.5 rounded-2xl bg-[#f7f4ec] border border-stone-300/60 text-xs text-stone-600 transition-all duration-300 hover:border-stone-400/70 hover:shadow-xs">
              <div className="space-y-0.5 mb-2.5">
                {typeof session.user.user_metadata?.full_name === 'string' &&
                  session.user.user_metadata.full_name.trim() && (
                    <p className="text-xs font-semibold text-stone-800 truncate">
                      {session.user.user_metadata.full_name}
                    </p>
                  )}
                <p
                  className="text-[11px] font-medium text-stone-600 truncate"
                  title={session.user.email ?? ''}
                >
                  {session.user.email}
                </p>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-stone-200/70 hover:bg-stone-200 text-stone-700 text-xs font-medium transition cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sair da conta
              </button>
              <div className="grid grid-rows-[0fr] group-hover:grid-rows-[1fr] group-focus-within:grid-rows-[1fr] transition-[grid-template-rows] duration-300 ease-out">
                <div className="overflow-hidden">
                  <button
                    type="button"
                    onClick={() => {
                      setAccountModalTab('profile');
                      setShowAccountSettings(true);
                    }}
                    className="mt-2 w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-amber-50 text-xs font-medium transition cursor-pointer"
                  >
                    <Settings className="w-3.5 h-3.5" />
                    Configurações
                  </button>
                </div>
              </div>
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
      <main className="flex-1 min-w-0 overflow-y-auto pb-24 md:pb-0">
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
            isCloudEnabled={Boolean(session?.user)}
            onToggleBookCloudPdf={handleToggleBookCloudPdf}
          />
        )}

        {activeTab === 'catalog' && (
          <CatalogView
            mode="explore"
            entries={catalogEntries}
            onSaveEntry={handleSaveCatalogEntry}
            onDeleteEntry={handleDeleteCatalogEntry}
          />
        )}

        {activeTab === 'diary' && (
          <CatalogView
            mode="diary"
            entries={catalogEntries}
            onSaveEntry={handleSaveCatalogEntry}
            onDeleteEntry={handleDeleteCatalogEntry}
            onGoToExplore={() => setActiveTab('catalog')}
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
      </main>

      {/* Mobile Fixed Bottom Navigation Bar */}
      <nav
        aria-label="Navegação principal"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#efeae0]/95 backdrop-blur-md border-t border-stone-300/80 pb-safe shadow-[0_-4px_20px_rgba(28,25,23,0.06)]"
      >
        <div className="grid grid-cols-4 px-2 py-1.5 gap-1">
          {(
            [
              ['library', Library, 'Estante', books.length],
              ['catalog', Compass, 'Explorar', null],
              ['diary', Star, 'Diário', catalogEntries.length],
              ['quotes', BookMarked, 'Citações', quotes.length],
            ] as const
          ).map(([key, Icon, label, count]) => {
            const active = activeTab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key)}
                className={`relative flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-xl transition cursor-pointer ${
                  active ? 'bg-stone-900 text-amber-50 shadow-2xs' : 'text-stone-600 active:bg-stone-200/80'
                }`}
              >
                <div className="relative">
                  <Icon className="w-4 h-4" />
                  {count !== null && count > 0 && (
                    <span
                      className={`absolute -top-1.5 -right-3 text-[9px] font-bold px-1 rounded-full leading-tight ${
                        active ? 'bg-amber-400 text-stone-950' : 'bg-stone-300 text-stone-700'
                      }`}
                    >
                      {count > 99 ? '99+' : count}
                    </span>
                  )}
                </div>
                <span className="text-[10px] font-medium leading-none">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {showAccountSettings && session?.user && (
        <AccountSettingsModal
          initialTab={accountModalTab}
          user={session.user}
          books={books}
          readingGoals={readingGoals}
          readingLogs={readingLogs}
          totalHighlights={highlights.length}
          totalNotes={notes.length}
          totalQuotes={quotes.length}
          onClose={() => setShowAccountSettings(false)}
          onSignOut={async () => {
            setShowAccountSettings(false);
            await handleSignOut();
          }}
          onSaveGoals={handleSaveReadingGoals}
          onLogManualReading={handleLogManualReading}
          onOpenBook={(book) => setActiveBook({ book })}
          onRestored={refreshAll}
          onUserUpdated={async () => {
            if (!supabase) return;
            const { data } = await supabase.auth.getSession();
            setSession(data.session);
          }}
        />
      )}
    </div>
  );
}

export default App;
