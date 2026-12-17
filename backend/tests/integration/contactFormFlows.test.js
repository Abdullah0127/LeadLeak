// ========================================
// Phase 3: contact form monitors through the API, alerts, preferences
// and the lease-based scheduler
// ========================================

import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";

import { startTestServer } from "../helpers/testServer.js";
import { startFormFixtureServer } from "../helpers/formFixtures.js";

let ctx;
let fixture;
let User;
let Organization;
let Membership;
let Website;
let ContactFormMonitor;
let ContactFormCheck;
let Alert;
let generateToken;
let scheduler;
let jobRunner;
let closeBrowserPool;

before(async () => {
  ctx = await startTestServer();
  fixture = await startFormFixtureServer();
  ({ default: User } = await import("../../models/User.js"));
  ({ default: Organization } = await import("../../models/Organization.js"));
  ({ default: Membership } = await import("../../models/Membership.js"));
  ({ default: Website } = await import("../../models/Website.js"));
  ({ default: ContactFormMonitor } = await import("../../models/ContactFormMonitor.js"));
  ({ default: ContactFormCheck } = await import("../../models/ContactFormCheck.js"));
  ({ default: Alert } = await import("../../models/Alert.js"));
  ({ default: generateToken } = await import("../../utils/generateToken.js"));
  scheduler = await import("../../services/monitoringScheduler.js");
  jobRunner = await import("../../services/jobRunner.js");
  ({ closeBrowserPool } = await import("../../services/browserPool.js"));
});

beforeEach(async () => {
  await ctx.resetDatabase();
  fixture.setBroken(false);
});

after(async () => {
  await closeBrowserPool();
  await fixture.stop();
  await ctx.stop();
});

// ---------- helpers ----------

const makeUser = async (email) => {
  const user = await User.create({ name: email.split("@")[0], email, password: "StrongPass123" });
  return { user, token: generateToken(user._id), email };
};

// Owner with a workspace and a verified website on the fixture server.
const setup = async () => {
  const owner = await makeUser("owner@example.com");
  const organization = await Organization.create({ name: "Acme", type: "business", owner: owner.user._id });
  await Membership.create({ user: owner.user._id, organization: organization._id, role: "owner", status: "active" });
  const website = await Website.create({
    name: "Acme site",
    url: fixture.baseURL,
    organization: organization._id,
    addedBy: owner.user._id,
    verificationStatus: "verified",
    verifiedAt: new Date(),
  });
  return { owner, organization, website, orgId: String(organization._id) };
};

// Monitors pointing at loopback pages are created directly: the API only
// accepts public URLs (covered by its own test below).
const makeMonitor = (env, path, extra = {}) =>
  ContactFormMonitor.create({
    organization: env.organization._id,
    website: env.website._id,
    name: `Form ${path}`,
    formUrl: fixture.url(path),
    ...extra,
  });

const testNow = (env, monitor, token = env.owner.token) =>
  ctx.request(`/api/contact-form-monitors/${env.orgId}/${monitor._id}/test?wait=true`, {
    method: "POST",
    token,
  });

// ---------- API ----------

test("API: the create endpoint accepts site pages and refuses private and foreign URLs", async () => {
  const env = await setup();

  const privateIp = await ctx.request("/api/contact-form-monitors", {
    method: "POST",
    token: env.owner.token,
    body: { organization: env.orgId, website: String(env.website._id), name: "Contact", formUrl: "http://10.0.0.5/contact" },
  });
  assert.equal(privateIp.status, 400);
  assert.match(privateIp.body.message, /Private or reserved/);

  const foreign = await ctx.request("/api/contact-form-monitors", {
    method: "POST",
    token: env.owner.token,
    body: { organization: env.orgId, website: String(env.website._id), name: "Contact", formUrl: "http://localhost:9/contact" },
  });
  assert.equal(foreign.status, 400);
  assert.match(foreign.body.message, /must belong to the monitored website/);

  const created = await ctx.request("/api/contact-form-monitors", {
    method: "POST",
    token: env.owner.token,
    body: { organization: env.orgId, website: String(env.website._id), name: "Contact", formUrl: fixture.url("/cf7"), isMonitoringEnabled: true },
  });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  assert.equal(created.body.monitor.isMonitoringEnabled, true);
  assert.ok(created.body.monitor.nextCheckAt);
  assert.equal(created.body.monitor.checkLeaseUntil, undefined);

  const invalid = await ctx.request("/api/contact-form-monitors", {
    method: "POST",
    token: env.owner.token,
    body: { organization: env.orgId, website: String(env.website._id), name: "", formUrl: "not a url" },
  });
  assert.equal(invalid.status, 400);
  assert.equal(invalid.body.message, "Validation failed.");

  const badInterval = await ctx.request("/api/contact-form-monitors", {
    method: "POST",
    token: env.owner.token,
    body: { organization: env.orgId, website: String(env.website._id), name: "x", formUrl: "https://example.com/contact", checkIntervalHours: 3 },
  });
  assert.equal(badInterval.status, 400);
});

