import { useState } from "react";
import { FileSearch, Link2, Plus, ShieldAlert, Trash2, TriangleAlert } from "lucide-react";

import Button from "../design/Button";
import { Input, Select } from "../design/Field";
import Modal from "../design/Modal";
import Switch from "../design/Switch";
import { Badge } from "../design/Feedback";
import { apiRequest } from "../../lib/api";
import { FORM_TYPE_LABEL, INTERVAL_OPTIONS, describeFields } from "./formStatus";
import "./contact-forms.css";

// ==========================================
// ADD / EDIT CONTACT FORM MONITOR
// ==========================================
//   POST  /contact-form-monitors/inspect            find the forms on a page
//   POST  /contact-form-monitors                    create
//   PATCH /contact-form-monitors/:orgId/:monitorId  update

const suggestUrl = (websiteUrl) => {
  try {
    return new URL("/contact", websiteUrl).toString();
  } catch {
    return "";
  }
};

const rowsFromFields = (testFields) =>
  Object.entries(testFields || {}).map(([key, value]) => ({ key, value: String(value) }));

const initialState = (monitor, website) => ({
  name: monitor?.name || "Contact form",
  formUrl: monitor?.formUrl || suggestUrl(website?.url),
  formIndex: monitor?.formIndex ?? null,
  formType: monitor?.formType || "custom",
  checkIntervalHours: monitor?.checkIntervalHours || 24,
  successIndicator: monitor?.successIndicator || "",
  rows: rowsFromFields(monitor?.testFields),
  isMonitoringEnabled: monitor ? Boolean(monitor.isMonitoringEnabled) : true,
});

