// ========================================
// Phase 2: email verification, password reset, profile, password and
// email changes, account deletion
// ========================================

import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";

import { registerViaApi, startTestServer, tokenFromEmail } from "../helpers/testServer.js";

let ctx;
let User;
let AuthToken;
let Organization;
let Membership;
let Website;
let Alert;
let sendAlertEmail;
let generateToken;

before(async () => {
  ctx = await startTestServer();
  ({ default: User } = await import("../../models/User.js"));
  ({ default: AuthToken } = await import("../../models/AuthToken.js"));
  ({ default: Organization } = await import("../../models/Organization.js"));
  ({ default: Membership } = await import("../../models/Membership.js"));
  ({ default: Website } = await import("../../models/Website.js"));
  ({ default: Alert } = await import("../../models/Alert.js"));
  ({ sendAlertEmail } = await import("../../services/alertEmailService.js"));
  ({ default: generateToken } = await import("../../utils/generateToken.js"));
});

beforeEach(async () => {
  await ctx.resetDatabase();
});

after(async () => {
  await ctx.stop();
});

const lastEmailTo = (address) =>
  [...ctx.emails()].reverse().find((message) => [].concat(message.to).includes(address));

// Lets the next resend through without waiting out the 60 s cooldown.
// (Raw driver update: Mongoose treats createdAt as immutable.)
const skipCooldown = (userId, purpose) =>
  AuthToken.collection.updateMany(
    { user: new AuthToken.base.Types.ObjectId(String(userId)), purpose },
    { $set: { createdAt: new Date(Date.now() - 120000) } },
  );

// Creates an account directly, the way accounts existed before Phase 2.
const createLegacyUser = async (email = "legacy@example.com") => {
  const user = await User.create({ name: "Legacy User", email, password: "StrongPass123" });
  return { user, token: generateToken(user._id) };
};

// ---------------- Email verification ----------------

test("Verify: registration sends a confirmation link and starts unverified", async () => {
  const { user } = await registerViaApi(ctx.request, { email: "new@example.com" });

  assert.equal(user.emailVerified, false);

  const message = lastEmailTo("new@example.com");
  assert.ok(message, "verification email captured");
  assert.match(message.subject, /confirm your email/i);
  assert.match(message.text, /https:\/\/app\.leadleak\.test\/verify-email\?token=/);
  assert.ok(message.html.includes("Confirm email"));
  assert.ok(tokenFromEmail(message));

  // Only the hash is stored.
  const stored = await AuthToken.findOne({ purpose: "email_verification" });
  assert.notEqual(stored.tokenHash, tokenFromEmail(message));
  assert.equal(stored.tokenHash.length, 64);
});

test("Verify: the link confirms the address once and cannot be reused", async () => {
  const { token } = await registerViaApi(ctx.request, { email: "v@example.com" });
  const raw = tokenFromEmail(lastEmailTo("v@example.com"));

  const first = await ctx.request("/api/auth/verify-email", { method: "POST", body: { token: raw } });
  assert.equal(first.status, 200);
  assert.equal(first.body.user.emailVerified, true);

  const me = await ctx.request("/api/users/me", { token });
  assert.equal(me.body.user.emailVerified, true);

  const reuse = await ctx.request("/api/auth/verify-email", { method: "POST", body: { token: raw } });
  assert.equal(reuse.status, 400);
});

test("Verify: malformed, unknown and expired links are rejected", async () => {
  await registerViaApi(ctx.request, { email: "x@example.com" });
  const raw = tokenFromEmail(lastEmailTo("x@example.com"));

  for (const token of ["", "short", "A".repeat(43), "<script>"]) {
    const response = await ctx.request("/api/auth/verify-email", { method: "POST", body: { token } });
    assert.equal(response.status, 400, `token ${JSON.stringify(token)}`);
  }

  await AuthToken.updateMany({}, { $set: { expiresAt: new Date(Date.now() - 1000) } });
  const expired = await ctx.request("/api/auth/verify-email", { method: "POST", body: { token: raw } });
  assert.equal(expired.status, 400);
});

test("Verify: resend is throttled and only the newest link works", async () => {
  const { token, user } = await registerViaApi(ctx.request, { email: "r@example.com" });
  const firstLink = tokenFromEmail(lastEmailTo("r@example.com"));

  const throttled = await ctx.request("/api/auth/resend-verification", { method: "POST", token });
  assert.equal(throttled.status, 429);
  assert.ok(throttled.body.retryAfterSeconds > 0);

  await skipCooldown(user.id, "email_verification");
  const resent = await ctx.request("/api/auth/resend-verification", { method: "POST", token });
  assert.equal(resent.status, 200);
  const secondLink = tokenFromEmail(lastEmailTo("r@example.com"));
  assert.notEqual(firstLink, secondLink);

  const old = await ctx.request("/api/auth/verify-email", { method: "POST", body: { token: firstLink } });
  assert.equal(old.status, 400);

  const fresh = await ctx.request("/api/auth/verify-email", { method: "POST", body: { token: secondLink } });
  assert.equal(fresh.status, 200);

  const again = await ctx.request("/api/auth/resend-verification", { method: "POST", token });
  assert.equal(again.status, 200);
  assert.equal(again.body.alreadyVerified, true);
});

