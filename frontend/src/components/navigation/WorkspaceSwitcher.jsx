import { Building2, ChevronsUpDown, Plus, Settings2 } from "lucide-react";

import { cn } from "../../lib/cn";
import Avatar from "../design/Avatar";
import Dropdown, { DropdownItem, DropdownLabel, DropdownSeparator } from "../design/Dropdown";
import "./navigation.css";

// ==========================================
// WORKSPACE SWITCHER
// ==========================================
// Lists the user's active workspaces, marks the current one, and offers
// Create / Manage actions. `onManage` is optional: when missing, the item
// is shown disabled because the management page does not exist yet.

const TYPE_LABELS = {
  business: "Business",
  developer: "Developer",
  agency: "Agency",
};

const ROLE_LABELS = {
  owner: "Owner",
  admin: "Admin",
  member: "Member",
};

function WorkspaceSwitcher({
  workspaces = [],
  activeWorkspace,
  onSwitch,
  onCreate,
  onManage,
  compact = false,
  loading = false,
}) {
  const name = activeWorkspace?.name || (loading ? "Loading…" : "No workspace");
  const meta = activeWorkspace
    ? [TYPE_LABELS[activeWorkspace.type], ROLE_LABELS[activeWorkspace.role]].filter(Boolean).join(" · ")
    : "";

  return (
    <Dropdown
      label="Switch workspace"
      width={compact ? 280 : undefined}
      className={cn("nav-switcher", compact && "nav-switcher--compact")}
      panelClassName="nav-switcher__panel"
      trigger={(props) => (
        <button
          type="button"
          className="nav-switcher__trigger"
          aria-label={`Current workspace: ${name}. Switch workspace`}
          {...props}
        >
          <Avatar name={activeWorkspace?.name || "?"} shape="rounded" size="sm" />
          {!compact && (
            <>
              <span className="nav-switcher__text">
                <span className="nav-switcher__name">{name}</span>
                {meta && <span className="nav-switcher__meta">{meta}</span>}
              </span>
              <ChevronsUpDown className="nav-switcher__chevron" aria-hidden="true" />
            </>
          )}
        </button>
      )}
    >
      {({ close }) => (
        <>
          <DropdownLabel>Your workspaces</DropdownLabel>
          {workspaces.map((workspace) => (
            <DropdownItem
              key={workspace._id}
              selected={workspace._id === activeWorkspace?._id}
              description={[TYPE_LABELS[workspace.type], ROLE_LABELS[workspace.role]]
                .filter(Boolean)
                .join(" · ")}
              onSelect={() => {
                onSwitch?.(workspace._id);
                close();
              }}
            >
              {workspace.name}
            </DropdownItem>
          ))}
          <DropdownSeparator />
          <DropdownItem
            icon={Plus}
            onSelect={() => {
              close();
              onCreate?.();
            }}
          >
            Create workspace
          </DropdownItem>
          <DropdownItem
            icon={onManage ? Settings2 : Building2}
            disabled={!onManage}
            description={onManage ? undefined : "Coming soon"}
            onSelect={() => {
              close();
              onManage?.();
            }}
          >
            Manage workspaces
          </DropdownItem>
        </>
      )}
    </Dropdown>
  );
}

export default WorkspaceSwitcher;
