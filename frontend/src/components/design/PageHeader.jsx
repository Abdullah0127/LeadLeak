import { cn } from "../../lib/cn";
import "./surfaces.css";

// ==========================================
// PAGE HEADER
// ==========================================

function PageHeader({ eyebrow, title, description, actions, className }) {
  return (
    <header className={cn("ui-page-header", className)}>
      <div className="ui-page-header__text">
        {eyebrow && <p className="ui-page-header__eyebrow">{eyebrow}</p>}
        <h1 className="ui-page-header__title">{title}</h1>
        {description && <p className="ui-page-header__description">{description}</p>}
      </div>
      {actions && <div className="ui-page-header__actions">{actions}</div>}
    </header>
  );
}

export default PageHeader;
