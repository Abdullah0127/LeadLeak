// ========================================
// Phase 4: plans, trial, limits, bank transfer / EasyPaisa, Stripe
// ========================================

import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import Stripe from "stripe";

import { startTestServer } from "../helpers/testServer.js";

const WEBHOOK_SECRET = "whsec_leadleak_test_secret";

Object.assign(process.env, {
  STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET,
  STRIPE_PRICE_STARTER: "price_starter",
  STRIPE_PRICE_PRO: "price_pro",
  STRIPE_PRICE_AGENCY: "price_agency",
  BANK_NAME: "Test Bank",
  BANK_ACCOUNT_TITLE: "LeadLeak",
  BANK_ACCOUNT_NUMBER: "0001234567",
  EASYPAISA_ACCOUNT_TITLE: "LeadLeak",
  EASYPAISA_NUMBER: "03001234567",
  PLATFORM_ADMIN_EMAILS: "staff@leadleak.test",
});

// Offline Stripe instance: used only to sign and verify webhook payloads.
const signer = new Stripe("sk_test_offline_signing_only");

let ctx;
let User;
let Organization;
let Membership;
let Website;
let Subscription;
let Payment;
let generateToken;
let billing;
let stripeService;
let scheduler;
let reminders;

// ---------- fake Stripe client ----------

const stripeCalls = { customers: [], sessions: [], portal: [] };
const remoteSubscriptions = new Map();

const fakeStripe = {
  customers: {
    create: async (params) => {
      stripeCalls.customers.push(params);
      return { id: `cus_${stripeCalls.customers.length}` };
    },
  },
  checkout: {
    sessions: {
      create: async (params) => {
        stripeCalls.sessions.push(params);
        return { id: "cs_test", url: "https://checkout.stripe.test/session" };
      },
    },
  },
  billingPortal: {
    sessions: {
      create: async (params) => {
        stripeCalls.portal.push(params);
        return { url: "https://billing.stripe.test/portal" };
      },
    },
  },
  subscriptions: {
    retrieve: async (id) => {
      const subscription = remoteSubscriptions.get(id);
      if (!subscription) throw new Error(`No such subscription ${id}`);
      return subscription;
    },
  },
  webhooks: signer.webhooks,
};

const remoteSubscription = ({ id = "sub_1", customer = "cus_1", status = "active", price = "price_agency", periodEnd, cancel = false, organizationId }) => {
  const subscription = {
    id,
    object: "subscription",
    customer,
    status,
    cancel_at_period_end: cancel,
    metadata: organizationId ? { organizationId: String(organizationId) } : {},
    items: { data: [{ price: { id: price }, current_period_end: Math.floor(periodEnd.getTime() / 1000) }] },
  };
  remoteSubscriptions.set(id, subscription);
  return subscription;
};

const sendWebhook = async (event, { secret = WEBHOOK_SECRET } = {}) => {
  const payload = JSON.stringify(event);
  const signature = signer.webhooks.generateTestHeaderString({ payload, secret });

  const response = await fetch(`${ctx.baseURL}/api/billing/stripe/webhook`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Stripe-Signature": signature },
    body: payload,
  });

  return { status: response.status, body: await response.json().catch(() => null) };
};

// ---------- setup ----------

before(async () => {
  ctx = await startTestServer();
  ({ default: User } = await import("../../models/User.js"));
  ({ default: Organization } = await import("../../models/Organization.js"));
  ({ default: Membership } = await import("../../models/Membership.js"));
  ({ default: Website } = await import("../../models/Website.js"));
  ({ default: Subscription } = await import("../../models/Subscription.js"));
  ({ default: Payment } = await import("../../models/Payment.js"));
  ({ default: generateToken } = await import("../../utils/generateToken.js"));
  billing = await import("../../services/billingService.js");
  stripeService = await import("../../services/stripeService.js");
  scheduler = await import("../../services/monitoringScheduler.js");
  reminders = await import("../../services/billingReminderService.js");
  stripeService.setStripeClientForTests(fakeStripe);
});

beforeEach(async () => {
  await ctx.resetDatabase();
  billing.clearEntitlementCache();
  remoteSubscriptions.clear();
  stripeCalls.customers.length = 0;
  stripeCalls.sessions.length = 0;
  stripeCalls.portal.length = 0;
});

after(async () => {
  stripeService.setStripeClientForTests(null);
  await ctx.stop();
});

const makeUser = async (email) => {
  const user = await User.create({ name: email.split("@")[0], email, password: "StrongPass123" });
  return { user, token: generateToken(user._id), email };
};

