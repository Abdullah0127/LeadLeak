import mongoose from "mongoose";
import bcrypt from "bcryptjs";

// USER MODEL
const userSchema = new mongoose.Schema(
  {
    // User's full name
    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true,
      maxlength: 100,
    },

    // User's email address
    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
    },

    // User's password (stored as a hash)
    password: {
      type: String,
      required: [true, "Password is required"],
      minlength: 8,
      select: false,
    },

    // Account status
    isActive: {
      type: Boolean,
      default: true,
    },

    // Email verification. Deliberately has NO default: accounts created
    // before verification existed have no value and count as verified, so
    // no data migration is needed. New registrations store `false`.
    emailVerified: {
      type: Boolean,
    },

    emailVerifiedAt: {
      type: Date,
      default: null,
    },

    // Address waiting for confirmation during an email change.
    pendingEmail: {
      type: String,
      lowercase: true,
      trim: true,
      maxlength: 254,
      default: null,
    },

    // Tokens issued before this moment are rejected (password change/reset).
    passwordChangedAt: {
      type: Date,
      default: null,
    },

    // Set when the user deletes their account (soft delete).
    deletedAt: {
      type: Date,
      default: null,
    },

    // Platform admin suspension (Phase 5). A suspended account also has
    // isActive=false, so every existing sign-in check blocks it.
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

    // Last successful sign-in (shown in the admin panel).
    lastLoginAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

// Admin lists sort and count users by sign-up date.
userSchema.index({ createdAt: -1 });

// HASH PASSWORD BEFORE SAVING
userSchema.pre("save", async function () {
  if (!this.isModified("password")) return;

  this.password = await bcrypt.hash(this.password, 12);
});

// COMPARE LOGIN PASSWORD
userSchema.methods.comparePassword = async function (candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

// Legacy accounts (no value) count as verified; only an explicit `false`
// means the address still has to be confirmed.
userSchema.methods.isEmailVerified = function () {
  return this.emailVerified !== false;
};

// Public representation used in API responses.
userSchema.methods.toPublicJSON = function () {
  return {
    id: this._id,
    _id: this._id,
    name: this.name,
    email: this.email,
    emailVerified: this.isEmailVerified(),
    pendingEmail: this.pendingEmail || null,
    createdAt: this.createdAt,
  };
};

// CREATE MODEL
const User = mongoose.model("User", userSchema);

export default User;
