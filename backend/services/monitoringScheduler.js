import Website from "../models/Website.js";
import Alert from "../models/Alert.js";
import Organization from "../models/Organization.js";
import ContactFormMonitor from "../models/ContactFormMonitor.js";

import { checkWebsite } from "./websiteMonitoringService.js";
import { sendAlertEmail } from "./alertEmailService.js";
import { closeBrowserPool } from "./browserPool.js";
import {
  FORM_RETRY_MINUTES,
  nextFormCheckAt,
  runContactFormMonitor,
} from "./contactFormRunService.js";
import {
  claimDueDocument,
  createJobRunner,
  releaseDocument,
  withJitter,
} from "./jobRunner.js";
import { envInt } from "../utils/concurrency.js";
import { isWebsiteEntitled } from "./billingService.js";
import { runBillingReminders } from "./billingReminderService.js";

import {
  MAX_DELIVERY_ATTEMPTS,
  EMAIL_SENDING_TIMEOUT_MINUTES,
} from "../constants/alertConfig.js";

// ==========================================
// AUTOMATIC MONITORING SCHEDULER
// ==========================================
// Three independent loops:
//
// 1. Websites: every website is checked every `checkIntervalMinutes`
//    (default 5). Up to MONITOR_CONCURRENCY checks run in parallel per
//    process (default 20), so 1,000 websites take seconds, not an hour.
// 2. Contact forms: each monitor is tested every `checkIntervalHours`
//    (default 24) in a real browser, FORM_CHECK_CONCURRENCY at a time.
// 3. Alert emails: stuck deliveries are recovered and failed ones retried
//    every minute.
//
// Jobs are claimed with database leases (see jobRunner.js), so several
// backend processes or servers can run this scheduler side by side to
// scale out. Set SCHEDULER_ENABLED=false on API-only processes.

const MINUTE = 60 * 1000;

const POLL_MS = envInt("SCHEDULER_POLL_SECONDS", 15, { min: 1, max: 300 }) * 1000;
const WEBSITE_CONCURRENCY = envInt("MONITOR_CONCURRENCY", 20, { min: 1, max: 500 });
const FORM_CONCURRENCY = envInt("FORM_CHECK_CONCURRENCY", 2, { min: 1, max: 16 });
const EMAIL_CYCLE_MS = 60 * 1000;

// A worker that dies mid-check releases its items after these leases.
const WEBSITE_LEASE_MS = 2 * MINUTE;
const FORM_LEASE_MS = 5 * MINUTE;

export const WEBSITE_ELIGIBLE_FILTER = {
  isMonitoringEnabled: true,
  verificationStatus: "verified",
  isArchived: { $ne: true },
};

export const FORM_ELIGIBLE_FILTER = {
  isMonitoringEnabled: true,
  isArchived: { $ne: true },
};

let emailTimer = null;
let emailCycleRunning = false;
let websiteRunner = null;
let formRunner = null;

// ==========================================
// RECOVER STUCK EMAIL DELIVERIES
// ==========================================

const recoverStuckEmailDeliveries = async () => {
  try {
    const staleBefore = new Date(
      Date.now() - EMAIL_SENDING_TIMEOUT_MINUTES * 60 * 1000,
    );

    const stuckAlerts = await Alert.find({
      status: "sending",
      sendingAt: {
        $lte: staleBefore,
      },
    })
      .sort({ sendingAt: 1 })
      .limit(50);

    if (stuckAlerts.length === 0) {
      return;
    }

    console.log(`Found ${stuckAlerts.length} stuck email delivery attempt(s).`);

    for (const alert of stuckAlerts) {
      const canRetry = alert.deliveryAttempts < MAX_DELIVERY_ATTEMPTS;

      const nextRetryAt = canRetry ? new Date() : null;

      const recoveredAlert = await Alert.findOneAndUpdate(
        {
          _id: alert._id,
          status: "sending",
          sendingAt: alert.sendingAt,
        },
        {
          $set: {
            status: canRetry ? "pending" : "failed",
            sendingAt: null,
            nextRetryAt,
            lastDeliveryError:
              "Email delivery process stopped or timed out during an attempt.",
          },
        },
        {
          returnDocument: "after",
        },
      );

      if (recoveredAlert) {
        console.log(
          canRetry
            ? `Recovered alert ${alert._id}. It is ready for retry.`
            : `Alert ${alert._id} reached its retry limit and was marked as failed.`,
        );
      }
    }
  } catch (error) {
    console.error("Stuck email recovery error:", error.message);
  }
};

