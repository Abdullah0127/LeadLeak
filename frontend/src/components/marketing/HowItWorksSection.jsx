import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";

import Button from "../design/Button";
import IconChip from "../design/IconChip";
import { STEPS } from "./content";
import Reveal from "./Reveal";
import SectionHeading from "./SectionHeading";
import "./marketing.css";

// ==========================================
// HOW IT WORKS
// ==========================================
// Four numbered steps joined by a gradient line (vertical on mobile).

const STEP_TONES = ["violet", "blue", "cyan", "lavender"];

function HowItWorksSection() {
  return (
    <section id="how-it-works" className="mk-section mk-section--tinted" aria-labelledby="how-title">
      <div className="mk-container">
        <SectionHeading
          id="how-title"
          eyebrow={STEPS.eyebrow}
          titleStart={STEPS.titleStart}
          titleAccent={STEPS.titleAccent}
          description={STEPS.description}
        />

        <ol className="mk-steps">
          {STEPS.items.map((step, index) => (
            <Reveal as="li" key={step.title} delay={index * 0.1} className="mk-step">
              <div className="mk-step__marker">
                <IconChip icon={step.icon} tone={STEP_TONES[index]} size="lg" />
                <span className="mk-step__number" aria-hidden="true">
                  {String(index + 1).padStart(2, "0")}
                </span>
              </div>
              <p className="mk-step__label">
                <span className="ll-visually-hidden">Step {index + 1}: </span>
                {step.label}
              </p>
              <h3 className="mk-step__title">{step.title}</h3>
              <p className="mk-step__text">{step.description}</p>
            </Reveal>
          ))}
        </ol>

        <Reveal className="mk-callout">
          <p>
            {STEPS.closing} <strong>{STEPS.closingAccent}</strong>
          </p>
          <Button as={Link} to="/register" iconRight={ArrowRight}>
            Create your account
          </Button>
        </Reveal>
      </div>
    </section>
  );
}

export default HowItWorksSection;
