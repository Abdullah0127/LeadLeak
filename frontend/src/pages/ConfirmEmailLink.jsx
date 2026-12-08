import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Loader2, LayoutDashboard, LogIn, MailCheck } from "lucide-react";

import AuthLayout from "../components/auth/AuthLayout";
import FormError from "../components/auth/FormError";
import FormSuccess from "../components/auth/FormSuccess";
import Button from "../components/design/Button";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { apiRequest, getStoredUser, getToken, storeSession } from "../lib/api";
import { stripTokenFromUrl } from "../lib/safeRedirect";

// ==========================================
// EMAIL LINK CONFIRMATION
// ==========================================
// Shared by /verify-email (POST /auth/verify-email) and /confirm-email
// (POST /auth/confirm-email-change). Works signed in or out: the link
// itself is the proof.

const MODES = {
  verify: {
    endpoint: "/auth/verify-email",
    pageTitle: "Confirm email",
    loading: "Confirming your email address…",
    success: "Your email address is confirmed. Thanks!",
  },
  change: {
    endpoint: "/auth/confirm-email-change",
    pageTitle: "Confirm new email",
    loading: "Updating your email address…",
    success: "Your email address has been updated.",
  },
};

function ConfirmEmailLink({ mode = "verify" }) {
  const config = MODES[mode];
  useDocumentTitle(config.pageTitle);
  const [searchParams] = useSearchParams();
  const [token] = useState(() => searchParams.get("token") || "");
  const [state, setState] = useState(token ? "loading" : "error");
  const [message, setMessage] = useState(token ? "" : "This page needs the link from your email.");
  const started = useRef(false);
  const signedIn = Boolean(getToken());

  useEffect(() => {
    stripTokenFromUrl();
    // Guard against React StrictMode running the effect twice: the token
    // works only once.
    if (!token || started.current) return;
    started.current = true;

    apiRequest(config.endpoint, { method: "POST", auth: false, body: { token } })
      .then((data) => {
        // Keep the stored user in step when this browser is signed in as them.
        const stored = getStoredUser();
        if (signedIn && data?.user && String(stored?.id || stored?._id) === String(data.user.id)) {
          storeSession({ user: { ...stored, ...data.user } });
        }
        setMessage(data?.message || config.success);
        setState("success");
      })
      .catch((error) => {
        setMessage(error.message || "This link is invalid or has expired.");
        setState("error");
      });
  }, [token, config, signedIn]);

  return (
    <AuthLayout
      icon={MailCheck}
      title={state === "success" ? "All set" : state === "error" ? "We couldn't use this link" : "One moment"}
      showAside={false}
    >
      <div className="auth-result" aria-live="polite">
        {state === "loading" && (
          <p className="auth-loading">
            <Loader2 className="ui-spin" aria-hidden="true" />
            {config.loading}
          </p>
        )}

        {state === "success" && <FormSuccess>{message}</FormSuccess>}

        {state === "error" && (
          <>
            <FormError>{message}</FormError>
            <p className="auth-muted">
              {mode === "verify"
                ? "Links expire after 24 hours and work once. Sign in to request a new confirmation email."
                : "Links expire after 24 hours and work once. You can start the change again from your account settings."}
            </p>
          </>
        )}

        {state !== "loading" && (
          <div className="auth-result__actions">
            {signedIn ? (
              <Button as={Link} to={mode === "change" ? "/settings" : "/dashboard"} icon={LayoutDashboard}>
                {mode === "change" ? "Account settings" : "Go to dashboard"}
              </Button>
            ) : (
              <Button as={Link} to="/login" icon={LogIn}>
                Sign in
              </Button>
            )}
          </div>
        )}
      </div>
    </AuthLayout>
  );
}

export default ConfirmEmailLink;
