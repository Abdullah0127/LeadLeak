import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import { Activity, Globe, Plus, Search, ServerCrash, ShieldCheck, Trash2 } from "lucide-react";

import Button from "../components/design/Button";
import Card from "../components/design/Card";
import ConfirmDialog from "../components/design/ConfirmDialog";
import { Badge, EmptyState, Skeleton } from "../components/design/Feedback";
import { Input, Select } from "../components/design/Field";
import StatCard from "../components/design/StatCard";
import Tabs from "../components/design/Tabs";
import AddWebsiteForm from "../components/websites/AddWebsiteForm";
import EditWebsiteModal from "../components/websites/EditWebsiteModal";
import WebsiteCard from "../components/websites/WebsiteCard";
import { getAvailability, hasIssue, isVerified, severityRank } from "../components/websites/websiteStatus";
import { useToast } from "../context/ToastContext";
import { apiRequest } from "../lib/api";
import "./Websites.css";

// ==========================================
// WEBSITES PAGE
// ==========================================
// Same API calls as the previous page:
//   GET    /websites/organization/:organizationId
//   GET    /monitoring/:id/history?page=1&limit=1   (latest check, verified only)
//   POST   /websites
//   PATCH  /websites/:id
//   DELETE /websites/:id                            (archives on the server)
//   PATCH  /websites/:id/monitoring
//   POST   /monitoring/:id/check
//   POST   /verification/:id/start | /verify

const FILTERS = [
  { id: "all", label: "All" },
  { id: "monitoring", label: "Monitoring" },
  { id: "unverified", label: "Needs verification" },
  { id: "issues", label: "Issues" },
];

