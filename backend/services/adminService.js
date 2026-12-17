import mongoose from "mongoose";

import User from "../models/User.js";
import Organization from "../models/Organization.js";
import Membership from "../models/Membership.js";
import Website from "../models/Website.js";
import ContactFormMonitor from "../models/ContactFormMonitor.js";
import MonitoringCheck from "../models/MonitoringCheck.js";
import ContactFormCheck from "../models/ContactFormCheck.js";
import Alert from "../models/Alert.js";
import Subscription from "../models/Subscription.js";
import Payment from "../models/Payment.js";
import AdminAuditLog from "../models/AdminAuditLog.js";
import { GRACE_DAYS, PLANS, PLAN_IDS } from "../config/plans.js";
import { isPlatformAdmin, platformAdminEmails } from "../middleware/platformAdmin.js";
import {
  BillingError,
  addMonths,
  applySuspension,
  clearEntitlementCache,
  computeAccess,
  getOrCreateSubscription,
  getUsage,
  toPublicSubscription,
} from "./billingService.js";
import { approveManualPayment, getManualPaymentMethods, rejectManualPayment } from "./manualPaymentService.js";
import {
  FORM_ELIGIBLE_FILTER,
  WEBSITE_ELIGIBLE_FILTER,
  clearOrganizationActiveCache,
  isSchedulerEnabled,
} from "./monitoringScheduler.js";
import { issueAuthToken } from "./authTokenService.js";
import { sendPasswordResetEmail } from "./accountEmailService.js";
import { isStripeEnabled } from "./stripeService.js";

// ==========================================
// PLATFORM ADMIN SERVICE (Phase 5)
// ==========================================
// Everything the LeadLeak admin panel reads and changes. Every change is
// written to the audit log.
//
// Built for large numbers of users: lists are paginated, counts use
// indexes, and per-page details (owners, member and website counts,
// plans) are loaded for the visible rows only.

const DAY = 24 * 60 * 60 * 1000;

export class AdminError extends Error {
  constructor(message, status = 400, code = "ADMIN_ERROR") {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const notFound = (what) => new AdminError(`${what} not found.`, 404, "NOT_FOUND");

const toObjectId = (value, what) => {
  if (!mongoose.isValidObjectId(value)) throw notFound(what);
  return new mongoose.Types.ObjectId(String(value));
};

export const pageParams = (query = {}, { defaultLimit = 25, maxLimit = 100 } = {}) => {
  const limit = Math.min(maxLimit, Math.max(1, Number.parseInt(query.limit, 10) || defaultLimit));
  const page = Math.min(10000, Math.max(1, Number.parseInt(query.page, 10) || 1));
  return { page, limit, skip: (page - 1) * limit };
};

const pageResult = (items, total, { page, limit }) => ({
  items,
  total,
  page,
  limit,
  totalPages: Math.max(1, Math.ceil(total / limit)),
});

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const searchTerm = (value) => String(value || "").trim().slice(0, 100);

const countBy = async (Model, field, ids, extra = {}) => {
  if (ids.length === 0) return new Map();
  const rows = await Model.aggregate([
    { $match: { [field]: { $in: ids }, ...extra } },
    { $group: { _id: `$${field}`, count: { $sum: 1 } } },
  ]);
  return new Map(rows.map((row) => [String(row._id), row.count]));
};

// ==========================================
// AUDIT LOG
// ==========================================

export const recordAudit = async ({ actor, action, targetType, targetId, targetLabel, organization, reason, details, ip }) => {
  try {
    await AdminAuditLog.create({
      actor: actor._id,
      actorEmail: actor.email,
      action,
      targetType,
      targetId,
      targetLabel: targetLabel ? String(targetLabel).slice(0, 300) : null,
      organization: organization || null,
      reason: reason?.trim() || null,
      details: details || null,
      ip: ip || null,
    });
  } catch (error) {
    // The action itself already happened; never fail it because of the log.
    console.error("Admin audit log error:", error?.message || error);
  }
};

const publicAudit = (entry) => ({
  _id: entry._id,
  actorEmail: entry.actorEmail,
  action: entry.action,
  targetType: entry.targetType,
  targetId: entry.targetId,
  targetLabel: entry.targetLabel,
  organization: entry.organization,
  reason: entry.reason,
  details: entry.details,
  createdAt: entry.createdAt,
});

export const listAudit = async (query = {}) => {
  const params = pageParams(query, { defaultLimit: 50 });
  const filter = {};

  if (query.action && typeof query.action === "string") {
    // "user" matches every user.* action.
    filter.action = query.action.includes(".")
      ? query.action
      : { $regex: `^${escapeRegex(query.action)}\\.` };
  }

  if (query.targetId && mongoose.isValidObjectId(query.targetId)) {
    const id = new mongoose.Types.ObjectId(String(query.targetId));
    filter.$or = [{ targetId: id }, { organization: id }];
  }

  const [items, total] = await Promise.all([
    AdminAuditLog.find(filter).sort({ createdAt: -1 }).skip(params.skip).limit(params.limit).lean(),
    AdminAuditLog.countDocuments(filter),
  ]);

  return pageResult(items.map(publicAudit), total, params);
};

const recentAuditFor = async (id, limit = 20) =>
  (
    await AdminAuditLog.find({ $or: [{ targetId: id }, { organization: id }] })
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean()
  ).map(publicAudit);

// ==========================================
// OVERVIEW
// ==========================================

const activePaidFilter = (now) => ({
  $or: [
    { provider: "manual", currentPeriodEnd: { $gt: new Date(now.getTime() - GRACE_DAYS * DAY) } },
    { provider: "stripe", status: { $in: ["active", "trialing", "past_due"] } },
  ],
});

const startOfUtcDay = (date) => new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));

