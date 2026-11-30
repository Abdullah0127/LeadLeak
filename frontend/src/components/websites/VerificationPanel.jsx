import { useEffect, useRef, useState } from "react";
import { Check, Copy, KeyRound, ShieldCheck } from "lucide-react";

import Button from "../design/Button";
import "./websites.css";

// ==========================================
// VERIFICATION PANEL
// ==========================================
// Ownership verification for an unverified website:
//   1. POST /verification/:id/start → meta tag
//   2. user adds the tag to their homepage <head>
//   3. POST /verification/:id/verify
// Shown inside the website card.

const copyText = async (text) => {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return;
  }
  // Fallback for non-secure contexts (e.g. plain http on a LAN address).
  const textArea = document.createElement("textarea");
  textArea.value = text;
  textArea.style.position = "fixed";
  textArea.style.left = "-9999px";
  document.body.appendChild(textArea);
  textArea.select();
  const copied = document.execCommand("copy");
  document.body.removeChild(textArea);
  if (!copied) throw new Error("Copy failed");
};

function VerificationPanel({ website, verification, busyAction, onStart, onVerify, onCopyError }) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef(null);
  const failed = website.verificationStatus === "failed";

  useEffect(() => () => clearTimeout(timerRef.current), []);

  const handleCopy = async () => {
    try {
      await copyText(verification.metaTag);
      setCopied(true);
      clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setCopied(false), 2500);
    } catch {
      onCopyError?.();
    }
  };

  if (!verification) {
    return (
      <div className="ws-verify">
        <div className="ws-verify__intro">
          <KeyRound className="ws-verify__icon" aria-hidden="true" />
          <div>
            <p className="ws-verify__title">
              {failed ? "Verification didn't succeed" : "Verify ownership to start monitoring"}
            </p>
            <p className="ws-verify__text">
              {failed
                ? "The tag wasn't found on the homepage. Generate a new tag and try again."
                : "Add a small meta tag to your homepage so we know the website is yours."}
            </p>
          </div>
        </div>
        <Button size="sm" onClick={onStart} loading={busyAction === "start"}>
          {failed ? "Generate new tag" : "Get verification tag"}
        </Button>
      </div>
    );
  }

  return (
    <div className="ws-verify ws-verify--steps">
      <ol className="ws-verify__steps">
        <li>
          <span className="ws-verify__step-label">Copy this tag</span>
          <div className="ws-verify__code-row">
            <code className="ws-verify__code">{verification.metaTag}</code>
            <Button
              size="sm"
              variant="secondary"
              icon={copied ? Check : Copy}
              onClick={handleCopy}
              aria-live="polite"
            >
              {copied ? "Copied" : "Copy"}
            </Button>
          </div>
        </li>
        <li>
          <span className="ws-verify__step-label">
            Paste it inside the <code>&lt;head&gt;</code> of your homepage and publish the change.
          </span>
        </li>
        <li className="ws-verify__step-action">
          <span className="ws-verify__step-label">Then confirm here.</span>
          <Button size="sm" icon={ShieldCheck} onClick={onVerify} loading={busyAction === "verify"}>
            {busyAction === "verify" ? "Checking website…" : "Verify now"}
          </Button>
        </li>
      </ol>
    </div>
  );
}

export default VerificationPanel;
