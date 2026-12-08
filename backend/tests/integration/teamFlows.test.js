// ========================================
// Phase 2: workspace members, invitations, roles and ownership
// ========================================

import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";

import { registerViaApi, startTestServer, tokenFromEmail } from "../helpers/testServer.js";

let ctx;
let User;
let Membership;
let Invitation;
let Organization;
let generateToken;

before(async () => {
  ctx = await startTestServer();
  ({ default: User } = await import("../../models/User.js"));
  ({ default: Membership } = await import("../../models/Membership.js"));
  ({ default: Invitation } = await import("../../models/Invitation.js"));
  ({ default: Organization } = await import("../../models/Organization.js"));
  ({ default: generateToken } = await import("../../utils/generateToken.js"));
});

beforeEach(async () => {
  await ctx.resetDatabase();
});

after(async () => {
  await ctx.stop();
});

// ---------- helpers ----------

const lastEmailTo = (address) =>
  [...ctx.emails()].reverse().find((message) => [].concat(message.to).includes(address));

// A confirmed (legacy-style) account with a session token.
const makeUser = async (email, name = email.split("@")[0]) => {
  const user = await User.create({ name, email, password: "StrongPass123" });
  return { user, token: generateToken(user._id), email };
};

const makeWorkspace = async (owner, name = "Team Co") => {
  const response = await ctx.request("/api/organizations", {
    method: "POST",
    token: owner.token,
    body: { name, type: "agency" },
  });
  return response.body.organization._id;
};

const addMember = async (orgId, person, role = "member") => {
  const membership = await Membership.create({
    user: person.user._id,
    organization: orgId,
    role,
    status: "active",
  });
  return String(membership._id);
};

const invite = (orgId, inviter, email, role = "member") =>
  ctx.request(`/api/organizations/${orgId}/invitations`, {
    method: "POST",
    token: inviter.token,
    body: { email, role },
  });

const accept = (rawToken, person) =>
  ctx.request(`/api/invitations/${rawToken}/accept`, { method: "POST", token: person.token });

const membersOf = async (orgId, person) =>
  (await ctx.request(`/api/organizations/${orgId}/members`, { token: person.token })).body;

// ---------- invitations ----------