const revenueBetween = async (from, to) => {
  // Manual payments count when approved, Stripe invoices when paid.
  const rows = await Payment.aggregate([
    { $match: { status: { $in: ["approved", "paid"] }, createdAt: { $gte: new Date(from.getTime() - 120 * DAY), $lt: to } } },
    { $addFields: { countedAt: { $ifNull: ["$reviewedAt", "$createdAt"] } } },
    { $match: { countedAt: { $gte: from, $lt: to } } },
    { $group: { _id: "$currency", amount: { $sum: "$amount" }, count: { $sum: 1 } } },
  ]);

  const result = { PKR: 0, USD: 0, count: 0 };
  for (const row of rows) {
    result[row._id] = row.amount;
    result.count += row.count;
  }
  return result;
};

export const getOverview = async () => {
  const now = new Date();
  const today = startOfUtcDay(now);
  const weekAgo = new Date(now.getTime() - 7 * DAY);
  const chartStart = new Date(today.getTime() - 29 * DAY);
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const lastMonthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));

  const [
    totalUsers,
    usersToday,
    usersThisWeek,
    suspendedUsers,
    unverifiedUsers,
    activeWorkspaces,
    suspendedWorkspaces,
    websites,
    monitoredWebsites,
    downWebsites,
    formMonitors,
    failingForms,
    trialing,
    paidByPlan,
    pendingPayments,
    revenueThisMonth,
    revenueLastMonth,
    signupRows,
    recentUsers,
    recentAudit,
  ] = await Promise.all([
    User.countDocuments({ deletedAt: null }),
    User.countDocuments({ createdAt: { $gte: today } }),
    User.countDocuments({ createdAt: { $gte: weekAgo } }),
    User.countDocuments({ suspendedAt: { $ne: null }, deletedAt: null }),
    User.countDocuments({ emailVerified: false, isActive: true }),
    Organization.countDocuments({ isActive: true, suspendedAt: null }),
    Organization.countDocuments({ isActive: true, suspendedAt: { $ne: null } }),
    Website.countDocuments({ isArchived: { $ne: true } }),
    Website.countDocuments(WEBSITE_ELIGIBLE_FILTER),
    Website.countDocuments({ confirmedStatus: "down", ...WEBSITE_ELIGIBLE_FILTER }),
    ContactFormMonitor.countDocuments({ isArchived: { $ne: true } }),
    ContactFormMonitor.countDocuments({ confirmedStatus: "failed", ...FORM_ELIGIBLE_FILTER }),
    Subscription.countDocuments({ provider: "trial", trialEndsAt: { $gt: now } }),
    Subscription.aggregate([
      { $match: activePaidFilter(now) },
      { $group: { _id: { plan: "$plan", provider: "$provider" }, count: { $sum: 1 } } },
    ]),
    Payment.countDocuments({ status: "pending" }),
    revenueBetween(monthStart, now),
    revenueBetween(lastMonthStart, monthStart),
    User.aggregate([
      { $match: { createdAt: { $gte: chartStart } } },
      { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } }, count: { $sum: 1 } } },
    ]),
    User.find({ deletedAt: null }).sort({ createdAt: -1 }).limit(6).select("name email createdAt emailVerified suspendedAt").lean(),
    AdminAuditLog.find().sort({ createdAt: -1 }).limit(6).lean(),
  ]);

  const signupsByDay = new Map(signupRows.map((row) => [row._id, row.count]));
  const signups = Array.from({ length: 30 }, (_, index) => {
    const day = new Date(chartStart.getTime() + index * DAY);
    const key = day.toISOString().slice(0, 10);
    return { date: key, count: signupsByDay.get(key) || 0 };
  });

  const plans = Object.fromEntries(PLAN_IDS.map((id) => [id, { manual: 0, stripe: 0, total: 0 }]));
  let paid = 0;
  const mrr = { PKR: 0, USD: 0 };
  for (const row of paidByPlan) {
    const { plan, provider } = row._id;
    if (!plans[plan]) continue;
    plans[plan][provider] = row.count;
    plans[plan].total += row.count;
    paid += row.count;
    // Estimated monthly recurring revenue: manual plans are priced in PKR,
    // card plans in USD (cents).
    if (provider === "manual") mrr.PKR += PLANS[plan].pkr * row.count;
    else mrr.USD += PLANS[plan].usd * 100 * row.count;
  }

  return {
    users: {
      total: totalUsers,
      today: usersToday,
      thisWeek: usersThisWeek,
      suspended: suspendedUsers,
      unverified: unverifiedUsers,
    },
    workspaces: { active: activeWorkspaces, suspended: suspendedWorkspaces },
    monitoring: {
      websites,
      monitoredWebsites,
      downWebsites,
      formMonitors,
      failingForms,
    },
    billing: {
      trialing,
      paid,
      plans,
      mrr,
      pendingPayments,
      revenueThisMonth,
      revenueLastMonth,
    },
    signups,
    recentUsers: recentUsers.map((user) => ({
      _id: user._id,
      name: user.name,
      email: user.email,
      createdAt: user.createdAt,
      emailVerified: user.emailVerified !== false,
      suspended: Boolean(user.suspendedAt),
    })),
    recentAudit: recentAudit.map(publicAudit),
    generatedAt: now,
  };
};

