import { Link } from "react-router-dom";
import { ScrollText } from "lucide-react";

import { EmptyState, StatusPill } from "../design/Feedback";
import { formatDateTime, formatTimeAgo } from "../../lib/format";
import { AUDIT_LABEL, auditTone, describeAuditDetails, targetLink } from "./adminMeta";
import "./admin.css";

// ==========================================
// AUDIT ENTRIES (compact list)
// ==========================================
// Used on the overview and on user / workspace pages. showTarget adds the
// name of what was changed (not needed on that item's own page).

function AuditList({ entries = [], empty = "No admin actions yet.", showTarget = false }) {
  if (entries.length === 0) {
    return <EmptyState compact icon={ScrollText} title="Nothing yet" description={empty} />;
  }

  return (
    <ol className="adm-timeline">
      {entries.map((entry) => {
        const details = describeAuditDetails(entry);
        const link = showTarget ? targetLink(entry) : null;
        return (
          <li key={entry._id} className="adm-timeline__item">
            <div className="adm-timeline__head">
              <StatusPill size="sm" tone={auditTone(entry.action)} label={AUDIT_LABEL[entry.action] || entry.action} />
              {showTarget &&
                entry.targetLabel &&
                (link ? (
                  <Link to={link} className="adm-link adm-timeline__target">
                    {entry.targetLabel}
                  </Link>
                ) : (
                  <span className="adm-timeline__target">{entry.targetLabel}</span>
                ))}
              <time className="adm-muted" dateTime={entry.createdAt} title={formatDateTime(entry.createdAt)}>
                {formatTimeAgo(entry.createdAt)}
              </time>
            </div>
            <p className="adm-timeline__body">
              by {entry.actorEmail}
              {details && ` · ${details}`}
              {entry.reason && <span className="adm-timeline__reason"> “{entry.reason}”</span>}
            </p>
          </li>
        );
      })}
    </ol>
  );
}

export default AuditList;
