// ========================================
// Phase 3: small units (no database, no browser)
// ========================================

import { test } from "node:test";
import assert from "node:assert/strict";

import { historyRetentionDays, historyRetentionSeconds } from "../../config/retention.js";
import { createLimiter, BusyError } from "../../utils/concurrency.js";
import { pickTestValue, FORM_TEST_EMAIL } from "../../services/contactFormBrowserService.js";
import { nextConfirmedState, nextFormCheckAt } from "../../services/contactFormRunService.js";
import { isSchedulerEnabled } from "../../services/monitoringScheduler.js";
import { dueJobFilter } from "../../services/jobRunner.js";
import router from "../../routes/contactFormMonitorRoutes.js";

test("Retention: off by default, at least 31 days when set", () => {
  assert.equal(historyRetentionDays({}), null);
  assert.equal(historyRetentionDays({ HISTORY_RETENTION_DAYS: "0" }), null);
  assert.equal(historyRetentionDays({ HISTORY_RETENTION_DAYS: "7" }), 31);
  assert.equal(historyRetentionDays({ HISTORY_RETENTION_DAYS: "90" }), 90);
  assert.equal(historyRetentionSeconds({ HISTORY_RETENTION_DAYS: "90" }), 90 * 86400);
});

test("Limiter: runs at most N tasks and rejects when the queue is full", async () => {
  const limiter = createLimiter(2, { maxQueue: 1 });
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });

  const a = limiter.run(() => gate);
  const b = limiter.run(() => gate);
  const c = limiter.run(() => "queued");
  await new Promise((resolve) => setImmediate(resolve));

  assert.equal(limiter.active, 2);
  assert.equal(limiter.queued, 1);
  await assert.rejects(limiter.run(() => "overflow"), BusyError);

  release();
  await Promise.all([a, b]);
  assert.equal(await c, "queued");
});

test("Test values: fields get sensible values and overrides win", () => {
  assert.equal(pickTestValue({ type: "email", name: "x" }), FORM_TEST_EMAIL);
  assert.equal(pickTestValue({ type: "text", name: "your-email" }), FORM_TEST_EMAIL);
  assert.equal(pickTestValue({ type: "tel", name: "phone" }), "5550100199");
  assert.match(pickTestValue({ tag: "textarea", type: "textarea", name: "msg" }), /automated LeadLeak test/);
  assert.equal(pickTestValue({ type: "text", name: "first_name" }), "LeadLeak");
  assert.equal(pickTestValue({ type: "text", name: "last_name" }), "Test");
  assert.equal(pickTestValue({ type: "text", name: "your-name" }, { "your-name": "QA" }), "QA");
});

test("State: a form is confirmed failed only after repeated failures", () => {
  const fresh = { confirmedStatus: "unknown", consecutiveFailures: 0 };
  assert.deepEqual(nextConfirmedState(fresh, "failed"), { previous: "unknown", confirmed: "unknown", consecutiveFailures: 1 });
  assert.equal(nextConfirmedState({ confirmedStatus: "working", consecutiveFailures: 1 }, "failed").confirmed, "failed");
  assert.equal(nextConfirmedState({ confirmedStatus: "failed", consecutiveFailures: 3 }, "working").consecutiveFailures, 0);
  assert.deepEqual(nextConfirmedState({ confirmedStatus: "working", consecutiveFailures: 1 }, "blocked"), {
    previous: "working",
    confirmed: "working",
    consecutiveFailures: 1,
  });
});

test("State: unconfirmed failures are re-tested sooner than the interval", () => {
  const now = new Date("2026-01-01T00:00:00Z");
  const retry = nextFormCheckAt({ confirmedStatus: "working", checkIntervalHours: 24 }, { status: "failed", now });
  assert.equal(retry - now, 15 * 60 * 1000);
  const normal = nextFormCheckAt({ confirmedStatus: "failed", checkIntervalHours: 24 }, { status: "failed", now });
  assert.equal(normal - now, 24 * 3600 * 1000);
});

test("Scheduler: SCHEDULER_ENABLED=false turns the scheduler off", () => {
  assert.equal(isSchedulerEnabled({}), true);
  assert.equal(isSchedulerEnabled({ SCHEDULER_ENABLED: "false" }), false);
  assert.equal(isSchedulerEnabled({ SCHEDULER_ENABLED: "true" }), true);
});

test("Scheduler: due filter includes never-scheduled and lease-expired items", () => {
  const now = new Date();
  const filter = dueJobFilter(now);
  assert.deepEqual(filter.$and[0].$or[0], { nextCheckAt: null });
  assert.deepEqual(filter.$and[1].$or[1], { checkLeaseUntil: { $lte: now } });
});

test("Routes: contact form monitor routes include the Phase 3 endpoints", () => {
  const routes = router.stack
    .filter((layer) => layer.route)
    .flatMap((layer) => Object.keys(layer.route.methods).map((method) => `${method.toUpperCase()} ${layer.route.path}`));

  for (const expected of [
    "POST /",
    "POST /inspect",
    "PATCH /:organizationId/:monitorId",
    "GET /:organizationId/:monitorId/history",
    "POST /:organizationId/:monitorId/test",
  ]) {
    assert.ok(routes.includes(expected), `missing ${expected}`);
  }
});
