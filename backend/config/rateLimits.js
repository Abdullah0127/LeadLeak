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

// Account emails (forgot password, resend verification): per IP, 15 min.
export const ACCOUNT_EMAIL_LIMIT = 5;
// One-time link submissions and invitation lookups: per IP, 15 min.
export const TOKEN_LINK_LIMIT = 30;
// Actions that check the current password while signed in: per IP, 15 min.
export const PASSWORD_CHECK_LIMIT = 10;

export const getAccountEmailLimit = () => testOverride() ?? ACCOUNT_EMAIL_LIMIT;
export const getTokenLinkLimit = () => testOverride() ?? TOKEN_LINK_LIMIT;
export const getPasswordCheckLimit = () => testOverride() ?? PASSWORD_CHECK_LIMIT;

// Contact form tests and page inspections open a real browser: per user,
// 15 min.
export const FORM_TEST_LIMIT = 30;
export const getFormTestLimit = () => testOverride() ?? FORM_TEST_LIMIT;

// Billing actions (Stripe sessions, payment submissions): per user, 15 min.
export const BILLING_ACTION_LIMIT = 20;
export const getBillingActionLimit = () => testOverride() ?? BILLING_ACTION_LIMIT;

// Platform admin panel: per admin, 15 min. Generous (the panel loads
// several lists per page) but stops a leaked admin token from scraping.
export const ADMIN_REQUEST_LIMIT = 900;
export const getAdminRequestLimit = () => testOverride() ?? ADMIN_REQUEST_LIMIT;

// Shared express-rate-limit options with LeadLeak's JSON error body.
export const limiterOptions = (limit, windowMs = 15 * 60 * 1000) => ({
  windowMs,
  limit,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many attempts. Please try again later.",
  },
});
