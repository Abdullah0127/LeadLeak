import { forwardRef } from "react";

import { cn } from "../../lib/cn";
import "./buttons.css";

// ==========================================
// ICON BUTTON
// ==========================================
// A square glass button for icon-only actions. `label` is required and
// becomes the accessible name. `dot` shows a small notification indicator.

const IconButton = forwardRef(function IconButton(
  { icon: Icon, label, dot = false, size = "md", className, type = "button", ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      className={cn("ui-icon-btn", `ui-icon-btn--${size}`, className)}
      {...props}
    >
      <Icon className="ui-icon-btn__icon" aria-hidden="true" />
      {dot && <span className="ui-icon-btn__dot" aria-hidden="true" />}
    </button>
  );
});

export default IconButton;
