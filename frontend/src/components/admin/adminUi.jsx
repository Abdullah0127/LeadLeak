import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight, Search, X } from "lucide-react";

import Button from "../design/Button";
import { Skeleton, StatusPill } from "../design/Feedback";
import { formatNumber } from "../../lib/format";
import { cn } from "../../lib/cn";
import { PLAN_NAME } from "./adminMeta";
import "./admin.css";

// ==========================================
// ADMIN PANEL BUILDING BLOCKS
// ==========================================

// Search box that reports its value after the user stops typing.
export function SearchField({ value, onChange, placeholder = "Search", label = "Search" }) {
  const [text, setText] = useState(value || "");
  const timer = useRef(null);
  const [lastValue, setLastValue] = useState(value);

  // Follow outside changes (e.g. browser back).
  if (value !== lastValue) {
    setLastValue(value);
    setText(value || "");
  }

  useEffect(() => () => clearTimeout(timer.current), []);

  const update = (next) => {
    setText(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => onChange(next.trim()), 350);
  };

  return (
    <div className="adm-search">
      <Search className="adm-search__icon" aria-hidden="true" />
      <input
        type="search"
        className="adm-search__input"
        value={text}
        placeholder={placeholder}
        aria-label={label}
        onChange={(event) => update(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            clearTimeout(timer.current);
            onChange(text.trim());
          }
        }}
      />
      {text && (
        <button
          type="button"
          className="adm-search__clear"
          aria-label="Clear search"
          onClick={() => {
            clearTimeout(timer.current);
            setText("");
            onChange("");
          }}
        >
          <X aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

// Compact segmented filter: options [{ id, label }].
export function FilterChips({ options, value, onChange, label }) {
  return (
    <div className="adm-chips" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          className={cn("adm-chip", value === option.id && "is-active")}
          aria-pressed={value === option.id}
          onClick={() => onChange(option.id)}
        >
          {option.label}
          {typeof option.count === "number" && option.count > 0 && <span className="adm-chip__count">{option.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function Pagination({ page, totalPages, total, onChange, noun = "results" }) {
  if (!total) return null;
  return (
    <nav className="adm-pagination" aria-label="Pages">
      <span className="adm-pagination__summary">
        {formatNumber(total)} {total === 1 ? noun.replace(/s$/, "") : noun} · page {page} of {totalPages}
      </span>
      <div className="adm-pagination__buttons">
        <Button variant="secondary" size="sm" icon={ChevronLeft} disabled={page <= 1} onClick={() => onChange(page - 1)}>
          Previous
        </Button>
        <Button variant="secondary" size="sm" iconRight={ChevronRight} disabled={page >= totalPages} onClick={() => onChange(page + 1)}>
          Next
        </Button>
      </div>
    </nav>
  );
}

export function TableSkeleton({ rows = 6 }) {
  return (
    <div className="adm-table-skeleton" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }, (_, index) => (
        <Skeleton key={index} rounded="sm" className="adm-table-skeleton__row" />
      ))}
    </div>
  );
}

export function ErrorNote({ message, onRetry }) {
  if (!message) return null;
  return (
    <div className="adm-error" role="alert">
      <span>{message}</span>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

// Label/value facts in a responsive grid. items: [[label, value], ...]
export function Facts({ items, className }) {
  return (
    <dl className={cn("adm-facts", className)}>
      {items
        .filter(Boolean)
        .map(([label, value]) => (
          <div key={label} className="adm-facts__item">
            <dt>{label}</dt>
            <dd>{value ?? "—"}</dd>
          </div>
        ))}
    </dl>
  );
}

export function Cell({ primary, secondary, to }) {
  return (
    <span className="adm-cell">
      {to ? (
        <Link to={to} className="adm-cell__primary adm-link">
          {primary}
        </Link>
      ) : (
        <span className="adm-cell__primary">{primary}</span>
      )}
      {secondary && <span className="adm-cell__secondary">{secondary}</span>}
    </span>
  );
}

// ------------------------------------------
// STATUS LABELS
// ------------------------------------------

const USER_STATUS = {
  active: { tone: "success", label: "Active" },
  suspended: { tone: "danger", label: "Suspended" },
  deleted: { tone: "neutral", label: "Deleted" },
  inactive: { tone: "neutral", label: "Inactive" },
};

export const UserStatus = ({ status, size = "sm" }) => {
  const meta = USER_STATUS[status] || USER_STATUS.inactive;
  return <StatusPill size={size} tone={meta.tone} label={meta.label} />;
};

const WORKSPACE_STATUS = {
  active: { tone: "success", label: "Active" },
  suspended: { tone: "danger", label: "Suspended" },
  deleted: { tone: "neutral", label: "Deleted" },
};

export const WorkspaceStatus = ({ status, size = "sm" }) => {
  const meta = WORKSPACE_STATUS[status] || WORKSPACE_STATUS.active;
  return <StatusPill size={size} tone={meta.tone} label={meta.label} />;
};

const ACCESS_META = {
  trialing: { tone: "info", label: "Trial" },
  active: { tone: "success", label: "Paid" },
  canceling: { tone: "warning", label: "Ending" },
  grace: { tone: "warning", label: "Renewal due" },
  past_due: { tone: "danger", label: "Card failed" },
  suspended: { tone: "danger", label: "Suspended" },
  inactive: { tone: "neutral", label: "No plan" },
};

export const PlanStatus = ({ access, size = "sm" }) => {
  const meta = ACCESS_META[access?.state] || ACCESS_META.inactive;
  const plan = PLAN_NAME[access?.plan];
  const label = access?.state === "inactive" && access?.reason === "trial_ended" ? "Trial ended" : meta.label;
  return <StatusPill size={size} tone={meta.tone} label={plan && access?.state !== "suspended" ? `${plan} · ${label}` : label} />;
};
