import { useId, useState } from "react";
import {
  ArrowUpRight,
  ChevronDown,
  ExternalLink,
  Globe,
  MoreHorizontal,
  Pencil,
  RefreshCw,
  ShieldAlert,
  Trash2,
  TriangleAlert,
} from "lucide-react";

import { cn } from "../../lib/cn";
import { formatDateTime, formatMs, formatTimeAgo } from "../../lib/format";
import Button from "../design/Button";
import Dropdown, { DropdownItem, DropdownSeparator } from "../design/Dropdown";
import { Skeleton, StatusPill } from "../design/Feedback";
import IconButton from "../design/IconButton";
import IconChip from "../design/IconChip";
import Switch from "../design/Switch";
import VerificationPanel from "./VerificationPanel";
import {
  getAvailability,
  getMonitoringMeta,
  getSslMeta,
  getVerificationMeta,
  isVerified,
} from "./websiteStatus";
import "./websites.css";

// ==========================================
// WEBSITE CARD
// ==========================================
// Compact monitoring card:
//   header   → icon, name, URL, status pills, actions
//   verified → metric strip, latest error, monitoring toggle, check now,
//              collapsible details (SSL expiry, timestamps, SSL info)
//   pending  → verification panel

const CHIP_TONE = { up: "cyan", down: "danger", unconfirmed: "warning", unchecked: "blue" };

function Metric({ label, children, hint }) {
  return (
    <div className="ws-metric">
      <dt className="ws-metric__label">{label}</dt>
      <dd className="ws-metric__value" title={hint}>
        {children}
      </dd>
    </div>
  );
}

