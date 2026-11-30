import {
  Activity,
  BarChart3,
  Bell,
  CheckCircle2,
  Globe,
  LayoutDashboard,
  ShieldCheck,
} from "lucide-react";

import { cn } from "../../lib/cn";
import AreaChart from "../charts/AreaChart";
import RadialGauge from "../charts/RadialGauge";
import { StatusPill } from "../design/Feedback";
import IconChip from "../design/IconChip";
import LogoMark from "../navigation/LogoMark";
import "./previews.css";

// ==========================================
// ILLUSTRATIVE PRODUCT PREVIEWS
// ==========================================
// The hero product preview, built from the real app components. Every
// value is SAMPLE DATA and it carries a visible "Illustrative preview"
// label. Nothing here reads from the API. (Feature sections use real
// photographs instead — see PhotoFigure.)

const SAMPLE_RESPONSE = Array.from({ length: 24 }, (_, index) => ({
  label: `${String(index).padStart(2, "0")}:00`,
  value: Math.round(360 + Math.sin(index / 2.6) * 70 + Math.sin(index / 1.1) * 25 + (index === 15 ? 130 : 0)),
}));

export function PreviewLabel({ className }) {
  return (
    <span className={cn("pv-label", className)}>
      <span className="pv-label__dot" aria-hidden="true" />
      Illustrative preview · sample data
    </span>
  );
}

// ------------------------------------------
// HERO DASHBOARD PREVIEW
// ------------------------------------------
export function DashboardPreview() {
  return (
    <figure className="pv-dashboard" aria-label="Illustrative LeadLeak dashboard with sample data">
      <PreviewLabel className="pv-dashboard__label" />

      <div className="pv-dashboard__window">
        <aside className="pv-dashboard__sidebar" aria-hidden="true">
          <LogoMark size={26} showWordmark={false} />
          {[LayoutDashboard, Globe, BarChart3, Bell].map((Icon, index) => (
            <span key={index} className={cn("pv-dashboard__nav", index === 0 && "is-active")}>
              <Icon />
            </span>
          ))}
        </aside>

        <div className="pv-dashboard__main">
          <div className="pv-dashboard__top">
            <div>
              <p className="pv-dashboard__greeting">Good morning 👋</p>
              <p className="pv-dashboard__sub">Your websites at a glance</p>
            </div>
            <StatusPill size="sm" tone="success" label="All systems normal" pulse />
          </div>

          <div className="pv-dashboard__stats">
            <div className="pv-stat pv-stat--lavender">
              <IconChip icon={Globe} tone="violet" size="sm" />
              <span>
                <small>Websites</small>
                <strong>8</strong>
              </span>
            </div>
            <div className="pv-stat pv-stat--blue">
              <IconChip icon={Activity} tone="blue" size="sm" />
              <span>
                <small>Uptime</small>
                <strong>99.9%</strong>
              </span>
            </div>
            <div className="pv-stat pv-stat--cyan">
              <IconChip icon={ShieldCheck} tone="cyan" size="sm" />
              <span>
                <small>SSL valid</small>
                <strong>8 / 8</strong>
              </span>
            </div>
          </div>

          <div className="pv-dashboard__chart">
            <div className="pv-dashboard__chart-head">
              <span>Response time</span>
              <strong>384 ms</strong>
            </div>
            <AreaChart
              data={SAMPLE_RESPONSE}
              height={150}
              maxXLabels={4}
              format={(value) => `${Math.round(value)} ms`}
              ariaLabel="Sample response time chart"
            />
          </div>
        </div>
      </div>

      {/* Floating accent cards */}
      <div className="pv-float pv-float--gauge" aria-hidden="true">
        <RadialGauge value={99.9} label="99.9%" caption="Uptime" size={104} stroke={10} />
      </div>
      <div className="pv-float pv-float--alert" aria-hidden="true">
        <IconChip icon={CheckCircle2} tone="success" shape="rounded" size="md" />
        <span>
          <strong>Website recovered</strong>
          <small>shop.example.com · just now</small>
        </span>
      </div>
    </figure>
  );
}
