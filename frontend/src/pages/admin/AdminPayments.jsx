import { useState } from "react";
import { Link } from "react-router-dom";
import { Check, ExternalLink, Receipt, X } from "lucide-react";

import Button from "../../components/design/Button";
import Card from "../../components/design/Card";
import { EmptyState, StatusPill } from "../../components/design/Feedback";
import ActionDialog from "../../components/admin/ActionDialog";
import { ErrorNote, FilterChips, Pagination, SearchField, TableSkeleton } from "../../components/admin/adminUi";
import { PLAN_NAME, useAdminData, useQueryState } from "../../components/admin/adminMeta";
import { METHOD_LABEL, PAYMENT_STATUS_META, formatAmount } from "../../components/billing/billingMeta";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";
import { formatDate, formatDateTime, formatTimeAgo } from "../../lib/format";

// ==========================================
// ADMIN: PAYMENTS (/admin/payments)
// ==========================================
// Bank transfer / EasyPaisa review queue plus the history of every payment.
// Match the transaction ID and amount against the bank or EasyPaisa
// statement before approving. Approval activates the plan straight away.

const STATUS_FILTERS = [
  { id: "pending", label: "Waiting for review" },
  { id: "approved", label: "Approved" },
  { id: "rejected", label: "Rejected" },
  { id: "paid", label: "Card paid" },
  { id: "all", label: "All" },
];

const METHOD_FILTERS = [
  { id: "", label: "Any method" },
  { id: "bank_transfer", label: "Bank transfer" },
  { id: "easypaisa", label: "EasyPaisa" },
  { id: "stripe", label: "Card" },
];

