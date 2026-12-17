import mongoose from "mongoose";

import Membership from "../models/Membership.js";

import {
  FormMonitorError,
  claimManualTest,
  createContactFormMonitor,
  deleteContactFormMonitor,
  getContactFormHistory,
  getContactFormMonitor,
  getOrganizationFormMonitors,
  releaseManualTest,
  toPublicMonitor,
  updateContactFormMonitor,
  validateContactFormMonitor,
} from "../services/contactFormMonitoringService.js";
import { runContactFormMonitor } from "../services/contactFormRunService.js";
import { inspectContactFormPage } from "../services/contactFormBrowserService.js";
import { isBrowserPoolFull } from "../services/browserPool.js";
import { BillingError, assertCanUseForms, assertWebsiteCovered } from "../services/billingService.js";

// ==========================================
// CONTACT FORM MONITOR CONTROLLER
// ==========================================
// Access:
// - every active member can view monitors and their history;
// - owners and admins can add, change, delete, inspect and test them
//   (a test sends a real message through the customer's form).

const MANAGER_ROLES = ["owner", "admin"];

const busyResponse = (res) =>
  res.status(503).json({
    success: false,
    code: "BUSY",
    message: "Form testing is busy right now. Please try again in a minute.",
  });

// Sends the error response and returns null when access is denied.
const requireMembership = async (req, res, organizationId, { manage = false } = {}) => {
  if (!mongoose.isValidObjectId(organizationId)) {
    res.status(400).json({ success: false, message: "Invalid organization ID." });
    return null;
  }

  const membership = await Membership.findOne({
    user: req.user._id,
    organization: organizationId,
    status: "active",
  })
    .select("role")
    .lean();

  if (!membership) {
    res.status(403).json({
      success: false,
      message: "You are not an active member of this organization.",
    });
    return null;
  }

  if (manage && !MANAGER_ROLES.includes(membership.role)) {
    res.status(403).json({
      success: false,
      message: "Only workspace owners and admins can manage contact form monitors.",
    });
    return null;
  }

  return membership;
};

const handleError = (res, error, context) => {
  if (error instanceof FormMonitorError) {
    return res.status(error.status).json({
      success: false,
      ...(error.code ? { code: error.code } : {}),
      message: error.message,
    });
  }

  if (error instanceof BillingError) {
    return res.status(error.status).json({ success: false, code: error.code, message: error.message });
  }

  if (error?.code === "BUSY") return busyResponse(res);

  if (error?.code === "WEBSITE_NOT_TESTABLE") {
    return res.status(400).json({ success: false, code: error.code, message: error.message });
  }

  console.error(`${context}:`, error?.message || error);

  return res.status(500).json({
    success: false,
    message: "Something went wrong. Please try again.",
  });
};

const validIds = (res, organizationId, monitorId) => {
  if (!mongoose.isValidObjectId(organizationId) || !mongoose.isValidObjectId(monitorId)) {
    res.status(400).json({ success: false, message: "Invalid monitor or organization ID." });
    return false;
  }
  return true;
};

// ==========================================
// CREATE CONTACT FORM MONITOR
// ==========================================

export const createFormMonitor = async (req, res) => {
  try {
    const { organization } = req.body;

    if (!(await requireMembership(req, res, organization, { manage: true }))) return;

    const monitor = await createContactFormMonitor(req.body);

    return res.status(201).json({
      success: true,
      message: "Contact form monitor created successfully.",
      monitor: toPublicMonitor(monitor),
    });
  } catch (error) {
    return handleError(res, error, "Create Form Monitor Error");
  }
};

// ==========================================
// INSPECT A CONTACT PAGE (find its forms)
// ==========================================

export const inspectFormPage = async (req, res) => {
  try {
    const { organization, website, formUrl } = req.body;

    if (!(await requireMembership(req, res, organization, { manage: true }))) return;

    await assertCanUseForms(organization);

    const { validatedUrl } = await validateContactFormMonitor({
      organization,
      website,
      formUrl,
    });

    if (isBrowserPoolFull()) return busyResponse(res);

    const inspection = await inspectContactFormPage(validatedUrl);

    if (!inspection.success) {
      if (inspection.errorCode === "BUSY") return busyResponse(res);

      return res.status(422).json({
        success: false,
        message: inspection.error,
      });
    }

    return res.status(200).json({ success: true, inspection });
  } catch (error) {
    return handleError(res, error, "Inspect Form Page Error");
  }
};

// ==========================================
// GET ORGANIZATION FORM MONITORS
// ==========================================

export const getOrganizationFormMonitorsController = async (req, res) => {
  try {
    const { organizationId } = req.params;

    if (!(await requireMembership(req, res, organizationId))) return;

    const monitors = await getOrganizationFormMonitors(organizationId, {
      website: req.query.website,
    });

    return res.status(200).json({
      success: true,
      total: monitors.length,
      monitors,
    });
  } catch (error) {
    return handleError(res, error, "List Form Monitors Error");
  }
};

