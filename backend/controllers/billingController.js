import mongoose from "mongoose";

import Membership from "../models/Membership.js";
import Payment from "../models/Payment.js";
import { GRACE_DAYS, MANUAL_MONTH_OPTIONS, TRIAL_DAYS, publicPlans } from "../config/plans.js";
import {
  BillingError,
  computeAccess,
  getOrCreateSubscription,
  getUsage,
  toPublicSubscription,
} from "../services/billingService.js";
import {
  approveManualPayment,
  getManualPaymentMethods,
  listPaymentsForReview,
  rejectManualPayment,
  submitManualPayment,
} from "../services/manualPaymentService.js";
import {
  constructWebhookEvent,
  createCheckoutSession,
  createPortalSession,
  handleStripeEvent,
  isStripeEnabled,
} from "../services/stripeService.js";

// ==========================================
// BILLING CONTROLLER
// ==========================================
// Members can see the plan; owners and admins can pay and manage it.

const MANAGER_ROLES = ["owner", "admin"];

const requireMembership = async (req, res, { manage = false } = {}) => {
  const { organizationId } = req.params;

  if (!mongoose.isValidObjectId(organizationId)) {
    res.status(400).json({ success: false, message: "Invalid organization ID." });
    return null;
  }

  const membership = await Membership.findOne({
    user: req.user._id,
    organization: organizationId,
    status: "active",
  })
    .select("role")
    .lean();

  if (!membership) {
    res.status(403).json({ success: false, message: "You are not a member of this workspace." });
    return null;
  }

  if (manage && !MANAGER_ROLES.includes(membership.role)) {
    res.status(403).json({ success: false, message: "Only workspace owners and admins can manage billing." });
    return null;
  }

  return membership;
};

const handleError = (res, error, context) => {
  if (error instanceof BillingError) {
    return res.status(error.status).json({ success: false, code: error.code, message: error.message });
  }

  console.error(`${context}:`, error?.message || error);
  return res.status(500).json({ success: false, message: "Something went wrong. Please try again." });
};

const publicPayment = (payment) => ({
  _id: payment._id,
  method: payment.method,
  plan: payment.plan,
  months: payment.months,
  amount: payment.amount,
  currency: payment.currency,
  status: payment.status,
  reference: payment.reference,
  reviewNote: payment.reviewNote,
  periodStart: payment.periodStart,
  periodEnd: payment.periodEnd,
  stripeInvoiceUrl: payment.stripeInvoiceUrl,
  createdAt: payment.createdAt,
});

// GET /api/billing/:organizationId
export const getBilling = async (req, res) => {
  try {
    const membership = await requireMembership(req, res);
    if (!membership) return;

    const { organizationId } = req.params;
    const [subscription, usage, payments] = await Promise.all([
      getOrCreateSubscription(organizationId),
      getUsage(organizationId),
      Payment.find({ organization: organizationId }).sort({ createdAt: -1 }).limit(50).lean(),
    ]);

    return res.status(200).json({
      success: true,
      canManage: MANAGER_ROLES.includes(membership.role),
      subscription: toPublicSubscription(subscription),
      access: computeAccess(subscription),
      usage,
      plans: publicPlans(),
      paymentOptions: {
        stripe: isStripeEnabled(),
        manual: getManualPaymentMethods(),
        monthOptions: MANUAL_MONTH_OPTIONS,
      },
      terms: { trialDays: TRIAL_DAYS, graceDays: GRACE_DAYS },
      payments: payments.map(publicPayment),
    });
  } catch (error) {
    return handleError(res, error, "Get Billing Error");
  }
};

// POST /api/billing/:organizationId/stripe/checkout
export const startCheckout = async (req, res) => {
  try {
    if (!(await requireMembership(req, res, { manage: true }))) return;

    const { url } = await createCheckoutSession({
      organizationId: req.params.organizationId,
      plan: req.body.plan,
      user: req.user,
    });

    return res.status(200).json({ success: true, url });
  } catch (error) {
    return handleError(res, error, "Stripe Checkout Error");
  }
};

// POST /api/billing/:organizationId/stripe/portal
export const openPortal = async (req, res) => {
  try {
    if (!(await requireMembership(req, res, { manage: true }))) return;

    const { url } = await createPortalSession({ organizationId: req.params.organizationId });
    return res.status(200).json({ success: true, url });
  } catch (error) {
    return handleError(res, error, "Stripe Portal Error");
  }
};

// POST /api/billing/:organizationId/manual-payments
export const createManualPayment = async (req, res) => {
  try {
    if (!(await requireMembership(req, res, { manage: true }))) return;

    const payment = await submitManualPayment({
      organizationId: req.params.organizationId,
      user: req.user,
      input: req.body,
    });

    return res.status(201).json({
      success: true,
      message: "Payment submitted. We'll confirm it shortly, usually within a few hours.",
      payment: publicPayment(payment),
    });
  } catch (error) {
    return handleError(res, error, "Manual Payment Error");
  }
};

// POST /api/billing/stripe/webhook (raw body)
export const stripeWebhook = async (req, res) => {
  let event;

  try {
    event = constructWebhookEvent(req.body, req.get("stripe-signature"));
  } catch (error) {
    if (error instanceof BillingError) {
      return res.status(503).json({ received: false });
    }
    return res.status(400).json({ received: false, message: "Invalid signature." });
  }

  try {
    const outcome = await handleStripeEvent(event);
    return res.status(200).json({ received: true, outcome });
  } catch (error) {
    console.error(`Stripe webhook ${event.type} failed:`, error?.message || error);
    // 500 makes Stripe retry later.
    return res.status(500).json({ received: false });
  }
};

// ==========================================
// LEADLEAK ADMIN: PAYMENT REVIEW
// ==========================================

export const adminListPayments = async (req, res) => {
  try {
    const result = await listPaymentsForReview({
      status: req.query.status || "pending",
      page: req.query.page,
      limit: req.query.limit,
    });
    return res.status(200).json({ success: true, ...result });
  } catch (error) {
    return handleError(res, error, "Admin List Payments Error");
  }
};

export const adminApprovePayment = async (req, res) => {
  try {
    const payment = await approveManualPayment(req.params.paymentId, req.user, req.body.note);
    return res.status(200).json({ success: true, message: "Payment approved and plan activated.", payment });
  } catch (error) {
    return handleError(res, error, "Admin Approve Payment Error");
  }
};

export const adminRejectPayment = async (req, res) => {
  try {
    const payment = await rejectManualPayment(req.params.paymentId, req.user, req.body.note);
    return res.status(200).json({ success: true, message: "Payment rejected.", payment });
  } catch (error) {
    return handleError(res, error, "Admin Reject Payment Error");
  }
};
