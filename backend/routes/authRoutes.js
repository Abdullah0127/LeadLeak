import express from "express";
import { rateLimit } from "express-rate-limit";

import { registerUser, loginUser } from "../controllers/authController.js";
import {
  confirmEmailChange,
  forgotPassword,
  resendVerification,
  resetPassword,
  verifyEmail,
} from "../controllers/accountController.js";

import protect from "../middleware/authMiddleware.js";
import validateRequest from "../middleware/validateRequest.js";
import {
  getAccountEmailLimit,
  getAuthRouteLimit,
  getTokenLinkLimit,
  limiterOptions,
} from "../config/rateLimits.js";

import { registerSchema, loginSchema } from "../utils/authValidation.js";
import {
  forgotPasswordSchema,
  resetPasswordSchema,
  tokenSchema,
} from "../utils/accountValidation.js";

const router = express.Router();

// AUTHENTICATION RATE LIMITER: 10 requests (see config/rateLimits.js)
const authLimiter = rateLimit(limiterOptions(getAuthRouteLimit()));

// Emails sent on request (forgot password, resend confirmation).
const accountEmailLimiter = rateLimit(limiterOptions(getAccountEmailLimit()));

// One-time link submissions (confirm email, reset password, email change).
const tokenLimiter = rateLimit(limiterOptions(getTokenLinkLimit()));

// REGISTER ROUTE
router.post(
  "/register",
  authLimiter,
  validateRequest(registerSchema),
  registerUser,
);

// LOGIN ROUTE
router.post("/login", authLimiter, validateRequest(loginSchema), loginUser);

// EMAIL VERIFICATION
router.post("/verify-email", tokenLimiter, validateRequest(tokenSchema), verifyEmail);
router.post("/resend-verification", accountEmailLimiter, protect, resendVerification);

// PASSWORD RESET
router.post(
  "/forgot-password",
  accountEmailLimiter,
  validateRequest(forgotPasswordSchema),
  forgotPassword,
);
router.post(
  "/reset-password",
  tokenLimiter,
  validateRequest(resetPasswordSchema),
  resetPassword,
);

// EMAIL CHANGE CONFIRMATION (link sent to the new address)
router.post(
  "/confirm-email-change",
  tokenLimiter,
  validateRequest(tokenSchema),
  confirmEmailChange,
);

export default router;
