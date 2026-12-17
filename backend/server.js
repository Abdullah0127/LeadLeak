// Must stay the first import: loads .env before other modules read it.
import "./config/loadEnv.js";

import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { pathToFileURL } from "node:url";
import { rateLimit } from "express-rate-limit";
import net from "node:net";
import mongoose from "mongoose";
import connectDB from "./config/db.js";
import { validateEnvironment } from "./config/env.js";
import { getAuthPrefixLimit } from "./config/rateLimits.js";
import { isPublicIP } from "./utils/websiteSecurity.js";
import {
  CORS_REJECTION_MESSAGE,
  apiNotFoundHandler,
  globalErrorHandler,
} from "./middleware/errorHandlers.js";
import {
  createShutdownHandler,
  registerProcessHandlers,
} from "./utils/gracefulShutdown.js";

// ==========================================
// ROUTE IMPORTS
// ==========================================

import authRoutes from "./routes/authRoutes.js";
import userRoutes from "./routes/userRoutes.js";
import organizationRoutes from "./routes/organizationRoutes.js";
import websiteRoutes from "./routes/websiteRoutes.js";
import verificationRoutes from "./routes/verificationRoutes.js";
import monitoringRoutes from "./routes/monitoringRoutes.js";
import alertRoutes from "./routes/alertRoutes.js";
import contactFormMonitorRoutes from "./routes/contactFormMonitorRoutes.js";
import analyticsRoutes from "./routes/analyticsRoutes.js";
import memberRoutes from "./routes/memberRoutes.js";
import invitationRoutes from "./routes/invitationRoutes.js";
import billingRoutes from "./routes/billingRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";

// ==========================================
// SERVICES
// ==========================================

import {
  isSchedulerEnabled,
  startMonitoringScheduler,
  stopMonitoringScheduler,
} from "./services/monitoringScheduler.js";
import { closeBrowserPool } from "./services/browserPool.js";

dotenv.config({ quiet: true });

const app = express();
app.disable("x-powered-by");

// ==========================================
// TRUST PROXY
// ==========================================
// On the VPS, Apache runs on the same machine and forwards requests to Node
// over 127.0.0.1. "loopback" makes Express read the visitor's IP from
// X-Forwarded-For ONLY when the request arrives from 127.0.0.1/::1 (Apache).
// Requests from anywhere else are never trusted, so rate limits cannot be
// bypassed with a fake header. Unset = off (local development and tests).
// Only "loopback" is accepted; anything else (e.g. "true") stops startup.

const trustProxy = String(process.env.TRUST_PROXY || "").trim().toLowerCase();

if (trustProxy) {
  if (trustProxy !== "loopback") {
    throw new Error('Invalid TRUST_PROXY value. Use "loopback" or leave it unset.');
  }

  app.set("trust proxy", "loopback");
}

// ==========================================
// MIDDLEWARE
// ==========================================

const configuredOrigins = (process.env.CLIENT_URL || "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

const isProduction =
  !["development", "test"].includes(
    String(process.env.NODE_ENV || "").toLowerCase(),
  );

if (isProduction && configuredOrigins.length === 0) {
  throw new Error("Production startup requires CLIENT_URL.");
}

const developmentOrigins = [
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://localhost:4173",
  "http://127.0.0.1:4173",
];

const allowedOrigins = [];

for (const origin of [
  ...configuredOrigins,
  ...(isProduction ? [] : developmentOrigins),
]) {
  let parsed;
  try {
    parsed = new URL(origin);
  } catch {
    throw new Error("Invalid configured CORS origin.");
  }

  if (
    !["http:", "https:"].includes(parsed.protocol) ||
    parsed.origin !== origin ||
    parsed.pathname !== "/" ||
    origin.includes("?") ||
    origin.includes("#") ||
    parsed.search ||
    parsed.hash ||
    parsed.username ||
    parsed.password
  ) {
    throw new Error("Invalid configured CORS origin.");
  }

  const hostname = parsed.hostname
    .replace(/^\[|\]$/g, "")
    .toLowerCase()
    .replace(/\.$/, "");
  const ipVersion = net.isIP(hostname);
  const localHostname =
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    (ipVersion > 0 && !isPublicIP(hostname));

  if (isProduction && localHostname) {
    throw new Error("Localhost origins are not allowed in production.");
  }

  allowedOrigins.push(parsed.origin);
}

app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-Permitted-Cross-Domain-Policies", "none");
  if (isProduction) {
    res.setHeader(
      "Strict-Transport-Security",
      "max-age=31536000; includeSubDomains",
    );
  }
  next();
});

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error(CORS_REJECTION_MESSAGE));
    },
  }),
);
// Billing first: the Stripe webhook needs the raw request body, so it must
// be mounted before the JSON parser (the router parses JSON itself).
app.use("/api/billing", billingRoutes);