test("Verify: accounts created before verification existed count as verified", async () => {
  const { token } = await createLegacyUser();

  const me = await ctx.request("/api/users/me", { token });
  assert.equal(me.status, 200);
  assert.equal(me.body.user.emailVerified, true);

  const raw = await User.collection.findOne({ email: "legacy@example.com" });
  assert.equal(raw.emailVerified, undefined, "no data was written for legacy accounts");
});

test("Verify: unverified accounts cannot add websites or invite; legacy accounts can", async () => {
  const { token } = await registerViaApi(ctx.request, { email: "unv@example.com" });
  const org = await ctx.request("/api/organizations", {
    method: "POST",
    token,
    body: { name: "Unverified Co", type: "business" },
  });
  const orgId = org.body.organization._id;

  const site = await ctx.request("/api/websites", {
    method: "POST",
    token,
    body: { name: "Site", url: "https://example.com", organizationId: orgId },
  });
  assert.equal(site.status, 403);
  assert.equal(site.body.code, "EMAIL_NOT_VERIFIED");

  const invite = await ctx.request(`/api/organizations/${orgId}/invitations`, {
    method: "POST",
    token,
    body: { email: "friend@example.com", role: "member" },
  });
  assert.equal(invite.status, 403);
  assert.equal(invite.body.code, "EMAIL_NOT_VERIFIED");

  const legacy = await createLegacyUser();
  const legacyOrg = await ctx.request("/api/organizations", {
    method: "POST",
    token: legacy.token,
    body: { name: "Legacy Co", type: "business" },
  });
  const legacySite = await ctx.request("/api/websites", {
    method: "POST",
    token: legacy.token,
    body: { name: "Site", url: "https://example.com", organizationId: legacyOrg.body.organization._id },
  });
  assert.notEqual(legacySite.body?.code, "EMAIL_NOT_VERIFIED");
  assert.equal(legacySite.status, 201, JSON.stringify(legacySite.body));
});

test("Verify: alert emails skip unconfirmed addresses", async () => {
  const owner = await createLegacyUser("owner@example.com");
  const unverified = await User.create({
    name: "Typo",
    email: "typo@example.com",
    password: "StrongPass123",
    emailVerified: false,
  });

  const organization = await Organization.create({ name: "Alerts Co", type: "business", owner: owner.user._id });
  await Membership.create({ user: owner.user._id, organization: organization._id, role: "owner" });
  await Membership.create({ user: unverified._id, organization: organization._id, role: "member" });

  const website = await Website.create({
    name: "Site",
    url: "https://example.com",
    organization: organization._id,
    addedBy: owner.user._id,
  });

  const alert = await Alert.create({
    organization: organization._id,
    website: website._id,
    type: "website_down",
    title: "Site is down",
    message: "HTTP 503",
  });

  ctx.clearEmails();
  await sendAlertEmail(alert);

  const sent = ctx.emails();
  assert.equal(sent.length, 1);
  const recipients = [].concat(sent[0].to);
  assert.ok(recipients.includes("owner@example.com"));
  assert.ok(!recipients.includes("typo@example.com"));
});

// ---------------- Forgot / reset password ----------------

test("Reset: forgot-password gives the same answer for known and unknown emails", async () => {
  await registerViaApi(ctx.request, { email: "known@example.com" });
  ctx.clearEmails();

  const known = await ctx.request("/api/auth/forgot-password", {
    method: "POST",
    body: { email: "KNOWN@example.com" },
  });
  const unknown = await ctx.request("/api/auth/forgot-password", {
    method: "POST",
    body: { email: "nobody@example.com" },
  });

  assert.equal(known.status, 200);
  assert.equal(unknown.status, 200);
  assert.deepEqual(known.body, unknown.body);

  assert.equal(ctx.emails().length, 1);
  assert.match(lastEmailTo("known@example.com").text, /reset-password\?token=/);
});

