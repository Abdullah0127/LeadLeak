import { useCallback, useEffect, useState } from "react";
import { useOutletContext, useSearchParams } from "react-router-dom";
import { Check, CreditCard, ExternalLink, Landmark, Receipt, RefreshCw, Smartphone } from "lucide-react";

import Button from "../components/design/Button";
import Card from "../components/design/Card";
import { Badge, EmptyState, Skeleton, StatusPill } from "../components/design/Feedback";
import ManualPaymentModal from "../components/billing/ManualPaymentModal";
import {
  METHOD_LABEL,
  PAYMENT_STATUS_META,
  daysUntil,
  describeAccess,
  formatAmount,
  formatPkr,
} from "../components/billing/billingMeta";
import { useToast } from "../context/ToastContext";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { apiRequest } from "../lib/api";
import { formatDate } from "../lib/format";
import "../components/billing/billing.css";

// ==========================================
// BILLING (/billing)
// ==========================================
//   GET  /billing/:orgId                       plan, usage, prices, payment options, history
//   POST /billing/:orgId/stripe/checkout       card subscription (redirects to Stripe)
//   POST /billing/:orgId/stripe/portal         manage card subscription
//   POST /billing/:orgId/manual-payments       bank transfer / EasyPaisa

const FEATURES = {
  starter: ["1 website", "Uptime, SSL and response time", "Email alerts"],
  pro: ["5 websites", "Contact form monitoring", "Everything in Starter"],
  agency: ["20 websites", "Contact form monitoring", "Team workspaces for clients"],
};

function Usage({ label, used, limit }) {
  const percent = limit ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  return (
    <div className="bl-usage">
      <div className="bl-usage__label">
        <span>{label}</span>
        <span>
          {used} / {limit}
        </span>
      </div>
      <div className="bl-usage__bar" role="progressbar" aria-valuenow={used} aria-valuemin={0} aria-valuemax={limit} aria-label={label}>
        <span style={{ width: `${percent}%` }} className={percent >= 100 ? "is-full" : undefined} />
      </div>
    </div>
  );
}