test("API: inspect lists the forms on a page", async () => {
  const env = await setup();

  const response = await ctx.request("/api/contact-form-monitors/inspect", {
    method: "POST",
    token: env.owner.token,
    body: { organization: env.orgId, website: String(env.website._id), formUrl: fixture.url("/two-forms") },
  });

  assert.equal(response.status, 200, JSON.stringify(response.body));
  assert.equal(response.body.inspection.formsFound, 2);
  assert.equal(response.body.inspection.recommendedFormIndex, 1);
});

test("API: Test now records a working result and history", async () => {
  const env = await setup();
  const monitor = await makeMonitor(env, "/cf7");

  const response = await testNow(env, monitor);

  assert.equal(response.status, 200, JSON.stringify(response.body));
  assert.equal(response.body.success, true);
  assert.equal(response.body.monitor.lastStatus, "working");
  assert.equal(response.body.monitor.confirmedStatus, "working");
  assert.equal(response.body.monitor.manualTestStartedAt, null);

  const history = await ctx.request(`/api/contact-form-monitors/${env.orgId}/${monitor._id}/history`, {
    token: env.owner.token,
  });
  assert.equal(history.status, 200);
  assert.equal(history.body.total, 1);
  assert.equal(history.body.checks[0].status, "working");
  assert.equal(history.body.checks[0].trigger, "manual");
  assert.equal(history.body.checks[0].detection, "contact_form_7");

  const stored = await ContactFormMonitor.findById(monitor._id);
  assert.equal(stored.manualTestStartedAt, null, "the manual test claim is released");
});

test("API: Test now without wait returns 202 and finishes in the background", async () => {
  const env = await setup();
  const monitor = await makeMonitor(env, "/cf7");

  const response = await ctx.request(`/api/contact-form-monitors/${env.orgId}/${monitor._id}/test`, {
    method: "POST",
    token: env.owner.token,
  });
  assert.equal(response.status, 202);
  assert.equal(response.body.testing, true);

  // A second request while it runs is refused.
  const second = await ctx.request(`/api/contact-form-monitors/${env.orgId}/${monitor._id}/test`, {
    method: "POST",
    token: env.owner.token,
  });
  assert.equal(second.status, 409);
  assert.equal(second.body.code, "TEST_IN_PROGRESS");

  const deadline = Date.now() + 60000;
  let stored;
  do {
    await new Promise((resolve) => setTimeout(resolve, 250));
    stored = await ContactFormMonitor.findById(monitor._id);
  } while (stored.manualTestStartedAt && Date.now() < deadline);

  assert.equal(stored.manualTestStartedAt, null);
  assert.equal(stored.lastStatus, "working");
});

test("API: members can view monitors but only owners and admins can test or change them", async () => {
  const env = await setup();
  const monitor = await makeMonitor(env, "/cf7");
  const member = await makeUser("member@example.com");
  await Membership.create({ user: member.user._id, organization: env.organization._id, role: "member", status: "active" });
  const outsider = await makeUser("outsider@example.com");

  const list = await ctx.request(`/api/contact-form-monitors/organization/${env.orgId}?website=${env.website._id}`, {
    token: member.token,
  });
  assert.equal(list.status, 200);
  assert.equal(list.body.total, 1);
  assert.equal(list.body.monitors[0].checkLeaseUntil, undefined);

  assert.equal((await testNow(env, monitor, member.token)).status, 403);

  const patch = await ctx.request(`/api/contact-form-monitors/${env.orgId}/${monitor._id}`, {
    method: "PATCH",
    token: member.token,
    body: { name: "Renamed" },
  });
  assert.equal(patch.status, 403);

  const remove = await ctx.request(`/api/contact-form-monitors/${env.orgId}/${monitor._id}`, {
    method: "DELETE",
    token: member.token,
  });
  assert.equal(remove.status, 403);

  const foreign = await ctx.request(`/api/contact-form-monitors/${env.orgId}/${monitor._id}`, {
    token: outsider.token,
  });
  assert.equal(foreign.status, 403);
});

