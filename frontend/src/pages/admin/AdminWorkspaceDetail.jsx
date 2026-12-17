import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Ban,
  CalendarPlus,
  ExternalLink,
  FileCheck2,
  Gift,
  Globe,
  Receipt,
  RotateCcw,
  ScrollText,
  Users,
} from "lucide-react";

import Button from "../../components/design/Button";
import Card from "../../components/design/Card";
import { EmptyState, StatusPill } from "../../components/design/Feedback";
import { Select } from "../../components/design/Field";
import ActionDialog from "../../components/admin/ActionDialog";
import AuditList from "../../components/admin/AuditList";
import { Cell, ErrorNote, Facts, PlanStatus, TableSkeleton, UserStatus, WorkspaceStatus } from "../../components/admin/adminUi";
import { PLAN_NAME, useAdminData } from "../../components/admin/adminMeta";
import { METHOD_LABEL, PAYMENT_STATUS_META, formatAmount } from "../../components/billing/billingMeta";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";
import { formatDate, formatDateTime, formatTimeAgo } from "../../lib/format";

// ==========================================
// ADMIN: WORKSPACE DETAILS (/admin/workspaces/:organizationId)
// ==========================================

const ROLE_LABEL = { owner: "Owner", admin: "Admin", member: "Member" };
const PROVIDER_LABEL = { trial: "Free trial", manual: "Bank transfer / EasyPaisa / given by admin", stripe: "Card (Stripe)" };
const PERIODS = [
  { id: "7d", label: "7 days", days: 7 },
  { id: "14d", label: "14 days", days: 14 },
  { id: "1m", label: "1 month", months: 1 },
  { id: "3m", label: "3 months", months: 3 },
  { id: "6m", label: "6 months", months: 6 },
  { id: "12m", label: "12 months", months: 12 },
];
const TRIAL_DAYS = [3, 7, 14, 30];

const websiteState = (website) => {
  if (website.verificationStatus !== "verified") return { tone: "warning", label: "Not verified" };
  if (!website.isMonitoringEnabled) return { tone: "neutral", label: "Paused" };
  if (website.confirmedStatus === "down") return { tone: "danger", label: "Down" };
  if (website.confirmedStatus === "up") return { tone: "success", label: "Up" };
  return { tone: "neutral", label: "Waiting" };
};

const formState = (form) => {
  if (!form.isMonitoringEnabled) return { tone: "neutral", label: "Paused" };
  if (form.confirmedStatus === "failed") return { tone: "danger", label: "Failing" };
  if (form.confirmedStatus === "working") return { tone: "success", label: "Working" };
  return { tone: "neutral", label: "Waiting" };
};

