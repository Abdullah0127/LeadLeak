import { z } from "zod";

// ==========================================
// ACCOUNT, PASSWORD AND TEAM VALIDATION
// ==========================================

const email = z
  .string()
  .trim()
  .email("Please enter a valid email address.")
  .max(254, "Email is too long.")
  .transform((value) => value.toLowerCase());

const newPassword = z
  .string()
  .min(8, "Password must be at least 8 characters.")
  .max(128, "Password cannot exceed 128 characters.");

const currentPassword = z
  .string()
  .min(1, "Please enter your current password.")
  .max(128, "Invalid password.");

const token = z.string().trim().min(1, "A token is required.").max(200, "Invalid token.");

export const tokenSchema = z.object({ token });

export const forgotPasswordSchema = z.object({ email });

export const resetPasswordSchema = z.object({ token, password: newPassword });

export const updateProfileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Name must contain at least 2 characters.")
    .max(100, "Name cannot exceed 100 characters."),
});

export const changePasswordSchema = z
  .object({ currentPassword, newPassword })
  .refine((data) => data.currentPassword !== data.newPassword, {
    message: "Choose a password different from your current one.",
    path: ["newPassword"],
  });

export const changeEmailSchema = z.object({ newEmail: email, password: currentPassword });

export const deleteAccountSchema = z.object({ password: currentPassword });

export const inviteMemberSchema = z.object({
  email,
  role: z.enum(["admin", "member"], { error: "Choose admin or member." }).default("member"),
});

export const updateMemberRoleSchema = z.object({
  role: z.enum(["admin", "member"], { error: "Choose admin or member." }),
});

export const transferOwnershipSchema = z.object({
  memberId: z.string().trim().regex(/^[a-f0-9]{24}$/i, "Invalid member."),
  password: currentPassword,
});

// Notification preferences: any subset of the known keys, booleans only.
export const notificationPreferencesSchema = z
  .object({
    websiteDown: z.boolean().optional(),
    websiteRecovered: z.boolean().optional(),
    sslExpiring: z.boolean().optional(),
    formFailed: z.boolean().optional(),
    formRecovered: z.boolean().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, "Nothing to update.");
