import React, { useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Cloud,
  CloudOff,
  FileText,
  Folder as FolderIcon,
  FolderInput,
  FolderOpen,
  FolderPlus,
  HardDrive,
  Highlighter,
  Pencil,
  Plus,
  Quote,
  Search,
  StickyNote,
  Tag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  FOLDER_COLORS,
  MAX_CLOUD_PDF_BOOKS,
  type Book,
  type Folder,
  type FolderColor,
} from '../types';
import { formatFileSize } from '../utils/pdfUtils';
import { useDialog } from './DialogProvider';

interface BookStats {
  highlights: number;
  notes: number;
  quotes: number;
}

interface LibraryViewProps {
  books: Book[];
  folders: Folder[];
  statsByBook: Map<string, BookStats>;
  isUploading: boolean;
  uploadProgress: string | null;
  onUploadFiles: (files: FileList | File[], folderId?: string | null) => void;
  onOpenBook: (book: Book) => void;
  onUpdateBook: (book: Book) => void;
  onDeleteBook: (book: Book) => void;
  onSaveFolder: (folder: Folder) => void;
  onDeleteFolder: (folderId: string) => void;
  isCloudEnabled?: boolean;
  onToggleBookCloudPdf?: (book: Book) => void;
}

type StatusFilter = 'all' | 'reading' | 'unread' | 'finished';
type FolderFilter = 'all' | 'unfiled' | string;

