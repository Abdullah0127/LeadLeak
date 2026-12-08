import { Suspense, useEffect } from "react";
import { Outlet, useLocation } from "react-router-dom";

import SiteFooter from "../marketing/SiteFooter";
import SiteHeader from "../marketing/SiteHeader";
import RouteLoading from "../common/RouteLoading";

// ==========================================
// PUBLIC LAYOUT
// ==========================================
// Shared shell for the homepage, login and register pages. Uses the same
// `.ll-app` canvas, typography and tokens as the authenticated app.

function PublicLayout() {
  const { pathname, hash } = useLocation();

  // Scroll to a section (#features, #pricing, …) or back to the top on
  // page change. The small delay lets the sections render first.
  useEffect(() => {
    if (!hash) {
      window.scrollTo({ top: 0, behavior: "auto" });
      return undefined;
    }

    const id = decodeURIComponent(hash.slice(1));
    const timer = window.setTimeout(() => {
      const target = document.getElementById(id);
      if (!target) return;
      target.scrollIntoView({ behavior: "smooth", block: "start" });
      // Move focus for keyboard and screen-reader users without a jump.
      target.setAttribute("tabindex", "-1");
      target.focus({ preventScroll: true });
    }, 60);

    return () => window.clearTimeout(timer);
  }, [pathname, hash]);

  return (
    <div className="ll-app ll-public">
      <a href="#main-content" className="ll-skip-link">
        Skip to content
      </a>
      <SiteHeader />
      <main id="main-content" className="ll-public__main">
        {/* Login and register load on demand; header and footer stay. */}
        <Suspense fallback={<RouteLoading />}>
          <Outlet />
        </Suspense>
      </main>
      <SiteFooter />
    </div>
  );
}

export default PublicLayout;
