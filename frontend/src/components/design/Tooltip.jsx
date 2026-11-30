import { cloneElement, useId, useRef, useState } from "react";

import { cn } from "../../lib/cn";
import "./overlays.css";

// ==========================================
// TOOLTIP
// ==========================================
// Shows on hover (after a short delay) and on keyboard focus.
// The child element is linked to the tooltip with aria-describedby.
// side: top | right | bottom | left

const SHOW_DELAY_MS = 250;

function Tooltip({ content, side = "top", disabled = false, children, className }) {
  const [visible, setVisible] = useState(false);
  const timerRef = useRef(null);
  const tooltipId = useId();

  if (disabled || !content) return children;

  const show = (delay = SHOW_DELAY_MS) => {
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setVisible(true), delay);
  };

  const hide = () => {
    clearTimeout(timerRef.current);
    setVisible(false);
  };

  return (
    <span
      className={cn("ui-tooltip-anchor", className)}
      onPointerEnter={() => show()}
      onPointerLeave={hide}
      onFocus={() => show(0)}
      onBlur={hide}
      onKeyDown={(event) => event.key === "Escape" && hide()}
    >
      {cloneElement(children, { "aria-describedby": tooltipId })}
      <span
        id={tooltipId}
        role="tooltip"
        className={cn("ui-tooltip", `ui-tooltip--${side}`, visible && "is-visible")}
      >
        {content}
      </span>
    </span>
  );
}

export default Tooltip;
