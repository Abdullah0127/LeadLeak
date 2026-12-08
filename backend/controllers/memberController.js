import mongoose from "mongoose";

import User from "../models/User.js";
import Organization from "../models/Organization.js";
import Membership from "../models/Membership.js";
import Invitation from "../models/Invitation.js";
import {
  createRawToken,
  expiryFor,
  hashToken,
  isWellFormedToken,
} from "../utils/secureTokens.js";
import { sendInvitationEmail } from "../services/accountEmailService.js";
import { findActiveMembership } from "../services/workspaceService.js";

// ==========================================
// TEAM MEMBERS AND INVITATIONS
// ==========================================
// Permissions:
//   owner  - everything: invite admins/members, change roles, remove anyone
//            but themselves, transfer ownership
//   admin  - invite and remove members (not admins or the owner)
//   member - view the team, leave the workspace
// The owner can never be removed or demoted; ownership must be transferred.

const RESEND_COOLDOWN_MS = 60 * 1000;

const fail = (res, status, message, extra = {}) =>
  res.status(status).json({ success: false, message, ...extra });

const serverError = (res, label, error, message) => {
  console.error(`${label}:`, error.message);
  return fail(res, 500, message);
};

// Loads the caller's active membership for :organizationId, or answers 404.
const loadCaller = async (req, res) => {
  const { organizationId } = req.params;

  if (!mongoose.isValidObjectId(organizationId)) {
    fail(res, 400, "Invalid workspace ID.");
    return null;
  }

  const membership = await findActiveMembership(req.user._id, organizationId);

  if (!membership) {
    fail(res, 404, "Workspace not found or access denied.");
    return null;
  }

  return membership;
};

const canManageMembers = (role) => role === "owner" || role === "admin";

const memberView = (membership) => ({
  id: membership._id,
  role: membership.role,
  joinedAt: membership.createdAt,
  user: {
    id: membership.user._id,
    name: membership.user.name,
    email: membership.user.email,
    emailVerified: membership.user.emailVerified !== false,
  },
});

const invitationView = (invitation) => ({
  id: invitation._id,
  email: invitation.email,
  role: invitation.role,
  status: invitation.expiresAt < new Date() ? "expired" : invitation.status,
  expiresAt: invitation.expiresAt,
  lastSentAt: invitation.lastSentAt,
  createdAt: invitation.createdAt,
  invitedBy: invitation.invitedBy?.name ? { name: invitation.invitedBy.name } : null,
});

// Finds an active member (by membership id) of the caller's workspace.
const loadTargetMember = async (req, res, caller) => {
  const { memberId } = req.params;

  if (!mongoose.isValidObjectId(memberId)) {
    fail(res, 400, "Invalid member.");
    return null;
  }

  const target = await Membership.findOne({
    _id: memberId,
    organization: caller.organization._id,
    status: "active",
  }).populate("user", "name email emailVerified isActive");

  if (!target || !target.user?.isActive) {
    fail(res, 404, "Member not found.");
    return null;
  }

  return target;
};

// ========================================
// LIST MEMBERS (any member)
// ========================================
export const listMembers = async (req, res) => {
  try {
    const caller = await loadCaller(req, res);
    if (!caller) return undefined;

    const memberships = await Membership.find({
      organization: caller.organization._id,
      status: "active",
    })
      .populate({ path: "user", match: { isActive: true }, select: "name email emailVerified" })
      .sort({ createdAt: 1 });

    const order = { owner: 0, admin: 1, member: 2 };
    const members = memberships
      .filter((membership) => membership.user)
      .map(memberView)
      .sort((a, b) => order[a.role] - order[b.role]);

    return res.status(200).json({
      success: true,
      currentMemberId: caller._id,
      currentRole: caller.role,
      members,
    });
  } catch (error) {
    return serverError(res, "List Members Error", error, "Unable to load workspace members.");
  }
};

// ========================================
// LIST INVITATIONS (owner, admin)
// ========================================
export const listInvitations = async (req, res) => {
  try {
    const caller = await loadCaller(req, res);
    if (!caller) return undefined;

    if (!canManageMembers(caller.role)) {
      return fail(res, 403, "Only owners and admins can view invitations.");
    }

    const invitations = await Invitation.find({
      organization: caller.organization._id,
      status: "pending",
    })
      .populate("invitedBy", "name")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      invitations: invitations.map(invitationView),
    });
  } catch (error) {
    return serverError(res, "List Invitations Error", error, "Unable to load invitations.");
  }
};

