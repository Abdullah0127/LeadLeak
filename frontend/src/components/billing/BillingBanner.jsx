import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { CreditCard, TriangleAlert } from "lucide-react";

import Button from "../design/Button";
import { apiRequest } from "../../lib/api";
import { formatDate } from "../../lib/format";
import { daysUntil } from "./billingMeta";
import "../account/account.css";

// ==========================================
// PLAN BANNER (app shell)
// ==========================================
// Warns when the trial ends within 3 days, a renewal is overdue, a card
// payment failed, or monitoring is paused. Silent otherwise.

const messageFor = ({ access, subscription }) => {
  if (!access) return null;

  if (access.state === "trialing") {
    const days = daysUntil(subscription.trialEndsAt);
    if (days > 3) return null;
    return `Your free trial ends ${days <= 0 ? "today" : `in ${days} day${days === 1 ? "" : "s"}`} (${formatDate(subscription.trialEndsAt)}). Choose a plan to keep monitoring.`;
  }
  if (access.state === "grace") return `Your plan ended on ${formatDate(access.endsAt)}. Renew now to avoid monitoring being paused.`;
  if (access.state === "past_due") return "Your last card payment failed. Update your card to keep monitoring.";
  if (access.reason === "suspended") {
    return "This workspace has been suspended by LeadLeak and its monitoring is paused. Please contact support.";
  }
  if (!access.active) {
    return access.reason === "trial_ended"
      ? "Your free trial has ended and monitoring is paused. Choose a plan to turn it back on."
      : "This workspace has no active plan, so monitoring is paused. Renew to turn it back on.";
  }
  return null;
};

function BillingBanner({ organizationId }) {
  const location = useLocation();
  const [billing, setBilling] = useState(null);
  const onBillingPage = location.pathname === "/billing";

  useEffect(() => {
    if (!organizationId) return undefined;
    const controller = new AbortController();
    apiRequest(`/billing/${organizationId}`, { signal: controller.signal })
      .then((data) => setBilling({ organizationId, access: data.access, subscription: data.subscription }))
      .catch(() => {});
    return () => controller.abort();
  }, [organizationId, onBillingPage]);

  const message = billing?.organizationId === organizationId ? messageFor(billing) : null;
  if (!message || onBillingPage) return null;

  return (
    <section className="acct-banner" aria-label="Plan status">
      <span className="acct-banner__icon" aria-hidden="true">
        <TriangleAlert />
      </span>
      <p className="acct-banner__text">
        <strong>Billing.</strong> {message}
      </p>
      <Button as={Link} to="/billing" variant="secondary" size="sm" icon={CreditCard}>
        View plans
      </Button>
    </section>
  );
}

export default BillingBanner;
