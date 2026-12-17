import mongoose from "mongoose";
import crypto from "node:crypto";

// WEBSITE MODEL
const websiteSchema = new mongoose.Schema(
  {
    // Website name
    name: {
      type: String,
      trim: true,
      maxlength: 100,
    },

    // Website URL
    url: {
      type: String,
      required: [true, "Website URL is required"],
      trim: true,
    },

    // Organization that owns this website
    organization: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
    },

    // User who added the website
    addedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    // Website verification status
    verificationStatus: {
      type: String,
      enum: ["pending", "verified", "failed"],
      default: "pending",
    },

    // Website verification token
    verificationToken: {
      type: String,
      default: () => crypto.randomBytes(32).toString("hex"),
      select: false,
    },

    // Website verification method
    verificationMethod: {
      type: String,
      enum: ["meta_tag", "html_file"],
      default: "meta_tag",
    },

    // Date when website was verified
    verifiedAt: {
      type: Date,
      default: null,
    },

    // Website monitoring status
    isMonitoringEnabled: {
      type: Boolean,
      default: false,
    },

    // Last monitoring check
    lastCheckedAt: {
      type: Date,
      default: null,
    },

    // Last known website status
    lastStatus: {
      type: String,
      enum: ["up", "down", "unknown"],
      default: "unknown",
    },

    // Consecutive failed observations used before confirming an outage.
    consecutiveFailures: {
      type: Number,
      default: 0,
      min: 0,
    },

    // Confirmed monitoring state, separate from transient failures.
    confirmedStatus: {
      type: String,
      enum: ["up", "down", "unknown"],
      default: "unknown",
    },

    isArchived: {
      type: Boolean,
      default: false,
      index: true,
    },

    archivedAt: {
      type: Date,
      default: null,
    },

    archivedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    monitoringUrl: {
      type: String,
      default: null,
      trim: true,
    },

    monitoringUrlChangedAt: {
      type: Date,
      default: null,
    },

    // ---------- scheduler (see services/jobRunner.js) ----------

    // Minutes between automatic checks.
    checkIntervalMinutes: {
      type: Number,
      default: 5,
      min: 1,
      max: 1440,
    },

    // When the next automatic check is due (null = as soon as possible).
    nextCheckAt: {
      type: Date,
      default: null,
    },

    // A worker holds the website until this time while checking it.
    checkLeaseUntil: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

// Prevent duplicate ACTIVE website entries in the same organization.
// Archived (soft-deleted) websites are excluded, so a deleted website's
// URL can be added again. The explicit name keeps this index separate from
// the legacy "organization_1_url_1" index, which must be removed with
// scripts/migrateWebsiteUrlIndex.js before archived URLs can be re-added.
export const ACTIVE_WEBSITE_URL_INDEX = "organization_1_url_1_active_unique";

websiteSchema.index(
  { organization: 1, url: 1 },
  {
    unique: true,
    name: ACTIVE_WEBSITE_URL_INDEX,
    partialFilterExpression: { isArchived: false },
  },
);
websiteSchema.index({ organization: 1, isArchived: 1, isMonitoringEnabled: 1 });

// Scheduler: finds due websites without scanning idle ones.
websiteSchema.index(
  { nextCheckAt: 1 },
  {
    name: "scheduler_due_websites",
    partialFilterExpression: {
      isMonitoringEnabled: true,
      verificationStatus: "verified",
    },
  },
);

// Admin monitoring page: websites currently confirmed down.
websiteSchema.index(
  { confirmedStatus: 1, lastCheckedAt: -1 },
  { name: "admin_down_websites", partialFilterExpression: { confirmedStatus: "down" } },
);

const Website = mongoose.model("Website", websiteSchema);

export default Website;
