import mongoose from "mongoose";

// ==========================================
// ADMIN AUDIT LOG
// ==========================================
// One entry per action a LeadLeak platform admin takes (suspensions, plan
// changes, payment reviews...). Entries are only ever added, never edited,
// so there is always a record of who did what and when.

export const AUDIT_ACTIONS = [
  "user.suspend",
  "user.unsuspend",
  "user.verify_email",
  "user.password_reset_sent",
  "workspace.suspend",
  "workspace.unsuspend",
  "workspace.extend_trial",
  "workspace.grant_plan",
  "payment.approve",
  "payment.reject",
];

export const AUDIT_TARGET_TYPES = ["user", "workspace", "payment"];

const adminAuditLogSchema = new mongoose.Schema(
  {
    actor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    // Kept even if the admin's account changes later.
    actorEmail: { type: String, required: true, lowercase: true, trim: true },

    action: { type: String, enum: AUDIT_ACTIONS, required: true },

    targetType: { type: String, enum: AUDIT_TARGET_TYPES, required: true },
    targetId: { type: mongoose.Schema.Types.ObjectId, required: true },

    // Human-readable name of the target when the action happened
    // (user email, workspace name, payment reference).
    targetLabel: { type: String, trim: true, maxlength: 300, default: null },

    // Workspace the action relates to, so a workspace's page can show
    // payment reviews as well as direct workspace actions.
    organization: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", default: null },

    reason: { type: String, trim: true, maxlength: 500, default: null },

    // Small before/after values, e.g. { plan: "pro", until: "2027-01-31" }.
    details: { type: mongoose.Schema.Types.Mixed, default: null },

    ip: { type: String, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

adminAuditLogSchema.index({ createdAt: -1 });
adminAuditLogSchema.index({ targetId: 1, createdAt: -1 });
adminAuditLogSchema.index({ organization: 1, createdAt: -1 });
adminAuditLogSchema.index({ action: 1, createdAt: -1 });

const AdminAuditLog = mongoose.model("AdminAuditLog", adminAuditLogSchema);

export default AdminAuditLog;
