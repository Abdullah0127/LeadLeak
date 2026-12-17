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
const AdminPayments = lazy(() => import("../pages/AdminPayments"));
const Settings = lazy(() => import("../pages/Settings"));
const WorkspaceSettings = lazy(() => import("../pages/WorkspaceSettings"));
const NotFound = lazy(() => import("../pages/NotFound"));

// The admin area is a placeholder until Phase 5. In production builds
// /admin shows the 404 page; development builds keep the placeholder.
const AdminLogin = import.meta.env.DEV
  ? lazy(() => import("../pages/AdminLogin"))
  : NotFound;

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
            <Route path="/admin/payments" element={<AdminPayments />} />
            <Route path="/alerts" element={<Alerts />} />
            <Route path="/workspace" element={<WorkspaceSettings />} />
            <Route path="/settings" element={<Settings />} />
          </Route>
        </Route>

        {/* ADMIN (placeholder until Phase 5; 404 in production) */}
        <Route path="/admin" element={<AdminLogin />} />

        {/* TEMPORARY STYLE TILE (development only, remove after design sign-off) */}
        {StyleTile && <Route path="/style-tile" element={<StyleTile />} />}

        {/* 404 PAGE */}
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}

export default AppRoutes;
