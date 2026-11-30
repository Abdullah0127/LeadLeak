import { AlertTriangle, CheckCircle2, ShieldAlert } from "lucide-react";

// Icon, tone and label for each backend alert type
// (Alert.type: website_down | website_recovered | ssl_expiring).
export const ALERT_TYPE_META = {
  website_down: { icon: AlertTriangle, tone: "danger", label: "Website down" },
  website_recovered: { icon: CheckCircle2, tone: "success", label: "Recovered" },
  ssl_expiring: { icon: ShieldAlert, tone: "warning", label: "SSL expiring" },
};
