import mongoose from "mongoose";

// ==========================================
// PAYMENT
// ==========================================
// Bank transfer / EasyPaisa submissions (reviewed by a LeadLeak admin) and
// Stripe invoices (recorded from webhooks), for the billing history.

export const PAYMENT_METHODS = ["stripe", "bank_transfer", "easypaisa"];
export const MANUAL_METHODS = ["bank_transfer", "easypaisa"];

const paymentSchema = new mongoose.Schema(
  {
    organization: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
    },

    method: { type: String, enum: PAYMENT_METHODS, required: true },

    plan: { type: String, enum: ["starter", "pro", "agency"], required: true },

    months: { type: Number, min: 1, max: 12, default: 1 },

    // Smallest sensible unit: whole rupees for PKR, cents for USD.
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, enum: ["PKR", "USD"], required: true },

    // pending/approved/rejected for manual payments; paid/failed for Stripe.
    status: {
      type: String,
      enum: ["pending", "approved", "rejected", "paid", "failed"],
      required: true,
    },

    // Transaction ID the customer copied from their bank / EasyPaisa app.
    reference: { type: String, trim: true, maxlength: 100, default: null },
    payerName: { type: String, trim: true, maxlength: 100, default: null },
    payerAccount: { type: String, trim: true, maxlength: 100, default: null },
    note: { type: String, trim: true, maxlength: 500, default: null },

    submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    reviewedAt: { type: Date, default: null },
    reviewNote: { type: String, trim: true, maxlength: 500, default: null },

    // Period this payment paid for (set on approval / from the invoice).
    periodStart: { type: Date, default: null },
    periodEnd: { type: Date, default: null },

    stripeInvoiceId: { type: String, default: null },
    stripeInvoiceUrl: { type: String, default: null },
  },
  { timestamps: true },
);

paymentSchema.index({ organization: 1, createdAt: -1 });
paymentSchema.index({ status: 1, createdAt: 1 });

// The same transaction ID cannot be claimed twice (unless it was rejected).
paymentSchema.index(
  { method: 1, reference: 1 },
  {
    unique: true,
    name: "unique_manual_reference",
    partialFilterExpression: {
      reference: { $type: "string" },
      status: { $in: ["pending", "approved"] },
    },
  },
);

// One history row per Stripe invoice.
paymentSchema.index(
  { stripeInvoiceId: 1 },
  { unique: true, partialFilterExpression: { stripeInvoiceId: { $type: "string" } } },
);

const Payment = mongoose.model("Payment", paymentSchema);

export default Payment;
