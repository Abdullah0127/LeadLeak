import Subscription from "../models/Subscription.js";
import Organization from "../models/Organization.js";
import Website from "../models/Website.js";
import ContactFormMonitor from "../models/ContactFormMonitor.js";
import { GRACE_DAYS, PLANS, TRIAL_DAYS } from "../config/plans.js";

// ==========================================
// BILLING: SUBSCRIPTIONS, ACCESS AND LIMITS
// ==========================================

const DAY = 24 * 60 * 60 * 1000;

export class BillingError extends Error {
  constructor(message, { status = 402, code = "PLAN_LIMIT" } = {}) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export const addMonths = (date, months) => {
  const result = new Date(date);
  const day = result.getUTCDate();
  result.setUTCMonth(result.getUTCMonth() + months);
  // 31 Jan + 1 month -> 28/29 Feb, not 3 Mar.
  if (result.getUTCDate() < day) result.setUTCDate(0);
  return result;
};

// Returns the workspace's subscription, creating a 14-day Pro trial the
// first time (also for workspaces that existed before billing).
export const getOrCreateSubscription = async (organizationId) => {
  const now = new Date();

  return Subscription.findOneAndUpdate(
    { organization: organizationId },
    {
      $setOnInsert: {
        organization: organizationId,
        plan: "pro",
        provider: "trial",
        status: "trialing",
        trialEndsAt: new Date(now.getTime() + TRIAL_DAYS * DAY),
      },
    },
    { upsert: true, returnDocument: "after", setDefaultsOnInsert: true },
  );
};

// ==========================================
// ACCESS
// ==========================================
// What a subscription allows right now.
//   active       - monitoring works
//   plan         - plan whose limits apply (null when inactive)
//   state        - trialing | active | grace | past_due | canceling | inactive
//   reason       - why access ended (trial_ended | expired | canceled)
//   endsAt       - when the current access ends (before grace)

export const computeAccess = (subscription, now = new Date()) => {
  if (!subscription) {
    return { active: false, plan: null, state: "inactive", reason: "none", endsAt: null, limits: null };
  }

  const grant = (state, endsAt, extra = {}) => ({
    active: true,
    plan: subscription.plan,
    state,
    reason: null,
    endsAt,
    limits: PLANS[subscription.plan],
    ...extra,
  });

  const deny = (reason, endsAt) => ({
    active: false,
    plan: null,
    state: "inactive",
    reason,
    endsAt,
    limits: null,
  });

  const periodEnd = subscription.currentPeriodEnd ? new Date(subscription.currentPeriodEnd) : null;
  const graceEnd = periodEnd ? new Date(periodEnd.getTime() + GRACE_DAYS * DAY) : null;

  if (subscription.provider === "trial") {
    const trialEnd = subscription.trialEndsAt ? new Date(subscription.trialEndsAt) : null;
    if (trialEnd && trialEnd > now) return grant("trialing", trialEnd);
    return deny("trial_ended", trialEnd);
  }

  if (subscription.provider === "manual") {
    if (periodEnd && periodEnd > now) return grant("active", periodEnd);
    if (graceEnd && graceEnd > now) return grant("grace", periodEnd, { graceEndsAt: graceEnd });
    return deny("expired", periodEnd);
  }

  // Stripe
  if (subscription.status === "active" || subscription.status === "trialing") {
    return grant(subscription.cancelAtPeriodEnd ? "canceling" : "active", periodEnd);
  }

  if (subscription.status === "past_due" && graceEnd && graceEnd > now) {
    return grant("past_due", periodEnd, { graceEndsAt: graceEnd });
  }

  if (subscription.status === "canceled" && periodEnd && periodEnd > now) {
    return grant("canceling", periodEnd);
  }

  return deny(subscription.status === "canceled" ? "canceled" : "expired", periodEnd);
};

// A workspace suspended by a LeadLeak admin has no access, whatever its
// plan says. The plan itself is left untouched, so lifting the suspension
// restores exactly what the workspace had.
export const applySuspension = (access, organization) => {
  if (!organization?.suspendedAt) return access;
  return {
    active: false,
    plan: null,
    state: "suspended",
    reason: "suspended",
    endsAt: access.endsAt,
    limits: null,
  };
};

export const getAccess = async (organizationId) => {
  const [subscription, organization] = await Promise.all([
    getOrCreateSubscription(organizationId),
    Organization.findById(organizationId).select("suspendedAt").lean(),
  ]);
  return applySuspension(computeAccess(subscription), organization);
};

// ==========================================
// USAGE AND LIMITS
// ==========================================

export const getUsage = async (organizationId) => {
  const [websites, forms] = await Promise.all([
    Website.countDocuments({ organization: organizationId, isArchived: { $ne: true } }),
    ContactFormMonitor.countDocuments({ organization: organizationId, isArchived: { $ne: true } }),
  ]);
  return { websites, forms };
};

const inactiveError = (access) =>
  new BillingError(
    access.reason === "suspended"
      ? "This workspace has been suspended by LeadLeak. Please contact support."
      : access.reason === "trial_ended"
      ? "Your free trial has ended. Choose a plan on the Billing page to keep monitoring."
      : "This workspace has no active plan. Renew it on the Billing page to keep monitoring.",
    { code: "SUBSCRIPTION_INACTIVE" },
  );

export const assertActive = async (organizationId) => {
  const access = await getAccess(organizationId);
  if (!access.active) throw inactiveError(access);
  return access;
};

export const assertCanAddWebsite = async (organizationId) => {
  const access = await assertActive(organizationId);
  const { websites } = await getUsage(organizationId);

  if (websites >= access.limits.websites) {
    throw new BillingError(
      `Your ${access.limits.name} plan includes ${access.limits.websites} website${access.limits.websites === 1 ? "" : "s"}. Upgrade on the Billing page to add more.`,
    );
  }

  return access;
};

export const assertCanUseForms = async (organizationId) => {
  const access = await assertActive(organizationId);

  if (!access.limits.formMonitoring) {
    throw new BillingError(
      `Contact form monitoring is included in the Pro and Agency plans. Upgrade on the Billing page to use it.`,
    );
  }

  return access;
};

// The websites a workspace's plan covers: the oldest N active websites.
// After a downgrade the newest extra websites simply stop being checked;
// nothing is deleted.
export const getCoveredWebsiteIds = async (organizationId, limit) => {
  const websites = await Website.find({ organization: organizationId, isArchived: { $ne: true } })
    .sort({ createdAt: 1, _id: 1 })
    .limit(limit)
    .select("_id")
    .lean();

  return new Set(websites.map((website) => String(website._id)));
};

export const assertWebsiteCovered = async (website, { forms = false } = {}) => {
  const access = forms
    ? await assertCanUseForms(website.organization)
    : await assertActive(website.organization);

  const covered = await getCoveredWebsiteIds(website.organization, access.limits.websites);

  if (!covered.has(String(website._id))) {
    throw new BillingError(
      `This website is over your ${access.limits.name} plan's limit of ${access.limits.websites} website${access.limits.websites === 1 ? "" : "s"}. Upgrade or remove another website to monitor it.`,
    );
  }

  return access;
};

// ==========================================
// SCHEDULER CHECK (cached)
// ==========================================
// The scheduler asks "may this website / form be checked now?" thousands
// of times per minute. Answers are cached per workspace for a minute.

const CACHE_MS = 60 * 1000;
const entitlementCache = new Map();

export const clearEntitlementCache = (organizationId) => {
  if (organizationId) entitlementCache.delete(String(organizationId));
  else entitlementCache.clear();
};

const getEntitlement = async (organizationId) => {
  const key = String(organizationId);
  const cached = entitlementCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached;

  const access = await getAccess(organizationId);
  const covered = access.active
    ? await getCoveredWebsiteIds(organizationId, access.limits.websites)
    : new Set();

  const entry = { access, covered, expiresAt: Date.now() + CACHE_MS };
  if (entitlementCache.size > 10000) entitlementCache.clear();
  entitlementCache.set(key, entry);
  return entry;
};

export const isWebsiteEntitled = async (organizationId, websiteId, { forms = false } = {}) => {
  const { access, covered } = await getEntitlement(organizationId);
  if (!access.active) return false;
  if (forms && !access.limits.formMonitoring) return false;
  return covered.has(String(websiteId));
};

// ==========================================
// PUBLIC SUMMARY
// ==========================================

export const toPublicSubscription = (subscription) => ({
  plan: subscription.plan,
  provider: subscription.provider,
  status: subscription.status,
  trialEndsAt: subscription.trialEndsAt,
  currentPeriodEnd: subscription.currentPeriodEnd,
  cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
  hasStripeCustomer: Boolean(subscription.stripeCustomerId),
});
