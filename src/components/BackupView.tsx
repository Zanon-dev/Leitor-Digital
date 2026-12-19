import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Database,
  Download,
  HardDrive,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import type { Book, LocalBackupPayload } from '../types';
import { exportLocalBackup, importLocalBackup } from '../db/database';
import { downloadTextFile } from '../utils/exportUtils';
import { formatFileSize } from '../utils/pdfUtils';

interface BackupViewProps {
  books: Book[];
  totalHighlights: number;
  totalNotes: number;
  totalQuotes: number;
  onRestored: () => void;
}

export const BackupView: React.FC<BackupViewProps> = ({
  books,
  totalHighlights,
  totalNotes,
  totalQuotes,
  onRestored,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [storageEstimate, setStorageEstimate] = useState<{ usage: number; quota: number } | null>(
    null
  );
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    if (navigator.storage?.estimate) {
      navigator.storage.estimate().then((est) => {
        setStorageEstimate({
          usage: est.usage ?? 0,
          quota: est.quota ?? 0,
        });
      });
    }
  }, [books.length, totalHighlights, totalNotes, totalQuotes]);

  const totalPdfBytes = books.reduce((sum, b) => sum + b.fileSize, 0);

  const handleExportJson = async () => {
    const payload = await exportLocalBackup();
    const json = JSON.stringify(payload, null, 2);
    downloadTextFile(
      json,
      `folio-backup-${new Date().toISOString().slice(0, 10)}.json`,
      'application/json;charset=utf-8'
    );
    setStatusMsg('Backup JSON exportado com sucesso!');
  };

  const handleImportJson = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as LocalBackupPayload;
      if (!parsed || typeof parsed !== 'object' || !('version' in parsed)) {
        setStatusMsg('Arquivo de backup inválido.');
        return;
      }
      const counts = await importLocalBackup(parsed);
      onRestored();
      setStatusMsg(
        `Restaurado: ${counts.quotes} fichamentos, ${counts.highlights} grifos, ${counts.notes} blocos de nota e ${counts.strokes} desenhos.`
      );
    } catch {
      setStatusMsg('Erro ao ler o arquivo JSON de backup.');
    }
  };

  return (
    <div className="p-4 sm:p-6 md:p-10 max-w-4xl mx-auto">
      <div className="mb-8">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-700 mb-1">
          Armazenamento 100% Local
        </p>
        <h1 className="font-display text-4xl md:text-5xl text-stone-900 leading-none">
          Seus Dados & Backup
        </h1>
        <p className="text-stone-500 text-sm mt-2">
          Nenhum livro ou anotação sai do seu computador. Tudo é salvo no banco de dados local
          (IndexedDB) do seu navegador.
        </p>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        {[
          ['Livros PDF', String(books.length)],
          ['Grifos', String(totalHighlights)],
          ['Blocos de Nota', String(totalNotes)],
          ['Fichamentos', String(totalQuotes)],
        ].map(([label, val]) => (
          <div
            key={label}
            className="bg-white rounded-2xl border border-stone-200 p-4 shadow-2xs"
          >
            <p className="text-xs text-stone-500 mb-1">{label}</p>
            <p className="font-display text-3xl text-stone-900">{val}</p>
          </div>
        ))}
      </div>

      {/* Storage Info */}
      <div className="bg-white rounded-2xl border border-stone-200 p-6 mb-6 flex items-start gap-4">
        <div className="p-3 rounded-xl bg-amber-100 text-amber-800 shrink-0">
          <HardDrive className="w-5 h-5" />
        </div>
        <div className="flex-1">
          <h3 className="font-semibold text-sm text-stone-900 mb-1">Espaço utilizado localmente</h3>
          <p className="text-xs text-stone-500 leading-relaxed">
            PDFs armazenados: <strong>{formatFileSize(totalPdfBytes)}</strong>
            {storageEstimate && storageEstimate.quota > 0 && (
              <>
                {' '}
                · Uso total do navegador: <strong>{formatFileSize(storageEstimate.usage)}</strong> de{' '}
                {formatFileSize(storageEstimate.quota)} disponíveis.
              </>
            )}
          </p>
        </div>
      </div>

      {/* Export / Import */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-6">
        <div className="bg-white rounded-2xl border border-stone-200 p-6 flex flex-col justify-between">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-stone-700 mb-2">
              <Database className="w-4 h-4 text-amber-600" />
              Exportar Backup Local
            </div>
            <p className="text-xs text-stone-500 leading-relaxed mb-5">
              Salve um arquivo <code>.json</code> no seu computador contendo todos os seus grifos,
              blocos de anotações, desenhos e fichamentos.
            </p>
          </div>
          <button
            onClick={handleExportJson}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-amber-50 text-sm font-medium cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Baixar backup (.json)
          </button>
        </div>

        <div className="bg-white rounded-2xl border border-stone-200 p-6 flex flex-col justify-between">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-stone-700 mb-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              Restaurar Backup
            </div>
            <p className="text-xs text-stone-500 leading-relaxed mb-5">
              Importe um arquivo <code>.json</code> exportado anteriormente para restaurar seus
              fichamentos, grifos e anotações de página.
            </p>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) {
                handleImportJson(f);
                e.target.value = '';
              }
            }}
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 text-sm font-medium cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            Importar backup (.json)
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          {statusMsg}
        </div>
      )}
    </div>
  );
};
