import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import { apiRequest } from "../lib/api";
import { getReadAlertIds, saveReadAlertIds } from "../lib/preferences";
import { useWorkspace } from "./WorkspaceContext";

// ==========================================
// NOTIFICATION CONTEXT
// ==========================================
// Recent alerts for the active workspace (GET /alerts/organization/:id),
// refreshed every minute while the tab is visible.
//
// Read/unread is stored in THIS BROWSER ONLY: the backend has no read-state
// field yet. Clearing browser data marks everything unread again.

const NotificationContext = createContext(null);

const RECENT_LIMIT = 8;
const POLL_INTERVAL_MS = 60_000;

export function NotificationProvider({ children }) {
  const { user, activeWorkspace } = useWorkspace();
  const userId = user?._id || user?.id;
  const workspaceId = activeWorkspace?._id;
  const readKey = `${userId}:${workspaceId}`;

  // Results are tagged with the workspace they belong to, so switching
  // workspaces shows "loading" immediately instead of stale alerts.
  const [result, setResult] = useState({
    workspaceId: null,
    alerts: [],
    total: 0,
    error: "",
  });

  // Browser-stored read IDs, reloaded when the user or workspace changes.
  const [readState, setReadState] = useState(() => ({
    key: readKey,
    ids: getReadAlertIds(userId, workspaceId),
  }));
  if (readState.key !== readKey) {
    setReadState({ key: readKey, ids: getReadAlertIds(userId, workspaceId) });
  }

  const fetchAlerts = useCallback(
    async (signal) => {
      if (!workspaceId) return;
      try {
        const data = await apiRequest(
          `/alerts/organization/${workspaceId}?page=1&limit=${RECENT_LIMIT}`,
          { signal },
        );
        setResult({
          workspaceId,
          alerts: data.alerts?.records || [],
          total: data.alerts?.total || 0,
          error: "",
        });
      } catch (fetchError) {
        if (fetchError.name === "AbortError") return;
        setResult({
          workspaceId,
          alerts: [],
          total: 0,
          error: fetchError.message || "Unable to load alerts.",
        });
      }
    },
    [workspaceId],
  );

  useEffect(() => {
    if (!workspaceId) return undefined;

    const controller = new AbortController();
    // Data fetch: state is only set after the response arrives
    // (lint's set-state-in-effect warning here is a known false positive).
    fetchAlerts(controller.signal);

    const interval = setInterval(() => {
      if (document.visibilityState === "visible") fetchAlerts(controller.signal);
    }, POLL_INTERVAL_MS);

    return () => {
      controller.abort();
      clearInterval(interval);
    };
  }, [workspaceId, fetchAlerts]);

  const updateReadIds = useCallback(
    (updater) => {
      setReadState((current) => {
        const ids = updater(new Set(current.ids));
        saveReadAlertIds(userId, workspaceId, ids);
        return { ...current, ids };
      });
    },
    [userId, workspaceId],
  );

  const isCurrent = result.workspaceId === workspaceId;
  const alerts = useMemo(() => (isCurrent ? result.alerts : []), [isCurrent, result.alerts]);

  const markRead = useCallback(
    (alertId) => updateReadIds((ids) => ids.add(String(alertId))),
    [updateReadIds],
  );

  const markAllRead = useCallback(
    () =>
      updateReadIds((ids) => {
        alerts.forEach((alert) => ids.add(String(alert._id)));
        return ids;
      }),
    [alerts, updateReadIds],
  );

  const value = useMemo(() => {
    const items = alerts.map((alert) => ({ ...alert, isRead: readState.ids.has(String(alert._id)) }));
    let status = "ready";
    if (!workspaceId) status = "idle";
    else if (!isCurrent) status = "loading";
    else if (result.error) status = "error";

    return {
      items,
      total: isCurrent ? result.total : 0,
      unreadCount: items.filter((item) => !item.isRead).length,
      status,
      error: isCurrent ? result.error : "",
      refresh: () => fetchAlerts(),
      markRead,
      markAllRead,
    };
  }, [alerts, readState.ids, workspaceId, isCurrent, result, fetchAlerts, markRead, markAllRead]);

  return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useNotifications() {
  const context = useContext(NotificationContext);
  if (!context) throw new Error("useNotifications must be used inside <NotificationProvider>.");
  return context;
}
