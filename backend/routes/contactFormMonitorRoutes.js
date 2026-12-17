import express from "express";
import { rateLimit } from "express-rate-limit";

import protect, { requireVerifiedEmail } from "../middleware/authMiddleware.js";
import validateRequest from "../middleware/validateRequest.js";
import { getFormTestLimit, limiterOptions } from "../config/rateLimits.js";
import {
  createFormMonitorSchema,
  inspectFormSchema,
  updateFormMonitorSchema,
} from "../utils/contactFormValidation.js";

import {
  createFormMonitor,
  deleteFormMonitor,
  getFormMonitor,
  getFormMonitorHistory,
  getOrganizationFormMonitorsController,
  inspectFormPage,
  runContactFormTest,
  updateFormMonitor,
} from "../controllers/contactFormMonitorController.js";

// ==========================================
// CONTACT FORM MONITOR ROUTES
// ==========================================

const router = express.Router();

// Tests and inspections open a real browser, so they are limited per user
// (after `protect`, which identifies the user).
const browserLimiter = rateLimit({
  ...limiterOptions(getFormTestLimit()),
  keyGenerator: (req) => `user:${req.user._id}`,
  message: {
    success: false,
    message: "Too many form tests. Please wait a few minutes and try again.",
  },
});

// ==========================================
// CREATE FORM MONITOR
// ==========================================

router.post(
  "/",
  protect,
  requireVerifiedEmail,
  validateRequest(createFormMonitorSchema),
  createFormMonitor,
);

// ==========================================
// FIND THE FORMS ON A PAGE
// ==========================================

router.post(
  "/inspect",
  protect,
  browserLimiter,
  validateRequest(inspectFormSchema),
  inspectFormPage,
);

// ==========================================
// GET ORGANIZATION FORM MONITORS
// ==========================================

router.get(
  "/organization/:organizationId",
  protect,
  getOrganizationFormMonitorsController,
);

// Compatibility route for clients that omit "/organization".
router.get(
  "/:organizationId",
  protect,
  getOrganizationFormMonitorsController,
);

// ==========================================
// SINGLE FORM MONITOR
// ==========================================

router.get("/:organizationId/:monitorId", protect, getFormMonitor);

router.patch(
  "/:organizationId/:monitorId",
  protect,
  validateRequest(updateFormMonitorSchema),
  updateFormMonitor,
);

router.delete("/:organizationId/:monitorId", protect, deleteFormMonitor);

router.get("/:organizationId/:monitorId/history", protect, getFormMonitorHistory);

// ==========================================
// TEST CONTACT FORM NOW
// ==========================================

router.post(
  "/:organizationId/:monitorId/test",
  protect,
  browserLimiter,
  runContactFormTest,
);

export default router;
