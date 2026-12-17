import { useState } from "react";
import { AlertTriangle } from "lucide-react";

import Button from "../design/Button";
import Modal from "../design/Modal";
import { Textarea } from "../design/Field";
import { useToast } from "../../context/ToastContext";
import { apiRequest } from "../../lib/api";

// ==========================================
// ADMIN ACTION DIALOG
// ==========================================
// One dialog for every admin action: explains what will happen, asks for a
// reason (saved in the audit log), sends the request, shows the server's
// message and reports success with a toast.
//
// action: {
//   id (stable; the form resets when it changes),
//   title, description, confirmLabel, tone: "danger" | "primary", icon,
//   path, body?: (reason) => object, reason: "required" | "optional" | "none",
//   reasonLabel?, children? (extra fields), validate?: () => string | ""
// }

function ActionDialog({ action, onClose, onDone }) {
  const toast = useToast();
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [currentId, setCurrentId] = useState(action?.id ?? null);

  // Reset when a different action opens. Callers may rebuild the action
  // object on every render (to read their latest field values), so it is
  // compared by id.
  const actionId = action?.id ?? null;
  if (actionId !== currentId) {
    setCurrentId(actionId);
    setReason("");
    setError("");
  }

  if (!action) return <Modal open={false} onClose={onClose} title="" />;

  const reasonMode = action.reason || "optional";
  const close = () => {
    if (!saving) onClose();
  };

  const submit = async (event) => {
    event?.preventDefault();
    const trimmed = reason.trim();

    const validationError = action.validate?.() || "";
    if (validationError) {
      setError(validationError);
      return;
    }
    if (reasonMode === "required" && trimmed.length < 3) {
      setError("Add a short reason. It is saved in the audit log.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      const body = action.body ? action.body(trimmed) : trimmed ? { reason: trimmed } : {};
      const data = await apiRequest(action.path, { method: "POST", body });
      toast.success(data?.message || "Done");
      onClose();
      onDone?.(data);
    } catch (requestError) {
      const fieldError = requestError.data?.errors?.[0]?.message;
      setError(fieldError || requestError.message);
    } finally {
      setSaving(false);
    }
  };

  const danger = action.tone === "danger";

  return (
    <Modal
      open
      onClose={close}
      dismissible={!saving}
      title={action.title}
      description={action.description}
      icon={action.icon || AlertTriangle}
      iconTone={danger ? "danger" : "blue"}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={close} disabled={saving}>
            Cancel
          </Button>
          <Button variant={danger ? "danger-solid" : "primary"} onClick={submit} loading={saving}>
            {action.confirmLabel || "Confirm"}
          </Button>
        </>
      }
    >
      <form className="adm-dialog" onSubmit={submit}>
        {action.children}
        {reasonMode !== "none" && (
          <Textarea
            label={action.reasonLabel || "Reason"}
            hint={reasonMode === "required" ? "Saved in the audit log." : undefined}
            optional={reasonMode === "optional"}
            required={reasonMode === "required"}
            rows={3}
            maxLength={500}
            value={reason}
            onChange={(event) => {
              setReason(event.target.value);
              setError("");
            }}
            data-autofocus
          />
        )}
        {error && (
          <p className="ui-field__error" role="alert">
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
}

export default ActionDialog;
