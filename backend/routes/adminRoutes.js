import express from "express";
import { rateLimit } from "express-rate-limit";

import protect from "../middleware/authMiddleware.js";
import validateRequest from "../middleware/validateRequest.js";
import { requirePlatformAdmin } from "../middleware/platformAdmin.js";
import { getAdminRequestLimit, limiterOptions } from "../config/rateLimits.js";
import {
  extendTrialSchema,
  grantPlanSchema,
  paymentReviewSchema,
  reasonSchema,
  suspendSchema,
} from "../utils/adminValidation.js";
import {
  audit,
  monitoring,
  overview,
  paymentApprove,
  paymentReject,
  payments,
  userDetail,
  userPasswordReset,
  userSuspend,
  userUnsuspend,
  userVerifyEmail,
  users,
  workspaceDetail,
  workspaceExtendTrial,
  workspaceGrantPlan,
  workspaceSuspend,
  workspaceUnsuspend,
  workspaces,
} from "../controllers/adminController.js";

// ==========================================
// PLATFORM ADMIN ROUTES (/api/admin)
// ==========================================
// LeadLeak staff only (PLATFORM_ADMIN_EMAILS). Everyone else, signed in or
// not, gets the same 404 as an unknown route, so the admin API's existence
// is not advertised.

const router = express.Router();

router.use(protect, requirePlatformAdmin);
router.use(
  rateLimit({
    ...limiterOptions(getAdminRequestLimit()),
    keyGenerator: (req) => `admin:${req.user._id}`,
  }),
);

router.get("/overview", overview);

router.get("/users", users);
router.get("/users/:userId", userDetail);
router.post("/users/:userId/suspend", validateRequest(suspendSchema), userSuspend);
router.post("/users/:userId/unsuspend", validateRequest(reasonSchema), userUnsuspend);
router.post("/users/:userId/verify-email", userVerifyEmail);
router.post("/users/:userId/password-reset", userPasswordReset);

router.get("/workspaces", workspaces);
router.get("/workspaces/:organizationId", workspaceDetail);
router.post("/workspaces/:organizationId/suspend", validateRequest(suspendSchema), workspaceSuspend);
router.post("/workspaces/:organizationId/unsuspend", validateRequest(reasonSchema), workspaceUnsuspend);
router.post("/workspaces/:organizationId/extend-trial", validateRequest(extendTrialSchema), workspaceExtendTrial);
router.post("/workspaces/:organizationId/grant-plan", validateRequest(grantPlanSchema), workspaceGrantPlan);

router.get("/payments", payments);
router.post("/payments/:paymentId/approve", validateRequest(paymentReviewSchema), paymentApprove);
router.post("/payments/:paymentId/reject", validateRequest(paymentReviewSchema), paymentReject);

router.get("/monitoring", monitoring);
router.get("/audit", audit);

export default router;
