import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";

import "../components/design/overlays.css";

// ==========================================
// TOAST NOTIFICATIONS
// ==========================================
// const toast = useToast();
// toast.success("Workspace created"); toast.error("…", { description });
//
// Toasts are announced politely to screen readers (errors assertively) and
// pause their auto-dismiss timer while hovered or focused.

const ToastContext = createContext(null);

const ICONS = {
  success: CheckCircle2,
  error: XCircle,
  warning: AlertTriangle,
  info: Info,
};

const DEFAULT_DURATION_MS = 5000;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const timers = useRef(new Map());
  const counter = useRef(0);

  const dismiss = useCallback((id) => {
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const schedule = useCallback(
    (id, duration) => {
      if (!duration) return;
      clearTimeout(timers.current.get(id));
      timers.current.set(id, setTimeout(() => dismiss(id), duration));
    },
    [dismiss],
  );

  const show = useCallback(
    (tone, title, { description, duration = DEFAULT_DURATION_MS } = {}) => {
      counter.current += 1;
      const id = `toast-${counter.current}`;
      setToasts((current) => [...current.slice(-3), { id, tone, title, description, duration }]);
      schedule(id, duration);
      return id;
    },
    [schedule],
  );

  const api = useMemo(
    () => ({
      show,
      dismiss,
      success: (title, options) => show("success", title, options),
      error: (title, options) => show("error", title, { duration: 8000, ...options }),
      warning: (title, options) => show("warning", title, options),
      info: (title, options) => show("info", title, options),
    }),
    [show, dismiss],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      {createPortal(
        <div className="ui-overlay-root ui-toast-viewport">
          <div role="status" aria-live="polite" className="ui-toast-stack">
            <AnimatePresence initial={false}>
              {toasts.map((toast) => {
                const Icon = ICONS[toast.tone] || Info;
                return (
                  <motion.div
                    key={toast.id}
                    layout
                    role={toast.tone === "error" ? "alert" : undefined}
                    className={`ui-toast ui-toast--${toast.tone}`}
                    initial={{ opacity: 0, x: 40, scale: 0.96 }}
                    animate={{ opacity: 1, x: 0, scale: 1 }}
                    exit={{ opacity: 0, x: 40, scale: 0.96 }}
                    transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                    onPointerEnter={() => clearTimeout(timers.current.get(toast.id))}
                    onPointerLeave={() => schedule(toast.id, toast.duration)}
                    onFocus={() => clearTimeout(timers.current.get(toast.id))}
                    onBlur={() => schedule(toast.id, toast.duration)}
                  >
                    <Icon className="ui-toast__icon" aria-hidden="true" />
                    <div className="ui-toast__text">
                      <p className="ui-toast__title">{toast.title}</p>
                      {toast.description && (
                        <p className="ui-toast__description">{toast.description}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      className="ui-toast__close"
                      onClick={() => dismiss(toast.id)}
                      aria-label="Dismiss notification"
                    >
                      <X aria-hidden="true" />
                    </button>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        </div>,
        document.body,
      )}
    </ToastContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useToast() {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useToast must be used inside <ToastProvider>.");
  return context;
}
