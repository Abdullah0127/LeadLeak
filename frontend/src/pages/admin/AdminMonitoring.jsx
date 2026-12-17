import { Link } from "react-router-dom";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Database,
  FileWarning,
  Globe,
  MailWarning,
  RefreshCw,
  Server,
  XCircle,
} from "lucide-react";

import Button from "../../components/design/Button";
import Card from "../../components/design/Card";
import StatCard from "../../components/design/StatCard";
import { EmptyState, StatusPill } from "../../components/design/Feedback";
import { Cell, ErrorNote, Facts, TableSkeleton } from "../../components/admin/adminUi";
import { useAdminData } from "../../components/admin/adminMeta";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";
import { formatDateTime, formatNumber, formatTimeAgo } from "../../lib/format";

// ==========================================
// ADMIN: MONITORING HEALTH (/admin/monitoring)
// ==========================================
// Is the scheduler keeping up? What is failing right now? Is the server
// configured? "Overdue" items are more than 10 minutes past their check
// time, which means the workers are behind or not running.

const formatUptime = (seconds) => {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (days) return `${days} d ${hours} h`;
  if (hours) return `${hours} h ${minutes} min`;
  return `${minutes} min`;
};

function Check({ ok, children }) {
  return (
    <span className={ok ? "adm-check is-ok" : "adm-check is-off"}>
      {ok ? <CheckCircle2 aria-hidden="true" /> : <XCircle aria-hidden="true" />}
      {children}
    </span>
  );
}

function AdminMonitoring() {
  useDocumentTitle("Monitoring · Admin");
  const { data, error, loading, reload } = useAdminData("/admin/monitoring");

  if (!data) {
    return (
      <div className="adm-page">
        <ErrorNote message={error} onRetry={reload} />
        {!error && <TableSkeleton rows={8} />}
      </div>
    );
  }

  const { websites, forms, alerts, system } = data;
  const behind = websites.overdue + forms.overdue;
  const lastCheck = [websites.lastCheckAt, forms.lastCheckAt].filter(Boolean).sort().at(-1);
  const schedulerHealthy = behind === 0;

  return (
    <div className="adm-page">
      <div className="adm-toolbar adm-toolbar--end">
        <span className="adm-muted">Updated {formatTimeAgo(data.generatedAt)}</span>
        <Button variant="ghost" size="sm" icon={RefreshCw} loading={loading} onClick={reload}>
          Refresh
        </Button>
      </div>

      <div className={schedulerHealthy ? "adm-health is-ok" : "adm-health is-warning"} role="status">
        {schedulerHealthy ? <CheckCircle2 aria-hidden="true" /> : <AlertTriangle aria-hidden="true" />}
        <div>
          <p className="adm-health__title">
            {schedulerHealthy ? "Monitoring is keeping up" : `${formatNumber(behind)} ${behind === 1 ? "check is" : "checks are"} overdue`}
          </p>
          <p className="adm-health__text">
            {schedulerHealthy
              ? `Every website and form is being checked on time.${lastCheck ? ` Last check ${formatTimeAgo(lastCheck)}.` : ""}`
              : "Some items are more than 10 minutes late. The monitoring worker may be stopped or overloaded; check the server or add worker processes."}
          </p>
        </div>
      </div>

      <div className="adm-stats">
        <StatCard icon={Globe} tone="blue" label="Websites monitored" value={websites.monitored} footnote={`${formatNumber(websites.checksLastHour)} checks in the last hour`} />
        <StatCard icon={AlertTriangle} tone={websites.down ? "pink" : "cyan"} label="Websites down" value={websites.down} footnote={websites.overdue ? `${formatNumber(websites.overdue)} overdue` : "None overdue"} />
        <StatCard icon={FileWarning} tone={forms.failing ? "pink" : "cyan"} label="Forms failing" value={forms.failing} footnote={`of ${formatNumber(forms.active)} · ${formatNumber(forms.checksLastHour)} tests last hour`} />
        <StatCard icon={MailWarning} tone={alerts.failed ? "pink" : "lavender"} label="Alert emails failed" value={alerts.failed} footnote={`${formatNumber(alerts.queued)} waiting to send`} />
      </div>

      <div className="adm-grid adm-grid--2">
        <Card title="Websites down now" subtitle="Confirmed down after repeated failed checks">
          {data.downWebsites.length === 0 ? (
            <EmptyState compact icon={CheckCircle2} title="Everything is up" />
          ) : (
            <ul className="adm-list">
              {data.downWebsites.map((website) => (
                <li key={website._id} className="adm-list__item">
                  <Cell
                    primary={website.name || website.url}
                    secondary={
                      website.organization ? (
                        <Link className="adm-link adm-link--muted" to={`/admin/workspaces/${website.organization._id}`}>
                          {website.organization.name}
                        </Link>
                      ) : (
                        website.url
                      )
                    }
                  />
                  <span className="adm-list__meta">
                    <StatusPill size="sm" tone="danger" label={`${website.consecutiveFailures} failed`} />
                    <span className="adm-muted">{formatTimeAgo(website.lastCheckedAt)}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Forms failing now" subtitle="Contact forms whose test submissions fail">
          {data.failingForms.length === 0 ? (
            <EmptyState compact icon={CheckCircle2} title="All forms work" />
          ) : (
            <ul className="adm-list">
              {data.failingForms.map((form) => (
                <li key={form._id} className="adm-list__item">
                  <Cell
                    primary={form.name}
                    secondary={
                      <>
                        {form.organization && (
                          <Link className="adm-link adm-link--muted" to={`/admin/workspaces/${form.organization._id}`}>
                            {form.organization.name}
                          </Link>
                        )}
                        {form.lastError && ` · ${form.lastError}`}
                      </>
                    }
                  />
                  <span className="adm-muted">{formatTimeAgo(form.lastCheckedAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card title="Server" subtitle="The API process that answered this page">
        <div className="adm-system">
          <Facts
            items={[
              [
                "Database",
                <span key="db" className="adm-inline-ok">
                  <Database aria-hidden="true" /> {system.database === "connected" ? "Connected" : "Disconnected"}
                </span>,
              ],
              [
                "Scheduler here",
                <span key="sched" className="adm-inline-ok">
                  <Clock aria-hidden="true" /> {system.schedulerInThisProcess ? "Running in this process" : "Separate worker"}
                </span>,
              ],
              [
                "Uptime",
                <span key="up" className="adm-inline-ok">
                  <Server aria-hidden="true" /> {formatUptime(system.uptimeSeconds)}
                </span>,
              ],
              ["Memory", `${system.memoryMb} MB`],
              ["Node.js", system.nodeVersion],
              ["Environment", system.environment],
              ["Checked at", formatDateTime(data.generatedAt)],
            ]}
          />
          <div className="adm-integrations">
            <p className="adm-integrations__title">Integrations</p>
            <Check ok={system.integrations.email}>Email (SMTP)</Check>
            <Check ok={system.integrations.stripe}>Card payments (Stripe)</Check>
            <Check ok={system.integrations.manualPayments.includes("bank_transfer")}>Bank transfer details</Check>
            <Check ok={system.integrations.manualPayments.includes("easypaisa")}>EasyPaisa details</Check>
            <Check ok={system.integrations.platformAdmins > 0}>
              {system.integrations.platformAdmins} platform admin{system.integrations.platformAdmins === 1 ? "" : "s"}
            </Check>
          </div>
        </div>
      </Card>
    </div>
  );
}

export default AdminMonitoring;