app.use(express.json({ limit: "1mb" }));

app.use(
  "/api/auth",
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: getAuthPrefixLimit(),
    standardHeaders: "draft-8",
    legacyHeaders: false,
  }),
);

app.use(
  "/api/verification",
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: "draft-8",
    legacyHeaders: false,
  }),
);
app.use(
  "/api/monitoring",
  rateLimit({
    windowMs: 5 * 60 * 1000,
    limit: 60,
    standardHeaders: "draft-8",
    legacyHeaders: false,
  }),
);

// ==========================================
// API ROUTES
// ==========================================

app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/organizations", organizationRoutes);
// Team members and invitations (after organizationRoutes so /:id stays there)
app.use("/api/organizations/:organizationId", memberRoutes);
app.use("/api/invitations", invitationRoutes);
app.use("/api/websites", websiteRoutes);
app.use("/api/verification", verificationRoutes);
app.use("/api/monitoring", monitoringRoutes);
app.use("/api/alerts", alertRoutes);
app.use("/api/contact-form-monitors", contactFormMonitorRoutes);

// Website analytics
app.use("/api/analytics", analyticsRoutes);

// LeadLeak platform admin panel (staff only; 404 for everyone else)
app.use("/api/admin", adminRoutes);

// ==========================================
// HEALTH CHECK
// ==========================================

app.get("/api/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "LeadLeak backend is running!",
    timestamp: new Date().toISOString(),
  });
});

// Readiness: reports whether the database connection is usable.
// Returns 503 while MongoDB is disconnected so monitors can tell
// "process up" apart from "able to serve requests".
app.get("/api/health/ready", (req, res) => {
  const databaseReady = mongoose.connection.readyState === 1;

  res.status(databaseReady ? 200 : 503).json({
    success: databaseReady,
    status: databaseReady ? "ready" : "not_ready",
    database: databaseReady ? "connected" : "disconnected",
    timestamp: new Date().toISOString(),
  });
});

// ==========================================
// 404 AND ERROR HANDLING (must stay last)
// ==========================================

app.use("/api", apiNotFoundHandler);
app.use(globalErrorHandler);

// ==========================================
// START SERVER
// ==========================================

const PORT = process.env.PORT || 5000;

export { app };

export const startServer = async () => {
  validateEnvironment();
  await connectDB();

  // SCHEDULER_ENABLED=false runs this process as API only; run
  // `npm run worker` elsewhere for the checks (see worker.js).
  if (isSchedulerEnabled()) {
    startMonitoringScheduler();
  } else {
    console.log("Scheduler disabled in this process (SCHEDULER_ENABLED=false).");
  }

  // HOST: the network address to listen on. On the VPS set HOST=127.0.0.1 so
  // only Apache (on the same machine) can reach the backend. Unset = current
  // behaviour (all interfaces), so local development is unchanged.
  const HOST = String(process.env.HOST || "").trim();

  const onListening = () => {
    console.log(`LeadLeak server running on port ${PORT}${HOST ? ` (${HOST} only)` : ""}`);
  };

  const server = HOST
    ? app.listen(PORT, HOST, onListening)
    : app.listen(PORT, onListening);

  const shutdown = createShutdownHandler({
    server,
    stopScheduler: async () => {
      const finished = await stopMonitoringScheduler();
      // Also closes the browser used by "Test now" requests.
      await closeBrowserPool();
      return finished;
    },
    closeDatabase: () => mongoose.disconnect(),
  });

  registerProcessHandlers(shutdown);

  return server;
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  startServer().catch((error) => {
    console.error("Server startup failed:", error.message);
    process.exitCode = 1;
  });
}
