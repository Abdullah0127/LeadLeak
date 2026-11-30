import { useId, useMemo, useState } from "react";

import { useElementSize } from "../../hooks/useElementSize";
import { monotonePath, niceTicks } from "./chartUtils";
import "./charts.css";

// ==========================================
// AREA CHART
// ==========================================
// Smooth glowing line with a gradient fill, matching the reference chart.
//
// data:     [{ label: "May 1", value: 120, tooltipLabel?: "May 1, 10:05" }]
// format:   value → display string (axis + tooltip)
// ariaLabel summarises the chart for screen readers.
// Keyboard: focus the chart and use ←/→ to move through points.

const PADDING = { top: 16, right: 12, bottom: 30, left: 48 };

function AreaChart({
  data = [],
  height = 240,
  format = (value) => String(Math.round(value)),
  ariaLabel,
  maxXLabels = 7,
  yMax,
}) {
  const [containerRef, { width }] = useElementSize();
  const [activeIndex, setActiveIndex] = useState(null);
  const id = useId().replace(/:/g, "");

  const geometry = useMemo(() => {
    if (!width || data.length === 0) return null;

    const ticks = niceTicks(yMax ?? Math.max(...data.map((d) => d.value)));
    const top = ticks[ticks.length - 1];
    const innerWidth = width - PADDING.left - PADDING.right;
    const innerHeight = height - PADDING.top - PADDING.bottom;

    const x = (index) =>
      PADDING.left + (data.length === 1 ? innerWidth / 2 : (index / (data.length - 1)) * innerWidth);
    const y = (value) => PADDING.top + innerHeight - (value / top) * innerHeight;

    const points = data.map((d, index) => [x(index), y(d.value)]);
    const line = monotonePath(points);
    const baseline = PADDING.top + innerHeight;
    const area = `${line} L${points[points.length - 1][0]},${baseline} L${points[0][0]},${baseline} Z`;

    // Fewer x-axis labels on narrow charts (~68px per label) so they never overlap.
    const fittingLabels = Math.max(2, Math.min(maxXLabels, Math.floor(innerWidth / 68)));
    const labelStep = Math.max(1, Math.ceil(data.length / fittingLabels));
    const xLabels = data
      .map((d, index) => ({ index, label: d.label }))
      .filter(({ index }) => index % labelStep === 0 || index === data.length - 1)
      .filter(
        ({ index }, position, list) =>
          // Drop the second-to-last label if it would collide with the last.
          position !== list.length - 2 || data.length - 1 - index >= labelStep / 2,
      );

    return { ticks, y, points, line, area, baseline, xLabels };
  }, [width, height, data, maxXLabels, yMax]);

  const handlePointerMove = (event) => {
    if (!geometry) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const pointerX = event.clientX - rect.left;
    let nearest = 0;
    geometry.points.forEach(([px], index) => {
      if (Math.abs(px - pointerX) < Math.abs(geometry.points[nearest][0] - pointerX)) nearest = index;
    });
    setActiveIndex(nearest);
  };

  const handleKeyDown = (event) => {
    if (!data.length) return;
    if (event.key === "ArrowRight") {
      event.preventDefault();
      setActiveIndex((index) => Math.min(data.length - 1, (index ?? -1) + 1));
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      setActiveIndex((index) => Math.max(0, (index ?? data.length) - 1));
    } else if (event.key === "Escape") {
      setActiveIndex(null);
    }
  };

  const active = activeIndex !== null && geometry ? geometry.points[activeIndex] : null;
  const activeDatum = activeIndex !== null ? data[activeIndex] : null;

  return (
    <div ref={containerRef} className="ui-chart" style={{ height }}>
      {geometry && (
        <>
          <svg
            width={width}
            height={height}
            role="img"
            aria-label={ariaLabel}
            tabIndex={0}
            className="ui-chart__svg"
            onPointerMove={handlePointerMove}
            onPointerLeave={() => setActiveIndex(null)}
            onKeyDown={handleKeyDown}
            onBlur={() => setActiveIndex(null)}
          >
            <defs>
              <linearGradient id={`${id}-fill`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" style={{ stopColor: "var(--chart-fill-top)" }} />
                <stop offset="100%" style={{ stopColor: "var(--chart-fill-bottom)" }} />
              </linearGradient>
              <linearGradient id={`${id}-stroke`} x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" style={{ stopColor: "var(--chart-line-start)" }} />
                <stop offset="100%" style={{ stopColor: "var(--chart-line-end)" }} />
              </linearGradient>
              <filter id={`${id}-glow`} x="-10%" y="-30%" width="120%" height="160%">
                <feGaussianBlur stdDeviation="3" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Grid + y-axis labels */}
            {geometry.ticks.map((tick) => (
              <g key={tick}>
                <line
                  x1={PADDING.left}
                  x2={width - PADDING.right}
                  y1={geometry.y(tick)}
                  y2={geometry.y(tick)}
                  className="ui-chart__grid"
                />
                <text x={PADDING.left - 10} y={geometry.y(tick)} className="ui-chart__axis ui-chart__axis--y">
                  {format(tick)}
                </text>
              </g>
            ))}

            {/* X-axis labels */}
            {geometry.xLabels.map(({ index, label }) => (
              <text
                key={index}
                x={geometry.points[index][0]}
                y={height - 8}
                className="ui-chart__axis ui-chart__axis--x"
              >
                {label}
              </text>
            ))}

            <path d={geometry.area} fill={`url(#${id}-fill)`} />
            <path
              d={geometry.line}
              fill="none"
              stroke={`url(#${id}-stroke)`}
              strokeWidth="2.5"
              strokeLinecap="round"
              pathLength={1}
              filter={`url(#${id}-glow)`}
              className="ui-chart__line"
            />

            {active && (
              <g className="ui-chart__marker">
                <line x1={active[0]} x2={active[0]} y1={PADDING.top} y2={geometry.baseline} />
                <circle cx={active[0]} cy={active[1]} r="7" />
              </g>
            )}
          </svg>

          {active && activeDatum && (
            <div
              className="ui-chart__tooltip"
              style={{
                left: Math.min(Math.max(active[0], 70), width - 70),
                top: Math.max(active[1] - 14, 4),
              }}
              aria-hidden="true"
            >
              <span className="ui-chart__tooltip-label">
                {activeDatum.tooltipLabel || activeDatum.label}
              </span>
              <span className="ui-chart__tooltip-value">{format(activeDatum.value)}</span>
            </div>
          )}

          <p className="ll-visually-hidden" aria-live="polite">
            {activeDatum ? `${activeDatum.tooltipLabel || activeDatum.label}: ${format(activeDatum.value)}` : ""}
          </p>
        </>
      )}
    </div>
  );
}

export default AreaChart;
