// ==========================================
// STARTUP ENVIRONMENT CHECK
// ==========================================
//
// Fails fast with a clear message when a required setting is missing,
// instead of failing later on the first database call or login.
// Only presence is checked, and values are never printed.

export const REQUIRED_ENV_VARS = ["MONGODB_URI", "JWT_SECRET"];

export const validateEnvironment = (env = process.env) => {
  const missing = REQUIRED_ENV_VARS.filter(
    (name) => !String(env[name] ?? "").trim(),
  );

  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variable(s): ${missing.join(", ")}.`,
    );
  }
};
