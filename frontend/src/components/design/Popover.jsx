import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";

import { cn } from "../../lib/cn";
import { useDismiss } from "../../hooks/useDismiss";
import "./overlays.css";

// ==========================================
// POPOVER
// ==========================================
// Non-modal floating panel for rich content (e.g. notifications) that is
// not a simple list of menu commands. Escape / outside click closes it.

function Popover({ trigger, children, label, align = "end", width = 360, className, panelClassName }) {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef(null);
  const triggerRef = useRef(null);
  const panelId = useId();
  const refs = useMemo(() => [wrapperRef], []);

  const skipFocusRef = useRef(false);
  const wasOpenRef = useRef(false);

  // Closing returns focus to the trigger, except after an outside click
  // (the user has deliberately moved elsewhere).
  const closeMenu = useCallback(() => setOpen(false), []);
  const handleDismiss = useCallback((reason) => {
    if (reason === "outside") skipFocusRef.current = true;
    setOpen(false);
  }, []);

  useEffect(() => {
    if (wasOpenRef.current && !open) {
      if (!skipFocusRef.current) triggerRef.current?.focus();
      skipFocusRef.current = false;
    }
    wasOpenRef.current = open;
  }, [open]);

  useDismiss(refs, handleDismiss, open);

  return (
    <div ref={wrapperRef} className={cn("ui-dropdown", className)}>
      {trigger({
        ref: triggerRef,
        "aria-expanded": open,
        "aria-controls": open ? panelId : undefined,
        "aria-haspopup": "dialog",
        onClick: () => setOpen((value) => !value),
      })}

      <AnimatePresence>
        {open && (
          <motion.div
            id={panelId}
            role="dialog"
            aria-label={label}
            className={cn(
              "ui-dropdown__panel",
              `ui-dropdown__panel--${align}`,
              "ui-popover",
              panelClassName,
            )}
            style={{ width }}
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          >
            {typeof children === "function" ? children({ close: closeMenu }) : children}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default Popover;
