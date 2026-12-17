import ContactFormCheck from "../models/ContactFormCheck.js";
import ContactFormMonitor from "../models/ContactFormMonitor.js";
import Website from "../models/Website.js";
import Organization from "../models/Organization.js";

import { submitContactForm } from "./contactFormBrowserService.js";
import { createFormFailedAlert, createFormRecoveredAlert } from "./alertService.js";
import { BusyError, envInt } from "../utils/concurrency.js";

// ==========================================
// CONTACT FORM TEST RUNS
// ==========================================
// Shared by "Test now" and the automatic scheduler:
//   run the browser test -> save history -> update the confirmed state ->
//   create a form_failed / form_recovered alert on a confirmed change.
//
// A form counts as failed only after FORM_FAILURE_CONFIRMATION_COUNT failed
// tests in a row (default 2), so one slow page load never wakes anyone up.
// After a first failure the scheduler re-tests sooner (FORM_RETRY_MINUTES)
// instead of waiting a whole interval.

export const FORM_FAILURE_CONFIRMATION_COUNT = envInt("FORM_FAILURE_CONFIRMATION_COUNT", 2, {
  min: 1,
  max: 10,
});

export const FORM_RETRY_MINUTES = envInt("FORM_RETRY_MINUTES", 15, { min: 1, max: 1440 });

// The confirmed status before this result is applied. "unknown" also
// matches documents created before the field existed.
const confirmedFilter = (status) =>
  status === "unknown" ? { $in: ["unknown", null] } : status;

export const nextConfirmedState = (monitor, resultStatus) => {
  const previous = monitor.confirmedStatus || "unknown";
  let consecutiveFailures = Number(monitor.consecutiveFailures) || 0;
  let confirmed = previous;

  if (resultStatus === "working") {
    consecutiveFailures = 0;
    confirmed = "working";
  } else if (resultStatus === "failed") {
    consecutiveFailures += 1;
    if (consecutiveFailures >= FORM_FAILURE_CONFIRMATION_COUNT) confirmed = "failed";
  }
  // "blocked" changes nothing: the form could not be tested at all.

  return { previous, confirmed, consecutiveFailures };
};

// Saves a result and applies the state machine. Returns the saved check,
// the updated monitor and the alert type that was raised (if any).
export const recordContactFormResult = async (monitor, result, { trigger = "manual", website = null } = {}) => {
  const status = ["working", "failed", "blocked"].includes(result.result) ? result.result : "failed";
  const testedAt = new Date();

  const check = await ContactFormCheck.create({
    organization: monitor.organization,
    website: monitor.website?._id || monitor.website,
    contactFormMonitor: monitor._id,
    status,
    trigger,
    responseTime: result.responseTime ?? null,
    httpStatus: result.pageStatus ?? null,
    submitStatus: result.submitStatus ?? null,
    successMessage: (result.successMessage || "").slice(0, 500),
    error: status === "working" ? null : (result.error || "Contact form test failed.").slice(0, 500),
    errorCode: result.errorCode || null,
    detection: result.detection || null,
    testedAt,
  });

  const { previous, confirmed, consecutiveFailures } = nextConfirmedState(monitor, status);

  const fields = {
    lastCheckedAt: testedAt,
    lastStatus: status,
    lastResponseTime: result.responseTime ?? null,
    lastError: status === "working" ? null : check.error,
    consecutiveFailures,
    confirmedStatus: confirmed,
  };

  // Conditional on the previous confirmed state: if two tests of the same
  // form finish at once (e.g. "Test now" during a scheduled run), only one
  // of them can make the transition, so the alert is never sent twice.
  let updated = await ContactFormMonitor.findOneAndUpdate(
    { _id: monitor._id, confirmedStatus: confirmedFilter(previous) },
    { $set: fields },
    { returnDocument: "after" },
  );

  let transitioned = Boolean(updated);

  if (!updated) {
    transitioned = false;
    updated = await ContactFormMonitor.findOneAndUpdate(
      { _id: monitor._id },
      {
        $set: {
          lastCheckedAt: fields.lastCheckedAt,
          lastStatus: fields.lastStatus,
          lastResponseTime: fields.lastResponseTime,
          lastError: fields.lastError,
        },
      },
      { returnDocument: "after" },
    );
  }

  let alertType = null;

  if (transitioned && updated) {
    try {
      const websiteRecord =
        website || (await Website.findById(updated.website).select("name url").lean());

      if (previous !== "failed" && confirmed === "failed") {
        await createFormFailedAlert(updated, websiteRecord, check.error);
        alertType = "form_failed";
      } else if (previous === "failed" && confirmed === "working") {
        await createFormRecoveredAlert(updated, websiteRecord);
        alertType = "form_recovered";
      }
    } catch (error) {
      // Alert problems must never lose the test result.
      console.error("Contact form alert error:", error.message);
    }
  }

  return { check, monitor: updated, alertType };
};

// Finds the website a monitor may be tested against (verified, active).
const loadTestableWebsite = async (monitor) => {
  const website = await Website.findOne({
    _id: monitor.website?._id || monitor.website,
    organization: monitor.organization,
    verificationStatus: "verified",
    isArchived: { $ne: true },
  })
    .select("name url organization")
    .lean();

  if (!website) return null;

  const organization = await Organization.findOne({ _id: monitor.organization, isActive: true, suspendedAt: null })
    .select("_id")
    .lean();

  return organization ? website : null;
};

// Runs one test. Throws BusyError when the browser queue is full.
export const runContactFormMonitor = async (monitor, { trigger = "manual" } = {}) => {
  const website = await loadTestableWebsite(monitor);

  if (!website) {
    const error = new Error("This form's website is not verified or no longer exists.");
    error.code = "WEBSITE_NOT_TESTABLE";
    throw error;
  }

  const result = await submitContactForm(monitor.formUrl, {
    formIndex: monitor.formIndex ?? null,
    testFields: monitor.testFields && typeof monitor.testFields === "object" ? monitor.testFields : {},
    successIndicator: monitor.successIndicator || "",
  });

  if (result.busy) {
    throw new BusyError(result.error);
  }

  const recorded = await recordContactFormResult(monitor, result, { trigger, website });

  return { result, ...recorded };
};

// When the scheduler should test this monitor next.
export const nextFormCheckAt = (monitor, { status, now = new Date() } = {}) => {
  const failingUnconfirmed =
    status === "failed" && monitor.confirmedStatus !== "failed";

  const minutes = failingUnconfirmed
    ? FORM_RETRY_MINUTES
    : (Number(monitor.checkIntervalHours) || 24) * 60;

  return new Date(now.getTime() + minutes * 60 * 1000);
};
