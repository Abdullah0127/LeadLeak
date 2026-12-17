import { useCallback, useEffect, useState } from "react";
import { Check, Receipt, RefreshCw, X } from "lucide-react";

import Button from "../components/design/Button";
import Card from "../components/design/Card";
import ConfirmDialog from "../components/design/ConfirmDialog";
import Tabs from "../components/design/Tabs";
import { EmptyState, Skeleton, StatusPill } from "../components/design/Feedback";
import { Input } from "../components/design/Field";
import { METHOD_LABEL, PAYMENT_STATUS_META, formatAmount } from "../components/billing/billingMeta";
import { useToast } from "../context/ToastContext";
import { useWorkspace } from "../context/WorkspaceContext";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { apiRequest } from "../lib/api";
import { formatDateTime } from "../lib/format";
import NotFound from "./NotFound";
import "../components/billing/billing.css";

// ==========================================
// PAYMENT REVIEW (/admin/payments) — LeadLeak staff only
// ==========================================
//   GET  /billing/admin/payments?status=pending|approved|rejected
//   POST /billing/admin/payments/:id/approve | /reject
// Check the bank / EasyPaisa statement for the transaction ID and amount
// before approving. The full admin area comes in Phase 5.

const PLAN_NAME = { starter: "Starter", pro: "Pro", agency: "Agency" };

const TABS = [
  { id: "pending", label: "Waiting" },
  { id: "approved", label: "Approved" },
  { id: "rejected", label: "Rejected" },
];

function AdminPayments() {
  useDocumentTitle("Payment review");
  const { user } = useWorkspace();
  const toast = useToast();
  const [tab, setTab] = useState("pending");
  const [state, setState] = useState({ status: "loading", payments: [], error: "" });
  const [review, setReview] = useState(null); // { payment, action }
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await apiRequest(`/billing/admin/payments?status=${tab}&limit=50`);
      setState({ status: "ready", payments: data.payments || [], error: "" });
    } catch (error) {
      setState({ status: "error", payments: [], error: error.message });
    }
  }, [tab]);

  useEffect(() => {
    if (user?.isPlatformAdmin) load();
  }, [load, user?.isPlatformAdmin]);

  if (!user?.isPlatformAdmin) return <NotFound />;

  const confirm = async () => {
    setSaving(true);
    try {
      await apiRequest(`/billing/admin/payments/${review.payment._id}/${review.action}`, {
        method: "POST",
        body: note.trim() ? { note: note.trim() } : {},
      });
      toast.success(review.action === "approve" ? "Payment approved, plan activated" : "Payment rejected");
      setReview(null);
      setNote("");
      load();
    } catch (error) {
      toast.error("Couldn't save the review", { description: error.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bl-page">
      <Card
        title="Bank transfer and EasyPaisa payments"
        subtitle="Match the transaction ID and amount against your statement before approving."
        actions={<Button variant="ghost" size="sm" icon={RefreshCw} onClick={load} aria-label="Refresh" />}
      >
        <Tabs items={TABS} value={tab} onChange={setTab} label="Payment status" idPrefix="admin-payments" className="bl-tabs" />

        {state.status === "loading" && <Skeleton rounded="md" className="bl-skeleton" />}
        {state.status === "error" && <p className="ui-field__error">{state.error}</p>}
        {state.status === "ready" && state.payments.length === 0 && (
          <EmptyState compact icon={Receipt} title="Nothing here" description="No payments with this status." />
        )}

        {state.payments.length > 0 && (
          <ul className="bl-review">
            {state.payments.map((payment) => {
              const meta = PAYMENT_STATUS_META[payment.status];
              return (
                <li key={payment._id} className="bl-review__item">
                  <div className="bl-review__main">
                    <p className="bl-review__title">
                      {payment.organization?.name || "Workspace"} · {formatAmount(payment)}
                      <StatusPill size="sm" tone={meta.tone} label={meta.label} />
                    </p>
                    <dl className="bl-review__facts">
                      <div><dt>Method</dt><dd>{METHOD_LABEL[payment.method]}</dd></div>
                      <div><dt>Transaction ID</dt><dd className="bl-mono">{payment.reference}</dd></div>
                      <div><dt>Plan</dt><dd>{PLAN_NAME[payment.plan] || payment.plan} · {payment.months} month{payment.months > 1 ? "s" : ""}</dd></div>
                      <div><dt>Sender</dt><dd>{[payment.payerName, payment.payerAccount].filter(Boolean).join(" · ") || "—"}</dd></div>
                      <div><dt>Submitted</dt><dd>{formatDateTime(payment.createdAt)} by {payment.submittedBy?.email || "—"}</dd></div>
                      {payment.reviewedBy && (
                        <div><dt>Reviewed</dt><dd>{payment.reviewedBy.email}{payment.reviewNote ? ` · ${payment.reviewNote}` : ""}</dd></div>
                      )}
                    </dl>
                  </div>
                  {payment.status === "pending" && (
                    <div className="bl-review__actions">
                      <Button size="sm" icon={Check} onClick={() => setReview({ payment, action: "approve" })}>
                        Approve
                      </Button>
                      <Button size="sm" variant="danger" icon={X} onClick={() => setReview({ payment, action: "reject" })}>
                        Reject
                      </Button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <ConfirmDialog
        open={Boolean(review)}
        onClose={() => {
          setReview(null);
          setNote("");
        }}
        onConfirm={confirm}
        loading={saving}
        tone={review?.action === "approve" ? "primary" : "danger"}
        icon={review?.action === "approve" ? Check : X}
        title={review?.action === "approve" ? "Approve this payment?" : "Reject this payment?"}
        description={
          review
            ? `${review.payment.organization?.name}: ${formatAmount(review.payment)} via ${METHOD_LABEL[review.payment.method]}, ID ${review.payment.reference}.`
            : ""
        }
        confirmLabel={review?.action === "approve" ? "Approve and activate" : "Reject payment"}
        consequences={
          <Input
            label="Note to the customer"
            optional
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={500}
          />
        }
      />
    </div>
  );
}

export default AdminPayments;
