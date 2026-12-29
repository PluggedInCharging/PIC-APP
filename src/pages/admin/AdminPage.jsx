import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { pushStatus, enablePush, disablePush } from "../../lib/push";
import { isSupabaseConfigured } from "../../supabase/client";
import { useStations } from "../../hooks/useStations";
import { useAuth } from "../../hooks/useAuth";
import { useRequests } from "../../hooks/useRequests";
import MapView from "../../components/MapView";

// ------------------------------------------------------------------
// Admin gate:
//  - Supabase configured -> real Supabase Auth (email/password), and
//    RLS (see supabase/schema.sql §4) only allows writes from a signed-in
//    admin. Create the admin user in the Supabase Dashboard
//    (Authentication > Users > Add user) — there is no public sign-up.
//  - Supabase NOT configured -> a client-side passcode (VITE_ADMIN_PASSCODE)
//    just so the screen is explorable in demo mode. Never real security.
// ------------------------------------------------------------------
const PASSCODE = import.meta.env.VITE_ADMIN_PASSCODE || "changeme";

export default function AdminPage() {
  const { session, loading, signIn, signOut } = useAuth();
  const [passcodeAuthed, setPasscodeAuthed] = useState(false);
  const [pass, setPass] = useState("");

  if (isSupabaseConfigured) {
    if (loading) {
      return (
        <div className="flex h-[100dvh] items-center justify-center bg-ground text-sm text-muted">
          Loading…
        </div>
      );
    }
    if (!session) return <LoginGate signIn={signIn} />;
    return (
      <Dashboard
        adminEmail={session.user.email}
        onSignOut={signOut}
      />
    );
  }

  if (!passcodeAuthed) {
    return (
      <PasscodeGate
        pass={pass}
        setPass={setPass}
        onSubmit={(e) => {
          e.preventDefault();
          setPasscodeAuthed(pass === PASSCODE);
        }}
      />
    );
  }
  return <Dashboard onSignOut={() => setPasscodeAuthed(false)} />;
}

function LoginGate({ signIn }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    const { error: err } = await signIn(email, password);
    if (err) setError(err.message);
    setSubmitting(false);
  }

  return (
    <div className="flex h-[100dvh] items-center justify-center bg-ground px-6">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm rounded-3xl bg-surface p-6 shadow-[var(--shadow-card)]"
      >
        <h1 className="text-xl font-bold text-ink">Admin sign in</h1>
        <p className="mt-1 text-sm text-muted">
          Sign in to manage P.I.C. Points.
        </p>
        <input
          type="email"
          autoComplete="username"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Email"
          className="mt-4 w-full rounded-xl border border-line px-3.5 py-3 text-sm outline-none focus:border-brand-green"
        />
        <input
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Password"
          className="mt-2.5 w-full rounded-xl border border-line px-3.5 py-3 text-sm outline-none focus:border-brand-green"
        />
        {error && (
          <p className="mt-2 text-sm font-medium text-critical">{error}</p>
        )}
        <button
          disabled={submitting}
          className="mt-3 w-full rounded-2xl bg-raised py-3 text-sm font-semibold text-white disabled:opacity-60"
        >
          {submitting ? "Signing in…" : "Sign in"}
        </button>
        <Link
          to="/"
          className="mt-4 block text-center text-sm font-medium text-muted"
        >
          ← Back to map
        </Link>
      </form>
    </div>
  );
}

function PasscodeGate({ pass, setPass, onSubmit }) {
  return (
    <div className="flex h-[100dvh] items-center justify-center bg-ground px-6">
      <form
        onSubmit={onSubmit}
        className="w-full max-w-sm rounded-3xl bg-surface p-6 shadow-[var(--shadow-card)]"
      >
        <h1 className="text-xl font-bold text-ink">Admin access</h1>
        <p className="mt-1 text-sm text-muted">
          Enter the passcode to manage P.I.C. Points.
        </p>
        <input
          type="password"
          value={pass}
          onChange={(e) => setPass(e.target.value)}
          placeholder="Passcode"
          className="mt-4 w-full rounded-xl border border-line px-3.5 py-3 text-sm outline-none focus:border-brand-green"
        />
        <button className="mt-3 w-full rounded-2xl bg-raised py-3 text-sm font-semibold text-white">
          Unlock
        </button>
        <Link
          to="/"
          className="mt-4 block text-center text-sm font-medium text-muted"
        >
          ← Back to map
        </Link>
      </form>
    </div>
  );
}