function ContactFormModal({ open, monitor, website, organizationId, onClose, onSaved }) {
  const editing = Boolean(monitor);
  const [values, setValues] = useState(() => initialState(monitor, website));
  const [inspection, setInspection] = useState({ status: "idle", data: null, error: "" });
  const [showAdvanced, setShowAdvanced] = useState(
    Boolean(monitor?.successIndicator || Object.keys(monitor?.testFields || {}).length),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [openedFor, setOpenedFor] = useState(open ? monitor?._id || "new" : null);

  // Reset when the modal opens for a different monitor (or a new one).
  const key = open ? monitor?._id || "new" : null;
  if (key !== openedFor) {
    setOpenedFor(key);
    if (open) {
      setValues(initialState(monitor, website));
      setInspection({ status: "idle", data: null, error: "" });
      setShowAdvanced(Boolean(monitor?.successIndicator || Object.keys(monitor?.testFields || {}).length));
      setError("");
    }
  }

  const set = (field) => (value) => setValues((current) => ({ ...current, [field]: value }));

  const findForms = async () => {
    setInspection({ status: "loading", data: null, error: "" });
    try {
      const data = await apiRequest("/contact-form-monitors/inspect", {
        method: "POST",
        body: { organization: organizationId, website: website._id, formUrl: values.formUrl.trim() },
      });
      const result = data.inspection;
      setInspection({ status: "ready", data: result, error: "" });
      const pick = result.recommendedFormIndex ?? result.forms[0]?.formIndex ?? null;
      setValues((current) => ({
        ...current,
        formIndex: pick,
        formType: result.forms.find((form) => form.formIndex === pick)?.formType || current.formType,
      }));
    } catch (inspectError) {
      setInspection({ status: "error", data: null, error: inspectError.message });
    }
  };

  const updateRow = (index, field, value) =>
    setValues((current) => ({
      ...current,
      rows: current.rows.map((row, position) => (position === index ? { ...row, [field]: value } : row)),
    }));

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");

    const formUrl = values.formUrl.trim();
    if (!/^https?:\/\//i.test(formUrl)) {
      setError("Enter the full page address, starting with https:// or http://.");
      return;
    }
    if (!values.name.trim()) {
      setError("Give this form a name.");
      return;
    }

    const testFields = {};
    for (const row of values.rows) {
      const fieldName = row.key.trim();
      if (fieldName) testFields[fieldName] = row.value;
    }

    const body = {
      name: values.name.trim(),
      formUrl,
      formIndex: values.formIndex,
      formType: values.formType,
      checkIntervalHours: Number(values.checkIntervalHours),
      successIndicator: values.successIndicator.trim(),
      testFields,
      isMonitoringEnabled: values.isMonitoringEnabled,
    };

    setSaving(true);
    try {
      const data = editing
        ? await apiRequest(`/contact-form-monitors/${organizationId}/${monitor._id}`, { method: "PATCH", body })
        : await apiRequest("/contact-form-monitors", {
            method: "POST",
            body: { ...body, organization: organizationId, website: website._id },
          });
      onSaved(data.monitor, { created: !editing });
    } catch (saveError) {
      const fieldErrors = saveError.data?.errors;
      setError(fieldErrors?.length ? fieldErrors.map((item) => item.message).join(" ") : saveError.message);
    } finally {
      setSaving(false);
    }
  };

  const forms = inspection.data?.forms || [];
  const selectedForm = forms.find((form) => form.formIndex === values.formIndex);

  return (
    <Modal
      open={open}
      onClose={saving ? undefined : onClose}
      dismissible={!saving}
      size="lg"
      icon={FileSearch}
      title={editing ? "Edit contact form" : "Monitor a contact form"}
      description="LeadLeak fills in your form with clearly marked test details, submits it and checks that your site confirms it."
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="contact-form-monitor" loading={saving}>
            {editing ? "Save changes" : "Add form"}
          </Button>
        </>
      }
    >
      <form id="contact-form-monitor" className="cf-modal" onSubmit={handleSubmit} noValidate>
        <div className="cf-modal__url">
          <Input
            label="Page with the form"
            hint={`Must be on ${new URL(website.url).hostname}.`}
            icon={Link2}
            value={values.formUrl}
            onChange={(event) => {
              set("formUrl")(event.target.value);
              setInspection({ status: "idle", data: null, error: "" });
            }}
            maxLength={2048}
            required
            data-autofocus
          />
          <Button
            type="button"
            variant="secondary"
            icon={FileSearch}
            loading={inspection.status === "loading"}
            onClick={findForms}
            className="cf-modal__find"
          >
            Find forms
          </Button>
        </div>

        {inspection.status === "loading" && (
          <p className="cf-modal__hint" role="status">
            Opening the page in a browser. This can take up to 30 seconds…
          </p>
        )}

        {inspection.status === "error" && (
          <p className="ui-field__error" role="alert">
            {inspection.error}
          </p>
        )}

        {inspection.status === "ready" && forms.length === 0 && (
          <p className="ws-modal-warning" role="note">
            <TriangleAlert aria-hidden="true" />
            No form was found on this page. Check the address, or pick the page where the form appears.
          </p>
        )}

        {forms.length > 0 && (
          <fieldset className="cf-forms">
            <legend className="cf-forms__legend">Which form should LeadLeak test?</legend>
            {forms
              .filter((form) => form.visible)
              .map((form) => (
                <label
                  key={form.formIndex}
                  className={`cf-forms__option${values.formIndex === form.formIndex ? " is-selected" : ""}`}
                >
                  <input
                    type="radio"
                    name="formIndex"
                    checked={values.formIndex === form.formIndex}
                    onChange={() => setValues((current) => ({ ...current, formIndex: form.formIndex, formType: form.formType }))}
                  />
                  <span className="cf-forms__body">
                    <span className="cf-forms__title">
                      Form {form.formIndex + 1}
                      {form.formIndex === inspection.data.recommendedFormIndex && <Badge tone="accent">Recommended</Badge>}
                      <Badge>{FORM_TYPE_LABEL[form.formType] || "Custom form"}</Badge>
                      {form.hasCaptcha && <Badge tone="warning">CAPTCHA</Badge>}
                    </span>
                    <span className="cf-forms__fields">{describeFields(form.fields)}</span>
                  </span>
                </label>
              ))}
          </fieldset>
        )}

        {selectedForm?.hasCaptcha && (
          <p className="ws-modal-warning" role="note">
            <ShieldAlert aria-hidden="true" />
            This form uses a CAPTCHA, which blocks automated tests. LeadLeak will report it as "can't test
            automatically" instead of sending false alerts.
          </p>
        )}

        <div className="cf-modal__row">
          <Input
            label="Name"
            value={values.name}
            onChange={(event) => set("name")(event.target.value)}
            maxLength={100}
            required
          />
          <Select
            label="Test how often"
            value={values.checkIntervalHours}
            onChange={(event) => set("checkIntervalHours")(Number(event.target.value))}
          >
            {INTERVAL_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </div>

        <Switch
          checked={values.isMonitoringEnabled}
          onChange={set("isMonitoringEnabled")}
          label="Test automatically"
          description="Each test sends one message through your form. You are alerted after two failed tests in a row."
        />

        <button
          type="button"
          className="cf-modal__toggle"
          aria-expanded={showAdvanced}
          onClick={() => setShowAdvanced((value) => !value)}
        >
          {showAdvanced ? "Hide advanced options" : "Advanced options"}
        </button>

        {showAdvanced && (
          <div className="cf-modal__advanced">
            <Input
              label="Success message"
              optional
              hint="Text your site shows after a successful submission, e.g. “Thanks, we'll be in touch”. Popular plugins are recognised without it."
              value={values.successIndicator}
              onChange={(event) => set("successIndicator")(event.target.value)}
              maxLength={200}
            />

            <div className="cf-values">
              <p className="cf-values__title">Custom test values</p>
              <p className="cf-modal__hint">
                For fields that need a specific value. Use the field's name attribute, e.g. <code>your-phone</code>.
              </p>
              {values.rows.map((row, index) => (
                <div key={index} className="cf-values__row">
                  <Input
                    label="Field name"
                    value={row.key}
                    onChange={(event) => updateRow(index, "key", event.target.value)}
                    maxLength={100}
                  />
                  <Input
                    label="Value"
                    value={row.value}
                    onChange={(event) => updateRow(index, "value", event.target.value)}
                    maxLength={1000}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    icon={Trash2}
                    aria-label={`Remove ${row.key || "value"}`}
                    className="cf-values__remove"
                    onClick={() =>
                      setValues((current) => ({
                        ...current,
                        rows: current.rows.filter((_, position) => position !== index),
                      }))
                    }
                  />
                </div>
              ))}
              {values.rows.length < 30 && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  icon={Plus}
                  onClick={() => setValues((current) => ({ ...current, rows: [...current.rows, { key: "", value: "" }] }))}
                >
                  Add value
                </Button>
              )}
            </div>
          </div>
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

export default ContactFormModal;
