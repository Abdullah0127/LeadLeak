import { useEffect, useId, useMemo, useRef, useState } from "react";
import { CornerDownLeft, Search } from "lucide-react";

import { cn } from "../../lib/cn";
import { useDismiss } from "../../hooks/useDismiss";
import "./navigation.css";

// ==========================================
// QUICK SEARCH
// ==========================================
// Jump to a page by typing (Ctrl/⌘ + K focuses it). This searches the
// app's navigation only; it does not search monitoring data.
// items: [{ id, label, description?, icon, onSelect }]

function QuickSearch({ items = [], placeholder = "Search pages…" }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const wrapperRef = useRef(null);
  const inputRef = useRef(null);
  const listId = useId();
  const refs = useMemo(() => [wrapperRef], []);

  useDismiss(refs, () => setOpen(false), open);

  const results = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return items;
    return items.filter((item) =>
      `${item.label} ${item.description || ""}`.toLowerCase().includes(term),
    );
  }, [items, query]);

  useEffect(() => {
    const handleShortcut = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      }
    };
    document.addEventListener("keydown", handleShortcut);
    return () => document.removeEventListener("keydown", handleShortcut);
  }, []);

  const select = (item) => {
    item.onSelect();
    setQuery("");
    setOpen(false);
    inputRef.current?.blur();
  };

  const handleKeyDown = (event) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((index) => Math.min(results.length - 1, index + 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => Math.max(0, index - 1));
    } else if (event.key === "Enter" && results[activeIndex]) {
      event.preventDefault();
      select(results[activeIndex]);
    } else if (event.key === "Escape") {
      setOpen(false);
      inputRef.current?.blur();
    }
  };

  const activeOptionId = open && results[activeIndex] ? `${listId}-${results[activeIndex].id}` : undefined;

  return (
    <div ref={wrapperRef} className="nav-search">
      <Search className="nav-search__icon" aria-hidden="true" />
      <input
        ref={inputRef}
        type="search"
        role="combobox"
        aria-label="Search pages"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={activeOptionId}
        className="nav-search__input"
        placeholder={placeholder}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setActiveIndex(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={handleKeyDown}
      />
      <kbd className="nav-search__kbd" aria-hidden="true">
        Ctrl K
      </kbd>

      {open && (
        <ul id={listId} role="listbox" aria-label="Pages" className="nav-search__results">
          {results.length === 0 && <li className="nav-search__empty">No matching pages</li>}
          {results.map((item, index) => {
            const Icon = item.icon;
            return (
              <li
                key={item.id}
                id={`${listId}-${item.id}`}
                role="option"
                aria-selected={index === activeIndex}
                className={cn("nav-search__option", index === activeIndex && "is-active")}
                onPointerEnter={() => setActiveIndex(index)}
                onPointerDown={(event) => {
                  event.preventDefault();
                  select(item);
                }}
              >
                {Icon && <Icon className="nav-search__option-icon" aria-hidden="true" />}
                <span className="nav-search__option-text">
                  <span>{item.label}</span>
                  {item.description && <small>{item.description}</small>}
                </span>
                {index === activeIndex && <CornerDownLeft className="nav-search__enter" aria-hidden="true" />}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default QuickSearch;
