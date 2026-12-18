import React, { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, Trash2, X } from 'lucide-react';

export type DialogVariant = 'default' | 'danger' | 'warning' | 'info' | 'success';

export interface ConfirmDialogOptions {
  title: string;
  message: React.ReactNode;
  detail?: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: DialogVariant;
  icon?: 'trash' | 'warning' | 'info' | 'success';
}

export interface AlertDialogOptions {
  title: string;
  message: React.ReactNode;
  detail?: React.ReactNode;
  confirmLabel?: string;
  variant?: DialogVariant;
  icon?: 'trash' | 'warning' | 'info' | 'success';
}

interface DialogContextValue {
  confirm: (options: ConfirmDialogOptions) => Promise<boolean>;
  alert: (options: AlertDialogOptions) => Promise<void>;
}

type ActiveDialog =
  | {
      kind: 'confirm';
      options: ConfirmDialogOptions;
      resolve: (value: boolean) => void;
    }
  | {
      kind: 'alert';
      options: AlertDialogOptions;
      resolve: () => void;
    };

const DialogContext = createContext<DialogContextValue | null>(null);

export function useDialog(): DialogContextValue {
  const ctx = useContext(DialogContext);
  if (!ctx) {
    throw new Error('useDialog must be used within a DialogProvider');
  }
  return ctx;
}

const VARIANT_STYLES: Record<
  DialogVariant,
  {
    badge: string;
    confirmBtn: string;
    detailBox: string;
  }
> = {
  default: {
    badge: 'bg-stone-200/80 text-stone-700 ring-4 ring-stone-200/40',
    confirmBtn: 'bg-stone-900 hover:bg-stone-800 text-amber-50 focus-visible:ring-stone-900',
    detailBox: 'bg-stone-200/45 border-stone-200/80 text-stone-600',
  },
  danger: {
    badge: 'bg-rose-100 text-rose-600 ring-4 ring-rose-50',
    confirmBtn: 'bg-rose-600 hover:bg-rose-700 text-white focus-visible:ring-rose-500',
    detailBox: 'bg-rose-50/70 border-rose-200/70 text-rose-800',
  },
  warning: {
    badge: 'bg-amber-100 text-amber-700 ring-4 ring-amber-50',
    confirmBtn: 'bg-amber-500 hover:bg-amber-600 text-stone-950 focus-visible:ring-amber-500',
    detailBox: 'bg-amber-50/80 border-amber-200/70 text-amber-900',
  },
  info: {
    badge: 'bg-sky-100 text-sky-700 ring-4 ring-sky-50',
    confirmBtn: 'bg-stone-900 hover:bg-stone-800 text-amber-50 focus-visible:ring-stone-900',
    detailBox: 'bg-stone-200/45 border-stone-200/80 text-stone-600',
  },
  success: {
    badge: 'bg-emerald-100 text-emerald-700 ring-4 ring-emerald-50',
    confirmBtn: 'bg-stone-900 hover:bg-stone-800 text-amber-50 focus-visible:ring-stone-900',
    detailBox: 'bg-emerald-50/70 border-emerald-200/70 text-emerald-900',
  },
};

function renderDialogIcon(variant: DialogVariant, icon?: ConfirmDialogOptions['icon']) {
  const chosen =
    icon ??
    (variant === 'danger'
      ? 'warning'
      : variant === 'warning'
        ? 'warning'
        : variant === 'success'
          ? 'success'
          : 'info');

  switch (chosen) {
    case 'trash':
      return <Trash2 className="w-5 h-5" />;
    case 'warning':
      return <AlertTriangle className="w-5 h-5" />;
    case 'success':
      return <CheckCircle2 className="w-5 h-5" />;
    case 'info':
    default:
      return <Info className="w-5 h-5" />;
  }
}

