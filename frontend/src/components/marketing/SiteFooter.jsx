import { Link } from "react-router-dom";
import { ArrowUp, Mail } from "lucide-react";

import LogoMark from "../navigation/LogoMark";
import { FOOTER } from "./content";
import "./marketing.css";

// ==========================================
// SITE FOOTER
// ==========================================
// Every link points at a real route, homepage section or email address.

const YEAR = new Date().getFullYear();

function SiteFooter() {
  return (
    <footer className="mk-footer">
      <div className="mk-container">
        <div className="mk-footer__card">
          <div className="mk-footer__top">
            <div className="mk-footer__brand">
              <Link to="/" aria-label="LeadLeak home">
                <LogoMark size={34} />
              </Link>
              <p>{FOOTER.description}</p>
              <a href={`mailto:${FOOTER.email}`} className="mk-footer__contact">
                <span className="mk-footer__contact-icon" aria-hidden="true">
                  <Mail />
                </span>
                <span>
                  <small>Email us</small>
                  <strong>{FOOTER.email}</strong>
                </span>
              </a>
            </div>

            <nav className="mk-footer__columns" aria-label="Footer">
              {FOOTER.columns.map((column) => (
                <div key={column.title} className="mk-footer__column">
                  <h2 className="mk-footer__heading">{column.title}</h2>
                  <ul>
                    {column.links.map((link) => (
                      <li key={link.label}>
                        {link.external ? (
                          <a href={link.href}>{link.label}</a>
                        ) : (
                          <Link to={link.href}>{link.label}</Link>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </nav>
          </div>

          <div className="mk-footer__bottom">
            <p>© {YEAR} LeadLeak. All rights reserved.</p>
            <p className="mk-footer__tagline">
              <span aria-hidden="true" />
              {FOOTER.tagline}
            </p>
            <button
              type="button"
              className="mk-footer__top-btn"
              onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
            >
              Back to top
              <ArrowUp aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}

export default SiteFooter;
