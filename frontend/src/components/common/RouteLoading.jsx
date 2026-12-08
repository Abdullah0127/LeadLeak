import { Loader2 } from "lucide-react";

import { cn } from "../../lib/cn";
import "../design/buttons.css"; // provides the shared .ui-spin animation
import "./system-pages.css";

// ==========================================
// ROUTE LOADING
// ==========================================
// Shown while a page's code is downloaded (pages are loaded on demand).
// fullScreen: for routes outside the app shell (public pages, setup).

function RouteLoading({ fullScreen = false, label = "Loading..." }) {
  const content = (
    <div
      className={cn("ll-route-loading", fullScreen && "ll-route-loading--full")}
      role="status"
      aria-live="polite"
    >
      <Loader2 className="ui-spin" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );

  // .ll-app gives full-screen loaders the same canvas as the app.
  return fullScreen ? <div className="ll-app">{content}</div> : content;
}

export default RouteLoading;
