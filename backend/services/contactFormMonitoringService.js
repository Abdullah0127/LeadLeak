import mongoose from "mongoose";

import ContactFormMonitor from "../models/ContactFormMonitor.js";
import ContactFormCheck from "../models/ContactFormCheck.js";
import Website from "../models/Website.js";

import { validatePublicWebsite } from "../utils/websiteSecurity.js";
import { envInt } from "../utils/concurrency.js";
import { withJitter } from "./jobRunner.js";
import { isLoopbackAllowed } from "./contactFormBrowserService.js";
import { assertCanUseForms, assertWebsiteCovered } from "./billingService.js";

// ==========================================
// CONTACT FORM MONITORING SERVICE
// ==========================================

export const MAX_FORMS_PER_WEBSITE = envInt("MAX_FORMS_PER_WEBSITE", 20, { min: 1, max: 500 });

const ALLOWED_FORM_TYPES = ["elementor", "contact_form_7", "custom"];

// Fields returned to the dashboard (internal scheduler fields left out).
const PUBLIC_FIELDS =
  "organization website name formUrl formType formIndex testFields successIndicator isMonitoringEnabled checkIntervalHours lastCheckedAt lastStatus confirmedStatus consecutiveFailures lastResponseTime lastError nextCheckAt manualTestStartedAt createdAt updatedAt";