// ==========================================
// USERS
// ==========================================

const userStatus = (user) => {
  if (user.deletedAt) return "deleted";
  if (user.suspendedAt) return "suspended";
  if (!user.isActive) return "inactive";
  return "active";
};

const publicAdminUser = (user, extra = {}) => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  emailVerified: user.emailVerified !== false,
  status: userStatus(user),
  isPlatformAdmin: isPlatformAdmin({ ...user, isEmailVerified: () => user.emailVerified !== false }),
  suspendedAt: user.suspendedAt || null,
  suspendedReason: user.suspendedReason || null,
  lastLoginAt: user.lastLoginAt || null,
  createdAt: user.createdAt,
  ...extra,
});

const USER_LIST_FIELDS = "name email emailVerified isActive deletedAt suspendedAt suspendedReason lastLoginAt createdAt";

export const listUsers = async (query = {}) => {
  const params = pageParams(query);
  const filter = {};

  switch (query.status) {
    case "active":
      filter.isActive = true;
      break;
    case "suspended":
      filter.suspendedAt = { $ne: null };
      filter.deletedAt = null;
      break;
    case "unverified":
      filter.emailVerified = false;
      filter.isActive = true;
      break;
    case "deleted":
      filter.deletedAt = { $ne: null };
      break;
    default:
      filter.deletedAt = null;
  }

  const q = searchTerm(query.q);
  if (q) {
    if (mongoose.isValidObjectId(q) && /^[a-f0-9]{24}$/i.test(q)) {
      filter._id = new mongoose.Types.ObjectId(q);
    } else {
      const pattern = escapeRegex(q);
      filter.$or = [
        { email: { $regex: escapeRegex(q.toLowerCase()) } },
        { name: { $regex: pattern, $options: "i" } },
      ];
    }
  }

  const [users, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip(params.skip).limit(params.limit).select(USER_LIST_FIELDS).lean(),
    User.countDocuments(filter),
  ]);

  const workspaceCounts = await countBy(
    Membership,
    "user",
    users.map((user) => user._id),
    { status: "active" },
  );

  return pageResult(
    users.map((user) => publicAdminUser(user, { workspaces: workspaceCounts.get(String(user._id)) || 0 })),
    total,
    params,
  );
};

const subscriptionSummary = (subscription, organization) => {
  if (!subscription) return { subscription: null, access: applySuspension(computeAccess(null), organization) };
  return {
    subscription: toPublicSubscription(subscription),
    access: applySuspension(computeAccess(subscription), organization),
  };
};

