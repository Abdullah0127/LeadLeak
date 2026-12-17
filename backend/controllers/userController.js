import User from "../models/User.js";
import { isPlatformAdmin } from "../middleware/platformAdmin.js";

// ========================================
// GET CURRENT LOGGED-IN USER
// ========================================
export const getCurrentUser = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    return res.status(200).json({
      success: true,
      user: { ...user.toPublicJSON(), isActive: user.isActive, isPlatformAdmin: isPlatformAdmin(user) },
    });
  } catch (error) {
    console.error("Get Current User Error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve user information.",
    });
  }
};
