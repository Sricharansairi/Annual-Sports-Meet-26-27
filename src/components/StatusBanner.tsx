import { useState, useEffect } from 'react';
import { WifiOff, AlertCircle, X } from 'lucide-react';

/**
 * Handles network offline/online states and catches unhandled async/runtime errors
 * across the entire application with clean, non-intrusive banners/toasts.
 */
export default function StatusBanner() {
  const [offline, setOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [errorToast, setErrorToast] = useState<string | null>(null);

  useEffect(() => {
    const onOffline = () => setOffline(true);
    const onOnline = () => setOffline(false);

    const onUnhandledRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason;
      const msg =
        reason instanceof Error
          ? reason.message
          : typeof reason === 'string'
          ? reason
          : 'A network or background request failed.';
      // Ignore noisy aborted fetches or extension errors
      if (/AbortError|ResizeObserver/i.test(msg)) return;
      console.error('Unhandled promise rejection:', reason);
      setErrorToast(msg.slice(0, 180));
    };

    const onWindowError = (event: ErrorEvent) => {
      const msg = event.message || '';
      if (/ResizeObserver|Script error/i.test(msg)) return;
      console.error('Window error:', event.error || msg);
      setErrorToast(msg.slice(0, 180) || 'An unexpected error occurred.');
    };

    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    window.addEventListener('unhandledrejection', onUnhandledRejection);
    window.addEventListener('error', onWindowError);

    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('unhandledrejection', onUnhandledRejection);
      window.removeEventListener('error', onWindowError);
    };
  }, []);

  useEffect(() => {
    if (!errorToast) return;
    const t = setTimeout(() => setErrorToast(null), 6500);
    return () => clearTimeout(t);
  }, [errorToast]);

  return (
    <>
      {offline && (
        <div
          role="status"
          className="fixed inset-x-0 top-0 z-[90] flex items-center justify-center gap-2 bg-slate-900 px-4 py-2 text-xs font-medium text-white shadow-md"
        >
          <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-400" />
          <span>You are offline. Changes may not sync until your connection returns.</span>
        </div>
      )}

      {errorToast && (
        <div
          role="alert"
          className="fixed bottom-4 left-4 z-[90] flex max-w-sm items-start gap-2.5 rounded-xl border border-red-200 bg-white px-4 py-3 text-xs text-slate-800 shadow-2xl sm:bottom-6 sm:left-6"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <div className="flex-1">
            <p className="font-semibold text-slate-900">Action Failed</p>
            <p className="mt-0.5 text-slate-600">{errorToast}</p>
          </div>
          <button
            type="button"
            onClick={() => setErrorToast(null)}
            className="text-slate-400 hover:text-slate-900"
            aria-label="Dismiss error"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </>
  );
}