export const getUserDetail = async (userId) => {
  const id = toObjectId(userId, "User");
  const user = await User.findById(id).select(USER_LIST_FIELDS + " pendingEmail suspendedBy").lean();
  if (!user) throw notFound("User");

  const memberships = await Membership.find({ user: id })
    .sort({ createdAt: 1 })
    .populate("organization", "name type isActive suspendedAt createdAt")
    .lean();

  const organizationIds = memberships.map((item) => item.organization?._id).filter(Boolean);
  const [subscriptions, websiteCounts, payments, audit, suspendedBy] = await Promise.all([
    Subscription.find({ organization: { $in: organizationIds } }).lean(),
    countBy(Website, "organization", organizationIds, { isArchived: { $ne: true } }),
    Payment.find({ submittedBy: id }).sort({ createdAt: -1 }).limit(20).populate("organization", "name").lean(),
    recentAuditFor(id),
    user.suspendedBy ? User.findById(user.suspendedBy).select("email").lean() : null,
  ]);
  const subscriptionByOrg = new Map(subscriptions.map((item) => [String(item.organization), item]));

  return {
    user: publicAdminUser(user, {
      pendingEmail: user.pendingEmail || null,
      suspendedBy: suspendedBy?.email || null,
    }),
    workspaces: memberships
      .filter((item) => item.organization)
      .map((item) => {
        const organization = item.organization;
        const { access } = subscriptionSummary(subscriptionByOrg.get(String(organization._id)), organization);
        return {
          _id: organization._id,
          name: organization.name,
          type: organization.type,
          role: item.role,
          membershipStatus: item.status,
          status: workspaceStatus(organization),
          websites: websiteCounts.get(String(organization._id)) || 0,
          plan: access.plan,
          accessState: access.state,
          createdAt: organization.createdAt,
        };
      }),
    payments: payments.map(publicAdminPayment),
    audit,
  };
};

const loadUserForAction = async (userId) => {
  const id = toObjectId(userId, "User");
  const user = await User.findById(id);
  if (!user) throw notFound("User");
  if (user.deletedAt) throw new AdminError("This account has been deleted.", 409, "USER_DELETED");
  return user;
};

export const suspendUser = async ({ admin, userId, reason, ip }) => {
  const user = await loadUserForAction(userId);

  if (String(user._id) === String(admin._id)) {
    throw new AdminError("You can't suspend your own account.", 409, "SELF_ACTION");
  }
  if (isPlatformAdmin(user)) {
    throw new AdminError("Platform admins can't be suspended from the panel. Remove them from PLATFORM_ADMIN_EMAILS first.", 409, "TARGET_IS_ADMIN");
  }
  if (user.suspendedAt) {
    throw new AdminError("This account is already suspended.", 409, "ALREADY_SUSPENDED");
  }

  user.isActive = false;
  user.suspendedAt = new Date();
  user.suspendedReason = reason?.trim() || null;
  user.suspendedBy = admin._id;
  await user.save();

  await recordAudit({ actor: admin, action: "user.suspend", targetType: "user", targetId: user._id, targetLabel: user.email, reason, ip });
  return user;
};

export const unsuspendUser = async ({ admin, userId, reason, ip }) => {
  const user = await loadUserForAction(userId);
  if (!user.suspendedAt) {
    throw new AdminError("This account is not suspended.", 409, "NOT_SUSPENDED");
  }

  user.isActive = true;
  user.suspendedAt = null;
  user.suspendedReason = null;
  user.suspendedBy = null;
  await user.save();

  await recordAudit({ actor: admin, action: "user.unsuspend", targetType: "user", targetId: user._id, targetLabel: user.email, reason, ip });
  return user;
};

export const verifyUserEmail = async ({ admin, userId, ip }) => {
  const user = await loadUserForAction(userId);
  if (user.isEmailVerified()) {
    throw new AdminError("This email address is already confirmed.", 409, "ALREADY_VERIFIED");
  }

  user.emailVerified = true;
  user.emailVerifiedAt = new Date();
  await user.save();

  await recordAudit({ actor: admin, action: "user.verify_email", targetType: "user", targetId: user._id, targetLabel: user.email, ip });
  return user;
};

export const sendUserPasswordReset = async ({ admin, userId, ip }) => {
  const user = await loadUserForAction(userId);
  if (!user.isActive) {
    throw new AdminError("Lift the suspension before sending a password reset link.", 409, "USER_INACTIVE");
  }

  const rawToken = await issueAuthToken({ userId: user._id, purpose: "password_reset" });
  try {
    await sendPasswordResetEmail(user, rawToken);
  } catch (error) {
    console.error("Admin password reset email error:", error?.message || error);
    throw new AdminError("The email could not be sent. Check the email settings and try again.", 502, "EMAIL_FAILED");
  }

  await recordAudit({ actor: admin, action: "user.password_reset_sent", targetType: "user", targetId: user._id, targetLabel: user.email, ip });
  return user;
};

// ==========================================
// WORKSPACES
// ==========================================

function workspaceStatus(organization) {
  if (!organization.isActive) return "deleted";
  if (organization.suspendedAt) return "suspended";
  return "active";
}

const BILLING_FILTERS = {
  trialing: (now) => ({ provider: "trial", trialEndsAt: { $gt: now } }),
  paid: (now) => activePaidFilter(now),
  expired: (now) => ({
    $nor: [{ provider: "trial", trialEndsAt: { $gt: now } }, activePaidFilter(now)],
  }),
};

