import { useId } from "react";

import { cn } from "../../lib/cn";
import "./forms.css";

// ==========================================
// SWITCH
// ==========================================
// Accessible on/off toggle (role="switch"). Use for settings that apply
// immediately; use a checkbox inside forms that are submitted later.

function Switch({ checked, onChange, label, description, disabled, className, id }) {
  const generatedId = useId();
  const switchId = id || generatedId;
  const descriptionId = description ? `${switchId}-description` : undefined;

  return (
    <div className={cn("ui-switch-row", disabled && "is-disabled", className)}>
      {(label || description) && (
        <div className="ui-switch-row__text">
          {label && (
            <label htmlFor={switchId} className="ui-switch-row__label">
              {label}
            </label>
          )}
          {description && (
            <p id={descriptionId} className="ui-switch-row__description">
              {description}
            </p>
          )}
        </div>
      )}
      <button
        id={switchId}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-describedby={descriptionId}
        disabled={disabled}
        onClick={() => onChange?.(!checked)}
        className={cn("ui-switch", checked && "is-on")}
      >
        <span className="ui-switch__thumb" aria-hidden="true" />
      </button>
    </div>
  );
}

export default Switch;
