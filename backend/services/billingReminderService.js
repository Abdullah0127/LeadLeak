import Subscription from "../models/Subscription.js";
import { sendRenewalReminderEmail, sendTrialEndingEmail } from "./billingEmailService.js";

// ==========================================
// TRIAL AND RENEWAL REMINDERS
// ==========================================
// Run from the scheduler. Each reminder has a key stored on the
// subscription ($addToSet on a filter that excludes it), so it is sent once
// even with several workers running.

const DAY = 24 * 60 * 60 * 1000;
const BATCH = 200;

const dateKey = (date) => new Date(date).toISOString().slice(0, 10);

// Claims a reminder key; returns false if it was already sent.
const claimReminder = async (subscriptionId, key) =>
  Boolean(
    await Subscription.findOneAndUpdate(
      { _id: subscriptionId, remindersSent: { $ne: key } },
      { $addToSet: { remindersSent: key } },
    ),
  );

// Which reminder (days before end) is due: the smallest threshold that has
// been reached. 0 means "has ended" (sent within a day after the end).
const dueThreshold = (endsAt, thresholds, now) => {
  const remaining = new Date(endsAt).getTime() - now.getTime();
  if (remaining <= 0) return remaining > -DAY ? 0 : null;
  const days = remaining / DAY;
  const reached = thresholds.filter((threshold) => threshold > 0 && days <= threshold);
  return reached.length ? Math.min(...reached) : null;
};

export const runBillingReminders = async (now = new Date()) => {
  let sent = 0;

  const trials = await Subscription.find({
    provider: "trial",
    trialEndsAt: { $gte: new Date(now.getTime() - DAY), $lte: new Date(now.getTime() + 3 * DAY) },
  })
    .limit(BATCH)
    .lean();

  for (const subscription of trials) {
    const threshold = dueThreshold(subscription.trialEndsAt, [3], now);
    if (threshold === null) continue;
    const key = `trial:${dateKey(subscription.trialEndsAt)}:${threshold}`;
    if (await claimReminder(subscription._id, key)) {
      const daysLeft = Math.max(0, Math.ceil((new Date(subscription.trialEndsAt) - now) / DAY));
      await sendTrialEndingEmail(subscription.organization, subscription.trialEndsAt, threshold === 0 ? 0 : daysLeft);
      sent += 1;
    }
  }

  const manual = await Subscription.find({
    provider: "manual",
    currentPeriodEnd: { $gte: new Date(now.getTime() - DAY), $lte: new Date(now.getTime() + 7 * DAY) },
  })
    .limit(BATCH)
    .lean();

  for (const subscription of manual) {
    const threshold = dueThreshold(subscription.currentPeriodEnd, [7, 3], now);
    if (threshold === null) continue;
    const key = `period:${dateKey(subscription.currentPeriodEnd)}:${threshold}`;
    if (await claimReminder(subscription._id, key)) {
      const daysLeft = Math.max(0, Math.ceil((new Date(subscription.currentPeriodEnd) - now) / DAY));
      await sendRenewalReminderEmail(subscription.organization, subscription, threshold === 0 ? 0 : daysLeft);
      sent += 1;
    }
  }

  return sent;
};
