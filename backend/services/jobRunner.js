// ==========================================
// LEASE-BASED JOB RUNNER
// ==========================================
// Each monitored item (website or contact form) stores when it is next due
// (`nextCheckAt`) and a short lease (`checkLeaseUntil`). A worker claims a
// due item with ONE atomic findOneAndUpdate that sets the lease, so:
//
// - any number of backend processes / servers can run the scheduler at the
//   same time and never check the same item twice;
// - if a process crashes mid-check, the lease simply expires and another
//   worker picks the item up again;
// - each tick only touches items that are actually due (indexed query), so
//   the cost does not grow with the number of idle items.
//
// The runner keeps up to `concurrency` jobs in flight per process and pulls
// the next due job as soon as a slot frees up.

const DEFAULT_POLL_MS = 15000;

export const dueJobFilter = (now = new Date()) => ({
  $and: [
    { $or: [{ nextCheckAt: null }, { nextCheckAt: { $lte: now } }] },
    { $or: [{ checkLeaseUntil: null }, { checkLeaseUntil: { $lte: now } }] },
  ],
});

// Atomically claims the most overdue eligible document, or returns null.
export const claimDueDocument = async (Model, eligibleFilter, leaseMs) => {
  const now = new Date();

  return Model.findOneAndUpdate(
    { ...eligibleFilter, ...dueJobFilter(now) },
    { $set: { checkLeaseUntil: new Date(now.getTime() + leaseMs) } },
    { sort: { nextCheckAt: 1 }, returnDocument: "after" },
  );
};

// Releases the lease and books the next run.
export const releaseDocument = (Model, id, nextCheckAt) =>
  Model.updateOne(
    { _id: id },
    { $set: { checkLeaseUntil: null, nextCheckAt } },
  );

// Small random offset so items added at the same moment spread out instead
// of all becoming due in the same second.
export const withJitter = (date, maxJitterMs) =>
  new Date(date.getTime() + Math.floor(Math.random() * Math.max(0, maxJitterMs)));

export const createJobRunner = ({
  name,
  concurrency,
  claim,
  run,
  pollMs = DEFAULT_POLL_MS,
  logger = console,
}) => {
  let timer = null;
  let stopped = true;
  let filling = false;
  let active = 0;

  const fill = async () => {
    if (filling || stopped) return;
    filling = true;

    try {
      while (!stopped && active < concurrency) {
        const job = await claim();

        if (!job) break;

        active += 1;

        Promise.resolve()
          .then(() => run(job))
          .catch((error) => {
            logger.error(`[${name}] job failed:`, error?.message || error);
          })
          .finally(() => {
            active -= 1;
            // A slot is free: pull the next due job right away.
            if (!stopped) fill();
          });
      }
    } catch (error) {
      logger.error(`[${name}] could not claim jobs:`, error?.message || error);
    } finally {
      filling = false;
    }
  };

  return {
    name,

    start() {
      if (!stopped) return;
      stopped = false;
      timer = setInterval(fill, pollMs);
      timer.unref?.();
      fill();
    },

    // Stops claiming new jobs and waits (up to waitMs) for running ones.
    async stop({ waitMs = 20000, checkMs = 100 } = {}) {
      stopped = true;

      if (timer) {
        clearInterval(timer);
        timer = null;
      }

      const deadline = Date.now() + waitMs;

      while ((active > 0 || filling) && Date.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, checkMs));
      }

      return active === 0;
    },

    // Runs one fill pass now (used by tests).
    tick: fill,

    get active() {
      return active;
    },

    get isRunning() {
      return !stopped;
    },
  };
};
