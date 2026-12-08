import { useNavigate } from "react-router-dom";
import { ChevronUp, LogOut, UserRound } from "lucide-react";

import { cn } from "../../lib/cn";
import Avatar from "../design/Avatar";
import Dropdown, { DropdownItem, DropdownSeparator } from "../design/Dropdown";
import "./navigation.css";

// ==========================================
// USER CARD (sidebar footer)
// ==========================================

function UserCard({ user, onLogout, compact = false }) {
  const name = user?.name || "Account";
  const navigate = useNavigate();

  return (
    <Dropdown
      label="Account menu"
      className={cn("nav-user", compact && "nav-user--compact")}
      panelClassName="ui-dropdown__panel--up nav-user__panel"
      trigger={(props) => (
        <button
          type="button"
          className="nav-user__trigger"
          aria-label={`Account: ${name}. Open account menu`}
          {...props}
        >
          <Avatar name={name} size="md" />
          {!compact && (
            <>
              <span className="nav-user__text">
                <span className="nav-user__name">{name}</span>
                {user?.email && <span className="nav-user__email">{user.email}</span>}
              </span>
              <ChevronUp className="nav-user__chevron" aria-hidden="true" />
            </>
          )}
        </button>
      )}
    >
      {({ close }) => (
        <>
          <DropdownItem
            icon={UserRound}
            onSelect={() => {
              close();
              navigate("/settings");
            }}
          >
            Account settings
          </DropdownItem>
          <DropdownSeparator />
          <DropdownItem
            icon={LogOut}
            tone="danger"
            onSelect={() => {
              close();
              onLogout?.();
            }}
          >
            Log out
          </DropdownItem>
        </>
      )}
    </Dropdown>
  );
}

export default UserCard;
