import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Lock, LogIn, Mail } from "lucide-react";

import AuthLayout from "../components/auth/AuthLayout";
import FormError from "../components/auth/FormError";
import PasswordToggle from "../components/auth/PasswordToggle";
import Button from "../components/design/Button";
import { Input } from "../components/design/Field";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { STORAGE_KEYS, apiRequest, clearSignedOutReason, readSignedOutReason } from "../lib/api";
import { safeNextPath } from "../lib/safeRedirect";
import "../components/auth/account-pages.css";

// ==========================================
// LOGIN PAGE
// ==========================================
// POST /auth/login → stores the JWT and user exactly as before, then opens
// the dashboard. The backend validates credentials and rate-limits attempts.

function Login() {
  useDocumentTitle("Log in");
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  // ?next= brings the user back (e.g. to an invitation); ?email= pre-fills.
  const nextPath = safeNextPath(searchParams.get("next"));
  const nextQuery = searchParams.get("next") ? `?next=${encodeURIComponent(nextPath)}` : "";

  const [formData, setFormData] = useState({ email: searchParams.get("email") || "", password: "" });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  // A suspended account is signed out with a reason to show here.
  const [error, setError] = useState(readSignedOutReason);

  // Show the reason once only.
  useEffect(() => {
    clearSignedOutReason();
  }, []);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setFormData((previous) => ({ ...previous, [name]: value }));
    setError("");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!formData.email.trim() || !formData.password) {
      setError("Please enter your email and password.");
      return;
    }

    try {
      setLoading(true);
      setError("");

      const data = await apiRequest("/auth/login", {
        method: "POST",
        auth: false,
        body: { email: formData.email.trim(), password: formData.password },
      });

      if (!data?.token || !data?.user) {
        throw new Error("Invalid response from the server.");
      }

      localStorage.setItem(STORAGE_KEYS.token, data.token);
      localStorage.setItem(STORAGE_KEYS.user, JSON.stringify(data.user));

      // LeadLeak admins land in the admin panel unless a link asked for
      // another page (they can still open the app from there).
      const destination = !searchParams.get("next") && data.user.isPlatformAdmin ? "/admin" : nextPath;
      navigate(destination, { replace: true });
    } catch (err) {
      setError(err.message || "Unable to connect to the server. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      icon={LogIn}
      title="Welcome back"
      description="Sign in to your LeadLeak account to manage your website monitoring."
      note="Your account credentials are securely verified by LeadLeak."
      footer={
        <p>
          Don't have an account? <Link to={`/register${nextQuery}`}>Create an account</Link>
        </p>
      }
    >
      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        <Input
          label="Email address"
          name="email"
          type="email"
          icon={Mail}
          placeholder="you@example.com"
          value={formData.email}
          onChange={handleChange}
          autoComplete="email"
          required
        />
        <Input
          label="Password"
          name="password"
          type={showPassword ? "text" : "password"}
          icon={Lock}
          placeholder="Enter your password"
          value={formData.password}
          onChange={handleChange}
          autoComplete="current-password"
          required
          trailing={<PasswordToggle visible={showPassword} onToggle={() => setShowPassword((value) => !value)} />}
        />

        <p className="auth-inline-link">
          <Link to="/forgot-password">Forgot password?</Link>
        </p>

        <FormError>{error}</FormError>

        <Button type="submit" size="lg" fullWidth loading={loading}>
          {loading ? "Signing in…" : "Sign in"}
        </Button>
      </form>
    </AuthLayout>
  );
}

export default Login;
