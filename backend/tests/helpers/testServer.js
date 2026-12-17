// ========================================
// Shared test server for API integration suites
// ========================================
// Starts an in-memory MongoDB, imports the Express app and listens on a
// random loopback port. Emails are captured in memory (NODE_ENV=test).
// Not a test file itself (the runner only picks up *.test.js).

import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";

export const startTestServer = async ({ jwtSecret = "leadleak_phase2_test_secret_value" } = {}) => {
  process.env.NODE_ENV = "test";
  process.env.JWT_SECRET = jwtSecret;
  process.env.JWT_EXPIRES_IN = "1d";
  process.env.AUTH_RATE_LIMIT_MAX = "10000";
  process.env.APP_URL = "https://app.leadleak.test";
  for (const key of ["SMTP_HOST", "SMTP_USER", "SMTP_PASS"]) delete process.env[key];

  const mongoServer = await MongoMemoryServer.create({
    // A unique database per test file, so parallel files can never share data.
    instance: { dbName: `leadleak_test_${process.pid}_${Date.now()}` },
  });
  process.env.MONGODB_URI = mongoServer.getUri();
  await mongoose.connect(process.env.MONGODB_URI);

  const { app } = await import("../../server.js");
  const email = await import("../../services/emailService.js");

  // Make sure unique and partial indexes exist before tests rely on them.
  await Promise.all(Object.values(mongoose.models).map((model) => model.syncIndexes()));

  const server = await new Promise((resolve, reject) => {
    const instance = app.listen(0, "127.0.0.1", () => resolve(instance));
    instance.on("error", reject);
  });

  const baseURL = `http://127.0.0.1:${server.address().port}`;

  const request = async (path, { method = "GET", body, token } = {}) => {
    const headers = {};
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (token) headers.Authorization = `Bearer ${token}`;

    const response = await fetch(`${baseURL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });

    let data = null;
    try {
      data = await response.json();
    } catch {
      data = null;
    }

    return { status: response.status, body: data };
  };

  const resetDatabase = async () => {
    for (const collection of Object.values(mongoose.connection.collections)) {
      await collection.deleteMany({});
    }
    email.clearCapturedEmails();
  };

  const stop = async () => {
    await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
    await mongoServer.stop();
  };

  return {
    baseURL,
    request,
    resetDatabase,
    stop,
    emails: () => email.getCapturedEmails(),
    clearEmails: () => email.clearCapturedEmails(),
  };
};

// Extracts the one-time token from the first link in an email's text.
export const tokenFromEmail = (message) => {
  const match = /https?:\/\/\S+?(?:[?&]token=|\/invite\/)([A-Za-z0-9_-]{43})/.exec(message?.text || "");
  return match ? match[1] : null;
};

// Registers a user through the API and returns { token, user }.
export const registerViaApi = async (request, {
  name = "Test User",
  email = "user@example.com",
  password = "StrongPass123",
} = {}) => {
  const response = await request("/api/auth/register", {
    method: "POST",
    body: { name, email, password },
  });

  if (response.status !== 201) {
    throw new Error(`Registration failed: ${response.status} ${JSON.stringify(response.body)}`);
  }

  return { token: response.body.token, user: response.body.user, password };
};
