import mongoose from "mongoose";

import Payment from "../models/Payment.js";
import Subscription from "../models/Subscription.js";
import Organization from "../models/Organization.js";
import { MANUAL_MONTH_OPTIONS, PLANS } from "../config/plans.js";
import {
  BillingError,
  addMonths,
  clearEntitlementCache,
  getOrCreateSubscription,
} from "./billingService.js";
import { sendAdminPaymentNotice, sendPaymentReviewedEmail } from "./billingEmailService.js";

// ==========================================
// BANK TRANSFER AND EASYPAISA
// ==========================================
// 1. The customer pays to LeadLeak's bank / EasyPaisa account (details from
//    env) and submits the transaction ID.
// 2. A LeadLeak admin checks the account and approves or rejects it.
// 3. Approval activates (or extends) the plan for the months paid.

const MAX_PENDING_PER_WORKSPACE = 3;

// Account details shown to customers. A method is offered only when its
// details are configured.
export const getManualPaymentMethods = (env = process.env) => {
  const methods = [];

  if (env.BANK_ACCOUNT_NUMBER || env.BANK_IBAN) {
    methods.push({
      id: "bank_transfer",
      label: "Bank transfer",
      details: [
        { label: "Bank", value: env.BANK_NAME || "" },
        { label: "Account title", value: env.BANK_ACCOUNT_TITLE || "" },
        { label: "Account number", value: env.BANK_ACCOUNT_NUMBER || "" },
        { label: "IBAN", value: env.BANK_IBAN || "" },
      ].filter((item) => item.value),
    });
  }

  if (env.EASYPAISA_NUMBER) {
    methods.push({
      id: "easypaisa",
      label: "EasyPaisa",
      details: [
        { label: "Account title", value: env.EASYPAISA_ACCOUNT_TITLE || "" },
        { label: "EasyPaisa number", value: env.EASYPAISA_NUMBER },
      ].filter((item) => item.value),
    });
  }

  return methods;
};

export const submitManualPayment = async ({ organizationId, user, input }) => {
  const { method, plan, months, reference, payerName, payerAccount, note } = input;

  if (!getManualPaymentMethods().some((item) => item.id === method)) {
    throw new BillingError("This payment method is not available.", { status: 400, code: "METHOD_UNAVAILABLE" });
  }

  if (!PLANS[plan] || !MANUAL_MONTH_OPTIONS.includes(months)) {
    throw new BillingError("Choose a valid plan and period.", { status: 400, code: "INVALID_PLAN" });
  }

  const subscription = await getOrCreateSubscription(organizationId);

  if (
    subscription.provider === "stripe" &&
    ["active", "trialing", "past_due"].includes(subscription.status) &&
    !subscription.cancelAtPeriodEnd
  ) {
    throw new BillingError(
      "This workspace pays by card. Cancel the card subscription first to switch to bank transfer or EasyPaisa.",
      { status: 409, code: "STRIPE_ACTIVE" },
    );
  }

  const pending = await Payment.countDocuments({ organization: organizationId, status: "pending" });
  if (pending >= MAX_PENDING_PER_WORKSPACE) {
    throw new BillingError("You already have payments waiting for review. Please wait until they are checked.", {
      status: 409,
      code: "TOO_MANY_PENDING",
    });
  }

  try {
    const payment = await Payment.create({
      organization: organizationId,
      method,
      plan,
      months,
      amount: PLANS[plan].pkr * months,
      currency: "PKR",
      status: "pending",
      reference: reference.trim(),
      payerName: payerName?.trim() || null,
      payerAccount: payerAccount?.trim() || null,
      note: note?.trim() || null,
      submittedBy: user._id,
    });

    const organization = await Organization.findById(organizationId).select("name").lean();
    sendAdminPaymentNotice(payment, organization?.name || "A workspace").catch(() => {});

    return payment;
  } catch (error) {
    if (error.code === 11000) {
      throw new BillingError("This transaction ID has already been submitted.", {
        status: 409,
        code: "DUPLICATE_REFERENCE",
      });
    }
    throw error;
  }
};