test("Reset: a reset link changes the password and ends existing sessions", async () => {
  const { token: oldSession } = await registerViaApi(ctx.request, { email: "reset@example.com" });

  await ctx.request("/api/auth/forgot-password", { method: "POST", body: { email: "reset@example.com" } });
  const raw = tokenFromEmail(lastEmailTo("reset@example.com"));

  // Make the old session clearly older than the reset.
  await new Promise((resolve) => setTimeout(resolve, 1100));

  const reset = await ctx.request("/api/auth/reset-password", {
    method: "POST",
    body: { token: raw, password: "BrandNewPass456" },
  });
  assert.equal(reset.status, 200);

  const stale = await ctx.request("/api/users/me", { token: oldSession });
  assert.equal(stale.status, 401);

  const oldLogin = await ctx.request("/api/auth/login", {
    method: "POST",
    body: { email: "reset@example.com", password: "StrongPass123" },
  });
  assert.equal(oldLogin.status, 401);

  const newLogin = await ctx.request("/api/auth/login", {
    method: "POST",
    body: { email: "reset@example.com", password: "BrandNewPass456" },
  });
  assert.equal(newLogin.status, 200);
  // Using the inbox link also confirms the address.
  assert.equal(newLogin.body.user.emailVerified, true);

  const reuse = await ctx.request("/api/auth/reset-password", {
    method: "POST",
    body: { token: raw, password: "AnotherPass789" },
  });
  assert.equal(reuse.status, 400);

  assert.ok(lastEmailTo("reset@example.com").subject.match(/password was changed/i));
});

test("Reset: expired links and weak passwords are rejected", async () => {
  await registerViaApi(ctx.request, { email: "exp@example.com" });
  await ctx.request("/api/auth/forgot-password", { method: "POST", body: { email: "exp@example.com" } });
  const raw = tokenFromEmail(lastEmailTo("exp@example.com"));

  const weak = await ctx.request("/api/auth/reset-password", {
    method: "POST",
    body: { token: raw, password: "short" },
  });
  assert.equal(weak.status, 400);

  await AuthToken.updateMany({ purpose: "password_reset" }, { $set: { expiresAt: new Date(Date.now() - 1) } });
  const expired = await ctx.request("/api/auth/reset-password", {
    method: "POST",
    body: { token: raw, password: "BrandNewPass456" },
  });
  assert.equal(expired.status, 400);
});

test("Reset: a verification link cannot be used as a reset link", async () => {
  await registerViaApi(ctx.request, { email: "mix@example.com" });
  const verificationLink = tokenFromEmail(lastEmailTo("mix@example.com"));

  const response = await ctx.request("/api/auth/reset-password", {
    method: "POST",
    body: { token: verificationLink, password: "BrandNewPass456" },
  });
  assert.equal(response.status, 400);
});

// ---------------- Profile and password ----------------

test("Profile: name can be updated and is validated", async () => {
  const { token } = await registerViaApi(ctx.request);

  const updated = await ctx.request("/api/users/me", { method: "PATCH", token, body: { name: "  Jane Doe " } });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.user.name, "Jane Doe");

  const invalid = await ctx.request("/api/users/me", { method: "PATCH", token, body: { name: "J" } });
  assert.equal(invalid.status, 400);

  const anonymous = await ctx.request("/api/users/me", { method: "PATCH", body: { name: "Jane" } });
  assert.equal(anonymous.status, 401);
});

test("Password: change needs the current password and ends other sessions", async () => {
  const { token: otherDevice } = await registerViaApi(ctx.request, { email: "pw@example.com" });

  const wrong = await ctx.request("/api/users/me/password", {
    method: "PATCH",
    token: otherDevice,
    body: { currentPassword: "WrongPass000", newPassword: "BrandNewPass456" },
  });
  assert.equal(wrong.status, 400);

  const same = await ctx.request("/api/users/me/password", {
    method: "PATCH",
    token: otherDevice,
    body: { currentPassword: "StrongPass123", newPassword: "StrongPass123" },
  });
  assert.equal(same.status, 400);

  await new Promise((resolve) => setTimeout(resolve, 1100));

  const changed = await ctx.request("/api/users/me/password", {
    method: "PATCH",
    token: otherDevice,
    body: { currentPassword: "StrongPass123", newPassword: "BrandNewPass456" },
  });
  assert.equal(changed.status, 200);
  assert.ok(changed.body.token);

  const fresh = await ctx.request("/api/users/me", { token: changed.body.token });
  assert.equal(fresh.status, 200);

  const stale = await ctx.request("/api/users/me", { token: otherDevice });
  assert.equal(stale.status, 401);
});

test("Sessions: a token older than the last password change is rejected", async () => {
  const { user } = await createLegacyUser("iat@example.com");
  const oldToken = jwt.sign(
    { id: user._id, iat: Math.floor(Date.now() / 1000) - 10 },
    process.env.JWT_SECRET,
  );

  await User.updateOne({ _id: user._id }, { $set: { passwordChangedAt: new Date() } });

  const response = await ctx.request("/api/users/me", { token: oldToken });
  assert.equal(response.status, 401);
});

// ---------------- Email change ----------------

