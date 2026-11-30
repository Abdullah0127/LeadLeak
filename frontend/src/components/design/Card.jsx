import { cn } from "../../lib/cn";
import "./surfaces.css";

// ==========================================
// GLASS CARD
// ==========================================
// variant: default | container | blue | lavender | cyan | pink | strong | sunken
//   default   → soft white glass        container → main content area
//   tints     → stats / highlights      strong    → interactive panels, forms
//   sunken    → recessed well inside another card
// interactive: adds hover lift (use for clickable cards)
// title/subtitle/actions render a standard card header.

function Card({
  as: Component = "section",
  variant = "default",
  interactive = false,
  padding = "md",
  title,
  subtitle,
  actions,
  headingLevel: Heading = "h2",
  className,
  children,
  ...props
}) {
  const hasHeader = title || subtitle || actions;

  return (
    <Component
      className={cn(
        "ui-card",
        `ui-card--${variant}`,
        `ui-card--pad-${padding}`,
        interactive && "ui-card--interactive",
        className,
      )}
      {...props}
    >
      {hasHeader && (
        <header className="ui-card__header">
          <div className="ui-card__heading">
            {title && <Heading className="ui-card__title">{title}</Heading>}
            {subtitle && <p className="ui-card__subtitle">{subtitle}</p>}
          </div>
          {actions && <div className="ui-card__actions">{actions}</div>}
        </header>
      )}
      {children}
    </Component>
  );
}

export default Card;
