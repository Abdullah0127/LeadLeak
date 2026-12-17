// ========================================
// Phase 5: platform admin panel (/api/admin)
// ========================================

import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";

import { startTestServer } from "../helpers/testServer.js";

Object.assign(process.env, {
  PLATFORM_ADMIN_EMAILS: "boss@leadleak.test, second@leadleak.test",
  BANK_NAME: "Test Bank",
  BANK_ACCOUNT_TITLE: "LeadLeak",
  BANK_ACCOUNT_NUMBER: "0001234567",
});

let ctx;
let User;
let Organization;
let Membership;
let Website;
let Subscription;
let Payment;
let AdminAuditLog;
let generateToken;
let billing;
let scheduler;

before(async () => {
  ctx = await startTestServer();
  ({ default: User } = await import("../../models/User.js"));
  ({ default: Organization } = await import("../../models/Organization.js"));
  ({ default: Membership } = await import("../../models/Membership.js"));
  ({ default: Website } = await import("../../models/Website.js"));
  ({ default: Subscription } = await import("../../models/Subscription.js"));
  ({ default: Payment } = await import("../../models/Payment.js"));
  ({ default: AdminAuditLog } = await import("../../models/AdminAuditLog.js"));
  ({ default: generateToken } = await import("../../utils/generateToken.js"));
  billing = await import("../../services/billingService.js");
  scheduler = await import("../../services/monitoringScheduler.js");
});

beforeEach(async () => {
  await ctx.resetDatabase();
  billing.clearEntitlementCache();
  scheduler.clearOrganizationActiveCache();
});

after(async () => {
  await ctx.stop();
});

const makeUser = async (email, fields = {}) => {
  const user = await User.create({ name: email.split("@")[0], email, password: "StrongPass123", ...fields });
  return { user, token: generateToken(user._id), email };
};

const makeWorkspace = async (name = "Acme", ownerEmail = "owner@example.com") => {
  const owner = await makeUser(ownerEmail);
  const organization = await Organization.create({ name, type: "business", owner: owner.user._id });
  await Membership.create({ user: owner.user._id, organization: organization._id, role: "owner", status: "active" });
  return { owner, organization, orgId: String(organization._id) };
};

const admin = () => makeUser("boss@leadleak.test");

const get = (path, token) => ctx.request(path, { token });
const post = (path, token, body = {}) => ctx.request(path, { method: "POST", token, body });

// ---------- access ----------

test("Admin API: only platform admins get in; everyone else sees a 404", async () => {
  const boss = await admin();
  const customer = await makeUser("customer@example.com");
  // An admin email that has not been confirmed yet does not count.
  const unverified = await makeUser("second@leadleak.test", { emailVerified: false });

  for (const path of ["/api/admin/overview", "/api/admin/users", "/api/admin/workspaces", "/api/admin/payments", "/api/admin/monitoring", "/api/admin/audit"]) {
    assert.equal((await get(path, customer.token)).status, 404, path);
    assert.equal((await get(path, unverified.token)).status, 404, path);
    assert.equal((await get(path)).status, 401, path);
    assert.equal((await get(path, boss.token)).status, 200, path);
  }

  const action = await post(`/api/admin/users/${customer.user._id}/suspend`, customer.token, { reason: "nope" });
  assert.equal(action.status, 404);

  const me = await get("/api/users/me", boss.token);
  assert.equal(me.body.user.isPlatformAdmin, true);

  // Login tells the app where to send the user.
  const bossLogin = await post("/api/auth/login", undefined, { email: "boss@leadleak.test", password: "StrongPass123" });
  assert.equal(bossLogin.body.user.isPlatformAdmin, true);
  const customerLogin = await post("/api/auth/login", undefined, { email: "customer@example.com", password: "StrongPass123" });
  assert.equal(customerLogin.body.user.isPlatformAdmin, false);
});

// ---------- overview ----------

