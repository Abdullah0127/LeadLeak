import { useState } from "react";
import { AlertTriangle } from "lucide-react";

import Button from "./Button";
import { Input } from "./Field";
import Modal from "./Modal";

// ==========================================
// CONFIRM DIALOG
// ==========================================
// Confirmation for risky actions. When `confirmPhrase` is set, the user must
// type it exactly before the confirm button is enabled.

function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  consequences,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  tone = "danger",
  confirmPhrase,
  loading = false,
  icon = AlertTriangle,
}) {
  const [typed, setTyped] = useState("");
  const [wasOpen, setWasOpen] = useState(open);

  // Clear the typed phrase each time the dialog opens (state adjusted
  // during render, as recommended by React, instead of in an effect).
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setTyped("");
  }

  const phraseMatches = !confirmPhrase || typed.trim() === confirmPhrase;

  return (
    <Modal
      open={open}
      onClose={loading ? undefined : onClose}
      dismissible={!loading}
      title={title}
      description={description}
      icon={icon}
      iconTone={tone === "danger" ? "danger" : "blue"}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button
            variant={tone === "danger" ? "danger-solid" : "primary"}
            onClick={onConfirm}
            loading={loading}
            disabled={!phraseMatches}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      {consequences && <div className="ui-confirm__consequences">{consequences}</div>}
      {confirmPhrase && (
        <Input
          label={
            <>
              Type <strong className="ui-confirm__phrase">{confirmPhrase}</strong> to confirm
            </>
          }
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          autoComplete="off"
          spellCheck={false}
          data-autofocus
        />
      )}
    </Modal>
  );
}

export default ConfirmDialog;