export const LibraryView: React.FC<LibraryViewProps> = ({
  books,
  folders,
  statsByBook,
  isUploading,
  uploadProgress,
  onUploadFiles,
  onOpenBook,
  onUpdateBook,
  onDeleteBook,
  onSaveFolder,
  onDeleteFolder,
  isCloudEnabled = false,
  onToggleBookCloudPdf,
}) => {
  const { confirm } = useDialog();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [selectedFolder, setSelectedFolder] = useState<FolderFilter>('all');
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);

  // Drag book -> folder state
  const [draggingBookId, setDraggingBookId] = useState<string | null>(null);
  const [dragOverFolderId, setDragOverFolderId] = useState<string | null>(null);

  // Quick move-to-folder menu on a book card
  const [movingBookId, setMovingBookId] = useState<string | null>(null);

  // Edit book modal
  const [editingBook, setEditingBook] = useState<Book | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editAuthor, setEditAuthor] = useState('');
  const [editTags, setEditTags] = useState('');
  const [editFolderId, setEditFolderId] = useState<string>('');

  // Create / Edit folder modal
  const [folderModalOpen, setFolderModalOpen] = useState(false);
  const [editingFolder, setEditingFolder] = useState<Folder | null>(null);
  const [folderName, setFolderName] = useState('');
  const [folderColor, setFolderColor] = useState<FolderColor>('amber');

  const foldersById = useMemo(() => new Map(folders.map((f) => [f.id, f])), [folders]);

  const countByFolder = useMemo(() => {
    const map = new Map<string, number>();
    let unfiled = 0;
    for (const b of books) {
      if (b.folderId && foldersById.has(b.folderId)) {
        map.set(b.folderId, (map.get(b.folderId) ?? 0) + 1);
      } else {
        unfiled++;
      }
    }
    return { map, unfiled };
  }, [books, foldersById]);

  const allTags = useMemo(() => {
    const set = new Set<string>();
    books.forEach((b) => b.tags.forEach((t) => set.add(t)));
    return Array.from(set).sort();
  }, [books]);

  const activeFolderObj =
    selectedFolder !== 'all' && selectedFolder !== 'unfiled'
      ? foldersById.get(selectedFolder) ?? null
      : null;

  const filteredBooks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return books.filter((book) => {
      if (selectedFolder === 'unfiled') {
        if (book.folderId && foldersById.has(book.folderId)) return false;
      } else if (selectedFolder !== 'all') {
        if (book.folderId !== selectedFolder) return false;
      }

      if (q) {
        const matchTitle = book.title.toLowerCase().includes(q);
        const matchAuthor = book.author.toLowerCase().includes(q);
        const matchTag = book.tags.some((t) => t.toLowerCase().includes(q));
        if (!matchTitle && !matchAuthor && !matchTag) return false;
      }
      if (selectedTag && !book.tags.includes(selectedTag)) return false;

      const progress = book.totalPages > 0 ? book.currentPage / book.totalPages : 0;
      if (statusFilter === 'reading' && (book.currentPage <= 1 || progress >= 0.99)) return false;
      if (statusFilter === 'unread' && book.currentPage > 1) return false;
      if (statusFilter === 'finished' && progress < 0.99) return false;

      return true;
    });
  }, [books, search, statusFilter, selectedTag, selectedFolder, foldersById]);

  const handleFileDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingFiles(false);
    if (draggingBookId) return; // Internal book drag
    const supportedFiles = Array.from(e.dataTransfer.files).filter((f) => {
      const lower = f.name.toLowerCase();
      return (
        f.type === 'application/pdf' ||
        lower.endsWith('.pdf') ||
        f.type === 'application/epub+zip' ||
        lower.endsWith('.epub')
      );
    });
    if (supportedFiles.length > 0) {
      onUploadFiles(supportedFiles, activeFolderObj?.id ?? null);
    }
  };

  const handleDropBookOnFolder = (targetFolderId: string | null, e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOverFolderId(null);
    const bookId = draggingBookId || e.dataTransfer.getData('text/folio-book-id');
    setDraggingBookId(null);
    if (!bookId) return;
    const book = books.find((b) => b.id === bookId);
    if (!book || (book.folderId ?? null) === targetFolderId) return;
    onUpdateBook({ ...book, folderId: targetFolderId });
  };

  const openEditModal = (book: Book, e: React.MouseEvent) => {
    e.stopPropagation();
    setMovingBookId(null);
    setEditingBook(book);
    setEditTitle(book.title);
    setEditAuthor(book.author);
    setEditTags(book.tags.join(', '));
    setEditFolderId(book.folderId ?? '');
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBook) return;
    const tags = editTags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    onUpdateBook({
      ...editingBook,
      title: editTitle.trim() || editingBook.title,
      author: editAuthor.trim() || 'Autor desconhecido',
      folderId: editFolderId || null,
      tags,
    });
    setEditingBook(null);
  };

  const openCreateFolderModal = () => {
    setEditingFolder(null);
    setFolderName('');
    setFolderColor('amber');
    setFolderModalOpen(true);
  };

  const openEditFolderModal = (folder: Folder, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingFolder(folder);
    setFolderName(folder.name);
    setFolderColor(folder.color);
    setFolderModalOpen(true);
  };

  const handleSaveFolderSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = folderName.trim();
    if (!trimmed) return;
    const folder: Folder = {
      id: editingFolder?.id ?? crypto.randomUUID(),
      name: trimmed,
      color: folderColor,
      createdAt: editingFolder?.createdAt ?? Date.now(),
    };
    onSaveFolder(folder);
    setFolderModalOpen(false);
  };

  return (
    <div
      className="relative min-h-full p-4 sm:p-6 md:p-10 max-w-7xl mx-auto"
      onClick={() => setMovingBookId(null)}
      onDragOver={(e) => {
        if (draggingBookId) return;
        e.preventDefault();
        setIsDraggingFiles(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDraggingFiles(false);
      }}
      onDrop={handleFileDrop}
    >
      {/* Hidden multi-file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,application/pdf,.epub,application/epub+zip"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onUploadFiles(e.target.files, activeFolderObj?.id ?? null);
            e.target.value = '';
          }
        }}
      />

      {/* Drag & drop overlay for PDF files */}
      {isDraggingFiles && !draggingBookId && (
        <div className="fixed inset-0 z-50 bg-stone-900/50 backdrop-blur-sm flex items-center justify-center p-6 pointer-events-none">
          <div className="bg-[#faf7f0] border-2 border-dashed border-amber-500 rounded-3xl p-12 text-center shadow-2xl max-w-md">
            <Upload className="w-12 h-12 text-amber-600 mx-auto mb-4" />
            <h3 className="font-display text-3xl text-stone-900 mb-2">
              {activeFolderObj ? `Solte em "${activeFolderObj.name}"` : 'Solte seus livros aqui'}
            </h3>
            <p className="text-stone-600 text-sm">
              Você pode subir vários arquivos PDF de uma vez. Tudo fica salvo localmente no seu dispositivo.
            </p>
          </div>
        </div>
      )}

      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-7">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-700 mb-1">
            {activeFolderObj ? `Pasta · ${activeFolderObj.name}` : 'Biblioteca Local'}
          </p>
          <h1 className="font-display text-4xl md:text-5xl text-stone-900 leading-none">
            {activeFolderObj ? activeFolderObj.name : 'Sua Estante Digital'}
          </h1>
          <div className="flex flex-wrap items-center gap-2.5 mt-2">
            <p className="text-stone-500 text-sm">
              {books.length === 0
                ? 'Suba seus PDFs e organize em pastas para ler, grifar e fichar citações offline.'
                : `${books.length} ${books.length === 1 ? 'livro salvo' : 'livros salvos'} · ${folders.length} ${folders.length === 1 ? 'pasta' : 'pastas'}.`}
            </p>
            {isCloudEnabled && (
              <span
                title="Metadados, grifos, notas e fichamentos sincronizam para todos os livros. O armazenamento de arquivos PDF na nuvem é limitado a 5 livros (até 25 MB cada) no plano gratuito; localmente é ilimitado."
                className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-sky-50 text-sky-700 border border-sky-200/80"
              >
                <Cloud className="w-3.5 h-3.5" />
                Nuvem: {books.filter((b) => b.pdfInCloud).length}/{MAX_CLOUD_PDF_BOOKS} PDFs
              </span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:flex items-center gap-2">
          <button
            onClick={openCreateFolderModal}
            className="inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2.5 sm:py-3 rounded-xl bg-white hover:bg-stone-100 text-stone-800 border border-stone-300/80 font-medium text-xs sm:text-sm shadow-2xs transition cursor-pointer"
          >
            <FolderPlus className="w-4 h-4 text-amber-600 shrink-0" />
            <span>Nova pasta</span>
          </button>

          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={isUploading}
            className="inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-5 py-2.5 sm:py-3 rounded-xl bg-stone-900 hover:bg-stone-800 text-amber-50 font-medium text-xs sm:text-sm shadow-sm transition cursor-pointer disabled:opacity-60"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span className="truncate">
              {isUploading
                ? uploadProgress || 'Importando...'
                : activeFolderObj
                  ? 'Adicionar aqui'
                  : 'Adicionar livro'}
            </span>
          </button>
        </div>
      </div>

      {/* Pastas (Folders) Strip */}
      <div className="mb-6">
        <div className="flex items-center justify-between mb-2.5">
          <span className="text-xs font-semibold uppercase tracking-wider text-stone-500">
            Pastas
          </span>
          {folders.length > 0 && books.length > 0 && (
            <span className="hidden md:inline text-[11px] text-stone-400">
              Dica: arraste um livro para cima de uma pasta para movê-lo
            </span>
          )}
        </div>

        <div className="flex flex-nowrap sm:flex-wrap overflow-x-auto no-scrollbar pb-1 sm:pb-0 items-center gap-2">
          {/* Todos os livros */}
          <button
            onClick={() => setSelectedFolder('all')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-medium transition cursor-pointer shrink-0 ${
              selectedFolder === 'all'
                ? 'bg-stone-900 text-amber-50 border-stone-900 shadow-xs'
                : 'bg-white/80 border-stone-200 text-stone-700 hover:bg-white hover:border-stone-300'
            }`}
          >
            <FolderOpen className="w-4 h-4" />
            <span>Todos os livros</span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                selectedFolder === 'all' ? 'bg-amber-400/20 text-amber-200' : 'bg-stone-200/80 text-stone-600'
              }`}
            >
              {books.length}
            </span>
          </button>

          {/* Sem pasta (shown when at least 1 folder exists) */}
          {folders.length > 0 && (
            <button
              onClick={() => setSelectedFolder('unfiled')}
              onDragOver={(e) => {
                if (!draggingBookId) return;
                e.preventDefault();
                setDragOverFolderId('unfiled');
              }}
              onDragLeave={() => setDragOverFolderId(null)}
              onDrop={(e) => handleDropBookOnFolder(null, e)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-medium transition cursor-pointer shrink-0 ${
                dragOverFolderId === 'unfiled'
                  ? 'ring-2 ring-amber-500 bg-amber-50 border-amber-400 scale-[1.02]'
                  : selectedFolder === 'unfiled'
                    ? 'bg-stone-800 text-white border-stone-800 shadow-xs'
                    : 'bg-white/70 border-stone-200 text-stone-600 hover:bg-white'
              }`}
            >
              <FolderIcon className="w-4 h-4 opacity-60" />
              <span>Sem pasta</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                  selectedFolder === 'unfiled' ? 'bg-white/20 text-white' : 'bg-stone-200/70 text-stone-600'
                }`}
              >
                {countByFolder.unfiled}
              </span>
            </button>
          )}

          {/* User Folders */}
          {folders.map((folder) => {
            const theme = FOLDER_COLORS[folder.color] ?? FOLDER_COLORS.amber;
            const isSelected = selectedFolder === folder.id;
            const isDropTarget = dragOverFolderId === folder.id;
            const count = countByFolder.map.get(folder.id) ?? 0;

            return (
              <div
                key={folder.id}
                onClick={() => setSelectedFolder(folder.id)}
                onDragOver={(e) => {
                  if (!draggingBookId) return;
                  e.preventDefault();
                  setDragOverFolderId(folder.id);
                }}
                onDragLeave={() => setDragOverFolderId(null)}
                onDrop={(e) => handleDropBookOnFolder(folder.id, e)}
                className={`group inline-flex items-center gap-2 pl-3.5 pr-2 py-2 rounded-xl border text-xs font-medium transition cursor-pointer select-none shrink-0 ${
                  isDropTarget
                    ? 'ring-2 ring-amber-500 scale-[1.03] shadow-md ' + theme.activeBg
                    : isSelected
                      ? theme.activeBg + ' shadow-xs'
                      : theme.pillBg
                }`}
              >
                {isSelected ? (
                  <FolderOpen className="w-4 h-4 shrink-0" style={{ color: theme.icon }} />
                ) : (
                  <FolderIcon className="w-4 h-4 shrink-0" style={{ color: theme.icon }} />
                )}
                <span className="max-w-[160px] truncate">{folder.name}</span>
                <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-black/8">
                  {count}
                </span>

                <div className="flex items-center gap-0.5 ml-0.5 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity">
                  <button
                    type="button"
                    onClick={(e) => openEditFolderModal(folder, e)}
                    title="Editar pasta"
                    className="p-1 rounded-md hover:bg-black/10 text-stone-600 cursor-pointer"
                  >
                    <Pencil className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={async (e) => {
                      e.stopPropagation();
                      const ok = await confirm({
                        title: 'Excluir pasta',
                        message: (
                          <>
                            Deseja excluir a pasta{' '}
                            <strong className="font-semibold text-stone-900">"{folder.name}"</strong>?
                          </>
                        ),
                        detail: 'Os livros dentro dela não serão apagados — eles continuarão na sua biblioteca.',
                        confirmLabel: 'Excluir pasta',
                        cancelLabel: 'Cancelar',
                        variant: 'danger',
                        icon: 'trash',
                      });
                      if (ok) {
                        if (selectedFolder === folder.id) setSelectedFolder('all');
                        onDeleteFolder(folder.id);
                      }
                    }}
                    title="Excluir pasta"
                    className="p-1 rounded-md hover:bg-rose-500/15 text-stone-500 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Search & Filters */}
      {books.length > 0 && (
        <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between mb-6">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por título, autor ou tag..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white/80 border border-stone-200 text-sm text-stone-800 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['all', 'Todos'],
                ['reading', 'Lendo'],
                ['unread', 'Não iniciados'],
                ['finished', 'Concluídos'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setStatusFilter(key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                  statusFilter === key
                    ? 'bg-stone-900 text-white'
                    : 'bg-white/70 text-stone-600 hover:bg-white border border-stone-200/80'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Tag Filter Strip */}
      {allTags.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 mb-6">
          <span className="text-xs text-stone-400 flex items-center gap-1">
            <Tag className="w-3.5 h-3.5" /> Tags:
          </span>
          <button
            onClick={() => setSelectedTag(null)}
            className={`px-2.5 py-1 rounded-full text-xs transition cursor-pointer ${
              selectedTag === null
                ? 'bg-amber-200/80 text-amber-950 font-medium'
                : 'bg-stone-200/60 text-stone-600 hover:bg-stone-200'
            }`}
          >
            Todas
          </button>
          {allTags.map((tag) => (
            <button
              key={tag}
              onClick={() => setSelectedTag(selectedTag === tag ? null : tag)}
              className={`px-2.5 py-1 rounded-full text-xs transition cursor-pointer ${
                selectedTag === tag
                  ? 'bg-amber-200/80 text-amber-950 font-medium'
                  : 'bg-stone-200/60 text-stone-600 hover:bg-stone-200'
              }`}
            >
              #{tag}
            </button>
          ))}
        </div>
      )}

      {/* Empty state */}
      {books.length === 0 ? (
        <div
          onClick={() => fileInputRef.current?.click()}
          className="border-2 border-dashed border-stone-300 hover:border-amber-500 bg-white/50 hover:bg-white/80 rounded-3xl p-12 md:p-20 text-center transition cursor-pointer group"
        >
          <div className="w-16 h-16 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center mx-auto mb-5 group-hover:scale-105 transition">
            <BookOpen className="w-8 h-8" />
          </div>
          <h2 className="font-display text-3xl text-stone-900 mb-2">
            Adicione seu primeiro livro em PDF
          </h2>
          <p className="text-stone-500 max-w-md mx-auto text-sm mb-6 leading-relaxed">
            Arraste e solte um ou vários arquivos PDF aqui, ou clique para escolher do seu computador.
            Seus livros, pastas, grifos, blocos de notas e fichamentos ficam guardados localmente.
          </p>
          <span className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-stone-900 text-amber-50 text-sm font-medium">
            <Upload className="w-4 h-4" /> Escolher arquivos PDF
          </span>
        </div>
      ) : filteredBooks.length === 0 ? (
        <div className="bg-white/60 border border-stone-200 rounded-2xl p-12 text-center space-y-3">
          <p className="text-stone-500 text-sm">
            {activeFolderObj
              ? `A pasta "${activeFolderObj.name}" ainda está vazia.`
              : 'Nenhum livro encontrado com os filtros atuais.'}
          </p>
          {activeFolderObj && (
            <button
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-stone-900 text-amber-50 text-xs font-medium cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              Subir PDF direto nesta pasta
            </button>
          )}
        </div>
      ) : (
        /* Book Grid */
        <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-6">
          {filteredBooks.map((book) => {
            const stats = statsByBook.get(book.id) ?? { highlights: 0, notes: 0, quotes: 0 };
            const pct =
              book.totalPages > 0
                ? Math.min(100, Math.round((book.currentPage / book.totalPages) * 100))
                : 0;
            const bookFolder = book.folderId ? foldersById.get(book.folderId) : null;
            const bookFolderTheme = bookFolder
              ? FOLDER_COLORS[bookFolder.color] ?? FOLDER_COLORS.amber
              : null;

            return (
              <div
                key={book.id}
                draggable
                onDragStart={(e) => {
                  setDraggingBookId(book.id);
                  e.dataTransfer.setData('text/folio-book-id', book.id);
                  e.dataTransfer.effectAllowed = 'move';
                }}
                onDragEnd={() => {
                  setDraggingBookId(null);
                  setDragOverFolderId(null);
                }}
                onClick={() => onOpenBook(book)}
                className={`group relative bg-white/90 hover:bg-white rounded-2xl border border-stone-200/90 hover:border-amber-300 shadow-xs hover:shadow-lg transition-all duration-200 flex flex-col cursor-pointer ${
                  draggingBookId === book.id ? 'opacity-50 scale-95' : ''
                }`}
              >
                {/* Cover Area */}
                <div className="relative h-44 sm:h-56 bg-gradient-to-br from-stone-100 to-stone-200/80 rounded-t-2xl overflow-hidden flex items-center justify-center p-3 sm:p-4">
                  {book.coverDataUrl ? (
                    <img
                      src={book.coverDataUrl}
                      alt={book.title}
                      className="h-full w-auto max-w-full object-contain rounded-md shadow-md group-hover:scale-[1.03] transition-transform duration-300 pointer-events-none"
                    />
                  ) : (
                    <div className="w-32 h-44 rounded-md bg-gradient-to-br from-amber-800 to-stone-900 p-4 flex flex-col justify-between text-amber-50 shadow-md">
                      <FileText className="w-5 h-5 opacity-70" />
                      <div>
                        <p className="font-editorial text-sm leading-tight line-clamp-3">
                          {book.title}
                        </p>
                        <p className="text-[10px] opacity-70 mt-1 truncate">{book.author}</p>
                      </div>
                    </div>
                  )}

                  {/* Quick Move / Edit / Delete Buttons (always visible on mobile/touch, hover on desktop) */}
                  <div className="absolute top-2 right-2 sm:top-3 sm:right-3 flex gap-1 sm:gap-1.5 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity">
                    {isCloudEnabled && onToggleBookCloudPdf && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleBookCloudPdf(book);
                        }}
                        title={
                          book.pdfInCloud
                            ? 'Remover PDF da nuvem (manter salvo localmente)'
                            : 'Enviar PDF para a nuvem'
                        }
                        className={`p-1.5 sm:p-2 rounded-lg shadow-sm border cursor-pointer ${
                          book.pdfInCloud
                            ? 'bg-sky-50/95 hover:bg-sky-100 text-sky-700 border-sky-200'
                            : 'bg-white/95 hover:bg-white text-stone-600 border-stone-200'
                        }`}
                      >
                        {book.pdfInCloud ? (
                          <Cloud className="w-3.5 h-3.5" />
                        ) : (
                          <CloudOff className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setMovingBookId(movingBookId === book.id ? null : book.id);
                      }}
                      title="Mover para pasta"
                      className="p-1.5 sm:p-2 rounded-lg bg-white/95 hover:bg-amber-50 text-stone-700 shadow-sm border border-stone-200 cursor-pointer"
                    >
                      <FolderInput className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={(e) => openEditModal(book, e)}
                      title="Editar informações"
                      className="p-1.5 sm:p-2 rounded-lg bg-white/95 hover:bg-amber-50 text-stone-700 shadow-sm border border-stone-200 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={async (e) => {
                        e.stopPropagation();
                        const ok = await confirm({
                          title: 'Remover livro',
                          message: (
                            <>
                              Tem certeza que deseja remover{' '}
                              <strong className="font-semibold text-stone-900">"{book.title}"</strong>{' '}
                              da sua biblioteca?
                            </>
                          ),
                          detail:
                            'Esta ação não pode ser desfeita. Todas as anotações, grifos e fichamentos vinculados a este livro também serão removidos.',
                          confirmLabel: 'Remover livro',
                          cancelLabel: 'Cancelar',
                          variant: 'danger',
                          icon: 'trash',
                        });
                        if (ok) {
                          onDeleteBook(book);
                        }
                      }}
                      title="Remover livro"
                      className="p-1.5 sm:p-2 rounded-lg bg-white/95 hover:bg-rose-50 text-rose-600 shadow-sm border border-stone-200 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Progress Pill */}
                  <span className="absolute bottom-3 left-3 px-2.5 py-0.5 rounded-full bg-stone-900/80 text-white text-[11px] font-medium backdrop-blur-xs">
                    {pct}% lido
                  </span>

                  {/* Cloud vs Local PDF Badge */}
                  {isCloudEnabled && (
                    <span
                      title={
                        book.pdfInCloud
                          ? 'PDF sincronizado na nuvem'
                          : 'PDF salvo apenas neste dispositivo (notas e grifos sincronizam na nuvem)'
                      }
                      className={`absolute bottom-3 right-3 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium backdrop-blur-xs ${
                        book.pdfInCloud
                          ? 'bg-sky-600/90 text-white'
                          : 'bg-stone-800/80 text-stone-200'
                      }`}
                    >
                      {book.pdfInCloud ? (
                        <>
                          <Cloud className="w-3 h-3" />
                          Nuvem
                        </>
                      ) : (
                        <>
                          <HardDrive className="w-3 h-3" />
                          Local
                        </>
                      )}
                    </span>
                  )}
                </div>

                {/* Quick Move-to-Folder Popover */}
                {movingBookId === book.id && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="absolute top-12 right-3 z-30 w-52 bg-white border border-stone-200 rounded-xl shadow-xl p-1.5 text-xs"
                  >
                    <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-stone-400">
                      Mover para pasta
                    </p>
                    <button
                      onClick={() => {
                        onUpdateBook({ ...book, folderId: null });
                        setMovingBookId(null);
                      }}
                      className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-left hover:bg-stone-100 cursor-pointer ${
                        !book.folderId ? 'font-semibold text-amber-800 bg-amber-50' : 'text-stone-700'
                      }`}
                    >
                      <FolderIcon className="w-3.5 h-3.5 opacity-50" />
                      Sem pasta
                    </button>
                    {folders.map((f) => {
                      const ft = FOLDER_COLORS[f.color] ?? FOLDER_COLORS.amber;
                      return (
                        <button
                          key={f.id}
                          onClick={() => {
                            onUpdateBook({ ...book, folderId: f.id });
                            setMovingBookId(null);
                          }}
                          className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-left hover:bg-stone-100 cursor-pointer ${
                            book.folderId === f.id
                              ? 'font-semibold text-amber-900 bg-amber-50'
                              : 'text-stone-700'
                          }`}
                        >
                          <FolderIcon className="w-3.5 h-3.5 shrink-0" style={{ color: ft.icon }} />
                          <span className="truncate">{f.name}</span>
                        </button>
                      );
                    })}
                    <div className="border-t border-stone-100 mt-1 pt-1">
                      <button
                        onClick={() => {
                          setMovingBookId(null);
                          openCreateFolderModal();
                        }}
                        className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-left text-amber-800 hover:bg-amber-50 font-medium cursor-pointer"
                      >
                        <FolderPlus className="w-3.5 h-3.5" />
                        Nova pasta...
                      </button>
                    </div>
                  </div>
                )}

                {/* Book Metadata */}
                <div className="p-3 sm:p-4 flex-1 flex flex-col">
                  <h3 className="font-editorial font-semibold text-sm sm:text-base text-stone-900 leading-snug line-clamp-2 mb-1">
                    {book.title}
                  </h3>
                  <p className="text-[11px] sm:text-xs text-stone-500 truncate mb-2 sm:mb-2.5">{book.author}</p>

                  {/* Folder + Tags Badges */}
                  <div className="flex flex-wrap gap-1 mb-3">
                    {bookFolder && bookFolderTheme && selectedFolder === 'all' && (
                      <span
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-medium"
                        style={{
                          borderColor: bookFolderTheme.swatch + '66',
                          backgroundColor: bookFolderTheme.swatch + '18',
                          color: '#292524',
                        }}
                      >
                        <FolderIcon className="w-2.5 h-2.5" style={{ color: bookFolderTheme.icon }} />
                        {bookFolder.name}
                      </span>
                    )}
                    {book.tags.slice(0, 3).map((tag) => (
                      <span
                        key={tag}
                        className="px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200/80 text-amber-900 text-[10px] font-medium"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>

                  <div className="mt-auto pt-3 border-t border-stone-100">
                    {/* Progress bar */}
                    <div className="w-full h-1.5 bg-stone-100 rounded-full overflow-hidden mb-2.5">
                      <div
                        className="h-full bg-amber-500 rounded-full transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] sm:text-[11px] text-stone-500">
                      <span className="truncate">
                        p. {book.currentPage}/{book.totalPages}
                        <span className="hidden sm:inline"> · {formatFileSize(book.fileSize)}</span>
                      </span>
                      <div className="flex items-center gap-2 sm:gap-2.5">
                        <span title="Grifos" className="inline-flex items-center gap-0.5">
                          <Highlighter className="w-3 h-3 text-amber-500" />
                          {stats.highlights}
                        </span>
                        <span title="Notas na página" className="inline-flex items-center gap-0.5">
                          <StickyNote className="w-3 h-3 text-sky-500" />
                          {stats.notes}
                        </span>
                        <span title="Fichamentos" className="inline-flex items-center gap-0.5">
                          <Quote className="w-3 h-3 text-emerald-600" />
                          {stats.quotes}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Folder Modal */}
      {folderModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-stone-900/40 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setFolderModalOpen(false)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveFolderSubmit}
            className="bg-[#faf7f0] border border-stone-200 rounded-2xl shadow-2xl w-full max-w-sm p-6"
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-2xl text-stone-900">
                {editingFolder ? 'Editar pasta' : 'Nova pasta'}
              </h3>
              <button
                type="button"
                onClick={() => setFolderModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-stone-200/70 text-stone-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1.5">
                  Nome da pasta
                </label>
                <input
                  type="text"
                  autoFocus
                  value={folderName}
                  onChange={(e) => setFolderName(e.target.value)}
                  placeholder="Ex: Filosofia, Faculdade, Literatura..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-amber-400"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-600 mb-2">Cor da pasta</label>
                <div className="flex items-center gap-2.5">
                  {(Object.keys(FOLDER_COLORS) as FolderColor[]).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setFolderColor(c)}
                      title={FOLDER_COLORS[c].label}
                      className={`w-7 h-7 rounded-full cursor-pointer transition-transform border-2 ${
                        folderColor === c
                          ? 'scale-115 border-stone-900 shadow-xs'
                          : 'border-white hover:scale-105'
                      }`}
                      style={{ backgroundColor: FOLDER_COLORS[c].swatch }}
                    />
                  ))}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 mt-6">
              <button
                type="button"
                onClick={() => setFolderModalOpen(false)}
                className="px-4 py-2 rounded-xl text-sm text-stone-600 hover:bg-stone-200/60 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl text-sm font-medium bg-stone-900 text-white hover:bg-stone-800 cursor-pointer"
              >
                {editingFolder ? 'Salvar pasta' : 'Criar pasta'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Book Metadata Modal */}
      {editingBook && (
        <div
          className="fixed inset-0 z-50 bg-stone-900/40 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setEditingBook(null)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveEdit}
            className="bg-[#faf7f0] border border-stone-200 rounded-2xl shadow-2xl w-full max-w-md p-6"
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-2xl text-stone-900">Editar livro</h3>
              <button
                type="button"
                onClick={() => setEditingBook(null)}
                className="p-1.5 rounded-lg hover:bg-stone-200/70 text-stone-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Título</label>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-white border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-amber-400"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Autor</label>
                <input
                  type="text"
                  value={editAuthor}
                  onChange={(e) => setEditAuthor(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-white border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Pasta</label>
                <select
                  value={editFolderId}
                  onChange={(e) => setEditFolderId(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-white border border-stone-200 text-sm text-stone-800 focus:outline-none focus:ring-2 focus:ring-amber-400"
                >
                  <option value="">Sem pasta</option>
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">
                  Tags (separadas por vírgula)
                </label>
                <input
                  type="text"
                  value={editTags}
                  onChange={(e) => setEditTags(e.target.value)}
                  placeholder="filosofia, faculdade, psicologia"
                  className="w-full px-3.5 py-2 rounded-xl bg-white border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 mt-6">
              <button
                type="button"
                onClick={() => setEditingBook(null)}
                className="px-4 py-2 rounded-xl text-sm text-stone-600 hover:bg-stone-200/60 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl text-sm font-medium bg-stone-900 text-white hover:bg-stone-800 cursor-pointer"
              >
                Salvar alterações
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
