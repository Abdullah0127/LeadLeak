import { Suspense, useEffect, useState } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  Activity,
  Building2,
  CreditCard,
  LayoutDashboard,
  ScrollText,
  ShieldCheck,
  Users,
} from "lucide-react";

import { useMediaQuery } from "../../hooks/useMediaQuery";
import { UNAUTHORIZED_EVENT, apiRequest, clearSession, getToken } from "../../lib/api";
import Button from "../design/Button";
import { Badge } from "../design/Feedback";
import Sidebar from "../navigation/Sidebar";
import Topbar from "../navigation/Topbar";
import UserCard from "../navigation/UserCard";
import ErrorBoundary from "../common/ErrorBoundary";
import RouteLoading from "../common/RouteLoading";
import MobileDrawer from "../layout/MobileDrawer";
import NotFound from "../../pages/NotFound";
import "../layout/app-shell.css";
import "./admin.css";

// ==========================================
// ADMIN SHELL (/admin/*)
// ==========================================
// Layout of the LeadLeak platform admin panel: its own sidebar and topbar,
// separate from the customer app and independent of workspaces.
//
// Only platform admins (PLATFORM_ADMIN_EMAILS) see it. Anyone else gets the
// normal 404 page, so the panel's existence is not advertised. The backend
// enforces the same rule on every /api/admin request.

const ADMIN_NAV = [
  { id: "overview", label: "Overview", path: "/admin", icon: LayoutDashboard },
  { id: "users", label: "Users", path: "/admin/users", icon: Users, end: false },
  { id: "workspaces", label: "Workspaces", path: "/admin/workspaces", icon: Building2, end: false },
  { id: "payments", label: "Payments", path: "/admin/payments", icon: CreditCard },
  { id: "monitoring", label: "Monitoring", path: "/admin/monitoring", icon: Activity },
  { id: "audit", label: "Audit log", path: "/admin/audit", icon: ScrollText },
];

const ROUTE_META = [
  { match: (path) => path === "/admin", title: "Admin overview", description: "Everything happening on LeadLeak." },
  { match: (path) => path === "/admin/users", title: "Users", description: "Every account on LeadLeak." },
  { match: (path) => path.startsWith("/admin/users/"), title: "User", description: "Account details and actions." },
  { match: (path) => path === "/admin/workspaces", title: "Workspaces", description: "Every workspace, its plan and usage." },
  { match: (path) => path.startsWith("/admin/workspaces/"), title: "Workspace", description: "Members, websites, plan and history." },
  { match: (path) => path === "/admin/payments", title: "Payments", description: "Review bank transfers and EasyPaisa; see every payment." },
  { match: (path) => path === "/admin/monitoring", title: "Monitoring health", description: "Checks, failures and system status." },
  { match: (path) => path === "/admin/audit", title: "Audit log", description: "Every action taken in the admin panel." },
];

const metaFor = (path) => ROUTE_META.find((meta) => meta.match(path)) || { title: "Admin", description: "" };

function AdminShell() {
  const location = useLocation();
  const navigate = useNavigate();
  const isDesktop = useMediaQuery("(min-width: 1200px)");
  const isMobile = useMediaQuery("(max-width: 899px)");

  const [state, setState] = useState({ status: "loading", user: null });
  const [pendingPayments, setPendingPayments] = useState(0);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerPath, setDrawerPath] = useState(location.pathname);

  if (drawerPath !== location.pathname) {
    setDrawerPath(location.pathname);
    if (drawerOpen) setDrawerOpen(false);
  }

  useEffect(() => {
    if (!getToken()) {
      navigate(`/login?next=${encodeURIComponent(location.pathname)}`, { replace: true });
      return undefined;
    }

    const controller = new AbortController();
    apiRequest("/users/me", { signal: controller.signal })
      .then((data) => setState({ status: data.user?.isPlatformAdmin ? "ready" : "forbidden", user: data.user }))
      .catch((error) => {
        if (error.name !== "AbortError" && error.status !== 401) setState({ status: "error", user: null, error: error.message });
      });

    const handleUnauthorized = () => navigate("/login", { replace: true });
    window.addEventListener(UNAUTHORIZED_EVENT, handleUnauthorized);
    return () => {
      controller.abort();
      window.removeEventListener(UNAUTHORIZED_EVENT, handleUnauthorized);
    };
    // Checked once when the panel opens; pages re-check through the API.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Badge for payments waiting for review (refreshed on navigation).
  useEffect(() => {
    if (state.status !== "ready") return undefined;
    const controller = new AbortController();
    apiRequest("/admin/payments?status=pending&limit=1", { signal: controller.signal })
      .then((data) => setPendingPayments(data.pending || 0))
      .catch(() => {});
    return () => controller.abort();
  }, [state.status, location.pathname]);

  if (state.status === "loading") return <RouteLoading fullScreen />;
  if (state.status === "forbidden") return <NotFound />;
  if (state.status === "error") {
    return (
      <div className="adm-fatal">
        <p>{state.error || "The admin panel could not be loaded."}</p>
        <Button onClick={() => window.location.reload()}>Try again</Button>
      </div>
    );
  }

  const meta = metaFor(location.pathname);
  const logout = () => {
    clearSession();
    navigate("/login", { replace: true });
  };

  const renderSidebar = (mode, onNavigate) => (
    <Sidebar
      items={ADMIN_NAV}
      mode={mode}
      onNavigate={onNavigate}
      badges={{ payments: pendingPayments }}
      header={
        <div className={mode === "rail" ? "adm-badge-rail" : "adm-panel-badge"}>
          <ShieldCheck aria-hidden="true" />
          {mode !== "rail" && <span>Admin panel</span>}
        </div>
      }
      footer={<UserCard user={state.user} onLogout={logout} compact={mode === "rail"} />}
    />
  );

  return (
    <div className="ll-app app-shell adm-shell">
      <a href="#main-content" className="ll-skip-link">
        Skip to content
      </a>

      {!isMobile && <div className="app-shell__sidebar">{renderSidebar(isDesktop ? "full" : "rail")}</div>}

      {isMobile && (
        <MobileDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)}>
          {renderSidebar("full", () => setDrawerOpen(false))}
        </MobileDrawer>
      )}

      <div className="app-shell__main adm-main">
        <Topbar
          title={
            <span className="adm-title">
              {meta.title}
              <Badge tone="accent" className="adm-title__badge">Admin</Badge>
            </span>
          }
          subtitle={meta.description}
          showMenuButton={isMobile}
          onOpenMenu={() => setDrawerOpen(true)}
          actions={
            <Button as={Link} to="/dashboard" variant="secondary" size="sm" icon={ArrowLeft}>
              {isMobile ? "App" : "Back to app"}
            </Button>
          }
        />

        <main id="main-content" tabIndex={-1} className="app-shell__content">
          <motion.div
            key={location.pathname}
            className="app-shell__page"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          >
            <ErrorBoundary inline resetKey={location.pathname}>
              <Suspense fallback={<RouteLoading />}>
                <Outlet context={{ admin: state.user }} />
              </Suspense>
            </ErrorBoundary>
          </motion.div>
        </main>
      </div>
    </div>
  );
}

export default AdminShell;
