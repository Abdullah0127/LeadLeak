import { Users } from "lucide-react";

import Card from "../../components/design/Card";
import { EmptyState, StatusPill } from "../../components/design/Feedback";
import { Cell, ErrorNote, FilterChips, Pagination, SearchField, TableSkeleton, UserStatus } from "../../components/admin/adminUi";
import { useAdminData, useQueryState } from "../../components/admin/adminMeta";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";
import { formatDate, formatTimeAgo } from "../../lib/format";

// ==========================================
// ADMIN: USERS (/admin/users)
// ==========================================
// Filters live in the URL, so the browser's back button and shared links
// keep them.

const STATUS_FILTERS = [
  { id: "", label: "All" },
  { id: "active", label: "Active" },
  { id: "unverified", label: "Unconfirmed email" },
  { id: "suspended", label: "Suspended" },
  { id: "deleted", label: "Deleted" },
];

function AdminUsers() {
  useDocumentTitle("Users · Admin");
  const [params, update] = useQueryState();
  const q = params.get("q") || "";
  const status = params.get("status") || "";
  const page = Number(params.get("page")) || 1;

  const query = new URLSearchParams({ page: String(page), limit: "25" });
  if (q) query.set("q", q);
  if (status) query.set("status", status);
  const { data, error, loading, reload } = useAdminData(`/admin/users?${query}`);

  return (
    <div className="adm-page">
      <Card padding="md">
        <div className="adm-toolbar">
          <SearchField value={q} onChange={(value) => update({ q: value })} placeholder="Search name, email or user ID" label="Search users" />
          <FilterChips options={STATUS_FILTERS} value={status} onChange={(value) => update({ status: value })} label="Account status" />
        </div>

        <ErrorNote message={error} onRetry={reload} />

        {!data && !error && <TableSkeleton />}

        {data && data.items.length === 0 && (
          <EmptyState compact icon={Users} title="No users found" description={q ? `Nothing matches "${q}".` : "No accounts with this status."} />
        )}

        {data && data.items.length > 0 && (
          <div className={loading ? "adm-table-wrap is-loading" : "adm-table-wrap"}>
            <table className="adm-table">
              <thead>
                <tr>
                  <th scope="col">User</th>
                  <th scope="col">Status</th>
                  <th scope="col">Workspaces</th>
                  <th scope="col">Signed up</th>
                  <th scope="col">Last login</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((user) => (
                  <tr key={user._id}>
                    <td>
                      <Cell primary={user.name} secondary={user.email} to={`/admin/users/${user._id}`} />
                    </td>
                    <td>
                      <span className="adm-pills">
                        <UserStatus status={user.status} />
                        {!user.emailVerified && user.status === "active" && <StatusPill size="sm" tone="warning" label="Unconfirmed" />}
                        {user.isPlatformAdmin && <StatusPill size="sm" tone="info" label="Admin" />}
                      </span>
                    </td>
                    <td className="adm-num">{user.workspaces}</td>
                    <td>{formatDate(user.createdAt)}</td>
                    <td className="adm-muted">{user.lastLoginAt ? formatTimeAgo(user.lastLoginAt) : "Never"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {data && (
          <Pagination page={data.page} totalPages={data.totalPages} total={data.total} noun="users" onChange={(next) => update({ page: next })} />
        )}
      </Card>
    </div>
  );
}

export default AdminUsers;
