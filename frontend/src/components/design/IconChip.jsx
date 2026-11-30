import { cn } from "../../lib/cn";
import "./surfaces.css";

// ==========================================
// ICON CHIP
// ==========================================
// Round gradient badge holding an icon (stat cards, list items).
// tone: violet | blue | cyan | lavender | pink | success | warning | danger

function IconChip({ icon: Icon, tone = "violet", size = "md", shape = "circle", className }) {
  return (
    <span
      className={cn(
        "ui-chip",
        `ui-chip--${tone}`,
        `ui-chip--${size}`,
        `ui-chip--${shape}`,
        className,
      )}
      aria-hidden="true"
    >
      <Icon className="ui-chip__icon" />
    </span>
  );
}

export default IconChip;
