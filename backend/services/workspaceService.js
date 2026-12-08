import Organization from "../models/Organization.js";
import Membership from "../models/Membership.js";
import Website from "../models/Website.js";
import ContactFormMonitor from "../models/ContactFormMonitor.js";
import Invitation from "../models/Invitation.js";

// ==========================================
// WORKSPACE SERVICE
// ==========================================

// Soft-deletes a workspace: deactivates it, suspends memberships, revokes
// pending invitations and turns monitoring off. Records and monitoring
// history are kept. Shared by workspace deletion and account deletion.
export const deactivateWorkspace = async (organizationId) => {
  await Organization.updateOne({ _id: organizationId }, { $set: { isActive: false } });

  await Membership.updateMany({ organization: organizationId }, { status: "suspended" });

  await Invitation.updateMany(
    { organization: organizationId, status: "pending" },
    { $set: { status: "revoked" } },
  );

  await Website.updateMany(
    { organization: organizationId, isMonitoringEnabled: true },
    { $set: { isMonitoringEnabled: false } },
  );

  await ContactFormMonitor.updateMany(
    { organization: organizationId, isMonitoringEnabled: true },
    { $set: { isMonitoringEnabled: false } },
  );
};

// Returns the caller's active membership in an active workspace, or null.
export const findActiveMembership = async (userId, organizationId) => {
  const membership = await Membership.findOne({
    user: userId,
    organization: organizationId,
    status: "active",
  }).populate({ path: "organization", match: { isActive: true } });

  return membership?.organization ? membership : null;
};
