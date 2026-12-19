import React, { useEffect, useState } from 'react';
import type { User as SupabaseUser } from '@supabase/supabase-js';
import {
  CheckCircle2,
  HardDrive,
  Loader2,
  LogOut,
  Mail,
  Settings,
  Target,
  User,
  X,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import type { Book, DailyReadingLog, ReadingGoals } from '../types';
import { GoalsView } from './GoalsView';
import { BackupView } from './BackupView';

export type AccountModalTab = 'profile' | 'goals' | 'backup';

interface AccountSettingsModalProps {
  initialTab?: AccountModalTab;
  user: SupabaseUser;
  books: Book[];
  readingGoals: ReadingGoals;
  readingLogs: DailyReadingLog[];
  totalHighlights: number;
  totalNotes: number;
  totalQuotes: number;
  onClose: () => void;
  onSignOut?: () => void;
  onSaveGoals: (goals: ReadingGoals) => Promise<void>;
  onLogManualReading: (params: { pagesDelta: number; secondsDelta: number }) => Promise<void>;
  onOpenBook: (book: Book) => void;
  onRestored: () => void;
  onUserUpdated: () => Promise<void>;
}

export const AccountSettingsModal: React.FC<AccountSettingsModalProps> = ({
  initialTab = 'profile',
  user,
  books,
  readingGoals,
  readingLogs,
  totalHighlights,
  totalNotes,
  totalQuotes,
  onClose,
  onSignOut,
  onSaveGoals,
  onLogManualReading,
  onOpenBook,
  onRestored,
  onUserUpdated,
}) => {
  const [tab, setTab] = useState<AccountModalTab>(initialTab);

  const initialName =
    (typeof user.user_metadata?.full_name === 'string' && user.user_metadata.full_name) ||
    (typeof user.user_metadata?.name === 'string' && user.user_metadata.name) ||
    '';

  const [name, setName] = useState(initialName);
  const [email, setEmail] = useState(user.email ?? '');
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) {
      setErrorMsg('Supabase não está configurado.');
      return;
    }

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setErrorMsg('Informe um e-mail válido.');
      return;
    }

    setIsSaving(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const payload: {
        email?: string;
        data?: { full_name: string };
      } = {
        data: { full_name: trimmedName },
      };

      const emailChanged = trimmedEmail.toLowerCase() !== (user.email ?? '').toLowerCase();
      if (emailChanged) {
        payload.email = trimmedEmail;
      }

      const { error } = await supabase.auth.updateUser(payload);
      if (error) {
        setErrorMsg(error.message);
        return;
      }

      await onUserUpdated();
      setSuccessMsg(
        emailChanged
          ? 'Dados atualizados! Verifique sua caixa de entrada para confirmar o novo e-mail.'
          : 'Nome atualizado com sucesso!'
      );
    } catch {
      setErrorMsg('Não foi possível atualizar os dados da conta.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-stone-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-[#f6f3ec] w-full max-w-5xl h-[92dvh] sm:h-auto sm:max-h-[90vh] rounded-t-3xl sm:rounded-3xl shadow-2xl border border-stone-200 overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 bg-white border-b border-stone-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center justify-between gap-3 min-w-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-stone-900 text-amber-300 flex items-center justify-center shrink-0">
                <Settings className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-xl sm:text-2xl text-stone-900 leading-none truncate">
                  Configurações da Conta
                </h2>
                <p className="text-xs text-stone-500 mt-0.5 truncate">{user.email}</p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="sm:hidden p-2 rounded-xl hover:bg-stone-100 text-stone-500 cursor-pointer shrink-0"
              title="Fechar"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <div className="grid grid-cols-3 sm:inline-flex w-full sm:w-auto bg-stone-100 p-1 rounded-xl gap-1 sm:gap-0">
              {(
                [
                  ['profile', User, 'Perfil', 'Perfil'],
                  ['goals', Target, 'Metas', 'Metas de Leitura'],
                  ['backup', HardDrive, 'Dados', 'Dados Locais'],
                ] as const
              ).map(([key, Icon, shortLabel, fullLabel]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTab(key)}
                  className={`inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                    tab === key
                      ? 'bg-white text-stone-900 shadow-2xs'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span className="sm:hidden">{shortLabel}</span>
                  <span className="hidden sm:inline">{fullLabel}</span>
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onClose}
              className="hidden sm:inline-flex p-2 rounded-xl hover:bg-stone-100 text-stone-500 cursor-pointer"
              title="Fechar"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto pb-safe">
          {tab === 'profile' && (
            <div className="max-w-lg mx-auto p-4 sm:p-6 md:p-10 space-y-4">
              <form
                onSubmit={handleSaveProfile}
                className="bg-white rounded-2xl border border-stone-200 p-6 space-y-5 shadow-2xs"
              >
                <div>
                  <h3 className="font-semibold text-base text-stone-900">Dados do Usuário</h3>
                  <p className="text-xs text-stone-500 mt-0.5">
                    Altere seu nome de exibição ou o e-mail vinculado à sua conta.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-stone-700">Nome</label>
                  <div className="relative">
                    <User className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Seu nome"
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-stone-700">E-mail</label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="voce@exemplo.com"
                      required
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                    />
                  </div>
                </div>

                {errorMsg && (
                  <p className="text-xs text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
                    {errorMsg}
                  </p>
                )}

                {successMsg && (
                  <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    {successMsg}
                  </p>
                )}

                <div className="flex justify-end pt-1">
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-amber-50 text-sm font-medium transition cursor-pointer disabled:opacity-60"
                  >
                    {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                    Salvar alterações
                  </button>
                </div>
              </form>

              {onSignOut && (
                <div className="bg-white rounded-2xl border border-stone-200 p-4 flex items-center justify-between gap-3 shadow-2xs">
                  <div>
                    <p className="text-sm font-semibold text-stone-900">Encerrar sessão</p>
                    <p className="text-xs text-stone-500">
                      Seus livros locais continuam salvos neste dispositivo.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-semibold transition cursor-pointer shrink-0"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Sair da conta
                  </button>
                </div>
              )}
            </div>
          )}

          {tab === 'goals' && (
            <GoalsView
              books={books}
              goals={readingGoals}
              logs={readingLogs}
              onSaveGoals={onSaveGoals}
              onLogManualReading={onLogManualReading}
              onOpenBook={(book) => {
                onClose();
                onOpenBook(book);
              }}
            />
          )}

          {tab === 'backup' && (
            <BackupView
              books={books}
              totalHighlights={totalHighlights}
              totalNotes={totalNotes}
              totalQuotes={totalQuotes}
              onRestored={onRestored}
            />
          )}
        </div>
      </div>
    </div>
  );
};
