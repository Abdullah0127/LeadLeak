import mongoose from "mongoose";

import { historyRetentionSeconds } from "../config/retention.js";

// ==========================================
// CONTACT FORM CHECK HISTORY MODEL
// ==========================================

const contactFormCheckSchema = new mongoose.Schema(
  {
    organization: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
    },

    website: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Website",
      required: true,
    },

    contactFormMonitor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ContactFormMonitor",
      required: true,
    },

    status: {
      type: String,
      enum: ["working", "failed", "blocked"],
      required: true,
    },

    // "manual" (Test now) or "scheduled".
    trigger: {
      type: String,
      enum: ["manual", "scheduled"],
      default: "manual",
    },

    // Short machine-readable reason, e.g. CAPTCHA_DETECTED, NO_CONFIRMATION.
    errorCode: {
      type: String,
      default: null,
    },

    // How success or failure was detected (indicator, cf7, elementor, ...).
    detection: {
      type: String,
      default: null,
    },

    // HTTP status of the submission request, when one was observed.
    submitStatus: {
      type: Number,
      default: null,
    },

    responseTime: {
      type: Number,
      default: null,
    },

    httpStatus: {
      type: Number,
      default: null,
    },

    successMessage: {
      type: String,
      default: "",
    },

    error: {
      type: String,
      default: null,
    },

    testedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true },
);

// ==========================================
// DATABASE INDEXES
// ==========================================

contactFormCheckSchema.index({
  contactFormMonitor: 1,
  testedAt: -1,
});

contactFormCheckSchema.index({
  organization: 1,
  testedAt: -1,
});

// Optional automatic clean-up of old history (see config/retention.js).
const retentionSeconds = historyRetentionSeconds();
if (retentionSeconds) {
  contactFormCheckSchema.index(
    { testedAt: 1 },
    { expireAfterSeconds: retentionSeconds, name: "history_retention" },
  );
}

// ==========================================
// MODEL
// ==========================================

const ContactFormCheck = mongoose.model(
  "ContactFormCheck",
  contactFormCheckSchema,
);

export default ContactFormCheck;