// ==========================================
// ADMIN REVIEW
// ==========================================

// Approves a pending payment and extends the workspace's plan.
export const approveManualPayment = async (paymentId, reviewer, reviewNote = "") => {
  if (!mongoose.isValidObjectId(paymentId)) {
    throw new BillingError("Payment not found.", { status: 404, code: "NOT_FOUND" });
  }

  // Claim: only one admin can approve a given payment, once.
  const payment = await Payment.findOneAndUpdate(
    { _id: paymentId, status: "pending" },
    {
      $set: {
        status: "approved",
        reviewedBy: reviewer._id,
        reviewedAt: new Date(),
        reviewNote: reviewNote?.trim() || null,
      },
    },
    { returnDocument: "after" },
  );

  if (!payment) {
    throw new BillingError("This payment is not waiting for review.", { status: 409, code: "NOT_PENDING" });
  }

  const subscription = await getOrCreateSubscription(payment.organization);
  const now = new Date();

  // Paid time starts after any time the workspace already has:
  // - the rest of a free trial, and
  // - the rest of a manual period on the same plan.
  // A different plan applies immediately.
  let start = now;

  if (subscription.provider === "trial" && subscription.trialEndsAt > start) {
    start = new Date(subscription.trialEndsAt);
  }

  if (
    subscription.provider === "manual" &&
    subscription.plan === payment.plan &&
    subscription.currentPeriodEnd &&
    subscription.currentPeriodEnd > start
  ) {
    start = new Date(subscription.currentPeriodEnd);
  }

  const end = addMonths(start, payment.months);

  await Subscription.updateOne(
    { _id: subscription._id },
    {
      $set: {
        plan: payment.plan,
        provider: "manual",
        status: "active",
        currentPeriodEnd: end,
        cancelAtPeriodEnd: false,
      },
    },
  );

  payment.periodStart = start;
  payment.periodEnd = end;
  await payment.save();

  clearEntitlementCache(payment.organization);
  sendPaymentReviewedEmail(payment, true).catch(() => {});

  return payment;
};

export const rejectManualPayment = async (paymentId, reviewer, reviewNote = "") => {
  if (!mongoose.isValidObjectId(paymentId)) {
    throw new BillingError("Payment not found.", { status: 404, code: "NOT_FOUND" });
  }

  const payment = await Payment.findOneAndUpdate(
    { _id: paymentId, status: "pending" },
    {
      $set: {
        status: "rejected",
        reviewedBy: reviewer._id,
        reviewedAt: new Date(),
        reviewNote: reviewNote?.trim() || null,
      },
    },
    { returnDocument: "after" },
  );

  if (!payment) {
    throw new BillingError("This payment is not waiting for review.", { status: 409, code: "NOT_PENDING" });
  }

  sendPaymentReviewedEmail(payment, false).catch(() => {});

  return payment;
};

export const listPaymentsForReview = async ({ status = "pending", page = 1, limit = 20 } = {}) => {
  const safeLimit = Math.min(100, Math.max(1, Number.parseInt(limit, 10) || 20));
  const safePage = Math.max(1, Number.parseInt(page, 10) || 1);
  const filter = {
    method: { $in: ["bank_transfer", "easypaisa"] },
    ...(["pending", "approved", "rejected"].includes(status) ? { status } : {}),
  };

  const [payments, total] = await Promise.all([
    Payment.find(filter)
      .sort({ createdAt: status === "pending" ? 1 : -1 })
      .skip((safePage - 1) * safeLimit)
      .limit(safeLimit)
      .populate("organization", "name")
      .populate("submittedBy", "name email")
      .populate("reviewedBy", "name email")
      .lean(),
    Payment.countDocuments(filter),
  ]);

  return { payments, total, page: safePage, totalPages: Math.max(1, Math.ceil(total / safeLimit)) };
};
