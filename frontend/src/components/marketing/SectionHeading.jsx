import { cn } from "../../lib/cn";
import Reveal from "./Reveal";
import "./marketing.css";

// ==========================================
// SECTION HEADING
// ==========================================
// Eyebrow pill · title (with gradient accent line) · description.
// align: "center" | "left" | "split" (title left, description right)

function SectionHeading({
  id,
  eyebrow,
  titleStart,
  titleAccent,
  description,
  align = "center",
  tone = "default",
  as: Heading = "h2",
  className,
}) {
  return (
    <Reveal className={cn("mk-heading", `mk-heading--${align}`, tone === "light" && "mk-heading--light", className)}>
      <div className="mk-heading__main">
        {eyebrow && <p className="mk-eyebrow">{eyebrow}</p>}
        <Heading id={id} className="mk-title">
          {titleStart}
          {titleAccent && (
            <>
              {" "}
              <span className="mk-title__accent">{titleAccent}</span>
            </>
          )}
        </Heading>
      </div>
      {description && <p className="mk-lead">{description}</p>}
    </Reveal>
  );
}

export default SectionHeading;