test("Overview: counts users, workspaces, plans, revenue and signups", async () => {
  const boss = await admin();
  const acme = await makeWorkspace("Acme");
  const beta = await makeWorkspace("Beta", "beta@example.com");
  await makeUser("suspended@example.com", { isActive: false, suspendedAt: new Date() });
  await makeUser("new@example.com", { emailVerified: false });

  await Subscription.create({ organization: acme.organization._id, provider: "trial", status: "trialing", trialEndsAt: new Date(Date.now() + 86400000) });
  await Subscription.create({ organization: beta.organization._id, plan: "agency", provider: "manual", status: "active", currentPeriodEnd: new Date(Date.now() + 20 * 86400000) });
  await Website.create({ url: "https://down.example.com", organization: acme.organization._id, addedBy: acme.owner.user._id, verificationStatus: "verified", isMonitoringEnabled: true, confirmedStatus: "down" });
  await Payment.create({ organization: beta.organization._id, method: "easypaisa", plan: "agency", months: 1, amount: 11000, currency: "PKR", status: "approved", reference: "EP1", reviewedAt: new Date() });
  await Payment.create({ organization: acme.organization._id, method: "bank_transfer", plan: "pro", months: 1, amount: 4500, currency: "PKR", status: "pending", reference: "BT1" });

  const response = await get("/api/admin/overview", boss.token);
  assert.equal(response.status, 200);
  const data = response.body;

  assert.equal(data.users.total, 5);
  assert.equal(data.users.today, 5);
  assert.equal(data.users.suspended, 1);
  assert.equal(data.users.unverified, 1);
  assert.equal(data.workspaces.active, 2);
  assert.equal(data.monitoring.websites, 1);
  assert.equal(data.monitoring.downWebsites, 1);
  assert.equal(data.billing.trialing, 1);
  assert.equal(data.billing.paid, 1);
  assert.equal(data.billing.plans.agency.manual, 1);
  assert.equal(data.billing.mrr.PKR, 11000);
  assert.equal(data.billing.pendingPayments, 1);
  assert.equal(data.billing.revenueThisMonth.PKR, 11000);
  assert.equal(data.signups.length, 30);
  assert.equal(data.signups.at(-1).count, 5);
  assert.ok(data.recentUsers.length > 0);
});

// ---------- users ----------

test("Users: search, filter and paginate; details show workspaces", async () => {
  const boss = await admin();
  const acme = await makeWorkspace("Acme", "ali@example.com");
  await makeUser("sara@example.com");
  await makeUser("gone@example.com", { isActive: false, suspendedAt: new Date() });
  await makeUser("deleted@example.com", { isActive: false, deletedAt: new Date() });

  const all = await get("/api/admin/users", boss.token);
  assert.equal(all.body.total, 4); // deleted accounts are hidden by default
  assert.ok(all.body.items.find((user) => user.email === "boss@leadleak.test").isPlatformAdmin);

  const search = await get("/api/admin/users?q=ALI", boss.token);
  assert.deepEqual(search.body.items.map((user) => user.email), ["ali@example.com"]);
  assert.equal(search.body.items[0].workspaces, 1);

  // Regex characters are treated as text.
  assert.equal((await get("/api/admin/users?q=.*", boss.token)).body.total, 0);

  const suspended = await get("/api/admin/users?status=suspended", boss.token);
  assert.deepEqual(suspended.body.items.map((user) => user.status), ["suspended"]);

  const deleted = await get("/api/admin/users?status=deleted", boss.token);
  assert.equal(deleted.body.total, 1);

  const paged = await get("/api/admin/users?limit=2&page=2", boss.token);
  assert.equal(paged.body.items.length, 2);
  assert.equal(paged.body.totalPages, 2);

  const detail = await get(`/api/admin/users/${acme.owner.user._id}`, boss.token);
  assert.equal(detail.status, 200);
  assert.equal(detail.body.user.email, "ali@example.com");
  assert.equal(detail.body.workspaces[0].name, "Acme");
  assert.equal(detail.body.workspaces[0].role, "owner");

  assert.equal((await get("/api/admin/users/000000000000000000000000", boss.token)).status, 404);
  assert.equal((await get("/api/admin/users/not-an-id", boss.token)).status, 404);
});

