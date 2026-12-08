import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Lock, LockKeyhole, LogIn } from "lucide-react";

import AuthLayout from "../components/auth/AuthLayout";
import FormError from "../components/auth/FormError";
import FormSuccess from "../components/auth/FormSuccess";
import PasswordToggle from "../components/auth/PasswordToggle";
import Button from "../components/design/Button";
import { Input } from "../components/design/Field";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { apiRequest, clearSession } from "../lib/api";
import { stripTokenFromUrl } from "../lib/safeRedirect";

// ==========================================
// RESET PASSWORD (link from the email)
// ==========================================
// POST /auth/reset-password { token, password }. A successful reset ends
// every session, including this browser's, so the user signs in again.

function ResetPassword() {
  useDocumentTitle("Choose a new password");
  const [searchParams] = useSearchParams();
  // Read once; the token is then removed from the address bar.
  const [token] = useState(() => searchParams.get("token") || "");

  const [form, setForm] = useState({ password: "", confirmPassword: "" });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  useEffect(() => {
    stripTokenFromUrl();
  }, []);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((previous) => ({ ...previous, [name]: value }));
    setError("");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (form.password.length < 8) {
      setError("Password must contain at least 8 characters.");
      return;
    }
    if (form.password !== form.confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    try {
      setLoading(true);
      setError("");
      await apiRequest("/auth/reset-password", {
        method: "POST",
        auth: false,
        body: { token, password: form.password },
      });
      clearSession();
      setDone(true);
    } catch (err) {
      setError(err.data?.errors?.[0]?.message || err.message || "Unable to reset your password.");
    } finally {
      setLoading(false);
    }
  };

  if (!token) {
    return (
      <AuthLayout icon={LockKeyhole} title="Reset link missing" showAside={false}>
        <div className="auth-result">
          <FormError>This page needs the link from your reset email. Request a new one below.</FormError>
          <Button as={Link} to="/forgot-password" fullWidth>
            Request a new link
          </Button>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      icon={LockKeyhole}
      title={done ? "Password updated" : "Choose a new password"}
      description={done ? undefined : "Use at least 8 characters. You'll be signed out on all devices."}
      showAside={false}
    >
      {done ? (
        <div className="auth-result">
          <FormSuccess>Your password has been reset. Sign in with your new password.</FormSuccess>
          <Button as={Link} to="/login" icon={LogIn} size="lg" fullWidth>
            Sign in
          </Button>
        </div>
      ) : (
        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <Input
            label="New password"
            name="password"
            type={showPassword ? "text" : "password"}
            icon={Lock}
            placeholder="At least 8 characters"
            value={form.password}
            onChange={handleChange}
            autoComplete="new-password"
            required
            autoFocus
            trailing={<PasswordToggle visible={showPassword} onToggle={() => setShowPassword((value) => !value)} />}
          />
          <Input
            label="Confirm new password"
            name="confirmPassword"
            type={showPassword ? "text" : "password"}
            icon={Lock}
            placeholder="Repeat the password"
            value={form.confirmPassword}
            onChange={handleChange}
            autoComplete="new-password"
            required
          />

          {error && (
            <>
              <FormError>{error}</FormError>
              {/expired|invalid/i.test(error) && (
                <p className="auth-muted">
                  <Link to="/forgot-password">Request a new reset link</Link>
                </p>
              )}
            </>
          )}

          <Button type="submit" size="lg" fullWidth loading={loading}>
            {loading ? "Saving…" : "Set new password"}
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}

export default ResetPassword;