test("API: settings can be updated and turning monitoring on schedules a test", async () => {
  const env = await setup();
  const monitor = await makeMonitor(env, "/custom-indicator");

  const response = await ctx.request(`/api/contact-form-monitors/${env.orgId}/${monitor._id}`, {
    method: "PATCH",
    token: env.owner.token,
    body: {
      name: "Main contact form",
      successIndicator: "Got it, cheers",
      checkIntervalHours: 6,
      testFields: { "your-name": "QA Bot" },
      isMonitoringEnabled: true,
    },
  });

  assert.equal(response.status, 200, JSON.stringify(response.body));
  assert.equal(response.body.monitor.name, "Main contact form");
  assert.equal(response.body.monitor.checkIntervalHours, 6);
  assert.equal(response.body.monitor.isMonitoringEnabled, true);
  assert.ok(new Date(response.body.monitor.nextCheckAt) <= new Date(Date.now() + 61000));

  const badKey = await ctx.request(`/api/contact-form-monitors/${env.orgId}/${monitor._id}`, {
    method: "PATCH",
    token: env.owner.token,
    body: { testFields: { "$where": "x" } },
  });
  assert.equal(badKey.status, 400);

  const result = await testNow(env, monitor);
  assert.equal(result.body.result.result, "working");
  assert.equal(JSON.parse(fixture.received.at(-1).body)["your-name"], "QA Bot");
});

test("API: deleting a monitor hides it and stops monitoring", async () => {
  const env = await setup();
  const monitor = await makeMonitor(env, "/cf7", { isMonitoringEnabled: true });

  const removed = await ctx.request(`/api/contact-form-monitors/${env.orgId}/${monitor._id}`, {
    method: "DELETE",
    token: env.owner.token,
  });
  assert.equal(removed.status, 200);

  const stored = await ContactFormMonitor.findById(monitor._id);
  assert.equal(stored.isArchived, true);
  assert.equal(stored.isMonitoringEnabled, false);

  const again = await ctx.request(`/api/contact-form-monitors/${env.orgId}/${monitor._id}`, {
    token: env.owner.token,
  });
  assert.equal(again.status, 404);
});

// ---------- confirmed state and alerts ----------

test("Alerts: a form is failed only after two failures, alerts once, then recovers", async () => {
  const env = await setup();
  const monitor = await makeMonitor(env, "/cf7");

  fixture.setBroken(true);

  const first = await testNow(env, monitor);
  assert.equal(first.body.monitor.lastStatus, "failed");
  assert.equal(first.body.monitor.confirmedStatus, "unknown");
  assert.equal(await Alert.countDocuments({ type: "form_failed" }), 0, "one failure is not enough");

  const second = await testNow(env, monitor);
  assert.equal(second.body.monitor.confirmedStatus, "failed");
  assert.equal(await Alert.countDocuments({ type: "form_failed" }), 1);

  const third = await testNow(env, monitor);
  assert.equal(third.body.monitor.confirmedStatus, "failed");
  assert.equal(await Alert.countDocuments({ type: "form_failed" }), 1, "no repeat alert while still failing");

  const failedAlert = await Alert.findOne({ type: "form_failed" });
  assert.equal(String(failedAlert.contactFormMonitor), String(monitor._id));
  assert.equal(failedAlert.status, "sent");

  const email = ctx.emails().find((message) => /not working/.test(message.subject));
  assert.ok(email, "an alert email was sent");
  assert.match(email.text, /Contact page: http:\/\/127\.0\.0\.1/);

  fixture.setBroken(false);

  const recovered = await testNow(env, monitor);
  assert.equal(recovered.body.monitor.confirmedStatus, "working");
  assert.equal(await Alert.countDocuments({ type: "form_recovered" }), 1);

  const alerts = await ctx.request(`/api/alerts/organization/${env.orgId}?type=form_failed`, {
    token: env.owner.token,
  });
  assert.equal(alerts.status, 200);
  assert.equal(alerts.body.alerts.total, 1);
  assert.equal(alerts.body.alerts.records[0].contactFormMonitor.name, "Form /cf7");
});

