import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { MotionConfig } from "framer-motion";

// Self-hosted Inter (variable weight) — no third-party font request.
import "@fontsource-variable/inter";

import "./index.css";
import "./styles/tokens.css";
import "./styles/base.css";

import App from "./App.jsx";
import { ToastProvider } from "./context/ToastContext";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    {/* "user": framer-motion follows the OS reduced-motion setting. */}
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <ToastProvider>
          <App />
        </ToastProvider>
      </BrowserRouter>
    </MotionConfig>
  </StrictMode>,
);
