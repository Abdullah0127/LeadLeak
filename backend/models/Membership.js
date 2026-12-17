import mongoose from "mongoose";

// MEMBERSHIP MODEL
const membershipSchema = new mongoose.Schema(
  {
    // User who belongs to this organization
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    // Organization the user belongs to
    organization: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
    },

    // User's role inside this organization
    role: {
      type: String,
      enum: ["owner", "admin", "member"],
      default: "member",
    },

    // Which alert emails this member receives for this workspace.
    // Missing values count as "on", so existing members need no migration.
    notifications: {
      websiteDown: { type: Boolean, default: true },
      websiteRecovered: { type: Boolean, default: true },
      sslExpiring: { type: Boolean, default: true },
      formFailed: { type: Boolean, default: true },
      formRecovered: { type: Boolean, default: true },
    },

    // Membership status
    status: {
      type: String,
      enum: ["active", "pending", "suspended"],
      default: "active",
    },
  },
  {
    timestamps: true,
  },
);

// A user can have only one membership per organization
membershipSchema.index({ user: 1, organization: 1 }, { unique: true });

// Alerts look up every active member of a workspace.
membershipSchema.index({ organization: 1, status: 1 });

// Alert type -> notification preference key.
export const NOTIFICATION_KEYS = {
  website_down: "websiteDown",
  website_recovered: "websiteRecovered",
  ssl_expiring: "sslExpiring",
  form_failed: "formFailed",
  form_recovered: "formRecovered",
};

const Membership = mongoose.model("Membership", membershipSchema);

export default Membership;
