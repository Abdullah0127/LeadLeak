import { AlertCircle } from "lucide-react";

import "./auth.css";

// Form-level error banner, announced to screen readers.
function FormError({ children }) {
  if (!children) return null;
  return (
    <div className="auth-error" role="alert">
      <AlertCircle aria-hidden="true" />
      <p>{children}</p>
    </div>
  );
}

export default FormError;