const setup = async () => {
  const owner = await makeUser("owner@example.com");
  const organization = await Organization.create({ name: "Acme", type: "business", owner: owner.user._id });
  await Membership.create({ user: owner.user._id, organization: organization._id, role: "owner", status: "active" });
  return { owner, organization, orgId: String(organization._id) };
};

const addWebsites = async (env, count, start = 0) => {
  const docs = [];
  for (let index = start; index < start + count; index += 1) {
    docs.push({
      url: `https://site-${index}.example.com`,
      organization: env.organization._id,
      addedBy: env.owner.user._id,
      verificationStatus: "verified",
      createdAt: new Date(Date.now() - (1000 - index) * 60000),
    });
  }
  return Website.insertMany(docs);
};

const getBilling = (env, token = env.owner.token) => ctx.request(`/api/billing/${env.orgId}`, { token });

const submitPayment = (env, body, token = env.owner.token) =>
  ctx.request(`/api/billing/${env.orgId}/manual-payments`, { method: "POST", token, body });

const setSubscription = (env, fields) =>
  Subscription.findOneAndUpdate(
    { organization: env.organization._id },
    { $set: fields },
    { upsert: true, returnDocument: "after" },
  );

// ---------- trial and limits ----------

test("Billing: a workspace starts with a 14-day Pro trial", async () => {
  const env = await setup();
  const response = await getBilling(env);

  assert.equal(response.status, 200);
  assert.equal(response.body.subscription.provider, "trial");
  assert.equal(response.body.access.active, true);
  assert.equal(response.body.access.plan, "pro");
  assert.equal(response.body.access.state, "trialing");
  const days = (new Date(response.body.subscription.trialEndsAt) - Date.now()) / 86400000;
  assert.ok(days > 13.9 && days <= 14);

  assert.deepEqual(response.body.plans.map((plan) => [plan.id, plan.usd, plan.pkr, plan.websites]), [
    ["starter", 5, 1500, 1],
    ["pro", 15, 4500, 5],
    ["agency", 39, 11000, 20],
  ]);
  assert.equal(response.body.paymentOptions.stripe, true);
  assert.deepEqual(response.body.paymentOptions.manual.map((method) => method.id), ["bank_transfer", "easypaisa"]);
  assert.equal(response.body.canManage, true);

  // Reading again never creates a second trial.
  await getBilling(env);
  assert.equal(await Subscription.countDocuments({}), 1);
});

test("Limits: the plan's website limit is enforced when adding a website", async () => {
  const env = await setup();
  await addWebsites(env, 5);

  const response = await ctx.request("/api/websites", {
    method: "POST",
    token: env.owner.token,
    body: { organizationId: env.orgId, url: "https://sixth.example.com" },
  });

  assert.equal(response.status, 402);
  assert.equal(response.body.code, "PLAN_LIMIT");
  assert.match(response.body.message, /5 websites/);
});

test("Limits: after the trial ends monitoring stops and nothing new can be added", async () => {
  const env = await setup();
  const [website] = await addWebsites(env, 1);
  await setSubscription(env, { provider: "trial", status: "trialing", trialEndsAt: new Date(Date.now() - 1000) });

  const create = await ctx.request("/api/websites", {
    method: "POST",
    token: env.owner.token,
    body: { organizationId: env.orgId, url: "https://new.example.com" },
  });
  assert.equal(create.status, 402);
  assert.equal(create.body.code, "SUBSCRIPTION_INACTIVE");
  assert.match(create.body.message, /trial has ended/);

  const toggle = await ctx.request(`/api/websites/${website._id}/monitoring`, {
    method: "PATCH",
    token: env.owner.token,
    body: { enabled: true },
  });
  assert.equal(toggle.status, 402);

  // The scheduler skips the website without checking it.
  await Website.updateOne({ _id: website._id }, { $set: { isMonitoringEnabled: true } });
  const outcome = await scheduler.runWebsiteJob(await Website.findById(website._id));
  assert.deepEqual(outcome, { skipped: true, reason: "plan" });
});

