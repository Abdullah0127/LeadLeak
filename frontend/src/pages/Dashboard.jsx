import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import {
  Activity,
  ArrowRight,
  BarChart3,
  Bell,
  BellRing,
  CheckCircle2,
  ChevronRight,
  FileCheck2,
  Globe,
  KeyRound,
  Pause,
  Plus,
  RefreshCw,
  ServerCrash,
  ShieldAlert,
  ShieldX,
  TriangleAlert,
} from "lucide-react";

import DonutChart from "../components/charts/DonutChart";
import Button from "../components/design/Button";
import Card from "../components/design/Card";
import IconChip from "../components/design/IconChip";
import StatCard from "../components/design/StatCard";
import { Badge, EmptyState, Skeleton, StatusPill } from "../components/design/Feedback";
import { ALERT_TYPE_META } from "../components/navigation/alertMeta";
import { getAvailability, getSslMeta, isVerified } from "../components/websites/websiteStatus";
import { apiRequest } from "../lib/api";
import { formatTimeAgo } from "../lib/format";
import "./Dashboard.css";

// ==========================================
// OVERVIEW (DASHBOARD) PAGE
// ==========================================
// Every number on this page is counted from real API data:
//   GET /websites/organization/:organizationId        (website list)
//   GET /monitoring/:id/history?page=1&limit=1        (latest check, verified sites only)
//   GET /alerts/organization/:organizationId?limit=5  (recent alerts + total count)
//
// There is no workspace-wide uptime endpoint yet, so no uptime
// percentage is shown here (per-website uptime lives on the details page).

const RECENT_ALERT_LIMIT = 5;
const ATTENTION_LIMIT = 6;

const WORKSPACE_TYPE_LABELS = {
  business: "Business workspace",
  developer: "Developer workspace",
  agency: "Agency workspace",
};

// Donut segments, one per website (each website lands in exactly one).
const STATUS_SEGMENTS = [
  { key: "up", label: "Online", color: "var(--status-success-dot)" },
  { key: "down", label: "Down", color: "var(--status-danger-dot)" },
  { key: "unconfirmed", label: "Unconfirmed", color: "var(--status-warning-dot)" },
  { key: "unchecked", label: "Not checked yet", color: "var(--status-neutral-dot)" },
  { key: "unverified", label: "Not verified", color: "var(--ll-lavender-300)" },
];

const TONE_RANK = { danger: 0, warning: 1, neutral: 2 };

// ------------------------------------------
// NEEDS ATTENTION
// ------------------------------------------
// Returns the single most serious problem for a website, or null.
// Order matters: the first matching rule wins.
const getAttentionIssue = (website, check) => {
  if (!isVerified(website)) {
    return website.verificationStatus === "failed"
      ? {
          tone: "danger",
          icon: KeyRound,
          label: "Verification failed",
          description: "The ownership check failed. Try verifying again.",
          to: "/websites",
        }
      : {
          tone: "warning",
          icon: KeyRound,
          label: "Not verified",
          description: "Verify ownership so LeadLeak can start monitoring.",
          to: "/websites",
        };
  }

  const to = `/websites/${website._id}`;
  const availability = getAvailability(website, check);

  if (availability?.key === "down") {
    return {
      tone: "danger",
      icon: ServerCrash,
      label: "Down",
      description: check?.errorMessage || "Confirmed after repeated failed checks.",
      to,
    };
  }

  if (check?.sslStatus === "invalid") {
    return {
      tone: "danger",
      icon: ShieldX,
      label: "SSL invalid",
      description: check.sslError || "The SSL certificate could not be validated.",
      to,
    };
  }

  if (availability?.key === "unconfirmed") {
    return {
      tone: "warning",
      icon: TriangleAlert,
      label: "Check failed",
      description: check?.errorMessage || availability.hint,
      to,
    };
  }

  const ssl = getSslMeta(check);
  if (ssl.tone === "warning" && typeof ssl.daysLeft === "number") {
    return {
      tone: ssl.daysLeft <= 0 ? "danger" : "warning",
      icon: ShieldAlert,
      label: ssl.daysLeft <= 0 ? "SSL expired" : `SSL: ${ssl.daysLeft} days left`,
      description: "Renew the SSL certificate before visitors see a security warning.",
      to,
    };
  }

  if (!website.isMonitoringEnabled) {
    return {
      tone: "neutral",
      icon: Pause,
      label: "Monitoring off",
      description: "Turn monitoring on to get downtime and SSL alerts.",
      to: "/websites",
    };
  }

  return null;
};

