import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Lock, Mail, UserPlus, UserRound } from "lucide-react";

import AuthLayout from "../components/auth/AuthLayout";
import FormError from "../components/auth/FormError";
import PasswordToggle from "../components/auth/PasswordToggle";
import Button from "../components/design/Button";
import { Input } from "../components/design/Field";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { STORAGE_KEYS, apiRequest } from "../lib/api";
import { safeNextPath } from "../lib/safeRedirect";

// ==========================================
// REGISTER PAGE
// ==========================================
// Same checks as before (all fields, ≥ 8 characters, passwords match),
// then POST /auth/register. The backend validates again.

function Register() {
  useDocumentTitle("Create your account");
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  // ?next= brings the user back (e.g. to an invitation); ?email= pre-fills.
  const nextPath = safeNextPath(searchParams.get("next"));
  const nextQuery = searchParams.get("next") ? `?next=${encodeURIComponent(nextPath)}` : "";

  const [formData, setFormData] = useState({
    name: "",
    email: searchParams.get("email") || "",
    password: "",
    confirmPassword: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleChange = (event) => {
    const { name, value } = event.target;
    setFormData((previous) => ({ ...previous, [name]: value }));
    setError("");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!formData.name.trim() || !formData.email.trim() || !formData.password || !formData.confirmPassword) {
      setError("Please complete all fields.");
      return;
    }

    if (formData.password.length < 8) {
      setError("Password must contain at least 8 characters.");
      return;
    }

    if (formData.password !== formData.confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    try {
      setLoading(true);
      setError("");

      const data = await apiRequest("/auth/register", {
        method: "POST",
        auth: false,
        body: {
          name: formData.name.trim(),
          email: formData.email.trim(),
          password: formData.password,
        },
      });

      if (!data?.token || !data?.user) {
        throw new Error("Invalid response from the server.");
      }

      localStorage.setItem(STORAGE_KEYS.token, data.token);
      localStorage.setItem(STORAGE_KEYS.user, JSON.stringify(data.user));

      navigate(nextPath, { replace: true });
    } catch (err) {
      // Show field-level server validation messages when present.
      const firstIssue = err.data?.errors?.[0]?.message;
      setError(firstIssue || err.message || "Unable to connect to the server. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const toggle = <PasswordToggle visible={showPassword} onToggle={() => setShowPassword((value) => !value)} label="passwords" />;

  return (
    <AuthLayout
      icon={UserPlus}
      title="Create your account"
      description="Start protecting your website and incoming leads with LeadLeak."
      note="Your account information is securely processed by LeadLeak."
      footer={
        <p>
          Already have an account? <Link to={`/login${nextQuery}`}>Sign in</Link>
        </p>
      }
    >
      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        <Input
          label="Full name"
          name="name"
          icon={UserRound}
          placeholder="Enter your full name"
          value={formData.name}
          onChange={handleChange}
          autoComplete="name"
          maxLength={100}
          required
        />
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
        <div className="auth-form__row">
          <Input
            label="Password"
            name="password"
            type={showPassword ? "text" : "password"}
            icon={Lock}
            placeholder="Minimum 8 characters"
            value={formData.password}
            onChange={handleChange}
            autoComplete="new-password"
            hint="Use at least 8 characters."
            required
            trailing={toggle}
          />
          <Input
            label="Confirm password"
            name="confirmPassword"
            type={showPassword ? "text" : "password"}
            icon={Lock}
            placeholder="Re-enter your password"
            value={formData.confirmPassword}
            onChange={handleChange}
            autoComplete="new-password"
            required
          />
        </div>

        <FormError>{error}</FormError>

        <Button type="submit" size="lg" fullWidth loading={loading}>
          {loading ? "Creating account…" : "Create account"}
        </Button>
      </form>
    </AuthLayout>
  );
}

export default Register;
