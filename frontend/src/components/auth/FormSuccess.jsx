import { CheckCircle2 } from "lucide-react";

import "./account-pages.css";

// Form-level success message, announced to screen readers.
function FormSuccess({ children }) {
  if (!children) return null;
  return (
    <div className="auth-success" role="status">
      <CheckCircle2 aria-hidden="true" />
      <p>{children}</p>
    </div>
  );
}

export default FormSuccess;