// ------------------------------------------
// HEADLINE
// ------------------------------------------
const getHeadline = (counts, attentionCount) => {
  if (counts.total === 0) {
    return { tone: "neutral", text: "No websites yet. Add your first site to start protecting your leads." };
  }
  if (counts.down > 0) {
    return {
      tone: "danger",
      text: `${counts.down} ${counts.down === 1 ? "website is" : "websites are"} down right now.`,
    };
  }
  if (counts.monitoring === 0) {
    return { tone: "warning", text: "None of your websites are being monitored yet." };
  }
  if (attentionCount > 0) {
    return {
      tone: "warning",
      text: `No outages, but ${attentionCount} ${attentionCount === 1 ? "item needs" : "items need"} your attention.`,
    };
  }
  return {
    tone: "success",
    text: `All ${counts.monitoring} monitored ${counts.monitoring === 1 ? "website is" : "websites are"} online.`,
  };
};

const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;

function Dashboard() {
  const { organization } = useOutletContext();
  const organizationId = organization?._id;

  const [websites, setWebsites] = useState([]);
  const [checks, setChecks] = useState({}); // websiteId → latest check | null
  const [checksLoading, setChecksLoading] = useState(false);
  const [status, setStatus] = useState("loading"); // loading | ready | error
  const [loadError, setLoadError] = useState("");

  const [alerts, setAlerts] = useState({ status: "loading", total: null, records: [], error: "" });
  const [refreshing, setRefreshing] = useState(false);

  const controllerRef = useRef(null);

  // ------------------------------------------
  // DATA LOADING
  // ------------------------------------------
  const loadAlerts = useCallback(
    async (signal) => {
      try {
        const data = await apiRequest(
          `/alerts/organization/${organizationId}?page=1&limit=${RECENT_ALERT_LIMIT}`,
          { signal },
        );
        setAlerts({
          status: "ready",
          total: data.alerts?.total ?? 0,
          records: data.alerts?.records || [],
          error: "",
        });
      } catch (error) {
        if (error.name === "AbortError" || error.status === 401) return;
        setAlerts({ status: "error", total: null, records: [], error: error.message || "Unable to load alerts." });
      }
    },
    [organizationId],
  );

  const loadWebsites = useCallback(
    async (signal) => {
      try {
        const data = await apiRequest(`/websites/organization/${organizationId}`, { signal });
        const list = data.websites || [];
        setWebsites(list);
        setLoadError("");
        setStatus("ready");

        // Latest check per verified website (SSL details and error messages).
        const verified = list.filter(isVerified);
        if (verified.length === 0) {
          setChecks({});
          return;
        }

        setChecksLoading(true);
        const entries = await Promise.all(
          verified.map(async (website) => {
            try {
              const history = await apiRequest(`/monitoring/${website._id}/history?page=1&limit=1`, { signal });
              return [website._id, history.history?.checks?.[0] || null];
            } catch (error) {
              if (error.name === "AbortError") throw error;
              return [website._id, null]; // keep the overview usable without it
            }
          }),
        );
        setChecks(Object.fromEntries(entries));
        setChecksLoading(false);
      } catch (error) {
        if (error.name === "AbortError" || error.status === 401) return;
        setLoadError(error.message || "Unable to load your websites.");
        setStatus("error");
        setChecksLoading(false);
      }
    },
    [organizationId],
  );

  const loadAll = useCallback(async () => {
    if (!organizationId) return;
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    await Promise.all([loadWebsites(controller.signal), loadAlerts(controller.signal)]);
  }, [organizationId, loadWebsites, loadAlerts]);

  useEffect(() => {
    // Data fetch: state is only set after the responses arrive.
    loadAll();
    return () => controllerRef.current?.abort();
  }, [loadAll]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadAll();
    setRefreshing(false);
  };

  const handleRetry = () => {
    setStatus("loading");
    setAlerts((current) => ({ ...current, status: "loading" }));
    loadAll();
  };

  const retryAlerts = () => {
    setAlerts((current) => ({ ...current, status: "loading" }));
    loadAlerts(controllerRef.current?.signal);
  };

  // ------------------------------------------
  // DERIVED DATA
  // ------------------------------------------
  const counts = useMemo(() => {
    const result = { total: websites.length, unverified: 0, monitoring: 0, up: 0, down: 0, unconfirmed: 0, unchecked: 0 };
    websites.forEach((website) => {
      if (website.isMonitoringEnabled) result.monitoring += 1;
      const availability = getAvailability(website, checks[website._id]);
      if (!availability) result.unverified += 1;
      else result[availability.key] += 1;
    });
    result.verified = result.total - result.unverified;
    return result;
  }, [websites, checks]);

  const attention = useMemo(
    () =>
      websites
        .map((website) => ({ website, issue: getAttentionIssue(website, checks[website._id]) }))
        .filter((item) => item.issue)
        .sort((a, b) => TONE_RANK[a.issue.tone] - TONE_RANK[b.issue.tone]),
    [websites, checks],
  );

  const headline = getHeadline(counts, attention.length);
  const segments = STATUS_SEGMENTS.map((segment) => ({
    ...segment,
    value: segment.key === "unverified" ? counts.unverified : counts[segment.key],
  }));

  const loading = status === "loading";
  const alertsLoading = alerts.status === "loading";
  const isEmpty = status === "ready" && websites.length === 0;
  const workspaceType = WORKSPACE_TYPE_LABELS[organization?.type] || "Workspace";

  // ------------------------------------------
  // RENDER: FATAL ERROR
  // ------------------------------------------
  if (status === "error") {
    return (
      <div className="ov-page">
        <Card>
          <EmptyState
            icon={ServerCrash}
            title="We couldn't load your overview"
            description={loadError}
            action={
              <Button icon={RefreshCw} onClick={handleRetry}>
                Try again
              </Button>
            }
          />
        </Card>
      </div>
    );
  }

  return (
    <div className="ov-page">
      {/* WORKSPACE SUMMARY */}
      <Card variant="blue" className="ov-hero" aria-labelledby="ov-hero-title">
        <div className="ov-hero__text">
          <div className="ov-hero__eyebrow">
            <span>{workspaceType}</span>
          </div>
          <h2 id="ov-hero-title" className="ov-hero__title">
            {organization?.name || "Your workspace"}
          </h2>
          {loading ? (
            <Skeleton className="ov-hero__skeleton" />
          ) : (
            <div className="ov-hero__status">
              <StatusPill tone={headline.tone === "neutral" ? "info" : headline.tone} label={headline.text} pulse={headline.tone === "success"} />
            </div>
          )}
        </div>
        <div className="ov-hero__actions">
          <Button as={Link} to="/websites" icon={Plus}>
            {counts.total === 0 ? "Add website" : "Manage websites"}
          </Button>
          <Button variant="secondary" icon={RefreshCw} loading={refreshing} onClick={handleRefresh} disabled={loading}>
            Refresh
          </Button>
        </div>
      </Card>

      {/* STATISTICS */}
      <section className="ov-stats" aria-label="Workspace statistics">
        <StatCard compact tilt={false} icon={Globe} tone="lavender" label="Total websites" value={counts.total} loading={loading} />
        <StatCard
          compact
          tilt={false}
          icon={CheckCircle2}
          tone="success"
          label="Online"
          value={counts.up}
          loading={loading}
          footnote={counts.verified > 0 ? `of ${counts.verified} verified` : undefined}
        />
        <StatCard
          compact
          tilt={false}
          icon={ServerCrash}
          tone={counts.down > 0 ? "danger" : "pink"}
          label="Down now"
          value={counts.down}
          loading={loading}
        />
        <StatCard compact tilt={false} icon={KeyRound} tone="warning" label="Unverified" value={counts.unverified} loading={loading} />
        <StatCard
          compact
          tilt={false}
          icon={Activity}
          tone="cyan"
          label="Monitoring on"
          value={counts.monitoring}
          loading={loading}
          footnote={counts.total > 0 ? `of ${plural(counts.total, "website")}` : undefined}
        />
        <StatCard
          compact
          tilt={false}
          icon={BellRing}
          tone="blue"
          label="Total alerts"
          value={alerts.status === "error" ? "—" : alerts.total}
          loading={alertsLoading}
          footnote={alerts.status === "error" ? "Couldn't load alerts" : undefined}
        />
      </section>

      {/* FIRST-RUN EMPTY STATE */}
      {isEmpty ? (
        <Card variant="container" className="ov-onboarding">
          <EmptyState
            icon={Globe}
            title="Let's protect your first website"
            description="LeadLeak watches your site so you hear about downtime and SSL problems before your visitors do."
            action={
              <Button as={Link} to="/websites" icon={Plus}>
                Add your first website
              </Button>
            }
          />
          <ol className="ov-steps">
            <li className="ov-steps__item">
              <span className="ov-steps__number">1</span>
              <div>
                <p className="ov-steps__title">Add your website</p>
                <p className="ov-steps__text">Enter its name and URL on the Websites page.</p>
              </div>
            </li>
            <li className="ov-steps__item">
              <span className="ov-steps__number">2</span>
              <div>
                <p className="ov-steps__title">Verify ownership</p>
                <p className="ov-steps__text">Add a small meta tag to your homepage so we know it's yours.</p>
              </div>
            </li>
            <li className="ov-steps__item">
              <span className="ov-steps__number">3</span>
              <div>
                <p className="ov-steps__title">Get monitored</p>
                <p className="ov-steps__text">We check uptime and SSL every five minutes and alert you by email.</p>
              </div>
            </li>
          </ol>
        </Card>
      ) : (
        <div className="ov-grid">
          {/* MONITORING STATUS */}
          <Card className="ov-grid__status" title="Monitoring status" subtitle="Each website's latest check result">
            {loading ? (
              <Skeleton rounded="md" className="ov-chart-skeleton" />
            ) : (
              <div className="ov-status">
                <DonutChart
                  segments={segments}
                  size={164}
                  centerLabel={counts.total}
                  centerCaption={counts.total === 1 ? "website" : "websites"}
                  ariaLabel={`Website status: ${segments.map((s) => `${s.value} ${s.label.toLowerCase()}`).join(", ")}.`}
                />
              </div>
            )}
          </Card>

          {/* NEEDS ATTENTION */}
          <Card
            className="ov-grid__attention"
            title="Needs attention"
            subtitle={checksLoading ? "Checking latest results…" : "The most serious problem for each website"}
            actions={!loading && attention.length > 0 && <Badge tone={attention[0].issue.tone === "danger" ? "danger" : "warning"}>{attention.length}</Badge>}
          >
            {loading && (
              <div className="ov-list" aria-busy="true">
                {[0, 1, 2].map((key) => (
                  <Skeleton key={key} rounded="md" className="ov-row-skeleton" />
                ))}
              </div>
            )}

            {!loading && attention.length === 0 && (
              <EmptyState
                compact
                icon={CheckCircle2}
                title="Nothing needs your attention"
                description="All verified websites are online with monitoring on and no SSL problems."
              />
            )}

            {!loading && attention.length > 0 && (
              <>
                <ul className="ov-list">
                  {attention.slice(0, ATTENTION_LIMIT).map(({ website, issue }) => (
                    <li key={website._id}>
                      <Link to={issue.to} className="ov-row">
                        <IconChip icon={issue.icon} tone={issue.tone === "neutral" ? "lavender" : issue.tone} shape="rounded" />
                        <div className="ov-row__body">
                          <p className="ov-row__title">{website.name || website.url}</p>
                          <p className="ov-row__meta">{issue.description}</p>
                        </div>
                        <StatusPill tone={issue.tone} label={issue.label} size="sm" className="ov-row__pill" />
                        <ChevronRight className="ov-row__chevron" aria-hidden="true" />
                      </Link>
                    </li>
                  ))}
                </ul>
                {attention.length > ATTENTION_LIMIT && (
                  <Button as={Link} to="/websites" variant="ghost" size="sm" iconRight={ArrowRight} className="ov-more">
                    {plural(attention.length - ATTENTION_LIMIT, "more website")} on the Websites page
                  </Button>
                )}
              </>
            )}
          </Card>

          {/* RECENT ALERTS */}
          <Card
            className="ov-grid__alerts"
            title="Recent alerts"
            actions={
              <Button as={Link} to="/alerts" variant="ghost" size="sm">
                View all
              </Button>
            }
          >
            {alertsLoading && (
              <div className="ov-list" aria-busy="true">
                {[0, 1, 2].map((key) => (
                  <Skeleton key={key} rounded="md" className="ov-row-skeleton" />
                ))}
              </div>
            )}

            {alerts.status === "error" && (
              <EmptyState
                compact
                icon={TriangleAlert}
                title="We couldn't load alerts"
                description={alerts.error}
                action={
                  <Button variant="secondary" size="sm" onClick={retryAlerts}>
                    Try again
                  </Button>
                }
              />
            )}

            {alerts.status === "ready" && alerts.records.length === 0 && (
              <EmptyState
                compact
                icon={Bell}
                title="No alerts yet"
                description="Downtime, recovery and SSL warnings will appear here."
              />
            )}

            {alerts.status === "ready" && alerts.records.length > 0 && (
              <ul className="ov-list">
                {alerts.records.map((alert) => {
                  const meta = ALERT_TYPE_META[alert.type] || { icon: Bell, tone: "lavender", label: "Alert" };
                  return (
                    <li key={alert._id} className="ov-alert">
                      <IconChip icon={meta.icon} tone={meta.tone} shape="rounded" />
                      <div className="ov-row__body">
                        <p className="ov-row__title">{alert.title || meta.label}</p>
                        <p className="ov-row__meta">
                          {alert.website?.name || alert.website?.url || "Deleted website"} · {formatTimeAgo(alert.createdAt)}
                        </p>
                      </div>
                      {alert.status === "failed" && (
                        <Badge tone="danger" className="ov-alert__badge">
                          Email failed
                        </Badge>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          {/* QUICK ACTIONS */}
          <Card className="ov-grid__actions" title="Quick actions">
            <ul className="ov-actions">
              <li>
                <Link to="/websites" className="ov-action">
                  <IconChip icon={Globe} tone="violet" shape="rounded" />
                  <span className="ov-action__label">Add or manage websites</span>
                  <ChevronRight className="ov-row__chevron" aria-hidden="true" />
                </Link>
              </li>
              <li>
                <Link to="/analytics" className="ov-action">
                  <IconChip icon={BarChart3} tone="blue" shape="rounded" />
                  <span className="ov-action__label">View uptime analytics</span>
                  <ChevronRight className="ov-row__chevron" aria-hidden="true" />
                </Link>
              </li>
              <li>
                <Link to="/alerts" className="ov-action">
                  <IconChip icon={Bell} tone="cyan" shape="rounded" />
                  <span className="ov-action__label">Review alert history</span>
                  <ChevronRight className="ov-row__chevron" aria-hidden="true" />
                </Link>
              </li>
              <li>
                <div className="ov-action is-disabled" aria-disabled="true">
                  <IconChip icon={FileCheck2} tone="lavender" shape="rounded" />
                  <span className="ov-action__label">Monitor contact forms</span>
                  <Badge>Soon</Badge>
                </div>
              </li>
            </ul>
          </Card>
        </div>
      )}
    </div>
  );
}

export default Dashboard;
