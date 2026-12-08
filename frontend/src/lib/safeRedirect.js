// ==========================================
// SAFE IN-APP REDIRECTS
// ==========================================
// `?next=` values must be same-site paths. Absolute URLs, protocol-relative
// URLs ("//evil.com") and backslash tricks are refused, so a crafted link
// can never send someone to another website after they sign in.

export const safeNextPath = (value, fallback = "/dashboard") => {
  if (typeof value !== "string") return fallback;
  const path = value.trim();

  if (!path.startsWith("/") || path.startsWith("//") || path.includes("\\")) {
    return fallback;
  }

  try {
    const parsed = new URL(path, "https://leadleak.invalid");
    if (parsed.origin !== "https://leadleak.invalid") return fallback;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
};

// Removes a one-time token from the address bar (and browser history)
// once the page has read it.
export const stripTokenFromUrl = () => {
  const url = new URL(window.location.href);
  if (url.searchParams.has("token")) {
    url.searchParams.delete("token");
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
  }
};
