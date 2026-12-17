import jwt from "jsonwebtoken";
import User from "../models/User.js";

// PROTECT PRIVATE ROUTES
const protect = async (req, res, next) => {
  try {
    let token;

    // Read token from Authorization header
    const authHeader = req.headers.authorization;

    if (authHeader && authHeader.startsWith("Bearer ")) {
      token = authHeader.split(" ")[1];
    }

    // Check whether token exists
    if (!token) {
      return res.status(401).json({
        success: false,
        message: "Not authorized. Please log in.",
      });
    }

    // Verify JWT
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Find user from token
    const user = await User.findById(decoded.id);

    if (user && !user.isActive && user.suspendedAt && !user.deletedAt) {
      return res.status(401).json({
        success: false,
        code: "ACCOUNT_SUSPENDED",
        message: "Your account has been suspended. Please contact LeadLeak support.",
      });
    }

    if (!user || !user.isActive) {
      return res.status(401).json({
        success: false,
        message: "User account not found or inactive.",
      });
    }

    // Tokens issued before the last password change or reset are no longer
    // valid (compared in whole seconds, the precision of the JWT "iat").
    if (
      user.passwordChangedAt &&
      Number(decoded.iat) < Math.floor(user.passwordChangedAt.getTime() / 1000)
    ) {
      return res.status(401).json({
        success: false,
        message: "Your session has ended. Please log in again.",
      });
    }

    // Attach authenticated user to request
    req.user = user;

    next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: "Invalid or expired authentication token.",
    });
  }
};

export default protect;

// REQUIRE A VERIFIED EMAIL ADDRESS
// Use after `protect` on actions that need a confirmed address (adding
// websites, inviting teammates). Accounts created before verification
// existed count as verified.
export const requireVerifiedEmail = (req, res, next) => {
  if (req.user?.isEmailVerified?.() === false) {
    return res.status(403).json({
      success: false,
      code: "EMAIL_NOT_VERIFIED",
      message: "Please confirm your email address first. Check your inbox for the confirmation link.",
    });
  }

  return next();
};