test("Alerts: a CAPTCHA result never counts as a failure", async () => {
  const env = await setup();
  const monitor = await makeMonitor(env, "/captcha");

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const response = await testNow(env, monitor);
    assert.equal(response.body.monitor.lastStatus, "blocked");
    assert.equal(response.body.monitor.consecutiveFailures, 0);
  }

  assert.equal(await Alert.countDocuments({}), 0);
});

test("Alerts: two tests finishing together create only one alert", async () => {
  const env = await setup();
  const monitor = await makeMonitor(env, "/broken", { consecutiveFailures: 1 });
  const { recordContactFormResult } = await import("../../services/contactFormRunService.js");

  const failure = { result: "failed", error: "HTTP 500", errorCode: "SUBMIT_HTTP_ERROR" };
  const stale = await ContactFormMonitor.findById(monitor._id);

  await Promise.all([
    recordContactFormResult(stale, failure),
    recordContactFormResult(stale, failure),
  ]);

  assert.equal(await Alert.countDocuments({ type: "form_failed" }), 1);
  assert.equal(await ContactFormCheck.countDocuments({}), 2, "both results are kept in history");
});

// ---------- notification preferences ----------

test("Preferences: members choose alert emails; when everyone opts out the alert is skipped", async () => {
  const env = await setup();

  const initial = await ctx.request(`/api/organizations/${env.orgId}/notifications`, { token: env.owner.token });
  assert.equal(initial.status, 200);
  assert.deepEqual(initial.body.notifications, {
    websiteDown: true,
    websiteRecovered: true,
    sslExpiring: true,
    formFailed: true,
    formRecovered: true,
  });

  const updated = await ctx.request(`/api/organizations/${env.orgId}/notifications`, {
    method: "PATCH",
    token: env.owner.token,
    body: { formFailed: false },
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.notifications.formFailed, false);

  const unknownKey = await ctx.request(`/api/organizations/${env.orgId}/notifications`, {
    method: "PATCH",
    token: env.owner.token,
    body: { everything: false },
  });
  assert.equal(unknownKey.status, 400);

  const monitor = await makeMonitor(env, "/broken", { consecutiveFailures: 1 });
  const { recordContactFormResult } = await import("../../services/contactFormRunService.js");
  ctx.clearEmails();

  await recordContactFormResult(monitor, { result: "failed", error: "HTTP 500" });

  const alert = await Alert.findOne({ type: "form_failed" });
  assert.equal(alert.status, "skipped");
  assert.equal(ctx.emails().length, 0);
});

// ---------- scheduler ----------

test("Scheduler: concurrent workers claim every due website exactly once", async () => {
  const env = await setup();
  const docs = [];
  for (let index = 0; index < 60; index += 1) {
    docs.push({
      url: `https://site-${index}.example.com`,
      organization: env.organization._id,
      addedBy: env.owner.user._id,
      verificationStatus: "verified",
      isMonitoringEnabled: true,
      nextCheckAt: index % 2 ? null : new Date(Date.now() - 1000),
    });
  }
  // Not due and disabled websites must be ignored.
  docs.push({ url: "https://later.example.com", organization: env.organization._id, addedBy: env.owner.user._id, verificationStatus: "verified", isMonitoringEnabled: true, nextCheckAt: new Date(Date.now() + 3600000) });
  docs.push({ url: "https://off.example.com", organization: env.organization._id, addedBy: env.owner.user._id, verificationStatus: "verified", isMonitoringEnabled: false });
  await Website.insertMany(docs);

  const claimed = [];
  const worker = async () => {
    for (;;) {
      const website = await jobRunner.claimDueDocument(Website, scheduler.WEBSITE_ELIGIBLE_FILTER, 60000);
      if (!website) return;
      claimed.push(String(website._id));
    }
  };

  await Promise.all(Array.from({ length: 8 }, worker));

  assert.equal(claimed.length, 60);
  assert.equal(new Set(claimed).size, 60, "no website was claimed twice");

  // Leased websites are not due again until released.
  assert.equal(await jobRunner.claimDueDocument(Website, scheduler.WEBSITE_ELIGIBLE_FILTER, 60000), null);
});

test("Scheduler: a crashed worker's lease expires and the job is picked up again", async () => {
  const env = await setup();
  await Website.create({
    url: "https://crash.example.com",
    organization: env.organization._id,
    addedBy: env.owner.user._id,
    verificationStatus: "verified",
    isMonitoringEnabled: true,
    checkLeaseUntil: new Date(Date.now() - 1000),
  });

  const website = await jobRunner.claimDueDocument(Website, scheduler.WEBSITE_ELIGIBLE_FILTER, 60000);
  assert.ok(website);
});

test("Scheduler: a scheduled form test runs, is recorded and books the next run", async () => {
  const env = await setup();
  const monitor = await makeMonitor(env, "/cf7", { isMonitoringEnabled: true, checkIntervalHours: 6 });

  const claimed = await jobRunner.claimDueDocument(ContactFormMonitor, scheduler.FORM_ELIGIBLE_FILTER, 300000);
  assert.equal(String(claimed._id), String(monitor._id));

  const outcome = await scheduler.runFormJob(claimed);
  assert.equal(outcome.status, "working");

  const stored = await ContactFormMonitor.findById(monitor._id);
  assert.equal(stored.checkLeaseUntil, null);
  const hours = (stored.nextCheckAt - Date.now()) / 3600000;
  assert.ok(hours > 5.9 && hours < 6.2, `next run in ~6h, got ${hours}`);

  const check = await ContactFormCheck.findOne({ contactFormMonitor: monitor._id });
  assert.equal(check.trigger, "scheduled");
});

test("Scheduler: after a first failure the form is re-tested sooner", async () => {
  const env = await setup();
  const monitor = await makeMonitor(env, "/broken", { isMonitoringEnabled: true });

  const claimed = await jobRunner.claimDueDocument(ContactFormMonitor, scheduler.FORM_ELIGIBLE_FILTER, 300000);
  await scheduler.runFormJob(claimed);

  const stored = await ContactFormMonitor.findById(monitor._id);
  const minutes = (stored.nextCheckAt - Date.now()) / 60000;
  assert.ok(minutes > 10 && minutes < 21, `retry in ~15 min, got ${minutes}`);
});

test("Scheduler: forms of unverified websites are not tested", async () => {
  const env = await setup();
  const monitor = await makeMonitor(env, "/cf7", { isMonitoringEnabled: true });
  await Website.updateOne({ _id: env.website._id }, { $set: { verificationStatus: "pending" } });

  const claimed = await jobRunner.claimDueDocument(ContactFormMonitor, scheduler.FORM_ELIGIBLE_FILTER, 300000);
  const outcome = await scheduler.runFormJob(claimed);

  assert.match(outcome.error, /not verified/);
  assert.equal(await ContactFormCheck.countDocuments({ contactFormMonitor: monitor._id }), 0);
});

test("Scheduler: the job runner never exceeds its concurrency", async () => {
  let running = 0;
  let peak = 0;
  let remaining = 25;

  const runner = jobRunner.createJobRunner({
    name: "test",
    concurrency: 4,
    pollMs: 1000,
    claim: async () => (remaining-- > 0 ? { id: remaining } : null),
    run: async () => {
      running += 1;
      peak = Math.max(peak, running);
      await new Promise((resolve) => setTimeout(resolve, 20));
      running -= 1;
    },
  });

  runner.start();
  const deadline = Date.now() + 5000;
  while ((remaining > 0 || runner.active > 0) && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  assert.equal(await runner.stop({ waitMs: 1000 }), true);

  assert.equal(peak, 4);
  assert.ok(remaining <= 0);
});

test("Websites: two stale checks of the same website create only one down alert", async () => {
  const env = await setup();
  const { checkWebsite } = await import("../../services/websiteMonitoringService.js");

  // Loopback is refused by the HTTP check before any DNS lookup, so each
  // check observes "down" without touching the network.
  const website = await Website.create({
    url: "http://127.0.0.1:1",
    organization: env.organization._id,
    addedBy: env.owner.user._id,
    verificationStatus: "verified",
    isMonitoringEnabled: true,
    consecutiveFailures: 1,
  });

  // Two workers loaded the same website before either finished.
  const copyA = await Website.findById(website._id);
  const copyB = await Website.findById(website._id);

  const first = await checkWebsite(copyA);
  const second = await checkWebsite(copyB);

  assert.equal(first.status, "down");
  assert.equal(second.status, "down");
  assert.equal(await Alert.countDocuments({ type: "website_down" }), 1);

  const stored = await Website.findById(website._id);
  assert.equal(stored.confirmedStatus, "down");
});
