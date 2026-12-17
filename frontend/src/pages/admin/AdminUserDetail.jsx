import { useState } from "react";
import { Link, useOutletContext, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Ban,
  Building2,
  CircleCheck,
  KeyRound,
  MailCheck,
  Receipt,
  RotateCcw,
  ScrollText,
} from "lucide-react";

import Avatar from "../../components/design/Avatar";
import Button from "../../components/design/Button";
import Card from "../../components/design/Card";
import { EmptyState, StatusPill } from "../../components/design/Feedback";
import ActionDialog from "../../components/admin/ActionDialog";
import AuditList from "../../components/admin/AuditList";
import { Cell, ErrorNote, Facts, PlanStatus, TableSkeleton, UserStatus, WorkspaceStatus } from "../../components/admin/adminUi";
import { useAdminData } from "../../components/admin/adminMeta";
import { METHOD_LABEL, PAYMENT_STATUS_META, formatAmount } from "../../components/billing/billingMeta";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";
import { formatDate, formatDateTime, formatTimeAgo } from "../../lib/format";

// ==========================================
// ADMIN: USER DETAILS (/admin/users/:userId)
// ==========================================

const ROLE_LABEL = { owner: "Owner", admin: "Admin", member: "Member" };

function AdminUserDetail() {
  const { userId } = useParams();
  const { admin } = useOutletContext();
  const { data, error, reload } = useAdminData(`/admin/users/${userId}`);
  const [actionId, setAction] = useState(null);

  const user = data?.user?._id === userId ? data.user : null;
  useDocumentTitle(user ? `${user.name} · Admin` : "User · Admin");

  const back = (
    <Button as={Link} to="/admin/users" variant="ghost" size="sm" icon={ArrowLeft}>
      All users
    </Button>
  );

  if (!user) {
    return (
      <div className="adm-page">
        <div className="adm-toolbar">{back}</div>
        <ErrorNote message={error} onRetry={error?.includes("not found") ? undefined : reload} />
        {!error && <TableSkeleton rows={6} />}
      </div>
    );
  }

  const isSelf = admin?._id === user._id || admin?.id === user._id;
  const canAct = user.status !== "deleted";
  const base = `/admin/users/${user._id}`;

  const actions = {
    suspend: {
      id: "suspend",
      title: `Suspend ${user.name}?`,
      description: `${user.email} will be signed out everywhere and can't sign in until you lift the suspension. Their workspaces keep running for other members.`,
      confirmLabel: "Suspend account",
      tone: "danger",
      icon: Ban,
      path: `${base}/suspend`,
      reason: "required",
      reasonLabel: "Reason for suspending",
    },
    unsuspend: {
      id: "unsuspend",
      title: `Lift ${user.name}'s suspension?`,
      description: "They will be able to sign in again straight away.",
      confirmLabel: "Lift suspension",
      tone: "primary",
      icon: RotateCcw,
      path: `${base}/unsuspend`,
      reason: "optional",
    },
    verify: {
      id: "verify",
      title: "Confirm this email address?",
      description: `Mark ${user.email} as confirmed without the user clicking the link. Only do this when you know the address belongs to them.`,
      confirmLabel: "Mark as confirmed",
      tone: "primary",
      icon: MailCheck,
      path: `${base}/verify-email`,
      reason: "none",
    },
    reset: {
      id: "reset",
      title: "Send a password reset link?",
      description: `${user.email} will get an email with a link to choose a new password. The link works once and expires in 1 hour. Their current password keeps working until they change it.`,
      confirmLabel: "Send link",
      tone: "primary",
      icon: KeyRound,
      path: `${base}/password-reset`,
      reason: "none",
    },
  };

  return (
    <div className="adm-page">
      <div className="adm-toolbar">{back}</div>

      <Card padding="lg">
        <div className="adm-profile">
          <Avatar name={user.name} size="lg" />
          <div className="adm-profile__text">
            <h2 className="adm-profile__name">
              {user.name}
              <UserStatus status={user.status} size="md" />
              {user.isPlatformAdmin && <StatusPill tone="info" label="Platform admin" />}
              {isSelf && <StatusPill tone="neutral" label="You" />}
            </h2>
            <p className="adm-profile__email">{user.email}</p>
          </div>

          {canAct && !isSelf && (
            <div className="adm-profile__actions">
              {user.status === "suspended" ? (
                <Button icon={RotateCcw} onClick={() => setAction("unsuspend")}>
                  Lift suspension
                </Button>
              ) : (
                <>
                  {!user.emailVerified && (
                    <Button variant="secondary" icon={MailCheck} onClick={() => setAction("verify")}>
                      Confirm email
                    </Button>
                  )}
                  <Button variant="secondary" icon={KeyRound} onClick={() => setAction("reset")}>
                    Send reset link
                  </Button>
                  {!user.isPlatformAdmin && (
                    <Button variant="danger" icon={Ban} onClick={() => setAction("suspend")}>
                      Suspend
                    </Button>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        {user.status === "suspended" && (
          <div className="adm-alert adm-alert--danger">
            <Ban aria-hidden="true" />
            <p>
              Suspended {formatDateTime(user.suspendedAt)}
              {user.suspendedBy ? ` by ${user.suspendedBy}` : ""}.
              {user.suspendedReason && <> Reason: “{user.suspendedReason}”</>}
            </p>
          </div>
        )}

        <Facts
          items={[
            ["Signed up", formatDate(user.createdAt)],
            ["Last login", user.lastLoginAt ? `${formatTimeAgo(user.lastLoginAt)} (${formatDateTime(user.lastLoginAt)})` : "Never (since tracking started)"],
            [
              "Email",
              user.emailVerified ? (
                <span key="ok" className="adm-inline-ok">
                  <CircleCheck aria-hidden="true" /> Confirmed
                </span>
              ) : (
                "Not confirmed yet"
              ),
            ],
            user.pendingEmail && ["Changing email to", user.pendingEmail],
            ["User ID", <code key="id" className="adm-code">{user._id}</code>],
          ]}
        />
      </Card>

      <Card title="Workspaces" subtitle={`${data.workspaces.length} workspace${data.workspaces.length === 1 ? "" : "s"}`}>
        {data.workspaces.length === 0 ? (
          <EmptyState compact icon={Building2} title="Not in any workspace" description="The user hasn't created or joined a workspace yet." />
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th scope="col">Workspace</th>
                  <th scope="col">Role</th>
                  <th scope="col">Plan</th>
                  <th scope="col">Websites</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {data.workspaces.map((workspace) => (
                  <tr key={workspace._id}>
                    <td>
                      <Cell primary={workspace.name} secondary={`Created ${formatDate(workspace.createdAt)}`} to={`/admin/workspaces/${workspace._id}`} />
                    </td>
                    <td>
                      {ROLE_LABEL[workspace.role]}
                      {workspace.membershipStatus !== "active" && <span className="adm-muted"> ({workspace.membershipStatus})</span>}
                    </td>
                    <td>
                      <PlanStatus access={{ state: workspace.accessState, plan: workspace.plan }} />
                    </td>
                    <td className="adm-num">{workspace.websites}</td>
                    <td>
                      <WorkspaceStatus status={workspace.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <div className="adm-grid adm-grid--2">
        <Card title="Payments submitted">
          {data.payments.length === 0 ? (
            <EmptyState compact icon={Receipt} title="No payments" />
          ) : (
            <ul className="adm-list">
              {data.payments.map((payment) => (
                <li key={payment._id} className="adm-list__item">
                  <Cell
                    primary={`${formatAmount(payment)} · ${METHOD_LABEL[payment.method]}`}
                    secondary={`${payment.organization?.name || "Workspace"} · ${formatDate(payment.createdAt)}`}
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
            <Button as={Link} to={`/admin/audit?targetId=${user._id}`} variant="ghost" size="sm" icon={ScrollText}>
              Full log
            </Button>
          }
        >
          <AuditList entries={data.audit} empty="No admin actions on this account yet." />
        </Card>
      </div>

      <ActionDialog action={actionId ? actions[actionId] : null} onClose={() => setAction(null)} onDone={reload} />
    </div>
  );
}

export default AdminUserDetail;
