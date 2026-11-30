import { useEffect, useId, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Menu, X } from "lucide-react";

import { cn } from "../../lib/cn";
import Button from "../design/Button";
import IconButton from "../design/IconButton";
import LogoMark from "../navigation/LogoMark";
import { NAV_LINKS } from "./content";
import "./marketing.css";

// ==========================================
// SITE HEADER
// ==========================================
// Floating glass navigation bar for public pages. Becomes more opaque
// after scrolling. On small screens the links move into a menu panel.

function SiteHeader() {
  const { pathname, hash } = useLocation();
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuPath, setMenuPath] = useState(pathname + hash);
  const menuId = useId();

  // Close the mobile menu after navigating.
  if (menuPath !== pathname + hash) {
    setMenuPath(pathname + hash);
    if (menuOpen) setMenuOpen(false);
  }

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 12);
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const handleKey = (event) => event.key === "Escape" && setMenuOpen(false);
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [menuOpen]);

  return (
    <header className={cn("mk-header", scrolled && "is-scrolled")}>
      <div className="mk-header__bar">
        <Link to="/" className="mk-header__brand" aria-label="LeadLeak home">
          <LogoMark size={34} />
        </Link>

        <nav className="mk-header__nav" aria-label="Main">
          <ul>
            {NAV_LINKS.map((link) => (
              <li key={link.href}>
                <Link to={link.href} className="mk-header__link">
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="mk-header__actions">
          <NavLink to="/login" className="mk-header__login">
            Log in
          </NavLink>
          <Button as={Link} to="/register" size="sm" iconRight={ArrowRight} className="mk-header__cta">
            Get started
          </Button>
          <IconButton
            icon={menuOpen ? X : Menu}
            label={menuOpen ? "Close menu" : "Open menu"}
            size="sm"
            className="mk-header__menu-btn"
            aria-expanded={menuOpen}
            aria-controls={menuId}
            onClick={() => setMenuOpen((open) => !open)}
          />
        </div>
      </div>

      <AnimatePresence>
        {menuOpen && (
          <motion.nav
            id={menuId}
            aria-label="Mobile"
            className="mk-header__mobile"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
          >
            <ul>
              {NAV_LINKS.map((link) => (
                <li key={link.href}>
                  <Link to={link.href} className="mk-header__mobile-link">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
            <div className="mk-header__mobile-actions">
              <Button as={Link} to="/login" variant="secondary" fullWidth>
                Log in
              </Button>
              <Button as={Link} to="/register" fullWidth iconRight={ArrowRight}>
                Get started
              </Button>
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}

export default SiteHeader;
