import { ArrowDownRight, ArrowUpRight } from "lucide-react";

import { cn } from "../../lib/cn";
import AnimatedNumber from "./AnimatedNumber";
import IconChip from "./IconChip";
import { Skeleton } from "./Feedback";
import TiltCard from "./TiltCard";
import "./surfaces.css";

// ==========================================
// STAT CARD
// ==========================================
// Glass statistic tile matching the reference layout:
// icon chip · label · large value · footnote / trend.
//
// trend: { direction: "up" | "down", value: "12.5%", label: "vs last week",
//          positive: true }  — `positive` decides the colour, so a falling
//          "websites down" count can still be shown as good news.

function StatCard({
  icon,
  tone = "violet",
  label,
  value,
  format,
  footnote,
  trend,
  loading = false,
  tilt = true,
  compact = false,
  className,
}) {
  const content = (
    <div className={cn("ui-stat", `ui-stat--${tone}`, compact && "ui-stat--compact", className)}>
      <IconChip icon={icon} tone={tone} size={compact ? "md" : "lg"} />
      <div className="ui-stat__body">
        <p className="ui-stat__label">{label}</p>
        {loading ? (
          <Skeleton className="ui-stat__skeleton" />
        ) : (
          <p className="ui-stat__value">
            <AnimatedNumber value={value} format={format} />
          </p>
        )}
        {trend && !loading && (
          <p className={cn("ui-stat__trend", trend.positive ? "is-positive" : "is-negative")}>
            {trend.direction === "down" ? (
              <ArrowDownRight aria-hidden="true" />
            ) : (
              <ArrowUpRight aria-hidden="true" />
            )}
            <strong>{trend.value}</strong>
            {trend.label && <span>{trend.label}</span>}
          </p>
        )}
        {footnote && !loading && <p className="ui-stat__footnote">{footnote}</p>}
      </div>
    </div>
  );

  return tilt ? <TiltCard className="ui-stat-wrap">{content}</TiltCard> : content;
}

export default StatCard;
