import mongoose from "mongoose";

// ==========================================
// ONE-TIME ACCOUNT TOKENS
// ==========================================
// Email verification, password reset and email change links.
// Only a SHA-256 hash of each token is stored, so a database leak does not
// expose usable links. Each token works once and expires; MongoDB removes
// expired documents automatically (TTL index).

export const TOKEN_PURPOSES = ["email_verification", "password_reset", "email_change"];

const authTokenSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    purpose: {
      type: String,
      enum: TOKEN_PURPOSES,
      required: true,
    },

    tokenHash: {
      type: String,
      required: true,
      unique: true,
    },

    // Target address (email verification and email change).
    email: {
      type: String,
      lowercase: true,
      trim: true,
      default: null,
    },

    expiresAt: {
      type: Date,
      required: true,
    },

    usedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

// Remove expired tokens automatically.
authTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
authTokenSchema.index({ user: 1, purpose: 1, createdAt: -1 });

const AuthToken = mongoose.model("AuthToken", authTokenSchema);

export default AuthToken;