// ==========================================
// PROCESS PENDING EMAIL RETRIES
// ==========================================

const processPendingEmailRetries = async () => {
  try {
    const pendingAlerts = await Alert.find({
      status: "pending",

      deliveryAttempts: {
        $gte: 0,
        $lt: MAX_DELIVERY_ATTEMPTS,
      },

      nextRetryAt: {
        $lte: new Date(),
      },
    })
      .sort({ nextRetryAt: 1 })
      .limit(50);

    if (pendingAlerts.length > 0) {
      console.log(`Found ${pendingAlerts.length} email(s) ready for retry.`);
    }

    for (const alert of pendingAlerts) {
      try {
        await sendAlertEmail(alert);
      } catch (error) {
        console.error(
          `Email retry failed for alert ${alert._id}:`,
          error.message,
        );
      }
    }
  } catch (error) {
    console.error("Email retry scheduler error:", error.message);
  }
};

const BILLING_REMINDER_INTERVAL_MS = 60 * 60 * 1000;
let lastBillingReminderRun = 0;

const runEmailCycle = async () => {
  if (emailCycleRunning) return;
  emailCycleRunning = true;

  try {
    await recoverStuckEmailDeliveries();
    await processPendingEmailRetries();

    // Trial / renewal reminders, hourly (each one is sent once).
    if (Date.now() - lastBillingReminderRun >= BILLING_REMINDER_INTERVAL_MS) {
      lastBillingReminderRun = Date.now();
      await runBillingReminders().catch((error) =>
        console.error("Billing reminder error:", error.message),
      );
    }
  } finally {
    emailCycleRunning = false;
  }
};

// ==========================================
// ACTIVE WORKSPACE CACHE
// ==========================================
// Closing a workspace already turns its monitoring off; this is a second
// safety net. Cached for a minute so it costs one query per workspace per
// minute instead of one per check.

const ORGANIZATION_CACHE_MS = 60 * 1000;
const organizationCache = new Map();

export const isOrganizationActive = async (organizationId) => {
  const key = String(organizationId);
  const cached = organizationCache.get(key);

  if (cached && cached.expiresAt > Date.now()) {
    return cached.active;
  }

  // Suspended workspaces (Phase 5 admin action) are skipped too.
  const active = Boolean(
    await Organization.exists({ _id: organizationId, isActive: true, suspendedAt: null }),
  );

  if (organizationCache.size > 10000) organizationCache.clear();
  organizationCache.set(key, { active, expiresAt: Date.now() + ORGANIZATION_CACHE_MS });

  return active;
};

// Forget a workspace's cached state after an admin suspends or restores it
// (other processes pick the change up within a minute).
export const clearOrganizationActiveCache = (organizationId) => {
  if (organizationId) organizationCache.delete(String(organizationId));
  else organizationCache.clear();
};

// ==========================================
// SELECT WEBSITES TO MONITOR
// ==========================================
// Verified, monitoring-enabled, non-archived websites whose organization
// (workspace) is still active. Used for reporting and tests; the scheduler
// itself claims due websites one at a time.

export const getWebsitesToMonitor = async () => {
  const websites = await Website.find(WEBSITE_ELIGIBLE_FILTER);

  if (websites.length === 0) {
    return websites;
  }

  const organizationIds = [
    ...new Set(websites.map((website) => String(website.organization))),
  ];

  const activeOrganizationIds = new Set(
    (
      await Organization.distinct("_id", {
        _id: { $in: organizationIds },
        isActive: true,
        suspendedAt: null,
      })
    ).map(String),
  );

  return websites.filter((website) =>
    activeOrganizationIds.has(String(website.organization)),
  );
};

// ==========================================
// JOBS
// ==========================================

export const runWebsiteJob = async (website) => {
  const intervalMs = (Number(website.checkIntervalMinutes) || 5) * MINUTE;
  let nextCheckAt = withJitter(new Date(Date.now() + intervalMs), 15000);

  try {
    if (!(await isOrganizationActive(website.organization))) {
      nextCheckAt = new Date(Date.now() + 60 * MINUTE);
      return { skipped: true };
    }

    // No active plan, or over the plan's website limit: look again later.
    if (!(await isWebsiteEntitled(website.organization, website._id))) {
      nextCheckAt = new Date(Date.now() + 15 * MINUTE);
      return { skipped: true, reason: "plan" };
    }

    return await checkWebsite(website);
  } catch (error) {
    console.error(`Monitoring failed for ${website.url}:`, error.message);
    return { success: false, error: error.message };
  } finally {
    await releaseDocument(Website, website._id, nextCheckAt).catch((error) =>
      console.error(`Could not reschedule website ${website._id}:`, error.message),
    );
  }
};

