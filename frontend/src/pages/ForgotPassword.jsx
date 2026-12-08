import { useState } from "react";
import { Link } from "react-router-dom";
import { KeyRound, Mail } from "lucide-react";

import AuthLayout from "../components/auth/AuthLayout";
import FormError from "../components/auth/FormError";
import FormSuccess from "../components/auth/FormSuccess";
import Button from "../components/design/Button";
import { Input } from "../components/design/Field";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { apiRequest } from "../lib/api";

// ==========================================
// FORGOT PASSWORD
// ==========================================
// POST /auth/forgot-password. The server answers the same way whether or
// not the address has an account, and so does this page.

function ForgotPassword() {
  useDocumentTitle("Forgot password");

  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState("");

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!email.trim()) {
      setError("Please enter your email address.");
      return;
    }

    try {
      setLoading(true);
      setError("");
      const data = await apiRequest("/auth/forgot-password", {
        method: "POST",
        auth: false,
        body: { email: email.trim() },
      });
      setSent(data?.message || "If an account exists for that email, we've sent a reset link.");
    } catch (err) {
      setError(err.data?.errors?.[0]?.message || err.message || "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      icon={KeyRound}
      title="Forgot your password?"
      description="Enter the email address you use for LeadLeak and we'll send you a link to choose a new password."
      showAside={false}
      footer={
        <p>
          Remembered it? <Link to="/login">Back to sign in</Link>
        </p>
      }
    >
      {sent ? (
        <div className="auth-result">
          <FormSuccess>{sent}</FormSuccess>
          <p className="auth-muted">
            The link expires in 1 hour. Check your spam folder if it doesn't arrive within a few minutes.
          </p>
          <Button variant="secondary" fullWidth onClick={() => setSent("")}>
            Use a different email
          </Button>
        </div>
      ) : (
        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <Input
            label="Email address"
            name="email"
            type="email"
            icon={Mail}
            placeholder="you@example.com"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              setError("");
            }}
            autoComplete="email"
            required
            autoFocus
          />

          <FormError>{error}</FormError>

          <Button type="submit" size="lg" fullWidth loading={loading}>
            {loading ? "Sending…" : "Send reset link"}
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}

export default ForgotPassword;
