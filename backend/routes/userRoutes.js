import express from "express";
import { rateLimit } from "express-rate-limit";

import { getCurrentUser } from "../controllers/userController.js";
import {
  cancelEmailChange,
  changePassword,
  deleteAccount,
  requestEmailChange,
  updateProfile,
} from "../controllers/accountController.js";
import protect from "../middleware/authMiddleware.js";
import validateRequest from "../middleware/validateRequest.js";
import { getPasswordCheckLimit, limiterOptions } from "../config/rateLimits.js";
import {
  changeEmailSchema,
  changePasswordSchema,
  deleteAccountSchema,
  updateProfileSchema,
} from "../utils/accountValidation.js";

const router = express.Router();

// Actions that check the current password.
const passwordCheckLimiter = rateLimit(limiterOptions(getPasswordCheckLimit()));

// GET LOGGED-IN USER
router.get("/me", protect, getCurrentUser);

// PROFILE
router.patch("/me", protect, validateRequest(updateProfileSchema), updateProfile);

// PASSWORD (ends other sessions)
router.patch(
  "/me/password",
  passwordCheckLimiter,
  protect,
  validateRequest(changePasswordSchema),
  changePassword,
);

// EMAIL CHANGE (confirmed through a link sent to the new address)
router.post(
  "/me/email",
  passwordCheckLimiter,
  protect,
  validateRequest(changeEmailSchema),
  requestEmailChange,
);
router.delete("/me/email", protect, cancelEmailChange);

// DELETE ACCOUNT (soft delete)
router.delete(
  "/me",
  passwordCheckLimiter,
  protect,
  validateRequest(deleteAccountSchema),
  deleteAccount,
);

export default router;