function Billing() {
  useDocumentTitle("Billing");
  const { organization } = useOutletContext();
  const organizationId = organization?._id;
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [state, setState] = useState({ status: "loading", data: null, error: "" });
  const [busy, setBusy] = useState("");
  const [manual, setManual] = useState({ method: null, plan: "pro" });

  const load = useCallback(async () => {
    if (!organizationId) return;
    try {
      const data = await apiRequest(`/billing/${organizationId}`);
      setState({ status: "ready", data, error: "" });
    } catch (error) {
      setState({ status: "error", data: null, error: error.message });
    }
  }, [organizationId]);

  useEffect(() => {
    load();
  }, [load]);

  // Returning from Stripe Checkout.
  useEffect(() => {
    const checkout = searchParams.get("checkout");
    if (!checkout) return;
    if (checkout === "success") {
      toast.success("Payment received", { description: "Your plan will be active in a few seconds." });
      const timer = setTimeout(load, 3000);
      setSearchParams({}, { replace: true });
      return () => clearTimeout(timer);
    }
    toast.info("Checkout canceled", { description: "No payment was taken." });
    setSearchParams({}, { replace: true });
    return undefined;
  }, [searchParams, setSearchParams, toast, load]);

  const goToStripe = async (path, body, key = path) => {
    setBusy(key);
    try {
      const data = await apiRequest(`/billing/${organizationId}/stripe/${path}`, { method: "POST", body });
      window.location.assign(data.url);
    } catch (error) {
      toast.error("Couldn't open Stripe", { description: error.message });
      setBusy("");
    }
  };

  if (state.status === "loading") {
    return (
      <div className="bl-page" aria-busy="true">
        <Skeleton rounded="md" className="bl-skeleton" />
        <Skeleton rounded="md" className="bl-skeleton bl-skeleton--tall" />
      </div>
    );
  }

  if (state.status === "error") {
    return (
      <div className="bl-page">
        <Card>
          <EmptyState
            icon={Receipt}
            title="We couldn't load billing"
            description={state.error}
            action={
              <Button variant="secondary" icon={RefreshCw} onClick={load}>
                Try again
              </Button>
            }
          />
        </Card>
      </div>
    );
  }

  const { subscription, access, usage, plans, paymentOptions, payments, canManage, terms } = state.data;
  const headline = describeAccess(access, subscription, plans);
  const currentPlan = plans.find((plan) => plan.id === access.plan);
  const isCardCustomer = subscription.provider === "stripe" && access.active;
  const pendingPayment = payments.find((payment) => payment.status === "pending");
  const endDate = access.state === "trialing" ? subscription.trialEndsAt : access.endsAt;
  const remaining = daysUntil(endDate);

  let statusLine = "";
  if (access.state === "trialing") statusLine = `Your free trial ends on ${formatDate(endDate)} (${remaining} day${remaining === 1 ? "" : "s"} left).`;
  else if (access.state === "active" && subscription.provider === "manual") statusLine = `Paid until ${formatDate(endDate)}.`;
  else if (access.state === "active") statusLine = `Renews automatically on ${formatDate(endDate)}.`;
  else if (access.state === "canceling") statusLine = `Cancelled. Monitoring continues until ${formatDate(endDate)}.`;
  else if (access.state === "grace") statusLine = `Your plan ended on ${formatDate(endDate)}. Monitoring continues for ${terms.graceDays} days; renew to avoid a pause.`;
  else if (access.state === "past_due") statusLine = "Your last card payment failed. Update your card to keep monitoring.";
  else statusLine = "Monitoring is paused. Your websites and history are kept; choose a plan to turn it back on.";

  return (
    <div className="bl-page">
      {/* CURRENT PLAN */}
      <Card
        variant="blue"
        title="Current plan"
        actions={<Button variant="ghost" size="sm" icon={RefreshCw} onClick={load} aria-label="Refresh billing" />}
      >
        <div className="bl-current">
          <div className="bl-current__text">
            <p className="bl-current__title">
              {headline.title}
              <StatusPill size="sm" tone={headline.tone} label={headline.label} />
            </p>
            <p className="bl-current__line">{statusLine}</p>
            {pendingPayment && (
              <p className="bl-current__line">
                <Badge tone="warning">Pending</Badge> {METHOD_LABEL[pendingPayment.method]} of {formatAmount(pendingPayment)} is
                waiting for confirmation.
              </p>
            )}
          </div>
          <div className="bl-current__usage">
            <Usage label="Websites" used={usage.websites} limit={currentPlan?.websites ?? 0} />
            <p className="bl-current__forms">
              Contact form monitoring: <strong>{currentPlan?.formMonitoring ? "included" : "not included"}</strong>
            </p>
          </div>
        </div>
        {canManage && isCardCustomer && (
          <div className="bl-current__actions">
            <Button variant="secondary" icon={CreditCard} loading={busy === "portal"} onClick={() => goToStripe("portal")}>
              Manage card subscription
            </Button>
          </div>
        )}
      </Card>

      {/* PLANS */}
      <section className="bl-plans" aria-label="Plans">
        {plans.map((plan) => {
          const isCurrent = access.active && access.plan === plan.id && access.state !== "trialing";
          return (
            <Card key={plan.id} className={`bl-plan${plan.id === "pro" ? " is-popular" : ""}`} padding="lg">
              <div className="bl-plan__head">
                <h3 className="bl-plan__name">{plan.name}</h3>
                {plan.id === "pro" && <Badge tone="accent">Most popular</Badge>}
                {isCurrent && <Badge tone="success">Current</Badge>}
              </div>
              <p className="bl-plan__price">
                <span className="bl-plan__usd">${plan.usd}</span>
                <span className="bl-plan__per">/month</span>
              </p>
              <p className="bl-plan__pkr">or {formatPkr(plan.pkr)}/month by bank or EasyPaisa</p>
              <ul className="bl-plan__features">
                {FEATURES[plan.id].map((feature) => (
                  <li key={feature}>
                    <Check aria-hidden="true" />
                    {feature}
                  </li>
                ))}
              </ul>

              {canManage && (
                <div className="bl-plan__actions">
                  {paymentOptions.stripe && plan.stripeAvailable && !isCardCustomer && (
                    <Button
                      fullWidth
                      icon={CreditCard}
                      loading={busy === `checkout:${plan.id}`}
                      disabled={Boolean(busy)}
                      onClick={() => goToStripe("checkout", { plan: plan.id }, `checkout:${plan.id}`)}
                    >
                      Pay by card
                    </Button>
                  )}
                  {!isCardCustomer &&
                    paymentOptions.manual.map((method) => (
                      <Button
                        key={method.id}
                        fullWidth
                        variant="secondary"
                        icon={method.id === "easypaisa" ? Smartphone : Landmark}
                        onClick={() => setManual({ method, plan: plan.id })}
                      >
                        {method.label}
                      </Button>
                    ))}
                  {isCardCustomer && (
                    <p className="bl-plan__note">Change plans from “Manage card subscription”.</p>
                  )}
                </div>
              )}
            </Card>
          );
        })}
      </section>

      {!canManage && (
        <p className="bl-note">Only workspace owners and admins can change the plan or pay.</p>
      )}

      {/* HISTORY */}
      <Card title="Payment history" subtitle="Card invoices and bank / EasyPaisa payments for this workspace.">
        {payments.length === 0 ? (
          <EmptyState compact icon={Receipt} title="No payments yet" description="Payments appear here once you pay for a plan." />
        ) : (
          <div className="bl-table-wrap">
            <table className="bl-table">
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Method</th>
                  <th scope="col">Plan</th>
                  <th scope="col">Amount</th>
                  <th scope="col">Status</th>
                  <th scope="col">Details</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((payment) => {
                  const meta = PAYMENT_STATUS_META[payment.status] || { tone: "neutral", label: payment.status };
                  const planName = plans.find((plan) => plan.id === payment.plan)?.name || payment.plan;
                  return (
                    <tr key={payment._id}>
                      <td>{formatDate(payment.createdAt)}</td>
                      <td>{METHOD_LABEL[payment.method]}</td>
                      <td>
                        {planName}
                        {payment.months > 1 ? ` · ${payment.months} months` : ""}
                      </td>
                      <td className="bl-table__num">{formatAmount(payment)}</td>
                      <td>
                        <StatusPill size="sm" tone={meta.tone} label={meta.label} />
                      </td>
                      <td className="bl-table__detail">
                        {payment.stripeInvoiceUrl ? (
                          <a href={payment.stripeInvoiceUrl} target="_blank" rel="noopener noreferrer">
                            Invoice <ExternalLink aria-hidden="true" />
                          </a>
                        ) : (
                          [payment.reference && `ID ${payment.reference}`, payment.periodEnd && `until ${formatDate(payment.periodEnd)}`, payment.reviewNote]
                            .filter(Boolean)
                            .join(" · ") || "—"
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <ManualPaymentModal
        key={`${manual.method?.id || "none"}:${manual.plan}`}
        open={Boolean(manual.method)}
        organizationId={organizationId}
        method={manual.method}
        plans={plans}
        monthOptions={paymentOptions.monthOptions}
        initialPlan={manual.plan}
        onClose={() => setManual({ method: null, plan: "pro" })}
        onSubmitted={(data) => {
          setManual({ method: null, plan: "pro" });
          toast.success("Payment submitted", { description: data.message });
          load();
        }}
      />
    </div>
  );
}

export default Billing;
