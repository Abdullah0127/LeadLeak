// ==========================================
// BILLING DISPLAY HELPERS
// ==========================================

export const formatPkr = (amount) => `Rs ${Number(amount || 0).toLocaleString("en-US")}`;
export const formatUsd = (cents) => `$${(Number(cents || 0) / 100).toFixed(2)}`;

export const formatAmount = (payment) =>
  payment.currency === "USD" ? formatUsd(payment.amount) : formatPkr(payment.amount);

export const METHOD_LABEL = {
  stripe: "Card (Stripe)",
  bank_transfer: "Bank transfer",
  easypaisa: "EasyPaisa",
};

export const PAYMENT_STATUS_META = {
  pending: { tone: "warning", label: "Waiting for review" },
  approved: { tone: "success", label: "Approved" },
  rejected: { tone: "danger", label: "Not confirmed" },
  paid: { tone: "success", label: "Paid" },
  failed: { tone: "danger", label: "Failed" },
};

// Headline for the current state of the workspace's plan.
export const describeAccess = (access, subscription, plans = []) => {
  const planName = plans.find((plan) => plan.id === (access?.plan || subscription?.plan))?.name || "";

  switch (access?.state) {
    case "trialing":
      return { tone: "info", label: "Free trial", title: `${planName} trial` };
    case "active":
      return { tone: "success", label: "Active", title: `${planName} plan` };
    case "canceling":
      return { tone: "warning", label: "Ends soon", title: `${planName} plan` };
    case "grace":
      return { tone: "warning", label: "Renewal due", title: `${planName} plan` };
    case "past_due":
      return { tone: "danger", label: "Payment failed", title: `${planName} plan` };
    case "suspended":
      return { tone: "danger", label: "Suspended", title: "Workspace suspended" };
    default:
      return {
        tone: "danger",
        label: access?.reason === "trial_ended" ? "Trial ended" : "Inactive",
        title: "No active plan",
      };
  }
};

export const daysUntil = (date) => {
  if (!date) return null;
  return Math.ceil((new Date(date).getTime() - Date.now()) / 86400000);
};
