import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";

import { apiRequest } from "../../lib/api";

// ==========================================
// ADMIN PANEL: DATA HOOKS AND LABELS
// ==========================================

// Loads an admin API path, cancelling stale requests when it changes.
// The previous data stays visible while the next page loads.
// Returns { data, error, loading, reload }.
export function useAdminData(path) {
  const [version, setVersion] = useState(0);
  const key = `${version}:${path}`;
  const [state, setState] = useState({ key: null, data: null, error: "" });

  useEffect(() => {
    if (!path) return undefined;
    const controller = new AbortController();
    apiRequest(path, { signal: controller.signal })
      .then((data) => setState({ key, data, error: "" }))
      .catch((error) => {
        if (error.name !== "AbortError") setState((previous) => ({ key, data: previous.data, error: error.message }));
      });
    return () => controller.abort();
  }, [path, key]);

  const reload = useCallback(() => setVersion((value) => value + 1), []);

  return {
    data: state.data,
    error: state.key === key ? state.error : "",
    loading: state.key !== key,
    reload,
  };
}

// List filters kept in the URL (?q=&status=&page=), so the back button
// and shared links keep them.
export const useQueryState = () => {
  const [params, setParams] = useSearchParams();
  const update = (changes) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value === "" || value === null || value === undefined || (key === "page" && Number(value) === 1)) next.delete(key);
      else next.set(key, String(value));
    }
    // Any filter change starts from the first page.
    if (!("page" in changes)) next.delete("page");
    setParams(next, { replace: !("page" in changes) });
  };
  return [params, update];
};

export const PLAN_NAME = { starter: "Starter", pro: "Pro", agency: "Agency" };

export const AUDIT_LABEL = {
  "user.suspend": "Suspended user",
  "user.unsuspend": "Lifted user suspension",
  "user.verify_email": "Confirmed email",
  "user.password_reset_sent": "Sent password reset",
  "workspace.suspend": "Suspended workspace",
  "workspace.unsuspend": "Lifted workspace suspension",
  "workspace.extend_trial": "Extended trial",
  "workspace.grant_plan": "Gave plan",
  "payment.approve": "Approved payment",
  "payment.reject": "Rejected payment",
};

export const auditTone = (action) => {
  if (/suspend$/.test(action) && !/unsuspend/.test(action)) return "danger";
  if (action === "payment.reject") return "warning";
  if (action === "payment.approve" || action.includes("grant") || action.includes("trial")) return "success";
  return "info";
};

// "Gave plan · Agency, 3 months until 2027-03-17"
export const describeAuditDetails = (entry) => {
  const details = entry.details || {};
  const parts = [];
  if (details.plan) parts.push(PLAN_NAME[details.plan] || details.plan);
  if (details.months) parts.push(`${details.months} month${details.months === 1 ? "" : "s"}`);
  if (details.days) parts.push(`${details.days} day${details.days === 1 ? "" : "s"}`);
  if (details.until) parts.push(`until ${details.until}`);
  return parts.join(", ");
};

export const targetLink = (entry) => {
  if (entry.targetType === "user") return `/admin/users/${entry.targetId}`;
  if (entry.targetType === "workspace") return `/admin/workspaces/${entry.targetId}`;
  if (entry.organization) return `/admin/workspaces/${entry.organization}`;
  return null;
};
