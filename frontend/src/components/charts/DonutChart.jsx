import "./charts.css";

// ==========================================
// DONUT CHART
// ==========================================
// Rounded segments with gaps. segments: [{ label, value, color }]
// Renders its own legend so colours are always explained in text.

function DonutChart({ segments = [], size = 150, stroke = 16, centerLabel, centerCaption, ariaLabel }) {
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const total = segments.reduce((sum, segment) => sum + segment.value, 0);
  const gap = total > 0 && segments.filter((s) => s.value > 0).length > 1 ? 6 : 0;

  // Each arc starts where the previous one ended.
  const arcs = segments
    .filter((segment) => segment.value > 0)
    .reduce((list, segment) => {
      const previous = list[list.length - 1];
      const offset = previous ? previous.offset + previous.length : 0;
      const length = (segment.value / total) * circumference;
      return [...list, { ...segment, length, offset, dash: Math.max(0, length - gap) }];
    }, []);

  return (
    <div className="ui-donut">
      <div className="ui-gauge" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={ariaLabel}>
          <circle cx={size / 2} cy={size / 2} r={radius} strokeWidth={stroke} className="ui-gauge__track" />
          {arcs.map((arc) => (
            <circle
              key={arc.label}
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={arc.color}
              strokeWidth={stroke}
              strokeDasharray={`${arc.dash} ${circumference}`}
              strokeDashoffset={-arc.offset}
              strokeLinecap="round"
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
            />
          ))}
        </svg>
        <div className="ui-gauge__center" aria-hidden="true">
          <span className="ui-gauge__number">{centerLabel}</span>
          {centerCaption && <span className="ui-gauge__caption">{centerCaption}</span>}
        </div>
      </div>

      <ul className="ui-legend">
        {segments.map((segment) => (
          <li key={segment.label} className="ui-legend__item">
            <span className="ui-legend__dot" style={{ background: segment.color }} aria-hidden="true" />
            <span className="ui-legend__label">{segment.label}</span>
            <span className="ui-legend__value">{segment.display ?? segment.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default DonutChart;
