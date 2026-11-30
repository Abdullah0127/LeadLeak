import {
  BarChart3,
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
  { id: "forms", label: "Form Monitoring", icon: FileCheck2, soon: true },
  { id: "alerts", label: "Alerts", path: "/alerts", icon: Bell },
  { id: "workspaces", label: "Workspaces", icon: Building2, soon: true },
  { id: "settings", label: "Settings", icon: Settings, soon: true },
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
    description: "Uptime, response time and check history.",
  },
  {
    match: (path) => path === "/analytics",
    title: "Analytics",
    description: "Uptime and performance across your websites.",
  },
  {
    match: (path) => path === "/alerts",
    title: "Alerts",
    description: "Downtime, recovery and SSL notifications.",
  },
];

export const getRouteMeta = (path) =>
  ROUTE_META.find((meta) => meta.match(path)) || { title: "LeadLeak", description: "" };
