import { useEffect, useRef, useState } from "react";

import { usePrefersReducedMotion } from "../../hooks/usePrefersReducedMotion";

// ==========================================
// ANIMATED NUMBER
// ==========================================
// Counts up to `value` when it changes. Shows the final value immediately
// for users who prefer reduced motion. Non-numeric values render as-is.

const easeOutCubic = (t) => 1 - (1 - t) ** 3;

function AnimatedNumber({ value, format = (n) => Math.round(n).toLocaleString(), duration = 900 }) {
  const reducedMotion = usePrefersReducedMotion();
  const isNumber = typeof value === "number" && Number.isFinite(value);
  const animate = isNumber && !reducedMotion;
  const [display, setDisplay] = useState(0);
  const fromRef = useRef(0);

  useEffect(() => {
    if (!animate) return undefined;

    const from = fromRef.current;
    const start = performance.now();
    let frame;

    const tick = (now) => {
      const progress = Math.min(1, (now - start) / duration);
      setDisplay(from + (value - from) * easeOutCubic(progress));
      if (progress < 1) {
        frame = requestAnimationFrame(tick);
      } else {
        fromRef.current = value;
      }
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, animate, duration]);

  if (!isNumber) return value ?? "—";
  if (!animate) return format(value);

  return (
    <>
      <span aria-hidden="true">{format(display)}</span>
      <span className="ll-visually-hidden">{format(value)}</span>
    </>
  );
}

export default AnimatedNumber;
