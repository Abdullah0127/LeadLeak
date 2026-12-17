import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, KeyRound, Lock, Mail, Save, Send, ShieldCheck, Trash2, UserRound, X } from "lucide-react";

import Button from "../components/design/Button";
import Card from "../components/design/Card";
import { Skeleton, StatusPill } from "../components/design/Feedback";
import { Input } from "../components/design/Field";
import Modal from "../components/design/Modal";
import Switch from "../components/design/Switch";
import Tabs from "../components/design/Tabs";
import FormError from "../components/auth/FormError";
import PasswordToggle from "../components/auth/PasswordToggle";
import { useToast } from "../context/ToastContext";
import { useWorkspace } from "../context/WorkspaceContext";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { apiRequest, clearSession, storeSession } from "../lib/api";
import "../components/account/account.css";

// ==========================================
// ACCOUNT SETTINGS (/settings)
// ==========================================
//   PATCH  /users/me            name
//   PATCH  /users/me/password   password (ends other sessions, returns token)
//   POST   /users/me/email      email change (confirmed via the new inbox)
//   DELETE /users/me/email      cancel a pending email change
//   DELETE /users/me            delete account (soft delete)
//   POST   /auth/resend-verification
//   GET    /organizations/:id/notifications   my alert emails for this workspace
//   PATCH  /organizations/:id/notifications

const TABS = [
  { id: "profile", label: "Profile", icon: UserRound },
  { id: "security", label: "Security", icon: ShieldCheck },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "account", label: "Account", icon: Mail },
];

const firstFieldError = (error) => error?.data?.errors?.[0]?.message || error?.message;

