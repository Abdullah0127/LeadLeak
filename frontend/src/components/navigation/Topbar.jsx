import { Menu } from "lucide-react";

import IconButton from "../design/IconButton";
import LogoMark from "./LogoMark";
import "./navigation.css";

// ==========================================
// TOPBAR
// ==========================================
// Greeting / page title on the left; search, notifications and quick
// actions on the right (reference layout). On small screens a menu button
// opens the navigation drawer.

function Topbar({ title, subtitle, search, notifications, actions, onOpenMenu, showMenuButton }) {
  return (
    <header className="nav-topbar">
      {showMenuButton && (
        <div className="nav-topbar__mobile-brand">
          <IconButton icon={Menu} label="Open navigation menu" onClick={onOpenMenu} />
          <LogoMark size={30} />
        </div>
      )}

      <div className="nav-topbar__heading">
        <h1 className="nav-topbar__title">{title}</h1>
        {subtitle && <p className="nav-topbar__subtitle">{subtitle}</p>}
      </div>

      <div className="nav-topbar__tools">
        {search}
        {notifications}
        {actions}
      </div>
    </header>
  );
}

export default Topbar;