const organizationFilter = (query) => {
  const filter = {};

  switch (query.status) {
    case "suspended":
      filter.isActive = true;
      filter.suspendedAt = { $ne: null };
      break;
    case "deleted":
      filter.isActive = false;
      break;
    case "all":
      break;
    default:
      filter.isActive = true;
      if (query.status === "active") filter.suspendedAt = null;
  }

  const q = searchTerm(query.q);
  if (q) {
    if (/^[a-f0-9]{24}$/i.test(q)) filter._id = new mongoose.Types.ObjectId(q);
    else filter.name = { $regex: escapeRegex(q), $options: "i" };
  }

  return filter;
};

export const listWorkspaces = async (query = {}) => {
  const params = pageParams(query);
  const now = new Date();
  const filter = organizationFilter(query);
  const billingFilter = BILLING_FILTERS[query.billing];

  let organizations;
  let total;

  if (billingFilter) {
    // Start from subscriptions so the billing state can be filtered with
    // indexes, then join the matching workspaces.
    const prefixed = Object.fromEntries(Object.entries(filter).map(([key, value]) => [`org.${key}`, value]));
    const [result] = await Subscription.aggregate([
      { $match: billingFilter(now) },
      { $lookup: { from: Organization.collection.name, localField: "organization", foreignField: "_id", as: "org" } },
      { $unwind: "$org" },
      { $match: prefixed },
      { $sort: { "org.createdAt": -1 } },
      {
        $facet: {
          items: [{ $skip: params.skip }, { $limit: params.limit }, { $replaceWith: "$org" }],
          total: [{ $count: "count" }],
        },
      },
    ]);
    organizations = result?.items || [];
    total = result?.total?.[0]?.count || 0;
  } else {
    [organizations, total] = await Promise.all([
      Organization.find(filter).sort({ createdAt: -1 }).skip(params.skip).limit(params.limit).lean(),
      Organization.countDocuments(filter),
    ]);
  }

  const ids = organizations.map((organization) => organization._id);
  const ownerIds = [...new Set(organizations.map((organization) => String(organization.owner)))];

  const [owners, subscriptions, memberCounts, websiteCounts, formCounts] = await Promise.all([
    User.find({ _id: { $in: ownerIds } }).select("name email").lean(),
    Subscription.find({ organization: { $in: ids } }).lean(),
    countBy(Membership, "organization", ids, { status: "active" }),
    countBy(Website, "organization", ids, { isArchived: { $ne: true } }),
    countBy(ContactFormMonitor, "organization", ids, { isArchived: { $ne: true } }),
  ]);

  const ownerById = new Map(owners.map((owner) => [String(owner._id), owner]));
  const subscriptionByOrg = new Map(subscriptions.map((item) => [String(item.organization), item]));

  const items = organizations.map((organization) => {
    const key = String(organization._id);
    const owner = ownerById.get(String(organization.owner));
    const { subscription, access } = subscriptionSummary(subscriptionByOrg.get(key), organization);
    return {
      _id: organization._id,
      name: organization.name,
      type: organization.type,
      status: workspaceStatus(organization),
      owner: owner ? { _id: owner._id, name: owner.name, email: owner.email } : null,
      members: memberCounts.get(key) || 0,
      websites: websiteCounts.get(key) || 0,
      forms: formCounts.get(key) || 0,
      subscription,
      access: { state: access.state, plan: access.plan, reason: access.reason, endsAt: access.endsAt },
      createdAt: organization.createdAt,
    };
  });

  return pageResult(items, total, params);
};

export const getWorkspaceDetail = async (organizationId) => {
  const id = toObjectId(organizationId, "Workspace");
  const organization = await Organization.findById(id).lean();
  if (!organization) throw notFound("Workspace");

  const [owner, suspendedBy, members, websites, forms, subscription, usage, payments, audit] = await Promise.all([
    User.findById(organization.owner).select("name email").lean(),
    organization.suspendedBy ? User.findById(organization.suspendedBy).select("email").lean() : null,
    Membership.find({ organization: id })
      .sort({ createdAt: 1 })
      .limit(200)
      .populate("user", "name email isActive suspendedAt deletedAt lastLoginAt")
      .lean(),
    Website.find({ organization: id, isArchived: { $ne: true } })
      .sort({ createdAt: 1 })
      .limit(200)
      .select("name url verificationStatus isMonitoringEnabled confirmedStatus lastStatus lastCheckedAt checkIntervalMinutes createdAt")
      .lean(),
    ContactFormMonitor.find({ organization: id, isArchived: { $ne: true } })
      .sort({ createdAt: 1 })
      .limit(200)
      .select("name formUrl website isMonitoringEnabled confirmedStatus lastStatus lastCheckedAt lastError checkIntervalHours")
      .lean(),
    Subscription.findOne({ organization: id }).lean(),
    getUsage(id),
    Payment.find({ organization: id })
      .sort({ createdAt: -1 })
      .limit(30)
      .populate("submittedBy", "name email")
      .populate("reviewedBy", "email")
      .lean(),
    recentAuditFor(id, 30),
  ]);

  const { subscription: publicSubscription, access } = subscriptionSummary(subscription, organization);

  return {
    workspace: {
      _id: organization._id,
      name: organization.name,
      type: organization.type,
      status: workspaceStatus(organization),
      suspendedAt: organization.suspendedAt || null,
      suspendedReason: organization.suspendedReason || null,
      suspendedBy: suspendedBy?.email || null,
      owner: owner ? { _id: owner._id, name: owner.name, email: owner.email } : null,
      createdAt: organization.createdAt,
    },
    subscription: publicSubscription,
    access,
    usage,
    members: members
      .filter((member) => member.user)
      .map((member) => ({
        _id: member._id,
        role: member.role,
        status: member.status,
        joinedAt: member.createdAt,
        user: {
          _id: member.user._id,
          name: member.user.name,
          email: member.user.email,
          status: userStatus(member.user),
          lastLoginAt: member.user.lastLoginAt || null,
        },
      })),
    websites,
    forms,
    payments: payments.map(publicAdminPayment),
    audit,
  };
};

