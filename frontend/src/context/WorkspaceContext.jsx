import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useNavigate } from "react-router-dom";

import {
  STORAGE_KEYS,
  UNAUTHORIZED_EVENT,
  apiRequest,
  clearSession,
  getToken,
} from "../lib/api";

// ==========================================
// WORKSPACE CONTEXT
// ==========================================
// Loads the signed-in user and the workspaces they are an active member of
// (GET /users/me, GET /organizations), tracks the active workspace, and
// lets the UI switch or create workspaces (POST /organizations).
//
// The backend still enforces membership on every request; this context only
// decides which of the user's own workspaces the UI is showing.

const WorkspaceContext = createContext(null);

// The active workspace is stored under the legacy key (as a JSON object) so
// pages that have not been redesigned yet keep reading the same value.
const readStoredWorkspaceId = () => {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEYS.activeOrganization) || "null")?._id || null;
  } catch {
    return null;
  }
};

const persistActiveWorkspace = (workspace) => {
  if (workspace) {
    localStorage.setItem(STORAGE_KEYS.activeOrganization, JSON.stringify(workspace));
  } else {
    localStorage.removeItem(STORAGE_KEYS.activeOrganization);
  }
};

export function WorkspaceProvider({ children }) {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [workspaces, setWorkspaces] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [status, setStatus] = useState("loading"); // loading | ready | error
  const [error, setError] = useState("");
  const requestRef = useRef(0);

  // ------------------------------------------
  // LOAD USER + WORKSPACES
  // ------------------------------------------
  const load = useCallback(
    async (preferredId) => {
      const requestId = ++requestRef.current;

      try {
        const [meData, workspaceData] = await Promise.all([
          apiRequest("/users/me"),
          apiRequest("/organizations"),
        ]);

        // Ignore responses from an older request.
        if (requestId !== requestRef.current) return;

        setUser(meData.user);
        localStorage.setItem(STORAGE_KEYS.user, JSON.stringify(meData.user));

        const list = workspaceData.organizations || [];

        if (list.length === 0) {
          persistActiveWorkspace(null);
          navigate("/workspace/setup", { replace: true });
          return;
        }

        const ids = new Set(list.map((workspace) => workspace._id));
        const storedId = readStoredWorkspaceId();
        const nextId = ids.has(preferredId)
          ? preferredId
          : ids.has(storedId)
            ? storedId
            : list[0]._id;

        setWorkspaces(list);
        setActiveId(nextId);
        persistActiveWorkspace(list.find((workspace) => workspace._id === nextId));
        setError("");
        setStatus("ready");
      } catch (loadError) {
        if (requestId !== requestRef.current) return;
        // 401 is handled by the UNAUTHORIZED_EVENT listener below.
        if (loadError.status === 401) return;
        setError(loadError.message || "Unable to load your workspace.");
        setStatus("error");
      }
    },
    [navigate],
  );

  useEffect(() => {
    if (!getToken()) {
      navigate("/login", { replace: true });
      return undefined;
    }

    // Data fetch: `load` only sets state after the network responses arrive
    // (lint's set-state-in-effect warning here is a known false positive).
    load();

    const handleUnauthorized = () => navigate("/login", { replace: true });
    window.addEventListener(UNAUTHORIZED_EVENT, handleUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, handleUnauthorized);
  }, [load, navigate]);

  // ------------------------------------------
  // ACTIONS
  // ------------------------------------------
  const switchWorkspace = useCallback(
    (workspaceId) => {
      const workspace = workspaces.find((item) => item._id === workspaceId);
      if (!workspace) return;
      setActiveId(workspaceId);
      persistActiveWorkspace(workspace);
    },
    [workspaces],
  );

  // Creates a workspace (name + type are what the backend accepts) and
  // switches to it once the server confirms.
  const createWorkspace = useCallback(
    async ({ name, type }) => {
      const data = await apiRequest("/organizations", {
        method: "POST",
        body: { name, type },
      });
      await load(data.organization?._id);
      return data.organization;
    },
    [load],
  );

  const refresh = useCallback(() => load(activeId), [load, activeId]);

  // Applies a user returned by the API (profile, email or password changes).
  const updateUser = useCallback((nextUser) => {
    if (!nextUser) return;
    setUser((previous) => {
      const merged = { ...previous, ...nextUser };
      localStorage.setItem(STORAGE_KEYS.user, JSON.stringify(merged));
      return merged;
    });
  }, []);

  const logout = useCallback(() => {
    clearSession();
    navigate("/login", { replace: true });
  }, [navigate]);

  const value = useMemo(
    () => ({
      user,
      workspaces,
      activeWorkspace: workspaces.find((workspace) => workspace._id === activeId) || null,
      status,
      error,
      switchWorkspace,
      createWorkspace,
      refresh,
      updateUser,
      logout,
    }),
    [user, workspaces, activeId, status, error, switchWorkspace, createWorkspace, refresh, updateUser, logout],
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useWorkspace() {
  const context = useContext(WorkspaceContext);
  if (!context) throw new Error("useWorkspace must be used inside <WorkspaceProvider>.");
  return context;
}
