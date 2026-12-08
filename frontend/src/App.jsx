import { useLocation } from "react-router-dom";

import ErrorBoundary from "./components/common/ErrorBoundary";
import AppRoutes from "./routes/AppRoutes";

function App() {
  const { pathname } = useLocation();

  // resetKey: navigating to another page clears a previous crash screen.
  return (
    <ErrorBoundary resetKey={pathname}>
      <AppRoutes />
    </ErrorBoundary>
  );
}

export default App;