test("Users: suspending signs the user out and blocks login until lifted", async () => {
  const boss = await admin();
  const customer = await makeUser("customer@example.com");

  // A reason is required.
  assert.equal((await post(`/api/admin/users/${customer.user._id}/suspend`, boss.token, {})).status, 400);

  const suspend = await post(`/api/admin/users/${customer.user._id}/suspend`, boss.token, { reason: "Spam signups" });
  assert.equal(suspend.status, 200);

  const me = await get("/api/users/me", customer.token);
  assert.equal(me.status, 401);
  assert.equal(me.body.code, "ACCOUNT_SUSPENDED");

  const login = await post("/api/auth/login", undefined, { email: "customer@example.com", password: "StrongPass123" });
  assert.equal(login.status, 403);
  assert.equal(login.body.code, "ACCOUNT_SUSPENDED");

  const twice = await post(`/api/admin/users/${customer.user._id}/suspend`, boss.token, { reason: "again" });
  assert.equal(twice.status, 409);

  const lift = await post(`/api/admin/users/${customer.user._id}/unsuspend`, boss.token, {});
  assert.equal(lift.status, 200);

  const again = await post("/api/auth/login", undefined, { email: "customer@example.com", password: "StrongPass123" });
  assert.equal(again.status, 200);
  assert.ok((await User.findById(customer.user._id)).lastLoginAt);

  const log = await get(`/api/admin/audit?targetId=${customer.user._id}`, boss.token);
  assert.deepEqual(log.body.items.map((entry) => entry.action), ["user.unsuspend", "user.suspend"]);
  assert.equal(log.body.items[1].reason, "Spam signups");
  assert.equal(log.body.items[1].actorEmail, "boss@leadleak.test");
});

test("Users: admins cannot suspend themselves or other admins", async () => {
  const boss = await admin();
  const other = await makeUser("second@leadleak.test");

  const self = await post(`/api/admin/users/${boss.user._id}/suspend`, boss.token, { reason: "testing" });
  assert.equal(self.status, 409);
  assert.equal(self.body.code, "SELF_ACTION");

  const peer = await post(`/api/admin/users/${other.user._id}/suspend`, boss.token, { reason: "testing" });
  assert.equal(peer.status, 409);
  assert.equal(peer.body.code, "TARGET_IS_ADMIN");
});

test("Users: confirm an email address and send a password reset link", async () => {
  const boss = await admin();
  const customer = await makeUser("customer@example.com", { emailVerified: false });

  const verify = await post(`/api/admin/users/${customer.user._id}/verify-email`, boss.token);
  assert.equal(verify.status, 200);
  assert.equal((await User.findById(customer.user._id)).emailVerified, true);
  assert.equal((await post(`/api/admin/users/${customer.user._id}/verify-email`, boss.token)).status, 409);

  ctx.clearEmails();
  const reset = await post(`/api/admin/users/${customer.user._id}/password-reset`, boss.token);
  assert.equal(reset.status, 200);
  const email = ctx.emails().find((message) => [].concat(message.to).includes("customer@example.com"));
  assert.ok(email);
  assert.match(email.text, /reset-password\?token=/);
});

// ---------- workspaces ----------

test("Workspaces: list with owner, counts and plan; filter by billing state", async () => {
  const boss = await admin();
  const acme = await makeWorkspace("Acme");
  const beta = await makeWorkspace("Beta Corp", "beta@example.com");
  await Website.create({ url: "https://a.example.com", organization: acme.organization._id, addedBy: acme.owner.user._id });
  await Subscription.create({ organization: acme.organization._id, provider: "trial", status: "trialing", trialEndsAt: new Date(Date.now() + 86400000) });
  await Subscription.create({ organization: beta.organization._id, plan: "starter", provider: "manual", status: "active", currentPeriodEnd: new Date(Date.now() - 30 * 86400000) });

  const list = await get("/api/admin/workspaces", boss.token);
  assert.equal(list.body.total, 2);
  const row = list.body.items.find((item) => item.name === "Acme");
  assert.equal(row.owner.email, "owner@example.com");
  assert.equal(row.members, 1);
  assert.equal(row.websites, 1);
  assert.equal(row.access.state, "trialing");

  assert.deepEqual((await get("/api/admin/workspaces?q=beta", boss.token)).body.items.map((item) => item.name), ["Beta Corp"]);
  assert.deepEqual((await get("/api/admin/workspaces?billing=trialing", boss.token)).body.items.map((item) => item.name), ["Acme"]);
  assert.deepEqual((await get("/api/admin/workspaces?billing=expired", boss.token)).body.items.map((item) => item.name), ["Beta Corp"]);
  assert.equal((await get("/api/admin/workspaces?billing=paid", boss.token)).body.total, 0);

  const detail = await get(`/api/admin/workspaces/${acme.orgId}`, boss.token);
  assert.equal(detail.status, 200);
  assert.equal(detail.body.workspace.owner.email, "owner@example.com");
  assert.equal(detail.body.members.length, 1);
  assert.equal(detail.body.websites.length, 1);
  assert.equal(detail.body.access.state, "trialing");
});