// ==========================================
// GET SINGLE CONTACT FORM MONITOR
// ==========================================

export const getFormMonitor = async (req, res) => {
  try {
    const { monitorId, organizationId } = req.params;

    if (!validIds(res, organizationId, monitorId)) return;
    if (!(await requireMembership(req, res, organizationId))) return;

    const monitor = await getContactFormMonitor(monitorId, organizationId);

    if (!monitor) {
      return res.status(404).json({
        success: false,
        message: "Contact form monitor not found.",
      });
    }

    return res.status(200).json({
      success: true,
      monitor: toPublicMonitor(monitor),
    });
  } catch (error) {
    return handleError(res, error, "Get Form Monitor Error");
  }
};

// ==========================================
// UPDATE CONTACT FORM MONITOR
// ==========================================

export const updateFormMonitor = async (req, res) => {
  try {
    const { monitorId, organizationId } = req.params;

    if (!validIds(res, organizationId, monitorId)) return;
    if (!(await requireMembership(req, res, organizationId, { manage: true }))) return;

    const monitor = await updateContactFormMonitor(monitorId, organizationId, req.body);

    return res.status(200).json({
      success: true,
      message: "Contact form monitor updated.",
      monitor: toPublicMonitor(monitor),
    });
  } catch (error) {
    return handleError(res, error, "Update Form Monitor Error");
  }
};

// ==========================================
// FORM TEST HISTORY
// ==========================================

export const getFormMonitorHistory = async (req, res) => {
  try {
    const { monitorId, organizationId } = req.params;

    if (!validIds(res, organizationId, monitorId)) return;
    if (!(await requireMembership(req, res, organizationId))) return;

    const monitor = await getContactFormMonitor(monitorId, organizationId);

    if (!monitor) {
      return res.status(404).json({ success: false, message: "Contact form monitor not found." });
    }

    const history = await getContactFormHistory(monitor._id, organizationId, {
      limit: req.query.limit,
      page: req.query.page,
    });

    return res.status(200).json({ success: true, ...history });
  } catch (error) {
    return handleError(res, error, "Form History Error");
  }
};

// ==========================================
// TEST CONTACT FORM NOW
// ==========================================
// Default: the test starts in the background and the response (202) comes
// back at once; the dashboard polls the monitor until
// `manualTestStartedAt` is cleared. `?wait=true` waits for the result
// (API clients and tests). A browser test can take up to a minute, which
// is longer than many proxies allow for one request.

export const runContactFormTest = async (req, res) => {
  try {
    const { organizationId, monitorId } = req.params;

    if (!validIds(res, organizationId, monitorId)) return;
    if (!(await requireMembership(req, res, organizationId, { manage: true }))) return;

    const monitor = await getContactFormMonitor(monitorId, organizationId);

    if (!monitor) {
      return res.status(404).json({
        success: false,
        message: "Contact form monitor not found.",
      });
    }

    await assertWebsiteCovered(
      { _id: monitor.website?._id || monitor.website, organization: monitor.organization },
      { forms: true },
    );

    if (isBrowserPoolFull()) return busyResponse(res);

    const claimed = await claimManualTest(monitor._id);

    if (!claimed) {
      return res.status(409).json({
        success: false,
        code: "TEST_IN_PROGRESS",
        message: "A test of this form is already running.",
      });
    }

    const job = runContactFormMonitor(claimed, { trigger: "manual" }).finally(() =>
      releaseManualTest(claimed._id).catch(() => {}),
    );

    if (req.query.wait !== "true") {
      job.catch((error) => {
        if (error?.code !== "BUSY" && error?.code !== "WEBSITE_NOT_TESTABLE") {
          console.error("Background form test error:", error?.message || error);
        }
      });

      return res.status(202).json({
        success: true,
        testing: true,
        message: "The form test has started. Results appear in about a minute.",
        monitor: toPublicMonitor(claimed),
      });
    }

    const { result, check, monitor: updated } = await job;

    return res.status(200).json({
      success: result.result === "working",
      message:
        result.result === "working"
          ? "Contact form test completed successfully."
          : result.result === "blocked"
            ? "This form could not be tested automatically."
            : "Contact form test failed.",
      result,
      check,
      // The claim was released when the job finished.
      monitor: { ...toPublicMonitor(updated), manualTestStartedAt: null },
    });
  } catch (error) {
    return handleError(res, error, "Contact Form Test Error");
  }
};

// ==========================================
// DELETE CONTACT FORM MONITOR
// ==========================================

export const deleteFormMonitor = async (req, res) => {
  try {
    const { monitorId, organizationId } = req.params;

    if (!validIds(res, organizationId, monitorId)) return;
    if (!(await requireMembership(req, res, organizationId, { manage: true }))) return;

    const monitor = await deleteContactFormMonitor(monitorId, organizationId);

    if (!monitor) {
      return res.status(404).json({
        success: false,
        message: "Contact form monitor not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Contact form monitor deleted successfully.",
    });
  } catch (error) {
    return handleError(res, error, "Delete Form Monitor Error");
  }
};
