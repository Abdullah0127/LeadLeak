import mongoose from "mongoose";

// ==========================================
// WORKSPACE INVITATION
// ==========================================
// An invitation to join an organization with a role. Only the SHA-256 hash
// of the invitation token is stored. A pending invitation is unique per
// organization and email address.

export const INVITATION_ROLES = ["admin", "member"];
export const INVITATION_STATUSES = ["pending", "accepted", "revoked"];

const invitationSchema = new mongoose.Schema(
  {
    organization: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
      index: true,
    },

    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
    },

    role: {
      type: String,
      enum: INVITATION_ROLES,
      default: "member",
    },

    tokenHash: {
      type: String,
      required: true,
      unique: true,
    },

    invitedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    status: {
      type: String,
      enum: INVITATION_STATUSES,
      default: "pending",
    },

    expiresAt: {
      type: Date,
      required: true,
    },

    lastSentAt: {
      type: Date,
      default: Date.now,
    },

    acceptedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    acceptedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

invitationSchema.index(
  { organization: 1, email: 1 },
  { unique: true, partialFilterExpression: { status: "pending" } },
);

const Invitation = mongoose.model("Invitation", invitationSchema);

export default Invitation;
