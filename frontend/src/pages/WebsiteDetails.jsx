import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useOutletContext, useParams } from "react-router-dom";
import {
  Activity,
  ArrowLeft,
  Bell,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Gauge,
  Globe,
  History,
  KeyRound,
  Pencil,
  RefreshCw,
  SearchX,
  ServerCrash,
  ShieldCheck,
  Trash2,
  TriangleAlert,
} from "lucide-react";

import AreaChart from "../components/charts/AreaChart";
import RadialGauge from "../components/charts/RadialGauge";
import Button from "../components/design/Button";
import Card from "../components/design/Card";
import ConfirmDialog from "../components/design/ConfirmDialog";
import IconChip from "../components/design/IconChip";
import StatCard from "../components/design/StatCard";
import Switch from "../components/design/Switch";
import Tabs from "../components/design/Tabs";
import { Badge, EmptyState, Skeleton, StatusPill } from "../components/design/Feedback";
import { ALERT_TYPE_META } from "../components/navigation/alertMeta";
import ContactFormsPanel from "../components/forms/ContactFormsPanel";
import EditWebsiteModal from "../components/websites/EditWebsiteModal";
import VerificationPanel from "../components/websites/VerificationPanel";
import {
  getAvailability,
  getMonitoringMeta,
  getSslMeta,
  getVerificationMeta,
  isVerified,
} from "../components/websites/websiteStatus";
import { useToast } from "../context/ToastContext";
import { apiRequest } from "../lib/api";
import { formatDate, formatDateTime, formatMs, formatPercent, formatTimeAgo } from "../lib/format";
import "./WebsiteDetails.css";

// ==========================================
// WEBSITE DETAILS PAGE
// ==========================================
// Real data only:
//   GET    /websites/:id                                   website (membership checked)
//   GET    /analytics/websites/:id/uptime?period=24h|7d|30d uptime, coverage, avg response
//   GET    /monitoring/:id/history?page&limit               history table + chart (latest 100)
//   GET    /alerts/organization/:orgId?limit=100            related alerts (filtered here)
//   POST   /monitoring/:id/check                            Check now
//   PATCH  /websites/:id/monitoring | PATCH /websites/:id   monitoring switch | edit
//   DELETE /websites/:id                                    archive
//   POST   /verification/:id/start | /verify                ownership verification

const PERIODS = [
  { id: "24h", label: "24h" },
  { id: "7d", label: "7 days" },
  { id: "30d", label: "30 days" },
];

const HISTORY_LIMIT = 10;
const CHART_LIMIT = 100;
const ALERT_SCAN_LIMIT = 100;
const RELATED_ALERT_LIMIT = 5;

const EMPTY_ANALYTICS = Object.fromEntries(PERIODS.map(({ id }) => [id, { status: "loading", data: null, error: "" }]));

const CHECK_STATUS_META = {
  up: { tone: "success", label: "Online" },
  down: { tone: "danger", label: "Down" },
  unknown: { tone: "warning", label: "Unconfirmed" },
};

const formatDuration = (ms) => {
  if (typeof ms !== "number" || !Number.isFinite(ms)) return "—";
  const totalMinutes = Math.floor(ms / 60000);
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
};

const formatUptime = (n) => `${n.toFixed(2)}%`;

const formatTime = (value) =>
  new Date(value).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });

