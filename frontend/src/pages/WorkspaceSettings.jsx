import { useCallback, useEffect, useState } from "react";
import {
  ArrowRightLeft,
  Building2,
  Crown,
  Lock,
  LogOut,
  Mail,
  MoreHorizontal,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  Trash2,
  UserMinus,
  UserPlus,
  UsersRound,
} from "lucide-react";

import Avatar from "../components/design/Avatar";
import Button from "../components/design/Button";
import Card from "../components/design/Card";
import ConfirmDialog from "../components/design/ConfirmDialog";
import Dropdown, { DropdownItem, DropdownSeparator } from "../components/design/Dropdown";
import { Badge, EmptyState, Skeleton, StatusPill } from "../components/design/Feedback";
import { Input, Select } from "../components/design/Field";
import IconButton from "../components/design/IconButton";
import Modal from "../components/design/Modal";
import Tabs from "../components/design/Tabs";
import FormError from "../components/auth/FormError";
import { useToast } from "../context/ToastContext";
import { useWorkspace } from "../context/WorkspaceContext";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { apiRequest } from "../lib/api";
import "../components/account/account.css";

// ==========================================
// WORKSPACE SETTINGS (/workspace)
// ==========================================
//   PATCH  /organizations/:id                          name, type (owner)
//   DELETE /organizations/:id                          delete (owner)
//   GET    /organizations/:id/members                  any member
//   PATCH  /organizations/:id/members/:memberId        role (owner)
//   DELETE /organizations/:id/members/:memberId        remove (owner, admin)
//   POST   /organizations/:id/leave                    admin, member
//   POST   /organizations/:id/transfer-ownership       owner
//   GET    /organizations/:id/invitations              owner, admin
//   POST   /organizations/:id/invitations              owner, admin
//   POST   /organizations/:id/invitations/:inv/resend  owner, admin
//   DELETE /organizations/:id/invitations/:inv         owner, admin
// The server enforces every permission; the UI only hides what can't work.

const TYPES = [
  { value: "business", label: "Business" },
  { value: "developer", label: "Developer" },
  { value: "agency", label: "Agency" },
];

const ROLE_LABEL = { owner: "Owner", admin: "Admin", member: "Member" };
const ROLE_TONE = { owner: "accent", admin: "success", member: "neutral" };

const firstFieldError = (error) => error?.data?.errors?.[0]?.message || error?.message;

const formatDate = (value) =>
  value ? new Date(value).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "";

