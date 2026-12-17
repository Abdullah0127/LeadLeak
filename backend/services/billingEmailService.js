import Membership from "../models/Membership.js";
import Organization from "../models/Organization.js";
import { buildAppLink } from "../config/appUrl.js";
import { PLANS } from "../config/plans.js";
import { deliverBrandedEmail, greetingName } from "./accountEmailService.js";

// ==========================================
// BILLING EMAILS
// ==========================================
// Sent to the workspace's owner and admins (verified, active accounts).

const formatDate = (value) =>
  new Date(value).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });

const billingButton = { label: "Open billing", url: buildAppLink("/billing") };

export const getBillingRecipients = async (organizationId) => {
  const memberships = await Membership.find({
    organization: organizationId,
    status: "active",
    role: { $in: ["owner", "admin"] },
  }).populate({
    path: "user",
    match: { isActive: true, emailVerified: { $ne: false } },
    select: "name email",
  });

  return memberships.map((membership) => membership.user).filter(Boolean);
};

const sendToBillingContacts = async (organizationId, build) => {
  const [organization, recipients] = await Promise.all([
    Organization.findById(organizationId).select("name").lean(),
    getBillingRecipients(organizationId),
  ]);

  const workspaceName = organization?.name || "your workspace";

  await Promise.all(
    recipients.map((user) => {
      const { subject, content } = build({ user, workspaceName });
      return deliverBrandedEmail(user.email, subject, content).catch((error) =>
        console.error("Billing email failed:", error.message),
      );
    }),
  );

  return recipients.length;
};

export const sendTrialEndingEmail = (organizationId, trialEndsAt, daysLeft) =>
  sendToBillingContacts(organizationId, ({ user, workspaceName }) => ({
    subject:
      daysLeft > 0
        ? `Your LeadLeak trial ends in ${daysLeft} day${daysLeft === 1 ? "" : "s"}`
        : "Your LeadLeak trial has ended",
    content: {
      heading: daysLeft > 0 ? "Your free trial ends soon" : "Your free trial has ended",
      paragraphs: [
        `Hi ${greetingName(user.name)},`,
        daysLeft > 0
          ? `The free trial for ${workspaceName} ends on ${formatDate(trialEndsAt)}. Choose a plan to keep your websites and contact forms monitored.`
          : `The free trial for ${workspaceName} has ended, so monitoring is paused. Your websites and history are kept; choose a plan to turn monitoring back on.`,
        "You can pay by card, bank transfer or EasyPaisa.",
      ],
      button: billingButton,
    },
  }));

export const sendRenewalReminderEmail = (organizationId, subscription, daysLeft) =>
  sendToBillingContacts(organizationId, ({ user, workspaceName }) => ({
    subject:
      daysLeft > 0
        ? `Your LeadLeak plan expires in ${daysLeft} day${daysLeft === 1 ? "" : "s"}`
        : "Your LeadLeak plan has expired",
    content: {
      heading: daysLeft > 0 ? "Time to renew your plan" : "Your plan has expired",
      paragraphs: [
        `Hi ${greetingName(user.name)},`,
        daysLeft > 0
          ? `The ${PLANS[subscription.plan].name} plan for ${workspaceName} is paid until ${formatDate(subscription.currentPeriodEnd)}.`
          : `The ${PLANS[subscription.plan].name} plan for ${workspaceName} expired on ${formatDate(subscription.currentPeriodEnd)}. Monitoring continues for a 3-day grace period and then pauses.`,
        "Renew by bank transfer or EasyPaisa on the Billing page, or switch to automatic card payments.",
      ],
      button: billingButton,
    },
  }));

export const sendPaymentReviewedEmail = (payment, approved) =>
  sendToBillingContacts(payment.organization, ({ user, workspaceName }) => ({
    subject: approved ? "Your LeadLeak payment was approved" : "Your LeadLeak payment could not be confirmed",
    content: {
      heading: approved ? "Payment approved" : "Payment not confirmed",
      paragraphs: [
        `Hi ${greetingName(user.name)},`,
        approved
          ? `We received your payment of Rs ${payment.amount.toLocaleString("en-US")} for ${workspaceName}. The ${PLANS[payment.plan].name} plan is active until ${formatDate(payment.periodEnd)}.`
          : `We could not confirm the payment with transaction ID ${payment.reference} for ${workspaceName}.`,
        ...(payment.reviewNote ? [`Note from LeadLeak: ${payment.reviewNote}`] : []),
        ...(approved ? [] : ["Please check the transaction ID and submit it again, or contact us."]),
      ],
      button: billingButton,
    },
  }));

export const sendCardPaymentFailedEmail = (organizationId) =>
  sendToBillingContacts(organizationId, ({ user, workspaceName }) => ({
    subject: "Your LeadLeak card payment failed",
    content: {
      heading: "Card payment failed",
      paragraphs: [
        `Hi ${greetingName(user.name)},`,
        `We couldn't charge the card for ${workspaceName}. Stripe will retry automatically; please update your card to avoid an interruption.`,
      ],
      button: billingButton,
    },
  }));

// Tells LeadLeak's own team that a manual payment is waiting for review.
export const sendAdminPaymentNotice = async (payment, workspaceName) => {
  const admins = String(process.env.PLATFORM_ADMIN_EMAILS || "")
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);

  await Promise.all(
    admins.map((email) =>
      deliverBrandedEmail(email, `New ${payment.method === "easypaisa" ? "EasyPaisa" : "bank transfer"} payment to review`, {
        heading: "Payment waiting for review",
        paragraphs: [
          `${workspaceName} submitted Rs ${payment.amount.toLocaleString("en-US")} for ${payment.months} month(s) of ${PLANS[payment.plan].name}.`,
          `Transaction ID: ${payment.reference}`,
          `Payer: ${payment.payerName || "-"} ${payment.payerAccount ? `(${payment.payerAccount})` : ""}`,
        ],
        button: { label: "Review payments", url: buildAppLink("/admin/payments") },
      }).catch((error) => console.error("Admin payment notice failed:", error.message)),
    ),
  );
};
