import mongoose from "mongoose";

// ==========================================
// CONTACT FORM MONITOR MODEL
// ==========================================

const contactFormMonitorSchema = new mongoose.Schema(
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

    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },

    formUrl: {
      type: String,
      required: true,
      trim: true,
    },

    formType: {
      type: String,
      enum: ["elementor", "contact_form_7", "custom"],
      default: "custom",
    },

    testFields: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },

    successIndicator: {
      type: String,
      trim: true,
      default: "",
    },

    isMonitoringEnabled: {
      type: Boolean,
      default: false,
    },

    lastCheckedAt: {
      type: Date,
      default: null,
    },

    // Result of the most recent test. "blocked" means the form could not
    // be tested automatically (for example it requires a CAPTCHA).
    lastStatus: {
      type: String,
      enum: ["unknown", "working", "failed", "blocked"],
      default: "unknown",
    },

    // Confirmed state used for alerts: a form is only "failed" after
    // FORM_FAILURE_CONFIRMATION_COUNT failed tests in a row.
    confirmedStatus: {
      type: String,
      enum: ["unknown", "working", "failed"],
      default: "unknown",
    },

    consecutiveFailures: {
      type: Number,
      default: 0,
      min: 0,
    },

    // Which <form> on the page to test (index among the page's forms).
    // null = pick the most likely contact form automatically.
    formIndex: {
      type: Number,
      default: null,
      min: 0,
      max: 50,
    },

    // Hours between automatic tests.
    checkIntervalHours: {
      type: Number,
      enum: [1, 6, 12, 24, 48, 168],
      default: 24,
    },

    // ---------- scheduler (see services/jobRunner.js) ----------

    nextCheckAt: {
      type: Date,
      default: null,
    },

    checkLeaseUntil: {
      type: Date,
      default: null,
    },

    // Set while a "Test now" request is running (one at a time per form).
    manualTestStartedAt: {
      type: Date,
      default: null,
    },

    lastResponseTime: {
      type: Number,
      default: null,
    },

    lastError: {
      type: String,
      default: null,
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
  },
  { timestamps: true },
);

// ==========================================
// DATABASE INDEXES
// ==========================================

contactFormMonitorSchema.index({
  organization: 1,
  website: 1,
});

contactFormMonitorSchema.index({
  isMonitoringEnabled: 1,
  lastCheckedAt: 1,
});

// Scheduler: finds due monitors without scanning disabled ones.
contactFormMonitorSchema.index(
  { nextCheckAt: 1 },
  {
    name: "scheduler_due_forms",
    partialFilterExpression: { isMonitoringEnabled: true },
  },
);

// Admin monitoring page: forms currently confirmed failing.
contactFormMonitorSchema.index(
  { confirmedStatus: 1, lastCheckedAt: -1 },
  { name: "admin_failing_forms", partialFilterExpression: { confirmedStatus: "failed" } },
);

// ==========================================
// MODEL
// ==========================================

const ContactFormMonitor = mongoose.model(
  "ContactFormMonitor",
  contactFormMonitorSchema,
);

export default ContactFormMonitor;
