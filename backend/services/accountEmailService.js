import { buildAppLink } from "../config/appUrl.js";
import { sendEmail } from "./emailService.js";

// ==========================================
// ACCOUNT EMAILS
// ==========================================
// Verification, password reset, email change and workspace invitations.
// Every email has a plain-text and an HTML version. All user-supplied
// values are HTML-escaped.

const escapeHTML = (value = "") =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");

const layout = ({ heading, paragraphs, button, footnote }) => {
  const body = paragraphs
    .map((text) => `<p style="margin:0 0 14px;color:#56627a;font-size:15px;line-height:1.6;">${escapeHTML(text)}</p>`)
    .join("");

  const action = button
    ? `<p style="margin:24px 0;"><a href="${escapeHTML(button.url)}" style="display:inline-block;background:#4f6fd0;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:12px 22px;border-radius:999px;">${escapeHTML(button.label)}</a></p>
<p style="margin:0 0 14px;color:#6b7790;font-size:13px;line-height:1.5;">If the button doesn't work, copy this link into your browser:<br><span style="word-break:break-all;color:#4f6fd0;">${escapeHTML(button.url)}</span></p>`
    : "";

  const note = footnote
    ? `<p style="margin:18px 0 0;color:#6b7790;font-size:13px;line-height:1.5;">${escapeHTML(footnote)}</p>`
    : "";

  return `<!DOCTYPE html>
<html lang="en"><body style="margin:0;padding:24px;background:#f3f4fc;font-family:Inter,system-ui,-apple-system,'Segoe UI',sans-serif;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center">
<table role="presentation" width="100%" style="max-width:520px;background:#ffffff;border:1px solid #dde2f3;border-radius:20px;" cellspacing="0" cellpadding="0"><tr><td style="padding:32px;">
<p style="margin:0 0 20px;color:#4f6fd0;font-weight:700;font-size:16px;">LeadLeak</p>
<h1 style="margin:0 0 16px;color:#29384b;font-size:22px;line-height:1.3;">${escapeHTML(heading)}</h1>
${body}${action}${note}
</td></tr></table>
<p style="margin:16px 0 0;color:#6b7790;font-size:12px;">LeadLeak · Website and lead-form monitoring</p>
</td></tr></table>
</body></html>`;
};

const plain = ({ heading, paragraphs, button, footnote }) =>
  [
    heading,
    "",
    ...paragraphs.flatMap((text) => [text, ""]),
    ...(button ? [`${button.label}: ${button.url}`, ""] : []),
    ...(footnote ? [footnote, ""] : []),
    "LeadLeak",
  ].join("\n");

const deliver = (to, subject, content) =>
  sendEmail({ to, subject, text: plain(content), html: layout(content) });

const firstName = (name) => String(name || "").trim().split(/\s+/)[0] || "there";

// ------------------------------------------
// TEMPLATES
// ------------------------------------------

export const sendVerificationEmail = (user, rawToken) =>
  deliver(user.email, "Confirm your email address", {
    heading: "Confirm your email address",
    paragraphs: [
      `Hi ${firstName(user.name)},`,
      "Please confirm this is your email address so LeadLeak can send you monitoring alerts and account notices.",
    ],
    button: { label: "Confirm email", url: buildAppLink("/verify-email", { token: rawToken }) },
    footnote: "This link expires in 24 hours. If you didn't create a LeadLeak account, you can ignore this email.",
  });

export const sendPasswordResetEmail = (user, rawToken) =>
  deliver(user.email, "Reset your LeadLeak password", {
    heading: "Reset your password",
    paragraphs: [
      `Hi ${firstName(user.name)},`,
      "We received a request to reset the password for your LeadLeak account.",
    ],
    button: { label: "Choose a new password", url: buildAppLink("/reset-password", { token: rawToken }) },
    footnote: "This link expires in 1 hour and can be used once. If you didn't ask for this, you can ignore this email; your password won't change.",
  });

export const sendPasswordChangedNotice = (user) =>
  deliver(user.email, "Your LeadLeak password was changed", {
    heading: "Your password was changed",
    paragraphs: [
      `Hi ${firstName(user.name)},`,
      "The password for your LeadLeak account was just changed, and other signed-in sessions were logged out.",
      "If this wasn't you, reset your password immediately using \"Forgot password\" on the login page.",
    ],
  });

export const sendEmailChangeConfirmation = (user, newEmail, rawToken) =>
  deliver(newEmail, "Confirm your new email address", {
    heading: "Confirm your new email address",
    paragraphs: [
      `Hi ${firstName(user.name)},`,
      "You asked to change the email address on your LeadLeak account to this address.",
    ],
    button: { label: "Confirm new email", url: buildAppLink("/confirm-email", { token: rawToken }) },
    footnote: "This link expires in 24 hours. Until you confirm, your current address stays active.",
  });

export const sendEmailChangeNotice = (user, newEmail) =>
  deliver(user.email, "Email change requested on your LeadLeak account", {
    heading: "Email change requested",
    paragraphs: [
      `Hi ${firstName(user.name)},`,
      `Someone signed in to your account asked to change its email address to ${newEmail}. The change only happens once the new address is confirmed.`,
      "If this wasn't you, change your password now.",
    ],
  });

export const sendInvitationEmail = ({ email, organizationName, inviterName, role, rawToken }) =>
  deliver(email, `${inviterName} invited you to ${organizationName} on LeadLeak`, {
    heading: `Join ${organizationName} on LeadLeak`,
    paragraphs: [
      `${inviterName} invited you to join the ${organizationName} workspace as ${role === "admin" ? "an admin" : "a member"}.`,
      "LeadLeak monitors websites and lead forms, and alerts the team when something breaks.",
    ],
    button: { label: "View invitation", url: buildAppLink(`/invite/${rawToken}`) },
    footnote: "This invitation expires in 7 days. If you weren't expecting it, you can ignore this email.",
  });

// Shared by other branded emails (billing).
export const deliverBrandedEmail = deliver;
export const greetingName = firstName;
