// ==========================================
// LEADLEAK MONITORING WORKER
// ==========================================
// Runs only the scheduler (website checks, contact form tests, alert
// emails) without the HTTP API. To scale out:
//
//   API processes:     SCHEDULER_ENABLED=false node server.js
//   Worker processes:  node worker.js   (start as many as needed)
//
// Workers claim jobs with database leases, so any number of them can run
// at the same time on one or more servers without double-checking.
// A single `node server.js` (scheduler on by default) still works for
// small deployments.

import "./config/loadEnv.js";

import mongoose from "mongoose";
import { pathToFileURL } from "node:url";

import connectDB from "./config/db.js";
import { validateEnvironment } from "./config/env.js";
import { createShutdownHandler, registerProcessHandlers } from "./utils/gracefulShutdown.js";
import {
  startMonitoringScheduler,
  stopMonitoringScheduler,
} from "./services/monitoringScheduler.js";

export const startWorker = async () => {
  validateEnvironment();
  await connectDB();
  startMonitoringScheduler();

  const shutdown = createShutdownHandler({
    server: null,
    stopScheduler: () => stopMonitoringScheduler(),
    closeDatabase: () => mongoose.disconnect(),
  });

  registerProcessHandlers(shutdown);

  console.log("LeadLeak monitoring worker running.");
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  startWorker().catch((error) => {
    console.error("Worker startup failed:", error.message);
    process.exitCode = 1;
  });
}