function AdminWorkspaceDetail() {
  const { organizationId } = useParams();
  const { data, error, reload } = useAdminData(`/admin/workspaces/${organizationId}`);
  const [actionId, setActionId] = useState(null);
  const [grant, setGrant] = useState({ plan: "pro", period: "1m" });
  const [trialDays, setTrialDays] = useState(7);

  const workspace = data?.workspace?._id === organizationId ? data.workspace : null;
  useDocumentTitle(workspace ? `${workspace.name} · Admin` : "Workspace · Admin");

  const back = (
    <Button as={Link} to="/admin/workspaces" variant="ghost" size="sm" icon={ArrowLeft}>
      All workspaces
    </Button>
  );

  if (!workspace) {
    return (
      <div className="adm-page">
        <div className="adm-toolbar">{back}</div>
        <ErrorNote message={error} onRetry={error?.includes("not found") ? undefined : reload} />
        {!error && <TableSkeleton rows={6} />}
      </div>
    );
  }

  const { subscription, access, usage } = data;
  const base = `/admin/workspaces/${workspace._id}`;
  const period = PERIODS.find((item) => item.id === grant.period);
  const isActive = workspace.status !== "deleted";
  const onTrial = subscription?.provider === "trial" || !subscription;
  const stripeActive =
    subscription?.provider === "stripe" && ["active", "trialing", "past_due"].includes(subscription.status) && !subscription.cancelAtPeriodEnd;

  const actions = {
    suspend: {
      id: "suspend",
      title: `Suspend ${workspace.name}?`,
      description:
        "Monitoring and alerts stop and members can't add websites or forms. Members can still sign in and see their data. Their plan is kept as it is.",
      confirmLabel: "Suspend workspace",
      tone: "danger",
      icon: Ban,
      path: `${base}/suspend`,
      reason: "required",
      reasonLabel: "Reason for suspending",
    },
    unsuspend: {
      id: "unsuspend",
      title: `Lift ${workspace.name}'s suspension?`,
      description: "Monitoring resumes within a minute, with the plan it had before.",
      confirmLabel: "Lift suspension",
      tone: "primary",
      icon: RotateCcw,
      path: `${base}/unsuspend`,
      reason: "optional",
    },
    trial: {
      id: "trial",
      title: "Extend the free trial",
      description: subscription?.trialEndsAt
        ? `The trial currently ends ${formatDate(subscription.trialEndsAt)}. Extra days are added after that date (or from today if it already ended).`
        : "Extra days are added from today.",
      confirmLabel: `Add ${trialDays} days`,
      tone: "primary",
      icon: CalendarPlus,
      path: `${base}/extend-trial`,
      reason: "optional",
      body: (reason) => ({ days: trialDays, ...(reason ? { reason } : {}) }),
      children: (
        <Select label="Extra days" value={trialDays} onChange={(event) => setTrialDays(Number(event.target.value))}>
          {TRIAL_DAYS.map((days) => (
            <option key={days} value={days}>
              {days} days
            </option>
          ))}
        </Select>
      ),
    },
    grant: {
      id: "grant",
      title: "Give a plan",
      description:
        "Activates a plan without a payment, e.g. for a partner or to correct a mistake. Time left on the same plan is kept; a different plan starts today.",
      confirmLabel: `Give ${PLAN_NAME[grant.plan]} for ${period.label}`,
      tone: "primary",
      icon: Gift,
      path: `${base}/grant-plan`,
      reason: "required",
      body: (reason) => ({
        plan: grant.plan,
        ...(period.months ? { months: period.months } : { days: period.days }),
        reason,
      }),
      children: (
        <div className="adm-dialog__row">
          <Select label="Plan" value={grant.plan} onChange={(event) => setGrant((previous) => ({ ...previous, plan: event.target.value }))}>
            {Object.entries(PLAN_NAME).map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </Select>
          <Select label="For" value={grant.period} onChange={(event) => setGrant((previous) => ({ ...previous, period: event.target.value }))}>
            {PERIODS.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </Select>
        </div>
      ),
    },
  };

  const planEnds = subscription?.provider === "trial" ? subscription.trialEndsAt : subscription?.currentPeriodEnd;

  return (
    <div className="adm-page">
      <div className="adm-toolbar">{back}</div>

      <Card padding="lg">
        <div className="adm-profile">
          <span className="adm-profile__icon" aria-hidden="true">
            <Globe />
          </span>
          <div className="adm-profile__text">
            <h2 className="adm-profile__name">
              {workspace.name}
              <WorkspaceStatus status={workspace.status} size="md" />
              {workspace.status !== "suspended" && <PlanStatus access={access} size="md" />}
            </h2>
            <p className="adm-profile__email">
              Owner:{" "}
              {workspace.owner ? (
                <Link className="adm-link" to={`/admin/users/${workspace.owner._id}`}>
                  {workspace.owner.name} ({workspace.owner.email})
                </Link>
              ) : (
                "—"
              )}
            </p>
          </div>

          {isActive && (
            <div className="adm-profile__actions">
              {workspace.status === "suspended" ? (
                <Button icon={RotateCcw} onClick={() => setActionId("unsuspend")}>
                  Lift suspension
                </Button>
              ) : (
                <>
                  {onTrial && (
                    <Button variant="secondary" icon={CalendarPlus} onClick={() => setActionId("trial")}>
                      Extend trial
                    </Button>
                  )}
                  {!stripeActive && (
                    <Button variant="secondary" icon={Gift} onClick={() => setActionId("grant")}>
                      Give plan
                    </Button>
                  )}
                  <Button variant="danger" icon={Ban} onClick={() => setActionId("suspend")}>
                    Suspend
                  </Button>
                </>
              )}
            </div>
          )}
        </div>

        {workspace.status === "suspended" && (
          <div className="adm-alert adm-alert--danger">
            <Ban aria-hidden="true" />
            <p>
              Suspended {formatDateTime(workspace.suspendedAt)}
              {workspace.suspendedBy ? ` by ${workspace.suspendedBy}` : ""}. Monitoring is paused.
              {workspace.suspendedReason && <> Reason: “{workspace.suspendedReason}”</>}
            </p>
          </div>
        )}
        {workspace.status === "deleted" && (
          <div className="adm-alert">
            <p>The owner deleted this workspace. Its records are kept but nothing runs.</p>
          </div>
        )}
        {stripeActive && (
          <div className="adm-alert">
            <p>This workspace pays by card. Change or cancel its plan in the Stripe dashboard.</p>
          </div>
        )}

        <Facts
          items={[
            ["Plan", subscription ? PLAN_NAME[subscription.plan] : "Trial starts on first visit to Billing"],
            ["Paid with", subscription ? PROVIDER_LABEL[subscription.provider] : "—"],
            [subscription?.provider === "trial" ? "Trial ends" : "Paid until", planEnds ? formatDate(planEnds) : "—"],
            ["Websites", `${usage.websites}${access.limits ? ` of ${access.limits.websites}` : ""}`],
            ["Contact forms", usage.forms],
            ["Created", formatDate(workspace.createdAt)],
          ]}
        />
      </Card>

      <Card title="Members" subtitle={`${data.members.length} member${data.members.length === 1 ? "" : "s"}`}>
        {data.members.length === 0 ? (
          <EmptyState compact icon={Users} title="No members" />
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th scope="col">Member</th>
                  <th scope="col">Role</th>
                  <th scope="col">Account</th>
                  <th scope="col">Joined</th>
                  <th scope="col">Last login</th>
                </tr>
              </thead>
              <tbody>
                {data.members.map((member) => (
                  <tr key={member._id}>
                    <td>
                      <Cell primary={member.user.name} secondary={member.user.email} to={`/admin/users/${member.user._id}`} />
                    </td>
                    <td>
                      {ROLE_LABEL[member.role]}
                      {member.status !== "active" && <span className="adm-muted"> ({member.status})</span>}
                    </td>
                    <td>
                      <UserStatus status={member.user.status} />
                    </td>
                    <td>{formatDate(member.joinedAt)}</td>
                    <td className="adm-muted">{member.user.lastLoginAt ? formatTimeAgo(member.user.lastLoginAt) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <div className="adm-grid adm-grid--2">
        <Card title="Websites" subtitle={`${data.websites.length} website${data.websites.length === 1 ? "" : "s"}`}>
          {data.websites.length === 0 ? (
            <EmptyState compact icon={Globe} title="No websites" />
          ) : (
            <ul className="adm-list">
              {data.websites.map((website) => {
                const state = websiteState(website);
                return (
                  <li key={website._id} className="adm-list__item">
                    <Cell
                      primary={website.name || website.url}
                      secondary={
                        <a className="adm-link adm-link--muted" href={website.url} target="_blank" rel="noreferrer noopener">
                          {website.url} <ExternalLink aria-hidden="true" />
                        </a>
                      }
                    />
                    <span className="adm-list__meta">
                      <StatusPill size="sm" tone={state.tone} label={state.label} />
                      <span className="adm-muted">{website.lastCheckedAt ? formatTimeAgo(website.lastCheckedAt) : "Not checked"}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card title="Contact forms" subtitle={`${data.forms.length} form${data.forms.length === 1 ? "" : "s"}`}>
          {data.forms.length === 0 ? (
            <EmptyState compact icon={FileCheck2} title="No contact forms" />
          ) : (
            <ul className="adm-list">
              {data.forms.map((form) => {
                const state = formState(form);
                return (
                  <li key={form._id} className="adm-list__item">
                    <Cell primary={form.name} secondary={form.lastError || form.formUrl} />
                    <span className="adm-list__meta">
                      <StatusPill size="sm" tone={state.tone} label={state.label} />
                      <span className="adm-muted">{form.lastCheckedAt ? formatTimeAgo(form.lastCheckedAt) : "Not tested"}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      <div className="adm-grid adm-grid--2">
        <Card
          title="Payments"
          actions={
            <Button as={Link} to="/admin/payments" variant="ghost" size="sm" icon={Receipt}>
              All payments
            </Button>
          }
        >
          {data.payments.length === 0 ? (
            <EmptyState compact icon={Receipt} title="No payments yet" />
          ) : (
            <ul className="adm-list">
              {data.payments.map((payment) => (
                <li key={payment._id} className="adm-list__item">
                  <Cell
                    primary={`${formatAmount(payment)} · ${PLAN_NAME[payment.plan]} · ${payment.months} mo`}
                    secondary={[METHOD_LABEL[payment.method], payment.reference, formatDate(payment.createdAt)].filter(Boolean).join(" · ")}
                  />
                  <StatusPill size="sm" tone={PAYMENT_STATUS_META[payment.status]?.tone} label={PAYMENT_STATUS_META[payment.status]?.label} />
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card
          title="Admin history"
          actions={
            <Button as={Link} to={`/admin/audit?targetId=${workspace._id}`} variant="ghost" size="sm" icon={ScrollText}>
              Full log
            </Button>
          }
        >
          <AuditList entries={data.audit} empty="No admin actions on this workspace yet." />
        </Card>
      </div>

      <ActionDialog action={actionId ? actions[actionId] : null} onClose={() => setActionId(null)} onDone={reload} />
    </div>
  );
}

export default AdminWorkspaceDetail;
