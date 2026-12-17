// ==========================================
// HISTORY RETENTION
// ==========================================
// Monitoring history grows with every check (one website checked every
// 5 minutes adds ~105,000 rows a year). HISTORY_RETENTION_DAYS lets MongoDB
// delete rows older than that many days automatically (TTL index).
//
// Unset or 0 = keep everything (current behaviour). The analytics pages
// show up to 30 days, so values below 31 are raised to 31.
//
// IMPORTANT: when this is first enabled on an existing database, MongoDB
// removes every row older than the limit. Choose the value before launch.

import "./loadEnv.js";

export const MIN_RETENTION_DAYS = 31;

export const historyRetentionDays = (env = process.env) => {
  const value = Number.parseInt(env.HISTORY_RETENTION_DAYS ?? "", 10);

  if (!Number.isInteger(value) || value <= 0) return null;

  return Math.max(MIN_RETENTION_DAYS, value);
};

export const historyRetentionSeconds = (env = process.env) => {
  const days = historyRetentionDays(env);
  return days ? days * 24 * 60 * 60 : null;
};