test("Invite: owner invites, invitee previews and accepts once", async () => {
  const owner = await makeUser("owner@example.com", "Olivia Owner");
  const orgId = await makeWorkspace(owner, "Acme Agency");

  const sent = await invite(orgId, owner, "Friend@Example.com", "admin");
  assert.equal(sent.status, 201, JSON.stringify(sent.body));
  assert.equal(sent.body.invitation.email, "friend@example.com");
  assert.equal(sent.body.invitation.status, "pending");

  const message = lastEmailTo("friend@example.com");
  assert.match(message.subject, /Olivia Owner invited you to Acme Agency/);
  assert.match(message.text, /https:\/\/app\.leadleak\.test\/invite\//);
  const raw = tokenFromEmail(message);

  const preview = await ctx.request(`/api/invitations/${raw}`);
  assert.equal(preview.status, 200);
  assert.equal(preview.body.invitation.organization.name, "Acme Agency");
  assert.equal(preview.body.invitation.role, "admin");
  assert.equal(preview.body.invitation.invitedBy, "Olivia Owner");
  assert.equal(preview.body.invitation.accountExists, false);

  const listed = await ctx.request(`/api/organizations/${orgId}/invitations`, { token: owner.token });
  assert.equal(listed.body.invitations.length, 1);

  const anonymous = await ctx.request(`/api/invitations/${raw}/accept`, { method: "POST" });
  assert.equal(anonymous.status, 401);

  const friend = await makeUser("friend@example.com");
  const accepted = await accept(raw, friend);
  assert.equal(accepted.status, 200);
  assert.equal(accepted.body.organizationId, orgId);

  const workspaces = await ctx.request("/api/organizations", { token: friend.token });
  assert.equal(workspaces.body.organizations.length, 1);
  assert.equal(workspaces.body.organizations[0].role, "admin");

  const reuse = await accept(raw, friend);
  assert.equal(reuse.status, 404);
  const previewAfter = await ctx.request(`/api/invitations/${raw}`);
  assert.equal(previewAfter.status, 404);
});

test("Invite: only the invited address can accept", async () => {
  const owner = await makeUser("owner@example.com");
  const orgId = await makeWorkspace(owner);
  await invite(orgId, owner, "right@example.com");
  const raw = tokenFromEmail(lastEmailTo("right@example.com"));

  const stranger = await makeUser("wrong@example.com");
  const response = await accept(raw, stranger);
  assert.equal(response.status, 403);
  assert.equal(response.body.code, "INVITATION_EMAIL_MISMATCH");

  assert.equal(await Membership.countDocuments({ user: stranger.user._id }), 0);
});

test("Invite: a new person can register from the invite and is confirmed by accepting", async () => {
  const owner = await makeUser("owner@example.com");
  const orgId = await makeWorkspace(owner);
  await invite(orgId, owner, "newbie@example.com");
  const raw = tokenFromEmail(lastEmailTo("newbie@example.com"));

  const registered = await registerViaApi(ctx.request, { email: "newbie@example.com" });
  assert.equal(registered.user.emailVerified, false);

  const accepted = await accept(raw, { token: registered.token });
  assert.equal(accepted.status, 200);
  assert.equal(accepted.body.user.emailVerified, true);
});

test("Invite: role rules for owners, admins and members", async () => {
  const owner = await makeUser("owner@example.com");
  const admin = await makeUser("admin@example.com");
  const member = await makeUser("member@example.com");
  const orgId = await makeWorkspace(owner);
  await addMember(orgId, admin, "admin");
  await addMember(orgId, member, "member");

  assert.equal((await invite(orgId, admin, "a@example.com", "member")).status, 201);
  assert.equal((await invite(orgId, admin, "b@example.com", "admin")).status, 403);
  assert.equal((await invite(orgId, member, "c@example.com", "member")).status, 403);
  assert.equal((await invite(orgId, owner, "d@example.com", "admin")).status, 201);

  const memberList = await ctx.request(`/api/organizations/${orgId}/invitations`, { token: member.token });
  assert.equal(memberList.status, 403);

  const invalidRole = await invite(orgId, owner, "e@example.com", "owner");
  assert.equal(invalidRole.status, 400);
});

test("Invite: duplicates and existing members are refused", async () => {
  const owner = await makeUser("owner@example.com");
  const member = await makeUser("member@example.com");
  const orgId = await makeWorkspace(owner);
  await addMember(orgId, member);

  assert.equal((await invite(orgId, owner, "dup@example.com")).status, 201);
  assert.equal((await invite(orgId, owner, "dup@example.com")).status, 409);
  assert.equal((await invite(orgId, owner, "member@example.com")).status, 409);
  assert.equal((await invite(orgId, owner, "owner@example.com")).status, 409);
});

test("Invite: resend is throttled, replaces the link, and expired invites can be re-sent", async () => {
  const owner = await makeUser("owner@example.com");
  const orgId = await makeWorkspace(owner);
  const sent = await invite(orgId, owner, "later@example.com");
  const invitationId = sent.body.invitation.id;
  const firstLink = tokenFromEmail(lastEmailTo("later@example.com"));

  const tooSoon = await ctx.request(`/api/organizations/${orgId}/invitations/${invitationId}/resend`, {
    method: "POST",
    token: owner.token,
  });
  assert.equal(tooSoon.status, 429);

  await Invitation.updateOne({ _id: invitationId }, { $set: { lastSentAt: new Date(Date.now() - 120000) } });
  const resent = await ctx.request(`/api/organizations/${orgId}/invitations/${invitationId}/resend`, {
    method: "POST",
    token: owner.token,
  });
  assert.equal(resent.status, 200);
  const secondLink = tokenFromEmail(lastEmailTo("later@example.com"));
  assert.notEqual(firstLink, secondLink);
  assert.equal((await ctx.request(`/api/invitations/${firstLink}`)).status, 404);
  assert.equal((await ctx.request(`/api/invitations/${secondLink}`)).status, 200);

  // Expired: the link stops working and a fresh invitation can be sent.
  await Invitation.updateOne({ _id: invitationId }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
  assert.equal((await ctx.request(`/api/invitations/${secondLink}`)).status, 404);
  assert.equal((await invite(orgId, owner, "later@example.com")).status, 201);
});

test("Invite: revoked invitations stop working", async () => {
  const owner = await makeUser("owner@example.com");
  const orgId = await makeWorkspace(owner);
  const sent = await invite(orgId, owner, "gone@example.com");
  const raw = tokenFromEmail(lastEmailTo("gone@example.com"));

  const revoked = await ctx.request(`/api/organizations/${orgId}/invitations/${sent.body.invitation.id}`, {
    method: "DELETE",
    token: owner.token,
  });
  assert.equal(revoked.status, 200);

  assert.equal((await ctx.request(`/api/invitations/${raw}`)).status, 404);
  const person = await makeUser("gone@example.com");
  assert.equal((await accept(raw, person)).status, 404);
});

test("Invite: outsiders cannot see or manage another workspace's team", async () => {
  const owner = await makeUser("owner@example.com");
  const outsider = await makeUser("outsider@example.com");
  const orgId = await makeWorkspace(owner);
  const sent = await invite(orgId, owner, "x@example.com");

  for (const [method, path] of [
    ["GET", `/api/organizations/${orgId}/members`],
    ["GET", `/api/organizations/${orgId}/invitations`],
    ["POST", `/api/organizations/${orgId}/invitations`],
    ["DELETE", `/api/organizations/${orgId}/invitations/${sent.body.invitation.id}`],
    ["POST", `/api/organizations/${orgId}/leave`],
  ]) {
    const response = await ctx.request(path, {
      method,
      token: outsider.token,
      body: method === "POST" ? { email: "y@example.com", role: "member" } : undefined,
    });
    assert.equal(response.status, 404, `${method} ${path}`);
  }

  const invalidId = await ctx.request("/api/organizations/not-an-id/members", { token: owner.token });
  assert.equal(invalidId.status, 400);
});

// ---------- members, roles, removal ----------

test("Members: listed for every member, owner first", async () => {
  const owner = await makeUser("owner@example.com");
  const member = await makeUser("member@example.com");
  const orgId = await makeWorkspace(owner);
  await addMember(orgId, member);

  const list = await membersOf(orgId, member);
  assert.equal(list.members.length, 2);
  assert.equal(list.members[0].role, "owner");
  assert.equal(list.currentRole, "member");
  assert.equal(list.members[1].user.email, "member@example.com");
  assert.equal(list.members[0].user.password, undefined);
});

test("Roles: only the owner changes roles, and never their own", async () => {
  const owner = await makeUser("owner@example.com");
  const admin = await makeUser("admin@example.com");
  const member = await makeUser("member@example.com");
  const orgId = await makeWorkspace(owner);
  const adminId = await addMember(orgId, admin, "admin");
  const memberId = await addMember(orgId, member);
  const ownerId = (await membersOf(orgId, owner)).currentMemberId;

  const byAdmin = await ctx.request(`/api/organizations/${orgId}/members/${memberId}`, {
    method: "PATCH",
    token: admin.token,
    body: { role: "admin" },
  });
  assert.equal(byAdmin.status, 403);

  const promote = await ctx.request(`/api/organizations/${orgId}/members/${memberId}`, {
    method: "PATCH",
    token: owner.token,
    body: { role: "admin" },
  });
  assert.equal(promote.status, 200);
  assert.equal(promote.body.member.role, "admin");

  const demote = await ctx.request(`/api/organizations/${orgId}/members/${adminId}`, {
    method: "PATCH",
    token: owner.token,
    body: { role: "member" },
  });
  assert.equal(demote.status, 200);

  const ownerChange = await ctx.request(`/api/organizations/${orgId}/members/${ownerId}`, {
    method: "PATCH",
    token: owner.token,
    body: { role: "member" },
  });
  assert.equal(ownerChange.status, 400);

  const toOwner = await ctx.request(`/api/organizations/${orgId}/members/${memberId}`, {
    method: "PATCH",
    token: owner.token,
    body: { role: "owner" },
  });
  assert.equal(toOwner.status, 400);
});

test("Remove: admins remove members only; nobody removes the owner", async () => {
  const owner = await makeUser("owner@example.com");
  const admin = await makeUser("admin@example.com");
  const admin2 = await makeUser("admin2@example.com");
  const member = await makeUser("member@example.com");
  const orgId = await makeWorkspace(owner);
  await addMember(orgId, admin, "admin");
  const admin2Id = await addMember(orgId, admin2, "admin");
  const memberId = await addMember(orgId, member);
  const ownerId = (await membersOf(orgId, owner)).currentMemberId;

  const remove = (person, id) =>
    ctx.request(`/api/organizations/${orgId}/members/${id}`, { method: "DELETE", token: person.token });

  assert.equal((await remove(admin, admin2Id)).status, 403);
  assert.equal((await remove(admin, ownerId)).status, 403);
  assert.equal((await remove(member, admin2Id)).status, 403);
  assert.equal((await remove(owner, ownerId)).status, 400);

  assert.equal((await remove(admin, memberId)).status, 200);
  const lostAccess = await ctx.request(`/api/organizations/${orgId}`, { token: member.token });
  assert.equal(lostAccess.status, 404);

  assert.equal((await remove(owner, admin2Id)).status, 200);
  assert.equal((await membersOf(orgId, owner)).members.length, 2);
});

test("Remove: a removed member can be invited back", async () => {
  const owner = await makeUser("owner@example.com");
  const member = await makeUser("back@example.com");
  const orgId = await makeWorkspace(owner);
  const memberId = await addMember(orgId, member);

  await ctx.request(`/api/organizations/${orgId}/members/${memberId}`, { method: "DELETE", token: owner.token });

  assert.equal((await invite(orgId, owner, "back@example.com", "admin")).status, 201);
  const raw = tokenFromEmail(lastEmailTo("back@example.com"));
  assert.equal((await accept(raw, member)).status, 200);

  const membership = await Membership.findById(memberId);
  assert.equal(membership.status, "active");
  assert.equal(membership.role, "admin");
});

test("Leave: members can leave, the owner cannot", async () => {
  const owner = await makeUser("owner@example.com");
  const member = await makeUser("member@example.com");
  const orgId = await makeWorkspace(owner);
  await addMember(orgId, member);

  const ownerLeave = await ctx.request(`/api/organizations/${orgId}/leave`, { method: "POST", token: owner.token });
  assert.equal(ownerLeave.status, 400);

  const memberLeave = await ctx.request(`/api/organizations/${orgId}/leave`, { method: "POST", token: member.token });
  assert.equal(memberLeave.status, 200);

  const workspaces = await ctx.request("/api/organizations", { token: member.token });
  assert.equal(workspaces.body.organizations.length, 0);
});

// ---------- ownership transfer ----------

test("Transfer: needs the password, swaps roles and updates the workspace owner", async () => {
  const owner = await makeUser("owner@example.com");
  const member = await makeUser("member@example.com", "Mia Member");
  const orgId = await makeWorkspace(owner);
  const memberId = await addMember(orgId, member);

  const byMember = await ctx.request(`/api/organizations/${orgId}/transfer-ownership`, {
    method: "POST",
    token: member.token,
    body: { memberId, password: "StrongPass123" },
  });
  assert.equal(byMember.status, 403);

  const wrongPassword = await ctx.request(`/api/organizations/${orgId}/transfer-ownership`, {
    method: "POST",
    token: owner.token,
    body: { memberId, password: "WrongPass000" },
  });
  assert.equal(wrongPassword.status, 400);

  const transferred = await ctx.request(`/api/organizations/${orgId}/transfer-ownership`, {
    method: "POST",
    token: owner.token,
    body: { memberId, password: "StrongPass123" },
  });
  assert.equal(transferred.status, 200);

  const list = await membersOf(orgId, owner);
  const roles = Object.fromEntries(list.members.map((m) => [m.user.email, m.role]));
  assert.deepEqual(roles, { "member@example.com": "owner", "owner@example.com": "admin" });
  assert.equal(String((await Organization.findById(orgId)).owner), String(member.user._id));

  // The previous owner can now leave; the new owner can delete the workspace.
  assert.equal((await ctx.request(`/api/organizations/${orgId}/leave`, { method: "POST", token: owner.token })).status, 200);
  assert.equal((await ctx.request(`/api/organizations/${orgId}`, { method: "DELETE", token: member.token })).status, 200);
});

// ---------- workspace deletion ----------

test("Workspace deletion revokes pending invitations", async () => {
  const owner = await makeUser("owner@example.com");
  const orgId = await makeWorkspace(owner);
  await invite(orgId, owner, "pending@example.com");
  const raw = tokenFromEmail(lastEmailTo("pending@example.com"));

  const deleted = await ctx.request(`/api/organizations/${orgId}`, { method: "DELETE", token: owner.token });
  assert.equal(deleted.status, 200);

  assert.equal((await ctx.request(`/api/invitations/${raw}`)).status, 404);
  assert.equal(await Invitation.countDocuments({ status: "pending" }), 0);
});
