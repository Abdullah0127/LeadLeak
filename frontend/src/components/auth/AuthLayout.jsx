import { Activity, BellRing, ShieldCheck } from "lucide-react";

import { cn } from "../../lib/cn";
import { StatusPill } from "../design/Feedback";
import IconChip from "../design/IconChip";
import { PreviewLabel } from "../marketing/Previews";
import LogoMark from "../navigation/LogoMark";
import "./auth.css";

// ==========================================
// AUTH LAYOUT
// ==========================================
// Glass form card + brand panel, shared by Login, Register and
// Workspace setup. `standalone` adds the canvas and logo for pages that
// render outside the public layout (workspace setup).

const POINTS = [
  { icon: Activity, text: "Uptime and response-time checks every five minutes" },
  { icon: ShieldCheck, text: "SSL certificate monitoring with expiry warnings" },
  { icon: BellRing, text: "Email alerts when a website goes down and recovers" },
];

function AuthAside() {
  return (
    <aside className="auth-aside" aria-label="About LeadLeak">
      <p className="auth-aside__eyebrow">Website monitoring</p>
      <h2 className="auth-aside__title">
        Never lose <span>a lead.</span>
      </h2>
      <ul className="auth-aside__points">
        {POINTS.map(({ icon: Icon, text }) => (
          <li key={text}>
            <span className="auth-aside__icon" aria-hidden="true">
              <Icon />
            </span>
            {text}
          </li>
        ))}
      </ul>

      <figure className="auth-aside__preview" aria-label="Illustrative preview with sample data">
        <PreviewLabel />
        <div className="auth-aside__card">
          <IconChip icon={Activity} tone="blue" shape="rounded" size="md" />
          <span>
            <strong>example.com</strong>
            <small>Last checked just now</small>
          </span>
          <StatusPill size="sm" tone="success" label="Online" pulse />
        </div>
      </figure>
    </aside>
  );
}

function AuthLayout({
  icon,
  eyebrow,
  title,
  description,
  children,
  footer,
  note,
  standalone = false,
  showAside = true,
}) {
  const content = (
    <div className={cn("auth", !showAside && "auth--single")}>
      <section className="auth-card" aria-labelledby="auth-title">
        <header className="auth-card__header">
          {icon && <IconChip icon={icon} tone="blue" shape="rounded" size="lg" />}
          {eyebrow && <p className="auth-card__eyebrow">{eyebrow}</p>}
          <h1 id="auth-title" className="auth-card__title">
            {title}
          </h1>
          {description && <p className="auth-card__description">{description}</p>}
        </header>
        {children}
        {footer && <div className="auth-card__footer">{footer}</div>}
      </section>
      {showAside && <AuthAside />}
      {note && <p className="auth-note">{note}</p>}
    </div>
  );

  if (!standalone) return content;

  return (
    <div className="ll-app auth-standalone">
      <a href="#main-content" className="ll-skip-link">
        Skip to content
      </a>
      <header className="auth-standalone__brand">
        <LogoMark size={36} />
      </header>
      <main id="main-content">{content}</main>
    </div>
  );
}

export default AuthLayout;
