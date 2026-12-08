// ==========================================
// RATE LIMIT CONFIGURATION
// ==========================================
//
// Production limits are fixed here. AUTH_RATE_LIMIT_MAX is honoured ONLY
// when NODE_ENV is "test", so the automated suite can make more than ten
// auth requests without weakening the limits of a real deployment.

export const AUTH_ROUTE_LIMIT = 10; // per auth route, per 15 minutes
export const AUTH_PREFIX_LIMIT = 20; // all of /api/auth, per 15 minutes

const testOverride = () => {
  if (String(process.env.NODE_ENV || "").toLowerCase() !== "test") {
    return null;
  }

  const value = Number.parseInt(process.env.AUTH_RATE_LIMIT_MAX ?? "", 10);

  return Number.isInteger(value) && value > 0 ? value : null;
};

export const getAuthRouteLimit = () => testOverride() ?? AUTH_ROUTE_LIMIT;

export const getAuthPrefixLimit = () => testOverride() ?? AUTH_PREFIX_LIMIT;
