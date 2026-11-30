import { Link } from "react-router-dom";
import { ArrowRight, PlayCircle, Sparkles } from "lucide-react";

import Button from "../design/Button";
import TiltCard from "../design/TiltCard";
import { HERO } from "./content";
import { HERO_PHOTO } from "./photos";
import { DashboardPreview } from "./Previews";
import Reveal from "./Reveal";
import "./marketing.css";

// ==========================================
// HERO
// ==========================================
// Full-width photographic background (real photo, responsive WebP with a
// JPEG fallback, high fetch priority) under a blue-lavender overlay, with
// centred heading, subheading and calls to action. A static image is used
// instead of video: it is lighter on mobile data and needs no
// reduced-motion fallback. The illustrative product preview sits below,
// overlapping the hero edge.

function HeroSection() {
  return (
    <section className="mk-hero" aria-labelledby="hero-title">
      <div className="mk-hero__media" aria-hidden="true">
        <picture>
          <source
            type="image/webp"
            srcSet={HERO_PHOTO.webpSrcSet}
            sizes="100vw"
          />
          <img
            src={HERO_PHOTO.fallback}
            alt=""
            width={HERO_PHOTO.width}
            height={HERO_PHOTO.height}
            fetchPriority="high"
            decoding="async"
            className="mk-hero__img"
          />
        </picture>
        <span className="mk-hero__overlay" />
      </div>

      <div className="mk-container mk-hero__content">
        <Reveal className="mk-hero__copy">
          <p className="mk-pill mk-pill--on-dark">
            <Sparkles aria-hidden="true" />
            {HERO.eyebrow}
          </p>
          <h1 id="hero-title" className="mk-hero__title">
            {HERO.titleStart} <span className="mk-hero__accent">{HERO.titleAccent}</span>
          </h1>
          <p className="mk-hero__lead">{HERO.description}</p>

          <div className="mk-hero__actions">
            <Button as={Link} to="/register" size="lg" iconRight={ArrowRight}>
              Start monitoring
            </Button>
            <Button as={Link} to="/#how-it-works" size="lg" variant="light" icon={PlayCircle}>
              See how it works
            </Button>
          </div>

          <ul className="mk-hero__chips" aria-label="What LeadLeak covers">
            {HERO.chips.map(({ label, icon: Icon, soon }) => (
              <li key={label} className="mk-chip mk-chip--on-dark">
                <Icon aria-hidden="true" />
                {label}
                {soon && <span className="mk-chip__soon">Coming soon</span>}
              </li>
            ))}
          </ul>
        </Reveal>
      </div>

      <p className="mk-hero__credit">
        Photo:{" "}
        <a href={HERO_PHOTO.credit.url} target="_blank" rel="noopener noreferrer">
          {HERO_PHOTO.credit.name}
        </a>{" "}
        on Unsplash
      </p>

      <div className="mk-container mk-hero__preview">
        <Reveal delay={0.15} y={30}>
          <TiltCard className="mk-hero__tilt">
            <DashboardPreview />
          </TiltCard>
        </Reveal>
      </div>
    </section>
  );
}

export default HeroSection;
