import crypto from "node:crypto";

import User from "../models/User.js";
import Membership from "../models/Membership.js";
import Invitation from "../models/Invitation.js";
import generateToken from "../utils/generateToken.js";
import {
  consumeAuthToken,
  issueAuthToken,
  secondsUntilResendAllowed,
} from "../services/authTokenService.js";
import {
  sendEmailChangeConfirmation,
  sendEmailChangeNotice,
  sendPasswordChangedNotice,
  sendPasswordResetEmail,
  sendVerificationEmail,
} from "../services/accountEmailService.js";
import { deactivateWorkspace } from "../services/workspaceService.js";

// ==========================================
// ACCOUNT CONTROLLER
// ==========================================
// Email verification, password reset, profile, password and email changes,
// and account deletion. One-time links are handled by authTokenService.

const RESEND_COOLDOWN_SECONDS = 60;

const fail = (res, status, message, extra = {}) =>
  res.status(status).json({ success: false, message, ...extra });

const serverError = (res, label, error, message) => {
  console.error(`${label}:`, error.message);
  return fail(res, 500, message);
};

// Sends an email without failing the request when delivery has a problem.
const trySend = async (label, send) => {
  try {
    await send();
    return true;
  } catch (error) {
    console.error(`${label} email error:`, error.message);
    return false;
  }
};

// ========================================
// VERIFY EMAIL (public, token from the email link)
// ========================================
export const verifyEmail = async (req, res) => {
  try {
    const record = await consumeAuthToken({
      rawToken: req.body.token,
      purpose: "email_verification",
    });

    if (!record) {
      return fail(res, 400, "This confirmation link is invalid or has expired. Request a new one from your account.");
    }

    const user = await User.findById(record.user);

    // The link must belong to the address the account still uses.
    if (!user || !user.isActive || user.email !== record.email) {
      return fail(res, 400, "This confirmation link is no longer valid.");
    }

    if (user.emailVerified === false) {
      user.emailVerified = true;
      user.emailVerifiedAt = new Date();
      await user.save();
    }

    return res.status(200).json({
      success: true,
      message: "Your email address is confirmed.",
      user: user.toPublicJSON(),
    });
  } catch (error) {
    return serverError(res, "Verify Email Error", error, "Unable to confirm your email address.");
  }
};

// ========================================
// RESEND VERIFICATION EMAIL (signed in)
// ========================================
export const resendVerification = async (req, res) => {
  try {
    const user = req.user;

    if (user.isEmailVerified()) {
      return res.status(200).json({
        success: true,
        alreadyVerified: true,
        message: "Your email address is already confirmed.",
      });
    }

    const waitSeconds = await secondsUntilResendAllowed({
      userId: user._id,
      purpose: "email_verification",
      cooldownSeconds: RESEND_COOLDOWN_SECONDS,
    });

    if (waitSeconds > 0) {
      return fail(res, 429, `Please wait ${waitSeconds} seconds before requesting another email.`, {
        retryAfterSeconds: waitSeconds,
      });
    }

    const rawToken = await issueAuthToken({
      userId: user._id,
      purpose: "email_verification",
      email: user.email,
    });

    const sent = await trySend("Verification", () => sendVerificationEmail(user, rawToken));

    if (!sent) {
      return fail(res, 503, "We couldn't send the email right now. Please try again in a few minutes.");
    }

    return res.status(200).json({
      success: true,
      message: `We sent a new confirmation link to ${user.email}.`,
    });
  } catch (error) {
    return serverError(res, "Resend Verification Error", error, "Unable to send a confirmation email.");
  }
};

// ========================================
// FORGOT PASSWORD (public)
// ========================================
// Always answers the same way so the response never reveals whether an
// account exists for the address.
export const forgotPassword = async (req, res) => {
  const genericResponse = {
    success: true,
    message: "If an account exists for that email, we've sent a link to reset the password.",
  };

  try {
    const user = await User.findOne({ email: req.body.email, isActive: true });

    if (user) {
      const waitSeconds = await secondsUntilResendAllowed({
        userId: user._id,
        purpose: "password_reset",
        cooldownSeconds: RESEND_COOLDOWN_SECONDS,
      });

      if (waitSeconds === 0) {
        const rawToken = await issueAuthToken({ userId: user._id, purpose: "password_reset" });
        await trySend("Password reset", () => sendPasswordResetEmail(user, rawToken));
      }
    }

    return res.status(200).json(genericResponse);
  } catch (error) {
    console.error("Forgot Password Error:", error.message);
    // Same answer on failure, to avoid revealing anything.
    return res.status(200).json(genericResponse);
  }
};

