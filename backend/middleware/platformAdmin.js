// ==========================================
// LEADLEAK PLATFORM ADMINS
// ==========================================
// LeadLeak's own staff (not workspace admins), listed by email in
// PLATFORM_ADMIN_EMAILS. They review bank transfer / EasyPaisa payments.
// Use after `protect`. The full admin area comes in Phase 5.

export const platformAdminEmails = (env = process.env) =>
  String(env.PLATFORM_ADMIN_EMAILS || "")
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);

export const isPlatformAdmin = (user, env = process.env) =>
  Boolean(user?.email) &&
  user.isEmailVerified?.() !== false &&
  platformAdminEmails(env).includes(String(user.email).toLowerCase());

export const requirePlatformAdmin = (req, res, next) => {
  if (!isPlatformAdmin(req.user)) {
    // 404 rather than 403: the admin area's existence is not advertised.
    return res.status(404).json({ success: false, message: "API route not found." });
  }
  return next();
};