// ------------------------------------------
// GENERAL
// ------------------------------------------
function GeneralPanel({ workspace, refresh, toast }) {
  const isOwner = workspace.role === "owner";
  const [form, setForm] = useState({ name: workspace.name, type: workspace.type });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(null); // "delete" | "leave"
  const [working, setWorking] = useState(false);

  const save = async (event) => {
    event.preventDefault();
    if (form.name.trim().length < 2) {
      setError("Workspace name must contain at least 2 characters.");
      return;
    }
    try {
      setSaving(true);
      setError("");
      await apiRequest(`/organizations/${workspace._id}`, {
        method: "PATCH",
        body: { name: form.name.trim(), type: form.type },
      });
      await refresh();
      toast.success("Workspace updated");
    } catch (err) {
      setError(firstFieldError(err) || "Unable to update the workspace.");
    } finally {
      setSaving(false);
    }
  };

  const runConfirmed = async () => {
    try {
      setWorking(true);
      if (confirm === "delete") {
        await apiRequest(`/organizations/${workspace._id}`, { method: "DELETE" });
        toast.success("Workspace deleted", { description: `${workspace.name} was closed and its monitoring stopped.` });
      } else {
        await apiRequest(`/organizations/${workspace._id}/leave`, { method: "POST" });
        toast.success("You left the workspace", { description: workspace.name });
      }
      setConfirm(null);
      // Reload: the context opens another workspace or the setup page.
      await refresh();
    } catch (err) {
      toast.error(confirm === "delete" ? "Couldn't delete workspace" : "Couldn't leave workspace", {
        description: err.message,
      });
    } finally {
      setWorking(false);
    }
  };

  const unchanged = form.name.trim() === workspace.name && form.type === workspace.type;

  return (
    <>
      <Card title="Workspace details" subtitle={isOwner ? "Only you, the owner, can change these." : "Only the owner can change these."}>
        {isOwner ? (
          <form className="acct-form" onSubmit={save} noValidate>
            <div className="acct-form__row">
              <Input
                label="Workspace name"
                icon={Building2}
                value={form.name}
                maxLength={100}
                onChange={(event) => {
                  setForm((previous) => ({ ...previous, name: event.target.value }));
                  setError("");
                }}
                required
              />
              <Select
                label="Workspace type"
                value={form.type}
                onChange={(event) => setForm((previous) => ({ ...previous, type: event.target.value }))}
              >
                {TYPES.map((type) => (
                  <option key={type.value} value={type.value}>
                    {type.label}
                  </option>
                ))}
              </Select>
            </div>
            <FormError>{error}</FormError>
            <div className="acct-form__actions">
              <Button type="submit" icon={Save} loading={saving} disabled={unchanged}>
                Save changes
              </Button>
            </div>
          </form>
        ) : (
          <dl className="acct-facts">
            <div className="acct-fact">
              <dt>Name</dt>
              <dd>{workspace.name}</dd>
            </div>
            <div className="acct-fact">
              <dt>Type</dt>
              <dd>{TYPES.find((type) => type.value === workspace.type)?.label || workspace.type}</dd>
            </div>
            <div className="acct-fact">
              <dt>Your role</dt>
              <dd>
                <Badge tone={ROLE_TONE[workspace.role]}>{ROLE_LABEL[workspace.role]}</Badge>
              </dd>
            </div>
          </dl>
        )}
      </Card>

      {isOwner ? (
        <Card title="Delete workspace" subtitle="Close this workspace for everyone." className="acct-danger">
          <p className="acct-muted">
            Monitoring stops, members lose access and pending invitations are cancelled. Check history is kept.
          </p>
          <div className="acct-form__actions acct-form__actions--spaced">
            <Button variant="danger" icon={Trash2} onClick={() => setConfirm("delete")}>
              Delete workspace
            </Button>
          </div>
        </Card>
      ) : (
        <Card title="Leave workspace" subtitle="Stop being a member of this workspace." className="acct-danger">
          <p className="acct-muted">You'll lose access until someone invites you again.</p>
          <div className="acct-form__actions acct-form__actions--spaced">
            <Button variant="danger" icon={LogOut} onClick={() => setConfirm("leave")}>
              Leave workspace
            </Button>
          </div>
        </Card>
      )}

      <ConfirmDialog
        open={confirm !== null}
        onClose={() => !working && setConfirm(null)}
        onConfirm={runConfirmed}
        loading={working}
        title={confirm === "delete" ? `Delete ${workspace.name}?` : `Leave ${workspace.name}?`}
        description={
          confirm === "delete"
            ? "Everyone loses access and monitoring stops. This can't be undone from the app."
            : "You'll need a new invitation to come back."
        }
        confirmLabel={confirm === "delete" ? "Delete workspace" : "Leave workspace"}
        confirmPhrase={confirm === "delete" ? workspace.name : undefined}
      />
    </>
  );
}