export const DialogProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [queue, setQueue] = useState<ActiveDialog[]>([]);
  const active = queue[0] ?? null;
  const titleId = useId();
  const descId = useId();
  const confirmBtnRef = useRef<HTMLButtonElement>(null);
  const cancelBtnRef = useRef<HTMLButtonElement>(null);

  const confirm = useCallback((options: ConfirmDialogOptions) => {
    return new Promise<boolean>((resolve) => {
      setQueue((prev) => [...prev, { kind: 'confirm', options, resolve }]);
    });
  }, []);

  const alert = useCallback((options: AlertDialogOptions) => {
    return new Promise<void>((resolve) => {
      setQueue((prev) => [...prev, { kind: 'alert', options, resolve }]);
    });
  }, []);

  const handleResolve = useCallback((confirmed: boolean) => {
    setQueue((prev) => {
      const [current, ...rest] = prev;
      if (current) {
        if (current.kind === 'confirm') {
          current.resolve(confirmed);
        } else {
          current.resolve();
        }
      }
      return rest;
    });
  }, []);

  useEffect(() => {
    if (!active) return;

    const variant = active.options.variant ?? 'default';
    // Focus cancel on destructive confirmations to prevent accidental Enter deletes;
    // otherwise focus the primary button.
    const focusTarget =
      active.kind === 'confirm' && variant === 'danger'
        ? cancelBtnRef.current
        : confirmBtnRef.current;

    const timer = window.setTimeout(() => {
      focusTarget?.focus();
    }, 10);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleResolve(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [active, handleResolve]);

  const variant: DialogVariant = active?.options.variant ?? 'default';
  const styles = VARIANT_STYLES[variant];

  return (
    <DialogContext.Provider value={{ confirm, alert }}>
      {children}

      {active && (
        <div
          className="fixed inset-0 z-[100] bg-stone-950/45 backdrop-blur-xs flex items-center justify-center p-4 animate-dialog-backdrop"
          onClick={() => handleResolve(false)}
          role="presentation"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={descId}
            onClick={(e) => e.stopPropagation()}
            className="bg-[#faf7f0] border border-stone-200/90 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden animate-dialog-panel"
          >
            <div className="p-6 pb-5">
              <div className="flex items-start gap-4">
                <div
                  className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${styles.badge}`}
                >
                  {renderDialogIcon(variant, active.options.icon)}
                </div>

                <div className="flex-1 min-w-0 pt-0.5">
                  <div className="flex items-start justify-between gap-2">
                    <h3
                      id={titleId}
                      className="font-display text-2xl text-stone-900 leading-tight"
                    >
                      {active.options.title}
                    </h3>
                    <button
                      type="button"
                      onClick={() => handleResolve(false)}
                      aria-label="Fechar"
                      className="p-1.5 -mt-1 -mr-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-200/70 transition cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div
                    id={descId}
                    className="mt-2 text-sm text-stone-600 leading-relaxed"
                  >
                    {active.options.message}
                  </div>

                  {active.options.detail && (
                    <div
                      className={`mt-3.5 px-3.5 py-2.5 rounded-xl border text-xs leading-relaxed ${styles.detailBox}`}
                    >
                      {active.options.detail}
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="px-6 py-4 bg-[#f3efe5]/75 border-t border-stone-200/80 flex items-center justify-end gap-2.5">
              {active.kind === 'confirm' && (
                <button
                  ref={cancelBtnRef}
                  type="button"
                  onClick={() => handleResolve(false)}
                  className="px-4 py-2 rounded-xl text-sm font-medium text-stone-600 hover:text-stone-900 hover:bg-stone-200/70 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-stone-400 cursor-pointer"
                >
                  {active.options.cancelLabel ?? 'Cancelar'}
                </button>
              )}

              <button
                ref={confirmBtnRef}
                type="button"
                onClick={() => handleResolve(true)}
                className={`px-4 py-2 rounded-xl text-sm font-medium shadow-xs transition focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-[#f3efe5] cursor-pointer ${styles.confirmBtn}`}
              >
                {active.options.confirmLabel ??
                  (active.kind === 'confirm' ? 'Confirmar' : 'Entendi')}
              </button>
            </div>
          </div>
        </div>
      )}
    </DialogContext.Provider>
  );
};