// Creates a fresh token for an invitation and emails it.
const sendInvite = async ({ invitation, organization, inviter }) => {
  const rawToken = createRawToken();
  invitation.tokenHash = hashToken(rawToken);
  invitation.expiresAt = expiryFor("invitation");
  invitation.lastSentAt = new Date();
  await invitation.save();

  await sendInvitationEmail({
    email: invitation.email,
    organizationName: organization.name,
    inviterName: inviter.name,
    role: invitation.role,
    rawToken,
  });
};

// ========================================
// INVITE (owner: admin/member, admin: member)
// ========================================
export const inviteMember = async (req, res) => {
  try {
    const caller = await loadCaller(req, res);
    if (!caller) return undefined;

    const { email, role } = req.body;

    if (!canManageMembers(caller.role)) {
      return fail(res, 403, "Only owners and admins can invite teammates.");
    }

    if (role === "admin" && caller.role !== "owner") {
      return fail(res, 403, "Only the workspace owner can invite admins.");
    }

    const organization = caller.organization;

    const existingUser = await User.findOne({ email, isActive: true }).select("_id");
    if (existingUser) {
      const alreadyMember = await Membership.exists({
        user: existingUser._id,
        organization: organization._id,
        status: "active",
      });
      if (alreadyMember) {
        return fail(res, 409, "This person is already a member of the workspace.");
      }
    }

    // An expired pending invitation is replaced; a live one must be resent.
    const pending = await Invitation.findOne({
      organization: organization._id,
      email,
      status: "pending",
    });

    if (pending && pending.expiresAt > new Date()) {
      return fail(res, 409, "An invitation is already pending for this email. Resend it instead.");
    }
    if (pending) {
      pending.status = "revoked";
      await pending.save();
    }

    const invitation = new Invitation({
      organization: organization._id,
      email,
      role,
      invitedBy: req.user._id,
      tokenHash: hashToken(createRawToken()), // replaced by sendInvite
      expiresAt: expiryFor("invitation"),
    });

    try {
      await sendInvite({ invitation, organization, inviter: req.user });
    } catch (sendError) {
      console.error("Invitation email error:", sendError.message);
      await Invitation.deleteOne({ _id: invitation._id });
      return fail(res, 503, "We couldn't send the invitation email. Please try again later.");
    }

    await invitation.populate("invitedBy", "name");

    return res.status(201).json({
      success: true,
      message: `Invitation sent to ${email}.`,
      invitation: invitationView(invitation),
    });
  } catch (error) {
    if (error?.code === 11000) {
      return fail(res, 409, "An invitation is already pending for this email.");
    }
    return serverError(res, "Invite Member Error", error, "Unable to send the invitation.");
  }
};

// Loads a pending invitation of the caller's workspace.
const loadInvitation = async (req, res, caller) => {
  const { invitationId } = req.params;

  if (!mongoose.isValidObjectId(invitationId)) {
    fail(res, 400, "Invalid invitation.");
    return null;
  }

  const invitation = await Invitation.findOne({
    _id: invitationId,
    organization: caller.organization._id,
    status: "pending",
  });

  if (!invitation) {
    fail(res, 404, "Invitation not found.");
    return null;
  }

  if (invitation.role === "admin" && caller.role !== "owner") {
    fail(res, 403, "Only the workspace owner can manage admin invitations.");
    return null;
  }

  return invitation;
};