// ------------------------------------------
// MEMBERS
// ------------------------------------------
function TransferModal({ open, member, workspace, onClose, onDone, toast }) {
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const close = () => {
    if (saving) return;
    setPassword("");
    setError("");
    onClose();
  };

  const submit = async () => {
    try {
      setSaving(true);
      setError("");
      const data = await apiRequest(`/organizations/${workspace._id}/transfer-ownership`, {
        method: "POST",
        body: { memberId: member.id, password },
      });
      toast.success("Ownership transferred", { description: data.message });
      setPassword("");
      onDone();
    } catch (err) {
      setError(firstFieldError(err) || "Unable to transfer ownership.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={close}
      dismissible={!saving}
      title="Transfer ownership"
      description={member ? `${member.user.name} becomes the owner of ${workspace.name}. You'll become an admin.` : ""}
      icon={Crown}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={close} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={submit} loading={saving} disabled={!password}>
            Transfer ownership
          </Button>
        </>
      }
    >
      <div className="acct-form">
        <Input
          label="Your password"
          type="password"
          icon={Lock}
          value={password}
          onChange={(event) => {
            setPassword(event.target.value);
            setError("");
          }}
          autoComplete="current-password"
          data-autofocus
        />
        <FormError>{error}</FormError>
      </div>
    </Modal>
  );
}

function MembersPanel({ workspace, refreshWorkspace, toast }) {
  const [data, setData] = useState(null);
  const [status, setStatus] = useState("loading");
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState(null);
  const [removing, setRemoving] = useState(null);
  const [transferring, setTransferring] = useState(null);

  const load = useCallback(async () => {
    try {
      const response = await apiRequest(`/organizations/${workspace._id}/members`);
      setData(response);
      setStatus("ready");
    } catch (err) {
      setLoadError(err.message);
      setStatus("error");
    }
  }, [workspace._id]);

  useEffect(() => {
    // Data fetch: state is only set after the network response arrives.
    // eslint-disable-next-line react/set-state-in-effect
    load();
  }, [load]);

  const changeRole = async (member, role) => {
    try {
      setBusy(member.id);
      const response = await apiRequest(`/organizations/${workspace._id}/members/${member.id}`, {
        method: "PATCH",
        body: { role },
      });
      toast.success("Role updated", { description: response.message });
      await load();
    } catch (err) {
      toast.error("Couldn't change role", { description: err.message });
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    try {
      setBusy(removing.id);
      const response = await apiRequest(`/organizations/${workspace._id}/members/${removing.id}`, {
        method: "DELETE",
      });
      toast.success("Member removed", { description: response.message });
      setRemoving(null);
      await load();
    } catch (err) {
      toast.error("Couldn't remove member", { description: err.message });
    } finally {
      setBusy(null);
    }
  };

  if (status === "loading") {
    return (
      <Card title="Members">
        <Skeleton rounded="md" style={{ height: 160 }} />
      </Card>
    );
  }

  if (status === "error") {
    return (
      <Card>
        <EmptyState
          icon={UsersRound}
          title="We couldn't load the team"
          description={loadError}
          action={
            <Button icon={RefreshCw} onClick={load}>
              Try again
            </Button>
          }
        />
      </Card>
    );
  }

  const myRole = data.currentRole;
  const canManage = (member) =>
    member.id !== data.currentMemberId &&
    member.role !== "owner" &&
    (myRole === "owner" || (myRole === "admin" && member.role === "member"));

  return (
    <Card
      title="Members"
      subtitle={`${data.members.length} ${data.members.length === 1 ? "person has" : "people have"} access to ${workspace.name}.`}
    >
      <ul className="team-list">
        {data.members.map((member) => (
          <li key={member.id} className="team-row">
            <Avatar name={member.user.name} size="md" />
            <span className="team-row__who">
              <span className="team-row__name">
                {member.user.name}
                {member.id === data.currentMemberId && " (you)"}
              </span>
              <span className="team-row__email">{member.user.email}</span>
            </span>
            <span className="team-row__meta">
              {!member.user.emailVerified && <StatusPill size="sm" tone="warning" label="Email not confirmed" />}
              <Badge tone={ROLE_TONE[member.role]}>{ROLE_LABEL[member.role]}</Badge>
              {canManage(member) && (
                <Dropdown
                  label={`Actions for ${member.user.name}`}
                  align="end"
                  trigger={(props) => (
                    <IconButton
                      icon={MoreHorizontal}
                      size="sm"
                      label={`Manage ${member.user.name}`}
                      disabled={busy === member.id}
                      {...props}
                    />
                  )}
                >
                  {({ close }) => (
                    <>
                      {myRole === "owner" && (
                        <>
                          <DropdownItem
                            icon={ShieldCheck}
                            onSelect={() => {
                              close();
                              changeRole(member, member.role === "admin" ? "member" : "admin");
                            }}
                          >
                            {member.role === "admin" ? "Make member" : "Make admin"}
                          </DropdownItem>
                          <DropdownItem
                            icon={ArrowRightLeft}
                            onSelect={() => {
                              close();
                              setTransferring(member);
                            }}
                          >
                            Transfer ownership
                          </DropdownItem>
                          <DropdownSeparator />
                        </>
                      )}
                      <DropdownItem
                        icon={UserMinus}
                        tone="danger"
                        onSelect={() => {
                          close();
                          setRemoving(member);
                        }}
                      >
                        Remove from workspace
                      </DropdownItem>
                    </>
                  )}
                </Dropdown>
              )}
            </span>
          </li>
        ))}
      </ul>

      <ConfirmDialog
        open={removing !== null}
        onClose={() => busy === null && setRemoving(null)}
        onConfirm={remove}
        loading={busy !== null && busy === removing?.id}
        title={`Remove ${removing?.user.name}?`}
        description="They lose access to this workspace immediately. You can invite them again later."
        confirmLabel="Remove member"
      />

      <TransferModal
        open={transferring !== null}
        member={transferring}
        workspace={workspace}
        toast={toast}
        onClose={() => setTransferring(null)}
        onDone={async () => {
          setTransferring(null);
          await Promise.all([load(), refreshWorkspace()]);
        }}
      />
    </Card>
  );
}

// ------------------------------------------
// INVITATIONS
// ------------------------------------------
function InvitationsPanel({ workspace, user, toast }) {
  const isOwner = workspace.role === "owner";
  const [invitations, setInvitations] = useState([]);
  const [status, setStatus] = useState("loading");
  const [form, setForm] = useState({ email: "", role: "member" });
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(null);

  const load = useCallback(async () => {
    try {
      const response = await apiRequest(`/organizations/${workspace._id}/invitations`);
      setInvitations(response.invitations);
      setStatus("ready");
    } catch (err) {
      setError(err.message);
      setStatus("error");
    }
  }, [workspace._id]);

  useEffect(() => {
    // Data fetch: state is only set after the network response arrives.
    // eslint-disable-next-line react/set-state-in-effect
    load();
  }, [load]);

  const send = async (event) => {
    event.preventDefault();
    if (!form.email.trim()) {
      setError("Enter the email address to invite.");
      return;
    }
    try {
      setSending(true);
      setError("");
      const response = await apiRequest(`/organizations/${workspace._id}/invitations`, {
        method: "POST",
        body: { email: form.email.trim(), role: form.role },
      });
      toast.success("Invitation sent", { description: response.message });
      setForm({ email: "", role: "member" });
      await load();
    } catch (err) {
      setError(firstFieldError(err) || "Unable to send the invitation.");
    } finally {
      setSending(false);
    }
  };

  const act = async (invitation, action) => {
    try {
      setBusy(invitation.id);
      const path = `/organizations/${workspace._id}/invitations/${invitation.id}`;
      const response =
        action === "resend"
          ? await apiRequest(`${path}/resend`, { method: "POST" })
          : await apiRequest(path, { method: "DELETE" });
      toast.success(action === "resend" ? "Invitation resent" : "Invitation revoked", {
        description: response.message,
      });
      await load();
    } catch (err) {
      toast.error(action === "resend" ? "Couldn't resend" : "Couldn't revoke", { description: err.message });
    } finally {
      setBusy(null);
    }
  };

  const unverified = user?.emailVerified === false;

  return (
    <>
      <Card title="Invite a teammate" subtitle="They'll get an email with a link to join this workspace.">
        {unverified ? (
          <p className="acct-muted">Confirm your email address before inviting teammates.</p>
        ) : (
          <form className="team-invite-form" onSubmit={send} noValidate>
            <Input
              label="Email address"
              type="email"
              icon={Mail}
              placeholder="teammate@example.com"
              value={form.email}
              onChange={(event) => {
                setForm((previous) => ({ ...previous, email: event.target.value }));
                setError("");
              }}
              autoComplete="off"
              required
            />
            <Select
              label="Role"
              value={form.role}
              onChange={(event) => setForm((previous) => ({ ...previous, role: event.target.value }))}
            >
              <option value="member">Member</option>
              {isOwner && <option value="admin">Admin</option>}
            </Select>
            <Button type="submit" icon={UserPlus} loading={sending}>
              Send invite
            </Button>
          </form>
        )}
        {error && status !== "error" && (
          <div className="acct-form__actions--spaced">
            <FormError>{error}</FormError>
          </div>
        )}
        <p className="acct-muted acct-form__actions--spaced">
          Members can view everything in the workspace. Admins can also invite and remove members.
          {isOwner ? "" : " Only the owner can invite admins."}
        </p>
      </Card>

      <Card title="Pending invitations" subtitle="Invitations expire after 7 days.">
        {status === "loading" && <Skeleton rounded="md" style={{ height: 96 }} />}
        {status === "error" && <FormError>{error}</FormError>}
        {status === "ready" && invitations.length === 0 && (
          <EmptyState compact icon={Send} title="No pending invitations" description="Invitations you send appear here until they're accepted." />
        )}
        {status === "ready" && invitations.length > 0 && (
          <ul className="team-list">
            {invitations.map((invitation) => {
              const manageable = isOwner || invitation.role === "member";
              return (
                <li key={invitation.id} className="team-row">
                  <Avatar name={invitation.email} size="md" />
                  <span className="team-row__who">
                    <span className="team-row__name">{invitation.email}</span>
                    <span className="team-row__email">
                      {invitation.status === "expired"
                        ? `Expired ${formatDate(invitation.expiresAt)}`
                        : `Sent ${formatDate(invitation.lastSentAt)}${invitation.invitedBy ? ` by ${invitation.invitedBy.name}` : ""}`}
                    </span>
                  </span>
                  <span className="team-row__meta">
                    {invitation.status === "expired" ? (
                      <StatusPill size="sm" tone="neutral" label="Expired" />
                    ) : (
                      <StatusPill size="sm" tone="info" label="Pending" />
                    )}
                    <Badge tone={ROLE_TONE[invitation.role]}>{ROLE_LABEL[invitation.role]}</Badge>
                    {manageable && (
                      <>
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={Send}
                          loading={busy === invitation.id}
                          onClick={() => act(invitation, "resend")}
                        >
                          Resend
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={Trash2}
                          disabled={busy === invitation.id}
                          onClick={() => act(invitation, "revoke")}
                        >
                          Revoke
                        </Button>
                      </>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </>
  );
}

// ------------------------------------------
// PAGE
// ------------------------------------------
function WorkspaceSettings() {
  useDocumentTitle("Workspace");
  const toast = useToast();
  const { user, activeWorkspace, refresh } = useWorkspace();
  const [tab, setTab] = useState("general");

  if (!activeWorkspace) return null;

  const canManage = activeWorkspace.role === "owner" || activeWorkspace.role === "admin";
  const tabs = [
    { id: "general", label: "General", icon: Building2 },
    { id: "members", label: "Members", icon: UsersRound },
    ...(canManage ? [{ id: "invitations", label: "Invitations", icon: Send }] : []),
  ];
  const current = tabs.some((item) => item.id === tab) ? tab : "general";

  return (
    <div className="acct-page">
      <Tabs items={tabs} value={current} onChange={setTab} label="Workspace sections" idPrefix="workspace" className="acct-tabs" />

      {/* key: switching workspace resets every panel's state */}
      <div
        key={activeWorkspace._id}
        className="acct-panel"
        role="tabpanel"
        id={`workspace-panel-${current}`}
        aria-labelledby={`workspace-tab-${current}`}
      >
        {current === "general" && (
          <GeneralPanel
            key={`${activeWorkspace.name}:${activeWorkspace.type}`}
            workspace={activeWorkspace}
            refresh={refresh}
            toast={toast}
          />
        )}
        {current === "members" && (
          <MembersPanel workspace={activeWorkspace} refreshWorkspace={refresh} toast={toast} />
        )}
        {current === "invitations" && <InvitationsPanel workspace={activeWorkspace} user={user} toast={toast} />}
      </div>
    </div>
  );
}

export default WorkspaceSettings;