const loadWorkspaceForAction = async (organizationId) => {
  const id = toObjectId(organizationId, "Workspace");
  const organization = await Organization.findById(id);
  if (!organization) throw notFound("Workspace");
  if (!organization.isActive) {
    throw new AdminError("This workspace has been deleted by its owner.", 409, "WORKSPACE_DELETED");
  }
  return organization;
};

const afterWorkspaceChange = (organizationId) => {
  clearEntitlementCache(organizationId);
  clearOrganizationActiveCache(organizationId);
};

export const suspendWorkspace = async ({ admin, organizationId, reason, ip }) => {
  const organization = await loadWorkspaceForAction(organizationId);
  if (organization.suspendedAt) {
    throw new AdminError("This workspace is already suspended.", 409, "ALREADY_SUSPENDED");
  }

  organization.suspendedAt = new Date();
  organization.suspendedReason = reason?.trim() || null;
  organization.suspendedBy = admin._id;
  await organization.save();
  afterWorkspaceChange(organization._id);

  await recordAudit({
    actor: admin,
    action: "workspace.suspend",
    targetType: "workspace",
    targetId: organization._id,
    targetLabel: organization.name,
    organization: organization._id,
    reason,
    ip,
  });
  return organization;
};

export const unsuspendWorkspace = async ({ admin, organizationId, reason, ip }) => {
  const organization = await loadWorkspaceForAction(organizationId);
  if (!organization.suspendedAt) {
    throw new AdminError("This workspace is not suspended.", 409, "NOT_SUSPENDED");
  }

  organization.suspendedAt = null;
  organization.suspendedReason = null;
  organization.suspendedBy = null;
  await organization.save();
  afterWorkspaceChange(organization._id);

  await recordAudit({
    actor: admin,
    action: "workspace.unsuspend",
    targetType: "workspace",
    targetId: organization._id,
    targetLabel: organization.name,
    organization: organization._id,
    reason,
    ip,
  });
  return organization;
};

const dateOnly = (date) => (date ? new Date(date).toISOString().slice(0, 10) : null);

export const extendTrial = async ({ admin, organizationId, days, reason, ip }) => {
  const organization = await loadWorkspaceForAction(organizationId);
  const subscription = await getOrCreateSubscription(organization._id);

  if (subscription.provider !== "trial") {
    throw new AdminError("This workspace is on a paid plan. Use \"Give plan\" instead.", 409, "NOT_TRIAL");
  }

  const now = new Date();
  const before = subscription.trialEndsAt;
  const base = before && before > now ? before : now;
  const trialEndsAt = new Date(base.getTime() + days * DAY);

  await Subscription.updateOne(
    { _id: subscription._id },
    { $set: { trialEndsAt, status: "trialing" } },
  );
  afterWorkspaceChange(organization._id);

  await recordAudit({
    actor: admin,
    action: "workspace.extend_trial",
    targetType: "workspace",
    targetId: organization._id,
    targetLabel: organization.name,
    organization: organization._id,
    reason,
    details: { days, from: dateOnly(before), until: dateOnly(trialEndsAt) },
    ip,
  });

  return { trialEndsAt };
};

