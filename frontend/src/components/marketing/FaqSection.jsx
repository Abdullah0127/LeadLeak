import { useId, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Mail, Plus, ShieldCheck } from "lucide-react";

import { cn } from "../../lib/cn";
import Button from "../design/Button";
import IconChip from "../design/IconChip";
import { FAQ, FOOTER } from "./content";
import Reveal from "./Reveal";
import SectionHeading from "./SectionHeading";
import "./marketing.css";

// ==========================================
// FAQ
// ==========================================
// Accessible accordion: each question is a button with aria-expanded and
// aria-controls pointing at its answer region.

function FaqItem({ item, open, onToggle }) {
  const id = useId();
  return (
    <li className={cn("mk-faq__item", open && "is-open")}>
      <h3 className="mk-faq__question">
        <button
          type="button"
          id={`${id}-q`}
          aria-expanded={open}
          aria-controls={`${id}-a`}
          onClick={onToggle}
        >
          <span>{item.question}</span>
          <Plus className="mk-faq__icon" aria-hidden="true" />
        </button>
      </h3>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id={`${id}-a`}
            role="region"
            aria-labelledby={`${id}-q`}
            className="mk-faq__answer"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
          >
            <p>{item.answer}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </li>
  );
}

function FaqSection() {
  const [openIndex, setOpenIndex] = useState(0);

  return (
    <section id="faq" className="mk-section mk-section--tinted" aria-labelledby="faq-title">
      <div className="mk-container mk-faq">
        <div className="mk-faq__intro">
          <SectionHeading
            id="faq-title"
            eyebrow={FAQ.eyebrow}
            titleStart={FAQ.titleStart}
            titleAccent={FAQ.titleAccent}
            description={FAQ.description}
            align="left"
          />
          <Reveal className="mk-faq__support">
            <IconChip icon={ShieldCheck} tone="blue" size="md" />
            <span>
              <strong>LeadLeak Support</strong>
              <small>{FAQ.supportNote}</small>
            </span>
            <Button as="a" href={`mailto:${FOOTER.email}`} variant="secondary" size="sm" icon={Mail}>
              Email us
            </Button>
          </Reveal>
        </div>

        <Reveal as="ul" className="mk-faq__list">
          {FAQ.items.map((item, index) => (
            <FaqItem
              key={item.question}
              item={item}
              open={openIndex === index}
              onToggle={() => setOpenIndex((current) => (current === index ? -1 : index))}
            />
          ))}
        </Reveal>
      </div>
    </section>
  );
}

export default FaqSection;
