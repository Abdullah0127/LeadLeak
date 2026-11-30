import { Eye, EyeOff } from "lucide-react";

import "./auth.css";

// Show / hide password button placed inside a password field.
function PasswordToggle({ visible, onToggle, label = "password" }) {
  return (
    <button
      type="button"
      className="auth-toggle"
      onClick={onToggle}
      aria-label={visible ? `Hide ${label}` : `Show ${label}`}
      aria-pressed={visible}
    >
      {visible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
    </button>
  );
}

export default PasswordToggle;
