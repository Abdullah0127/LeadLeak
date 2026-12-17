import { lazy, Suspense } from "react";
import { Routes, Route } from "react-router-dom";

// LAYOUTS AND SHARED (loaded with the first page)
import PublicLayout from "../components/layout/PublicLayout";
import ProtectedRoute from "../components/common/ProtectedRoute";
import RouteLoading from "../components/common/RouteLoading";

// The homepage is the main entry point, so it stays in the first download.
import Home from "../pages/Home";

// ==========================================
// PAGES LOADED ON DEMAND
// ==========================================
// Each page below becomes its own file and is only downloaded when it is
// visited, keeping the first load small. The app shell's own Suspense
// boundary keeps the sidebar visible while a dashboard page loads.

const Login = lazy(() => import("../pages/Login"));
const Register = lazy(() => import("../pages/Register"));
const ForgotPassword = lazy(() => import("../pages/ForgotPassword"));
const ResetPassword = lazy(() => import("../pages/ResetPassword"));
const ConfirmEmailLink = lazy(() => import("../pages/ConfirmEmailLink"));
const AcceptInvite = lazy(() => import("../pages/AcceptInvite"));
const WorkspaceSetup = lazy(() => import("../pages/WorkspaceSetup"));
const AppShell = lazy(() => import("../components/layout/AppShell"));
const Dashboard = lazy(() => import("../pages/Dashboard"));
const Websites = lazy(() => import("../pages/Websites"));
const WebsiteDetails = lazy(() => import("../pages/WebsiteDetails"));
const Analytics = lazy(() => import("../pages/Analytics"));
const Alerts = lazy(() => import("../pages/Alerts"));
const FormMonitoring = lazy(() => import("../pages/FormMonitoring"));
const Billing = lazy(() => import("../pages/Billing"));
const Settings = lazy(() => import("../pages/Settings"));
const WorkspaceSettings = lazy(() => import("../pages/WorkspaceSettings"));
const NotFound = lazy(() => import("../pages/NotFound"));

// LeadLeak platform admin panel (Phase 5). Loaded only when opened; the
// shell shows the 404 page to anyone who is not a platform admin.
const AdminShell = lazy(() => import("../components/admin/AdminShell"));
const AdminOverview = lazy(() => import("../pages/admin/AdminOverview"));
const AdminUsers = lazy(() => import("../pages/admin/AdminUsers"));
const AdminUserDetail = lazy(() => import("../pages/admin/AdminUserDetail"));
const AdminWorkspaces = lazy(() => import("../pages/admin/AdminWorkspaces"));
const AdminWorkspaceDetail = lazy(() => import("../pages/admin/AdminWorkspaceDetail"));
const AdminPayments = lazy(() => import("../pages/admin/AdminPayments"));
const AdminMonitoring = lazy(() => import("../pages/admin/AdminMonitoring"));
const AdminAudit = lazy(() => import("../pages/admin/AdminAudit"));

// TEMPORARY DESIGN REVIEW PAGE (development builds only).
// `import.meta.env.DEV` is false in production builds, so this route and
// its code are left out of the production bundle.
const StyleTile = import.meta.env.DEV ? lazy(() => import("../pages/StyleTile")) : null;

function AppRoutes() {
  return (
    <Suspense fallback={<RouteLoading fullScreen />}>
      <Routes>
        {/* PUBLIC WEBSITE ROUTES */}
        <Route element={<PublicLayout />}>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />

          {/* ACCOUNT LINKS (work signed in or out) */}
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/verify-email" element={<ConfirmEmailLink mode="verify" />} />
          <Route path="/confirm-email" element={<ConfirmEmailLink mode="change" />} />
          <Route path="/invite/:token" element={<AcceptInvite />} />
        </Route>

        {/* PROTECTED CUSTOMER ROUTES */}
        <Route element={<ProtectedRoute />}>
          {/* Workspace Setup */}
          <Route path="/workspace/setup" element={<WorkspaceSetup />} />

          {/* SHARED APP LAYOUT (sidebar, topbar, workspace switcher) */}
          <Route element={<AppShell />}>
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/websites" element={<Websites />} />
            <Route path="/websites/:id" element={<WebsiteDetails />} />
            <Route path="/analytics" element={<Analytics />} />
            <Route path="/forms" element={<FormMonitoring />} />
            <Route path="/billing" element={<Billing />} />
            <Route path="/alerts" element={<Alerts />} />
            <Route path="/workspace" element={<WorkspaceSettings />} />
            <Route path="/settings" element={<Settings />} />
          </Route>
        </Route>

        {/* LEADLEAK ADMIN PANEL (platform admins only) */}
        <Route element={<ProtectedRoute />}>
          <Route path="/admin" element={<AdminShell />}>
            <Route index element={<AdminOverview />} />
            <Route path="users" element={<AdminUsers />} />
            <Route path="users/:userId" element={<AdminUserDetail />} />
            <Route path="workspaces" element={<AdminWorkspaces />} />
            <Route path="workspaces/:organizationId" element={<AdminWorkspaceDetail />} />
            <Route path="payments" element={<AdminPayments />} />
            <Route path="monitoring" element={<AdminMonitoring />} />
            <Route path="audit" element={<AdminAudit />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Route>

        {/* TEMPORARY STYLE TILE (development only, remove after design sign-off) */}
        {StyleTile && <Route path="/style-tile" element={<StyleTile />} />}

        {/* 404 PAGE */}
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}

export default AppRoutes;