// ========================================
// RESET PASSWORD (public, token from the email link)
// ========================================
export const resetPassword = async (req, res) => {
  try {
    const record = await consumeAuthToken({
      rawToken: req.body.token,
      purpose: "password_reset",
    });

    if (!record) {
      return fail(res, 400, "This reset link is invalid or has expired. Request a new one.");
    }

    const user = await User.findById(record.user);

    if (!user || !user.isActive) {
      return fail(res, 400, "This reset link is no longer valid.");
    }

    user.password = req.body.password;
    user.passwordChangedAt = new Date();

    // Using a link sent to the inbox also proves the address works.
    if (user.emailVerified === false) {
      user.emailVerified = true;
      user.emailVerifiedAt = new Date();
    }

    await user.save();

    await trySend("Password changed", () => sendPasswordChangedNotice(user));

    return res.status(200).json({
      success: true,
      message: "Your password has been reset. Please log in with your new password.",
    });
  } catch (error) {
    return serverError(res, "Reset Password Error", error, "Unable to reset your password.");
  }
};

// ========================================
// CONFIRM EMAIL CHANGE (public, token from the email link)
// ========================================
export const confirmEmailChange = async (req, res) => {
  try {
    const record = await consumeAuthToken({
      rawToken: req.body.token,
      purpose: "email_change",
    });

    if (!record) {
      return fail(res, 400, "This confirmation link is invalid or has expired.");
    }

    const user = await User.findById(record.user);

    if (!user || !user.isActive || user.pendingEmail !== record.email) {
      return fail(res, 400, "This email change is no longer pending.");
    }

    const taken = await User.exists({ email: record.email, _id: { $ne: user._id } });

    if (taken) {
      user.pendingEmail = null;
      await user.save();
      return fail(res, 409, "That email address is now used by another account.");
    }

    user.email = record.email;
    user.pendingEmail = null;
    user.emailVerified = true;
    user.emailVerifiedAt = new Date();
    await user.save();

    return res.status(200).json({
      success: true,
      message: "Your email address has been updated.",
      user: user.toPublicJSON(),
    });
  } catch (error) {
    if (error?.code === 11000) {
      return fail(res, 409, "That email address is now used by another account.");
    }
    return serverError(res, "Confirm Email Change Error", error, "Unable to update your email address.");
  }
};

// ========================================
// UPDATE PROFILE (signed in)
// ========================================
export const updateProfile = async (req, res) => {
  try {
    const user = req.user;
    user.name = req.body.name;
    await user.save();

    return res.status(200).json({
      success: true,
      message: "Profile updated.",
      user: user.toPublicJSON(),
    });
  } catch (error) {
    return serverError(res, "Update Profile Error", error, "Unable to update your profile.");
  }
};

// ========================================
// CHANGE PASSWORD (signed in)
// ========================================
// Ends every other session; this device receives a fresh token.
export const changePassword = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select("+password");

    if (!user || !(await user.comparePassword(req.body.currentPassword))) {
      return fail(res, 400, "Your current password is incorrect.", {
        errors: [{ field: "currentPassword", message: "Your current password is incorrect." }],
      });
    }

    user.password = req.body.newPassword;
    user.passwordChangedAt = new Date();
    await user.save();

    await trySend("Password changed", () => sendPasswordChangedNotice(user));

    return res.status(200).json({
      success: true,
      message: "Password changed. Other devices have been signed out.",
      token: generateToken(user._id),
      user: user.toPublicJSON(),
    });
  } catch (error) {
    return serverError(res, "Change Password Error", error, "Unable to change your password.");
  }
};

