// ========================================
// Phase 2 units: tokens, link building, email delivery modes, templates
// ========================================

import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import {
  createRawToken,
  expiryFor,
  hashToken,
  isWellFormedToken,
  TOKEN_LIFETIMES_MS,
} from "../../utils/secureTokens.js";
import { buildAppLink, getAppUrl } from "../../config/appUrl.js";
import {
  clearCapturedEmails,
  getCapturedEmails,
  getEmailDeliveryMode,
  sendEmail,
} from "../../services/emailService.js";
import { sendInvitationEmail } from "../../services/accountEmailService.js";

const savedEnv = { ...process.env };

afterEach(() => {
  for (const key of Object.keys(process.env)) {
    if (!(key in savedEnv)) delete process.env[key];
  }
  Object.assign(process.env, savedEnv);
  clearCapturedEmails();
});

// ---------- tokens ----------

test("Tokens: 256-bit, URL-safe, unique, and stored only as a hash", () => {
  const tokens = new Set(Array.from({ length: 200 }, createRawToken));
  assert.equal(tokens.size, 200);

  for (const token of tokens) {
    assert.ok(isWellFormedToken(token));
    assert.equal(Buffer.from(token, "base64url").length, 32);
  }

  const [sample] = tokens;
  assert.equal(hashToken(sample), hashToken(sample));
  assert.notEqual(hashToken(sample), sample);
  assert.match(hashToken(sample), /^[a-f0-9]{64}$/);
});

test("Tokens: malformed values are rejected before any lookup", () => {
  for (const value of [undefined, null, 42, "", "abc", `${"a".repeat(43)}!`, "a".repeat(44), "../etc/passwd"]) {
    assert.equal(isWellFormedToken(value), false, String(value));
  }
});

test("Tokens: lifetimes match the plan", () => {
  const now = Date.UTC(2026, 0, 1);
  assert.equal(expiryFor("password_reset", now) - now, 60 * 60 * 1000);
  assert.equal(expiryFor("email_verification", now) - now, 24 * 60 * 60 * 1000);
  assert.equal(expiryFor("email_change", now) - now, 24 * 60 * 60 * 1000);
  assert.equal(TOKEN_LIFETIMES_MS.invitation, 7 * 24 * 60 * 60 * 1000);
});

// ---------- app URL ----------

test("App URL: APP_URL, then the first CLIENT_URL, then the dev server", () => {
  assert.equal(getAppUrl({ APP_URL: "https://app.example.com/some/path" }), "https://app.example.com");
  assert.equal(
    getAppUrl({ CLIENT_URL: "https://leadleak.example.com, https://other.example.com" }),
    "https://leadleak.example.com",
  );
  assert.equal(getAppUrl({ APP_URL: "not a url", CLIENT_URL: "https://fallback.example.com" }), "https://fallback.example.com");
  assert.equal(getAppUrl({ APP_URL: "javascript:alert(1)" }), "http://localhost:5173");
  assert.equal(getAppUrl({}), "http://localhost:5173");
});

test("App URL: links encode their parameters", () => {
  process.env.APP_URL = "https://app.example.com";
  assert.equal(
    buildAppLink("/reset-password", { token: "abc_DEF-123" }),
    "https://app.example.com/reset-password?token=abc_DEF-123",
  );
  assert.equal(buildAppLink("/x", { q: "a b&c" }), "https://app.example.com/x?q=a+b%26c");
});

// ---------- email delivery modes ----------

test("Email: tests capture in memory even when SMTP is configured", async () => {
  process.env.NODE_ENV = "test";
  process.env.SMTP_HOST = "smtp.should-not-be-used.invalid";
  process.env.SMTP_USER = "user";
  process.env.SMTP_PASS = "pass";

  assert.equal(getEmailDeliveryMode(), "memory");
  await sendEmail({ to: "a@example.com", subject: "Hi", text: "Hello" });
  assert.equal(getCapturedEmails().length, 1);
});

test("Email: development without SMTP writes to the local outbox", async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "leadleak-outbox-"));
  process.env.NODE_ENV = "development";
  process.env.EMAIL_OUTBOX_DIR = directory;
  delete process.env.SMTP_HOST;
  delete process.env.SMTP_USER;
  delete process.env.SMTP_PASS;
  delete process.env.EMAIL_DELIVERY;

  assert.equal(getEmailDeliveryMode(), "outbox");

  const originalLog = console.log;
  console.log = () => {};
  try {
    await sendEmail({ to: "b@example.com", subject: "Outbox", text: "Body", html: "<p>Body</p>" });
  } finally {
    console.log = originalLog;
  }

  const files = await fs.readdir(directory);
  assert.equal(files.filter((name) => name.endsWith(".json")).length, 1);
  assert.equal(files.filter((name) => name.endsWith(".html")).length, 1);

  const saved = JSON.parse(await fs.readFile(path.join(directory, files.find((n) => n.endsWith(".json"))), "utf8"));
  assert.equal(saved.subject, "Outbox");

  await fs.rm(directory, { recursive: true, force: true });
});

test("Email: SMTP configuration selects real delivery; EMAIL_DELIVERY=outbox overrides it", () => {
  process.env.NODE_ENV = "development";
  process.env.SMTP_HOST = "smtp.example.com";
  process.env.SMTP_USER = "user";
  process.env.SMTP_PASS = "pass";
  assert.equal(getEmailDeliveryMode(), "smtp");

  process.env.EMAIL_DELIVERY = "outbox";
  assert.equal(getEmailDeliveryMode(), "outbox");
});

test("Email: production without SMTP still fails instead of silently skipping", async () => {
  process.env.NODE_ENV = "production";
  delete process.env.SMTP_HOST;
  delete process.env.SMTP_USER;
  delete process.env.SMTP_PASS;
  delete process.env.EMAIL_DELIVERY;

  assert.equal(getEmailDeliveryMode(), "smtp");
  await assert.rejects(
    sendEmail({ to: "c@example.com", subject: "x", text: "y" }),
    /SMTP configuration is incomplete/,
  );
});

// ---------- templates ----------

test("Templates: user-supplied values are escaped in HTML", async () => {
  process.env.NODE_ENV = "test";
  process.env.APP_URL = "https://app.example.com";

  await sendInvitationEmail({
    email: "x@example.com",
    organizationName: "<img src=x onerror=alert(1)>",
    inviterName: "Eve \"<b>\"",
    role: "member",
    rawToken: createRawToken(),
  });

  const [message] = getCapturedEmails();
  assert.ok(!message.html.includes("<img src=x"));
  assert.ok(message.html.includes("&lt;img src=x onerror=alert(1)&gt;"));
  assert.ok(!message.html.includes("<b>"));
  assert.match(message.text, /https:\/\/app\.example\.com\/invite\//);
});
