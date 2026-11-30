import { Bell, BellOff, CheckCheck } from "lucide-react";

import { cn } from "../../lib/cn";
import { formatTimeAgo } from "../../lib/format";
import { EmptyState, Skeleton } from "../design/Feedback";
import IconButton from "../design/IconButton";
import IconChip from "../design/IconChip";
import Popover from "../design/Popover";
import { ALERT_TYPE_META } from "./alertMeta";
import "./navigation.css";

// ==========================================
// NOTIFICATION BELL
// ==========================================
// Shows recent alerts for the active workspace. Read/unread state is kept
// in this browser only (no backend support yet) and the panel says so.

function NotificationBell({
  items = [],
  unreadCount = 0,
  status = "ready",
  error,
  onOpenItem,
  onMarkAllRead,
  onViewAll,
}) {
  return (
    <Popover
      label="Notifications"
      width={380}
      panelClassName="nav-bell__panel"
      trigger={(props) => (
        <IconButton
          icon={Bell}
          label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : "Notifications"}
          dot={unreadCount > 0}
          {...props}
        />
      )}
    >
      {({ close }) => (
        <div className="nav-bell">
          <header className="nav-bell__header">
            <div>
              <h2 className="nav-bell__title">Notifications</h2>
              <p className="nav-bell__subtitle">
                {unreadCount > 0 ? `${unreadCount} unread` : "You're all caught up"}
              </p>
            </div>
            {unreadCount > 0 && (
              <button type="button" className="nav-bell__action" onClick={onMarkAllRead}>
                <CheckCheck aria-hidden="true" />
                Mark all read
              </button>
            )}
          </header>

          <div className="nav-bell__body">
            {status === "loading" && (
              <ul className="nav-bell__list" aria-busy="true">
                {[0, 1, 2].map((key) => (
                  <li key={key} className="nav-bell__skeleton">
                    <Skeleton rounded="pill" style={{ width: 40, height: 40 }} />
                    <span>
                      <Skeleton style={{ width: "70%", height: 12 }} />
                      <Skeleton style={{ width: "40%", height: 10, marginTop: 8 }} />
                    </span>
                  </li>
                ))}
              </ul>
            )}

            {status === "error" && (
              <EmptyState compact icon={BellOff} title="Couldn't load alerts" description={error} />
            )}

            {status !== "loading" && status !== "error" && items.length === 0 && (
              <EmptyState
                compact
                icon={Bell}
                title="No alerts yet"
                description="Downtime, recovery and SSL alerts for this workspace will appear here."
              />
            )}

            {status !== "loading" && status !== "error" && items.length > 0 && (
              <ul className="nav-bell__list">
                {items.map((item) => {
                  const meta = ALERT_TYPE_META[item.type] || ALERT_TYPE_META.website_down;
                  return (
                    <li key={item._id}>
                      <button
                        type="button"
                        className={cn("nav-bell__item", !item.isRead && "is-unread")}
                        onClick={() => {
                          onOpenItem?.(item);
                          close();
                        }}
                      >
                        <IconChip icon={meta.icon} tone={meta.tone} shape="rounded" />
                        <span className="nav-bell__item-text">
                          <span className="nav-bell__item-title">{item.title}</span>
                          <span className="nav-bell__item-meta">
                            {item.website?.name || item.website?.url || meta.label} ·{" "}
                            {formatTimeAgo(item.createdAt)}
                          </span>
                        </span>
                        {!item.isRead && (
                          <span className="nav-bell__unread-dot">
                            <span className="ll-visually-hidden">Unread</span>
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <footer className="nav-bell__footer">
            <p className="nav-bell__note">Read status is saved in this browser only.</p>
            <button
              type="button"
              className="nav-bell__action"
              onClick={() => {
                close();
                onViewAll?.();
              }}
            >
              View all alerts
            </button>
          </footer>
        </div>
      )}
    </Popover>
  );
}

export default NotificationBell;
