import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check } from "lucide-react";

import { cn } from "../../lib/cn";
import { useDismiss } from "../../hooks/useDismiss";
import "./overlays.css";

// ==========================================
// DROPDOWN MENU
// ==========================================
// Usage:
//   <Dropdown label="Workspace menu" trigger={(props) => <button {...props}>…</button>}>
//     {({ close }) => <DropdownItem onSelect={…}>Item</DropdownItem>}
//   </Dropdown>
//
// Keyboard: Enter/Space/ArrowDown open; ArrowUp/ArrowDown/Home/End move;
// Escape closes and returns focus to the trigger.

function Dropdown({ trigger, children, label, align = "start", width, className, panelClassName }) {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef(null);
  const panelRef = useRef(null);
  const triggerRef = useRef(null);
  const menuId = useId();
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

  const focusItem = (index) => {
    const items = [...(panelRef.current?.querySelectorAll('[role^="menuitem"]:not([disabled])') || [])];
    if (items.length === 0) return;
    const next = (index + items.length) % items.length;
    items[next].focus();
  };

  const openAndFocus = (index = 0) => {
    setOpen(true);
    requestAnimationFrame(() => focusItem(index));
  };

  const handleTriggerKeyDown = (event) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      openAndFocus(0);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      openAndFocus(-1);
    }
  };

  const handlePanelKeyDown = (event) => {
    const items = [...panelRef.current.querySelectorAll('[role^="menuitem"]:not([disabled])')];
    const index = items.indexOf(document.activeElement);

    if (event.key === "ArrowDown") {
      event.preventDefault();
      focusItem(index + 1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      focusItem(index - 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      focusItem(0);
    } else if (event.key === "End") {
      event.preventDefault();
      focusItem(-1);
    } else if (event.key === "Tab") {
      // Let focus move on naturally instead of returning to the trigger.
      skipFocusRef.current = true;
      setOpen(false);
    }
  };

  return (
    <div ref={wrapperRef} className={cn("ui-dropdown", className)}>
      {trigger({
        ref: triggerRef,
        "aria-haspopup": "menu",
        "aria-expanded": open,
        "aria-controls": open ? menuId : undefined,
        onClick: () => (open ? setOpen(false) : openAndFocus(0)),
        onKeyDown: handleTriggerKeyDown,
      })}

      <AnimatePresence>
        {open && (
          <motion.div
            ref={panelRef}
            id={menuId}
            role="menu"
            aria-label={label}
            className={cn("ui-dropdown__panel", `ui-dropdown__panel--${align}`, panelClassName)}
            style={width ? { width } : undefined}
            onKeyDown={handlePanelKeyDown}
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

// ------------------------------------------
// MENU ITEM
// ------------------------------------------
export function DropdownItem({
  icon: Icon,
  onSelect,
  selected,
  disabled,
  tone,
  description,
  trailing,
  children,
}) {
  return (
    <button
      type="button"
      role={selected === undefined ? "menuitem" : "menuitemradio"}
      aria-checked={selected === undefined ? undefined : selected}
      disabled={disabled}
      tabIndex={-1}
      onClick={onSelect}
      className={cn("ui-dropdown__item", tone && `ui-dropdown__item--${tone}`)}
    >
      {Icon && <Icon className="ui-dropdown__item-icon" aria-hidden="true" />}
      <span className="ui-dropdown__item-text">
        <span className="ui-dropdown__item-label">{children}</span>
        {description && <span className="ui-dropdown__item-description">{description}</span>}
      </span>
      {trailing}
      {selected && <Check className="ui-dropdown__item-check" aria-hidden="true" />}
    </button>
  );
}

export function DropdownLabel({ children }) {
  return (
    <div className="ui-dropdown__label" role="presentation">
      {children}
    </div>
  );
}

export function DropdownSeparator() {
  return <div className="ui-dropdown__separator" role="separator" />;
}

export default Dropdown;
