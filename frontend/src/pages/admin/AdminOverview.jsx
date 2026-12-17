import { Link } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  Building2,
  CreditCard,
  FileWarning,
  Globe,
  Hourglass,
  RefreshCw,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";

import Button from "../../components/design/Button";
import Card from "../../components/design/Card";
import StatCard from "../../components/design/StatCard";
import { EmptyState, StatusPill } from "../../components/design/Feedback";
import AreaChart from "../../components/charts/AreaChart";
import DonutChart from "../../components/charts/DonutChart";
import AuditList from "../../components/admin/AuditList";
import { Cell, ErrorNote, TableSkeleton } from "../../components/admin/adminUi";
import { PLAN_NAME, useAdminData } from "../../components/admin/adminMeta";
import { formatPkr, formatUsd } from "../../components/billing/billingMeta";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";
import { formatDate, formatNumber, formatTimeAgo } from "../../lib/format";

// ==========================================
// ADMIN OVERVIEW (/admin)
// ==========================================

const PLAN_COLORS = { starter: "#91b9e7", pro: "#9d90e6", agency: "#7fcad8" };

const shortDay = (date) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" });

const growth = (current, previous) => {
  if (!previous) return null;
  const change = ((current - previous) / previous) * 100;
  return {
    direction: change < 0 ? "down" : "up",
    value: `${Math.abs(change).toFixed(0)}%`,
    label: "vs last month",
    positive: change >= 0,
  };
};

function AdminOverview() {
  useDocumentTitle("Admin overview");
  const { data, error, loading, reload } = useAdminData("/admin/overview");

  if (!data) {
    return (
      <div className="adm-page">
        <ErrorNote message={error} onRetry={reload} />
        {!error && <TableSkeleton rows={8} />}
      </div>
    );
  }

  const { users, workspaces, monitoring, billing } = data;
  const planSegments = Object.entries(billing.plans).map(([plan, counts]) => ({
    label: PLAN_NAME[plan],
    value: counts.total,
    color: PLAN_COLORS[plan],
  }));
  const signupsThisMonth = data.signups.reduce((sum, day) => sum + day.count, 0);

  return (
    <div className="adm-page">
      <div className="adm-toolbar adm-toolbar--end">
        <span className="adm-muted">Updated {formatTimeAgo(data.generatedAt)}</span>
        <Button variant="ghost" size="sm" icon={RefreshCw} loading={loading} onClick={reload}>
          Refresh
        </Button>
      </div>

      {billing.pendingPayments > 0 && (
        <Link to="/admin/payments" className="adm-callout">
          <CreditCard aria-hidden="true" />
          <span>
            <strong>{billing.pendingPayments} payment{billing.pendingPayments === 1 ? "" : "s"}</strong> waiting for
            your review
          </span>
          <span className="adm-callout__cta">Review now →</span>
        </Link>
      )}

      <div className="adm-stats">
        <StatCard
          icon={Users}
          tone="violet"
          label="Users"
          value={users.total}
         
          footnote={`+${users.today} today · +${users.thisWeek} this week`}
        />
        <StatCard
          icon={Building2}
          tone="blue"
          label="Active workspaces"
          value={workspaces.active}
         
          footnote={workspaces.suspended ? `${workspaces.suspended} suspended` : "None suspended"}
        />
        <StatCard
          icon={Wallet}
          tone="cyan"
          label="Paying workspaces"
          value={billing.paid}
         
          footnote={`${formatNumber(billing.trialing)} on free trial`}
        />
        <StatCard
          icon={CreditCard}
          tone="pink"
          label="Revenue this month (PKR)"
          value={billing.revenueThisMonth.PKR}
          format={(value) => formatPkr(Math.round(value))}
          trend={growth(billing.revenueThisMonth.PKR, billing.revenueLastMonth.PKR)}
          footnote={billing.revenueThisMonth.USD ? `+ ${formatUsd(billing.revenueThisMonth.USD)} by card` : `${billing.revenueThisMonth.count} payments`}
        />
      </div>

      <div className="adm-grid adm-grid--2-1">
        <Card title="New sign-ups" subtitle={`${formatNumber(signupsThisMonth)} in the last 30 days`}>
          <AreaChart
            data={data.signups.map((day) => ({ label: shortDay(day.date), value: day.count }))}
            height={220}
            maxXLabels={6}
            yMax={Math.max(4, ...data.signups.map((day) => day.count))}
            ariaLabel={`Sign-ups per day for the last 30 days, ${signupsThisMonth} in total`}
          />
        </Card>

        <Card title="Paid plans" subtitle="Active paid workspaces by plan">
          {billing.paid > 0 ? (
            <DonutChart
              segments={planSegments}
              centerLabel={formatNumber(billing.paid)}
              centerCaption="paying"
              ariaLabel="Paying workspaces by plan"
            />
          ) : (
            <EmptyState compact icon={Wallet} title="No paying workspaces yet" />
          )}
          <dl className="adm-mini-facts">
            <div>
              <dt>Monthly revenue (est.)</dt>
              <dd>
                {formatPkr(billing.mrr.PKR)}
                {billing.mrr.USD > 0 && ` + ${formatUsd(billing.mrr.USD)}`}
              </dd>
            </div>
            <div>
              <dt>Last month</dt>
              <dd>{formatPkr(billing.revenueLastMonth.PKR)}</dd>
            </div>
          </dl>
        </Card>
      </div>

      <div className="adm-stats adm-stats--small">
        <StatCard compact tilt={false} icon={Globe} tone="blue" label="Websites monitored" value={monitoring.monitoredWebsites} footnote={`${formatNumber(monitoring.websites)} added in total`} />
        <StatCard compact tilt={false} icon={AlertTriangle} tone={monitoring.downWebsites ? "pink" : "cyan"} label="Websites down now" value={monitoring.downWebsites} />
        <StatCard compact tilt={false} icon={FileWarning} tone={monitoring.failingForms ? "pink" : "cyan"} label="Forms failing" value={monitoring.failingForms} footnote={`of ${formatNumber(monitoring.formMonitors)} forms`} />
        <StatCard compact tilt={false} icon={Hourglass} tone="lavender" label="Unconfirmed emails" value={users.unverified} footnote={users.suspended ? `${users.suspended} suspended users` : undefined} />
      </div>

      <div className="adm-grid adm-grid--2">
        <Card
          title="Newest users"
          actions={
            <Button as={Link} to="/admin/users" variant="ghost" size="sm" icon={UserPlus}>
              All users
            </Button>
          }
        >
          <ul className="adm-list">
            {data.recentUsers.map((user) => (
              <li key={user._id} className="adm-list__item">
                <Cell primary={user.name} secondary={user.email} to={`/admin/users/${user._id}`} />
                <span className="adm-list__meta">
                  {user.suspended && <StatusPill size="sm" tone="danger" label="Suspended" />}
                  {!user.emailVerified && <StatusPill size="sm" tone="warning" label="Unconfirmed" />}
                  <span className="adm-muted">{formatDate(user.createdAt)}</span>
                </span>
              </li>
            ))}
          </ul>
        </Card>

        <Card
          title="Recent admin actions"
          actions={
            <Button as={Link} to="/admin/audit" variant="ghost" size="sm" icon={Activity}>
              Audit log
            </Button>
          }
        >
          <AuditList entries={data.recentAudit} showTarget empty="Suspensions, plan changes and payment reviews appear here." />
        </Card>
      </div>
    </div>
  );
}

export default AdminOverview;
