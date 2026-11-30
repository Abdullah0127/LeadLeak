import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";

import Button from "../design/Button";
import { FINAL_CTA } from "./content";
import Reveal from "./Reveal";
import "./marketing.css";

// ==========================================
// FINAL CALL TO ACTION
// ==========================================
// The one deep-gradient band on the page (shared --surface-deep token).

function FinalCtaSection() {
  return (
    <section className="mk-section mk-cta-section" aria-labelledby="cta-title">
      <div className="mk-container">
        <Reveal className="mk-cta">
          <div className="mk-cta__glow" aria-hidden="true" />
          <p className="mk-eyebrow mk-eyebrow--light">{FINAL_CTA.eyebrow}</p>
          <h2 id="cta-title" className="mk-cta__title">
            {FINAL_CTA.titleStart} <span>{FINAL_CTA.titleAccent}</span>
          </h2>
          <p className="mk-cta__text">{FINAL_CTA.description}</p>
          <div className="mk-cta__actions">
            <Button as={Link} to="/register" variant="light" size="lg" iconRight={ArrowRight}>
              Start monitoring
            </Button>
            <Link to="/login" className="mk-cta__link">
              Sign in to your account
            </Link>
          </div>
          <p className="mk-cta__trust">{FINAL_CTA.trust}</p>

          <ul className="mk-cta__signals">
            {FINAL_CTA.signals.map(({ title, text, icon: Icon }) => (
              <li key={title}>
                <span className="mk-cta__signal-icon" aria-hidden="true">
                  <Icon />
                </span>
                <span>
                  <strong>{title}</strong>
                  <small>{text}</small>
                </span>
              </li>
            ))}
          </ul>
        </Reveal>
      </div>
    </section>
  );
}

export default FinalCtaSection;
