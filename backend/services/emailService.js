import nodemailer from "nodemailer";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

// ==========================================
// EMAIL SERVICE
// ==========================================

// ==========================================
// CREATE SMTP TRANSPORTER
// ==========================================

const createTransporter = () => {
  if (
    !process.env.SMTP_HOST ||
    !process.env.SMTP_USER ||
    !process.env.SMTP_PASS
  ) {
    throw new Error("SMTP configuration is incomplete.");
  }

  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 465,
    secure: Number(process.env.SMTP_PORT) === 465,
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
};

// ==========================================
// VERIFY EMAIL CONNECTION
// ==========================================

export const verifyEmailConnection = async () => {
  const transporter = createTransporter();

  await transporter.verify();

  console.log("Email SMTP connection verified successfully.");

  return true;
};

// ==========================================
// SEND EMAIL
// ==========================================

// Delivery modes:
//   memory - NODE_ENV=test: kept in memory for assertions, never sent
//   outbox - local development without SMTP (or EMAIL_DELIVERY=outbox):
//            written to backend/.dev-outbox (git-ignored), never sent
//   smtp   - SMTP configured: sent for real (production behaviour unchanged)
// Production without SMTP still fails exactly as before.

const capturedEmails = [];

const smtpConfigured = () =>
  Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);

export const getEmailDeliveryMode = () => {
  const env = String(process.env.NODE_ENV || "").toLowerCase();

  if (env === "test") return "memory";
  if (String(process.env.EMAIL_DELIVERY || "").toLowerCase() === "outbox") return "outbox";
  if (smtpConfigured()) return "smtp";
  if (env === "development") return "outbox";
  return "smtp"; // production: createTransporter() reports the missing config
};

const outboxDirectory = () =>
  process.env.EMAIL_OUTBOX_DIR ||
  path.join(path.dirname(fileURLToPath(import.meta.url)), "..", ".dev-outbox");

const writeToOutbox = async (message) => {
  const directory = outboxDirectory();
  await fs.mkdir(directory, { recursive: true });

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const id = `${stamp}-${crypto.randomBytes(3).toString("hex")}`;

  await fs.writeFile(
    path.join(directory, `${id}.json`),
    JSON.stringify({ ...message, createdAt: new Date().toISOString() }, null, 2),
  );

  if (message.html) {
    await fs.writeFile(path.join(directory, `${id}.html`), message.html);
  }

  console.log(`Email saved to local outbox (not sent): ${message.subject}`);
  return { messageId: `outbox-${id}`, accepted: [].concat(message.to) };
};

// Test helpers (memory mode only).
export const getCapturedEmails = () => [...capturedEmails];
export const clearCapturedEmails = () => {
  capturedEmails.length = 0;
};

export const sendEmail = async ({ to, subject, text, html }) => {
  if (!to || !subject || (!text && !html)) {
    throw new Error("Recipient, subject, and email content are required.");
  }

  const mode = getEmailDeliveryMode();

  if (mode === "memory") {
    capturedEmails.push({ to, subject, text, html });
    return { messageId: `memory-${capturedEmails.length}`, accepted: [].concat(to) };
  }

  if (mode === "outbox") {
    return writeToOutbox({ to, subject, text, html });
  }

  const transporter = createTransporter();

  const result = await transporter.sendMail({
    from: {
      name: "LeadLeak",
      address: process.env.SMTP_USER,
    },
    to,
    subject,
    text,
    html,
  });

  console.log(`Email sent successfully to: ${to}`);

  return {
    messageId: result.messageId,
    accepted: result.accepted,
  };
};
