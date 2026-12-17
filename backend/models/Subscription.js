import mongoose from "mongoose";

// ==========================================
// SUBSCRIPTION (one per workspace)
// ==========================================
// Created lazily the first time a workspace's billing is read, starting a
// 14-day Pro trial. That way existing workspaces get a fresh trial at
// launch and no data migration is needed.
//
// provider:
//   trial  - free trial (trialEndsAt)
//   stripe - card subscription kept in sync by Stripe webhooks
//   manual - bank transfer / EasyPaisa, extended when an admin approves a payment

const subscriptionSchema = new mongoose.Schema(
  {
    organization: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
      unique: true,
    },

    plan: {
      type: String,
      enum: ["starter", "pro", "agency"],
      default: "pro",
    },

    provider: {
      type: String,
      enum: ["trial", "stripe", "manual"],
      default: "trial",
    },

    // trialing | active | past_due (card failed, Stripe retrying) |
    // canceled | expired
    status: {
      type: String,
      enum: ["trialing", "active", "past_due", "canceled", "expired"],
      default: "trialing",
    },

    trialEndsAt: { type: Date, default: null },

    // End of the paid period (manual: last approved payment; Stripe: the
    // current billing period).
    currentPeriodEnd: { type: Date, default: null },

    cancelAtPeriodEnd: { type: Boolean, default: false },

    stripeCustomerId: { type: String, default: null },
    stripeSubscriptionId: { type: String, default: null },

    // Reminder emails already sent, e.g. "trial:2026-12-31:3".
    remindersSent: { type: [String], default: [] },
  },
  { timestamps: true },
);

subscriptionSchema.index({ stripeCustomerId: 1 }, { sparse: true });
subscriptionSchema.index({ stripeSubscriptionId: 1 }, { sparse: true });
// Reminder job: subscriptions whose trial or period ends soon.
subscriptionSchema.index({ trialEndsAt: 1 });
subscriptionSchema.index({ currentPeriodEnd: 1 });

const Subscription = mongoose.model("Subscription", subscriptionSchema);

export default Subscription;