test("Workspaces: suspension pauses monitoring and blocks new websites until lifted", async () => {
  const boss = await admin();
  const acme = await makeWorkspace("Acme");
  const website = await Website.create({ url: "https://a.example.com", organization: acme.organization._id, addedBy: acme.owner.user._id, verificationStatus: "verified" });

  assert.equal(await scheduler.isOrganizationActive(acme.orgId), true);

  const suspend = await post(`/api/admin/workspaces/${acme.orgId}/suspend`, boss.token, { reason: "Chargeback" });
  assert.equal(suspend.status, 200);

  // Monitoring skips the workspace.
  assert.equal(await scheduler.isOrganizationActive(acme.orgId), false);
  assert.equal(await billing.isWebsiteEntitled(acme.orgId, website._id), false);

  // Members still sign in and see a clear reason.
  const billingPage = await get(`/api/billing/${acme.orgId}`, acme.owner.token);
  assert.equal(billingPage.status, 200);
  assert.equal(billingPage.body.access.state, "suspended");

  const add = await ctx.request("/api/websites", {
    method: "POST",
    token: acme.owner.token,
    body: { organizationId: acme.orgId, url: "https://b.example.com" },
  });
  assert.equal(add.status, 402);
  assert.match(add.body.message, /suspended/);

  const lift = await post(`/api/admin/workspaces/${acme.orgId}/unsuspend`, boss.token, {});
  assert.equal(lift.status, 200);
  assert.equal(await scheduler.isOrganizationActive(acme.orgId), true);
  assert.equal((await get(`/api/billing/${acme.orgId}`, acme.owner.token)).body.access.state, "trialing");

  const detail = await get(`/api/admin/workspaces/${acme.orgId}`, boss.token);
  assert.deepEqual(detail.body.audit.map((entry) => entry.action), ["workspace.unsuspend", "workspace.suspend"]);
});

test("Workspaces: extend a trial and give a plan; card subscriptions are left to Stripe", async () => {
  const boss = await admin();
  const acme = await makeWorkspace("Acme");
  const trialEnd = new Date(Date.now() + 2 * 86400000);
  await Subscription.create({ organization: acme.organization._id, provider: "trial", status: "trialing", trialEndsAt: trialEnd });

  assert.equal((await post(`/api/admin/workspaces/${acme.orgId}/extend-trial`, boss.token, { days: 500 })).status, 400);

  const extend = await post(`/api/admin/workspaces/${acme.orgId}/extend-trial`, boss.token, { days: 7, reason: "Onboarding call" });
  assert.equal(extend.status, 200);
  let subscription = await Subscription.findOne({ organization: acme.organization._id });
  assert.equal(Math.round((subscription.trialEndsAt - trialEnd) / 86400000), 7);

  assert.equal((await post(`/api/admin/workspaces/${acme.orgId}/grant-plan`, boss.token, { plan: "agency", reason: "partner" })).status, 400);

  const grant = await post(`/api/admin/workspaces/${acme.orgId}/grant-plan`, boss.token, { plan: "agency", months: 3, reason: "Partner deal" });
  assert.equal(grant.status, 200);
  subscription = await Subscription.findOne({ organization: acme.organization._id });
  assert.equal(subscription.plan, "agency");
  assert.equal(subscription.provider, "manual");
  assert.ok(subscription.currentPeriodEnd > new Date(Date.now() + 88 * 86400000));

  const billingPage = await get(`/api/billing/${acme.orgId}`, acme.owner.token);
  assert.equal(billingPage.body.access.plan, "agency");

  // A trial can no longer be extended once on a paid plan.
  assert.equal((await post(`/api/admin/workspaces/${acme.orgId}/extend-trial`, boss.token, { days: 3 })).status, 409);

  await Subscription.updateOne({ organization: acme.organization._id }, { $set: { provider: "stripe", status: "active" } });
  const stripe = await post(`/api/admin/workspaces/${acme.orgId}/grant-plan`, boss.token, { plan: "pro", days: 10, reason: "test" });
  assert.equal(stripe.status, 409);
  assert.equal(stripe.body.code, "STRIPE_ACTIVE");

  const log = await get("/api/admin/audit?action=workspace", boss.token);
  assert.deepEqual(log.body.items.map((entry) => entry.action), ["workspace.grant_plan", "workspace.extend_trial"]);
  assert.equal(log.body.items[0].details.plan, "agency");
});