function Dashboard({ adminEmail, onSignOut }) {
  const { stations } = useStations();
  const requestsApi = useRequests(true);
  const newCount = requestsApi.requests.filter((r) => r.status === "new").length;
  const [tab, setTab] = useState("points"); // points | map | requests

  return (
    <div className="min-h-[100dvh] bg-ground pb-12">
      <header className="safe-top bg-raised px-5 py-4 text-white">
        <div className="flex items-center justify-between">
          <h1 className="text-lg font-bold">P.I.C. Point Admin</h1>
          <Link to="/" className="text-sm font-medium text-white/80">
            View map →
          </Link>
        </div>
        <div className="mt-1 flex items-center justify-between">
          <p className="text-xs text-white/60">
            {adminEmail ? `Signed in as ${adminEmail}` : "Demo mode"}
          </p>
          <button
            onClick={onSignOut}
            className="text-xs font-semibold text-white/80"
          >
            {adminEmail ? "Sign out" : "Lock"}
          </button>
        </div>
      </header>

      <div className="mx-auto max-w-md px-5">
        {/* Tab switcher */}
        <div className="mt-4 flex gap-2">
          <TabPill active={tab === "points"} onClick={() => setTab("points")}>
            P.I.C. Points
          </TabPill>
          <TabPill active={tab === "map"} onClick={() => setTab("map")}>
            Map
          </TabPill>
          <TabPill active={tab === "requests"} onClick={() => setTab("requests")}>
            Requests
            {newCount > 0 && (
              <span className="ml-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-green px-1.5 text-[11px] font-bold text-ground">
                {newCount}
              </span>
            )}
          </TabPill>
        </div>

        <PushToggle />

        {tab === "points" && (
          <>
            {!isSupabaseConfigured && (
              <p className="mt-4 rounded-xl bg-warning/15 px-4 py-3 text-sm text-warning">
                Demo mode. The P.I.C. Points below are mock data.
              </p>
            )}

            <ManagedNote />

            <h2 className="mt-6 mb-2 font-semibold text-ink">
              P.I.C. Points ({stations.length})
            </h2>
            <ul className="space-y-2">
              {stations.map((s) => (
                <StationRow key={s.id} station={s} />
              ))}
            </ul>
          </>
        )}

        {tab === "map" && <AdminMap stations={stations} />}

        {tab === "requests" && <RequestsInbox {...requestsApi} />}
      </div>
    </div>
  );
}

// Stations are kept in the admin console now, so the app and the website
// always show the same list. This page only shows it.
function ManagedNote() {
  return (
    <p className="mt-4 rounded-2xl bg-surface px-4 py-3 text-sm text-muted shadow-[var(--shadow-card)]">
      To add, move or remove a P.I.C. Point, use{" "}
      <strong className="text-ink">Public map</strong> or{" "}
      <strong className="text-ink">Venues</strong> in your Plugged In admin.
      This app picks up the change within a minute.
    </p>
  );
}

function AdminMap({ stations }) {
  const [selected, setSelected] = useState(null);
  return (
    <div className="mt-4 overflow-hidden rounded-2xl bg-surface shadow-[var(--shadow-card)]">
      <div className="relative h-[60dvh] min-h-[360px]">
        <MapView
          stations={stations}
          selectedId={selected?.id}
          onSelectStation={setSelected}
          fitStations
          details
        />
      </div>
      <p className="px-4 py-3 text-xs text-muted">
        Tap a pin to see its details. A numbered circle means several points are
        close together, so tap it to zoom in.
      </p>
    </div>
  );
}

