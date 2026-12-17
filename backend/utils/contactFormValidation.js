import { z } from "zod";

// ==========================================
// CONTACT FORM MONITOR VALIDATION
// ==========================================

export const CHECK_INTERVAL_HOURS = [1, 6, 12, 24, 48, 168];
export const FORM_TYPES = ["elementor", "contact_form_7", "custom"];

const objectId = (label) =>
  z.string().regex(/^[0-9a-fA-F]{24}$/, `Invalid ${label} ID.`);

const formUrl = z
  .string()
  .trim()
  .url("Please enter a valid page URL.")
  .max(2048, "Page URL is too long.")
  .refine((value) => {
    try {
      const url = new URL(value);
      return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password;
    } catch {
      return false;
    }
  }, "Only HTTP and HTTPS page URLs are allowed.");

// Field name -> value used instead of LeadLeak's automatic test value.
const testFields = z
  .record(
    z.string().trim().min(1).max(100),
    z.union([z.string().max(1000), z.boolean()]),
  )
  .refine((value) => Object.keys(value).length <= 30, "At most 30 custom test values are allowed.")
  .refine(
    (value) => Object.keys(value).every((key) => !key.startsWith("$") && !key.includes(".")),
    "Field names cannot start with $ or contain dots.",
  );

const name = z
  .string()
  .trim()
  .min(1, "Form name is required.")
  .max(100, "Form name cannot exceed 100 characters.");

const settings = {
  formType: z.enum(FORM_TYPES).optional(),
  formIndex: z.number().int().min(0).max(50).nullable().optional(),
  checkIntervalHours: z
    .number()
    .int()
    .refine((value) => CHECK_INTERVAL_HOURS.includes(value), "Unsupported check interval.")
    .optional(),
  successIndicator: z.string().trim().max(200, "Success message is too long.").optional(),
  testFields: testFields.optional(),
  isMonitoringEnabled: z.boolean().optional(),
};

export const createFormMonitorSchema = z.object({
  organization: objectId("organization"),
  website: objectId("website"),
  name,
  formUrl,
  ...settings,
});

export const updateFormMonitorSchema = z
  .object({
    name: name.optional(),
    formUrl: formUrl.optional(),
    ...settings,
  })
  .refine((value) => Object.keys(value).length > 0, "Nothing to update.");

export const inspectFormSchema = z.object({
  organization: objectId("organization"),
  website: objectId("website"),
  formUrl,
});