function AdminPayments() {
  useDocumentTitle("Payments · Admin");
  const [params, update] = useQueryState();
  const status = params.get("status") || "pending";
  const method = params.get("method") || "";
  const q = params.get("q") || "";
  const page = Number(params.get("page")) || 1;
  const [review, setReview] = useState(null); // { payment, decision }

  const query = new URLSearchParams({ page: String(page), limit: "20" });
  if (status !== "all") query.set("status", status);
  if (method) query.set("method", method);
  if (q) query.set("q", q);
  const { data, error, loading, reload } = useAdminData(`/admin/payments?${query}`);

  const statusOptions = STATUS_FILTERS.map((option) =>
    option.id === "pending" && data ? { ...option, count: data.pending } : option,
  );

  const action = review && {
    id: `${review.decision}:${review.payment._id}`,
    title: review.decision === "approve" ? "Approve this payment?" : "Reject this payment?",
    description: `${review.payment.organization?.name || "Workspace"}: ${formatAmount(review.payment)} via ${METHOD_LABEL[review.payment.method]}, transaction ID ${review.payment.reference}.${
      review.decision === "approve"
        ? ` The ${PLAN_NAME[review.payment.plan]} plan is activated for ${review.payment.months} month${review.payment.months > 1 ? "s" : ""}.`
        : " The customer is told it couldn't be confirmed."
    }`,
    confirmLabel: review.decision === "approve" ? "Approve and activate" : "Reject payment",
    tone: review.decision === "approve" ? "primary" : "danger",
    icon: review.decision === "approve" ? Check : X,
    path: `/admin/payments/${review.payment._id}/${review.decision}`,
    reason: "optional",
    reasonLabel: "Note to the customer",
    body: (note) => (note ? { note } : {}),
  };

  return (
    <div className="adm-page">
      <Card subtitle="Match the transaction ID and amount against your bank or EasyPaisa statement before approving.">
        <div className="adm-toolbar">
          <FilterChips options={statusOptions} value={status} onChange={(value) => update({ status: value === "pending" ? "" : value })} label="Payment status" />
          <FilterChips options={METHOD_FILTERS} value={method} onChange={(value) => update({ method: value })} label="Payment method" />
          <SearchField value={q} onChange={(value) => update({ q: value })} placeholder="Transaction ID" label="Search by transaction ID" />
        </div>

        <ErrorNote message={error} onRetry={reload} />
        {!data && !error && <TableSkeleton rows={4} />}

        {data && data.items.length === 0 && (
          <EmptyState
            compact
            icon={Receipt}
            title={status === "pending" ? "All caught up" : "No payments"}
            description={status === "pending" ? "No payments are waiting for review." : "No payments match these filters."}
          />
        )}

        {data && data.items.length > 0 && (
          <ul className={loading ? "adm-payments is-loading" : "adm-payments"}>
            {data.items.map((payment) => {
              const meta = PAYMENT_STATUS_META[payment.status];
              return (
                <li key={payment._id} className="adm-payment">
                  <div className="adm-payment__main">
                    <p className="adm-payment__title">
                      <span className="adm-payment__amount">{formatAmount(payment)}</span>
                      {payment.organization?._id ? (
                        <Link className="adm-link" to={`/admin/workspaces/${payment.organization._id}`}>
                          {payment.organization.name}
                        </Link>
                      ) : (
                        <span>Workspace</span>
                      )}
                      <StatusPill size="sm" tone={meta?.tone} label={meta?.label} />
                    </p>
                    <dl className="adm-payment__facts">
                      <div>
                        <dt>Method</dt>
                        <dd>{METHOD_LABEL[payment.method]}</dd>
                      </div>
                      {payment.reference && (
                        <div>
                          <dt>Transaction ID</dt>
                          <dd className="adm-code">{payment.reference}</dd>
                        </div>
                      )}
                      <div>
                        <dt>Plan</dt>
                        <dd>
                          {PLAN_NAME[payment.plan]} · {payment.months} month{payment.months > 1 ? "s" : ""}
                        </dd>
                      </div>
                      {(payment.payerName || payment.payerAccount) && (
                        <div>
                          <dt>Sender</dt>
                          <dd>{[payment.payerName, payment.payerAccount].filter(Boolean).join(" · ")}</dd>
                        </div>
                      )}
                      <div>
                        <dt>Submitted</dt>
                        <dd title={formatDateTime(payment.createdAt)}>
                          {formatTimeAgo(payment.createdAt)}
                          {payment.submittedBy && (
                            <>
                              {" by "}
                              <Link className="adm-link" to={`/admin/users/${payment.submittedBy._id}`}>
                                {payment.submittedBy.email}
                              </Link>
                            </>
                          )}
                        </dd>
                      </div>
                      {payment.note && (
                        <div>
                          <dt>Customer note</dt>
                          <dd>{payment.note}</dd>
                        </div>
                      )}
                      {payment.reviewedBy && (
                        <div>
                          <dt>Reviewed</dt>
                          <dd>
                            {payment.reviewedBy.email}, {formatDate(payment.reviewedAt)}
                            {payment.reviewNote ? ` · “${payment.reviewNote}”` : ""}
                          </dd>
                        </div>
                      )}
                      {payment.periodEnd && (
                        <div>
                          <dt>Covers</dt>
                          <dd>
                            {formatDate(payment.periodStart)} – {formatDate(payment.periodEnd)}
                          </dd>
                        </div>
                      )}
                      {payment.stripeInvoiceUrl && (
                        <div>
                          <dt>Invoice</dt>
                          <dd>
                            <a className="adm-link" href={payment.stripeInvoiceUrl} target="_blank" rel="noreferrer noopener">
                              Open <ExternalLink aria-hidden="true" className="adm-icon-inline" />
                            </a>
                          </dd>
                        </div>
                      )}
                    </dl>
                  </div>
                  {payment.status === "pending" && (
                    <div className="adm-payment__actions">
                      <Button size="sm" icon={Check} onClick={() => setReview({ payment, decision: "approve" })}>
                        Approve
                      </Button>
                      <Button size="sm" variant="danger" icon={X} onClick={() => setReview({ payment, decision: "reject" })}>
                        Reject
                      </Button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {data && (
          <Pagination page={data.page} totalPages={data.totalPages} total={data.total} noun="payments" onChange={(next) => update({ page: next })} />
        )}
      </Card>

      <ActionDialog action={action} onClose={() => setReview(null)} onDone={reload} />
    </div>
  );
}

export default AdminPayments;
