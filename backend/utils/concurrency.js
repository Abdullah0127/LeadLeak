// ==========================================
// CONCURRENCY LIMITER
// ==========================================
// Runs at most `concurrency` tasks at once. Extra tasks wait in a queue.
// When the queue is full, new tasks are rejected straight away with a
// BusyError instead of piling up in memory (protects the process when many
// users press "Test now" at the same moment).

export class BusyError extends Error {
  constructor(message = "The server is busy. Please try again in a minute.") {
    super(message);
    this.name = "BusyError";
    this.code = "BUSY";
  }
}

export const createLimiter = (concurrency, { maxQueue = Infinity } = {}) => {
  const limit = Math.max(1, Number(concurrency) || 1);
  const queue = [];
  let active = 0;

  const next = () => {
    if (active >= limit || queue.length === 0) return;

    const { task, resolve, reject } = queue.shift();
    active += 1;

    Promise.resolve()
      .then(task)
      .then(resolve, reject)
      .finally(() => {
        active -= 1;
        next();
      });
  };

  const run = (task) =>
    new Promise((resolve, reject) => {
      if (active >= limit && queue.length >= maxQueue) {
        reject(new BusyError());
        return;
      }

      queue.push({ task, resolve, reject });
      next();
    });

  return {
    run,
    get active() {
      return active;
    },
    get queued() {
      return queue.length;
    },
  };
};

// Reads a positive integer from the environment, with bounds.
export const envInt = (name, fallback, { min = 1, max = Infinity } = {}) => {
  const value = Number.parseInt(process.env[name] ?? "", 10);

  if (!Number.isInteger(value)) return fallback;

  return Math.min(max, Math.max(min, value));
};

// Resolves after `ms`.
export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Rejects with `message` when `promise` takes longer than `ms`.
export const withTimeout = (promise, ms, message = "Operation timed out.") => {
  let timer;

  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const error = new Error(message);
      error.code = "TIMEOUT";
      reject(error);
    }, ms);
  });

  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
};
