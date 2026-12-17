
import mongoose from "mongoose";

// ORGANIZATION MODEL
const organizationSchema = new mongoose.Schema(
  {
    // Organization name
    name: {
      type: String,
      required: [true, "Organization name is required"],
      trim: true,
      maxlength: 100,
    },

    // Workspace type
    type: {
      type: String,
      required: true,
      enum: ["business", "developer", "agency"],
    },

    // User who created this organization
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    // Organization status (false = deleted by its owner)
    isActive: {
      type: Boolean,
      default: true,
    },

    // Platform admin suspension (Phase 5): monitoring pauses and plan
    // actions are blocked until a LeadLeak admin lifts it. Members can
    // still sign in and see their data.
    suspendedAt: {
      type: Date,
      default: null,
    },

    suspendedReason: {
      type: String,
      trim: true,
      maxlength: 500,
      default: null,
    },

    suspendedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Admin lists sort workspaces by creation date.
organizationSchema.index({ createdAt: -1 });
organizationSchema.index({ owner: 1 });

const Organization = mongoose.model(
  "Organization",
  organizationSchema
);

export default Organization;
