import { useId } from "react";

import { cn } from "../../lib/cn";
import "./navigation.css";

// ==========================================
// LEADLEAK LOGO
// ==========================================
// Vector version of the funnel-and-drop mark in the new palette.
// (The original green PNG in src/assets/leadleak.png is kept unchanged.)

// tone: "dark" (default, for light backgrounds) | "light" (white wordmark on deep surfaces)
function LogoMark({ size = 36, showWordmark = true, tone = "dark", className }) {
  const id = useId().replace(/:/g, "");

  return (
    <span className={cn("nav-logo", tone === "light" && "nav-logo--light", className)}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 40 40"
        aria-hidden="true"
        className="nav-logo__mark"
      >
        <defs>
          <linearGradient id={`${id}-funnel`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#c6bff0" />
            <stop offset="50%" stopColor="#91b9e7" />
            <stop offset="100%" stopColor="#5e7fd6" />
          </linearGradient>
          <linearGradient id={`${id}-drop`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#b9e5eb" />
            <stop offset="100%" stopColor="#3f9fc4" />
          </linearGradient>
        </defs>
        {/* Leads (three dots) */}
        <circle cx="13" cy="6.5" r="2.6" fill="#9d90e6" />
        <circle cx="20" cy="5" r="3.1" fill="#6a8fdc" />
        <circle cx="27" cy="6.5" r="2.6" fill="#7fcad8" />
        {/* Funnel */}
        <path
          d="M4.5 12.5c0-1.4 7-2.6 15.5-2.6s15.5 1.2 15.5 2.6L23.2 26.6v3.2c0 .9-.6 1.6-1.4 1.8l-1.9.5c-.9.2-1.7-.5-1.7-1.4v-4.1L4.5 12.5Z"
          fill={`url(#${id}-funnel)`}
        />
        <path
          d="M7 13.2c3.4.8 8 1.2 13 1.2s9.6-.4 13-1.2"
          stroke="#ffffff"
          strokeOpacity="0.9"
          strokeWidth="1.2"
          fill="none"
          strokeLinecap="round"
        />
        {/* Leaking drop */}
        <path d="M20.6 32.4c1.6 2.2 2.4 3.6 2.4 4.5a2.4 2.4 0 1 1-4.8 0c0-.9.8-2.3 2.4-4.5Z" fill={`url(#${id}-drop)`} />
      </svg>
      {showWordmark && <span className="nav-logo__wordmark">LeadLeak</span>}
    </span>
  );
}

export default LogoMark;
