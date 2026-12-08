import { Component } from "react";
import { Home, RefreshCw, TriangleAlert } from "lucide-react";

import { cn } from "../../lib/cn";
import Button from "../design/Button";
import Card from "../design/Card";
import { EmptyState } from "../design/Feedback";
import "./system-pages.css";

// ==========================================
// ERROR BOUNDARY
// ==========================================
// Catches rendering errors so a crash shows a recovery screen instead of
// a blank page. Give it a `resetKey` (the current path) so moving to
// another page clears the error.
//
// inline: render inside the app shell (sidebar stays usable).

// After a new deployment, a page chunk the browser asks for may no longer
// exist on the server. A reload fetches the new version.
const isChunkLoadError = (error) =>
  /dynamically imported module|Importing a module script failed|Failed to fetch dynamically|ChunkLoadError|Unable to preload CSS/i.test(
    String(error?.message || error?.name || ""),
  );

class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null, resetKey: props.resetKey };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  // A new resetKey (the user navigated elsewhere) clears the error.
  static getDerivedStateFromProps(props, state) {
    if (props.resetKey !== state.resetKey) {
      return { error: null, resetKey: props.resetKey };
    }
    return null;
  }

  componentDidCatch(error, info) {
    console.error("LeadLeak UI error:", error, info?.componentStack);
  }

  render() {
    const { error } = this.state;
    const { children, inline = false } = this.props;

    if (!error) {
      return children;
    }

    const updateAvailable = isChunkLoadError(error);

    const card = (
      <Card variant="strong" padding="lg" className="ll-system-page__card">
        <EmptyState
          icon={updateAvailable ? RefreshCw : TriangleAlert}
          title={
            updateAvailable
              ? "A new version of LeadLeak is available"
              : "Something went wrong"
          }
          description={
            updateAvailable
              ? "Reload the page to continue with the latest version."
              : "This screen ran into an unexpected problem. Your data is safe. Reload the page, or go back and try again."
          }
          action={
            <div className="ll-system-page__actions">
              <Button icon={RefreshCw} onClick={() => window.location.reload()}>
                Reload page
              </Button>
              {!updateAvailable && (
                <Button
                  variant="secondary"
                  icon={Home}
                  onClick={() => window.location.assign(inline ? "/dashboard" : "/")}
                >
                  {inline ? "Go to dashboard" : "Back to home"}
                </Button>
              )}
            </div>
          }
        />
      </Card>
    );

    const page = (
      <div
        className={cn("ll-system-page", inline && "ll-system-page--inline")}
        role="alert"
      >
        {card}
      </div>
    );

    // Outside the shell, .ll-app supplies the redesigned canvas and fonts.
    return inline ? page : <div className="ll-app">{page}</div>;
  }
}

export default ErrorBoundary;
