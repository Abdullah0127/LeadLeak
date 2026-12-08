// ==========================================
// GRACEFUL SHUTDOWN
// ==========================================
//
// On SIGTERM/SIGINT (pm2, systemd, Docker or Ctrl+C) the server:
//   1. stops accepting new connections,
//   2. stops the scheduler and lets a running monitoring cycle finish,
//   3. closes the MongoDB connection,
//   4. exits. A timeout forces exit if any step hangs.
// Dependencies are injected so the sequence can be unit-tested.

export const createShutdownHandler = ({
  server,
  stopScheduler,
  closeDatabase,
  timeoutMs = 25000,
  exit = (code) => process.exit(code),
  logger = console,
}) => {
  let shuttingDown = false;

  return async (reason = "shutdown", exitCode = 0) => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;

    logger.log(`Received ${reason}. Shutting down gracefully...`);

    const forceTimer = setTimeout(() => {
      logger.error("Graceful shutdown timed out. Forcing exit.");
      exit(1);
    }, timeoutMs);
    forceTimer.unref?.();

    let code = exitCode;

    try {
      const serverClosed = server
        ? new Promise((resolve) => server.close(() => resolve()))
        : Promise.resolve();

      // Idle keep-alive sockets would otherwise hold close() open.
      server?.closeIdleConnections?.();

      await stopScheduler?.();
      await serverClosed;
      await closeDatabase?.();

      logger.log("Shutdown complete.");
    } catch (error) {
      logger.error("Error during shutdown:", error);
      code = 1;
    } finally {
      clearTimeout(forceTimer);
      exit(code);
    }
  };
};

export const registerProcessHandlers = (shutdown, target = process) => {
  target.once("SIGTERM", () => shutdown("SIGTERM"));
  target.once("SIGINT", () => shutdown("SIGINT"));

  // A rejected promise nobody handled: log it, keep serving.
  target.on("unhandledRejection", (reason) => {
    console.error("Unhandled promise rejection:", reason);
  });

  // The process state is unknown after an uncaught exception: log it and
  // shut down cleanly so the process manager can restart a fresh process.
  target.on("uncaughtException", (error) => {
    console.error("Uncaught exception:", error);
    shutdown("uncaughtException", 1);
  });
};
