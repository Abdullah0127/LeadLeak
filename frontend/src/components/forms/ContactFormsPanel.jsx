import { useCallback, useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FileText,
  MailCheck,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";

import Button from "../design/Button";
import Card from "../design/Card";
import ConfirmDialog from "../design/ConfirmDialog";
import Switch from "../design/Switch";
import { Badge, EmptyState, Skeleton, StatusPill } from "../design/Feedback";
import { useToast } from "../../context/ToastContext";
import { apiRequest } from "../../lib/api";
import { formatDateTime, formatMs, formatTimeAgo } from "../../lib/format";
import ContactFormModal from "./ContactFormModal";
import { CHECK_RESULT_META, getFormStatusMeta, intervalLabel } from "./formStatus";
import "./contact-forms.css";

// ==========================================
// CONTACT FORMS PANEL (Website details page)
// ==========================================
//   GET    /contact-form-monitors/organization/:orgId?website=:id  list
//   GET    /contact-form-monitors/:orgId/:monitorId                poll while testing
//   GET    /contact-form-monitors/:orgId/:monitorId/history        recent tests
//   POST   /contact-form-monitors/:orgId/:monitorId/test           Test now (202)
//   PATCH  /contact-form-monitors/:orgId/:monitorId                switch / edit
//   DELETE /contact-form-monitors/:orgId/:monitorId                delete

const POLL_MS = 2500;
const POLL_TIMEOUT_MS = 150000;
const HISTORY_LIMIT = 10;

function FormHistory({ organizationId, monitor, refreshKey }) {
  const [state, setState] = useState({ status: "loading", checks: [], error: "" });

  useEffect(() => {
    const controller = new AbortController();
    apiRequest(`/contact-form-monitors/${organizationId}/${monitor._id}/history?limit=${HISTORY_LIMIT}`, {
      signal: controller.signal,
    })
      .then((data) => setState({ status: "ready", checks: data.checks || [], error: "" }))
      .catch((error) => {
        if (error.name !== "AbortError") setState({ status: "error", checks: [], error: error.message });
      });
    return () => controller.abort();
  }, [organizationId, monitor._id, refreshKey]);

  if (state.status === "loading") return <Skeleton rounded="md" className="cf-skeleton" />;
  if (state.status === "error") return <p className="ui-field__error">{state.error}</p>;
  if (state.checks.length === 0) {
    return <p className="cf-muted">No tests yet. Use “Test now” to run the first one.</p>;
  }

  return (
    <div className="wd-table-wrap">
      <table className="wd-table">
        <thead>
          <tr>
            <th scope="col">Tested</th>
            <th scope="col">Result</th>
            <th scope="col">How</th>
            <th scope="col">Time</th>
            <th scope="col">Details</th>
          </tr>
        </thead>
        <tbody>
          {state.checks.map((check) => {
            const meta = CHECK_RESULT_META[check.status] || CHECK_RESULT_META.failed;
            const detail = check.status === "working" ? check.successMessage || "Confirmed" : check.error;
            return (
              <tr key={check._id}>
                <td className="wd-table__time">{formatDateTime(check.testedAt)}</td>
                <td>
                  <StatusPill size="sm" tone={meta.tone} label={meta.label} />
                </td>
                <td>{check.trigger === "scheduled" ? "Automatic" : "Manual"}</td>
                <td className="wd-table__num">{formatMs(check.responseTime)}</td>
                <td className="wd-table__detail" title={detail || undefined}>
                  {detail || "—"}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function ContactFormsPanel({ website, organization, verified }) {
  const toast = useToast();
  const organizationId = organization?._id;
  const canManage = ["owner", "admin"].includes(organization?.role);

  const [state, setState] = useState({ status: "loading", monitors: [], error: "" });
  const [modal, setModal] = useState({ open: false, monitor: null });
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState({}); // monitorId -> "test" | "switch" | "delete"
  const [expanded, setExpanded] = useState(null);
  const [historyKeys, setHistoryKeys] = useState({});
  const pollers = useRef(new Map());

  const replaceMonitor = useCallback((monitor) => {
    setState((current) => ({
      ...current,
      monitors: current.monitors.map((item) => (item._id === monitor._id ? { ...item, ...monitor } : item)),
    }));
  }, []);

  const load = useCallback(async () => {
    if (!organizationId) return;
    try {
      const data = await apiRequest(
        `/contact-form-monitors/organization/${organizationId}?website=${website._id}`,
      );
      setState({ status: "ready", monitors: data.monitors || [], error: "" });
    } catch (error) {
      setState({ status: "error", monitors: [], error: error.message });
    }
  }, [organizationId, website._id]);

  useEffect(() => {
    load();
  }, [load]);

  // Stop all polling when leaving the page.
  useEffect(() => {
    const active = pollers.current;
    return () => {
      for (const timer of active.values()) clearTimeout(timer);
      active.clear();
    };
  }, []);

  const pollUntilDone = useCallback(
    (monitorId, startedAt = Date.now()) => {
      const tick = async () => {
        try {
          const data = await apiRequest(`/contact-form-monitors/${organizationId}/${monitorId}`);
          const monitor = data.monitor;
          replaceMonitor(monitor);

          if (!monitor.manualTestStartedAt) {
            pollers.current.delete(monitorId);
            setBusy((current) => ({ ...current, [monitorId]: undefined }));
            setHistoryKeys((current) => ({ ...current, [monitorId]: (current[monitorId] || 0) + 1 }));

            if (monitor.lastStatus === "working") {
              toast.success("The form works", { description: `${monitor.name} accepted the test message.` });
            } else if (monitor.lastStatus === "blocked") {
              toast.info("This form can't be tested automatically", { description: monitor.lastError || undefined });
            } else {
              toast.error("The form test failed", { description: monitor.lastError || undefined });
            }
            return;
          }
        } catch {
          // Try again on the next tick.
        }

        if (Date.now() - startedAt > POLL_TIMEOUT_MS) {
          pollers.current.delete(monitorId);
          setBusy((current) => ({ ...current, [monitorId]: undefined }));
          toast.info("The test is taking longer than usual", { description: "Refresh the page in a minute to see the result." });
          return;
        }

        pollers.current.set(monitorId, setTimeout(tick, POLL_MS));
      };

      pollers.current.set(monitorId, setTimeout(tick, POLL_MS));
    },
    [organizationId, replaceMonitor, toast],
  );

  // Resume polling for tests that were already running when the page loaded.
  useEffect(() => {
    for (const monitor of state.monitors) {
      if (monitor.manualTestStartedAt && !pollers.current.has(monitor._id)) {
        setBusy((current) => ({ ...current, [monitor._id]: "test" }));
        pollUntilDone(monitor._id);
      }
    }
  }, [state.monitors, pollUntilDone]);

  const testNow = async (monitor) => {
    setBusy((current) => ({ ...current, [monitor._id]: "test" }));
    try {
      const data = await apiRequest(`/contact-form-monitors/${organizationId}/${monitor._id}/test`, {
        method: "POST",
      });
      replaceMonitor({ ...data.monitor, manualTestStartedAt: data.monitor?.manualTestStartedAt || new Date().toISOString() });
      setExpanded(monitor._id);
      pollUntilDone(monitor._id);
    } catch (error) {
      setBusy((current) => ({ ...current, [monitor._id]: undefined }));
      if (error.data?.code === "TEST_IN_PROGRESS") {
        pollUntilDone(monitor._id);
        setBusy((current) => ({ ...current, [monitor._id]: "test" }));
        return;
      }
      toast.error("Couldn't start the test", { description: error.message });
    }
  };

  const toggleMonitoring = async (monitor, enabled) => {
    setBusy((current) => ({ ...current, [monitor._id]: "switch" }));
    try {
      const data = await apiRequest(`/contact-form-monitors/${organizationId}/${monitor._id}`, {
        method: "PATCH",
        body: { isMonitoringEnabled: enabled },
      });
      replaceMonitor(data.monitor);
      toast.success(enabled ? "Automatic tests turned on" : "Automatic tests turned off");
    } catch (error) {
      toast.error("Couldn't update the form", { description: error.message });
    } finally {
      setBusy((current) => ({ ...current, [monitor._id]: undefined }));
    }
  };

  const handleDelete = async () => {
    const monitor = deleting;
    setBusy((current) => ({ ...current, [monitor._id]: "delete" }));
    try {
      await apiRequest(`/contact-form-monitors/${organizationId}/${monitor._id}`, { method: "DELETE" });
      setState((current) => ({ ...current, monitors: current.monitors.filter((item) => item._id !== monitor._id) }));
      toast.success("Form removed", { description: `${monitor.name} is no longer tested.` });
      setDeleting(null);
    } catch (error) {
      toast.error("Couldn't remove the form", { description: error.message });
    } finally {
      setBusy((current) => ({ ...current, [monitor._id]: undefined }));
    }
  };

  const handleSaved = (monitor, { created }) => {
    setModal({ open: false, monitor: null });
    if (created) {
      setState((current) => ({ ...current, monitors: [monitor, ...current.monitors] }));
      toast.success("Form added", {
        description: monitor.isMonitoringEnabled
          ? "The first automatic test runs within a few minutes."
          : "Use Test now to check it.",
      });
    } else {
      replaceMonitor(monitor);
      toast.success("Form updated");
    }
  };

  const addButton = canManage && verified && (
    <Button size="sm" icon={Plus} onClick={() => setModal({ open: true, monitor: null })}>
      Add form
    </Button>
  );

  return (
    <Card
      className="cf-panel"
      title="Contact forms"
      subtitle="LeadLeak sends a test message through your forms and alerts you when one stops working."
      actions={
        <div className="cf-panel__actions">
          <Button variant="ghost" size="sm" icon={RefreshCw} onClick={load} aria-label="Refresh contact forms" />
          {addButton}
        </div>
      }
    >
      {state.status === "loading" && <Skeleton rounded="md" className="cf-skeleton" />}

      {state.status === "error" && (
        <EmptyState
          compact
          icon={FileText}
          title="We couldn't load contact forms"
          description={state.error}
          action={
            <Button variant="secondary" size="sm" onClick={load}>
              Try again
            </Button>
          }
        />
      )}

      {state.status === "ready" && state.monitors.length === 0 && (
        <EmptyState
          compact
          icon={MailCheck}
          title="No contact forms monitored yet"
          description={
            verified
              ? "Add your contact page and LeadLeak will check that enquiries really get through."
              : "Verify ownership of this website first, then add its contact forms."
          }
          action={addButton || undefined}
        />
      )}

      {state.monitors.length > 0 && (
        <ul className="cf-list">
          {state.monitors.map((monitor) => {
            const meta = getFormStatusMeta(monitor);
            const working = busy[monitor._id];
            const isOpen = expanded === monitor._id;

            return (
              <li key={monitor._id} className="cf-item">
                <div className="cf-item__main">
                  <div className="cf-item__text">
                    <p className="cf-item__name">
                      {monitor.name}
                      <StatusPill size="sm" tone={meta.tone} label={meta.label} pulse={meta.pulse} />
                    </p>
                    <a className="cf-item__url" href={monitor.formUrl} target="_blank" rel="noopener noreferrer">
                      {monitor.formUrl}
                      <ExternalLink aria-hidden="true" />
                    </a>
                    <p className="cf-item__meta">
                      {monitor.lastCheckedAt ? `Last tested ${formatTimeAgo(monitor.lastCheckedAt)}` : "Never tested"}
                      {monitor.lastResponseTime && monitor.lastStatus === "working"
                        ? ` · confirmed in ${formatMs(monitor.lastResponseTime)}`
                        : ""}
                      {" · "}
                      {monitor.isMonitoringEnabled ? intervalLabel(monitor.checkIntervalHours) : "Automatic tests off"}
                    </p>
                    {monitor.lastStatus !== "working" && monitor.lastError && !monitor.manualTestStartedAt && (
                      <p className={`cf-item__error${monitor.lastStatus === "blocked" ? " is-warning" : ""}`}>{monitor.lastError}</p>
                    )}
                  </div>

                  <div className="cf-item__controls">
                    {canManage && (
                      <Switch
                        checked={Boolean(monitor.isMonitoringEnabled)}
                        onChange={(value) => toggleMonitoring(monitor, value)}
                        disabled={Boolean(working) || !verified}
                        label="Automatic"
                      />
                    )}
                    <div className="cf-item__buttons">
                      {canManage && (
                        <Button
                          variant="secondary"
                          size="sm"
                          icon={Play}
                          loading={working === "test"}
                          disabled={Boolean(working) || !verified}
                          onClick={() => testNow(monitor)}
                        >
                          {working === "test" ? "Testing…" : "Test now"}
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        icon={isOpen ? ChevronUp : ChevronDown}
                        aria-expanded={isOpen}
                        onClick={() => setExpanded(isOpen ? null : monitor._id)}
                      >
                        History
                      </Button>
                      {canManage && (
                        <>
                          <Button
                            variant="ghost"
                            size="sm"
                            icon={Pencil}
                            aria-label={`Edit ${monitor.name}`}
                            disabled={Boolean(working)}
                            onClick={() => setModal({ open: true, monitor })}
                          />
                          <Button
                            variant="ghost"
                            size="sm"
                            icon={Trash2}
                            aria-label={`Remove ${monitor.name}`}
                            disabled={Boolean(working)}
                            onClick={() => setDeleting(monitor)}
                          />
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {isOpen && (
                  <div className="cf-item__history">
                    <FormHistory
                      organizationId={organizationId}
                      monitor={monitor}
                      refreshKey={historyKeys[monitor._id] || 0}
                    />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {!canManage && state.monitors.length > 0 && (
        <p className="cf-muted">
          <Badge>View only</Badge> Workspace owners and admins can add, test and change forms.
        </p>
      )}

      {modal.open && (
        <ContactFormModal
          open={modal.open}
          monitor={modal.monitor}
          website={website}
          organizationId={organizationId}
          onClose={() => setModal({ open: false, monitor: null })}
          onSaved={handleSaved}
        />
      )}

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={handleDelete}
        loading={deleting ? busy[deleting._id] === "delete" : false}
        icon={Trash2}
        title={`Remove ${deleting?.name || "this form"}?`}
        description="LeadLeak stops testing this form. Its past test results are kept."
        confirmLabel="Remove form"
      />
    </Card>
  );
}

export default ContactFormsPanel;
