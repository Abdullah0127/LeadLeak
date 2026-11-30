import { forwardRef, useId } from "react";
import { AlertCircle, ChevronDown } from "lucide-react";

import { cn } from "../../lib/cn";
import "./forms.css";

// ==========================================
// FIELD WRAPPER
// ==========================================
// Connects a label, hint and error message to a form control so screen
// readers announce them (aria-describedby / aria-invalid).

function Field({ id, label, hint, error, required, optional, className, children }) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;

  return (
    <div className={cn("ui-field", error && "has-error", className)}>
      {label && (
        <label className="ui-field__label" htmlFor={id}>
          {label}
          {required && (
            <span className="ui-field__required" aria-hidden="true">
              *
            </span>
          )}
          {optional && <span className="ui-field__optional">Optional</span>}
        </label>
      )}
      {children({ describedBy, invalid: Boolean(error) })}
      {hint && !error && (
        <p id={hintId} className="ui-field__hint">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="ui-field__error" role="alert">
          <AlertCircle aria-hidden="true" />
          {error}
        </p>
      )}
    </div>
  );
}

// ==========================================
// INPUT
// ==========================================

// `trailing` renders an element (e.g. a show-password button) inside the
// right edge of the field.
export const Input = forwardRef(function Input(
  { label, hint, error, icon: Icon, trailing, required, optional, className, id, ...props },
  ref,
) {
  const generatedId = useId();
  const inputId = id || generatedId;

  return (
    <Field
      id={inputId}
      label={label}
      hint={hint}
      error={error}
      required={required}
      optional={optional}
      className={className}
    >
      {({ describedBy, invalid }) => (
        <div className={cn("ui-control", Icon && "ui-control--icon", trailing && "ui-control--trailing")}>
          {Icon && <Icon className="ui-control__icon" aria-hidden="true" />}
          <input
            ref={ref}
            id={inputId}
            required={required}
            aria-invalid={invalid || undefined}
            aria-describedby={describedBy}
            className="ui-control__input"
            {...props}
          />
          {trailing && <span className="ui-control__trailing">{trailing}</span>}
        </div>
      )}
    </Field>
  );
});

// ==========================================
// SELECT (native for accessibility)
// ==========================================

export const Select = forwardRef(function Select(
  { label, hint, error, required, optional, className, id, children, ...props },
  ref,
) {
  const generatedId = useId();
  const selectId = id || generatedId;

  return (
    <Field
      id={selectId}
      label={label}
      hint={hint}
      error={error}
      required={required}
      optional={optional}
      className={className}
    >
      {({ describedBy, invalid }) => (
        <div className="ui-control ui-control--select">
          <select
            ref={ref}
            id={selectId}
            required={required}
            aria-invalid={invalid || undefined}
            aria-describedby={describedBy}
            className="ui-control__input"
            {...props}
          >
            {children}
          </select>
          <ChevronDown className="ui-control__chevron" aria-hidden="true" />
        </div>
      )}
    </Field>
  );
});

// ==========================================
// TEXTAREA
// ==========================================

export const Textarea = forwardRef(function Textarea(
  { label, hint, error, required, optional, className, id, rows = 4, ...props },
  ref,
) {
  const generatedId = useId();
  const textareaId = id || generatedId;

  return (
    <Field
      id={textareaId}
      label={label}
      hint={hint}
      error={error}
      required={required}
      optional={optional}
      className={className}
    >
      {({ describedBy, invalid }) => (
        <div className="ui-control ui-control--textarea">
          <textarea
            ref={ref}
            id={textareaId}
            rows={rows}
            required={required}
            aria-invalid={invalid || undefined}
            aria-describedby={describedBy}
            className="ui-control__input"
            {...props}
          />
        </div>
      )}
    </Field>
  );
});
