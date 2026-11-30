import { Badge } from "../design/Feedback";
import IconChip from "../design/IconChip";
import { FEATURES, SHOWCASES } from "./content";
import PhotoFigure from "./PhotoFigure";
import { FEATURE_PHOTOS } from "./photos";
import Reveal from "./Reveal";
import SectionHeading from "./SectionHeading";
import "./marketing.css";

// ==========================================
// FEATURES + FEATURE SHOWCASES
// ==========================================
// Overview grid of the four capabilities, followed by alternating
// deep-dives for uptime, SSL and analytics, each with a real photograph.

function FeaturesSection() {
  return (
    <section id="features" className="mk-section" aria-labelledby="features-title">
      <div className="mk-container">
        <SectionHeading
          id="features-title"
          eyebrow={FEATURES.eyebrow}
          titleStart={FEATURES.titleStart}
          titleAccent={FEATURES.titleAccent}
          description={FEATURES.description}
          align="split"
        />

        <ul className="mk-feature-grid">
          {FEATURES.items.map((feature, index) => (
            <Reveal as="li" key={feature.title} delay={index * 0.08} className={`mk-feature mk-feature--${feature.tone}`}>
              <div className="mk-feature__top">
                <IconChip icon={feature.icon} tone={feature.tone === "pink" ? "pink" : feature.tone} size="lg" shape="rounded" />
                {feature.soon ? <Badge tone="warning">Coming soon</Badge> : <Badge tone="accent">Live</Badge>}
              </div>
              <p className="mk-feature__label">{feature.label}</p>
              <h3 className="mk-feature__title">{feature.title}</h3>
              <p className="mk-feature__text">{feature.description}</p>
            </Reveal>
          ))}
        </ul>

        <div className="mk-showcases">
          {SHOWCASES.map((showcase, index) => (
            <article
              key={showcase.id}
              className={`mk-showcase ${index % 2 === 1 ? "mk-showcase--reverse" : ""}`}
              aria-labelledby={`showcase-${showcase.id}`}
            >
              <Reveal className="mk-showcase__copy">
                <p className="mk-eyebrow">{showcase.eyebrow}</p>
                <h3 id={`showcase-${showcase.id}`} className="mk-showcase__title">
                  {showcase.title}
                </h3>
                <p className="mk-lead">{showcase.description}</p>
                <ul className="mk-points">
                  {showcase.points.map(({ icon: Icon, text }) => (
                    <li key={text}>
                      <span className="mk-points__icon" aria-hidden="true">
                        <Icon />
                      </span>
                      {text}
                    </li>
                  ))}
                </ul>
              </Reveal>
              <Reveal className="mk-showcase__visual" delay={0.1} y={28}>
                <PhotoFigure photo={FEATURE_PHOTOS[showcase.visual]} />
              </Reveal>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

export default FeaturesSection;