// ========================================
// RESEND INVITATION (owner, admin)
// ========================================
export const resendInvitation = async (req, res) => {
  try {
    const caller = await loadCaller(req, res);
    if (!caller) return undefined;
    if (!canManageMembers(caller.role)) return fail(res, 403, "Only owners and admins can resend invitations.");

    const invitation = await loadInvitation(req, res, caller);
    if (!invitation) return undefined;

    const elapsed = Date.now() - new Date(invitation.lastSentAt).getTime();
    if (elapsed < RESEND_COOLDOWN_MS) {
      const wait = Math.ceil((RESEND_COOLDOWN_MS - elapsed) / 1000);
      return fail(res, 429, `Please wait ${wait} seconds before resending.`, { retryAfterSeconds: wait });
    }

    try {
      await sendInvite({ invitation, organization: caller.organization, inviter: req.user });
    } catch (sendError) {
      console.error("Invitation email error:", sendError.message);
      return fail(res, 503, "We couldn't send the invitation email. Please try again later.");
    }

    await invitation.populate("invitedBy", "name");

    return res.status(200).json({
      success: true,
      message: `Invitation resent to ${invitation.email}.`,
      invitation: invitationView(invitation),
    });
  } catch (error) {
    return serverError(res, "Resend Invitation Error", error, "Unable to resend the invitation.");
  }
};

// ========================================
// REVOKE INVITATION (owner, admin)
// ========================================
export const revokeInvitation = async (req, res) => {
  try {
    const caller = await loadCaller(req, res);
    if (!caller) return undefined;
    if (!canManageMembers(caller.role)) return fail(res, 403, "Only owners and admins can revoke invitations.");

    const invitation = await loadInvitation(req, res, caller);
    if (!invitation) return undefined;

    invitation.status = "revoked";
    await invitation.save();

    return res.status(200).json({ success: true, message: "Invitation revoked." });
  } catch (error) {
    return serverError(res, "Revoke Invitation Error", error, "Unable to revoke the invitation.");
  }
};

// ========================================
// CHANGE ROLE (owner only)
// ========================================
export const updateMemberRole = async (req, res) => {
  try {
    const caller = await loadCaller(req, res);
    if (!caller) return undefined;
    if (caller.role !== "owner") return fail(res, 403, "Only the workspace owner can change roles.");

    const target = await loadTargetMember(req, res, caller);
    if (!target) return undefined;

    if (target.role === "owner") {
      return fail(res, 400, "The owner's role can't be changed. Transfer ownership instead.");
    }

    target.role = req.body.role;
    await target.save();

    return res.status(200).json({
      success: true,
      message: `${target.user.name} is now ${target.role === "admin" ? "an admin" : "a member"}.`,
      member: memberView(target),
    });
  } catch (error) {
    return serverError(res, "Update Member Role Error", error, "Unable to change the role.");
  }
};

// ========================================
// REMOVE MEMBER (owner: anyone but owner, admin: members)
// ========================================
export const removeMember = async (req, res) => {
  try {
    const caller = await loadCaller(req, res);
    if (!caller) return undefined;
    if (!canManageMembers(caller.role)) return fail(res, 403, "Only owners and admins can remove members.");

    const target = await loadTargetMember(req, res, caller);
    if (!target) return undefined;

    if (String(target._id) === String(caller._id)) {
      return fail(res, 400, "Use \"Leave workspace\" to remove yourself.");
    }
    if (target.role === "owner") {
      return fail(res, 403, "The workspace owner can't be removed.");
    }
    if (target.role === "admin" && caller.role !== "owner") {
      return fail(res, 403, "Only the workspace owner can remove admins.");
    }

    target.status = "suspended";
    await target.save();

    return res.status(200).json({
      success: true,
      message: `${target.user.name} was removed from the workspace.`,
    });
  } catch (error) {
    return serverError(res, "Remove Member Error", error, "Unable to remove the member.");
  }
};

// ========================================
// LEAVE WORKSPACE (admin, member)
// ========================================
export const leaveWorkspace = async (req, res) => {
  try {
    const caller = await loadCaller(req, res);
    if (!caller) return undefined;

    if (caller.role === "owner") {
      return fail(res, 400, "Owners can't leave their workspace. Transfer ownership first, or delete the workspace.");
    }

    caller.status = "suspended";
    await caller.save();

    return res.status(200).json({ success: true, message: "You left the workspace." });
  } catch (error) {
    return serverError(res, "Leave Workspace Error", error, "Unable to leave the workspace.");
  }
};

