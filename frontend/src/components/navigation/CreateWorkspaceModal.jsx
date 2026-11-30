import { useState } from "react";
import { Briefcase, Building2, Code2, Users } from "lucide-react";

import { cn } from "../../lib/cn";
import Button from "../design/Button";
import { Input, Textarea } from "../design/Field";
import { PrototypeNotice } from "../design/Feedback";
import Modal from "../design/Modal";
import "./navigation.css";

// ==========================================
// CREATE WORKSPACE MODAL
// ==========================================
// Sends { name, type } to POST /organizations (the only fields the backend
// accepts). The description field is a labelled prototype and is NOT sent.
// Client-side checks mirror the backend rules; the backend still validates.

const WORKSPACE_TYPES = [
  { value: "business", label: "Business", description: "Monitor your own company websites.", icon: Briefcase },
  { value: "developer", label: "Developer", description: "Track sites you build and maintain.", icon: Code2 },
  { value: "agency", label: "Agency", description: "Manage monitoring for many clients.", icon: Users },
];

const validate = ({ name, type }) => {
  const errors = {};
  const trimmed = name.trim();
  if (trimmed.length < 2) errors.name = "Workspace name must contain at least 2 characters.";
  else if (trimmed.length > 100) errors.name = "Workspace name cannot exceed 100 characters.";
  if (!type) errors.type = "Please choose a workspace type.";
  return errors;
};

function CreateWorkspaceModal({ open, onClose, onCreate }) {
  const [name, setName] = useState("");
  const [type, setType] = useState("business");
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [wasOpen, setWasOpen] = useState(open);

  // Reset the form each time the modal opens.
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setName("");
      setType("business");
      setErrors({});
      setFormError("");
    }
  }

  const handleSubmit = async (event) => {
    event.preventDefault();
    const nextErrors = validate({ name, type });
    setErrors(nextErrors);
    setFormError("");
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    try {
      await onCreate({ name: name.trim(), type });
    } catch (error) {
      // Map backend field errors (validateRequest middleware) when present.
      const fieldErrors = {};
      for (const issue of error.data?.errors || []) {
        if (issue.field) fieldErrors[issue.field] = issue.message;
      }
      setErrors(fieldErrors);
      setFormError(Object.keys(fieldErrors).length ? "" : error.message || "Unable to create workspace.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={submitting ? undefined : onClose}
      dismissible={!submitting}
      icon={Building2}
      title="Create a workspace"
      description="Workspaces keep websites, alerts and team access separate."
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" form="create-workspace-form" loading={submitting}>
            Create workspace
          </Button>
        </>
      }
    >
      <form id="create-workspace-form" className="nav-create-ws" onSubmit={handleSubmit} noValidate>
        <Input
          label="Workspace name"
          placeholder="e.g. Acme Marketing Sites"
          value={name}
          onChange={(event) => setName(event.target.value)}
          error={errors.name}
          maxLength={100}
          required
          data-autofocus
        />

        <fieldset className="nav-create-ws__types">
          <legend className="ui-field__label">Workspace type</legend>
          <div className="nav-create-ws__type-grid">
            {WORKSPACE_TYPES.map(({ value, label, description, icon: Icon }) => (
              <label key={value} className={cn("nav-type-card", type === value && "is-selected")}>
                <input
                  type="radio"
                  name="workspace-type"
                  value={value}
                  checked={type === value}
                  onChange={() => setType(value)}
                  className="ll-visually-hidden"
                />
                <Icon className="nav-type-card__icon" aria-hidden="true" />
                <span className="nav-type-card__label">{label}</span>
                <span className="nav-type-card__description">{description}</span>
              </label>
            ))}
          </div>
          {errors.type && <p className="ui-field__error">{errors.type}</p>}
        </fieldset>

        <Textarea
          label={
            <>
              Description <span className="nav-create-ws__optional">(optional)</span>
              <PrototypeNotice className="nav-create-ws__proto" title="Needs backend" />
            </>
          }
          rows={3}
          disabled
          placeholder="What is this workspace for?"
          hint="Saving descriptions needs backend support, so this field is disabled for now."
        />

        {formError && (
          <p className="ui-field__error" role="alert">
            {formError}
          </p>
        )}
      </form>
    </Modal>
  );
}

export default CreateWorkspaceModal;
