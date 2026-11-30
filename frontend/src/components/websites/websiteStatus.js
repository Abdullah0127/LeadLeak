// ==========================================
// WEBSITE STATUS HELPERS
// ==========================================
// Turn backend fields (Website + latest MonitoringCheck) into display
// labels and tones. Nothing here invents data: when the backend has no
// value, the label says so.

const DAY_MS = 24 * 60 * 60 * 1000;
export const SSL_WARNING_DAYS = 30; // matches the backend's SSL alert window

export const isVerified = (website) => website.verificationStatus === "verified";

export const getVerificationMeta = (website) => {
  switch (website.verificationStatus) {
    case "verified":
      return { tone: "success", label: "Verified" };
    case "failed":
      return { tone: "danger", label: "Verification failed" };
    default:
      return { tone: "warning", label: "Not verified" };
  }
};

export const getMonitoringMeta = (website) =>
  website.isMonitoringEnabled
    ? { tone: "info", label: "Monitoring on", pulse: true }
    : { tone: "neutral", label: "Monitoring off" };

// Current availability from the latest check, falling back to the
// website's stored status.
export const getAvailability = (website, check) => {
  if (!isVerified(website)) return null;
  const status = check?.status || website.lastStatus;
  const checkedAt = check?.checkedAt || website.lastCheckedAt;

  if (!checkedAt) {
    return { key: "unchecked", tone: "neutral", label: "Not checked yet" };
  }
  if (status === "up") return { key: "up", tone: "success", label: "Online" };
  if (status === "down") return { key: "down", tone: "danger", label: "Down" };
  return {
    key: "unconfirmed",
    tone: "warning",
    label: "Unconfirmed",
    hint: "A check failed; LeadLeak waits for a second failure before confirming an outage.",
  };
};

export const getSslMeta = (check, now = Date.now()) => {
  if (!check) return { tone: "neutral", label: "No data" };

  if (check.sslStatus === "valid") {
    const expires = check.sslExpiresAt ? new Date(check.sslExpiresAt).getTime() : null;
    const daysLeft = expires ? Math.ceil((expires - now) / DAY_MS) : null;
    if (daysLeft !== null && daysLeft <= SSL_WARNING_DAYS) {
      return { tone: "warning", label: `${daysLeft} days left`, daysLeft };
    }
    return { tone: "success", label: "Valid", daysLeft };
  }

  if (check.sslStatus === "invalid") return { tone: "danger", label: "Invalid" };
  if (check.sslError === "Website does not use HTTPS.") return { tone: "neutral", label: "No HTTPS" };
  return { tone: "neutral", label: "Unknown" };
};

// Sorting weight: problems first.
export const severityRank = (website, check) => {
  const availability = getAvailability(website, check);
  if (availability?.key === "down") return 0;
  if (availability?.key === "unconfirmed") return 1;
  if (!isVerified(website)) return 2;
  if (check?.errorMessage) return 3;
  return 4;
};

export const hasIssue = (website, check) => {
  const availability = getAvailability(website, check);
  return (
    availability?.key === "down" ||
    availability?.key === "unconfirmed" ||
    Boolean(check?.errorMessage) ||
    check?.sslStatus === "invalid" ||
    website.verificationStatus === "failed"
  );
};
