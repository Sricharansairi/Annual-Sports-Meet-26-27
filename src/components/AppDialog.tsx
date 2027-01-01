import { createContext, useContext, useState, useCallback, useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';

type DialogState =
  | {
      mode: 'confirm';
      title?: string;
      message: string;
      confirmLabel?: string;
      danger?: boolean;
      resolve: (ok: boolean) => void;
    }
  | {
      mode: 'prompt';
      title?: string;
      message: string;
      defaultValue: string;
      placeholder?: string;
      confirmLabel?: string;
      resolve: (val: string | null) => void;
    };

interface DialogContextValue {
  confirm: (message: string, options?: { title?: string; confirmLabel?: string; danger?: boolean }) => Promise<boolean>;
  prompt: (message: string, defaultValue?: string, options?: { title?: string; placeholder?: string; confirmLabel?: string }) => Promise<string | null>;
}

const DialogContext = createContext<DialogContextValue | null>(null);

export function DialogProvider({ children }: { children: ReactNode }) {
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [inputValue, setInputValue] = useState('');

  const confirm = useCallback(
    (message: string, options?: { title?: string; confirmLabel?: string; danger?: boolean }) =>
      new Promise<boolean>((resolve) => {
        setDialog({
          mode: 'confirm',
          title: options?.title || 'Please Confirm',
          message,
          confirmLabel: options?.confirmLabel || 'Confirm',
          danger: options?.danger,
          resolve,
        });
      }),
    []
  );

  const prompt = useCallback(
    (
      message: string,
      defaultValue = '',
      options?: { title?: string; placeholder?: string; confirmLabel?: string }
    ) =>
      new Promise<string | null>((resolve) => {
        setInputValue(defaultValue);
        setDialog({
          mode: 'prompt',
          title: options?.title || 'Enter Details',
          message,
          defaultValue,
          placeholder: options?.placeholder,
          confirmLabel: options?.confirmLabel || 'Save',
          resolve,
        });
      }),
    []
  );

  const closeCancel = useCallback(() => {
    if (!dialog) return;
    const d = dialog;
    setDialog(null);
    if (d.mode === 'confirm') d.resolve(false);
    else d.resolve(null);
  }, [dialog]);

  const closeAccept = useCallback(() => {
    if (!dialog) return;
    const d = dialog;
    setDialog(null);
    if (d.mode === 'confirm') d.resolve(true);
    else d.resolve(inputValue);
  }, [dialog, inputValue]);

  useEffect(() => {
    if (!dialog) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dialog, closeCancel]);

  return (
    <DialogContext.Provider value={{ confirm, prompt }}>
      {children}

      {dialog && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[2px]"
          onClick={closeCancel}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-base font-semibold text-slate-900">{dialog.title}</h3>
              <button
                type="button"
                onClick={closeCancel}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-900"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-2.5 text-sm leading-relaxed text-slate-600">{dialog.message}</p>

            {dialog.mode === 'prompt' && (
              <input
                autoFocus
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    closeAccept();
                  }
                }}
                placeholder={dialog.placeholder || ''}
                className="input-field mt-4 text-sm"
              />
            )}

            <div className="mt-6 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={closeCancel}
                className="btn-secondary py-2 px-4 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={closeAccept}
                className={
                  dialog.mode === 'confirm' && dialog.danger
                    ? 'inline-flex items-center justify-center rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700'
                    : 'btn-primary py-2 px-4 text-xs'
                }
              >
                {dialog.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </DialogContext.Provider>
  );
}

export function useDialog(): DialogContextValue {
  const ctx = useContext(DialogContext);
  if (!ctx) {
    throw new Error('useDialog must be used inside DialogProvider');
  }
  return ctx;
}
