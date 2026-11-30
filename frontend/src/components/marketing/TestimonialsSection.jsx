import { Quote } from "lucide-react";

import { PrototypeNotice } from "../design/Feedback";
import IconChip from "../design/IconChip";
import { TESTIMONIALS } from "./content";
import Reveal from "./Reveal";
import SectionHeading from "./SectionHeading";
import "./marketing.css";

// ==========================================
// TESTIMONIALS (PLACEHOLDERS)
// ==========================================
// No genuine testimonials exist yet. Each card is visibly marked as a
// placeholder, and a notice explains this above the cards.

function TestimonialsSection() {
  const hasPlaceholders = TESTIMONIALS.items.some((item) => item.placeholder);

  return (
    <section id="testimonials" className="mk-section mk-section--tinted" aria-labelledby="testimonials-title">
      <div className="mk-container">
        <SectionHeading
          id="testimonials-title"
          eyebrow={TESTIMONIALS.eyebrow}
          titleStart={TESTIMONIALS.titleStart}
          titleAccent={TESTIMONIALS.titleAccent}
          description={TESTIMONIALS.description}
        />

        {hasPlaceholders && (
          <Reveal className="mk-testimonials__notice">
            <PrototypeNotice variant="banner" title="Placeholder testimonials">
              These cards are placeholders, not real customer quotes. They will be replaced with genuine,
              approved customer stories.
            </PrototypeNotice>
          </Reveal>
        )}

        <ul className="mk-testimonial-grid">
          {TESTIMONIALS.items.map((item, index) => (
            <Reveal as="li" key={item.id} delay={index * 0.1}>
              <figure className="mk-testimonial">
                {item.placeholder && <span className="mk-testimonial__badge">Placeholder</span>}
                <Quote className="mk-testimonial__mark" aria-hidden="true" />
                <blockquote className="mk-testimonial__quote">{item.quote}</blockquote>
                <figcaption className="mk-testimonial__author">
                  <IconChip icon={item.icon} tone={["lavender", "blue", "cyan"][index % 3]} size="md" />
                  <span>
                    <strong>{item.name}</strong>
                    <small>
                      {item.role} · {item.company}
                    </small>
                  </span>
                </figcaption>
              </figure>
            </Reveal>
          ))}
        </ul>
      </div>
    </section>
  );
}

export default TestimonialsSection;
