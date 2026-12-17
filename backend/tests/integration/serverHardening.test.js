// ========================================
// Server hardening: 404s, error handler, readiness and CORS
// ========================================
//
// Runs against an in-memory MongoDB only.

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "leadleak_server_hardening_test_secret";
process.env.CLIENT_URL = "https://app.example.com";

let mongoServer;
let server;
let baseURL;

before(async () => {
  mongoServer = await MongoMemoryServer.create({
    // A unique database per test file, so parallel files can never share data.
    instance: { dbName: `leadleak_test_${process.pid}_${Date.now()}` },
  });
  process.env.MONGODB_URI = mongoServer.getUri();
  await mongoose.connect(process.env.MONGODB_URI);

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
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (mongoServer) {
    await mongoServer.stop();
  }
});

const readJSON = async (response) => {
  assert.match(response.headers.get("content-type") || "", /application\/json/);
  return response.json();
};

test("Hardening: existing health check is unchanged", async () => {
  const response = await fetch(`${baseURL}/api/health`);
  const body = await readJSON(response);

  assert.equal(response.status, 200);
  assert.equal(body.success, true);
  assert.equal(body.message, "LeadLeak backend is running!");
});

test("Hardening: unknown API routes return a JSON 404", async () => {
  for (const [method, path] of [
    ["GET", "/api/does-not-exist"],
    ["POST", "/api/websites/extra/path/that/does/not/exist"],
    ["DELETE", "/api"],
  ]) {
    const response = await fetch(`${baseURL}${path}`, { method });
    const body = await readJSON(response);

    assert.equal(response.status, 404, `${method} ${path}`);
    assert.equal(body.success, false);
    assert.equal(body.message, "API route not found.");
  }
});

test("Hardening: malformed JSON returns 400 without internal details", async () => {
  const response = await fetch(`${baseURL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: '{"email": "broken"',
  });
  const body = await readJSON(response);

  assert.equal(response.status, 400);
  assert.equal(body.success, false);
  assert.equal(body.message, "Request body is not valid JSON.");
  assert.equal(body.stack, undefined);
});

test("Hardening: oversized request bodies return 413", async () => {
  const response = await fetch(`${baseURL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ padding: "x".repeat(1024 * 1024 + 10) }),
  });
  const body = await readJSON(response);

  assert.equal(response.status, 413);
  assert.equal(body.success, false);
});

test("Hardening: disallowed CORS origins receive a JSON 403", async () => {
  const response = await fetch(`${baseURL}/api/health`, {
    headers: { Origin: "https://evil.example.net" },
  });
  const body = await readJSON(response);

  assert.equal(response.status, 403);
  assert.equal(body.message, "Origin is not allowed.");
  assert.equal(response.headers.get("access-control-allow-origin"), null);
});

test("Hardening: the configured client origin is still allowed", async () => {
  const response = await fetch(`${baseURL}/api/health`, {
    headers: { Origin: "https://app.example.com" },
  });

  assert.equal(response.status, 200);
  assert.equal(
    response.headers.get("access-control-allow-origin"),
    "https://app.example.com",
  );
});

test("Hardening: readiness reports 200 while the database is connected", async () => {
  const response = await fetch(`${baseURL}/api/health/ready`);
  const body = await readJSON(response);

  assert.equal(response.status, 200);
  assert.equal(body.status, "ready");
  assert.equal(body.database, "connected");
});

// Keep last: it disconnects the database.
test("Hardening: readiness reports 503 when the database is disconnected", async () => {
  await mongoose.disconnect();

  const response = await fetch(`${baseURL}/api/health/ready`);
  const body = await readJSON(response);

  assert.equal(response.status, 503);
  assert.equal(body.success, false);
  assert.equal(body.status, "not_ready");
  assert.equal(body.database, "disconnected");
});