function Websites() {
  const { organization } = useOutletContext();
  const organizationId = organization?._id;
  const navigate = useNavigate();
  const toast = useToast();
  const urlInputRef = useRef(null);

  const [websites, setWebsites] = useState([]);
  const [checks, setChecks] = useState({}); // websiteId → latest check | null
  const [checksLoading, setChecksLoading] = useState({});
  const [status, setStatus] = useState("loading"); // loading | ready | error
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState({}); // websiteId → action
  const [verification, setVerification] = useState({}); // websiteId → { metaTag, … }

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [sort, setSort] = useState("newest");

  const [editing, setEditing] = useState(null);
  const [archiving, setArchiving] = useState(null);

  // ------------------------------------------
  // DATA LOADING
  // ------------------------------------------
  const loadLatestCheck = useCallback(async (websiteId) => {
    setChecksLoading((current) => ({ ...current, [websiteId]: true }));
    try {
      const data = await apiRequest(`/monitoring/${websiteId}/history?page=1&limit=1`);
      setChecks((current) => ({ ...current, [websiteId]: data.history?.checks?.[0] || null }));
    } catch {
      // Keep the card usable without monitoring data.
      setChecks((current) => ({ ...current, [websiteId]: null }));
    } finally {
      setChecksLoading((current) => ({ ...current, [websiteId]: false }));
    }
  }, []);

  const loadWebsites = useCallback(async () => {
    if (!organizationId) return;
    try {
      const data = await apiRequest(`/websites/organization/${organizationId}`);
      const list = data.websites || [];
      setWebsites(list);
      setLoadError("");
      setStatus("ready");
      await Promise.all(list.filter(isVerified).map((website) => loadLatestCheck(website._id)));
    } catch (error) {
      if (error.status === 401) return; // handled globally (redirect to login)
      setLoadError(error.message || "Unable to load websites.");
      setStatus("error");
    }
  }, [organizationId, loadLatestCheck]);

  useEffect(() => {
    // Data fetch: state is only set after the response arrives
    // (lint's set-state-in-effect warning here is a known false positive).
    loadWebsites();
  }, [loadWebsites]);

  // ------------------------------------------
  // ACTION HELPER
  // ------------------------------------------
  const runAction = async (websiteId, action, task) => {
    setBusy((current) => ({ ...current, [websiteId]: action }));
    try {
      return await task();
    } finally {
      setBusy((current) => ({ ...current, [websiteId]: "" }));
    }
  };

  // ------------------------------------------
  // ACTIONS
  // ------------------------------------------
  const handleAdd = async ({ name, url }) => {
    const data = await apiRequest("/websites", {
      method: "POST",
      body: { name, url, organizationId },
    });
    toast.success("Website added", { description: "Next, verify ownership to start monitoring." });
    await loadWebsites();
    return data;
  };

  const handleSave = async (changes) => {
    const website = editing;
    await runAction(website._id, "edit", async () => {
      await apiRequest(`/websites/${website._id}`, { method: "PATCH", body: changes });
      setEditing(null);
      toast.success("Website updated", {
        description: changes.url ? "The new address needs to be verified again." : undefined,
      });
      await loadWebsites();
    });
  };

  const handleArchive = async () => {
    const website = archiving;
    try {
      await runAction(website._id, "archive", async () => {
        await apiRequest(`/websites/${website._id}`, { method: "DELETE" });
      });
      setArchiving(null);
      toast.success("Website archived", { description: `${website.name || website.url} was removed from this workspace.` });
      await loadWebsites();
    } catch (error) {
      toast.error("Couldn't archive website", { description: error.message });
    }
  };

  const handleToggleMonitoring = async (website, enabled) => {
    try {
      await runAction(website._id, "monitoring", () =>
        apiRequest(`/websites/${website._id}/monitoring`, { method: "PATCH", body: { enabled } }),
      );
      toast.success(enabled ? "Monitoring turned on" : "Monitoring turned off", {
        description: enabled ? "LeadLeak checks this website every five minutes." : undefined,
      });
      await loadWebsites();
    } catch (error) {
      toast.error("Couldn't update monitoring", { description: error.message });
    }
  };

  const handleCheckNow = async (website) => {
    try {
      const data = await runAction(website._id, "check", () =>
        apiRequest(`/monitoring/${website._id}/check`, { method: "POST" }),
      );
      const result = data.result?.status;
      const toastFn = result === "up" ? toast.success : result === "down" ? toast.error : toast.info;
      toastFn(
        result === "up" ? "Website is online" : result === "down" ? "Website is down" : "Check completed",
        { description: data.result?.errorMessage || undefined },
      );
      await loadWebsites();
    } catch (error) {
      toast.error("Couldn't check website", { description: error.message });
    }
  };

  const handleStartVerification = async (website) => {
    try {
      const data = await runAction(website._id, "start", () =>
        apiRequest(`/verification/${website._id}/start`, { method: "POST" }),
      );
      setVerification((current) => ({ ...current, [website._id]: data.verification }));
      await loadWebsites();
    } catch (error) {
      toast.error("Couldn't create verification tag", { description: error.message });
    }
  };

  const handleVerify = async (website) => {
    try {
      const data = await runAction(website._id, "verify", () =>
        apiRequest(`/verification/${website._id}/verify`, { method: "POST" }),
      );
      setVerification((current) => {
        const next = { ...current };
        delete next[website._id];
        return next;
      });
      toast.success("Ownership verified", { description: data.message });
    } catch (error) {
      toast.error("Verification failed", { description: error.message });
    }
    await loadWebsites();
  };

  // ------------------------------------------
  // DERIVED DATA
  // ------------------------------------------
  const counts = useMemo(() => {
    const verified = websites.filter(isVerified).length;
    const monitoring = websites.filter((website) => website.isMonitoringEnabled).length;
    const down = websites.filter((website) => getAvailability(website, checks[website._id])?.key === "down").length;
    return { total: websites.length, verified, monitoring, down };
  }, [websites, checks]);

  const visibleWebsites = useMemo(() => {
    const term = query.trim().toLowerCase();
    const filtered = websites.filter((website) => {
      if (term && !`${website.name} ${website.url}`.toLowerCase().includes(term)) return false;
      if (filter === "monitoring") return website.isMonitoringEnabled;
      if (filter === "unverified") return !isVerified(website);
      if (filter === "issues") return hasIssue(website, checks[website._id]);
      return true;
    });

    const sorted = [...filtered];
    if (sort === "name") {
      sorted.sort((a, b) => (a.name || a.url).localeCompare(b.name || b.url));
    } else if (sort === "status") {
      sorted.sort((a, b) => severityRank(a, checks[a._id]) - severityRank(b, checks[b._id]));
    } // "newest" keeps the server order (createdAt descending)
    return sorted;
  }, [websites, checks, query, filter, sort]);

  // ------------------------------------------
  // RENDER
  // ------------------------------------------
  const loading = status === "loading";

  return (
    <div className="ws-page">
      {/* STATISTICS */}
      <section className="ws-stats" aria-label="Website summary">
        <StatCard compact tilt={false} icon={Globe} tone="lavender" label="Total websites" value={counts.total} loading={loading} />
        <StatCard compact tilt={false} icon={ShieldCheck} tone="blue" label="Verified" value={counts.verified} loading={loading} />
        <StatCard compact tilt={false} icon={Activity} tone="cyan" label="Monitoring" value={counts.monitoring} loading={loading} />
        <StatCard
          compact
          tilt={false}
          icon={ServerCrash}
          tone={counts.down > 0 ? "danger" : "pink"}
          label="Down now"
          value={counts.down}
          loading={loading}
        />
      </section>

      {/* ADD WEBSITE */}
      <AddWebsiteForm onAdd={handleAdd} urlInputRef={urlInputRef} />

      {/* WEBSITE LIST */}
      <Card variant="container" padding="md" className="ws-list" aria-labelledby="ws-list-title">
        <div className="ws-list__header">
          <div className="ws-list__heading">
            <h2 id="ws-list-title" className="ws-list__title">
              Your websites
            </h2>
            {!loading && <Badge tone="accent">{counts.total}</Badge>}
          </div>

          <div className="ws-list__controls">
            <Input
              className="ws-list__search"
              icon={Search}
              type="search"
              placeholder="Search by name or URL"
              aria-label="Search websites"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <Select
              className="ws-list__sort"
              aria-label="Sort websites"
              value={sort}
              onChange={(event) => setSort(event.target.value)}
            >
              <option value="newest">Newest first</option>
              <option value="name">Name (A–Z)</option>
              <option value="status">Problems first</option>
            </Select>
          </div>
        </div>

        <Tabs
          className="ws-list__filters"
          label="Filter websites"
          idPrefix="ws-filter"
          size="sm"
          value={filter}
          onChange={setFilter}
          items={FILTERS}
        />

        <div role="tabpanel" id={`ws-filter-panel-${filter}`} aria-labelledby={`ws-filter-tab-${filter}`}>
          {loading && (
            <div className="ws-grid" aria-busy="true">
              {[0, 1, 2, 3].map((key) => (
                <Skeleton key={key} rounded="md" className="ws-card-skeleton" />
              ))}
            </div>
          )}

          {status === "error" && (
            <EmptyState
              icon={ServerCrash}
              title="We couldn't load your websites"
              description={loadError}
              action={<Button onClick={loadWebsites}>Try again</Button>}
            />
          )}

          {status === "ready" && websites.length === 0 && (
            <EmptyState
              icon={Globe}
              title="No websites yet"
              description="Add your first website above. Once its ownership is verified, LeadLeak checks it every five minutes."
              action={
                <Button icon={Plus} onClick={() => urlInputRef.current?.focus()}>
                  Add your first website
                </Button>
              }
            />
          )}

          {status === "ready" && websites.length > 0 && visibleWebsites.length === 0 && (
            <EmptyState
              compact
              icon={Search}
              title="No websites match"
              description="Try a different search or filter."
              action={
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setQuery("");
                    setFilter("all");
                  }}
                >
                  Clear filters
                </Button>
              }
            />
          )}

          {status === "ready" && visibleWebsites.length > 0 && (
            <div className="ws-grid">
              {visibleWebsites.map((website) => (
                <WebsiteCard
                  key={website._id}
                  website={website}
                  check={checks[website._id]}
                  checkLoading={Boolean(checksLoading[website._id]) && checks[website._id] === undefined}
                  busyAction={busy[website._id]}
                  verification={verification[website._id]}
                  onOpen={() => navigate(`/websites/${website._id}`)}
                  onEdit={() => setEditing(website)}
                  onArchive={() => setArchiving(website)}
                  onToggleMonitoring={(enabled) => handleToggleMonitoring(website, enabled)}
                  onCheckNow={() => handleCheckNow(website)}
                  onStartVerification={() => handleStartVerification(website)}
                  onVerify={() => handleVerify(website)}
                  onCopyError={() => toast.error("Copy failed", { description: "Select the tag and copy it manually." })}
                />
              ))}
            </div>
          )}
        </div>
      </Card>

      <EditWebsiteModal website={editing} onClose={() => setEditing(null)} onSave={handleSave} />

      <ConfirmDialog
        open={Boolean(archiving)}
        onClose={() => setArchiving(null)}
        onConfirm={handleArchive}
        loading={archiving ? busy[archiving._id] === "archive" : false}
        icon={Trash2}
        title={`Archive ${archiving?.name || "this website"}?`}
        description="The website is removed from this workspace."
        confirmLabel="Archive website"
        consequences={
          <>
            Archiving:
            <ul>
              <li>stops monitoring and alerts for this website</li>
              <li>removes it from your website list</li>
              <li>keeps its past checks and alerts on the server</li>
            </ul>
          </>
        }
      />
    </div>
  );
}

export default Websites;
