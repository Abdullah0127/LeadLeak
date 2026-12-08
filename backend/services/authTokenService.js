import AuthToken from "../models/AuthToken.js";
import {
  createRawToken,
  expiryFor,
  hashToken,
  isWellFormedToken,
} from "../utils/secureTokens.js";

// ==========================================
// ONE-TIME TOKEN SERVICE
// ==========================================

// Issues a new token and retires any earlier unused token for the same
// user and purpose, so only the most recent link works.
export const issueAuthToken = async ({ userId, purpose, email = null }) => {
  const now = new Date();

  await AuthToken.updateMany(
    { user: userId, purpose, usedAt: null },
    { $set: { usedAt: now } },
  );

  const rawToken = createRawToken();

  await AuthToken.create({
    user: userId,
    purpose,
    email,
    tokenHash: hashToken(rawToken),
    expiresAt: expiryFor(purpose, now.getTime()),
  });

  return rawToken;
};

// Atomically marks a valid token as used and returns it, or returns null
// when the token is unknown, already used, expired or for another purpose.
export const consumeAuthToken = async ({ rawToken, purpose }) => {
  if (!isWellFormedToken(rawToken)) return null;

  const now = new Date();

  return AuthToken.findOneAndUpdate(
    {
      tokenHash: hashToken(rawToken),
      purpose,
      usedAt: null,
      expiresAt: { $gt: now },
    },
    { $set: { usedAt: now } },
    { returnDocument: "after" },
  );
};

// Seconds until another token of this purpose may be issued (resend throttle).
export const secondsUntilResendAllowed = async ({ userId, purpose, cooldownSeconds = 60 }) => {
  const latest = await AuthToken.findOne({ user: userId, purpose })
    .sort({ createdAt: -1 })
    .select("createdAt")
    .lean();

  if (!latest) return 0;

  const elapsed = (Date.now() - new Date(latest.createdAt).getTime()) / 1000;
  return Math.max(0, Math.ceil(cooldownSeconds - elapsed));
};