function WebsiteCard({
  website,
  check,
  checkLoading,
  busyAction,
  verification,
  onOpen,
  onEdit,
  onArchive,
  onToggleMonitoring,
  onCheckNow,
  onStartVerification,
  onVerify,
  onCopyError,
}) {
  const [expanded, setExpanded] = useState(false);
  const detailsId = useId();

  const verified = isVerified(website);
  const verificationMeta = getVerificationMeta(website);
  const monitoringMeta = getMonitoringMeta(website);
  const availability = getAvailability(website, check);
  const ssl = getSslMeta(check);
  const checkedAt = check?.checkedAt || website.lastCheckedAt;
  const isBusy = Boolean(busyAction);

  const chipTone = verified ? CHIP_TONE[availability?.key] || "blue" : "lavender";

  return (
    <article
      className={cn(
        "ws-card",
        availability?.key === "down" && "ws-card--down",
        !verified && "ws-card--pending",
      )}
      aria-labelledby={`${detailsId}-name`}
    >
      {/* ------------------------------------------
          HEADER
          ------------------------------------------ */}
      <header className="ws-card__header">
        <IconChip icon={Globe} tone={chipTone} shape="rounded" size="md" />

        <div className="ws-card__identity">
          <h3 id={`${detailsId}-name`} className="ws-card__name">
            {website.name || website.url}
          </h3>
          <a
            href={website.url}
            target="_blank"
            rel="noopener noreferrer"
            className="ws-card__url"
          >
            {website.url.replace(/^https?:\/\//, "")}
            <ExternalLink aria-hidden="true" />
            <span className="ll-visually-hidden"> (opens in a new tab)</span>
          </a>
        </div>

        <div className="ws-card__actions">
          <Button
            variant="ghost"
            size="sm"
            iconRight={ArrowUpRight}
            onClick={onOpen}
            className="ws-card__details-btn"
          >
            Details
          </Button>
          <Dropdown
            label={`Actions for ${website.name || website.url}`}
            align="end"
            trigger={(props) => (
              <IconButton icon={MoreHorizontal} size="sm" label="More actions" disabled={isBusy} {...props} />
            )}
          >
            {({ close }) => (
              <>
                <DropdownItem
                  icon={ArrowUpRight}
                  onSelect={() => {
                    close();
                    onOpen();
                  }}
                >
                  View details
                </DropdownItem>
                <DropdownItem
                  icon={Pencil}
                  onSelect={() => {
                    close();
                    onEdit();
                  }}
                >
                  Edit website
                </DropdownItem>
                <DropdownSeparator />
                <DropdownItem
                  icon={Trash2}
                  tone="danger"
                  onSelect={() => {
                    close();
                    onArchive();
                  }}
                >
                  Archive website
                </DropdownItem>
              </>
            )}
          </Dropdown>
        </div>
      </header>

      <div className="ws-card__pills">
        <StatusPill size="sm" tone={verificationMeta.tone} label={verificationMeta.label} />
        {verified && (
          <StatusPill size="sm" tone={monitoringMeta.tone} label={monitoringMeta.label} pulse={monitoringMeta.pulse} />
        )}
      </div>

      {/* ------------------------------------------
          VERIFIED: MONITORING SUMMARY
          ------------------------------------------ */}
      {verified && (
        <>
          <dl className="ws-card__metrics" aria-busy={checkLoading || undefined}>
            {checkLoading ? (
              [0, 1, 2, 3].map((key) => (
                <div key={key} className="ws-metric">
                  <Skeleton style={{ width: 60, height: 10 }} />
                  <Skeleton style={{ width: 80, height: 18, marginTop: 8 }} />
                </div>
              ))
            ) : (
              <>
                <Metric label="Status" hint={availability?.hint}>
                  <StatusPill size="sm" tone={availability.tone} label={availability.label} />
                </Metric>
                <Metric label="Response">{formatMs(check?.responseTime)}</Metric>
                <Metric label="HTTP">{check?.httpStatusCode ?? "—"}</Metric>
                <Metric label="SSL">
                  <StatusPill size="sm" tone={ssl.tone} label={ssl.label} />
                </Metric>
              </>
            )}
          </dl>

          {!checkLoading && check?.errorMessage && (
            <p className="ws-card__error" role="note">
              <TriangleAlert aria-hidden="true" />
              <span>
                <strong>Latest error:</strong> {check.errorMessage}
              </span>
            </p>
          )}

          <footer className="ws-card__footer">
            <Switch
              className="ws-card__switch"
              label="Monitoring"
              description={checkedAt ? `Last checked ${formatTimeAgo(checkedAt)}` : "Not checked yet"}
              checked={website.isMonitoringEnabled}
              disabled={isBusy}
              onChange={onToggleMonitoring}
            />
            <div className="ws-card__footer-actions">
              <Button
                variant="secondary"
                size="sm"
                icon={RefreshCw}
                loading={busyAction === "check"}
                disabled={isBusy && busyAction !== "check"}
                onClick={onCheckNow}
              >
                {busyAction === "check" ? "Checking…" : "Check now"}
              </Button>
              <button
                type="button"
                className="ws-card__toggle"
                aria-expanded={expanded}
                aria-controls={`${detailsId}-details`}
                onClick={() => setExpanded((value) => !value)}
              >
                {expanded ? "Hide details" : "More details"}
                <ChevronDown aria-hidden="true" />
              </button>
            </div>
          </footer>

          {expanded && (
            <div id={`${detailsId}-details`} className="ws-card__details">
              <dl className="ws-card__detail-list">
                <div>
                  <dt>Last checked</dt>
                  <dd>{checkedAt ? formatDateTime(checkedAt) : "Not checked yet"}</dd>
                </div>
                <div>
                  <dt>SSL expires</dt>
                  <dd>
                    {check?.sslExpiresAt
                      ? `${formatDateTime(check.sslExpiresAt)}${ssl.daysLeft != null ? ` (${ssl.daysLeft} days)` : ""}`
                      : "Not available"}
                  </dd>
                </div>
                <div>
                  <dt>Verified</dt>
                  <dd>{website.verifiedAt ? formatDateTime(website.verifiedAt) : "—"}</dd>
                </div>
                <div>
                  <dt>Monitored URL</dt>
                  <dd className="ws-card__mono">{check?.monitoredUrl || website.monitoringUrl || website.url}</dd>
                </div>
              </dl>
              {check?.sslError && (
                <p className="ws-card__ssl-note">
                  <ShieldAlert aria-hidden="true" />
                  <span>
                    <strong>SSL information:</strong> {check.sslError}
                  </span>
                </p>
              )}
              {!check && (
                <p className="ws-card__hint">
                  No checks recorded yet. Use <strong>Check now</strong> to run the first one.
                </p>
              )}
            </div>
          )}
        </>
      )}

      {/* ------------------------------------------
          NOT VERIFIED: VERIFICATION
          ------------------------------------------ */}
      {!verified && (
        <VerificationPanel
          website={website}
          verification={verification}
          busyAction={busyAction}
          onStart={onStartVerification}
          onVerify={onVerify}
          onCopyError={onCopyError}
        />
      )}

      {isBusy && busyAction !== "check" && busyAction !== "start" && busyAction !== "verify" && (
        <span className="ll-visually-hidden" role="status">
          Working…
        </span>
      )}
    </article>
  );
}

export default WebsiteCard;
