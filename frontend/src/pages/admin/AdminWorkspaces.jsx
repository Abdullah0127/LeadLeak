import { Building2 } from "lucide-react";

import Card from "../../components/design/Card";
import { EmptyState } from "../../components/design/Feedback";
import { Cell, ErrorNote, FilterChips, Pagination, PlanStatus, SearchField, TableSkeleton, WorkspaceStatus } from "../../components/admin/adminUi";
import { useAdminData, useQueryState } from "../../components/admin/adminMeta";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";
import { formatDate } from "../../lib/format";

// ==========================================
// ADMIN: WORKSPACES (/admin/workspaces)
// ==========================================

const STATUS_FILTERS = [
  { id: "", label: "All" },
  { id: "active", label: "Active" },
  { id: "suspended", label: "Suspended" },
  { id: "deleted", label: "Deleted" },
];

const BILLING_FILTERS = [
  { id: "", label: "Any plan" },
  { id: "trialing", label: "On trial" },
  { id: "paid", label: "Paying" },
  { id: "expired", label: "No active plan" },
];

const TYPE_LABEL = { business: "Business", developer: "Developer", agency: "Agency" };

function AdminWorkspaces() {
  useDocumentTitle("Workspaces · Admin");
  const [params, update] = useQueryState();
  const q = params.get("q") || "";
  const status = params.get("status") || "";
  const billing = params.get("billing") || "";
  const page = Number(params.get("page")) || 1;

  const query = new URLSearchParams({ page: String(page), limit: "25" });
  if (q) query.set("q", q);
  if (status) query.set("status", status);
  if (billing) query.set("billing", billing);
  const { data, error, loading, reload } = useAdminData(`/admin/workspaces?${query}`);

  return (
    <div className="adm-page">
      <Card>
        <div className="adm-toolbar">
          <SearchField value={q} onChange={(value) => update({ q: value })} placeholder="Search workspace name or ID" label="Search workspaces" />
          <FilterChips options={STATUS_FILTERS} value={status} onChange={(value) => update({ status: value })} label="Workspace status" />
          <FilterChips options={BILLING_FILTERS} value={billing} onChange={(value) => update({ billing: value })} label="Plan" />
        </div>

        <ErrorNote message={error} onRetry={reload} />
        {!data && !error && <TableSkeleton />}

        {data && data.items.length === 0 && (
          <EmptyState compact icon={Building2} title="No workspaces found" description={q ? `Nothing matches "${q}".` : "No workspaces match these filters."} />
        )}

        {data && data.items.length > 0 && (
          <div className={loading ? "adm-table-wrap is-loading" : "adm-table-wrap"}>
            <table className="adm-table">
              <thead>
                <tr>
                  <th scope="col">Workspace</th>
                  <th scope="col">Owner</th>
                  <th scope="col">Plan</th>
                  <th scope="col">Members</th>
                  <th scope="col">Websites</th>
                  <th scope="col">Forms</th>
                  <th scope="col">Status</th>
                  <th scope="col">Created</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((workspace) => (
                  <tr key={workspace._id}>
                    <td>
                      <Cell primary={workspace.name} secondary={TYPE_LABEL[workspace.type]} to={`/admin/workspaces/${workspace._id}`} />
                    </td>
                    <td>
                      {workspace.owner ? (
                        <Cell primary={workspace.owner.name} secondary={workspace.owner.email} to={`/admin/users/${workspace.owner._id}`} />
                      ) : (
                        "—"
                      )}
                    </td>
                    <td>
                      <PlanStatus access={workspace.access} />
                    </td>
                    <td className="adm-num">{workspace.members}</td>
                    <td className="adm-num">{workspace.websites}</td>
                    <td className="adm-num">{workspace.forms}</td>
                    <td>
                      <WorkspaceStatus status={workspace.status} />
                    </td>
                    <td>{formatDate(workspace.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {data && (
          <Pagination page={data.page} totalPages={data.totalPages} total={data.total} noun="workspaces" onChange={(next) => update({ page: next })} />
        )}
      </Card>
    </div>
  );
}

export default AdminWorkspaces;
