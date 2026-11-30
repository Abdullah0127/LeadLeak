import { useId } from "react";

import "./charts.css";

// ==========================================
// RADIAL GAUGE
// ==========================================
// Rounded progress ring with a cyan→blue→lavender gradient (reference:
// "72% Complete" ring). value: 0–100, or null when there is no data.

function RadialGauge({ value, label, caption, size = 150, stroke = 14, ariaLabel }) {
  const id = useId().replace(/:/g, "");
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const hasValue = typeof value === "number" && Number.isFinite(value);
  const clamped = hasValue ? Math.min(100, Math.max(0, value)) : 0;
  const offset = circumference * (1 - clamped / 100);

  return (
    <div className="ui-gauge" style={{ width: size, height: size }}>
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        role="img"
        aria-label={ariaLabel || (hasValue ? `${label}: ${clamped}%` : `${label}: no data`)}
      >
        <defs>
          <linearGradient id={`${id}-ring`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" style={{ stopColor: "var(--ll-cyan-500)" }} />
            <stop offset="50%" style={{ stopColor: "var(--ll-blue-500)" }} />
            <stop offset="100%" style={{ stopColor: "var(--ll-lavender-500)" }} />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          strokeWidth={stroke}
          className="ui-gauge__track"
        />
        {hasValue && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            strokeWidth={stroke}
            stroke={`url(#${id}-ring)`}
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            strokeLinecap="round"
            className="ui-gauge__value"
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        )}
      </svg>
      <div className="ui-gauge__center" aria-hidden="true">
        <span className="ui-gauge__number">{label}</span>
        {caption && <span className="ui-gauge__caption">{caption}</span>}
      </div>
    </div>
  );
}

export default RadialGauge;
