import { Check } from "lucide-react";

import IconChip from "../design/IconChip";
import TiltCard from "../design/TiltCard";
import { AUDIENCES } from "./content";
import Reveal from "./Reveal";
import SectionHeading from "./SectionHeading";
import "./marketing.css";

// ==========================================
// WHO IT'S FOR / BENEFITS
// ==========================================

function AudienceSection() {
  return (
    <section id="who-its-for" className="mk-section" aria-labelledby="audience-title">
      <div className="mk-container">
        <SectionHeading
          id="audience-title"
          eyebrow={AUDIENCES.eyebrow}
          titleStart={AUDIENCES.titleStart}
          titleAccent={AUDIENCES.titleAccent}
          description={AUDIENCES.description}
          align="split"
        />

        <ul className="mk-audience-grid">
          {AUDIENCES.items.map((audience, index) => (
            <Reveal as="li" key={audience.title} delay={index * 0.1}>
              <TiltCard className="mk-audience-tilt">
                <article className={`mk-audience mk-audience--${audience.tone}`}>
                  <div className="mk-audience__top">
                    <IconChip icon={audience.icon} tone={audience.tone} size="lg" shape="rounded" />
                    <span className="mk-audience__tag">{audience.tag}</span>
                  </div>
                  <h3 className="mk-audience__title">{audience.title}</h3>
                  <p className="mk-audience__text">{audience.description}</p>
                  <ul className="mk-checklist">
                    {audience.points.map((point) => (
                      <li key={point}>
                        <Check aria-hidden="true" />
                        {point}
                      </li>
                    ))}
                  </ul>
                </article>
              </TiltCard>
            </Reveal>
          ))}
        </ul>
      </div>
    </section>
  );
}

export default AudienceSection;
