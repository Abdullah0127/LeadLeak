import express from "express";
import { rateLimit } from "express-rate-limit";

import protect from "../middleware/authMiddleware.js";
import validateRequest from "../middleware/validateRequest.js";
import { requirePlatformAdmin } from "../middleware/platformAdmin.js";
import { getBillingActionLimit, limiterOptions } from "../config/rateLimits.js";
import { checkoutSchema, manualPaymentSchema, reviewSchema } from "../utils/billingValidation.js";
import { paymentApprove, paymentReject } from "../controllers/adminController.js";
import {
  adminListPayments,
  createManualPayment,
  getBilling,
  openPortal,
  startCheckout,
  stripeWebhook,
} from "../controllers/billingController.js";

// ==========================================
// BILLING ROUTES (/api/billing)
// ==========================================

const router = express.Router();

// Per-user limit on actions that create Stripe sessions or payment records.
const billingActionLimiter = rateLimit({
  ...limiterOptions(getBillingActionLimit()),
  keyGenerator: (req) => `user:${req.user._id}`,
});

// Stripe sends raw JSON that must not be parsed before the signature check.
// server.js mounts this router before express.json().
router.post("/stripe/webhook", express.raw({ type: "application/json", limit: "1mb" }), stripeWebhook);

router.use(express.json({ limit: "100kb" }));

// LeadLeak staff: review bank transfer / EasyPaisa payments.
// Kept for compatibility; the admin panel uses /api/admin/payments. Reviews
// go through the admin service either way, so they are always audited.
router.get("/admin/payments", protect, requirePlatformAdmin, adminListPayments);
router.post("/admin/payments/:paymentId/approve", protect, requirePlatformAdmin, validateRequest(reviewSchema), paymentApprove);
router.post("/admin/payments/:paymentId/reject", protect, requirePlatformAdmin, validateRequest(reviewSchema), paymentReject);

// Workspace billing.
router.get("/:organizationId", protect, getBilling);
router.post("/:organizationId/stripe/checkout", protect, billingActionLimiter, validateRequest(checkoutSchema), startCheckout);
router.post("/:organizationId/stripe/portal", protect, billingActionLimiter, openPortal);
router.post(
  "/:organizationId/manual-payments",
  protect,
  billingActionLimiter,
  validateRequest(manualPaymentSchema),
  createManualPayment,
);

export default router;