function PushToggle() {
  const [status, setStatus] = useState("loading"); // loading|unsupported|denied|enabled|off|working
  const [error, setError] = useState("");

  useEffect(() => {
    pushStatus().then(setStatus);
  }, []);

  async function enable() {
    setError("");
    setStatus("working");
    try {
      await enablePush();
      setStatus("enabled");
    } catch (e) {
      setError(e.message);
      setStatus("off");
    }
  }
  async function disable() {
    setStatus("working");
    try {
      await disablePush();
    } catch {
      // ignore
    }
    setStatus("off");
  }

  if (status === "loading") return null;

  if (status === "unsupported") {
    return (
      <div className="mt-3 rounded-xl bg-warning/15 px-4 py-2.5 text-xs text-warning">
        Alerts aren't supported on this browser. On iPhone, install the app to
        your Home Screen first, then enable them here.
      </div>
    );
  }

  const enabled = status === "enabled";
  return (
    <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl bg-surface px-4 py-3 shadow-[var(--shadow-card)]">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-ink">Alerts on this device</p>
        <p className="text-xs text-muted">
          {enabled
            ? "On — you'll get a push when a request comes in."
            : status === "denied"
              ? "Blocked. Allow notifications for this site in your browser settings."
              : "Get a push notification for new station requests."}
        </p>
        {error && <p className="mt-1 text-xs text-critical">{error}</p>}
      </div>
      {status !== "denied" && (
        <button
          onClick={enabled ? disable : enable}
          disabled={status === "working"}
          className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-semibold disabled:opacity-60 ${
            enabled ? "bg-raised text-muted" : "bg-brand-green text-ground"
          }`}
        >
          {status === "working" ? "…" : enabled ? "Turn off" : "Enable"}
        </button>
      )}
    </div>
  );
}

function TabPill({ active, onClick, children }) {
  return (
    <button
      onClick={onClick}
      className={`flex flex-1 items-center justify-center rounded-xl py-2 text-sm font-semibold transition ${
        active
          ? "bg-raised text-white"
          : "bg-surface text-muted shadow-[var(--shadow-card)]"
      }`}
    >
      {children}
    </button>
  );
}

function requestMatches(r, q) {
  if (!q) return true;
  const hay = [r.name, r.email, r.phone, r.description, r.status]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return hay.includes(q.toLowerCase());
}

function RequestsInbox({ requests, loading, markRead, toggleSaved, remove }) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(() => new Set());
  const [exporting, setExporting] = useState(false);

  const filtered = requests.filter((r) => requestMatches(r, query));
  const allSelected =
    filtered.length > 0 && filtered.every((r) => selected.has(r.id));

  function toggleOne(id) {
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }
  function toggleAll() {
    setSelected((s) => {
      const n = new Set(s);
      if (allSelected) filtered.forEach((r) => n.delete(r.id));
      else filtered.forEach((r) => n.add(r.id));
      return n;
    });
  }

  async function handleExport() {
    const chosen = requests.filter((r) => selected.has(r.id));
    if (chosen.length === 0) return;
    setExporting(true);
    try {
      const { exportRequestsPdf } = await import("../../lib/exportPdf");
      await exportRequestsPdf(chosen);
    } catch (e) {
      console.error("[PIC] export failed:", e);
    } finally {
      setExporting(false);
    }
  }

  if (loading && requests.length === 0) {
    return <p className="mt-6 text-center text-sm text-muted">Loading…</p>;
  }
  if (requests.length === 0) {
    return (
      <p className="mt-8 text-center text-sm text-muted">
        No station requests yet.
      </p>
    );
  }

  const selCount = selected.size;

  return (
    <div className="mt-4">
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search name, description, email, phone…"
        className="w-full rounded-xl border border-line px-3.5 py-2.5 text-sm outline-none focus:border-brand-green"
      />

      <div className="mt-3 flex items-center justify-between gap-2">
        <label className="flex items-center gap-2 text-xs font-medium text-muted">
          <input
            type="checkbox"
            checked={allSelected}
            onChange={toggleAll}
            className="h-4 w-4 accent-brand-green"
          />
          Select all{query ? " matching" : ""}
        </label>
        <button
          onClick={handleExport}
          disabled={selCount === 0 || exporting}
          className="rounded-xl bg-raised px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-40"
        >
          {exporting ? "Exporting…" : `Export PDF${selCount ? ` (${selCount})` : ""}`}
        </button>
      </div>

      {filtered.length === 0 ? (
        <p className="mt-8 text-center text-sm text-muted">No matches.</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {filtered.map((r) => (
            <RequestCard
              key={r.id}
              request={r}
              selected={selected.has(r.id)}
              onToggleSelect={() => toggleOne(r.id)}
              onRead={() => markRead(r.id)}
              onToggleSaved={() => toggleSaved(r.id, r.saved)}
              onDelete={() => {
                if (confirm("Delete this request?")) remove(r.id);
              }}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function RequestCard({
  request: r,
  selected,
  onToggleSelect,
  onRead,
  onToggleSaved,
  onDelete,
}) {
  const isNew = r.status === "new";
  const mapsUrl = r.coordinates
    ? `https://www.google.com/maps/search/?api=1&query=${r.coordinates.latitude},${r.coordinates.longitude}`
    : null;
  const date = r.createdAt ? new Date(r.createdAt).toLocaleString() : "";

  return (
    <li
      className={`rounded-2xl bg-surface p-4 shadow-[var(--shadow-card)] ${
        selected ? "ring-2 ring-brand-green" : ""
      }`}
    >
      <div className="flex items-start gap-3">
        <input
          type="checkbox"
          checked={selected}
          onChange={onToggleSelect}
          aria-label="Select for export"
          className="mt-1 h-4 w-4 shrink-0 accent-brand-green"
        />

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <p className="truncate font-semibold text-ink">{r.name}</p>
                {isNew && (
                  <span className="rounded-full bg-brand-green px-2 py-0.5 text-[10px] font-bold text-ground">
                    NEW
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-[11px] text-muted">{date}</p>
            </div>
            <button
              onClick={onToggleSaved}
              title={r.saved ? "Unsave" : "Save"}
              className="shrink-0 text-lg leading-none"
            >
              {r.saved ? "⭐" : "☆"}
            </button>
          </div>

          {r.description && (
            <p className="mt-2 text-sm text-soft">{r.description}</p>
          )}

          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
            <a href={`tel:${r.phone.replace(/[^\d+]/g, "")}`} className="font-medium text-brand-green">
              {r.phone}
            </a>
            <a href={`mailto:${r.email}`} className="font-medium text-brand-green">
              {r.email}
            </a>
            {mapsUrl && (
              <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className="font-medium text-muted">
                View location →
              </a>
            )}
          </div>

          <div className="mt-3 flex gap-2">
            {isNew && (
              <button
                onClick={onRead}
                className="flex-1 rounded-lg bg-raised py-2 text-xs font-semibold text-ink"
              >
                Mark read
              </button>
            )}
            <button
              onClick={onDelete}
              className="rounded-lg px-3 py-2 text-xs font-semibold text-critical hover:bg-critical/10"
            >
              Delete
            </button>
          </div>
        </div>
      </div>
    </li>
  );
}

function StationRow({ station }) {
  return (
    <li className="rounded-2xl bg-surface p-4 shadow-[var(--shadow-card)]">
      <p className="truncate font-semibold text-ink">{station.name}</p>
      <p className="mt-0.5 text-xs text-muted">{station.address}</p>
      {station.totalSlots > 0 && (
        <p className="mt-0.5 text-xs text-muted">
          Battery capacity {station.totalSlots}
        </p>
      )}
    </li>
  );
}
