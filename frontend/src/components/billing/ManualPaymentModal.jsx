import { useState } from "react";
import { Copy, Landmark, Smartphone } from "lucide-react";

import Button from "../design/Button";
import { Input, Select } from "../design/Field";
import Modal from "../design/Modal";
import { useToast } from "../../context/ToastContext";
import { apiRequest } from "../../lib/api";
import { formatPkr } from "./billingMeta";
import "./billing.css";

// ==========================================
// BANK TRANSFER / EASYPAISA PAYMENT
// ==========================================
// POST /billing/:orgId/manual-payments
// The customer pays to the account shown, then submits the transaction ID.
// LeadLeak confirms it and the plan is activated.

function ManualPaymentModal({ open, organizationId, method, plans, monthOptions, initialPlan, onClose, onSubmitted }) {
  const toast = useToast();
  const [plan, setPlan] = useState(initialPlan || "pro");
  const [months, setMonths] = useState(1);
  const [reference, setReference] = useState("");
  const [payerName, setPayerName] = useState("");
  const [payerAccount, setPayerAccount] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  if (!method) return null;

  const selectedPlan = plans.find((item) => item.id === plan);
  const total = (selectedPlan?.pkr || 0) * months;
  const isEasypaisa = method.id === "easypaisa";

  const copy = async (value) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success("Copied");
    } catch {
      // Clipboard unavailable: the value is still visible.
    }
  };

  const submit = async (event) => {
    event.preventDefault();
    setError("");

    if (reference.trim().length < 4) {
      setError("Enter the transaction ID from your receipt.");
      return;
    }

    setSaving(true);
    try {
      const data = await apiRequest(`/billing/${organizationId}/manual-payments`, {
        method: "POST",
        body: {
          method: method.id,
          plan,
          months: Number(months),
          reference: reference.trim(),
          ...(payerName.trim() ? { payerName: payerName.trim() } : {}),
          ...(payerAccount.trim() ? { payerAccount: payerAccount.trim() } : {}),
        },
      });
      onSubmitted(data);
    } catch (submitError) {
      const fieldErrors = submitError.data?.errors;
      setError(fieldErrors?.length ? fieldErrors.map((item) => item.message).join(" ") : submitError.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={saving ? undefined : onClose}
      dismissible={!saving}
      icon={isEasypaisa ? Smartphone : Landmark}
      title={`Pay by ${method.label}`}
      description="Send the amount below, then enter your transaction ID. We confirm payments within a few hours and email you when your plan is active."
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="manual-payment-form" loading={saving}>
            I've paid, submit
          </Button>
        </>
      }
    >
      <form id="manual-payment-form" className="bl-modal" onSubmit={submit} noValidate>
        <div className="bl-modal__row">
          <Select label="Plan" value={plan} onChange={(event) => setPlan(event.target.value)}>
            {plans.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name} · {formatPkr(item.pkr)}/month
              </option>
            ))}
          </Select>
          <Select label="Pay for" value={months} onChange={(event) => setMonths(Number(event.target.value))}>
            {monthOptions.map((value) => (
              <option key={value} value={value}>
                {value === 1 ? "1 month" : `${value} months`}
              </option>
            ))}
          </Select>
        </div>

        <div className="bl-account" aria-label={`${method.label} account details`}>
          <p className="bl-account__total">
            Send <strong>{formatPkr(total)}</strong> to:
          </p>
          <dl className="bl-account__details">
            {method.details.map((item) => (
              <div key={item.label}>
                <dt>{item.label}</dt>
                <dd>
                  <span>{item.value}</span>
                  <button type="button" className="bl-copy" onClick={() => copy(item.value)} aria-label={`Copy ${item.label}`}>
                    <Copy aria-hidden="true" />
                  </button>
                </dd>
              </div>
            ))}
          </dl>
        </div>

        <Input
          label="Transaction ID"
          hint={isEasypaisa ? "Shown in the EasyPaisa app and SMS after you send money." : "The reference number on your bank receipt."}
          value={reference}
          onChange={(event) => setReference(event.target.value)}
          maxLength={100}
          required
          data-autofocus
        />
        <div className="bl-modal__row">
          <Input
            label="Sender name"
            optional
            value={payerName}
            onChange={(event) => setPayerName(event.target.value)}
            maxLength={100}
          />
          <Input
            label={isEasypaisa ? "Sender mobile number" : "Sender account"}
            optional
            value={payerAccount}
            onChange={(event) => setPayerAccount(event.target.value)}
            maxLength={100}
          />
        </div>

        {error && (
          <p className="ui-field__error" role="alert">
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
}

export default ManualPaymentModal;
