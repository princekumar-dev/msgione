import { createContext, useContext, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

const ToastContext = createContext({
  showToast: () => {},
});

export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback((message, type = 'success', duration = 3500) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
    if (duration > 0) {
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, duration);
    }
  }, []);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      {typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed bottom-24 md:bottom-6 left-1/2 -translate-x-1/2 z-[200] flex flex-col gap-2 w-[calc(100vw-2rem)] max-w-sm pointer-events-none">
            {toasts.map((t) => {
              const styles =
                t.type === 'error'
                  ? 'bg-rose-600 text-white border-rose-500'
                  : t.type === 'info'
                  ? 'bg-slate-800 text-white border-slate-700'
                  : 'bg-slate-900 text-white border-slate-700';
              const Icon =
                t.type === 'error' ? AlertCircle : t.type === 'info' ? Info : CheckCircle2;
              const iconColor =
                t.type === 'error' ? 'text-white' : t.type === 'info' ? 'text-sky-400' : 'text-amber-400';

              return (
                <div
                  key={t.id}
                  className={`pointer-events-auto flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border shadow-2xl text-xs font-semibold animate-slideUp ${styles}`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon className={`h-4 w-4 flex-shrink-0 ${iconColor}`} />
                    <span className="truncate">{t.message}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => dismiss(t.id)}
                    className="p-0.5 rounded-lg hover:bg-white/15 flex-shrink-0"
                    aria-label="Dismiss"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>,
          document.body
        )}
    </ToastContext.Provider>
  );
}

