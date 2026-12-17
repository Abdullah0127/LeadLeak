import User from "../models/User.js";
import { isPlatformAdmin } from "../middleware/platformAdmin.js";
import generateToken from "../utils/generateToken.js";
import { issueAuthToken } from "../services/authTokenService.js";
import { sendVerificationEmail } from "../services/accountEmailService.js";

// ========================================
// REGISTER NEW USER
// ========================================
export const registerUser = async (req, res) => {
  try {
    const { name, email, password } = req.body;

    // Check required fields
    if (!name || !email || !password) {
      return res.status(400).json({
        success: false,
        message: "Please provide name, email, and password.",
      });
    }

    // Validate password length
    if (password.length < 8) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 8 characters.",
      });
    }

    // Normalize email
    const normalizedEmail = email.trim().toLowerCase();

    // Check if user already exists
    const existingUser = await User.findOne({
      email: normalizedEmail,
    });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists.",
      });
    }

    // Create new user. New accounts must confirm their email address.
    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password,
      emailVerified: false,
    });

    // Send the confirmation email. A delivery problem must not block the
    // sign-up: the user can request a new link from the app.
    let verificationEmailSent = true;
    try {
      const rawToken = await issueAuthToken({
        userId: user._id,
        purpose: "email_verification",
        email: user.email,
      });
      await sendVerificationEmail(user, rawToken);
    } catch (emailError) {
      verificationEmailSent = false;
      console.error("Verification email error:", emailError.message);
    }

    // Generate authentication token
    const token = generateToken(user._id);

    return res.status(201).json({
      success: true,
      message: "Account created successfully!",
      token,
      verificationEmailSent,
      user: user.toPublicJSON(),
    });
  } catch (error) {
    console.error("Registration Error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Something went wrong during registration.",
    });
  }
};

// ========================================
// LOGIN USER
// ========================================
export const loginUser = async (req, res) => {
  try {
    const { email, password } = req.body;

    // Check required fields
    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: "Please provide email and password.",
      });
    }

    // Find user and explicitly include password
    const user = await User.findOne({
      email: email.trim().toLowerCase(),
    }).select("+password");

    // Check credentials
    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password.",
      });
    }

    // Check account status
    if (!user.isActive) {
      if (user.suspendedAt && !user.deletedAt) {
        return res.status(403).json({
          success: false,
          code: "ACCOUNT_SUSPENDED",
          message: "Your account has been suspended. Please contact LeadLeak support.",
        });
      }

      return res.status(403).json({
        success: false,
        message: "Your account is inactive.",
      });
    }

    // Generate authentication token
    const token = generateToken(user._id);

    // Shown in the admin panel. Not awaited in a way that can fail login.
    await User.updateOne({ _id: user._id }, { $set: { lastLoginAt: new Date() } }).catch(() => {});

    return res.status(200).json({
      success: true,
      message: "Login successful!",
      token,
      user: { ...user.toPublicJSON(), isPlatformAdmin: isPlatformAdmin(user) },
    });
  } catch (error) {
    console.error("Login Error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Something went wrong during login.",
    });
  }
};
