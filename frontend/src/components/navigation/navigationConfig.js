import {
  BarChart3,
  CreditCard,
  ShieldCheck,
  Bell,
  Building2,
  FileCheck2,
  Globe,
  LayoutDashboard,
  Settings,
} from "lucide-react";

// ==========================================
// APP NAVIGATION
// ==========================================
// `soon: true` items have no page yet; they render disabled with a
// "Soon" badge and are never linked.

export const NAV_ITEMS = [
  { id: "overview", label: "Overview", path: "/dashboard", icon: LayoutDashboard },
  { id: "websites", label: "Websites", path: "/websites", icon: Globe },
  { id: "analytics", label: "Analytics", path: "/analytics", icon: BarChart3 },
  { id: "forms", label: "Form Monitoring", path: "/forms", icon: FileCheck2 },
  { id: "alerts", label: "Alerts", path: "/alerts", icon: Bell },
  { id: "workspaces", label: "Workspace", path: "/workspace", icon: Building2 },
  { id: "billing", label: "Billing", path: "/billing", icon: CreditCard },
  { id: "settings", label: "Settings", path: "/settings", icon: Settings },
  // LeadLeak staff only (PLATFORM_ADMIN_EMAILS).
  { id: "admin-payments", label: "Payment review", path: "/admin/payments", icon: ShieldCheck, platformAdmin: true },
];

// Topbar titles for each route.
export const ROUTE_META = [
  {
    match: (path) => path === "/dashboard",
    title: "Overview",
    description: "A summary of your workspace's monitoring.",
  },
  {
    match: (path) => path === "/websites",
    title: "Websites",
    description: "Add, verify and monitor your websites.",
  },
  {
    match: (path) => path.startsWith("/websites/"),
    title: "Website details",
    description: "Uptime, response time, contact forms and check history.",
  },
  {
    match: (path) => path === "/analytics",
    title: "Analytics",
    description: "Uptime and performance across your websites.",
  },
  {
    match: (path) => path === "/forms",
    title: "Form monitoring",
    description: "Contact forms LeadLeak tests across your websites.",
  },
  {
    match: (path) => path === "/alerts",
    title: "Alerts",
    description: "Downtime, recovery, SSL and contact form notifications.",
  },
  {
    match: (path) => path === "/workspace",
    title: "Workspace",
    description: "Workspace details, team members and invitations.",
  },
  {
    match: (path) => path === "/billing",
    title: "Billing",
    description: "Your plan, payments and invoices.",
  },
  {
    match: (path) => path === "/admin/payments",
    title: "Payment review",
    description: "Confirm bank transfer and EasyPaisa payments.",
  },
  {
    match: (path) => path === "/settings",
    title: "Settings",
    description: "Your profile, password and account.",
  },
];

export const getRouteMeta = (path) =>
  ROUTE_META.find((meta) => meta.match(path)) || { title: "LeadLeak", description: "" };
