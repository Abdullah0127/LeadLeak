import { Link } from "react-router-dom";
import { ArrowRight, Check, Crown, Layers, Sprout } from "lucide-react";

import { cn } from "../../lib/cn";
import Button from "../design/Button";
import IconChip from "../design/IconChip";
import { PRICING } from "./content";
import Reveal from "./Reveal";
import SectionHeading from "./SectionHeading";
import "./marketing.css";

// ==========================================
// PRICING
// ==========================================
// Plans, prices and features are unchanged from the previous homepage.

const PLAN_ICONS = { Starter: Sprout, Pro: Crown, Agency: Layers };
const PLAN_TONES = { Starter: "cyan", Pro: "violet", Agency: "blue" };

function PricingSection() {
  return (
    <section id="pricing" className="mk-section" aria-labelledby="pricing-title">
      <div className="mk-container">
        <SectionHeading
          id="pricing-title"
          eyebrow={PRICING.eyebrow}
          titleStart={PRICING.titleStart}
          titleAccent={PRICING.titleAccent}
          description={PRICING.description}
        />

        <ul className="mk-pricing-grid">
          {PRICING.plans.map((plan, index) => (
            <Reveal as="li" key={plan.name} delay={index * 0.1}>
              <article
                className={cn("mk-plan", plan.popular && "mk-plan--popular")}
                aria-labelledby={`plan-${plan.name}`}
              >
                {plan.popular && <span className="mk-plan__badge">Most popular</span>}
                <div className="mk-plan__head">
                  <IconChip icon={PLAN_ICONS[plan.name]} tone={PLAN_TONES[plan.name]} shape="rounded" size="md" />
                  <h3 id={`plan-${plan.name}`} className="mk-plan__name">
                    {plan.name}
                  </h3>
                </div>
                <p className="mk-plan__description">{plan.description}</p>
                <p className="mk-plan__price">
                  <span className="mk-plan__currency">$</span>
                  <span className="mk-plan__amount">{plan.price}</span>
                  <span className="mk-plan__period">{plan.period}</span>
                </p>
                <p className="mk-plan__websites">{plan.websites}</p>
                <Button
                  as={Link}
                  to="/register"
                  variant={plan.popular ? "primary" : "secondary"}
                  fullWidth
                  iconRight={ArrowRight}
                >
                  {plan.buttonText}
                </Button>
                <ul className="mk-checklist mk-plan__features">
                  {plan.features.map((feature) => (
                    <li key={feature}>
                      <Check aria-hidden="true" />
                      {feature}
                    </li>
                  ))}
                </ul>
              </article>
            </Reveal>
          ))}
        </ul>

        <Reveal className="mk-pricing__note">
          <span className="mk-pricing__dot" aria-hidden="true" />
          {PRICING.note} <Link to="/register">{PRICING.noteLink}</Link>
        </Reveal>
      </div>
    </section>
  );
}

export default PricingSection;