// ------------------------------------------
// PROFILE
// ------------------------------------------
function ProfilePanel({ user, updateUser, toast }) {
  const [name, setName] = useState(user?.name || "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [resending, setResending] = useState(false);

  const save = async (event) => {
    event.preventDefault();
    if (name.trim().length < 2) {
      setError("Name must contain at least 2 characters.");
      return;
    }
    try {
      setSaving(true);
      setError("");
      const data = await apiRequest("/users/me", { method: "PATCH", body: { name: name.trim() } });
      updateUser(data.user);
      toast.success("Profile updated");
    } catch (err) {
      setError(firstFieldError(err) || "Unable to update your profile.");
    } finally {
      setSaving(false);
    }
  };

  const resend = async () => {
    try {
      setResending(true);
      const data = await apiRequest("/auth/resend-verification", { method: "POST" });
      toast.success("Confirmation email sent", { description: data?.message });
    } catch (err) {
      toast.error("Couldn't send the email", { description: err.message });
    } finally {
      setResending(false);
    }
  };

  const verified = user?.emailVerified !== false;

  return (
    <Card title="Profile" subtitle="How you appear to your teammates.">
      <dl className="acct-facts">
        <div className="acct-fact">
          <dt>Email</dt>
          <dd>
            {user?.email}
            <StatusPill size="sm" tone={verified ? "success" : "warning"} label={verified ? "Confirmed" : "Not confirmed"} />
            {!verified && (
              <Button variant="ghost" size="sm" icon={Send} loading={resending} onClick={resend}>
                Resend confirmation
              </Button>
            )}
          </dd>
        </div>
      </dl>

      <form className="acct-form" onSubmit={save} noValidate>
        <Input
          label="Full name"
          name="name"
          icon={UserRound}
          value={name}
          maxLength={100}
          autoComplete="name"
          onChange={(event) => {
            setName(event.target.value);
            setError("");
          }}
          required
        />
        <FormError>{error}</FormError>
        <div className="acct-form__actions">
          <Button type="submit" icon={Save} loading={saving} disabled={name.trim() === user?.name}>
            Save changes
          </Button>
        </div>
      </form>
    </Card>
  );
}

// ------------------------------------------
// SECURITY (password)
// ------------------------------------------
function SecurityPanel({ updateUser, toast }) {
  const empty = { currentPassword: "", newPassword: "", confirmPassword: "" };
  const [form, setForm] = useState(empty);
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const change = (event) => {
    const { name, value } = event.target;
    setForm((previous) => ({ ...previous, [name]: value }));
    setError("");
  };

  const submit = async (event) => {
    event.preventDefault();
    if (!form.currentPassword) return setError("Please enter your current password.");
    if (form.newPassword.length < 8) return setError("New password must contain at least 8 characters.");
    if (form.newPassword !== form.confirmPassword) return setError("New passwords do not match.");

    try {
      setSaving(true);
      setError("");
      const data = await apiRequest("/users/me/password", {
        method: "PATCH",
        body: { currentPassword: form.currentPassword, newPassword: form.newPassword },
      });
      // This device keeps working with the fresh token; others are signed out.
      storeSession({ token: data.token });
      updateUser(data.user);
      setForm(empty);
      toast.success("Password changed", { description: "Other devices have been signed out." });
    } catch (err) {
      setError(firstFieldError(err) || "Unable to change your password.");
    } finally {
      setSaving(false);
    }
    return undefined;
  };

  const toggle = <PasswordToggle visible={show} onToggle={() => setShow((value) => !value)} label="passwords" />;

  return (
    <Card title="Change password" subtitle="Changing your password signs you out on every other device.">
      <form className="acct-form" onSubmit={submit} noValidate>
        <Input
          label="Current password"
          name="currentPassword"
          type={show ? "text" : "password"}
          icon={Lock}
          value={form.currentPassword}
          onChange={change}
          autoComplete="current-password"
          required
          trailing={toggle}
        />
        <div className="acct-form__row">
          <Input
            label="New password"
            name="newPassword"
            type={show ? "text" : "password"}
            icon={KeyRound}
            value={form.newPassword}
            onChange={change}
            autoComplete="new-password"
            hint="At least 8 characters."
            required
          />
          <Input
            label="Confirm new password"
            name="confirmPassword"
            type={show ? "text" : "password"}
            icon={KeyRound}
            value={form.confirmPassword}
            onChange={change}
            autoComplete="new-password"
            required
          />
        </div>
        <FormError>{error}</FormError>
        <div className="acct-form__actions">
          <Button type="submit" icon={ShieldCheck} loading={saving}>
            Update password
          </Button>
        </div>
      </form>
    </Card>
  );
}

// ------------------------------------------
// ACCOUNT (email change + delete)
// ------------------------------------------
function EmailChangeCard({ user, updateUser, toast }) {
  const [form, setForm] = useState({ newEmail: "", password: "" });
  const [saving, setSaving] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState("");

  const change = (event) => {
    const { name, value } = event.target;
    setForm((previous) => ({ ...previous, [name]: value }));
    setError("");
  };

  const submit = async (event) => {
    event.preventDefault();
    if (!form.newEmail.trim() || !form.password) {
      setError("Enter the new email address and your password.");
      return;
    }
    try {
      setSaving(true);
      setError("");
      const data = await apiRequest("/users/me/email", {
        method: "POST",
        body: { newEmail: form.newEmail.trim(), password: form.password },
      });
      updateUser(data.user);
      setForm({ newEmail: "", password: "" });
      toast.success("Check your new inbox", { description: data.message });
    } catch (err) {
      setError(firstFieldError(err) || "Unable to change your email.");
    } finally {
      setSaving(false);
    }
  };

  const cancel = async () => {
    try {
      setCancelling(true);
      const data = await apiRequest("/users/me/email", { method: "DELETE" });
      updateUser(data.user);
      toast.info("Email change cancelled");
    } catch (err) {
      toast.error("Couldn't cancel", { description: err.message });
    } finally {
      setCancelling(false);
    }
  };

  return (
    <Card title="Email address" subtitle="Used to sign in and to receive alerts.">
      <dl className="acct-facts">
        <div className="acct-fact">
          <dt>Current email</dt>
          <dd>{user?.email}</dd>
        </div>
        {user?.pendingEmail && (
          <div className="acct-fact">
            <dt>Waiting for</dt>
            <dd>
              {user.pendingEmail}
              <StatusPill size="sm" tone="info" label="Confirmation sent" />
              <Button variant="ghost" size="sm" icon={X} loading={cancelling} onClick={cancel}>
                Cancel change
              </Button>
            </dd>
          </div>
        )}
      </dl>

      <form className="acct-form" onSubmit={submit} noValidate>
        <div className="acct-form__row">
          <Input
            label="New email address"
            name="newEmail"
            type="email"
            icon={Mail}
            placeholder="you@example.com"
            value={form.newEmail}
            onChange={change}
            autoComplete="email"
            required
          />
          <Input
            label="Current password"
            name="password"
            type="password"
            icon={Lock}
            value={form.password}
            onChange={change}
            autoComplete="current-password"
            required
          />
        </div>
        <p className="acct-muted">We'll send a confirmation link to the new address. Your email changes once you open it.</p>
        <FormError>{error}</FormError>
        <div className="acct-form__actions">
          <Button type="submit" icon={Send} loading={saving}>
            Send confirmation link
          </Button>
        </div>
      </form>
    </Card>
  );
}

function DeleteAccountCard({ toast }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [phrase, setPhrase] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const [blocking, setBlocking] = useState([]);

  const close = () => {
    if (deleting) return;
    setOpen(false);
    setPassword("");
    setPhrase("");
    setError("");
    setBlocking([]);
  };

  const confirm = async () => {
    try {
      setDeleting(true);
      setError("");
      setBlocking([]);
      await apiRequest("/users/me", { method: "DELETE", body: { password } });
      clearSession();
      toast.success("Your account has been deleted");
      navigate("/", { replace: true });
    } catch (err) {
      if (err.data?.code === "OWNS_SHARED_WORKSPACES") setBlocking(err.data.workspaces || []);
      setError(firstFieldError(err) || "Unable to delete your account.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Card title="Delete account" subtitle="Permanently close your LeadLeak account." className="acct-danger">
      <p className="acct-muted">
        Workspaces you own on your own are closed and their monitoring stops. If you own a workspace with other
        members, transfer ownership first. This can't be undone.
      </p>
      <div className="acct-form__actions acct-form__actions--spaced">
        <Button variant="danger" icon={Trash2} onClick={() => setOpen(true)}>
          Delete account
        </Button>
      </div>

      <Modal
        open={open}
        onClose={close}
        dismissible={!deleting}
        title="Delete your account?"
        description="Your profile is anonymised and you're signed out everywhere."
        icon={Trash2}
        iconTone="danger"
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={close} disabled={deleting}>
              Cancel
            </Button>
            <Button
              variant="danger-solid"
              onClick={confirm}
              loading={deleting}
              disabled={!password || phrase.trim() !== "DELETE"}
            >
              Delete account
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
          <Input
            label={
              <>
                Type <strong className="ui-confirm__phrase">DELETE</strong> to confirm
              </>
            }
            value={phrase}
            onChange={(event) => setPhrase(event.target.value)}
            autoComplete="off"
            spellCheck={false}
          />
          {error && (
            <FormError>
              {error}
              {blocking.length > 0 && (
                <ul className="acct-blocked-list">
                  {blocking.map((name) => (
                    <li key={name}>{name}</li>
                  ))}
                </ul>
              )}
            </FormError>
          )}
        </div>
      </Modal>
    </Card>
  );
}

// ------------------------------------------
// NOTIFICATIONS (per workspace)
// ------------------------------------------
const NOTIFICATION_OPTIONS = [
  { key: "websiteDown", label: "Website down", description: "A website stopped responding (after two failed checks)." },
  { key: "websiteRecovered", label: "Website recovered", description: "A website that was down is back online." },
  { key: "sslExpiring", label: "SSL certificate expiring", description: "A certificate expires within 30 days." },
  { key: "formFailed", label: "Contact form not working", description: "A contact form failed two tests in a row." },
  { key: "formRecovered", label: "Contact form working again", description: "A failing contact form accepts messages again." },
];

function NotificationsPanel({ workspace, toast }) {
  const workspaceId = workspace?._id;
  const [state, setState] = useState({ status: "loading", values: null, error: "" });
  const [saving, setSaving] = useState("");

  useEffect(() => {
    if (!workspaceId) return undefined;
    const controller = new AbortController();
    setState({ status: "loading", values: null, error: "" });
    apiRequest(`/organizations/${workspaceId}/notifications`, { signal: controller.signal })
      .then((data) => setState({ status: "ready", values: data.notifications, error: "" }))
      .catch((error) => {
        if (error.name !== "AbortError") setState({ status: "error", values: null, error: error.message });
      });
    return () => controller.abort();
  }, [workspaceId]);

  const toggle = async (key, value) => {
    const previous = state.values;
    setState((current) => ({ ...current, values: { ...current.values, [key]: value } }));
    setSaving(key);
    try {
      const data = await apiRequest(`/organizations/${workspaceId}/notifications`, {
        method: "PATCH",
        body: { [key]: value },
      });
      setState((current) => ({ ...current, values: data.notifications }));
      toast.success("Notification settings saved");
    } catch (error) {
      setState((current) => ({ ...current, values: previous }));
      toast.error("Couldn't save notification settings", { description: error.message });
    } finally {
      setSaving("");
    }
  };

  if (!workspaceId) {
    return (
      <Card title="Email alerts">
        <p className="acct-muted">Create or join a workspace to choose its alert emails.</p>
      </Card>
    );
  }

  return (
    <Card
      title="Email alerts"
      subtitle={`Which alert emails you receive for ${workspace.name}. Other members choose their own.`}
    >
      {state.status === "loading" && <Skeleton rounded="md" className="acct-skeleton" />}
      {state.status === "error" && <FormError>{state.error}</FormError>}
      {state.status === "ready" && (
        <div className="acct-switches">
          {NOTIFICATION_OPTIONS.map((option) => (
            <Switch
              key={option.key}
              checked={Boolean(state.values?.[option.key])}
              onChange={(value) => toggle(option.key, value)}
              disabled={Boolean(saving)}
              label={option.label}
              description={option.description}
            />
          ))}
        </div>
      )}
    </Card>
  );
}

// ------------------------------------------
// PAGE
// ------------------------------------------
function Settings() {
  useDocumentTitle("Settings");
  const toast = useToast();
  const { user, updateUser, activeWorkspace } = useWorkspace();
  const [tab, setTab] = useState("profile");

  return (
    <div className="acct-page">
      <Tabs items={TABS} value={tab} onChange={setTab} label="Settings sections" idPrefix="settings" className="acct-tabs" />

      <div
        className="acct-panel"
        role="tabpanel"
        id={`settings-panel-${tab}`}
        aria-labelledby={`settings-tab-${tab}`}
      >
        {tab === "profile" && <ProfilePanel key={user?.name} user={user} updateUser={updateUser} toast={toast} />}
        {tab === "security" && <SecurityPanel updateUser={updateUser} toast={toast} />}
        {tab === "notifications" && <NotificationsPanel workspace={activeWorkspace} toast={toast} />}
        {tab === "account" && (
          <>
            <EmailChangeCard user={user} updateUser={updateUser} toast={toast} />
            <DeleteAccountCard toast={toast} />
          </>
        )}
      </div>
    </div>
  );
}

export default Settings;
