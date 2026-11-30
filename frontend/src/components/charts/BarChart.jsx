import { useId, useMemo, useState } from "react";

import { useElementSize } from "../../hooks/useElementSize";
import { niceTicks } from "./chartUtils";
import "./charts.css";

// ==========================================
// BAR CHART
// ==========================================
// Rounded gradient bars. data: [{ label, value, tone?: "danger" }]

const PADDING = { top: 12, right: 8, bottom: 28, left: 40 };

function BarChart({
  data = [],
  height = 200,
  format = (value) => String(Math.round(value)),
  ariaLabel,
}) {
  const [containerRef, { width }] = useElementSize();
  const [activeIndex, setActiveIndex] = useState(null);
  const id = useId().replace(/:/g, "");

  const geometry = useMemo(() => {
    if (!width || data.length === 0) return null;
    const ticks = niceTicks(Math.max(...data.map((d) => d.value)), 3);
    const top = ticks[ticks.length - 1];
    const innerWidth = width - PADDING.left - PADDING.right;
    const innerHeight = height - PADDING.top - PADDING.bottom;
    const slot = innerWidth / data.length;
    const barWidth = Math.min(28, slot * 0.56);
    const y = (value) => PADDING.top + innerHeight - (value / top) * innerHeight;

    const bars = data.map((d, index) => {
      const x = PADDING.left + slot * index + (slot - barWidth) / 2;
      const barTop = y(d.value);
      return { x, y: barTop, height: PADDING.top + innerHeight - barTop, center: x + barWidth / 2 };
    });

    return { ticks, y, bars, barWidth, baseline: PADDING.top + innerHeight };
  }, [width, height, data]);

  return (
    <div ref={containerRef} className="ui-chart" style={{ height }}>
      {geometry && (
        <svg width={width} height={height} role="img" aria-label={ariaLabel} className="ui-chart__svg">
          <defs>
            <linearGradient id={`${id}-bar`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" style={{ stopColor: "var(--chart-bar-top)" }} />
              <stop offset="100%" style={{ stopColor: "var(--chart-bar-bottom)" }} />
            </linearGradient>
            <linearGradient id={`${id}-bar-danger`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" style={{ stopColor: "#f6c2d4" }} />
              <stop offset="100%" style={{ stopColor: "var(--status-danger-dot)" }} />
            </linearGradient>
          </defs>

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

          {geometry.bars.map((bar, index) => (
            <g
              key={data[index].label}
              onPointerEnter={() => setActiveIndex(index)}
              onPointerLeave={() => setActiveIndex(null)}
            >
              <rect
                x={bar.x}
                y={PADDING.top}
                width={geometry.barWidth}
                height={geometry.baseline - PADDING.top}
                rx={geometry.barWidth / 2}
                className="ui-chart__bar-track"
              />
              <rect
                x={bar.x}
                y={bar.y}
                width={geometry.barWidth}
                height={Math.max(bar.height, data[index].value > 0 ? geometry.barWidth : 0)}
                rx={geometry.barWidth / 2}
                fill={`url(#${id}-${data[index].tone === "danger" ? "bar-danger" : "bar"})`}
                className={activeIndex === index ? "ui-chart__bar is-active" : "ui-chart__bar"}
              >
                <title>{`${data[index].label}: ${format(data[index].value)}`}</title>
              </rect>
              <text x={bar.center} y={height - 8} className="ui-chart__axis ui-chart__axis--x">
                {data[index].label}
              </text>
            </g>
          ))}
        </svg>
      )}
    </div>
  );
}

export default BarChart;
