import { useRef } from "react";

import { cn } from "../../lib/cn";
import "./overlays.css";

// ==========================================
// TABS / SEGMENTED CONTROL
// ==========================================
// items: [{ id, label, icon? }]. Arrow keys move between tabs.
// Pair each tab with a panel using id `${idPrefix}-panel-${item.id}`.

function Tabs({ items, value, onChange, label, idPrefix = "tabs", size = "md", className }) {
  const listRef = useRef(null);

  const handleKeyDown = (event) => {
    const index = items.findIndex((item) => item.id === value);
    let next = null;

    if (event.key === "ArrowRight") next = (index + 1) % items.length;
    if (event.key === "ArrowLeft") next = (index - 1 + items.length) % items.length;
    if (event.key === "Home") next = 0;
    if (event.key === "End") next = items.length - 1;

    if (next !== null) {
      event.preventDefault();
      onChange(items[next].id);
      listRef.current?.querySelectorAll('[role="tab"]')[next]?.focus();
    }
  };

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label={label}
      className={cn("ui-tabs", `ui-tabs--${size}`, className)}
      onKeyDown={handleKeyDown}
    >
      {items.map(({ id, label: itemLabel, icon: Icon }) => {
        const selected = id === value;
        return (
          <button
            key={id}
            type="button"
            role="tab"
            id={`${idPrefix}-tab-${id}`}
            aria-selected={selected}
            aria-controls={`${idPrefix}-panel-${id}`}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(id)}
            className={cn("ui-tabs__tab", selected && "is-selected")}
          >
            {Icon && <Icon aria-hidden="true" />}
            {itemLabel}
          </button>
        );
      })}
    </div>
  );
}

export default Tabs;
