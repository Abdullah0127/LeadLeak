import { FlaskConical } from "lucide-react";

import { cn } from "../../lib/cn";
import "./feedback.css";

// ==========================================
// STATUS PILL
// ==========================================
// tone: success | warning | danger | info | neutral
// Always shows a text label so status never relies on colour alone.

export function StatusPill({ tone = "neutral", label, pulse = false, size = "md", className }) {
  return (
    <span className={cn("ui-status", `ui-status--${tone}`, `ui-status--${size}`, className)}>
      <span className={cn("ui-status__dot", pulse && "is-pulsing")} aria-hidden="true" />
      {label}
    </span>
  );
}

// ==========================================
// BADGE
// ==========================================
// Small label or counter. tone: neutral | accent | success | warning | danger

export function Badge({ tone = "neutral", className, children }) {
  return <span className={cn("ui-badge", `ui-badge--${tone}`, className)}>{children}</span>;
}

// ==========================================
// SKELETON
// ==========================================

export function Skeleton({ className, rounded = "sm", style }) {
  return (
    <span
      className={cn("ui-skeleton", `ui-skeleton--${rounded}`, className)}
      style={style}
      aria-hidden="true"
    />
  );
}

// ==========================================
// EMPTY STATE
// ==========================================

export function EmptyState({ icon: Icon, title, description, action, compact = false, className }) {
  return (
    <div className={cn("ui-empty", compact && "ui-empty--compact", className)}>
      {Icon && (
        <span className="ui-empty__icon" aria-hidden="true">
          <Icon />
        </span>
      )}
      <h3 className="ui-empty__title">{title}</h3>
      {description && <p className="ui-empty__description">{description}</p>}
      {action && <div className="ui-empty__action">{action}</div>}
    </div>
  );
}

// ==========================================
// PROTOTYPE NOTICE
// ==========================================
// Marks UI that is not connected to a working backend yet.
// variant: inline (small tag) | banner (explanatory block)

export function PrototypeNotice({
  variant = "inline",
  title = "Prototype",
  children,
  className,
}) {
  if (variant === "inline") {
    return (
      <span className={cn("ui-proto-tag", className)}>
        <FlaskConical aria-hidden="true" />
        {title}
      </span>
    );
  }

  return (
    <div className={cn("ui-proto-banner", className)} role="note">
      <FlaskConical className="ui-proto-banner__icon" aria-hidden="true" />
      <div>
        <p className="ui-proto-banner__title">{title}</p>
        {children && <p className="ui-proto-banner__text">{children}</p>}
      </div>
    </div>
  );
}