test("Limits: Starter covers only the oldest website and has no form monitoring", async () => {
  const env = await setup();
  const [oldest, newer] = await addWebsites(env, 2);
  await setSubscription(env, { provider: "manual", status: "active", plan: "starter", currentPeriodEnd: new Date(Date.now() + 86400000 * 20) });

  assert.equal(await billing.isWebsiteEntitled(env.organization._id, oldest._id), true);
  assert.equal(await billing.isWebsiteEntitled(env.organization._id, newer._id), false);
  assert.equal(await billing.isWebsiteEntitled(env.organization._id, oldest._id, { forms: true }), false);

  const toggle = await ctx.request(`/api/websites/${newer._id}/monitoring`, {
    method: "PATCH",
    token: env.owner.token,
    body: { enabled: true },
  });
  assert.equal(toggle.status, 402);
  assert.match(toggle.body.message, /over your Starter plan's limit/);

  const form = await ctx.request("/api/contact-form-monitors", {
    method: "POST",
    token: env.owner.token,
    body: { organization: env.orgId, website: String(oldest._id), name: "Contact", formUrl: `${oldest.url}/contact` },
  });
  assert.equal(form.status, 402);
  assert.match(form.body.message, /Pro and Agency/);
});

test("Access: grace period, past-due cards and cancellations", () => {
  const now = new Date("2026-06-10T00:00:00Z");
  const day = 86400000;

  const manualGrace = billing.computeAccess({ provider: "manual", plan: "pro", currentPeriodEnd: new Date(now - day) }, now);
  assert.equal(manualGrace.active, true);
  assert.equal(manualGrace.state, "grace");

  const manualExpired = billing.computeAccess({ provider: "manual", plan: "pro", currentPeriodEnd: new Date(now - 4 * day) }, now);
  assert.equal(manualExpired.active, false);
  assert.equal(manualExpired.reason, "expired");

  const pastDue = billing.computeAccess({ provider: "stripe", status: "past_due", plan: "pro", currentPeriodEnd: new Date(now - day) }, now);
  assert.equal(pastDue.active, true);

  const canceling = billing.computeAccess({ provider: "stripe", status: "active", cancelAtPeriodEnd: true, plan: "agency", currentPeriodEnd: new Date(now.getTime() + day) }, now);
  assert.equal(canceling.state, "canceling");

  const canceled = billing.computeAccess({ provider: "stripe", status: "canceled", plan: "agency", currentPeriodEnd: new Date(now - day) }, now);
  assert.equal(canceled.active, false);
  assert.equal(canceled.reason, "canceled");

  assert.equal(billing.addMonths(new Date("2026-01-31T00:00:00Z"), 1).toISOString().slice(0, 10), "2026-02-28");
});

// ---------- bank transfer / EasyPaisa ----------

test("Manual: owner submits, admin approves, the plan starts after the trial", async () => {
  const env = await setup();
  const staff = await makeUser("staff@leadleak.test");
  const member = await makeUser("member@example.com");
  await Membership.create({ user: member.user._id, organization: env.organization._id, role: "member", status: "active" });

  const trial = (await getBilling(env)).body.subscription;

  assert.equal(
    (await submitPayment(env, { method: "easypaisa", plan: "pro", months: 3, reference: "EP123456" }, member.token)).status,
    403,
  );

  const submitted = await submitPayment(env, {
    method: "easypaisa",
    plan: "pro",
    months: 3,
    reference: "EP123456",
    payerName: "Owner",
    payerAccount: "03001112222",
  });
  assert.equal(submitted.status, 201, JSON.stringify(submitted.body));
  assert.equal(submitted.body.payment.status, "pending");
  assert.equal(submitted.body.payment.amount, 13500);
  assert.equal(submitted.body.payment.currency, "PKR");
  assert.ok(ctx.emails().some((message) => [].concat(message.to).includes("staff@leadleak.test")));

  const duplicate = await submitPayment(env, { method: "easypaisa", plan: "pro", months: 1, reference: "EP123456" });
  assert.equal(duplicate.status, 409);
  assert.equal(duplicate.body.code, "DUPLICATE_REFERENCE");

  // Only LeadLeak staff can see the review queue.
  assert.equal((await ctx.request("/api/billing/admin/payments", { token: env.owner.token })).status, 404);
  const queue = await ctx.request("/api/billing/admin/payments", { token: staff.token });
  assert.equal(queue.status, 200);
  assert.equal(queue.body.total, 1);
  assert.equal(queue.body.payments[0].organization.name, "Acme");

  const me = await ctx.request("/api/users/me", { token: staff.token });
  assert.equal(me.body.user.isPlatformAdmin, true);

  ctx.clearEmails();
  const paymentId = submitted.body.payment._id;
  const approved = await ctx.request(`/api/billing/admin/payments/${paymentId}/approve`, {
    method: "POST",
    token: staff.token,
    body: { note: "Received" },
  });
  assert.equal(approved.status, 200);

  const again = await ctx.request(`/api/billing/admin/payments/${paymentId}/approve`, { method: "POST", token: staff.token, body: {} });
  assert.equal(again.status, 409);

  const after = (await getBilling(env)).body;
  assert.equal(after.subscription.provider, "manual");
  assert.equal(after.subscription.plan, "pro");
  assert.equal(after.access.state, "active");
  const expectedEnd = billing.addMonths(new Date(trial.trialEndsAt), 3);
  assert.equal(new Date(after.subscription.currentPeriodEnd).toISOString(), expectedEnd.toISOString());
  assert.equal(after.payments[0].status, "approved");
  assert.ok(ctx.emails().some((message) => /approved/.test(message.subject)));
});

test("Manual: renewing the same plan extends it; rejected IDs can be re-submitted", async () => {
  const env = await setup();
  const staff = await makeUser("staff@leadleak.test");
  const periodEnd = new Date(Date.now() + 10 * 86400000);
  await setSubscription(env, { provider: "manual", status: "active", plan: "agency", currentPeriodEnd: periodEnd });

  const first = await submitPayment(env, { method: "bank_transfer", plan: "agency", months: 1, reference: "TRX-001" });
  const rejected = await ctx.request(`/api/billing/admin/payments/${first.body.payment._id}/reject`, {
    method: "POST",
    token: staff.token,
    body: { note: "Not found in statement" },
  });
  assert.equal(rejected.status, 200);
  await new Promise((resolve) => setTimeout(resolve, 100));
  assert.ok(ctx.emails().some((message) => /could not be confirmed/.test(message.subject)));

  const retry = await submitPayment(env, { method: "bank_transfer", plan: "agency", months: 1, reference: "TRX-001" });
  assert.equal(retry.status, 201);
  assert.equal(retry.body.payment.amount, 11000);

  await ctx.request(`/api/billing/admin/payments/${retry.body.payment._id}/approve`, { method: "POST", token: staff.token, body: {} });
  const subscription = await Subscription.findOne({ organization: env.organization._id });
  assert.equal(subscription.currentPeriodEnd.toISOString(), billing.addMonths(periodEnd, 1).toISOString());
});

test("Manual: invalid input and unavailable methods are refused", async () => {
  const env = await setup();

  const badMonths = await submitPayment(env, { method: "easypaisa", plan: "pro", months: 2, reference: "EP99999" });
  assert.equal(badMonths.status, 400);

  const badReference = await submitPayment(env, { method: "easypaisa", plan: "pro", months: 1, reference: "<script>" });
  assert.equal(badReference.status, 400);

  const previous = process.env.EASYPAISA_NUMBER;
  delete process.env.EASYPAISA_NUMBER;
  try {
    const unavailable = await submitPayment(env, { method: "easypaisa", plan: "pro", months: 1, reference: "EP77777" });
    assert.equal(unavailable.status, 400);
    assert.equal(unavailable.body.code, "METHOD_UNAVAILABLE");
  } finally {
    process.env.EASYPAISA_NUMBER = previous;
  }
});

// ---------- Stripe ----------

test("Stripe: checkout creates one customer and a subscription session", async () => {
  const env = await setup();

  const first = await ctx.request(`/api/billing/${env.orgId}/stripe/checkout`, {
    method: "POST",
    token: env.owner.token,
    body: { plan: "agency" },
  });
  assert.equal(first.status, 200, JSON.stringify(first.body));
  assert.equal(first.body.url, "https://checkout.stripe.test/session");

  const session = stripeCalls.sessions[0];
  assert.equal(session.mode, "subscription");
  assert.equal(session.client_reference_id, env.orgId);
  assert.deepEqual(session.line_items, [{ price: "price_agency", quantity: 1 }]);
  assert.match(session.success_url, /\/billing\?checkout=success/);

  await ctx.request(`/api/billing/${env.orgId}/stripe/checkout`, { method: "POST", token: env.owner.token, body: { plan: "pro" } });
  assert.equal(stripeCalls.customers.length, 1, "the Stripe customer is reused");

  const invalid = await ctx.request(`/api/billing/${env.orgId}/stripe/checkout`, { method: "POST", token: env.owner.token, body: { plan: "gold" } });
  assert.equal(invalid.status, 400);
});

test("Stripe: webhooks are verified, processed once and keep the plan in sync", async () => {
  const env = await setup();
  await setSubscription(env, { stripeCustomerId: "cus_1" });
  const periodEnd = new Date(Date.now() + 30 * 86400000);
  remoteSubscription({ periodEnd, organizationId: env.organization._id });

  const event = {
    id: "evt_checkout_1",
    object: "event",
    type: "checkout.session.completed",
    data: { object: { id: "cs_1", client_reference_id: env.orgId, subscription: "sub_1", customer: "cus_1" } },
  };

  const forged = await sendWebhook(event, { secret: "whsec_wrong" });
  assert.equal(forged.status, 400);
  assert.equal((await Subscription.findOne({ organization: env.organization._id })).provider, "trial");

  const delivered = await sendWebhook(event);
  assert.equal(delivered.status, 200);
  assert.equal(delivered.body.outcome, "processed");

  const synced = await Subscription.findOne({ organization: env.organization._id });
  assert.equal(synced.provider, "stripe");
  assert.equal(synced.plan, "agency");
  assert.equal(synced.status, "active");
  assert.equal(synced.stripeSubscriptionId, "sub_1");
  assert.equal(Math.floor(synced.currentPeriodEnd / 1000), Math.floor(periodEnd / 1000));

  assert.equal((await sendWebhook(event)).body.outcome, "duplicate");

  // Card customers cannot also submit bank payments.
  const manual = await submitPayment(env, { method: "bank_transfer", plan: "pro", months: 1, reference: "TRX-555" });
  assert.equal(manual.status, 409);
  assert.equal(manual.body.code, "STRIPE_ACTIVE");

  // Invoice history.
  await sendWebhook({
    id: "evt_invoice_1",
    object: "event",
    type: "invoice.paid",
    data: {
      object: {
        id: "in_1",
        customer: "cus_1",
        amount_paid: 3900,
        amount_due: 3900,
        hosted_invoice_url: "https://invoice.stripe.test/in_1",
        parent: { subscription_details: { subscription: "sub_1" } },
        lines: { data: [{ pricing: { price_details: { price: "price_agency" } }, period: { start: 1, end: 2 } }] },
      },
    },
  });
  const invoice = await Payment.findOne({ stripeInvoiceId: "in_1" });
  assert.equal(invoice.status, "paid");
  assert.equal(invoice.amount, 3900);
  assert.equal(invoice.currency, "USD");

  // Portal for the existing customer.
  const portal = await ctx.request(`/api/billing/${env.orgId}/stripe/portal`, { method: "POST", token: env.owner.token });
  assert.equal(portal.body.url, "https://billing.stripe.test/portal");

  // Cancellation at the end of a past period ends access.
  remoteSubscription({ status: "canceled", periodEnd: new Date(Date.now() - 86400000), organizationId: env.organization._id });
  await sendWebhook({
    id: "evt_deleted_1",
    object: "event",
    type: "customer.subscription.deleted",
    data: { object: { id: "sub_1" } },
  });
  const access = (await getBilling(env)).body.access;
  assert.equal(access.active, false);
  assert.equal(access.reason, "canceled");
});

test("Stripe: a failed card payment marks the plan past due and emails the owner", async () => {
  const env = await setup();
  remoteSubscription({ status: "past_due", periodEnd: new Date(Date.now() - 3600000), organizationId: env.organization._id });
  await setSubscription(env, { provider: "stripe", status: "active", stripeCustomerId: "cus_1", stripeSubscriptionId: "sub_1", plan: "agency" });
  ctx.clearEmails();

  const response = await sendWebhook({
    id: "evt_failed_1",
    object: "event",
    type: "invoice.payment_failed",
    data: { object: { id: "in_2", customer: "cus_1", amount_due: 3900, parent: { subscription_details: { subscription: "sub_1" } }, lines: { data: [] } } },
  });
  assert.equal(response.status, 200);

  const subscription = await Subscription.findOne({ organization: env.organization._id });
  assert.equal(subscription.status, "past_due");
  assert.equal((await getBilling(env)).body.access.active, true, "still inside the grace period");
  await new Promise((resolve) => setTimeout(resolve, 100));
  assert.ok(ctx.emails().some((message) => /card payment failed/.test(message.subject)));
});

// ---------- reminders ----------

test("Reminders: trial and renewal reminders are sent once", async () => {
  const env = await setup();
  await setSubscription(env, { provider: "trial", status: "trialing", trialEndsAt: new Date(Date.now() + 2 * 86400000) });
  ctx.clearEmails();

  assert.equal(await reminders.runBillingReminders(), 1);
  assert.equal(await reminders.runBillingReminders(), 0);
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.ok(ctx.emails().some((message) => /trial ends in 2 days/.test(message.subject)));

  await setSubscription(env, { provider: "manual", plan: "pro", status: "active", currentPeriodEnd: new Date(Date.now() + 5 * 86400000) });
  assert.equal(await reminders.runBillingReminders(), 1);
  assert.equal(await reminders.runBillingReminders(), 0);
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.ok(ctx.emails().some((message) => /plan expires in 5 days/.test(message.subject)));
});
