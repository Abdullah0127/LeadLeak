// ==========================================
// LEADLEAK API CLIENT
// ==========================================
//
// One place for the API base URL, the JWT bearer token and the
// "session expired" handling that pages previously duplicated.
// Security is enforced by the backend; this helper only forwards
// the user's token and reports errors.

export const API_BASE_URL =
  import.meta.env.VITE_API_URL || "http://localhost:5000/api";

// Storage keys are shared with the pages that have not been migrated yet.
export const STORAGE_KEYS = {
  token: "auth-token",
  user: "user",
  activeOrganization: "active-organization",
};

export const UNAUTHORIZED_EVENT = "leadleak:unauthorized";
export const SIGNED_OUT_REASON_KEY = "leadleak:signed-out-reason";

// Why the last session ended, if the server said (shown on the login page).
export const readSignedOutReason = () => {
  try {
    return sessionStorage.getItem(SIGNED_OUT_REASON_KEY) || "";
  } catch {
    return "";
  }
};

export const clearSignedOutReason = () => {
  try {
    sessionStorage.removeItem(SIGNED_OUT_REASON_KEY);
  } catch {
    // Nothing to clear.
  }
};

export class ApiError extends Error {
  constructor(message, { status = 0, data = null } = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
  }
}

export const getToken = () => localStorage.getItem(STORAGE_KEYS.token);

// Clears the browser session exactly like the existing logout flow.
export const clearSession = () => {
  localStorage.removeItem(STORAGE_KEYS.token);
  localStorage.removeItem(STORAGE_KEYS.user);
  localStorage.removeItem(STORAGE_KEYS.activeOrganization);
};

const parseJSON = async (response) => {
  try {
    return await response.json();
  } catch {
    return null;
  }
};

/**
 * Sends a request to the LeadLeak API.
 * - Adds the bearer token when the user is signed in.
 * - On 401, clears the session and broadcasts UNAUTHORIZED_EVENT.
 * - Throws ApiError with the server's message on any non-2xx response.
 */
export const apiRequest = async (
  path,
  { method = "GET", body, signal, auth = true } = {},
) => {
  const token = auth ? getToken() : null;
  const headers = {};

  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;

  let response;

  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw new ApiError(
      "Unable to reach the LeadLeak server. Check your connection and try again.",
    );
  }

  const data = await parseJSON(response);

  // End the session only if the token that was rejected is still the
  // current one. A request sent with an older token (e.g. still in flight
  // while the password was changed and a new token stored) must not sign
  // the user out of their fresh session.
  if (response.status === 401 && auth && token && token === getToken()) {
    // Tell the login page why the session ended (e.g. account suspended).
    if (data?.code === "ACCOUNT_SUSPENDED") {
      try {
        sessionStorage.setItem(SIGNED_OUT_REASON_KEY, data.message);
      } catch {
        // Storage unavailable: the login page simply shows no reason.
      }
    }
    clearSession();
    window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
  }

  if (!response.ok) {
    throw new ApiError(
      data?.message || `Request failed with status ${response.status}.`,
      { status: response.status, data },
    );
  }

  return data;
};

// Stores a signed-in session (token + public user) under the shared keys.
export const storeSession = ({ token, user }) => {
  if (token) localStorage.setItem(STORAGE_KEYS.token, token);
  if (user) localStorage.setItem(STORAGE_KEYS.user, JSON.stringify(user));
};

export const getStoredUser = () => {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEYS.user) || "null");
  } catch {
    return null;
  }
};
