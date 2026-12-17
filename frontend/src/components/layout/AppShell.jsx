import { Suspense, useMemo, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Bell, Globe, MoreHorizontal, Plus, RefreshCw, TriangleAlert } from "lucide-react";

import { getGreeting } from "../../lib/format";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { WorkspaceProvider, useWorkspace } from "../../context/WorkspaceContext";
import { NotificationProvider, useNotifications } from "../../context/NotificationContext";
import { useToast } from "../../context/ToastContext";
import Button from "../design/Button";
import Card from "../design/Card";
import Dropdown, { DropdownItem, DropdownSeparator } from "../design/Dropdown";
import { EmptyState, Skeleton } from "../design/Feedback";
import IconButton from "../design/IconButton";
import CreateWorkspaceModal from "../navigation/CreateWorkspaceModal";
import NotificationBell from "../navigation/NotificationBell";
import QuickSearch from "../navigation/QuickSearch";
import Sidebar from "../navigation/Sidebar";
import Topbar from "../navigation/Topbar";
import UserCard from "../navigation/UserCard";
import WorkspaceSwitcher from "../navigation/WorkspaceSwitcher";
import { NAV_ITEMS, getRouteMeta } from "../navigation/navigationConfig";
import ErrorBoundary from "../common/ErrorBoundary";
import RouteLoading from "../common/RouteLoading";
import VerifyEmailBanner from "../account/VerifyEmailBanner";
import BillingBanner from "../billing/BillingBanner";
import MobileDrawer from "./MobileDrawer";
import "./app-shell.css";

// ==========================================
// APP SHELL
// ==========================================
// Shared authenticated layout: floating sidebar, topbar, workspace switcher,
// notifications and page container. Replaces DashboardLayout (kept on disk
// until every page has moved to the new design).
//
// Pages receive { user, organization } through useOutletContext exactly as
// before, so existing pages keep working while they are redesigned.

// Routes whose page has been redesigned and should render directly on the
// glass canvas. Every other page is wrapped in a light "legacy" surface so
// its old styling stays readable until its phase replaces it.
const REDESIGNED_ROUTES = new Set(["/dashboard", "/websites", "/settings", "/workspace", "/forms", "/billing", "/admin/payments"]);
const isRedesignedRoute = (path) => REDESIGNED_ROUTES.has(path) || /^\/websites\/[^/]+$/.test(path);

function ShellLoading() {
  return (
    <div className="app-shell__loading" aria-busy="true" aria-label="Loading workspace">
      <div className="app-shell__loading-row">
        {[0, 1, 2, 3].map((key) => (
          <Skeleton key={key} rounded="md" className="app-shell__loading-card" />
        ))}
      </div>
      <Skeleton rounded="md" className="app-shell__loading-panel" />
    </div>
  );
}

function ShellLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const toast = useToast();
  const {
    user,
    workspaces,
    activeWorkspace,
    status,
    error,
    switchWorkspace,
    createWorkspace,
    refresh,
    logout,
  } = useWorkspace();
  const notifications = useNotifications();

  const isDesktop = useMediaQuery("(min-width: 1200px)");
  const isMobile = useMediaQuery("(max-width: 899px)");
  const sidebarMode = isDesktop ? "full" : "rail";

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [drawerPath, setDrawerPath] = useState(location.pathname);

  // Close the drawer whenever the route changes (e.g. browser back).
  if (drawerPath !== location.pathname) {
    setDrawerPath(location.pathname);
    if (drawerOpen) setDrawerOpen(false);
  }

  // ------------------------------------------
  // TOPBAR CONTENT
  // ------------------------------------------
  const meta = getRouteMeta(location.pathname);
  const firstName = user?.name?.trim().split(/\s+/)[0];
  const isOverview = location.pathname === "/dashboard";
  const title = isOverview && firstName ? `${getGreeting()}, ${firstName} 👋` : meta.title;
  const subtitle =
    isOverview && activeWorkspace
      ? `Here's what's happening in ${activeWorkspace.name} today.`
      : meta.description;

  const isPlatformAdmin = Boolean(user?.isPlatformAdmin);

  const searchItems = useMemo(
    () => [
      ...NAV_ITEMS.filter((item) => !item.soon && (!item.platformAdmin || isPlatformAdmin)).map((item) => ({
        id: item.id,
        label: item.label,
        icon: item.icon,
        onSelect: () => navigate(item.path),
      })),
      {
        id: "create-workspace",
        label: "Create workspace",
        description: "Start a new workspace",
        icon: Plus,
        onSelect: () => setCreateOpen(true),
      },
    ],
    [navigate, isPlatformAdmin],
  );

  // ------------------------------------------
  // ACTIONS
  // ------------------------------------------
  const handleSwitch = (workspaceId) => {
    if (workspaceId === activeWorkspace?._id) return;
    const target = workspaces.find((workspace) => workspace._id === workspaceId);
    switchWorkspace(workspaceId);
    if (target) toast.info(`Switched to ${target.name}`);
  };

  const handleCreate = async (values) => {
    const created = await createWorkspace(values);
    setCreateOpen(false);
    toast.success("Workspace created", {
      description: created?.name ? `You're now working in ${created.name}.` : undefined,
    });
  };

  const handleRefresh = async () => {
    await Promise.all([refresh(), notifications.refresh()]);
    toast.info("Workspace data refreshed");
  };

  // ------------------------------------------
  // SIDEBAR
  // ------------------------------------------
  const renderSidebar = (mode, onNavigate) => (
    <Sidebar
      items={NAV_ITEMS.filter((item) => !item.platformAdmin || user?.isPlatformAdmin)}
      mode={mode}
      onNavigate={onNavigate}
      badges={{ alerts: notifications.unreadCount }}
      header={
        <WorkspaceSwitcher
          workspaces={workspaces}
          activeWorkspace={activeWorkspace}
          loading={status === "loading"}
          compact={mode === "rail"}
          onSwitch={handleSwitch}
          onCreate={() => setCreateOpen(true)}
        />
      }
      footer={<UserCard user={user} onLogout={logout} compact={mode === "rail"} />}
    />
  );

  const isLegacyPage = !isRedesignedRoute(location.pathname);

  return (
    <div className="ll-app app-shell">
      <a href="#main-content" className="ll-skip-link">
        Skip to content
      </a>

      {!isMobile && <div className="app-shell__sidebar">{renderSidebar(sidebarMode)}</div>}

      {isMobile && (
        <MobileDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)}>
          {renderSidebar("full", () => setDrawerOpen(false))}
        </MobileDrawer>
      )}

      <div className="app-shell__main">
        <Topbar
          title={title}
          subtitle={subtitle}
          showMenuButton={isMobile}
          onOpenMenu={() => setDrawerOpen(true)}
          search={<QuickSearch items={searchItems} />}
          notifications={
            <NotificationBell
              items={notifications.items}
              unreadCount={notifications.unreadCount}
              status={notifications.status}
              error={notifications.error}
              onMarkAllRead={notifications.markAllRead}
              onOpenItem={(item) => {
                notifications.markRead(item._id);
                navigate("/alerts");
              }}
              onViewAll={() => navigate("/alerts")}
            />
          }
          actions={
            <Dropdown
              label="Quick actions"
              align="end"
              trigger={(props) => <IconButton icon={MoreHorizontal} label="Quick actions" {...props} />}
            >
              {({ close }) => (
                <>
                  <DropdownItem
                    icon={Globe}
                    onSelect={() => {
                      close();
                      navigate("/websites");
                    }}
                  >
                    Add a website
                  </DropdownItem>
                  <DropdownItem
                    icon={Bell}
                    onSelect={() => {
                      close();
                      navigate("/alerts");
                    }}
                  >
                    View alerts
                  </DropdownItem>
                  <DropdownItem
                    icon={Plus}
                    onSelect={() => {
                      close();
                      setCreateOpen(true);
                    }}
                  >
                    Create workspace
                  </DropdownItem>
                  <DropdownSeparator />
                  <DropdownItem
                    icon={RefreshCw}
                    onSelect={() => {
                      close();
                      handleRefresh();
                    }}
                  >
                    Refresh data
                  </DropdownItem>
                </>
              )}
            </Dropdown>
          }
        />

        <main id="main-content" tabIndex={-1} className="app-shell__content">
          {status === "loading" && <ShellLoading />}

          {status === "error" && (
            <Card>
              <EmptyState
                icon={TriangleAlert}
                title="We couldn't load your workspace"
                description={error}
                action={
                  <Button icon={RefreshCw} onClick={refresh}>
                    Try again
                  </Button>
                }
              />
            </Card>
          )}

          {status === "ready" && user?.emailVerified === false && <VerifyEmailBanner email={user.email} />}
          {status === "ready" && activeWorkspace && <BillingBanner organizationId={activeWorkspace._id} />}

          {status === "ready" && activeWorkspace && (
            <motion.div
              key={`${activeWorkspace._id}:${location.pathname}`}
              className="app-shell__page"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            >
              {/* Crashes and on-demand page loading stay inside the shell,
                  so the sidebar and topbar remain usable. */}
              <ErrorBoundary inline resetKey={location.pathname}>
                <Suspense fallback={<RouteLoading />}>
                  {isLegacyPage ? (
                    <div className="app-legacy-surface">
                      <Outlet context={{ user, organization: activeWorkspace }} />
                    </div>
                  ) : (
                    <Outlet context={{ user, organization: activeWorkspace }} />
                  )}
                </Suspense>
              </ErrorBoundary>
            </motion.div>
          )}
        </main>
      </div>

      <CreateWorkspaceModal open={createOpen} onClose={() => setCreateOpen(false)} onCreate={handleCreate} />
    </div>
  );
}

function AppShell() {
  return (
    <WorkspaceProvider>
      <NotificationProvider>
        <ShellLayout />
      </NotificationProvider>
    </WorkspaceProvider>
  );
}

export default AppShell;
