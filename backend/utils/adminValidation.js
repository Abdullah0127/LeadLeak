import { z } from "zod";

import { MANUAL_MONTH_OPTIONS, PLAN_IDS } from "../config/plans.js";

// ==========================================
// ADMIN PANEL REQUEST BODIES
// ==========================================

const reason = z.string().trim().max(500, "Keep the reason under 500 characters.").optional();

export const reasonSchema = z.object({ reason });

// Suspending someone needs a reason, so the audit log explains it.
export const suspendSchema = z.object({
  reason: z.string().trim().min(3, "Add a short reason (it goes in the audit log).").max(500),
});

export const extendTrialSchema = z.object({
  days: z.number().int().min(1, "At least 1 day.").max(90, "At most 90 days at a time."),
  reason,
});

export const grantPlanSchema = z
  .object({
    plan: z.enum(PLAN_IDS),
    months: z
      .number()
      .int()
      .refine((value) => MANUAL_MONTH_OPTIONS.includes(value), "Choose 1, 3, 6 or 12 months.")
      .optional(),
    days: z.number().int().min(1).max(365).optional(),
    reason: z.string().trim().min(3, "Add a short reason (it goes in the audit log).").max(500),
  })
  .refine((value) => Boolean(value.months) !== Boolean(value.days), {
    message: "Give either months or days.",
    path: ["months"],
  });

export const paymentReviewSchema = z.object({
  note: z.string().trim().max(500).optional(),
});
