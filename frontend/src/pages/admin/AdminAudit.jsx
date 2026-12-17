import { Link } from "react-router-dom";
import { ScrollText, X } from "lucide-react";

import Button from "../../components/design/Button";
import Card from "../../components/design/Card";
import { EmptyState, StatusPill } from "../../components/design/Feedback";
import { ErrorNote, FilterChips, Pagination, TableSkeleton } from "../../components/admin/adminUi";
import { AUDIT_LABEL, auditTone, describeAuditDetails, targetLink, useAdminData, useQueryState } from "../../components/admin/adminMeta";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";
import { formatDateTime } from "../../lib/format";

// ==========================================
// ADMIN: AUDIT LOG (/admin/audit)
// ==========================================
// Read-only record of every admin action: who, what, on what, when, why.

const ACTION_FILTERS = [
  { id: "", label: "Everything" },
  { id: "user", label: "Users" },
  { id: "workspace", label: "Workspaces" },
  { id: "payment", label: "Payments" },
];

function AdminAudit() {
  useDocumentTitle("Audit log · Admin");
  const [params, update] = useQueryState();
  const action = params.get("action") || "";
  const targetId = params.get("targetId") || "";
  const page = Number(params.get("page")) || 1;

  const query = new URLSearchParams({ page: String(page), limit: "50" });
  if (action) query.set("action", action);
  if (targetId) query.set("targetId", targetId);
  const { data, error, loading, reload } = useAdminData(`/admin/audit?${query}`);

  return (
    <div className="adm-page">
      <Card title="Audit log" subtitle="Entries can't be edited or deleted.">
        <div className="adm-toolbar">
          <FilterChips options={ACTION_FILTERS} value={action} onChange={(value) => update({ action: value })} label="Action type" />
          {targetId && (
            <Button variant="secondary" size="sm" iconRight={X} onClick={() => update({ targetId: "" })}>
              Showing one item only
            </Button>
          )}
        </div>

        <ErrorNote message={error} onRetry={reload} />
        {!data && !error && <TableSkeleton />}

        {data && data.items.length === 0 && (
          <EmptyState compact icon={ScrollText} title="No entries" description="Admin actions will be listed here." />
        )}

        {data && data.items.length > 0 && (
          <div className={loading ? "adm-table-wrap is-loading" : "adm-table-wrap"}>
            <table className="adm-table">
              <thead>
                <tr>
                  <th scope="col">When</th>
                  <th scope="col">Action</th>
                  <th scope="col">On</th>
                  <th scope="col">Details</th>
                  <th scope="col">By</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((entry) => {
                  const link = targetLink(entry);
                  return (
                    <tr key={entry._id}>
                      <td className="adm-muted">{formatDateTime(entry.createdAt)}</td>
                      <td>
                        <StatusPill size="sm" tone={auditTone(entry.action)} label={AUDIT_LABEL[entry.action] || entry.action} />
                      </td>
                      <td>
                        {link ? (
                          <Link className="adm-link" to={link}>
                            {entry.targetLabel || entry.targetId}
                          </Link>
                        ) : (
                          entry.targetLabel || entry.targetId
                        )}
                      </td>
                      <td className="adm-wrap">
                        {describeAuditDetails(entry)}
                        {entry.reason && <span className="adm-muted"> “{entry.reason}”</span>}
                      </td>
                      <td className="adm-muted">{entry.actorEmail}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {data && (
          <Pagination page={data.page} totalPages={data.totalPages} total={data.total} noun="entries" onChange={(next) => update({ page: next })} />
        )}
      </Card>
    </div>
  );
}

export default AdminAudit;
