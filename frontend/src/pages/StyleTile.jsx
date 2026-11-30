import { useState } from "react";
import {
  Activity,
  AlertTriangle,
  Bell,
  CheckCircle2,
  Globe,
  Mail,
  MoreHorizontal,
  Plus,
  Radar,
  Search,
  ServerCrash,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";

import AreaChart from "../components/charts/AreaChart";
import BarChart from "../components/charts/BarChart";
import DonutChart from "../components/charts/DonutChart";
import RadialGauge from "../components/charts/RadialGauge";
import Sparkline from "../components/charts/Sparkline";
import Button from "../components/design/Button";
import Card from "../components/design/Card";
import ConfirmDialog from "../components/design/ConfirmDialog";
import Dropdown, { DropdownItem, DropdownSeparator } from "../components/design/Dropdown";
import { Badge, EmptyState, PrototypeNotice, Skeleton, StatusPill } from "../components/design/Feedback";
import { Input, Select, Textarea } from "../components/design/Field";
import IconButton from "../components/design/IconButton";
import IconChip from "../components/design/IconChip";
import Modal from "../components/design/Modal";
import StatCard from "../components/design/StatCard";
import Switch from "../components/design/Switch";
import Tabs from "../components/design/Tabs";
import Tooltip from "../components/design/Tooltip";
import CreateWorkspaceModal from "../components/navigation/CreateWorkspaceModal";
import NotificationBell from "../components/navigation/NotificationBell";
import QuickSearch from "../components/navigation/QuickSearch";
import Sidebar from "../components/navigation/Sidebar";
import Topbar from "../components/navigation/Topbar";
import UserCard from "../components/navigation/UserCard";
import WorkspaceSwitcher from "../components/navigation/WorkspaceSwitcher";
import { NAV_ITEMS } from "../components/navigation/navigationConfig";
import { useToast } from "../context/ToastContext";
import { useMediaQuery } from "../hooks/useMediaQuery";
import { formatMs } from "../lib/format";
import "./StyleTile.css";

// ==========================================
// STYLE TILE (TEMPORARY, DEVELOPMENT ONLY)
// ==========================================
// Design review page for Phase 1. Every number here is SAMPLE DATA, not
// real monitoring output. Delete this page after design sign-off.

// ------------------------------------------
// SAMPLE DATA (deterministic, for review only)
// ------------------------------------------
const SAMPLE_USER = { name: "Alex Morgan", email: "alex@example.com" };

const SAMPLE_WORKSPACES = [
  { _id: "ws-1", name: "Acme Marketing", type: "business", role: "owner" },
  { _id: "ws-2", name: "Client Sites", type: "agency", role: "admin" },
  { _id: "ws-3", name: "Side Projects", type: "developer", role: "member" },
];

const RESPONSE_TIMES = Array.from({ length: 31 }, (_, index) => {
  const wave = Math.sin(index / 3.2) * 90 + Math.sin(index / 1.4) * 35;
  return {
    label: `Nov ${index + 1}`,
    tooltipLabel: `Nov ${index + 1}, 2026`,
    value: Math.round(380 + wave + index * 4 + (index === 21 ? 160 : 0)),
  };
});

const CHECKS_PER_DAY = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((label, index) => ({
  label,
  value: [288, 288, 286, 288, 271, 288, 288][index],
  tone: index === 4 ? "danger" : undefined,
}));

const minutesAgo = (minutes) => new Date(Date.now() - minutes * 60_000).toISOString();

const SAMPLE_ALERTS = [
  { _id: "a1", type: "website_down", title: "Website is down", website: { name: "shop.example.com" }, createdAt: minutesAgo(12), isRead: false },
  { _id: "a2", type: "ssl_expiring", title: "SSL certificate expiring soon", website: { name: "blog.example.com" }, createdAt: minutesAgo(180), isRead: false },
  { _id: "a3", type: "website_recovered", title: "Website has recovered", website: { name: "docs.example.com" }, createdAt: minutesAgo(60 * 26), isRead: true },
];

const PALETTE = [
  { name: "Background blue", token: "--ll-blue-100", hex: "#D9EBF7" },
  { name: "Background lavender", token: "--ll-lavender-100", hex: "#E8E3F7" },
  { name: "Primary blue", token: "--ll-blue-300", hex: "#91B9E7" },
  { name: "Secondary lavender", token: "--ll-lavender-300", hex: "#C6BFF0" },
  { name: "Soft cyan", token: "--ll-cyan-300", hex: "#B9E5EB" },
  { name: "Accent blue", token: "--ll-blue-600", hex: "#4F6FD0" },
  { name: "Link blue", token: "--ll-blue-700", hex: "#3B58B5" },
  { name: "Deep accent", token: "--ll-violet-600", hex: "#5E62CC" },
  { name: "Main text", token: "--ll-ink-900", hex: "#29384B" },
  { name: "Secondary text", token: "--ll-ink-500", hex: "#56627A" },
];

const STATUS_COLORS = [
  { name: "Success", token: "--status-success-dot", hex: "#3CC38A" },
  { name: "Warning", token: "--status-warning-dot", hex: "#F0B13C" },
  { name: "Danger", token: "--status-danger-dot", hex: "#E5668E" },
  { name: "Info", token: "--status-info-dot", hex: "#4FB5CF" },
];

const TYPE_SCALE = [
  { token: "--text-display", label: "Display · 40–64px / 600", sample: "Never lose a lead", className: "tile-type--display" },
  { token: "--text-3xl", label: "3XL · 32px / 600 · stat values", sample: "99.82%", className: "tile-type--3xl" },
  { token: "--text-2xl", label: "2XL · 26px / 600 · page titles", sample: "Website health", className: "tile-type--2xl" },
  { token: "--text-xl", label: "XL · 20px / 600 · dialog titles", sample: "Create a workspace", className: "tile-type--xl" },
  { token: "--text-md", label: "MD · 15px / 600 · card titles", sample: "Response time", className: "tile-type--md" },
  { token: "--text-base", label: "Base · 14px / 400 · body", sample: "LeadLeak checks each verified website every five minutes.", className: "tile-type--base" },
  { token: "--text-sm", label: "SM · 13px / 400 · secondary", sample: "Last checked 2 minutes ago", className: "tile-type--sm" },
  { token: "--text-xs", label: "XS · 12px / 500 · captions", sample: "Read status is saved in this browser only.", className: "tile-type--xs" },
];

// ------------------------------------------
// DASHBOARD COMPOSITION (mirrors the reference layout)
// ------------------------------------------
function DashboardComposition() {
  const isMobile = useMediaQuery("(max-width: 899px)");
  const [period, setPeriod] = useState("30d");
  const [emailAlerts, setEmailAlerts] = useState(true);
  const [activeWorkspace, setActiveWorkspace] = useState(SAMPLE_WORKSPACES[0]);
  const [createOpen, setCreateOpen] = useState(false);
  const toast = useToast();

  const searchItems = NAV_ITEMS.filter((item) => !item.soon).map((item) => ({
    id: item.id,
    label: item.label,
    icon: item.icon,
    onSelect: () => toast.info(`Would open ${item.label}`, { description: "Navigation is disabled on the style tile." }),
  }));

  return (
    <div className="tile-shell">
      {!isMobile && (
        <div className="tile-shell__sidebar">
          <Sidebar
            items={NAV_ITEMS}
            activePath="/dashboard"
            badges={{ alerts: 2 }}
            onNavigate={(event) => event.preventDefault()}
            header={
              <WorkspaceSwitcher
                workspaces={SAMPLE_WORKSPACES}
                activeWorkspace={activeWorkspace}
                onSwitch={(id) => setActiveWorkspace(SAMPLE_WORKSPACES.find((ws) => ws._id === id))}
                onCreate={() => setCreateOpen(true)}
              />
            }
            footer={<UserCard user={SAMPLE_USER} onLogout={() => toast.info("Log out is disabled on the style tile.")} />}
          />
        </div>
      )}

      <div className="tile-shell__main">
        <Topbar
          title="Good morning, Alex 👋"
          subtitle={`Here's what's happening in ${activeWorkspace.name} today.`}
          showMenuButton={isMobile}
          onOpenMenu={() => toast.info("The drawer opens in the real app shell.")}
          search={<QuickSearch items={searchItems} />}
          notifications={
            <NotificationBell
              items={SAMPLE_ALERTS}
              unreadCount={2}
              onMarkAllRead={() => toast.success("Marked as read (sample)")}
              onOpenItem={() => {}}
              onViewAll={() => {}}
            />
          }
          actions={<IconButton icon={MoreHorizontal} label="Quick actions" />}
        />

        <div className="tile-stats">
          <StatCard icon={Globe} tone="violet" label="Total websites" value={12} footnote="9 verified · 3 pending" />
          <StatCard
            icon={Radar}
            tone="blue"
            label="Active monitoring"
            value={9}
            trend={{ direction: "up", value: "2", label: "added this week", positive: true }}
          />
          <StatCard
            icon={ServerCrash}
            tone="pink"
            label="Websites down"
            value={1}
            trend={{ direction: "up", value: "1", label: "since yesterday", positive: false }}
          />
          <StatCard
            icon={Activity}
            tone="cyan"
            label="Average uptime"
            value={99.82}
            format={(n) => `${n.toFixed(2)}%`}
            footnote="Last 30 days"
          />
        </div>

        <div className="tile-grid">
          <Card
            className="tile-grid__chart"
            title="Response time"
            subtitle="Average across monitored websites"
            actions={
              <>
                <Tabs
                  size="sm"
                  label="Time period"
                  idPrefix="tile-period"
                  value={period}
                  onChange={setPeriod}
                  items={[
                    { id: "24h", label: "24h" },
                    { id: "7d", label: "7d" },
                    { id: "30d", label: "30d" },
                  ]}
                />
                <IconButton icon={MoreHorizontal} label="Chart options" size="sm" />
              </>
            }
          >
            <div className="tile-chart-summary">
              <span className="tile-chart-summary__value">412 ms</span>
              <span className="tile-chart-summary__trend">↓ 8.4% faster than last period</span>
            </div>
            <AreaChart
              data={RESPONSE_TIMES}
              height={250}
              format={formatMs}
              ariaLabel="Sample response time over 31 days, between 290 and 640 milliseconds."
            />
          </Card>

          <Card className="tile-grid__gauge" title="Uptime" subtitle="Last 30 days" actions={<IconButton icon={MoreHorizontal} label="Uptime options" size="sm" />}>
            <div className="tile-gauge">
              <RadialGauge value={99.82} label="99.8%" caption="Uptime" size={156} />
              <ul className="ui-legend">
                <li className="ui-legend__item">
                  <span className="ui-legend__dot" style={{ background: "var(--status-success-dot)" }} />
                  <span className="ui-legend__label">Up</span>
                  <span className="ui-legend__value">29d 22h</span>
                </li>
                <li className="ui-legend__item">
                  <span className="ui-legend__dot" style={{ background: "var(--status-danger-dot)" }} />
                  <span className="ui-legend__label">Down</span>
                  <span className="ui-legend__value">1h 18m</span>
                </li>
                <li className="ui-legend__item">
                  <span className="ui-legend__dot" style={{ background: "var(--ll-lavender-300)" }} />
                  <span className="ui-legend__label">Coverage</span>
                  <span className="ui-legend__value">98.6%</span>
                </li>
              </ul>
            </div>
          </Card>

          <Card className="tile-grid__status" title="Monitoring status" padding="md">
            <div className="tile-status">
              <div className="tile-status__item">
                <StatusPill tone="success" label="Operational" size="sm" />
                <span>Website checks</span>
              </div>
              <div className="tile-status__item">
                <StatusPill tone="success" label="Operational" size="sm" />
                <span>SSL checks</span>
              </div>
              <div className="tile-status__item">
                <StatusPill tone="warning" label="1 retry queued" size="sm" />
                <span>Email alerts</span>
              </div>
              <Card variant="sunken" padding="sm" className="tile-status__toggle">
                <Switch
                  label="Email alerts"
                  description="Notify all workspace members"
                  checked={emailAlerts}
                  onChange={setEmailAlerts}
                />
              </Card>
            </div>
          </Card>

          <Card
            className="tile-grid__alerts"
            title="Recent alerts"
            actions={
              <Button variant="ghost" size="sm">
                View all
              </Button>
            }
          >
            <ul className="tile-alerts">
              {SAMPLE_ALERTS.slice(0, 2).map((alert) => (
                <li key={alert._id} className="tile-alerts__item">
                  <IconChip
                    icon={alert.type === "website_down" ? AlertTriangle : ShieldCheck}
                    tone={alert.type === "website_down" ? "danger" : "warning"}
                    shape="rounded"
                    size="lg"
                  />
                  <div>
                    <p className="tile-alerts__title">{alert.title}</p>
                    <p className="tile-alerts__meta">{alert.website.name}</p>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>

      <CreateWorkspaceModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreate={async () => {
          setCreateOpen(false);
          toast.info("Not saved", { description: "The style tile never calls the API." });
        }}
      />
    </div>
  );
}

// ------------------------------------------
// TILE SECTION WRAPPER
// ------------------------------------------
function TileSection({ id, title, description, children }) {
  return (
    <section className="tile-section" aria-labelledby={id}>
      <header className="tile-section__header">
        <h2 id={id}>{title}</h2>
        {description && <p>{description}</p>}
      </header>
      {children}
    </section>
  );
}

// ------------------------------------------
// PAGE
// ------------------------------------------
function StyleTile() {
  const toast = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [tab, setTab] = useState("overview");
  const [switches, setSwitches] = useState({ down: true, ssl: false });

  return (
    <div className="ll-app style-tile">
      <div className="style-tile__inner">
        <PrototypeNotice variant="banner" title="Temporary style tile — sample data only">
          This page exists only in development builds for design review. Every number below is
          illustrative; nothing here reads from or writes to the LeadLeak API.
        </PrototypeNotice>

        <TileSection
          id="tile-composition"
          title="1 · Dashboard composition"
          description="Floating glass sidebar, greeting topbar, stat cards, chart and side panels — following the reference layout."
        >
          <DashboardComposition />
        </TileSection>

        <TileSection id="tile-colors" title="2 · Colour system" description="One palette for the public site and the app: soft pastel canvas, translucent glass, slate text.">
          <div className="tile-canvas-preview" aria-hidden="true">
            <span>Canvas · soft blue → lavender with lavender, blue and cyan glows</span>
          </div>
          <div className="tile-swatches">
            {PALETTE.map((color) => (
              <div key={color.token} className="tile-swatch">
                <span className="tile-swatch__color" style={{ background: `var(${color.token})` }} />
                <span className="tile-swatch__name">{color.name}</span>
                <code className="tile-swatch__token">{color.hex}</code>
              </div>
            ))}
          </div>
          <div className="tile-swatches tile-swatches--status">
            {STATUS_COLORS.map((color) => (
              <div key={color.token} className="tile-swatch">
                <span className="tile-swatch__color" style={{ background: `var(${color.token})` }} />
                <span className="tile-swatch__name">{color.name}</span>
                <code className="tile-swatch__token">{color.hex}</code>
              </div>
            ))}
          </div>
          <div className="tile-glass-levels">
            <Card padding="sm">Glass · default (58% white)</Card>
            <Card padding="sm" variant="container">Container · lavender-white</Card>
            <Card padding="sm" variant="blue">Tint · blue</Card>
            <Card padding="sm" variant="lavender">Tint · lavender</Card>
            <Card padding="sm" variant="cyan">Tint · cyan</Card>
            <Card padding="sm" variant="strong">
              Strong · interactive panels
            </Card>
            <Card padding="sm" variant="sunken">
              Glass · sunken (inputs, wells)
            </Card>
          </div>
        </TileSection>

        <TileSection id="tile-type" title="3 · Typography" description="Inter Variable, self-hosted. One family, consistent scale.">
          <Card>
            <ul className="tile-type">
              {TYPE_SCALE.map((item) => (
                <li key={item.token} className="tile-type__row">
                  <span className="tile-type__meta">{item.label}</span>
                  <span className={item.className}>{item.sample}</span>
                </li>
              ))}
            </ul>
          </Card>
        </TileSection>

        <TileSection id="tile-components" title="4 · Components">
          <div className="tile-components">
            <Card title="Buttons" subtitle="Primary · secondary · ghost · light · danger">
              <div className="tile-row">
                <Button icon={Plus}>Add website</Button>
                <Button variant="secondary">Secondary</Button>
                <Button variant="ghost">Ghost</Button>
                <Button variant="light" iconRight={Sparkles}>
                  Start free
                </Button>
                <Button variant="danger" icon={Trash2}>
                  Archive
                </Button>
              </div>
              <div className="tile-row">
                <Button size="sm">Small</Button>
                <Button size="lg">Large</Button>
                <Button loading>Saving</Button>
                <Button disabled>Disabled</Button>
                <Tooltip content="Icon buttons always have an accessible label">
                  <IconButton icon={Bell} label="Notifications" dot />
                </Tooltip>
                <IconButton icon={Search} label="Search" />
              </div>
            </Card>

            <Card title="Inputs" subtitle="Labels, hints and errors are linked for screen readers">
              <div className="tile-form">
                <Input label="Website URL" placeholder="https://example.com" icon={Globe} hint="Include https://" />
                <Input label="Email" type="email" defaultValue="not-an-email" error="Please enter a valid email address." icon={Mail} />
                <Select label="Workspace type" defaultValue="business">
                  <option value="business">Business</option>
                  <option value="developer">Developer</option>
                  <option value="agency">Agency</option>
                </Select>
                <Textarea label="Notes" optional rows={3} placeholder="Anything worth remembering…" />
              </div>
            </Card>

            <Card title="Controls & status">
              <div className="tile-stack">
                <Tabs
                  label="Example tabs"
                  idPrefix="tile-tabs"
                  value={tab}
                  onChange={setTab}
                  items={[
                    { id: "overview", label: "Overview" },
                    { id: "history", label: "History" },
                    { id: "settings", label: "Settings" },
                  ]}
                />
                <Switch
                  label="Downtime notifications"
                  description="Email when a website goes down"
                  checked={switches.down}
                  onChange={(value) => setSwitches((s) => ({ ...s, down: value }))}
                />
                <Switch
                  label="SSL expiry notifications"
                  description="Email 30 days before expiry"
                  checked={switches.ssl}
                  onChange={(value) => setSwitches((s) => ({ ...s, ssl: value }))}
                />
                <div className="tile-row">
                  <StatusPill tone="success" label="Up" pulse />
                  <StatusPill tone="danger" label="Down" />
                  <StatusPill tone="warning" label="SSL expiring" />
                  <StatusPill tone="info" label="Checking" />
                  <StatusPill tone="neutral" label="Not monitored" />
                </div>
                <div className="tile-row">
                  <Badge>Owner</Badge>
                  <Badge tone="accent">New</Badge>
                  <Badge tone="success">Verified</Badge>
                  <Badge tone="warning">Pending</Badge>
                  <Badge tone="danger">3</Badge>
                  <PrototypeNotice title="Needs backend" />
                </div>
              </div>
            </Card>

            <Card title="Overlays" subtitle="Modal, confirmation, menu, toast">
              <div className="tile-row">
                <Button variant="secondary" onClick={() => setModalOpen(true)}>
                  Open modal
                </Button>
                <Button variant="danger" onClick={() => setConfirmOpen(true)}>
                  Confirm dialog
                </Button>
                <Dropdown
                  label="Example menu"
                  trigger={(props) => (
                    <Button variant="secondary" {...props}>
                      Open menu
                    </Button>
                  )}
                >
                  {({ close }) => (
                    <>
                      <DropdownItem icon={Globe} onSelect={close}>
                        View website
                      </DropdownItem>
                      <DropdownItem icon={Activity} onSelect={close}>
                        Run check
                      </DropdownItem>
                      <DropdownSeparator />
                      <DropdownItem icon={Trash2} tone="danger" onSelect={close}>
                        Archive
                      </DropdownItem>
                    </>
                  )}
                </Dropdown>
              </div>
              <div className="tile-row">
                <Button variant="ghost" icon={CheckCircle2} onClick={() => toast.success("Website verified", { description: "Monitoring can now be enabled." })}>
                  Success toast
                </Button>
                <Button variant="ghost" icon={AlertTriangle} onClick={() => toast.error("Verification failed", { description: "The meta tag was not found on the homepage." })}>
                  Error toast
                </Button>
              </div>
            </Card>

            <Card title="Charts" subtitle="Rounded, gradient, keyboard-accessible">
              <BarChart data={CHECKS_PER_DAY} height={190} ariaLabel="Sample checks per day for one week" />
              <div className="tile-chart-pair">
                <DonutChart
                  size={130}
                  stroke={14}
                  centerLabel="12"
                  centerCaption="Websites"
                  ariaLabel="Sample website status split"
                  segments={[
                    { label: "Up", value: 8, color: "var(--status-success-dot)" },
                    { label: "Down", value: 1, color: "var(--status-danger-dot)" },
                    { label: "Not monitored", value: 3, color: "var(--ll-lavender-300)" },
                  ]}
                />
                <div className="tile-spark">
                  <p className="tile-spark__label">Sparkline</p>
                  <Sparkline values={RESPONSE_TIMES.map((d) => d.value)} width={180} height={44} />
                </div>
              </div>
            </Card>

            <Card title="Loading & empty states">
              <div className="tile-stack">
                <div className="tile-row">
                  <Skeleton rounded="pill" style={{ width: 44, height: 44 }} />
                  <div style={{ flex: 1 }}>
                    <Skeleton style={{ width: "60%", height: 14 }} />
                    <Skeleton style={{ width: "35%", height: 12, marginTop: 8 }} />
                  </div>
                </div>
                <Card variant="sunken" padding="none">
                  <EmptyState
                    compact
                    icon={Globe}
                    title="No websites yet"
                    description="Add your first website to start monitoring uptime and SSL."
                    action={<Button size="sm" icon={Plus}>Add website</Button>}
                  />
                </Card>
              </div>
            </Card>
          </div>
        </TileSection>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        icon={Globe}
        title="Add a website"
        description="We'll check it every five minutes once ownership is verified."
        footer={
          <>
            <Button variant="ghost" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => setModalOpen(false)}>Add website</Button>
          </>
        }
      >
        <Input label="Website name" placeholder="Marketing site" data-autofocus />
        <Input label="Website URL" placeholder="https://example.com" icon={Globe} />
      </Modal>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => setConfirmOpen(false)}
        title="Deactivate workspace?"
        description="This is a sample confirmation. Nothing will be changed."
        confirmLabel="Deactivate"
        confirmPhrase="Acme Marketing"
        consequences={
          <>
            Deactivating a workspace:
            <ul>
              <li>stops monitoring for all of its websites</li>
              <li>removes access for every member</li>
              <li>keeps websites and history (nothing is deleted)</li>
            </ul>
          </>
        }
      />
    </div>
  );
}

export default StyleTile;
