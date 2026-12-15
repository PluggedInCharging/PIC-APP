import { useState, useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { pushStatus, enablePush, disablePush } from "../../lib/push";
import {
  supabase,
  isSupabaseConfigured,
  stationToRow,
  normalizeWebsite,
} from "../../supabase/client";
import { useStations } from "../../hooks/useStations";
import { useAuth } from "../../hooks/useAuth";
import { useRequests } from "../../hooks/useRequests";
import { checkCoords, distanceMeters, formatDistance } from "../../lib/geo";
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

const EMPTY = {
  name: "",
  address: "",
  latitude: "",
  longitude: "",
  website: "",
  terminalId: "",
  totalSlots: "",
};

// A move bigger than this asks "are you sure?" before saving.
const BIG_MOVE_M = 1000;
// A phone fix worse than this is flagged (a building or more off).
const POOR_ACCURACY_M = 40;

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
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [addCoordCheck, setAddCoordCheck] = useState(null);

  // Which StationRow is in edit mode (lifted so the map's "Edit" can open it).
  const [editingId, setEditingId] = useState(null);

  const update = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function handleAdd(e) {
    e.preventDefault();
    setAddCoordCheck(null);
    if (!form.name.trim()) {
      setNotice("Venue name can't be empty.");
      return;
    }
    const check = checkCoords(form.latitude, form.longitude);
    if (check.status === "error") {
      setAddCoordCheck(check);
      setNotice("");
      return;
    }
    if (check.status === "warn" && !confirm(`${check.message}\n\nAdd it anyway?`)) {
      return;
    }
    if (!isSupabaseConfigured) {
      setNotice("Connect Supabase (.env) to save P.I.C. Points. Nothing was written.");
      return;
    }
    setSaving(true);
    try {
      const { error } = await supabase.from("stations").insert(
        stationToRow({ ...form, latitude: check.lat, longitude: check.lng }),
      );
      if (error) throw error;
      setForm(EMPTY);
      setNotice("P.I.C. Point added.");
    } catch (err) {
      console.error(err);
      setNotice("Failed to add P.I.C. Point: " + err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id) {
    if (!isSupabaseConfigured) return;
    if (!confirm("Delete this P.I.C. Point?")) return;
    const { error } = await supabase.from("stations").delete().eq("id", id);
    if (error) console.error(error);
    if (editingId === id) setEditingId(null);
  }

  // From the map popup: jump to that point's edit form on the Points tab.
  function editFromMap(station) {
    setTab("points");
    setEditingId(station.id);
  }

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
                Demo mode — Supabase isn't configured, so changes aren't saved.
                P.I.C. Points below are mock data.
              </p>
            )}

            <form
              onSubmit={handleAdd}
              className="mt-4 space-y-2.5 rounded-2xl bg-surface p-4 shadow-[var(--shadow-card)]"
            >
              <h2 className="font-semibold text-ink">Add a P.I.C. Point</h2>
              <Field label="Venue name" value={form.name} onChange={update("name")} />
              <Field label="Address" value={form.address} onChange={update("address")} />
              <CoordFields
                form={form}
                setForm={setForm}
                check={addCoordCheck}
                onClearCheck={() => setAddCoordCheck(null)}
              />
              <LocateButton
                onLocate={(lat, lng) =>
                  setForm((f) => ({
                    ...f,
                    latitude: lat.toFixed(6),
                    longitude: lng.toFixed(6),
                  }))
                }
              />
              <Field label="Venue website" value={form.website} onChange={update("website")} placeholder="venue.com" inputMode="url" />
              <Field label="Terminal / hardware ID" value={form.terminalId} onChange={update("terminalId")} />
              <Field label="Battery Capacity" value={form.totalSlots} onChange={update("totalSlots")} inputMode="numeric" />
              <button
                disabled={saving}
                className="w-full rounded-xl bg-brand-green py-3 text-sm font-semibold text-ground disabled:opacity-60"
              >
                {saving ? "Saving…" : "Add P.I.C. Point"}
              </button>
              {notice && <p className="text-center text-xs text-muted">{notice}</p>}
            </form>

            <h2 className="mt-6 mb-2 font-semibold text-ink">
              P.I.C. Points ({stations.length})
            </h2>
            <ul className="space-y-2">
              {stations.map((s) => (
                <StationRow
                  key={s.id}
                  station={s}
                  editing={editingId === s.id}
                  onStartEdit={() => setEditingId(s.id)}
                  onStopEdit={() => setEditingId(null)}
                  onDelete={handleDelete}
                />
              ))}
            </ul>
          </>
        )}

        {tab === "map" && (
          <AdminMap stations={stations} onEdit={editFromMap} />
        )}

        {tab === "requests" && <RequestsInbox {...requestsApi} />}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------
