import express from "express";
import { rateLimit } from "express-rate-limit";

import {
  acceptInvitation,
  getInvitationByToken,
} from "../controllers/memberController.js";
import protect from "../middleware/authMiddleware.js";
import { getTokenLinkLimit, limiterOptions } from "../config/rateLimits.js";

// Mounted at /api/invitations
const router = express.Router();

const tokenLimiter = rateLimit(limiterOptions(getTokenLinkLimit()));

// Public preview for the invitation page (workspace name, role, inviter).
router.get("/:token", tokenLimiter, getInvitationByToken);

// Accept while signed in with the invited address.
router.post("/:token/accept", tokenLimiter, protect, acceptInvitation);

export default router;
