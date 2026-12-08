import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Loader2, LogIn, LogOut, UserPlus, UsersRound } from "lucide-react";

import AuthLayout from "../components/auth/AuthLayout";
import FormError from "../components/auth/FormError";
import Button from "../components/design/Button";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import {
  STORAGE_KEYS,
  apiRequest,
  clearSession,
  getStoredUser,
  getToken,
  storeSession,
} from "../lib/api";
import "../components/auth/account-pages.css";

// ==========================================
// ACCEPT INVITATION (/invite/:token)
// ==========================================
// GET  /invitations/:token          public preview
// POST /invitations/:token/accept   signed in as the invited address
// Signed-out visitors are sent to sign in or register (email pre-filled)
// and brought back here afterwards.

const roleLabel = (role) => (role === "admin" ? "Admin" : "Member");

function AcceptInvite() {
  useDocumentTitle("Workspace invitation");
  const { token } = useParams();
  const navigate = useNavigate();

  const [state, setState] = useState("loading"); // loading | ready | invalid
  const [invitation, setInvitation] = useState(null);
  const [error, setError] = useState("");
  const [accepting, setAccepting] = useState(false);

  const signedIn = Boolean(getToken());
  const storedUser = getStoredUser();
  const herePath = `/invite/${token}`;

  useEffect(() => {
    let cancelled = false;

    apiRequest(`/invitations/${encodeURIComponent(token)}`, { auth: false })
      .then((data) => {
        if (cancelled) return;
        setInvitation(data.invitation);
        setState("ready");
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err.message || "This invitation is invalid or has expired.");
        setState("invalid");
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  const emailMatches =
    signedIn && invitation && storedUser?.email?.toLowerCase() === invitation.email.toLowerCase();

  const handleAccept = async () => {
    try {
      setAccepting(true);
      setError("");
      const data = await apiRequest(`/invitations/${encodeURIComponent(token)}/accept`, {
        method: "POST",
      });
      if (data?.user) storeSession({ user: { ...storedUser, ...data.user } });
      // Open the joined workspace.
      localStorage.setItem(STORAGE_KEYS.activeOrganization, JSON.stringify({ _id: data.organizationId }));
      navigate("/dashboard", { replace: true });
    } catch (err) {
      if (err.status === 401) {
        navigate(`/login?next=${encodeURIComponent(herePath)}`, { replace: true });
        return;
      }
      setError(err.message || "Unable to accept the invitation.");
    } finally {
      setAccepting(false);
    }
  };

  const switchAccount = () => {
    clearSession();
    navigate(`/login?next=${encodeURIComponent(herePath)}&email=${encodeURIComponent(invitation.email)}`);
  };

  if (state === "loading") {
    return (
      <AuthLayout icon={UsersRound} title="Loading invitation" showAside={false}>
        <p className="auth-loading" aria-live="polite">
          <Loader2 className="ui-spin" aria-hidden="true" />
          Checking your invitation…
        </p>
      </AuthLayout>
    );
  }

  if (state === "invalid") {
    return (
      <AuthLayout icon={UsersRound} title="Invitation unavailable" showAside={false}>
        <div className="auth-result">
          <FormError>{error}</FormError>
          <p className="auth-muted">
            Invitations expire after 7 days and work once. Ask the person who invited you to send a new one.
          </p>
          <Button as={Link} to={signedIn ? "/dashboard" : "/"} variant="secondary">
            {signedIn ? "Go to dashboard" : "Back to home"}
          </Button>
        </div>
      </AuthLayout>
    );
  }

  const nextQuery = `next=${encodeURIComponent(herePath)}&email=${encodeURIComponent(invitation.email)}`;

  return (
    <AuthLayout
      icon={UsersRound}
      eyebrow="Workspace invitation"
      title={`Join ${invitation.organization.name}`}
      description={
        invitation.invitedBy
          ? `${invitation.invitedBy} invited you to monitor websites together on LeadLeak.`
          : "You've been invited to monitor websites together on LeadLeak."
      }
      showAside={false}
    >
      <div className="auth-result">
        <dl className="auth-invite">
          <div className="auth-invite__row">
            <dt>Workspace</dt>
            <dd>{invitation.organization.name}</dd>
          </div>
          <div className="auth-invite__row">
            <dt>Your role</dt>
            <dd>{roleLabel(invitation.role)}</dd>
          </div>
          <div className="auth-invite__row">
            <dt>Invited email</dt>
            <dd>{invitation.email}</dd>
          </div>
        </dl>

        <FormError>{error}</FormError>

        {emailMatches && (
          <Button size="lg" fullWidth icon={UsersRound} loading={accepting} onClick={handleAccept}>
            {accepting ? "Joining…" : `Join ${invitation.organization.name}`}
          </Button>
        )}

        {signedIn && !emailMatches && (
          <>
            <p className="auth-muted">
              You're signed in as <strong>{storedUser?.email || "another account"}</strong>. This invitation is for{" "}
              <strong>{invitation.email}</strong>.
            </p>
            <Button size="lg" fullWidth icon={LogOut} variant="secondary" onClick={switchAccount}>
              Sign in as {invitation.email}
            </Button>
          </>
        )}

        {!signedIn && (
          <div className="auth-result__actions">
            {invitation.accountExists ? (
              <Button as={Link} to={`/login?${nextQuery}`} icon={LogIn} size="lg">
                Sign in to accept
              </Button>
            ) : (
              <>
                <Button as={Link} to={`/register?${nextQuery}`} icon={UserPlus} size="lg">
                  Create account
                </Button>
                <Button as={Link} to={`/login?${nextQuery}`} icon={LogIn} size="lg" variant="secondary">
                  I have an account
                </Button>
              </>
            )}
          </div>
        )}
      </div>
    </AuthLayout>
  );
}

export default AcceptInvite;