// Map tab: tap a pin -> Edit / Move. Move = drag the amber pin (or tap
// the map), then Save / Cancel. Nothing is written until Save.
// ------------------------------------------------------------------
function AdminMap({ stations, onEdit }) {
  const [selected, setSelected] = useState(null);
  const [moving, setMoving] = useState(null); // { station, pos: [lat, lng] }
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  function startMove(station) {
    setError("");
    setNotice("");
    setSelected(station);
    setMoving({
      station,
      pos: [station.coordinates.latitude, station.coordinates.longitude],
    });
  }

  function cancelMove() {
    setMoving(null);
    setError("");
  }

  async function saveMove() {
    if (!moving) return;
    const { station, pos } = moving;
    const check = checkCoords(pos[0], pos[1]);
    if (check.status === "error") {
      setError(check.message);
      return;
    }
    if (check.status === "warn" && !confirm(`${check.message}\n\nSave anyway?`)) {
      return;
    }
    const moved = distanceMeters(station.coordinates, {
      latitude: check.lat,
      longitude: check.lng,
    });
    if (moved < 0.5) {
      setMoving(null);
      return;
    }
    if (
      moved > BIG_MOVE_M &&
      !confirm(
        `This moves "${station.name}" about ${formatDistance(moved)}. Save the new location?`,
      )
    ) {
      return;
    }
    if (!isSupabaseConfigured) {
      setError("Demo mode — connect Supabase to save the new location.");
      return;
    }
    setSaving(true);
    setError("");
    const { error: err } = await supabase
      .from("stations")
      .update({ latitude: check.lat, longitude: check.lng })
      .eq("id", station.id);
    setSaving(false);
    if (err) {
      setError(err.message);
      return;
    }
    setMoving(null);
    setNotice(`Moved "${station.name}" ${formatDistance(moved)}.`);
  }

  const movedBy = moving
    ? distanceMeters(moving.station.coordinates, {
        latitude: moving.pos[0],
        longitude: moving.pos[1],
      })
    : 0;

  return (
    <div className="mt-4 overflow-hidden rounded-2xl bg-surface shadow-[var(--shadow-card)]">
      <div className="relative h-[60dvh] min-h-[360px]">
        <MapView
          stations={stations}
          selectedId={selected?.id}
          onSelectStation={setSelected}
          fitStations
          admin={{
            movingId: moving?.station.id ?? null,
            movingPosition: moving?.pos ?? null,
            onEdit,
            onMove: startMove,
            onDragEnd: (lat, lng) =>
              setMoving((m) => (m ? { ...m, pos: [lat, lng] } : m)),
          }}
        />

        {moving && (
          <div className="absolute left-3 right-3 top-3 z-20 rounded-2xl bg-surface/95 p-3 shadow-[var(--shadow-card)] backdrop-blur">
            <p className="text-sm font-semibold text-ink">
              Moving: {moving.station.name}
            </p>
            <p className="mt-0.5 text-xs text-muted">
              Drag the amber pin (or tap the map) to the new spot.
              {movedBy >= 1 && (
                <>
                  {" "}
                  Moved <strong className="text-ink">{formatDistance(movedBy)}</strong>.
                </>
              )}
            </p>
            <p className="mt-0.5 font-mono text-[11px] text-muted">
              {moving.pos[0].toFixed(6)}, {moving.pos[1].toFixed(6)}
            </p>
            {error && (
              <p className="mt-1 text-xs font-medium text-critical">{error}</p>
            )}
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                onClick={saveMove}
                disabled={saving}
                className="flex-1 rounded-xl bg-brand-green py-2 text-sm font-semibold text-ground disabled:opacity-60"
              >
                {saving ? "Saving…" : "Save location"}
              </button>
              <button
                type="button"
                onClick={cancelMove}
                disabled={saving}
                className="rounded-xl bg-raised px-4 py-2 text-sm font-semibold text-muted"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="px-4 py-3 text-xs text-muted">
        {notice ? (
          <p className="font-medium text-brand-green">{notice}</p>
        ) : (
          <p>
            Tap a pin to <strong className="text-ink">Edit</strong> its details or{" "}
            <strong className="text-ink">Move</strong> it. A numbered circle means
            several points are close together — tap it to zoom in.
          </p>
        )}
      </div>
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

function toForm(s) {
  return {
    name: s.name ?? "",
    address: s.address ?? "",
    latitude: String(s.coordinates?.latitude ?? ""),
    longitude: String(s.coordinates?.longitude ?? ""),
    website: s.website ?? "",
    terminalId: s.terminalId ?? "",
    totalSlots: String(s.totalSlots ?? ""),
  };
}

function StationRow({ station, editing, onStartEdit, onStopEdit, onDelete }) {
  const [form, setForm] = useState(() => toForm(station));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [coordCheck, setCoordCheck] = useState(null);
  const ref = useRef(null);

  const update = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  // Whenever this row enters edit mode (from its Edit button or from the
  // map), start from the station's current values and bring it into view.
  useEffect(() => {
    if (!editing) return;
    setForm(toForm(station));
    setError("");
    setCoordCheck(null);
    ref.current?.scrollIntoView({ block: "center", behavior: "smooth" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing]);

  async function save() {
    setCoordCheck(null);
    if (!form.name.trim()) {
      setError("Venue name can't be empty.");
      return;
    }
    const check = checkCoords(form.latitude, form.longitude);
    if (check.status === "error") {
      setError("");
      setCoordCheck(check);
      return;
    }
    if (check.status === "warn" && !confirm(`${check.message}\n\nSave anyway?`)) {
      return;
    }

    // Only write the fields that actually changed. An edit to the name or
    // hours must never re-send the coordinates — otherwise a stale form
    // could silently undo a move made elsewhere (last-writer-wins).
    const patch = {};
    const name = form.name.trim();
    if (name !== (station.name ?? "")) patch.name = name;
    if (form.address !== (station.address ?? "")) patch.address = form.address;
    const website = normalizeWebsite(form.website);
    if (website !== (station.website ?? "")) patch.website = website || null;
    if (form.terminalId !== (station.terminalId ?? "")) patch.terminal_id = form.terminalId;
    const slots = Number(form.totalSlots) || 0;
    if (slots !== (station.totalSlots ?? 0)) patch.total_slots = slots;

    const cur = station.coordinates;
    const coordsChanged =
      !cur || cur.latitude !== check.lat || cur.longitude !== check.lng;
    if (coordsChanged) {
      const moved = cur
        ? distanceMeters(cur, { latitude: check.lat, longitude: check.lng })
        : 0;
      if (
        moved > BIG_MOVE_M &&
        !confirm(
          `This moves "${name}" about ${formatDistance(moved)} from where it is now. Save the new location?`,
        )
      ) {
        return;
      }
      patch.latitude = check.lat;
      patch.longitude = check.lng;
    }

    if (Object.keys(patch).length === 0) {
      onStopEdit();
      return;
    }
    if (!isSupabaseConfigured) {
      setError("Connect Supabase to save changes.");
      return;
    }
    setSaving(true);
    setError("");
    const { error: err } = await supabase
      .from("stations")
      .update(patch)
      .eq("id", station.id);
    setSaving(false);
    if (err) {
      setError(err.message);
      return;
    }
    onStopEdit();
  }

  if (editing) {
    return (
      <li ref={ref} className="space-y-2.5 rounded-2xl bg-surface p-4 shadow-[var(--shadow-card)] ring-2 ring-brand-green/40">
        <Field label="Venue name" value={form.name} onChange={update("name")} />
        <Field label="Address" value={form.address} onChange={update("address")} />
        <CoordFields
          form={form}
          setForm={setForm}
          check={coordCheck}
          onClearCheck={() => setCoordCheck(null)}
        />
        <LocateButton
          confirmReplace={station.name}
          onLocate={(lat, lng) =>
            setForm((f) => ({
              ...f,
              latitude: lat.toFixed(6),
              longitude: lng.toFixed(6),
            }))
          }
        />
        <Field label="Venue website" value={form.website} onChange={update("website")} placeholder="venue.com" inputMode="url" />
        <Field label="Terminal / hardware ID" value={form.terminalId} onChange={update("terminalId")} />
        <Field label="Battery Capacity" value={form.totalSlots} onChange={update("totalSlots")} inputMode="numeric" />
        {error && <p className="text-xs font-medium text-critical">{error}</p>}
        <div className="flex gap-2">
          <button
            onClick={save}
            disabled={saving}
            className="flex-1 rounded-xl bg-brand-green py-2.5 text-sm font-semibold text-ground disabled:opacity-60"
          >
            {saving ? "Saving…" : "Save"}
          </button>
          <button
            onClick={onStopEdit}
            className="rounded-xl bg-raised px-4 py-2.5 text-sm font-semibold text-muted"
          >
            Cancel
          </button>
        </div>
      </li>
    );
  }

  return (
    <li ref={ref} className="flex items-center justify-between rounded-2xl bg-surface p-4 shadow-[var(--shadow-card)]">
      <div className="min-w-0">
        <p className="truncate font-semibold text-ink">{station.name}</p>
        <p className="text-xs text-muted">
          Battery capacity {station.totalSlots ?? 0} · {station.terminalId}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <button
          onClick={onStartEdit}
          className="rounded-lg px-3 py-1.5 text-xs font-semibold text-ink hover:bg-raised"
        >
          Edit
        </button>
        <button
          onClick={() => onDelete(station.id)}
          className="rounded-lg px-3 py-1.5 text-xs font-semibold text-critical hover:bg-critical/10"
        >
          Delete
        </button>
      </div>
    </li>
  );
}

// Latitude / longitude inputs plus the validation message and one-tap fix
// ("Use -81.3792", "Swap them") produced by checkCoords().
function CoordFields({ form, setForm, check, onClearCheck }) {
  const update = (k) => (e) => {
    onClearCheck();
    setForm((f) => ({ ...f, [k]: e.target.value }));
  };
  return (
    <div>
      <div className="grid grid-cols-2 gap-2.5">
        <Field
          label="Latitude"
          value={form.latitude}
          onChange={update("latitude")}
          inputMode="decimal"
          placeholder="28.5422"
          invalid={check?.status === "error"}
        />
        <Field
          label="Longitude"
          value={form.longitude}
          onChange={update("longitude")}
          inputMode="decimal"
          placeholder="-81.3792"
          invalid={check?.status === "error"}
        />
      </div>
      {check?.status === "error" && (
        <div className="mt-1.5 rounded-xl bg-critical/10 px-3 py-2 text-xs text-critical">
          <p>{check.message}</p>
          {check.fix && (
            <button
              type="button"
              onClick={() => {
                onClearCheck();
                setForm((f) => ({
                  ...f,
                  latitude: String(check.fix.lat),
                  longitude: String(check.fix.lng),
                }));
              }}
              className="mt-1.5 rounded-lg bg-red-600 px-3 py-1.5 font-semibold text-white"
            >
              {check.fix.label}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function LocateButton({ onLocate, confirmReplace }) {
  const [status, setStatus] = useState("idle"); // idle | locating | error
  const [accuracy, setAccuracy] = useState(null);

  function locate() {
    if (!("geolocation" in navigator)) {
      setStatus("error");
      return;
    }
    setStatus("locating");
    setAccuracy(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude, accuracy: acc } = pos.coords;
        setStatus("idle");
        setAccuracy(acc);
        if (confirmReplace) {
          const ok = confirm(
            `Replace the location of "${confirmReplace}" with where this device is right now (accurate to about ${Math.round(acc)} m)?`,
          );
          if (!ok) return;
        }
        onLocate(latitude, longitude);
      },
      () => setStatus("error"),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
    );
  }

  const poor = accuracy != null && accuracy > POOR_ACCURACY_M;

  return (
    <div>
      <button
        type="button"
        onClick={locate}
        disabled={status === "locating"}
        className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 py-2 text-xs font-semibold text-ink transition active:scale-[0.99] disabled:opacity-60"
      >
        <PinIcon />
        {status === "locating" ? "Getting location…" : "Use my current location"}
      </button>
      {status === "error" && (
        <p className="mt-1 text-[11px] text-critical">
          Couldn't get location — allow location access, or enter it manually.
        </p>
      )}
      {accuracy != null && status !== "error" && (
        <p className={`mt-1 text-[11px] ${poor ? "text-warning" : "text-muted"}`}>
          Accurate to about {Math.round(accuracy)} m.
          {poor &&
            " That's a building or more — stand near a window or outside and try again, or place it with the Map tab."}
        </p>
      )}
    </div>
  );
}

function PinIcon() {
  return (
    <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 21s-6-5.686-6-10a6 6 0 0 1 12 0c0 4.314-6 10-6 10z" />
      <circle cx="12" cy="11" r="2" />
    </svg>
  );
}

function Field({ label, value, onChange, invalid = false, ...rest }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-muted">{label}</span>
      <input
        value={value}
        onChange={onChange}
        autoComplete="off"
        className={`w-full rounded-xl border px-3 py-2.5 text-sm outline-none focus:border-brand-green ${
          invalid ? "border-critical bg-critical/5" : "border-line"
        }`}
        {...rest}
      />
    </label>
  );
}