// ========================================
// TRANSFER OWNERSHIP (owner only, password confirmed)
// ========================================
export const transferOwnership = async (req, res) => {
  try {
    const caller = await loadCaller(req, res);
    if (!caller) return undefined;
    if (caller.role !== "owner") return fail(res, 403, "Only the workspace owner can transfer ownership.");

    const owner = await User.findById(req.user._id).select("+password");
    if (!owner || !(await owner.comparePassword(req.body.password))) {
      return fail(res, 400, "Your password is incorrect.", {
        errors: [{ field: "password", message: "Your password is incorrect." }],
      });
    }

    req.params.memberId = req.body.memberId;
    const target = await loadTargetMember(req, res, caller);
    if (!target) return undefined;

    if (String(target._id) === String(caller._id)) {
      return fail(res, 400, "You already own this workspace.");
    }

    // New owner first, so the workspace always has an owner.
    target.role = "owner";
    await target.save();

    caller.role = "admin";
    await caller.save();

    await Organization.updateOne(
      { _id: caller.organization._id },
      { $set: { owner: target.user._id } },
    );

    return res.status(200).json({
      success: true,
      message: `${target.user.name} now owns this workspace. You're an admin.`,
    });
  } catch (error) {
    return serverError(res, "Transfer Ownership Error", error, "Unable to transfer ownership.");
  }
};

// ========================================
// INVITATION PREVIEW (public, token from the email link)
// ========================================
const findLiveInvitation = async (rawToken) => {
  if (!isWellFormedToken(rawToken)) return null;

  const invitation = await Invitation.findOne({
    tokenHash: hashToken(rawToken),
    status: "pending",
    expiresAt: { $gt: new Date() },
  })
    .populate({ path: "organization", match: { isActive: true }, select: "name type" })
    .populate("invitedBy", "name");

  return invitation?.organization ? invitation : null;
};

export const getInvitationByToken = async (req, res) => {
  try {
    const invitation = await findLiveInvitation(req.params.token);

    if (!invitation) {
      return fail(res, 404, "This invitation is invalid, has expired, or was already used.");
    }

    return res.status(200).json({
      success: true,
      invitation: {
        email: invitation.email,
        role: invitation.role,
        expiresAt: invitation.expiresAt,
        organization: {
          name: invitation.organization.name,
          type: invitation.organization.type,
        },
        invitedBy: invitation.invitedBy?.name || null,
        accountExists: Boolean(await User.exists({ email: invitation.email, isActive: true })),
      },
    });
  } catch (error) {
    return serverError(res, "Get Invitation Error", error, "Unable to load the invitation.");
  }
};

// ========================================
// ACCEPT INVITATION (signed in as the invited address)
// ========================================
export const acceptInvitation = async (req, res) => {
  try {
    const invitation = await findLiveInvitation(req.params.token);

    if (!invitation) {
      return fail(res, 404, "This invitation is invalid, has expired, or was already used.");
    }

    const user = req.user;

    if (user.email !== invitation.email) {
      return fail(
        res,
        403,
        `This invitation was sent to ${invitation.email}. Sign in with that address to accept it.`,
        { code: "INVITATION_EMAIL_MISMATCH" },
      );
    }

    // Claim the invitation atomically so it can only be used once.
    const claimed = await Invitation.findOneAndUpdate(
      { _id: invitation._id, status: "pending" },
      { $set: { status: "accepted", acceptedBy: user._id, acceptedAt: new Date() } },
      { returnDocument: "after" },
    );

    if (!claimed) {
      return fail(res, 404, "This invitation was already used.");
    }

    const organizationId = invitation.organization._id;
    const existing = await Membership.findOne({ user: user._id, organization: organizationId });

    if (existing?.status === "active") {
      // Already a member: keep the current (possibly higher) role.
    } else if (existing) {
      existing.status = "active";
      existing.role = invitation.role;
      await existing.save();
    } else {
      await Membership.create({
        user: user._id,
        organization: organizationId,
        role: invitation.role,
        status: "active",
      });
    }

    // The invitation link reached this inbox, which proves the address.
    if (user.emailVerified === false) {
      user.emailVerified = true;
      user.emailVerifiedAt = new Date();
      await user.save();
    }

    return res.status(200).json({
      success: true,
      message: `You joined ${invitation.organization.name}.`,
      organizationId,
      user: user.toPublicJSON(),
    });
  } catch (error) {
    return serverError(res, "Accept Invitation Error", error, "Unable to accept the invitation.");
  }
};
