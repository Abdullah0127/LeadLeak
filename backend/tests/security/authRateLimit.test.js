// ========================================
// Authentication rate limit (production values)
// ========================================
//
// No AUTH_RATE_LIMIT_MAX override is set here, so the real limit of
// 10 requests per auth route per 15 minutes applies. Requests use an
// invalid body so validation answers 400 without touching a database.

import { test, before, after } from "node:test";
import assert from "node:assert/strict";

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "leadleak_rate_limit_test_secret";
delete process.env.AUTH_RATE_LIMIT_MAX;

let server;
let baseURL;

before(async () => {
  const { app } = await import("../../server.js");

  server = await new Promise((resolve, reject) => {
    const instance = app.listen(0, "127.0.0.1", () => resolve(instance));
    instance.on("error", reject);
  });

  baseURL = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
});

const attemptLogin = () =>
  fetch(`${baseURL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "not-an-email", password: "" }),
  });

test("Security: login is blocked after 10 attempts in the window", async () => {
  for (let attempt = 1; attempt <= 10; attempt += 1) {
    const response = await attemptLogin();
    assert.equal(response.status, 400, `attempt ${attempt} should reach validation`);
  }

  const blocked = await attemptLogin();
  const body = await blocked.json();

  assert.equal(blocked.status, 429);
  assert.equal(body.success, false);
});

test("Security: forgot-password emails are limited to 5 requests per window", async () => {
  const attempt = () =>
    fetch(`${baseURL}/api/auth/forgot-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "not-an-email" }),
    });

  for (let count = 1; count <= 5; count += 1) {
    assert.equal((await attempt()).status, 400, `attempt ${count} should reach validation`);
  }

  assert.equal((await attempt()).status, 429);
});

test("Security: test-only limit override is ignored outside NODE_ENV=test", async () => {
  const { getAuthRouteLimit, getAuthPrefixLimit, AUTH_ROUTE_LIMIT, AUTH_PREFIX_LIMIT } =
    await import("../../config/rateLimits.js");

  const previousEnv = process.env.NODE_ENV;

  try {
    process.env.AUTH_RATE_LIMIT_MAX = "1000";

    for (const env of ["production", "development", "", "TEST-ish"]) {
      process.env.NODE_ENV = env;
      assert.equal(getAuthRouteLimit(), AUTH_ROUTE_LIMIT, `NODE_ENV=${env}`);
      assert.equal(getAuthPrefixLimit(), AUTH_PREFIX_LIMIT, `NODE_ENV=${env}`);
    }

    process.env.NODE_ENV = "test";
    assert.equal(getAuthRouteLimit(), 1000);

    process.env.AUTH_RATE_LIMIT_MAX = "not-a-number";
    assert.equal(getAuthRouteLimit(), AUTH_ROUTE_LIMIT);
  } finally {
    process.env.NODE_ENV = previousEnv;
    delete process.env.AUTH_RATE_LIMIT_MAX;
  }
});
