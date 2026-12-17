// ==========================================
// CONTACT FORM STATUS HELPERS
// ==========================================
// Maps a monitor's lastStatus / confirmedStatus (backend) to a tone and a
// plain-language label. A single failure is shown as "re-testing" because
// alerts are only sent after repeated failures.

export const getFormStatusMeta = (monitor) => {
  if (!monitor) return { tone: "neutral", label: "Not tested yet" };

  if (monitor.manualTestStartedAt) return { tone: "info", label: "Testing…", pulse: true };

  if (monitor.lastStatus === "blocked") {
    return { tone: "warning", label: "Can't test automatically" };
  }

  if (monitor.confirmedStatus === "failed") return { tone: "danger", label: "Not working" };

  if (monitor.lastStatus === "failed") return { tone: "warning", label: "Failed once, re-testing" };

  if (monitor.lastStatus === "working") return { tone: "success", label: "Working" };

  return { tone: "neutral", label: "Not tested yet" };
};

export const CHECK_RESULT_META = {
  working: { tone: "success", label: "Working" },
  failed: { tone: "danger", label: "Failed" },
  blocked: { tone: "warning", label: "Not testable" },
};

export const INTERVAL_OPTIONS = [
  { value: 1, label: "Every hour" },
  { value: 6, label: "Every 6 hours" },
  { value: 12, label: "Every 12 hours" },
  { value: 24, label: "Once a day" },
  { value: 48, label: "Every 2 days" },
  { value: 168, label: "Once a week" },
];

export const intervalLabel = (hours) =>
  INTERVAL_OPTIONS.find((option) => option.value === hours)?.label || `Every ${hours} hours`;

export const FORM_TYPE_LABEL = {
  contact_form_7: "Contact Form 7",
  elementor: "Elementor",
  custom: "Custom form",
};

// Short description of a detected form's fields, e.g. "Name, Email, Message".
export const describeFields = (fields = []) => {
  const names = fields
    .map((field) =>
      field.type === "search" ? "Search" : field.label || field.placeholder || field.name || field.type,
    )
    .map((value) => String(value).replace(/\*/g, "").trim())
    .filter(Boolean);
  const unique = [...new Set(names)];
  const shown = unique.slice(0, 5).join(", ");
  return unique.length > 5 ? `${shown} +${unique.length - 5} more` : shown || "No visible fields";
};
