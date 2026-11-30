import { useId } from "react";

import { monotonePath } from "./chartUtils";
import "./charts.css";

// ==========================================
// SPARKLINE
// ==========================================
// Tiny trend line for cards and lists. values: number[]

function Sparkline({ values = [], width = 120, height = 36, ariaLabel }) {
  const id = useId().replace(/:/g, "");
  if (values.length < 2) return null;

  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const points = values.map((value, index) => [
    (index / (values.length - 1)) * (width - 4) + 2,
    height - 3 - ((value - min) / range) * (height - 6),
  ]);
  const line = monotonePath(points);
  const area = `${line} L${points[points.length - 1][0]},${height} L${points[0][0]},${height} Z`;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role={ariaLabel ? "img" : undefined}
      aria-label={ariaLabel}
      aria-hidden={ariaLabel ? undefined : "true"}
      className="ui-sparkline"
    >
      <defs>
        <linearGradient id={`${id}-fill`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" style={{ stopColor: "var(--chart-fill-top)" }} />
          <stop offset="100%" style={{ stopColor: "var(--chart-fill-bottom)" }} />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${id}-fill)`} />
      <path d={line} fill="none" style={{ stroke: "var(--chart-line-start)" }} strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export default Sparkline;
