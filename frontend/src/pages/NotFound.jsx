import { useEffect } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Compass, LayoutDashboard } from "lucide-react";

import Button from "../components/design/Button";
import Card from "../components/design/Card";
import { EmptyState } from "../components/design/Feedback";
import { getToken } from "../lib/api";
import "../components/common/system-pages.css";

// ==========================================
// 404 PAGE
// ==========================================

function NotFound() {
  const signedIn = Boolean(getToken());

  useEffect(() => {
    const previous = document.title;
    document.title = "Page not found · LeadLeak";
    return () => {
      document.title = previous;
    };
  }, []);

  return (
    <div className="ll-app">
      <main className="ll-system-page">
        <Card variant="strong" padding="lg" className="ll-system-page__card">
          <EmptyState
            icon={Compass}
            title="Page not found"
            description="This page doesn't exist. The link may be broken, or the page may have moved. Check the address, or head back to somewhere familiar."
            action={
              <div className="ll-system-page__actions">
                <Button as={Link} to="/" variant="secondary" icon={ArrowLeft}>
                  Back to home
                </Button>
                {signedIn && (
                  <Button as={Link} to="/dashboard" icon={LayoutDashboard}>
                    Go to dashboard
                  </Button>
                )}
              </div>
            }
          />
        </Card>
      </main>
    </div>
  );
}

export default NotFound;