// ---------- payments ----------

test("Payments: list, filter and review; every review is audited", async () => {
  const boss = await admin();
  const acme = await makeWorkspace("Acme");
  const pending = await Payment.create({ organization: acme.organization._id, method: "bank_transfer", plan: "pro", months: 1, amount: 4500, currency: "PKR", status: "pending", reference: "TXN-100", submittedBy: acme.owner.user._id });
  const second = await Payment.create({ organization: acme.organization._id, method: "bank_transfer", plan: "pro", months: 1, amount: 4500, currency: "PKR", status: "pending", reference: "TXN-200", submittedBy: acme.owner.user._id });
  await Payment.create({ organization: acme.organization._id, method: "stripe", plan: "pro", months: 1, amount: 1500, currency: "USD", status: "paid", stripeInvoiceId: "in_1" });

  const all = await get("/api/admin/payments", boss.token);
  assert.equal(all.body.total, 3);
  assert.equal(all.body.pending, 2);

  assert.equal((await get("/api/admin/payments?method=stripe", boss.token)).body.total, 1);
  assert.equal((await get("/api/admin/payments?status=pending", boss.token)).body.items[0].reference, "TXN-100");
  assert.deepEqual((await get("/api/admin/payments?q=200", boss.token)).body.items.map((item) => item.reference), ["TXN-200"]);

  const approve = await post(`/api/admin/payments/${pending._id}/approve`, boss.token, { note: "Matched statement" });
  assert.equal(approve.status, 200);
  assert.equal((await Subscription.findOne({ organization: acme.organization._id })).plan, "pro");
  assert.equal((await post(`/api/admin/payments/${pending._id}/approve`, boss.token)).status, 409);

  // The older billing route still works and is audited too.
  const reject = await post(`/api/billing/admin/payments/${second._id}/reject`, boss.token, { note: "Not received" });
  assert.equal(reject.status, 200);

  const log = await get(`/api/admin/audit?targetId=${acme.orgId}`, boss.token);
  assert.deepEqual(log.body.items.map((entry) => entry.action), ["payment.reject", "payment.approve"]);
  assert.equal(await AdminAuditLog.countDocuments({}), 2);
});

// ---------- monitoring ----------

test("Monitoring: health shows down websites, overdue checks and system info", async () => {
  const boss = await admin();
  const acme = await makeWorkspace("Acme");
  await Website.create({ name: "Down site", url: "https://down.example.com", organization: acme.organization._id, addedBy: acme.owner.user._id, verificationStatus: "verified", isMonitoringEnabled: true, confirmedStatus: "down", nextCheckAt: new Date(Date.now() - 60 * 60 * 1000) });
  await Website.create({ url: "https://up.example.com", organization: acme.organization._id, addedBy: acme.owner.user._id, verificationStatus: "verified", isMonitoringEnabled: true, confirmedStatus: "up", nextCheckAt: new Date(Date.now() + 60000) });

  const response = await get("/api/admin/monitoring", boss.token);
  assert.equal(response.status, 200);
  assert.equal(response.body.websites.monitored, 2);
  assert.equal(response.body.websites.down, 1);
  assert.equal(response.body.websites.overdue, 1);
  assert.equal(response.body.downWebsites[0].name, "Down site");
  assert.equal(response.body.downWebsites[0].organization.name, "Acme");
  assert.equal(response.body.system.database, "connected");
  assert.equal(response.body.system.integrations.platformAdmins, 2);
});
