import crypto from "node:crypto";

// ==========================================
// SECURE ONE-TIME TOKENS
// ==========================================
// 32 random bytes (256 bits), URL-safe. The raw token is only ever sent in
// an email link; the database stores its SHA-256 hash.

export const TOKEN_LIFETIMES_MS = {
  email_verification: 24 * 60 * 60 * 1000,
  password_reset: 60 * 60 * 1000,
  email_change: 24 * 60 * 60 * 1000,
  invitation: 7 * 24 * 60 * 60 * 1000,
};

export const createRawToken = () => crypto.randomBytes(32).toString("base64url");

export const hashToken = (rawToken) =>
  crypto.createHash("sha256").update(String(rawToken)).digest("hex");

// Accept only tokens in the shape createRawToken() produces.
export const isWellFormedToken = (value) =>
  typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value);

export const expiryFor = (purpose, from = Date.now()) =>
  new Date(from + TOKEN_LIFETIMES_MS[purpose]);
