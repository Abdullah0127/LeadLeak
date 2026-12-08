import { useState } from "react";
import { MailWarning, Send } from "lucide-react";

import Button from "../design/Button";
import { useToast } from "../../context/ToastContext";
import { apiRequest } from "../../lib/api";
import "./account.css";

// ==========================================
// UNCONFIRMED EMAIL BANNER
// ==========================================
// Shown in the app shell while the signed-in address is unconfirmed.
// POST /auth/resend-verification (throttled to once a minute server-side).

function VerifyEmailBanner({ email }) {
  const toast = useToast();
  const [sending, setSending] = useState(false);

  const resend = async () => {
    try {
      setSending(true);
      const data = await apiRequest("/auth/resend-verification", { method: "POST" });
      toast.success("Confirmation email sent", { description: data?.message });
    } catch (error) {
      toast.error("Couldn't send the email", { description: error.message });
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="acct-banner" aria-label="Confirm your email address">
      <span className="acct-banner__icon" aria-hidden="true">
        <MailWarning />
      </span>
      <p className="acct-banner__text">
        <strong>Confirm your email address.</strong> We sent a link to {email}. Until you confirm it, you can't
        add websites or invite teammates, and alerts aren't emailed to you.
      </p>
      <Button variant="secondary" size="sm" icon={Send} loading={sending} onClick={resend}>
        Resend email
      </Button>
    </section>
  );
}

export default VerifyEmailBanner;
