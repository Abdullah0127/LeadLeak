import { useState } from "react";
import { Globe, Plus, Tag } from "lucide-react";

import Button from "../design/Button";
import Card from "../design/Card";
import { Input } from "../design/Field";
import IconChip from "../design/IconChip";
import "./websites.css";

// ==========================================
// ADD WEBSITE FORM
// ==========================================
// Compact inline form → POST /websites { name?, url, organizationId }.
// Light client checks only; the backend validates the URL fully
// (format, public address, duplicates).

function AddWebsiteForm({ onAdd, urlInputRef }) {
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    const trimmedUrl = url.trim();
    const trimmedName = name.trim();

    if (!trimmedUrl) {
      setError("Enter the website address you want to monitor.");
      return;
    }
    if (!/^https?:\/\//i.test(trimmedUrl)) {
      setError("Include https:// or http:// at the start of the address.");
      return;
    }
    if (trimmedName && trimmedName.length < 2) {
      setError("Website name must contain at least 2 characters.");
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      await onAdd({ name: trimmedName || undefined, url: trimmedUrl });
      setName("");
      setUrl("");
    } catch (addError) {
      setError(addError.message || "Unable to add website.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card variant="strong" padding="md" className="ws-add" id="add-website">
      <div className="ws-add__intro">
        <IconChip icon={Plus} tone="blue" shape="rounded" size="md" />
        <div>
          <h2 className="ws-add__title">Add a website</h2>
          <p className="ws-add__text">After adding it, verify ownership to turn on monitoring.</p>
        </div>
      </div>

      <form className="ws-add__form" onSubmit={handleSubmit} noValidate>
        <Input
          label="Website URL"
          icon={Globe}
          placeholder="https://example.com"
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          maxLength={2048}
          inputMode="url"
          autoComplete="url"
          required
          ref={urlInputRef}
          error={error || undefined}
        />
        <Input
          label="Display name"
          optional
          icon={Tag}
          placeholder="Marketing site"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={100}
        />
        <Button type="submit" icon={Plus} loading={submitting} className="ws-add__submit">
          Add website
        </Button>
      </form>
    </Card>
  );
}

export default AddWebsiteForm;