// Gives a workspace a plan for a period without a payment (support
// gestures, partners, corrections). Recorded as a manual plan.
export const grantPlan = async ({ admin, organizationId, plan, months, days, reason, ip }) => {
  const organization = await loadWorkspaceForAction(organizationId);
  const subscription = await getOrCreateSubscription(organization._id);

  if (
    subscription.provider === "stripe" &&
    ["active", "trialing", "past_due"].includes(subscription.status) &&
    !subscription.cancelAtPeriodEnd
  ) {
    throw new AdminError(
      "This workspace pays by card. Change its plan in the Stripe dashboard instead.",
      409,
      "STRIPE_ACTIVE",
    );
  }

  const now = new Date();
  // Time already paid for on the same manual plan is kept.
  const start =
    subscription.provider === "manual" &&
    subscription.plan === plan &&
    subscription.currentPeriodEnd &&
    subscription.currentPeriodEnd > now
      ? new Date(subscription.currentPeriodEnd)
      : now;
  const end = months ? addMonths(start, months) : new Date(start.getTime() + days * DAY);

  const before = { plan: subscription.plan, provider: subscription.provider, until: dateOnly(subscription.currentPeriodEnd || subscription.trialEndsAt) };

  await Subscription.updateOne(
    { _id: subscription._id },
    {
      $set: {
        plan,
        provider: "manual",
        status: "active",
        currentPeriodEnd: end,
        cancelAtPeriodEnd: false,
      },
    },
  );
  afterWorkspaceChange(organization._id);

  await recordAudit({
    actor: admin,
    action: "workspace.grant_plan",
    targetType: "workspace",
    targetId: organization._id,
    targetLabel: organization.name,
    organization: organization._id,
    reason,
    details: { before, plan, ...(months ? { months } : { days }), until: dateOnly(end) },
    ip,
  });

  return { plan, currentPeriodEnd: end };
};

// ==========================================
// PAYMENTS
// ==========================================

function publicAdminPayment(payment) {
  return {
    _id: payment._id,
    organization: payment.organization?._id
      ? { _id: payment.organization._id, name: payment.organization.name }
      : payment.organization || null,
    method: payment.method,
    plan: payment.plan,
    months: payment.months,
    amount: payment.amount,
    currency: payment.currency,
    status: payment.status,
    reference: payment.reference,
    payerName: payment.payerName,
    payerAccount: payment.payerAccount,
    note: payment.note,
    submittedBy: payment.submittedBy?.email
      ? { _id: payment.submittedBy._id, name: payment.submittedBy.name, email: payment.submittedBy.email }
      : null,
    reviewedBy: payment.reviewedBy?.email ? { email: payment.reviewedBy.email } : null,
    reviewedAt: payment.reviewedAt,
    reviewNote: payment.reviewNote,
    periodStart: payment.periodStart,
    periodEnd: payment.periodEnd,
    stripeInvoiceUrl: payment.stripeInvoiceUrl,
    createdAt: payment.createdAt,
  };
}

export const listPayments = async (query = {}) => {
  const params = pageParams(query);
  const filter = {};

  if (["pending", "approved", "rejected", "paid", "failed"].includes(query.status)) filter.status = query.status;
  if (query.method === "manual") filter.method = { $in: ["bank_transfer", "easypaisa"] };
  else if (["stripe", "bank_transfer", "easypaisa"].includes(query.method)) filter.method = query.method;

  const q = searchTerm(query.q);
  if (q) filter.reference = { $regex: escapeRegex(q), $options: "i" };

  const [payments, total, pending] = await Promise.all([
    Payment.find(filter)
      // Oldest first while reviewing, so nobody waits longest.
      .sort({ createdAt: filter.status === "pending" ? 1 : -1 })
      .skip(params.skip)
      .limit(params.limit)
      .populate("organization", "name")
      .populate("submittedBy", "name email")
      .populate("reviewedBy", "email")
      .lean(),
    Payment.countDocuments(filter),
    Payment.countDocuments({ status: "pending" }),
  ]);

  return { ...pageResult(payments.map(publicAdminPayment), total, params), pending };
};

const describePayment = (payment) =>
  `${payment.reference || payment._id} · ${payment.currency} ${payment.amount}`;

export const reviewPayment = async ({ admin, paymentId, decision, note, ip }) => {
  try {
    const payment =
      decision === "approve"
        ? await approveManualPayment(paymentId, admin, note)
        : await rejectManualPayment(paymentId, admin, note);

    await recordAudit({
      actor: admin,
      action: decision === "approve" ? "payment.approve" : "payment.reject",
      targetType: "payment",
      targetId: payment._id,
      targetLabel: describePayment(payment),
      organization: payment.organization,
      reason: note,
      details: {
        plan: payment.plan,
        months: payment.months,
        ...(payment.periodEnd ? { until: dateOnly(payment.periodEnd) } : {}),
      },
      ip,
    });

    return payment;
  } catch (error) {
    if (error instanceof BillingError) throw new AdminError(error.message, error.status, error.code);
    throw error;
  }
};

// ==========================================
// MONITORING AND SYSTEM HEALTH
// ==========================================

