import { useRef } from "react";

import { cn } from "../../lib/cn";
import { usePrefersReducedMotion } from "../../hooks/usePrefersReducedMotion";
import "./surfaces.css";

// ==========================================
// TILT CARD
// ==========================================
// Adds a subtle 3D tilt and light sheen that follows the pointer.
// Disabled for touch pointers and when the user prefers reduced motion.

const MAX_TILT_DEG = 4;

function TiltCard({ className, children, ...props }) {
  const ref = useRef(null);
  const reducedMotion = usePrefersReducedMotion();

  const handlePointerMove = (event) => {
    if (reducedMotion || event.pointerType !== "mouse") return;
    const element = ref.current;
    const rect = element.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;

    element.style.setProperty("--tilt-x", `${(0.5 - y) * MAX_TILT_DEG * 2}deg`);
    element.style.setProperty("--tilt-y", `${(x - 0.5) * MAX_TILT_DEG * 2}deg`);
    element.style.setProperty("--sheen-x", `${x * 100}%`);
    element.style.setProperty("--sheen-y", `${y * 100}%`);
    element.classList.add("is-tilting");
  };

  const handlePointerLeave = () => {
    const element = ref.current;
    element.style.setProperty("--tilt-x", "0deg");
    element.style.setProperty("--tilt-y", "0deg");
    element.classList.remove("is-tilting");
  };

  return (
    <div
      ref={ref}
      className={cn("ui-tilt", className)}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      {...props}
    >
      {children}
    </div>
  );
}

export default TiltCard;
