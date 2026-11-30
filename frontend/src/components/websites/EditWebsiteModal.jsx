import { useState } from "react";
import { Globe, Pencil, TriangleAlert } from "lucide-react";

import Button from "../design/Button";
import { Input } from "../design/Field";
import Modal from "../design/Modal";
import "./websites.css";

// ==========================================
// EDIT WEBSITE MODAL
// ==========================================
// PATCH /websites/:id with { name?, url? }. The backend resets ownership
// verification and turns monitoring off when the URL changes, so the
// modal warns about that before saving.

function EditWebsiteModal({ website, onClose, onSave }) {
  const [name, setName] = useState(website?.name || "");
  const [url, setUrl] = useState(website?.url || "");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState(website?._id);

  // Reset the fields when a different website is opened.
  if (website && website._id !== editingId) {
    setEditingId(website._id);
    setName(website.name || "");
    setUrl(website.url || "");
    setError("");
  }

  const urlChanged = website && url.trim() !== website.url;

  const handleSubmit = async (event) => {
    event.preventDefault();
    const trimmedName = name.trim();
    const trimmedUrl = url.trim();

    if (trimmedName && trimmedName.length < 2) {
      setError("Website name must contain at least 2 characters.");
      return;
    }
    if (!/^https?:\/\//i.test(trimmedUrl)) {
      setError("Enter the full address, starting with https:// or http://.");
      return;
    }

    const changes = {};
    if (trimmedName && trimmedName !== website.name) changes.name = trimmedName;
    if (trimmedUrl !== website.url) changes.url = trimmedUrl;
    if (Object.keys(changes).length === 0) {
      onClose();
      return;
    }

    setSaving(true);
    setError("");
    try {
      await onSave(changes);
    } catch (saveError) {
      setError(saveError.message || "Unable to update website.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={Boolean(website)}
      onClose={saving ? undefined : onClose}
      dismissible={!saving}
      icon={Pencil}
      title="Edit website"
      description="Update the name or address LeadLeak monitors."
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="edit-website-form" loading={saving}>
            Save changes
          </Button>
        </>
      }
    >
      <form id="edit-website-form" className="ws-modal-form" onSubmit={handleSubmit} noValidate>
        <Input
          label="Website name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={100}
          data-autofocus
        />
        <Input
          label="Website URL"
          icon={Globe}
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          maxLength={2048}
          required
        />
        {urlChanged && (
          <p className="ws-modal-warning" role="note">
            <TriangleAlert aria-hidden="true" />
            Changing the URL resets ownership verification and turns monitoring off until the new
            address is verified.
          </p>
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

export default EditWebsiteModal;
