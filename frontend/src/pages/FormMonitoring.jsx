import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { ArrowRight, FileCheck2, Globe, RefreshCw } from "lucide-react";

import Button from "../components/design/Button";
import Card from "../components/design/Card";
import { EmptyState, Skeleton, StatusPill } from "../components/design/Feedback";
import { getFormStatusMeta, intervalLabel } from "../components/forms/formStatus";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { apiRequest } from "../lib/api";
import { formatTimeAgo } from "../lib/format";
import "../components/forms/contact-forms.css";

// ==========================================
// FORM MONITORING (/forms)
// ==========================================
// Every contact form monitored in the active workspace, worst first.
//   GET /contact-form-monitors/organization/:orgId
// Forms are added, tested and changed on each website's details page.

const SEVERITY = { danger: 0, warning: 1, info: 2, neutral: 3, success: 4 };

function FormMonitoring() {
  useDocumentTitle("Form monitoring");
  const { organization } = useOutletContext();
  const organizationId = organization?._id;
  const [state, setState] = useState({ status: "loading", monitors: [], error: "" });

  const load = useCallback(async () => {
    if (!organizationId) return;
    try {
      const data = await apiRequest(`/contact-form-monitors/organization/${organizationId}`);
      setState({ status: "ready", monitors: data.monitors || [], error: "" });
    } catch (error) {
      setState({ status: "error", monitors: [], error: error.message });
    }
  }, [organizationId]);

  useEffect(() => {
    load();
  }, [load]);

  const rows = useMemo(
    () =>
      state.monitors
        .map((monitor) => ({ monitor, meta: getFormStatusMeta(monitor) }))
        .sort((a, b) => (SEVERITY[a.meta.tone] ?? 9) - (SEVERITY[b.meta.tone] ?? 9)),
    [state.monitors],
  );

  const counts = useMemo(() => {
    const result = { total: rows.length, working: 0, failing: 0, other: 0 };
    for (const { meta } of rows) {
      if (meta.tone === "success") result.working += 1;
      else if (meta.tone === "danger") result.failing += 1;
      else result.other += 1;
    }
    return result;
  }, [rows]);

  return (
    <div className="cf-page">
      <Card
        title="Contact forms"
        subtitle="Every form LeadLeak tests in this workspace. Add or change forms on a website's page."
        actions={<Button variant="ghost" size="sm" icon={RefreshCw} onClick={load} aria-label="Refresh" />}
      >
        {state.status === "loading" && <Skeleton rounded="md" className="cf-skeleton" />}

        {state.status === "error" && (
          <EmptyState
            compact
            icon={FileCheck2}
            title="We couldn't load your forms"
            description={state.error}
            action={
              <Button variant="secondary" size="sm" onClick={load}>
                Try again
              </Button>
            }
          />
        )}

        {state.status === "ready" && rows.length === 0 && (
          <EmptyState
            icon={FileCheck2}
            title="No contact forms monitored yet"
            description="Open a verified website and add its contact page. LeadLeak will send a test message and alert you if enquiries stop getting through."
            action={
              <Button as={Link} to="/websites" icon={Globe}>
                Go to websites
              </Button>
            }
          />
        )}

        {rows.length > 0 && (
          <>
            <dl className="cf-summary">
              <div>
                <dt>Forms</dt>
                <dd>{counts.total}</dd>
              </div>
              <div>
                <dt>Working</dt>
                <dd className="is-success">{counts.working}</dd>
              </div>
              <div>
                <dt>Not working</dt>
                <dd className={counts.failing ? "is-danger" : undefined}>{counts.failing}</dd>
              </div>
              <div>
                <dt>Other</dt>
                <dd>{counts.other}</dd>
              </div>
            </dl>

            <ul className="cf-list">
              {rows.map(({ monitor, meta }) => (
                <li key={monitor._id} className="cf-item">
                  <div className="cf-item__main">
                    <div className="cf-item__text">
                      <p className="cf-item__name">
                        {monitor.name}
                        <StatusPill size="sm" tone={meta.tone} label={meta.label} pulse={meta.pulse} />
                      </p>
                      <p className="cf-item__meta">
                        {monitor.website?.name || monitor.website?.url || "Website"}
                        {" · "}
                        {monitor.lastCheckedAt ? `tested ${formatTimeAgo(monitor.lastCheckedAt)}` : "never tested"}
                        {" · "}
                        {monitor.isMonitoringEnabled ? intervalLabel(monitor.checkIntervalHours) : "automatic tests off"}
                      </p>
                      {monitor.lastStatus !== "working" && monitor.lastError && (
                        <p className={`cf-item__error${monitor.lastStatus === "blocked" ? " is-warning" : ""}`}>{monitor.lastError}</p>
                      )}
                    </div>
                    {monitor.website?._id && (
                      <Button
                        as={Link}
                        to={`/websites/${monitor.website._id}`}
                        variant="secondary"
                        size="sm"
                        iconRight={ArrowRight}
                      >
                        Open
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>
    </div>
  );
}

export default FormMonitoring;
