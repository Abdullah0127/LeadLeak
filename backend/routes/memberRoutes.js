import express from "express";
import { rateLimit } from "express-rate-limit";

import {
  inviteMember,
  leaveWorkspace,
  listInvitations,
  listMembers,
  removeMember,
  resendInvitation,
  revokeInvitation,
  transferOwnership,
  updateMemberRole,
} from "../controllers/memberController.js";
import protect, { requireVerifiedEmail } from "../middleware/authMiddleware.js";
import validateRequest from "../middleware/validateRequest.js";
import {
  getAccountEmailLimit,
  getPasswordCheckLimit,
  limiterOptions,
} from "../config/rateLimits.js";
import {
  inviteMemberSchema,
  transferOwnershipSchema,
  updateMemberRoleSchema,
} from "../utils/accountValidation.js";

// Mounted at /api/organizations/:organizationId
const router = express.Router({ mergeParams: true });

// Invitation emails are limited like other account emails (higher cap,
// since a team may be invited at once).
const inviteLimiter = rateLimit(limiterOptions(getAccountEmailLimit() * 4));
const passwordCheckLimiter = rateLimit(limiterOptions(getPasswordCheckLimit()));

router.use(protect);

// MEMBERS
router.get("/members", listMembers);
router.patch("/members/:memberId", validateRequest(updateMemberRoleSchema), updateMemberRole);
router.delete("/members/:memberId", removeMember);
router.post("/leave", leaveWorkspace);
router.post(
  "/transfer-ownership",
  passwordCheckLimiter,
  validateRequest(transferOwnershipSchema),
  transferOwnership,
);

// INVITATIONS
router.get("/invitations", listInvitations);
router.post(
  "/invitations",
  inviteLimiter,
  requireVerifiedEmail,
  validateRequest(inviteMemberSchema),
  inviteMember,
);
router.post("/invitations/:invitationId/resend", inviteLimiter, resendInvitation);
router.delete("/invitations/:invitationId", revokeInvitation);

export default router;
