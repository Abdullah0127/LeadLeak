import { NavLink } from "react-router-dom";

import { cn } from "../../lib/cn";
import { Badge } from "../design/Feedback";
import Tooltip from "../design/Tooltip";
import LogoMark from "./LogoMark";
import "./navigation.css";

// ==========================================
// SIDEBAR
// ==========================================
// Floating glass sidebar (reference layout).
// mode: "full" (labels) | "rail" (icons + tooltips)
// header: slot under the logo (workspace switcher)
// footer: slot at the bottom (user card)
// activePath: optional override used by the style tile preview.

function NavItem({ item, mode, activePath, onNavigate, badge }) {
  const Icon = item.icon;
  const isRail = mode === "rail";

  if (item.soon) {
    const content = (
      <span
        className="nav-item nav-item--soon"
        aria-disabled="true"
        aria-label={isRail ? `${item.label} (coming soon)` : undefined}
        tabIndex={isRail ? 0 : undefined}
      >
        <Icon className="nav-item__icon" aria-hidden="true" />
        <span className="nav-item__label">{item.label}</span>
        <span className="nav-item__soon">Soon</span>
      </span>
    );

    return (
      <li>
        <Tooltip content={`${item.label} · coming soon`} side="right" disabled={!isRail}>
          {content}
        </Tooltip>
      </li>
    );
  }

  const link = (
    <NavLink
      to={item.path}
      end={item.end !== false}
      onClick={onNavigate}
      aria-label={isRail ? item.label : undefined}
      className={({ isActive }) => {
        const active = activePath ? activePath === item.path : isActive;
        return cn("nav-item", active && "is-active");
      }}
      aria-current={activePath ? (activePath === item.path ? "page" : undefined) : undefined}
    >
      <Icon className="nav-item__icon" aria-hidden="true" />
      <span className="nav-item__label">{item.label}</span>
      {badge > 0 && (
        <Badge tone="danger" className="nav-item__badge">
          {badge > 9 ? "9+" : badge}
          <span className="ll-visually-hidden"> unread</span>
        </Badge>
      )}
    </NavLink>
  );

  return (
    <li>
      <Tooltip content={item.label} side="right" disabled={!isRail}>
        {link}
      </Tooltip>
    </li>
  );
}

function Sidebar({
  items,
  mode = "full",
  header,
  footer,
  badges = {},
  activePath,
  onNavigate,
  className,
}) {
  return (
    <aside className={cn("nav-sidebar", `nav-sidebar--${mode}`, className)}>
      <div className="nav-sidebar__brand">
        <LogoMark showWordmark={mode === "full"} />
      </div>

      {header && <div className="nav-sidebar__header">{header}</div>}

      <nav className="nav-sidebar__nav" aria-label="Main navigation">
        <ul className="nav-sidebar__list">
          {items.map((item) => (
            <NavItem
              key={item.id}
              item={item}
              mode={mode}
              activePath={activePath}
              onNavigate={onNavigate}
              badge={badges[item.id]}
            />
          ))}
        </ul>
      </nav>

      {footer && <div className="nav-sidebar__footer">{footer}</div>}
    </aside>
  );
}

export default Sidebar;