export class FormMonitorError extends Error {
  constructor(message, status = 400, code = undefined) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const sameSite = (a, b) => {
  const strip = (host) => host.toLowerCase().replace(/^www\./, "");
  return strip(a) === strip(b);
};

// ==========================================
// VALIDATE FORM MONITOR CONFIGURATION
// ==========================================

export const validateContactFormMonitor = async ({
  organization,
  website,
  name,
  formUrl,
  formType = "custom",
}) => {
  if (!organization || !mongoose.isValidObjectId(organization)) {
    throw new FormMonitorError("Valid organization ID is required.");
  }

  if (!website || !mongoose.isValidObjectId(website)) {
    throw new FormMonitorError("Valid website ID is required.");
  }

  if (name !== undefined && (!name || !String(name).trim())) {
    throw new FormMonitorError("Form monitor name is required.");
  }

  if (!formUrl || !String(formUrl).trim()) {
    throw new FormMonitorError("Form URL is required.");
  }

  if (!ALLOWED_FORM_TYPES.includes(formType)) {
    throw new FormMonitorError("Invalid contact form type.");
  }

  // ==========================================
  // VERIFY WEBSITE OWNERSHIP
  // ==========================================

  const websiteRecord = await Website.findOne({
    _id: website,
    organization,
    verificationStatus: "verified",
    isArchived: { $ne: true },
  });

  if (!websiteRecord) {
    throw new FormMonitorError("Verified website not found for this organization.", 404);
  }

  // ==========================================
  // VALIDATE FORM URL SECURITY
  // ==========================================

  let validatedUrl;
  try {
    // Loopback pages are accepted only under NODE_ENV=test (automated
    // suite and isolated QA); everywhere else the URL must be public.
    validatedUrl = isLoopbackAllowed(formUrl)
      ? new URL(formUrl)
      : await validatePublicWebsite(formUrl);
  } catch (error) {
    throw new FormMonitorError(error.message || "Form URL failed security validation.");
  }

  if (!validatedUrl) {
    throw new FormMonitorError("Form URL failed security validation.");
  }

  // ==========================================
  // ENSURE FORM URL BELONGS TO WEBSITE
  // ==========================================
  // "www." is ignored, so example.com and www.example.com match.

  const websiteHost = new URL(websiteRecord.url).hostname;
  const formHost = new URL(validatedUrl).hostname;

  if (!sameSite(websiteHost, formHost)) {
    throw new FormMonitorError("Form URL must belong to the monitored website.");
  }

  return {
    websiteRecord,
    validatedUrl: validatedUrl.toString(),
  };
};

// ==========================================
// CREATE CONTACT FORM MONITOR
// ==========================================

const pickSettings = (data) => {
  const settings = {};
  for (const key of ["formIndex", "checkIntervalHours", "successIndicator", "testFields", "formType"]) {
    if (data[key] !== undefined) settings[key] = data[key];
  }
  return settings;
};

export const createContactFormMonitor = async (data) => {
  const { organization, website, name, formUrl, formType = "custom" } = data;

  // Plan first: no point resolving URLs for a plan without form monitoring.
  await assertCanUseForms(organization);

  const { validatedUrl, websiteRecord } = await validateContactFormMonitor({
    organization,
    website,
    name,
    formUrl,
    formType,
  });

  // Plan: Pro/Agency only, and the website must be within the plan's limit.
  await assertWebsiteCovered(websiteRecord, { forms: true });

  const existing = await ContactFormMonitor.countDocuments({
    organization,
    website,
    isArchived: { $ne: true },
  });

  if (existing >= MAX_FORMS_PER_WEBSITE) {
    throw new FormMonitorError(
      `A website can have at most ${MAX_FORMS_PER_WEBSITE} contact form monitors.`,
      409,
      "FORM_LIMIT_REACHED",
    );
  }

  const enable = data.isMonitoringEnabled === true;

  return ContactFormMonitor.create({
    organization,
    website,
    name: String(name).trim(),
    formUrl: validatedUrl,
    formType,
    ...pickSettings(data),
    isMonitoringEnabled: enable,
    nextCheckAt: enable ? withJitter(new Date(), 60 * 1000) : null,
    lastStatus: "unknown",
  });
};

// ==========================================
// UPDATE CONTACT FORM MONITOR
// ==========================================

export const updateContactFormMonitor = async (monitorId, organizationId, changes) => {
  const monitor = await ContactFormMonitor.findOne({
    _id: monitorId,
    organization: organizationId,
    isArchived: { $ne: true },
  });

  if (!monitor) {
    throw new FormMonitorError("Contact form monitor not found.", 404);
  }

  const update = pickSettings(changes);

  if (changes.name !== undefined) update.name = changes.name.trim();

  if (changes.formUrl !== undefined && changes.formUrl !== monitor.formUrl) {
    const { validatedUrl } = await validateContactFormMonitor({
      organization: organizationId,
      website: monitor.website,
      formUrl: changes.formUrl,
      formType: changes.formType || monitor.formType,
    });

    // A different page is a different form: start its status fresh.
    Object.assign(update, {
      formUrl: validatedUrl,
      lastStatus: "unknown",
      confirmedStatus: "unknown",
      consecutiveFailures: 0,
      lastError: null,
    });

    if (changes.formIndex === undefined) update.formIndex = null;
  }

  if (changes.isMonitoringEnabled !== undefined) {
    if (changes.isMonitoringEnabled) {
      const website = await Website.exists({
        _id: monitor.website,
        verificationStatus: "verified",
        isArchived: { $ne: true },
      });

      if (!website) {
        throw new FormMonitorError("Verify the website before turning on form monitoring.");
      }

      await assertWebsiteCovered({ _id: monitor.website, organization: monitor.organization }, { forms: true });

      if (!monitor.isMonitoringEnabled) {
        update.nextCheckAt = withJitter(new Date(), 60 * 1000);
        update.checkLeaseUntil = null;
      }
    }

    update.isMonitoringEnabled = changes.isMonitoringEnabled;
  }

  // A shorter interval takes effect now instead of after the old one.
  if (
    changes.checkIntervalHours !== undefined &&
    monitor.isMonitoringEnabled &&
    monitor.nextCheckAt &&
    update.nextCheckAt === undefined
  ) {
    const soonest = new Date(Date.now() + changes.checkIntervalHours * 60 * 60 * 1000);
    if (monitor.nextCheckAt > soonest) update.nextCheckAt = soonest;
  }

  return ContactFormMonitor.findByIdAndUpdate(
    monitor._id,
    { $set: update },
    { returnDocument: "after", runValidators: true },
  )
    .select(PUBLIC_FIELDS)
    .populate("website", "name url");
};

// ==========================================
// GET ORGANIZATION FORM MONITORS
// ==========================================

export const getOrganizationFormMonitors = async (organizationId, { website } = {}) => {
  if (!mongoose.isValidObjectId(organizationId)) {
    throw new FormMonitorError("Invalid organization ID.");
  }

  const filter = {
    organization: organizationId,
    isArchived: { $ne: true },
  };

  if (website) {
    if (!mongoose.isValidObjectId(website)) {
      throw new FormMonitorError("Invalid website ID.");
    }
    filter.website = website;
  }

  return ContactFormMonitor.find(filter)
    .select(PUBLIC_FIELDS)
    .populate("website", "name url")
    .sort({ createdAt: -1 })
    .limit(500)
    .lean();
};

// ==========================================
// GET SINGLE FORM MONITOR
// ==========================================

export const getContactFormMonitor = async (monitorId, organizationId) => {
  if (
    !mongoose.isValidObjectId(monitorId) ||
    !mongoose.isValidObjectId(organizationId)
  ) {
    throw new FormMonitorError("Invalid ID.");
  }

  return ContactFormMonitor.findOne({
    _id: monitorId,
    organization: organizationId,
    isArchived: { $ne: true },
  }).populate("website", "name url");
};

export const toPublicMonitor = (monitor) => {
  if (!monitor) return monitor;
  const plain = typeof monitor.toObject === "function" ? monitor.toObject() : { ...monitor };
  delete plain.checkLeaseUntil;
  delete plain.__v;
  return plain;
};

// ==========================================
// FORM TEST HISTORY
// ==========================================

export const getContactFormHistory = async (monitorId, organizationId, { limit = 20, page = 1 } = {}) => {
  const safeLimit = Math.min(100, Math.max(1, Number.parseInt(limit, 10) || 20));
  const safePage = Math.max(1, Number.parseInt(page, 10) || 1);

  const filter = { contactFormMonitor: monitorId, organization: organizationId };

  const [checks, total] = await Promise.all([
    ContactFormCheck.find(filter)
      .sort({ testedAt: -1 })
      .skip((safePage - 1) * safeLimit)
      .limit(safeLimit)
      .select("status trigger responseTime httpStatus submitStatus successMessage error errorCode detection testedAt")
      .lean(),
    ContactFormCheck.countDocuments(filter),
  ]);

  return {
    checks,
    total,
    page: safePage,
    totalPages: Math.max(1, Math.ceil(total / safeLimit)),
  };
};

// ==========================================
// DELETE CONTACT FORM MONITOR
// ==========================================

export const deleteContactFormMonitor = async (monitorId, organizationId) => {
  if (
    !mongoose.isValidObjectId(monitorId) ||
    !mongoose.isValidObjectId(organizationId)
  ) {
    throw new FormMonitorError("Invalid ID.");
  }

  return ContactFormMonitor.findOneAndUpdate(
    {
      _id: monitorId,
      organization: organizationId,
      isArchived: { $ne: true },
    },
    {
      $set: {
        isArchived: true,
        archivedAt: new Date(),
        isMonitoringEnabled: false,
      },
    },
    { returnDocument: "after" },
  );
};

// ==========================================
// MANUAL TEST CLAIM
// ==========================================
// Only one "Test now" per form at a time, across all servers. A claim
// older than MANUAL_TEST_STALE_MS (crashed process) can be taken over.

const MANUAL_TEST_STALE_MS = 3 * 60 * 1000;

export const claimManualTest = (monitorId) => {
  const now = new Date();

  return ContactFormMonitor.findOneAndUpdate(
    {
      _id: monitorId,
      isArchived: { $ne: true },
      $or: [
        { manualTestStartedAt: null },
        { manualTestStartedAt: { $lte: new Date(now.getTime() - MANUAL_TEST_STALE_MS) } },
      ],
    },
    { $set: { manualTestStartedAt: now } },
    { returnDocument: "after" },
  ).populate("website", "name url");
};

export const releaseManualTest = (monitorId) =>
  ContactFormMonitor.updateOne({ _id: monitorId }, { $set: { manualTestStartedAt: null } });
