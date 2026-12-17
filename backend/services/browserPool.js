import { chromium } from "playwright";

import { createLimiter, envInt } from "../utils/concurrency.js";

// ==========================================
// SHARED BROWSER POOL
// ==========================================
// Launching Chromium costs 1-3 seconds and ~100 MB of memory. Instead of
// one browser per test, one browser process is shared and each test gets
// its own isolated context (separate cookies, storage and cache), which
// starts in milliseconds.
//
// - At most FORM_CHECK_CONCURRENCY tests run at once in this process
//   (default 2, safe for a 1 GB VPS). More workers = more processes.
// - Manual "Test now" requests beyond the queue limit get a clear
//   "busy" error instead of exhausting memory.
// - The browser is restarted after BROWSER_RECYCLE_AFTER contexts, and
//   whenever it crashes, so a slow memory leak cannot build up.

const concurrency = envInt("FORM_CHECK_CONCURRENCY", 2, { min: 1, max: 16 });
const maxQueue = envInt("FORM_CHECK_MAX_QUEUE", 20, { min: 0, max: 1000 });
const recycleAfter = envInt("BROWSER_RECYCLE_AFTER", 200, { min: 1 });

const limiter = createLimiter(concurrency, { maxQueue });

let browserPromise = null;
let contextsServed = 0;
let openContexts = 0;
let closing = false;

const launchBrowser = () =>
  chromium.launch({
    headless: true,
    args: [
      // /dev/shm is tiny in many containers and small VPSs.
      "--disable-dev-shm-usage",
      "--disable-gpu",
      "--disable-extensions",
      "--mute-audio",
    ],
  });

const getBrowser = async () => {
  if (closing) {
    throw new Error("Browser pool is shutting down.");
  }

  if (!browserPromise) {
    browserPromise = launchBrowser().then((browser) => {
      browser.on("disconnected", () => {
        browserPromise = null;
      });
      return browser;
    });

    // A failed launch must not stay cached.
    browserPromise.catch(() => {
      browserPromise = null;
    });
  }

  const browser = await browserPromise;

  if (!browser.isConnected()) {
    browserPromise = null;
    return getBrowser();
  }

  return browser;
};

const recycleIfNeeded = async () => {
  if (contextsServed < recycleAfter || openContexts > 0 || !browserPromise) {
    return;
  }

  const current = browserPromise;
  browserPromise = null;
  contextsServed = 0;

  try {
    const browser = await current;
    await browser.close();
  } catch {
    // Already gone.
  }
};

// True when a new test would be rejected straight away.
export const isBrowserPoolFull = () =>
  limiter.active >= concurrency && limiter.queued >= maxQueue;

// Runs `fn(context)` in a fresh, isolated browser context.
export const withBrowserContext = (fn, contextOptions = {}) =>
  limiter.run(async () => {
    const browser = await getBrowser();
    const context = await browser.newContext({
      acceptDownloads: false,
      serviceWorkers: "block",
      javaScriptEnabled: true,
      ignoreHTTPSErrors: false,
      viewport: { width: 1280, height: 900 },
      userAgent:
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36 LeadLeak-FormMonitor/1.0",
      ...contextOptions,
    });

    openContexts += 1;
    contextsServed += 1;

    try {
      return await fn(context);
    } finally {
      openContexts -= 1;
      await context.close().catch(() => {});
      await recycleIfNeeded();
    }
  });

export const getBrowserPoolStats = () => ({
  concurrency,
  maxQueue,
  active: limiter.active,
  queued: limiter.queued,
  contextsServed,
});

// Closes the shared browser (graceful shutdown and tests).
export const closeBrowserPool = async () => {
  closing = true;

  try {
    if (browserPromise) {
      const browser = await browserPromise.catch(() => null);
      browserPromise = null;
      await browser?.close().catch(() => {});
    }
  } finally {
    closing = false;
  }
};
