// ==========================================
// FRONTEND URL FOR EMAIL LINKS
// ==========================================
// APP_URL wins when set. Otherwise the first CLIENT_URL origin is used,
// which already points at the deployed frontend. Local development falls
// back to the Vite dev server.

export const getAppUrl = (env = process.env) => {
  const candidates = [
    env.APP_URL,
    String(env.CLIENT_URL || "").split(",")[0],
  ].map((value) => String(value || "").trim());

  for (const candidate of candidates) {
    if (!candidate) continue;
    try {
      const parsed = new URL(candidate);
      if (["http:", "https:"].includes(parsed.protocol)) {
        return parsed.origin;
      }
    } catch {
      // try the next candidate
    }
  }

  return "http://localhost:5173";
};

export const buildAppLink = (path, params = {}) => {
  const url = new URL(path, getAppUrl());
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  return url.toString();
};