function WebsiteDetails() {
  const { id: websiteId } = useParams();
  const { organization } = useOutletContext();
  const navigate = useNavigate();
  const toast = useToast();

  const [website, setWebsite] = useState(null);
  const [status, setStatus] = useState("loading"); // loading | ready | notfound | error
  const [loadError, setLoadError] = useState("");

  const [analytics, setAnalytics] = useState(EMPTY_ANALYTICS);
  const [period, setPeriod] = useState("24h");

  // One request (latest 100 checks) feeds the chart, SSL card and history
  // page 1. Older history pages are fetched only when the user asks for them.
  // This keeps the page well inside the backend's monitoring rate limit.
  const [chart, setChart] = useState({ status: "loading", checks: [], total: 0, error: "" });
  const [historyPage, setHistoryPage] = useState(1);
  const [older, setOlder] = useState({ status: "idle", page: 0, checks: [], error: "" });
  const [alerts, setAlerts] = useState({ status: "loading", records: [], error: "" });

  const [busy, setBusy] = useState(""); // "" | check | monitoring | edit | archive | start | verify
  const [lastResult, setLastResult] = useState(null);
  const [verification, setVerification] = useState(null);
  const [editing, setEditing] = useState(false);
  const [archiving, setArchiving] = useState(false);

  // ------------------------------------------
  // DATA LOADING
  // ------------------------------------------
  const loadWebsite = useCallback(
    async ({ silent = false } = {}) => {
      try {
        const data = await apiRequest(`/websites/${websiteId}`);
        setWebsite(data.website);
        setStatus("ready");
        return data.website;
      } catch (error) {
        if (error.status === 401) return null; // handled globally (redirect to login)
        if (silent) return null;
        setLoadError(error.message || "Unable to load this website.");
        setStatus([400, 403, 404].includes(error.status) ? "notfound" : "error");
        return null;
      }
    },
    [websiteId],
  );

  const loadAnalytics = useCallback(async () => {
    await Promise.all(
      PERIODS.map(async ({ id }) => {
        try {
          const data = await apiRequest(`/analytics/websites/${websiteId}/uptime?period=${id}`);
          setAnalytics((current) => ({ ...current, [id]: { status: "ready", data: data.analytics, error: "" } }));
        } catch (error) {
          if (error.status === 401) return;
          setAnalytics((current) => ({
            ...current,
            [id]: { status: "error", data: null, error: error.message || "Unable to load uptime analytics." },
          }));
        }
      }),
    );
  }, [websiteId]);

  const loadOlder = useCallback(
    async (page) => {
      try {
        const data = await apiRequest(`/monitoring/${websiteId}/history?page=${page}&limit=${HISTORY_LIMIT}`);
        setOlder({ status: "ready", page, checks: data.history?.checks || [], error: "" });
      } catch (error) {
        if (error.status === 401) return;
        setOlder({ status: "error", page, checks: [], error: error.message || "Unable to load monitoring history." });
      }
    },
    [websiteId],
  );

  const loadChart = useCallback(async () => {
    try {
      const data = await apiRequest(`/monitoring/${websiteId}/history?page=1&limit=${CHART_LIMIT}`);
      setChart({ status: "ready", checks: data.history?.checks || [], total: data.history?.total ?? 0, error: "" });
    } catch (error) {
      if (error.status === 401) return;
      setChart({ status: "error", checks: [], total: 0, error: error.message || "Unable to load monitoring data." });
    }
  }, [websiteId]);

  const loadAlerts = useCallback(
    async (organizationId) => {
      if (!organizationId) return;
      try {
        const data = await apiRequest(`/alerts/organization/${organizationId}?page=1&limit=${ALERT_SCAN_LIMIT}`);
        const related = (data.alerts?.records || []).filter(
          (alert) => String(alert.website?._id || alert.website) === String(websiteId),
        );
        setAlerts({ status: "ready", records: related.slice(0, RELATED_ALERT_LIMIT), error: "" });
      } catch (error) {
        if (error.status === 401) return;
        setAlerts({ status: "error", records: [], error: error.message || "Unable to load alerts." });
      }
    },
    [websiteId],
  );

  const websiteKey = website?._id;
  const websiteOrganization = website?.organization ? String(website.organization) : null;

  useEffect(() => {
    // Data fetch: state is only set after the response arrives.
    loadWebsite();
  }, [loadWebsite]);

  useEffect(() => {
    if (!websiteKey) return;
    loadAnalytics();
    loadChart();
  }, [websiteKey, loadAnalytics, loadChart]);

  useEffect(() => {
    if (websiteOrganization) loadAlerts(websiteOrganization);
  }, [websiteOrganization, loadAlerts]);

  useEffect(() => {
    if (websiteKey && historyPage > 1) loadOlder(historyPage);
  }, [websiteKey, historyPage, loadOlder]);

  // Reload everything after an action changes the website.
  const refreshAll = async () => {
    const latest = await loadWebsite({ silent: true });
    setHistoryPage(1);
    await Promise.all([loadAnalytics(), loadChart(), loadAlerts(String(latest?.organization || websiteOrganization))]);
  };

  // ------------------------------------------
  // ACTIONS (same API calls as the Websites page)
  // ------------------------------------------
  const runAction = async (action, task) => {
    setBusy(action);
    try {
      return await task();
    } finally {
      setBusy("");
    }
  };

  const handleCheckNow = async () => {
    try {
      const data = await runAction("check", () => apiRequest(`/monitoring/${websiteId}/check`, { method: "POST" }));
      const result = data.result || {};
      setLastResult(result);
      const toastFn = result.status === "up" ? toast.success : result.status === "down" ? toast.error : toast.info;
      toastFn(
        result.status === "up" ? "Website is online" : result.status === "down" ? "Website is down" : "Check completed",
        { description: result.errorMessage || (result.responseTime != null ? `Responded in ${formatMs(result.responseTime)}.` : undefined) },
      );
      await refreshAll();
    } catch (error) {
      toast.error("Couldn't check website", { description: error.message });
    }
  };

  const handleToggleMonitoring = async (enabled) => {
    try {
      await runAction("monitoring", () =>
        apiRequest(`/websites/${websiteId}/monitoring`, { method: "PATCH", body: { enabled } }),
      );
      toast.success(enabled ? "Monitoring turned on" : "Monitoring turned off", {
        description: enabled ? "LeadLeak checks this website every five minutes." : undefined,
      });
      await loadWebsite({ silent: true });
    } catch (error) {
      toast.error("Couldn't update monitoring", { description: error.message });
    }
  };

  const handleSave = async (changes) => {
    // Errors are shown inside the modal (EditWebsiteModal catches them).
    await runAction("edit", () => apiRequest(`/websites/${websiteId}`, { method: "PATCH", body: changes }));
    setEditing(false);
    toast.success("Website updated", {
      description: changes.url ? "The new address needs to be verified again." : undefined,
    });
    await refreshAll();
  };

  const handleArchive = async () => {
    try {
      await runAction("archive", () => apiRequest(`/websites/${websiteId}`, { method: "DELETE" }));
      setArchiving(false);
      toast.success("Website archived", { description: `${website.name || website.url} was removed from this workspace.` });
      navigate("/websites", { replace: true });
    } catch (error) {
      toast.error("Couldn't archive website", { description: error.message });
    }
  };

  const handleStartVerification = async () => {
    try {
      const data = await runAction("start", () => apiRequest(`/verification/${websiteId}/start`, { method: "POST" }));
      setVerification(data.verification);
      await loadWebsite({ silent: true });
    } catch (error) {
      toast.error("Couldn't create verification tag", { description: error.message });
    }
  };

  const handleVerify = async () => {
    try {
      const data = await runAction("verify", () => apiRequest(`/verification/${websiteId}/verify`, { method: "POST" }));
      setVerification(null);
      toast.success("Ownership verified", { description: data.message });
    } catch (error) {
      toast.error("Verification failed", { description: error.message });
    }
    await refreshAll();
  };

  // ------------------------------------------
  // RENDER: LOADING / NOT FOUND / ERROR
  // ------------------------------------------
  const backLink = (
    <Button as={Link} to="/websites" variant="ghost" size="sm" icon={ArrowLeft} className="wd-back">
      All websites
    </Button>
  );

  if (status === "loading") {
    return (
      <div className="wd-page" aria-busy="true">
        {backLink}
        <Skeleton rounded="md" className="wd-skeleton wd-skeleton--header" />
        <div className="wd-stats">
          {[0, 1, 2, 3].map((key) => (
            <Skeleton key={key} rounded="md" className="wd-skeleton wd-skeleton--stat" />
          ))}
        </div>
        <Skeleton rounded="md" className="wd-skeleton wd-skeleton--chart" />
      </div>
    );
  }

  if (status === "notfound" || status === "error") {
    return (
      <div className="wd-page">
        {backLink}
        <Card>
          <EmptyState
            icon={status === "notfound" ? SearchX : ServerCrash}
            title={status === "notfound" ? "Website not found" : "We couldn't load this website"}
            description={
              status === "notfound"
                ? `${loadError} It may have been archived, or it belongs to a workspace you can't access.`
                : loadError
            }
            action={
              status === "error" ? (
                <Button icon={RefreshCw} onClick={() => { setStatus("loading"); loadWebsite(); }}>
                  Try again
                </Button>
              ) : (
                <Button as={Link} to="/websites">
                  Back to websites
                </Button>
              )
            }
          />
        </Card>
      </div>
    );
  }

  // The shell re-renders this page when the user switches workspace.
  if (organization?._id && websiteOrganization && websiteOrganization !== String(organization._id)) {
    return (
      <div className="wd-page">
        {backLink}
        <Card>
          <EmptyState
            icon={Globe}
            title="This website belongs to another workspace"
            description={`You're now viewing ${organization.name}. Switch back to that workspace to see this website, or pick one from this workspace's list.`}
            action={
              <Button as={Link} to="/websites">
                View {organization.name} websites
              </Button>
            }
          />
        </Card>
      </div>
    );
  }

  // ------------------------------------------
  // DERIVED VALUES
  // ------------------------------------------
  const verified = isVerified(website);
  const latestCheck = chart.status === "ready" ? chart.checks[0] || null : undefined;
  const availability = getAvailability(website, latestCheck);
  const verificationMeta = getVerificationMeta(website);
  const monitoringMeta = getMonitoringMeta(website);
  const ssl = getSslMeta(latestCheck || null);
  const checkedAt = latestCheck?.checkedAt || website.lastCheckedAt;

  // History table: page 1 comes from the latest-100 request; older pages
  // are "loading" until the requested page has arrived.
  const historyView =
    historyPage === 1
      ? { status: chart.status, checks: chart.checks.slice(0, HISTORY_LIMIT), error: chart.error }
      : older.page === historyPage
        ? older
        : { status: "loading", checks: older.checks, error: "" };
  const history = {
    ...historyView,
    total: chart.total,
    totalPages: Math.ceil(chart.total / HISTORY_LIMIT),
  };
  const historyLoading = history.status === "loading";
  const retryHistory = () => (historyPage === 1 ? loadChart() : loadOlder(historyPage));

  const selected = analytics[period];
  const selectedData = selected.data;
  const uptime = selectedData?.uptime;
  const coverage = selectedData?.coverage?.percentage;
  const selectedChecks = selectedData?.checks?.total ?? 0;
  // Only warn about coverage when some monitoring data exists.
  const lowCoverage = selectedChecks > 0 && typeof coverage === "number" && coverage < 80;

  const chartData = chart.checks
    .filter((check) => check.status === "up" && typeof check.responseTime === "number")
    .reverse()
    .map((check) => ({
      label: formatTime(check.checkedAt),
      tooltipLabel: formatDateTime(check.checkedAt),
      value: check.responseTime,
    }));
  const chartValues = chartData.map((d) => d.value);
  const chartMin = chartValues.length ? Math.min(...chartValues) : null;
  const chartMax = chartValues.length ? Math.max(...chartValues) : null;

  const uptimeStat = (id) => {
    const entry = analytics[id];
    const value = entry.data?.uptime?.percentage;
    const cov = entry.data?.coverage?.percentage;
    return {
      value: entry.status === "error" ? "—" : typeof value === "number" ? value : "No data",
      loading: entry.status === "loading",
      footnote:
        entry.status === "error"
          ? "Couldn't load"
          : typeof cov === "number" && cov > 0
            ? `${formatPercent(cov, 0)} of period observed`
            : undefined,
    };
  };

  const avg = analytics["24h"];
  const avgValue = avg.data?.performance?.averageResponseTimeMs;

  // ------------------------------------------
  // RENDER
  // ------------------------------------------
  return (
    <div className="wd-page">
      {backLink}

      {/* HEADER */}
      <Card variant="blue" className="wd-header" aria-labelledby="wd-title">
        <div className="wd-header__identity">
          <IconChip icon={Globe} tone="violet" size="lg" />
          <div className="wd-header__text">
            <h2 id="wd-title" className="wd-header__title">
              {website.name || website.url}
            </h2>
            <a className="wd-header__url" href={website.url} target="_blank" rel="noopener noreferrer">
              {website.url}
              <ExternalLink aria-hidden="true" />
              <span className="ll-visually-hidden"> (opens in a new tab)</span>
            </a>
            <div className="wd-header__pills">
              {availability && <StatusPill tone={availability.tone} label={availability.label} pulse={availability.key === "up"} />}
              <StatusPill tone={verificationMeta.tone} label={verificationMeta.label} />
              <StatusPill tone={monitoringMeta.tone} label={monitoringMeta.label} />
            </div>
            <p className="wd-header__meta">
              <Clock aria-hidden="true" />
              {checkedAt ? `Last checked ${formatTimeAgo(checkedAt)} · ${formatDateTime(checkedAt)}` : "Not checked yet"}
            </p>
          </div>
        </div>

        <div className="wd-header__actions">
          <Button
            icon={RefreshCw}
            loading={busy === "check"}
            disabled={!verified || (busy && busy !== "check")}
            onClick={handleCheckNow}
            title={verified ? "Run a monitoring check now" : "Verify ownership before running checks"}
          >
            {busy === "check" ? "Checking…" : "Check now"}
          </Button>
          <Button variant="secondary" icon={Pencil} disabled={Boolean(busy)} onClick={() => setEditing(true)}>
            Edit
          </Button>
          <Button variant="danger" icon={Trash2} disabled={Boolean(busy)} onClick={() => setArchiving(true)}>
            Archive
          </Button>
        </div>

        {lastResult && (
          <div className="wd-result" role="status">
            <StatusPill
              size="sm"
              tone={CHECK_STATUS_META[lastResult.status]?.tone || "neutral"}
              label={`Manual check: ${CHECK_STATUS_META[lastResult.status]?.label || "Completed"}`}
            />
            <span>
              {[
                lastResult.httpStatusCode ? `HTTP ${lastResult.httpStatusCode}` : null,
                lastResult.responseTime != null ? formatMs(lastResult.responseTime) : null,
                lastResult.errorMessage,
                lastResult.checkedAt ? formatTimeAgo(lastResult.checkedAt) : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
          </div>
        )}
      </Card>

      {/* OWNERSHIP VERIFICATION */}
      {!verified && (
        <Card
          variant="strong"
          title="Ownership verification"
          subtitle="LeadLeak only checks websites you've proven you own. Uptime, response time and SSL data appear after verification."
        >
          <VerificationPanel
            website={website}
            verification={verification}
            busyAction={busy}
            onStart={handleStartVerification}
            onVerify={handleVerify}
            onCopyError={() => toast.error("Copy failed", { description: "Select the tag and copy it manually." })}
          />
        </Card>
      )}

      {/* STATISTICS */}
      <section className="wd-stats" aria-label="Uptime summary">
        {PERIODS.map(({ id, label }) => {
          const stat = uptimeStat(id);
          return (
            <StatCard
              key={id}
              compact
              tilt={false}
              icon={Activity}
              tone={id === "24h" ? "success" : id === "7d" ? "cyan" : "blue"}
              label={`Uptime · ${label}`}
              value={stat.value}
              format={formatUptime}
              loading={stat.loading}
              footnote={stat.footnote}
            />
          );
        })}
        <StatCard
          compact
          tilt={false}
          icon={Gauge}
          tone="lavender"
          label="Avg response · 24h"
          value={avg.status === "error" ? "—" : typeof avgValue === "number" ? avgValue : "No data"}
          format={(n) => formatMs(n)}
          loading={avg.status === "loading"}
          footnote={
            avg.data?.performance?.successfulChecksWithResponseTime
              ? `${avg.data.performance.successfulChecksWithResponseTime} successful checks`
              : undefined
          }
        />
      </section>

      <div className="wd-grid">
        {/* RESPONSE TIME CHART */}
        <Card
          className="wd-grid__chart"
          title="Response time"
          subtitle={`Latest ${CHART_LIMIT} checks · successful responses only`}
        >
          {chart.status === "loading" && <Skeleton rounded="md" className="wd-skeleton wd-skeleton--plot" />}
          {chart.status === "error" && (
            <EmptyState
              compact
              icon={TriangleAlert}
              title="We couldn't load response times"
              description={chart.error}
              action={
                <Button variant="secondary" size="sm" onClick={loadChart}>
                  Try again
                </Button>
              }
            />
          )}
          {chart.status === "ready" && chartData.length < 2 && (
            <EmptyState
              compact
              icon={Activity}
              title="Not enough data yet"
              description={
                verified
                  ? "The chart appears after at least two successful checks. Use Check now, or wait for automatic monitoring."
                  : "Verify ownership first. Monitoring results will appear here."
              }
            />
          )}
          {chart.status === "ready" && chartData.length >= 2 && (
            <>
              <div className="wd-chart-summary">
                <div>
                  <span className="wd-chart-summary__label">Latest</span>
                  <span className="wd-chart-summary__value">{formatMs(chartData[chartData.length - 1].value)}</span>
                </div>
                <div>
                  <span className="wd-chart-summary__label">Fastest</span>
                  <span className="wd-chart-summary__value">{formatMs(chartMin)}</span>
                </div>
                <div>
                  <span className="wd-chart-summary__label">Slowest</span>
                  <span className="wd-chart-summary__value">{formatMs(chartMax)}</span>
                </div>
              </div>
              <AreaChart
                data={chartData}
                height={240}
                format={formatMs}
                ariaLabel={`Response time for the latest ${chartData.length} successful checks, between ${formatMs(chartMin)} and ${formatMs(chartMax)}.`}
              />
            </>
          )}
        </Card>

        {/* UPTIME BREAKDOWN */}
        <Card
          className="wd-grid__uptime"
          title="Uptime"
          actions={
            <Tabs size="sm" label="Uptime period" idPrefix="wd-period" value={period} onChange={setPeriod} items={PERIODS} />
          }
        >
          <div role="tabpanel" id={`wd-period-panel-${period}`} aria-labelledby={`wd-period-tab-${period}`}>
            {selected.status === "loading" && <Skeleton rounded="md" className="wd-skeleton wd-skeleton--gauge" />}
            {selected.status === "error" && (
              <EmptyState
                compact
                icon={TriangleAlert}
                title="We couldn't load uptime"
                description={selected.error}
                action={
                  <Button variant="secondary" size="sm" onClick={loadAnalytics}>
                    Try again
                  </Button>
                }
              />
            )}
            {selected.status === "ready" && (
              <div className="wd-uptime">
                <RadialGauge
                  value={uptime?.percentage ?? null}
                  label={typeof uptime?.percentage === "number" ? formatPercent(uptime.percentage, 1) : "—"}
                  caption={typeof uptime?.percentage === "number" ? "Uptime" : "No data"}
                  size={156}
                  ariaLabel={
                    typeof uptime?.percentage === "number"
                      ? `Uptime for the selected period: ${formatPercent(uptime.percentage, 2)}`
                      : "Uptime for the selected period: no data"
                  }
                />
                <ul className="ui-legend wd-uptime__legend">
                  <li className="ui-legend__item">
                    <span className="ui-legend__dot" style={{ background: "var(--status-success-dot)" }} aria-hidden="true" />
                    <span className="ui-legend__label">Up</span>
                    <span className="ui-legend__value">{formatDuration(uptime?.upDurationMs)}</span>
                  </li>
                  <li className="ui-legend__item">
                    <span className="ui-legend__dot" style={{ background: "var(--status-danger-dot)" }} aria-hidden="true" />
                    <span className="ui-legend__label">Down</span>
                    <span className="ui-legend__value">{formatDuration(uptime?.downDurationMs)}</span>
                  </li>
                  <li className="ui-legend__item">
                    <span className="ui-legend__dot" style={{ background: "var(--status-neutral-dot)" }} aria-hidden="true" />
                    <span className="ui-legend__label">Not observed</span>
                    <span className="ui-legend__value">{formatDuration(uptime?.unknownDurationMs)}</span>
                  </li>
                  <li className="ui-legend__item">
                    <span className="ui-legend__dot" style={{ background: "var(--ll-lavender-300)" }} aria-hidden="true" />
                    <span className="ui-legend__label">Coverage</span>
                    <span className="ui-legend__value">{formatPercent(coverage, 1)}</span>
                  </li>
                  <li className="ui-legend__item">
                    <span className="ui-legend__dot" style={{ background: "var(--ll-blue-300)" }} aria-hidden="true" />
                    <span className="ui-legend__label">Checks</span>
                    <span className="ui-legend__value">{selectedChecks}</span>
                  </li>
                </ul>
                {lowCoverage && (
                  <p className="wd-note" role="note">
                    <TriangleAlert aria-hidden="true" />
                    <span>
                      Only {formatPercent(coverage, 1)} of this period was observed. Unobserved time is not counted as up or
                      down.
                    </span>
                  </p>
                )}
              </div>
            )}
          </div>
        </Card>

        {/* MONITORING HISTORY */}
        <Card
          className="wd-grid__history"
          title="Monitoring history"
          subtitle={history.status === "ready" ? `${history.total} recorded ${history.total === 1 ? "check" : "checks"}` : undefined}
        >
          {historyLoading && history.checks.length === 0 && history.status !== "error" && (
            <Skeleton rounded="md" className="wd-skeleton wd-skeleton--table" />
          )}
          {history.status === "error" && (
            <EmptyState
              compact
              icon={TriangleAlert}
              title="We couldn't load monitoring history"
              description={history.error}
              action={
                <Button variant="secondary" size="sm" onClick={retryHistory}>
                  Try again
                </Button>
              }
            />
          )}
          {!historyLoading && history.status === "ready" && history.checks.length === 0 && (
            <EmptyState
              compact
              icon={History}
              title="No monitoring history yet"
              description="Each check appears here once monitoring runs, or after you use Check now."
            />
          )}
          {history.checks.length > 0 && history.status !== "error" && (
            <>
              <div className="wd-table-wrap" aria-busy={historyLoading || undefined}>
                <table className="wd-table">
                  <thead>
                    <tr>
                      <th scope="col">Checked</th>
                      <th scope="col">Status</th>
                      <th scope="col">Response</th>
                      <th scope="col">HTTP</th>
                      <th scope="col">SSL</th>
                      <th scope="col">Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.checks.map((check) => {
                      const meta = CHECK_STATUS_META[check.status] || CHECK_STATUS_META.unknown;
                      const detail = check.errorMessage || check.sslError;
                      return (
                        <tr key={check._id}>
                          <td className="wd-table__time">{formatDateTime(check.checkedAt)}</td>
                          <td>
                            <StatusPill size="sm" tone={meta.tone} label={meta.label} />
                          </td>
                          <td className="wd-table__num">{formatMs(check.responseTime)}</td>
                          <td className="wd-table__num">{check.httpStatusCode ?? "—"}</td>
                          <td>
                            <Badge tone={check.sslStatus === "valid" ? "success" : check.sslStatus === "invalid" ? "danger" : "neutral"}>
                              {check.sslStatus || "unknown"}
                            </Badge>
                          </td>
                          <td className="wd-table__detail" title={detail || undefined}>
                            {detail || "—"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="wd-pagination">
                <p>
                  Page {historyPage} of {Math.max(1, history.totalPages)}
                </p>
                <div className="wd-pagination__buttons">
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={ChevronLeft}
                    disabled={historyPage <= 1 || historyLoading}
                    onClick={() => setHistoryPage((page) => Math.max(1, page - 1))}
                  >
                    Newer
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    iconRight={ChevronRight}
                    disabled={historyPage >= history.totalPages || historyLoading}
                    onClick={() => setHistoryPage((page) => page + 1)}
                  >
                    Older
                  </Button>
                </div>
              </div>
            </>
          )}
        </Card>

        {/* SIDE COLUMN */}
        <div className="wd-grid__side">
          <Card title="SSL certificate">
            {latestCheck === undefined && chart.status !== "error" && <Skeleton rounded="md" className="wd-skeleton wd-skeleton--row" />}
            {(latestCheck === null || chart.status === "error") && (
              <EmptyState compact icon={ShieldCheck} title="No SSL data yet" description="SSL details are recorded with each monitoring check." />
            )}
            {latestCheck && (
              <dl className="wd-facts">
                <div>
                  <dt>Status</dt>
                  <dd>
                    <StatusPill size="sm" tone={ssl.tone} label={ssl.label} />
                  </dd>
                </div>
                <div>
                  <dt>Expires</dt>
                  <dd>
                    {latestCheck.sslExpiresAt ? formatDate(latestCheck.sslExpiresAt) : "Not available"}
                    {typeof ssl.daysLeft === "number" && ` · ${ssl.daysLeft} days`}
                  </dd>
                </div>
                <div>
                  <dt>Checked</dt>
                  <dd>{formatTimeAgo(latestCheck.checkedAt)}</dd>
                </div>
                {latestCheck.sslError && (
                  <p className="wd-note" role="note">
                    <TriangleAlert aria-hidden="true" />
                    <span>{latestCheck.sslError}</span>
                  </p>
                )}
              </dl>
            )}
          </Card>

          <Card title="Monitoring">
            <Switch
              label="Automatic monitoring"
              description={verified ? "Checks uptime and SSL every five minutes." : "Available after ownership is verified."}
              checked={Boolean(website.isMonitoringEnabled)}
              disabled={!verified || Boolean(busy)}
              onChange={handleToggleMonitoring}
            />
            <dl className="wd-facts wd-facts--spaced">
              <div>
                <dt>Monitored URL</dt>
                <dd className="wd-mono">{latestCheck?.monitoredUrl || website.monitoringUrl || website.url}</dd>
              </div>
              <div>
                <dt>Verified</dt>
                <dd>{website.verifiedAt ? formatDate(website.verifiedAt) : "Not yet"}</dd>
              </div>
              <div>
                <dt>Added</dt>
                <dd>{formatDate(website.createdAt)}</dd>
              </div>
            </dl>
          </Card>

          <Card
            title="Related alerts"
            subtitle={`From the workspace's ${ALERT_SCAN_LIMIT} most recent alerts`}
            actions={
              <Button as={Link} to="/alerts" variant="ghost" size="sm">
                All alerts
              </Button>
            }
          >
            {alerts.status === "loading" && <Skeleton rounded="md" className="wd-skeleton wd-skeleton--row" />}
            {alerts.status === "error" && (
              <EmptyState
                compact
                icon={TriangleAlert}
                title="We couldn't load alerts"
                description={alerts.error}
                action={
                  <Button variant="secondary" size="sm" onClick={() => loadAlerts(websiteOrganization)}>
                    Try again
                  </Button>
                }
              />
            )}
            {alerts.status === "ready" && alerts.records.length === 0 && (
              <EmptyState compact icon={Bell} title="No recent alerts" description="Downtime, recovery and SSL warnings for this website appear here." />
            )}
            {alerts.status === "ready" && alerts.records.length > 0 && (
              <ul className="wd-alerts">
                {alerts.records.map((alert) => {
                  const meta = ALERT_TYPE_META[alert.type] || { icon: Bell, tone: "lavender", label: "Alert" };
                  return (
                    <li key={alert._id} className="wd-alerts__item">
                      <IconChip icon={meta.icon} tone={meta.tone} shape="rounded" size="sm" />
                      <div className="wd-alerts__body">
                        <p className="wd-alerts__title">{alert.title || meta.label}</p>
                        <p className="wd-alerts__meta">
                          {formatTimeAgo(alert.createdAt)}
                          {alert.status === "failed" && " · email failed"}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </div>
      </div>

      {/* CONTACT FORMS */}
      <ContactFormsPanel website={website} organization={organization} verified={verified} />

      {!verified && (
        <p className="wd-footnote">
          <KeyRound aria-hidden="true" />
          Check now and automatic monitoring unlock once ownership is verified.
        </p>
      )}

      <EditWebsiteModal website={editing ? website : null} onClose={() => setEditing(false)} onSave={handleSave} />

      <ConfirmDialog
        open={archiving}
        onClose={() => setArchiving(false)}
        onConfirm={handleArchive}
        loading={busy === "archive"}
        icon={Trash2}
        title={`Archive ${website.name || "this website"}?`}
        description="The website is removed from this workspace."
        confirmLabel="Archive website"
        consequences={
          <>
            Archiving:
            <ul>
              <li>stops monitoring and alerts for this website</li>
              <li>removes it from your website list</li>
              <li>keeps its past checks and alerts on the server</li>
            </ul>
          </>
        }
      />
    </div>
  );
}

export default WebsiteDetails;
