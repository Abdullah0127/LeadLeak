// ========================================
// Startup checks, graceful shutdown and error handler units
// ========================================

import { test } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";

import { validateEnvironment } from "../../config/env.js";
import {
  createShutdownHandler,
  registerProcessHandlers,
} from "../../utils/gracefulShutdown.js";
import {
  apiNotFoundHandler,
  globalErrorHandler,
} from "../../middleware/errorHandlers.js";

// ---------- helpers ----------

const silentLogger = { log() {}, error() {} };

const fakeResponse = () => {
  const res = { statusCode: 200, body: null, headersSent: false };
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.json = (body) => {
    res.body = body;
    return res;
  };
  return res;
};

const fakeRequest = { method: "GET", originalUrl: "/api/test" };

// ---------- environment ----------

test("Env: passes when required variables are present", () => {
  assert.doesNotThrow(() =>
    validateEnvironment({ MONGODB_URI: "mongodb://x", JWT_SECRET: "secret" }),
  );
});

test("Env: names missing variables without printing values", () => {
  assert.throws(
    () => validateEnvironment({ MONGODB_URI: "  ", JWT_SECRET: "" }),
    (error) =>
      error.message.includes("MONGODB_URI") &&
      error.message.includes("JWT_SECRET"),
  );

  assert.throws(
    () => validateEnvironment({ MONGODB_URI: "mongodb://user:pw@host" }),
    (error) =>
      error.message.includes("JWT_SECRET") &&
      !error.message.includes("user:pw"),
  );
});

// ---------- graceful shutdown ----------

test("Shutdown: closes server, stops scheduler, closes DB, then exits 0", async () => {
  const steps = [];
  let exitCode;

  const server = {
    close(callback) {
      steps.push("server.close");
      setImmediate(callback);
    },
    closeIdleConnections() {
      steps.push("closeIdleConnections");
    },
  };

  const shutdown = createShutdownHandler({
    server,
    stopScheduler: async () => steps.push("stopScheduler"),
    closeDatabase: async () => steps.push("closeDatabase"),
    exit: (code) => {
      exitCode = code;
    },
    logger: silentLogger,
  });

  await shutdown("SIGTERM");

  assert.deepEqual(steps, [
    "server.close",
    "closeIdleConnections",
    "stopScheduler",
    "closeDatabase",
  ]);
  assert.equal(exitCode, 0);
});

test("Shutdown: runs only once even if signalled twice", async () => {
  let closeCalls = 0;
  const exits = [];

  const shutdown = createShutdownHandler({
    server: {
      close(callback) {
        closeCalls += 1;
        setImmediate(callback);
      },
    },
    exit: (code) => exits.push(code),
    logger: silentLogger,
  });

  await Promise.all([shutdown("SIGTERM"), shutdown("SIGINT")]);

  assert.equal(closeCalls, 1);
  assert.deepEqual(exits, [0]);
});

test("Shutdown: a failing step still exits, with code 1", async () => {
  const exits = [];

  const shutdown = createShutdownHandler({
    server: { close: (callback) => setImmediate(callback) },
    closeDatabase: async () => {
      throw new Error("db close failed");
    },
    exit: (code) => exits.push(code),
    logger: silentLogger,
  });

  await shutdown("SIGTERM");

  assert.deepEqual(exits, [1]);
});

test("Shutdown: forces exit when a step hangs past the timeout", async () => {
  const exits = [];

  const shutdown = createShutdownHandler({
    server: { close: () => {} }, // never calls back
    timeoutMs: 30,
    exit: (code) => exits.push(code),
    logger: silentLogger,
  });

  shutdown("SIGTERM");
  await new Promise((resolve) => setTimeout(resolve, 80));

  assert.deepEqual(exits, [1]);
});

test("Shutdown: SIGTERM, SIGINT and uncaught exceptions trigger shutdown", () => {
  const calls = [];
  const target = new EventEmitter();
  const originalError = console.error;
  console.error = () => {};

  try {
    registerProcessHandlers((reason, code) => calls.push([reason, code]), target);

    target.emit("SIGTERM");
    target.emit("SIGINT");
    target.emit("uncaughtException", new Error("boom"));
    target.emit("unhandledRejection", new Error("ignored"));
  } finally {
    console.error = originalError;
  }

  assert.deepEqual(calls, [
    ["SIGTERM", undefined],
    ["SIGINT", undefined],
    ["uncaughtException", 1],
  ]);
});

test("Scheduler: stopping when it was never started resolves true", async () => {
  const { stopMonitoringScheduler, isMonitoringCycleRunning } = await import(
    "../../services/monitoringScheduler.js"
  );

  assert.equal(isMonitoringCycleRunning(), false);
  assert.equal(await stopMonitoringScheduler({ waitMs: 10 }), true);
});

// ---------- error handlers ----------

test("Errors: API 404 handler returns JSON", () => {
  const res = fakeResponse();
  apiNotFoundHandler(fakeRequest, res);

  assert.equal(res.statusCode, 404);
  assert.deepEqual(res.body, { success: false, message: "API route not found." });
});

test("Errors: unexpected errors return a generic 500 without details", () => {
  const res = fakeResponse();
  const originalError = console.error;
  console.error = () => {};

  try {
    globalErrorHandler(
      new Error("E11000 duplicate key: secret internal detail"),
      fakeRequest,
      res,
      () => {},
    );
  } finally {
    console.error = originalError;
  }

  assert.equal(res.statusCode, 500);
  assert.equal(res.body.success, false);
  assert.ok(!JSON.stringify(res.body).includes("secret internal detail"));
});

test("Errors: client errors keep their 4xx status", () => {
  const res = fakeResponse();
  const error = Object.assign(new Error("unsupported charset"), { status: 415 });

  globalErrorHandler(error, fakeRequest, res, () => {});

  assert.equal(res.statusCode, 415);
  assert.ok(!JSON.stringify(res.body).includes("charset"));
});

test("Errors: hands off when headers were already sent", () => {
  const res = { ...fakeResponse(), headersSent: true };
  const error = new Error("late");
  let forwarded;

  globalErrorHandler(error, fakeRequest, res, (value) => {
    forwarded = value;
  });

  assert.equal(forwarded, error);
});
