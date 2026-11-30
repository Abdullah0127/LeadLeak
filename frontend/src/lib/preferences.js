// ==========================================
// BROWSER-ONLY PREFERENCES
// ==========================================
//
// These values are stored in this browser only (localStorage). They are
// not synced to the backend because no backend endpoint exists for them.

const ALERT_READ_PREFIX = "leadleak:read-alerts";
const MAX_STORED_READ_IDS = 500;

const readKey = (userId, organizationId) =>
  `${ALERT_READ_PREFIX}:${userId || "anonymous"}:${organizationId || "none"}`;

export const getReadAlertIds = (userId, organizationId) => {
  try {
    const stored = JSON.parse(
      localStorage.getItem(readKey(userId, organizationId)) || "[]",
    );
    return new Set(Array.isArray(stored) ? stored.map(String) : []);
  } catch {
    return new Set();
  }
};

export const saveReadAlertIds = (userId, organizationId, ids) => {
  const list = [...ids].slice(-MAX_STORED_READ_IDS);
  localStorage.setItem(readKey(userId, organizationId), JSON.stringify(list));
};
