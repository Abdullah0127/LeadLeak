import { AlertTriangle, CheckCircle2, MailCheck, MailX, ShieldAlert } from "lucide-react";

// Icon, tone and label for each backend alert type
// (Alert.type: website_down | website_recovered | ssl_expiring |
//  form_failed | form_recovered).
export const ALERT_TYPE_META = {
  website_down: { icon: AlertTriangle, tone: "danger", label: "Website down" },
  website_recovered: { icon: CheckCircle2, tone: "success", label: "Recovered" },
  ssl_expiring: { icon: ShieldAlert, tone: "warning", label: "SSL expiring" },
  form_failed: { icon: MailX, tone: "danger", label: "Form not working" },
  form_recovered: { icon: MailCheck, tone: "success", label: "Form working again" },
};