export const runFormJob = async (monitor) => {
  let nextCheckAt = new Date(Date.now() + FORM_RETRY_MINUTES * MINUTE);

  try {
    if (!(await isWebsiteEntitled(monitor.organization, monitor.website, { forms: true }))) {
      nextCheckAt = new Date(Date.now() + 60 * MINUTE);
      return { skipped: true, reason: "plan" };
    }

    const { monitor: updated, check } = await runContactFormMonitor(monitor, {
      trigger: "scheduled",
    });

    nextCheckAt = nextFormCheckAt(updated || monitor, { status: check.status });

    return { status: check.status };
  } catch (error) {
    if (error.code === "BUSY") {
      nextCheckAt = new Date(Date.now() + 2 * MINUTE);
    } else if (error.code === "WEBSITE_NOT_TESTABLE") {
      nextCheckAt = new Date(Date.now() + 6 * 60 * MINUTE);
    } else {
      console.error(`Contact form test failed for monitor ${monitor._id}:`, error.message);
    }

    return { error: error.message };
  } finally {
    await releaseDocument(
      ContactFormMonitor,
      monitor._id,
      withJitter(nextCheckAt, 5 * MINUTE),
    ).catch((error) =>
      console.error(`Could not reschedule form monitor ${monitor._id}:`, error.message),
    );
  }
};

const createWebsiteRunner = () =>
  createJobRunner({
    name: "websites",
    concurrency: WEBSITE_CONCURRENCY,
    pollMs: POLL_MS,
    claim: () => claimDueDocument(Website, WEBSITE_ELIGIBLE_FILTER, WEBSITE_LEASE_MS),
    run: runWebsiteJob,
  });

const createFormRunner = () =>
  createJobRunner({
    name: "contact-forms",
    concurrency: FORM_CONCURRENCY,
    pollMs: POLL_MS,
    claim: () => claimDueDocument(ContactFormMonitor, FORM_ELIGIBLE_FILTER, FORM_LEASE_MS),
    run: runFormJob,
  });

// ==========================================
// START AUTOMATIC SCHEDULER
// ==========================================

export const isSchedulerEnabled = (env = process.env) =>
  String(env.SCHEDULER_ENABLED ?? "true").trim().toLowerCase() !== "false";

export const startMonitoringScheduler = () => {
  if (websiteRunner) {
    console.log("Automatic monitoring scheduler is already running.");
    return { websiteRunner, formRunner };
  }

  websiteRunner = createWebsiteRunner();
  formRunner = createFormRunner();

  websiteRunner.start();
  formRunner.start();

  emailTimer = setInterval(runEmailCycle, EMAIL_CYCLE_MS);
  emailTimer.unref?.();
  runEmailCycle();

  console.log(
    `Monitoring scheduler started (websites x${WEBSITE_CONCURRENCY}, forms x${FORM_CONCURRENCY}, polling every ${POLL_MS / 1000}s).`,
  );

  return { websiteRunner, formRunner };
};

// ==========================================
// STOP AUTOMATIC SCHEDULER (graceful shutdown)
// ==========================================
// Stops claiming new work, then waits (up to waitMs) for checks and email
// deliveries that are already running, so nothing is cut off halfway.
// Resolves to true when everything finished in time.

export const isMonitoringCycleRunning = () =>
  emailCycleRunning ||
  Boolean(websiteRunner && websiteRunner.active > 0) ||
  Boolean(formRunner && formRunner.active > 0);

export const stopMonitoringScheduler = async ({
  waitMs = 20000,
  pollMs = 250,
} = {}) => {
  const wasRunning = Boolean(websiteRunner);

  if (emailTimer) {
    clearInterval(emailTimer);
    emailTimer = null;
  }

  const runners = [websiteRunner, formRunner].filter(Boolean);
  websiteRunner = null;
  formRunner = null;

  const results = await Promise.all(
    runners.map((runner) => runner.stop({ waitMs, checkMs: pollMs })),
  );

  const deadline = Date.now() + waitMs;
  while (emailCycleRunning && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, pollMs));
  }

  if (wasRunning) {
    await closeBrowserPool();
    console.log("Automatic monitoring scheduler stopped.");
  }

  return results.every(Boolean) && !emailCycleRunning;
};
