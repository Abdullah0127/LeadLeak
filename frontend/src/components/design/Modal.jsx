import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";

import { cn } from "../../lib/cn";
import "./overlays.css";

// ==========================================
// MODAL
// ==========================================
// Accessible dialog: focus moves inside on open, Tab is trapped, Escape and
// the backdrop close it, and focus returns to the trigger on close.

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function Modal({
  open,
  onClose,
  title,
  description,
  icon: Icon,
  iconTone = "blue",
  size = "md",
  footer,
  dismissible = true,
  children,
}) {
  const dialogRef = useRef(null);
  const returnFocusRef = useRef(null);
  const titleId = useId();
  const descriptionId = useId();

  // Keep the latest onClose without re-running the focus effect on
  // every parent render (callers often pass inline functions).
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return undefined;

    returnFocusRef.current = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const frame = requestAnimationFrame(() => {
      const dialog = dialogRef.current;
      const autofocus = dialog?.querySelector("[data-autofocus]");
      const first = autofocus || dialog?.querySelector(FOCUSABLE);
      (first || dialog)?.focus();
    });

    const handleKeyDown = (event) => {
      if (event.key === "Escape" && dismissible) {
        event.stopPropagation();
        onCloseRef.current?.();
        return;
      }

      if (event.key !== "Tab") return;

      const focusable = [...(dialogRef.current?.querySelectorAll(FOCUSABLE) || [])];
      if (focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      returnFocusRef.current?.focus?.();
    };
  }, [open, dismissible]);

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="ui-overlay-root ui-modal-layer">
          <motion.div
            className="ui-scrim"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={dismissible ? onClose : undefined}
          />
          <motion.div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={description ? descriptionId : undefined}
            tabIndex={-1}
            className={cn("ui-modal", `ui-modal--${size}`)}
            initial={{ opacity: 0, y: 18, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          >
            <header className="ui-modal__header">
              {Icon && (
                <span className={cn("ui-modal__icon", `ui-modal__icon--${iconTone}`)} aria-hidden="true">
                  <Icon />
                </span>
              )}
              <div className="ui-modal__heading">
                <h2 id={titleId} className="ui-modal__title">
                  {title}
                </h2>
                {description && (
                  <p id={descriptionId} className="ui-modal__description">
                    {description}
                  </p>
                )}
              </div>
              {dismissible && (
                <button
                  type="button"
                  className="ui-modal__close"
                  onClick={onClose}
                  aria-label="Close dialog"
                >
                  <X aria-hidden="true" />
                </button>
              )}
            </header>
            {children && <div className="ui-modal__body">{children}</div>}
            {footer && <footer className="ui-modal__footer">{footer}</footer>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

export default Modal;
