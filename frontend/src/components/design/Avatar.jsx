import { cn } from "../../lib/cn";
import { getInitials } from "../../lib/format";
import "./surfaces.css";

// ==========================================
// AVATAR
// ==========================================
// Initials on a gradient picked consistently from the name.

const TONES = ["violet", "blue", "cyan", "lavender", "pink"];

const toneFromName = (name = "") => {
  let hash = 0;
  for (const character of name) hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  return TONES[hash % TONES.length];
};

function Avatar({ name, size = "md", shape = "circle", className }) {
  return (
    <span
      className={cn(
        "ui-avatar",
        `ui-avatar--${size}`,
        `ui-avatar--${shape}`,
        `ui-chip--${toneFromName(name)}`,
        className,
      )}
      aria-hidden="true"
    >
      {getInitials(name)}
    </span>
  );
}

export default Avatar;