const objectIdSince = (date) => mongoose.Types.ObjectId.createFromTime(Math.floor(date.getTime() / 1000));

// Newest document by insertion order (the _id index), cheap on any size.
const latestCreatedAt = async (Model, field) => {
  const doc = await Model.findOne().sort({ _id: -1 }).select(field).lean();
  return doc?.[field] || null;
};

export const getMonitoringHealth = async () => {
  const now = new Date();
  const hourAgo = objectIdSince(new Date(now.getTime() - 60 * 60 * 1000));
  // Items more than 10 minutes past their due time mean the scheduler is
  // falling behind (or not running).
  const overdueBefore = new Date(now.getTime() - 10 * 60 * 1000);

  const [
    monitoredWebsites,
    downWebsites,
    overdueWebsites,
    activeForms,
    failingForms,
    overdueForms,
    websiteChecksLastHour,
    formChecksLastHour,
    lastWebsiteCheckAt,
    lastFormCheckAt,
    failedAlerts,
    queuedAlerts,
    downList,
    failingList,
  ] = await Promise.all([
    Website.countDocuments(WEBSITE_ELIGIBLE_FILTER),
    Website.countDocuments({ confirmedStatus: "down", ...WEBSITE_ELIGIBLE_FILTER }),
    Website.countDocuments({ ...WEBSITE_ELIGIBLE_FILTER, nextCheckAt: { $lt: overdueBefore } }),
    ContactFormMonitor.countDocuments(FORM_ELIGIBLE_FILTER),
    ContactFormMonitor.countDocuments({ confirmedStatus: "failed", ...FORM_ELIGIBLE_FILTER }),
    ContactFormMonitor.countDocuments({ ...FORM_ELIGIBLE_FILTER, nextCheckAt: { $lt: overdueBefore } }),
    MonitoringCheck.countDocuments({ _id: { $gte: hourAgo } }),
    ContactFormCheck.countDocuments({ _id: { $gte: hourAgo } }),
    latestCreatedAt(MonitoringCheck, "checkedAt"),
    latestCreatedAt(ContactFormCheck, "testedAt"),
    Alert.countDocuments({ status: "failed" }),
    Alert.countDocuments({ status: { $in: ["pending", "sending"] } }),
    Website.find({ confirmedStatus: "down", ...WEBSITE_ELIGIBLE_FILTER })
      .sort({ lastCheckedAt: -1 })
      .limit(50)
      .select("name url organization lastCheckedAt consecutiveFailures")
      .populate("organization", "name")
      .lean(),
    ContactFormMonitor.find({ confirmedStatus: "failed", ...FORM_ELIGIBLE_FILTER })
      .sort({ lastCheckedAt: -1 })
      .limit(50)
      .select("name formUrl organization lastCheckedAt lastError consecutiveFailures")
      .populate("organization", "name")
      .lean(),
  ]);

  const memory = process.memoryUsage();

  return {
    websites: {
      monitored: monitoredWebsites,
      down: downWebsites,
      overdue: overdueWebsites,
      checksLastHour: websiteChecksLastHour,
      lastCheckAt: lastWebsiteCheckAt,
    },
    forms: {
      active: activeForms,
      failing: failingForms,
      overdue: overdueForms,
      checksLastHour: formChecksLastHour,
      lastCheckAt: lastFormCheckAt,
    },
    alerts: { failed: failedAlerts, queued: queuedAlerts },
    downWebsites: downList.map((website) => ({
      _id: website._id,
      name: website.name,
      url: website.url,
      organization: website.organization ? { _id: website.organization._id, name: website.organization.name } : null,
      lastCheckedAt: website.lastCheckedAt,
      consecutiveFailures: website.consecutiveFailures || 0,
    })),
    failingForms: failingList.map((form) => ({
      _id: form._id,
      name: form.name,
      formUrl: form.formUrl,
      organization: form.organization ? { _id: form.organization._id, name: form.organization.name } : null,
      lastCheckedAt: form.lastCheckedAt,
      lastError: form.lastError,
      consecutiveFailures: form.consecutiveFailures || 0,
    })),
    system: {
      database: mongoose.connection.readyState === 1 ? "connected" : "disconnected",
      schedulerInThisProcess: isSchedulerEnabled(),
      uptimeSeconds: Math.round(process.uptime()),
      memoryMb: Math.round(memory.rss / 1024 / 1024),
      nodeVersion: process.version,
      environment: String(process.env.NODE_ENV || "production"),
      integrations: {
        email: Boolean(process.env.SMTP_HOST && process.env.SMTP_USER),
        stripe: isStripeEnabled(),
        manualPayments: getManualPaymentMethods().map((method) => method.id),
        platformAdmins: platformAdminEmails().length,
      },
    },
    generatedAt: now,
  };
};
