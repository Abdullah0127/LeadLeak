import mongoose from "mongoose";

import Membership from "../models/Membership.js";

// ==========================================
// NOTIFICATION PREFERENCES (per member, per workspace)
// ==========================================

export const NOTIFICATION_PREFERENCE_KEYS = [
  "websiteDown",
  "websiteRecovered",
  "sslExpiring",
  "formFailed",
  "formRecovered",
];

// Missing values count as "on".
const toPreferences = (notifications = {}) =>
  Object.fromEntries(
    NOTIFICATION_PREFERENCE_KEYS.map((key) => [key, notifications?.[key] !== false]),
  );

const findMembership = (req) => {
  const { organizationId } = req.params;

  if (!mongoose.isValidObjectId(organizationId)) return null;

  return Membership.findOne({
    user: req.user._id,
    organization: organizationId,
    status: "active",
  });
};

export const getMyNotifications = async (req, res) => {
  try {
    const membership = await findMembership(req);

    if (!membership) {
      return res.status(403).json({ success: false, message: "You are not a member of this workspace." });
    }

    return res.status(200).json({
      success: true,
      notifications: toPreferences(membership.notifications),
    });
  } catch (error) {
    console.error("Get Notifications Error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to load notification settings." });
  }
};

export const updateMyNotifications = async (req, res) => {
  try {
    const membership = await findMembership(req);

    if (!membership) {
      return res.status(403).json({ success: false, message: "You are not a member of this workspace." });
    }

    const update = {};
    for (const [key, value] of Object.entries(req.body)) {
      update[`notifications.${key}`] = value;
    }

    const updated = await Membership.findByIdAndUpdate(
      membership._id,
      { $set: update },
      { returnDocument: "after" },
    );

    return res.status(200).json({
      success: true,
      message: "Notification settings saved.",
      notifications: toPreferences(updated.notifications),
    });
  } catch (error) {
    console.error("Update Notifications Error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to save notification settings." });
  }
};