// ========================================
// REQUEST EMAIL CHANGE (signed in)
// ========================================
export const requestEmailChange = async (req, res) => {
  try {
    const { newEmail, password } = req.body;
    const user = await User.findById(req.user._id).select("+password");

    if (!user || !(await user.comparePassword(password))) {
      return fail(res, 400, "Your password is incorrect.", {
        errors: [{ field: "password", message: "Your password is incorrect." }],
      });
    }

    if (newEmail === user.email) {
      return fail(res, 400, "That is already your email address.");
    }

    if (await User.exists({ email: newEmail })) {
      return fail(res, 409, "That email address is already used by another account.");
    }

    user.pendingEmail = newEmail;
    await user.save();

    const rawToken = await issueAuthToken({
      userId: user._id,
      purpose: "email_change",
      email: newEmail,
    });

    const sent = await trySend("Email change", () =>
      sendEmailChangeConfirmation(user, newEmail, rawToken),
    );
    await trySend("Email change notice", () => sendEmailChangeNotice(user, newEmail));

    if (!sent) {
      return fail(res, 503, "We couldn't send the confirmation email. Please try again later.");
    }

    return res.status(200).json({
      success: true,
      message: `We sent a confirmation link to ${newEmail}. Your email changes once you confirm it.`,
      user: user.toPublicJSON(),
    });
  } catch (error) {
    return serverError(res, "Request Email Change Error", error, "Unable to start the email change.");
  }
};

// Cancels a pending email change.
export const cancelEmailChange = async (req, res) => {
  try {
    const user = req.user;
    user.pendingEmail = null;
    await user.save();

    return res.status(200).json({
      success: true,
      message: "Email change cancelled.",
      user: user.toPublicJSON(),
    });
  } catch (error) {
    return serverError(res, "Cancel Email Change Error", error, "Unable to cancel the email change.");
  }
};

// ========================================
// DELETE ACCOUNT (signed in, soft delete)
// ========================================
// Blocked while the user owns a workspace that has other active members.
// Otherwise owned workspaces are closed the same way workspace deletion
// works, memberships end, and the account is deactivated and anonymised.
export const deleteAccount = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select("+password");

    if (!user || !(await user.comparePassword(req.body.password))) {
      return fail(res, 400, "Your password is incorrect.", {
        errors: [{ field: "password", message: "Your password is incorrect." }],
      });
    }

    const ownedMemberships = await Membership.find({
      user: user._id,
      role: "owner",
      status: "active",
    }).populate({ path: "organization", match: { isActive: true }, select: "name" });

    const ownedWorkspaces = ownedMemberships.filter((membership) => membership.organization);

    const blocking = [];
    for (const membership of ownedWorkspaces) {
      const others = await Membership.countDocuments({
        organization: membership.organization._id,
        status: "active",
        user: { $ne: user._id },
      });
      if (others > 0) blocking.push(membership.organization.name);
    }

    if (blocking.length > 0) {
      return fail(
        res,
        409,
        `You own workspaces with other members: ${blocking.join(", ")}. Transfer ownership or remove the members first.`,
        { code: "OWNS_SHARED_WORKSPACES", workspaces: blocking },
      );
    }

    for (const membership of ownedWorkspaces) {
      await deactivateWorkspace(membership.organization._id);
    }

    await Membership.updateMany({ user: user._id, status: "active" }, { status: "suspended" });

    await Invitation.updateMany(
      { invitedBy: user._id, status: "pending" },
      { $set: { status: "revoked" } },
    );

    // Anonymise personal data and lock the account. The address becomes free
    // for a new registration. Existing tokens stop working (isActive=false).
    const now = new Date();
    user.name = "Deleted user";
    user.email = `deleted-${user._id}@deleted.leadleak.invalid`;
    user.pendingEmail = null;
    user.password = crypto.randomBytes(32).toString("base64url");
    user.isActive = false;
    user.deletedAt = now;
    user.passwordChangedAt = now;
    await user.save();

    return res.status(200).json({
      success: true,
      message: "Your account has been deleted.",
    });
  } catch (error) {
    return serverError(res, "Delete Account Error", error, "Unable to delete your account.");
  }
};