test("Email change: confirmed through the new address, old address notified", async () => {
  const { token } = await registerViaApi(ctx.request, { email: "old@example.com" });
  await registerViaApi(ctx.request, { email: "taken@example.com" });

  const wrongPassword = await ctx.request("/api/users/me/email", {
    method: "POST",
    token,
    body: { newEmail: "new@example.com", password: "WrongPass000" },
  });
  assert.equal(wrongPassword.status, 400);

  const taken = await ctx.request("/api/users/me/email", {
    method: "POST",
    token,
    body: { newEmail: "taken@example.com", password: "StrongPass123" },
  });
  assert.equal(taken.status, 409);

  const requested = await ctx.request("/api/users/me/email", {
    method: "POST",
    token,
    body: { newEmail: "New@Example.com", password: "StrongPass123" },
  });
  assert.equal(requested.status, 200);
  assert.equal(requested.body.user.pendingEmail, "new@example.com");
  assert.equal(requested.body.user.email, "old@example.com");

  assert.match(lastEmailTo("old@example.com").subject, /email change requested/i);
  const raw = tokenFromEmail(lastEmailTo("new@example.com"));
  assert.ok(raw);

  const confirmed = await ctx.request("/api/auth/confirm-email-change", {
    method: "POST",
    body: { token: raw },
  });
  assert.equal(confirmed.status, 200);
  assert.equal(confirmed.body.user.email, "new@example.com");
  assert.equal(confirmed.body.user.emailVerified, true);
  assert.equal(confirmed.body.user.pendingEmail, null);

  const oldLogin = await ctx.request("/api/auth/login", {
    method: "POST",
    body: { email: "old@example.com", password: "StrongPass123" },
  });
  assert.equal(oldLogin.status, 401);

  const newLogin = await ctx.request("/api/auth/login", {
    method: "POST",
    body: { email: "new@example.com", password: "StrongPass123" },
  });
  assert.equal(newLogin.status, 200);
});

test("Email change: cancelling invalidates the pending link", async () => {
  const { token } = await registerViaApi(ctx.request, { email: "c@example.com" });

  await ctx.request("/api/users/me/email", {
    method: "POST",
    token,
    body: { newEmail: "c2@example.com", password: "StrongPass123" },
  });
  const raw = tokenFromEmail(lastEmailTo("c2@example.com"));

  const cancelled = await ctx.request("/api/users/me/email", { method: "DELETE", token });
  assert.equal(cancelled.status, 200);
  assert.equal(cancelled.body.user.pendingEmail, null);

  const confirm = await ctx.request("/api/auth/confirm-email-change", {
    method: "POST",
    body: { token: raw },
  });
  assert.equal(confirm.status, 400);
});

// ---------------- Account deletion ----------------

test("Delete: needs the password and is blocked while owning a shared workspace", async () => {
  const owner = await createLegacyUser("owner@example.com");
  const member = await createLegacyUser("member@example.com");

  const org = await ctx.request("/api/organizations", {
    method: "POST",
    token: owner.token,
    body: { name: "Shared Co", type: "agency" },
  });
  await Membership.create({ user: member.user._id, organization: org.body.organization._id, role: "member" });

  const wrong = await ctx.request("/api/users/me", {
    method: "DELETE",
    token: owner.token,
    body: { password: "WrongPass000" },
  });
  assert.equal(wrong.status, 400);

  const blocked = await ctx.request("/api/users/me", {
    method: "DELETE",
    token: owner.token,
    body: { password: "StrongPass123" },
  });
  assert.equal(blocked.status, 409);
  assert.equal(blocked.body.code, "OWNS_SHARED_WORKSPACES");
  assert.deepEqual(blocked.body.workspaces, ["Shared Co"]);
});

test("Delete: soft-deletes, closes solo workspaces, ends sessions, frees the email", async () => {
  const { token } = await registerViaApi(ctx.request, { email: "bye@example.com" });

  const org = await ctx.request("/api/organizations", {
    method: "POST",
    token,
    body: { name: "Solo Co", type: "business" },
  });
  const orgId = org.body.organization._id;

  const deleted = await ctx.request("/api/users/me", {
    method: "DELETE",
    token,
    body: { password: "StrongPass123" },
  });
  assert.equal(deleted.status, 200);

  const session = await ctx.request("/api/users/me", { token });
  assert.equal(session.status, 401);

  const login = await ctx.request("/api/auth/login", {
    method: "POST",
    body: { email: "bye@example.com", password: "StrongPass123" },
  });
  assert.equal(login.status, 401);

  const stored = await User.findOne({ deletedAt: { $ne: null } });
  assert.equal(stored.isActive, false);
  assert.equal(stored.name, "Deleted user");
  assert.match(stored.email, /@deleted\.leadleak\.invalid$/);

  const workspace = await Organization.findById(orgId);
  assert.equal(workspace.isActive, false);

  const again = await registerViaApi(ctx.request, { email: "bye@example.com" });
  assert.ok(again.token, "the address can be used for a new account");
});
