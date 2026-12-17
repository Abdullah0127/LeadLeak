import { z } from "zod";

import { MANUAL_MONTH_OPTIONS, PLAN_IDS } from "../config/plans.js";

export const checkoutSchema = z.object({
  plan: z.enum(PLAN_IDS),
});

export const manualPaymentSchema = z.object({
  method: z.enum(["bank_transfer", "easypaisa"]),
  plan: z.enum(PLAN_IDS),
  months: z
    .number()
    .int()
    .refine((value) => MANUAL_MONTH_OPTIONS.includes(value), "Unsupported number of months."),
  reference: z
    .string()
    .trim()
    .min(4, "Enter the transaction ID from your receipt.")
    .max(100, "Transaction ID is too long.")
    .regex(/^[A-Za-z0-9][A-Za-z0-9 ._/-]*$/, "Transaction ID can only contain letters, numbers, spaces and . _ / -"),
  payerName: z.string().trim().max(100).optional(),
  payerAccount: z.string().trim().max(100).optional(),
  note: z.string().trim().max(500).optional(),
});

export const reviewSchema = z.object({
  note: z.string().trim().max(500).optional(),
});
