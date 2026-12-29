// ------------------------------------------------------------------
// The station list.
//
// Stations are kept in ONE place: the Plugged In admin console. A venue
// with a station there (set by the owner, or by an affiliate in their
// portal) is published on the website, and this app reads the same list
// from APP_CONFIG.stationsUrl. Nothing is edited here.
//
// If the list can't be reached, the last good copy on this device is
// used, and with no copy, the old Supabase `stations` table.
//
// `live` is the reading right now (online, batteries available). Only the
// admin's own stations have one. It's never saved on the device, and it's
// taken off the screen when the list hasn't answered for a few minutes.
// ------------------------------------------------------------------
const SAVED_KEY = "pic-stations-v1";
const TIMEOUT_MS = 10000;
const LIVE_MS = 3 * 60 * 1000;

const text = (v) => (typeof v === "string" ? v : "");

const count = (v) => (Number.isInteger(v) && v >= 0 ? v : null);

/** The live reading of one place, or null when there is none to trust. */
export function readLive(v) {
  const online = count(v?.online);
  if (online === null) return null;
  return {
    online, // stations online here
    stations: count(v.stations), // null when not every station could be read
    available: count(v.available), // null when the count isn't certain
    slots: count(v.slots) || null,
  };
}
const withoutLive = (list) => list.map((s) => (s.live ? { ...s, live: null } : s));

/** One row of the public list -> the shape the map and sheets use. */
export function placeToStation(p) {
  if (!p || typeof p !== "object") return null;
  const latitude = Number(p.lat);
  const longitude = Number(p.lng);
  const id = String(p.id ?? "");
  const name = text(p.name).trim();
  if (p.lat == null || p.lng == null || !id || !name) return null;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  return {
    id,
    name,
    address: text(p.address),
    coordinates: { latitude, longitude },
    website: text(p.website),
    totalSlots: Number(p.slots) > 0 ? Number(p.slots) : null,
    createdAt: text(p.created_at) || null,
    live: readLive(p.live),
  };
}

/** The whole answer -> stations by name, or an error when it isn't a list. */
export function readPlaces(data) {
  if (!data || !Array.isArray(data.stations)) throw new Error("unexpected answer");
  const list = data.stations.map(placeToStation).filter(Boolean);
  if (list.length === 0) throw new Error("empty list");
  return list.sort((a, b) => a.name.localeCompare(b.name));
}

export async function fetchPlaces(url, fetcher = fetch) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const res = await fetcher(url, { cache: "no-store", credentials: "omit", signal: ctl.signal });
    if (!res.ok) throw new Error(`list answered ${res.status}`);
    return readPlaces(await res.json());
  } finally {
    clearTimeout(timer);
  }
}

// Private windows can refuse storage, so both of these may quietly do nothing.
export function savedPlaces(storage) {
  try {
    const list = JSON.parse(storage.getItem(SAVED_KEY));
    return Array.isArray(list) && list.length > 0 && list.every((s) => s?.id && s?.name && s?.coordinates)
      ? withoutLive(list)
      : null;
  } catch {
    return null;
  }
}
export function savePlaces(storage, list) {
  try {
    storage.setItem(SAVED_KEY, JSON.stringify(withoutLive(list)));
  } catch {
    // no storage: the next visit loads the list again
  }
}

/**
 * Keeps the list current. Calls onList(stations) when it changes and
 * onError(error) only when there is nothing at all to show.
 * `old` loads the Supabase table; it is asked only when there's no list
 * and no saved copy. Returns { refresh, stop }.
 */
export function watchPlaces({ url, storage, old, onList, onError, fetcher }) {
  let stopped = false;
  let shown = "";
  let fromList = false; // true once the shared list itself has been shown
  let busy = null;
  let latest = null; // the last answer, and when it came
  let latestAt = 0;

  const show = (list) => {
    const now = JSON.stringify(list);
    if (stopped || now === shown) return;
    shown = now;
    onList(list);
  };

  // After a few minutes without an answer (no signal, or the phone was
  // asleep) the live readings go; the stations themselves stay.
  const dropOldLive = () => {
    if (latest && Date.now() - latestAt > LIVE_MS) show(withoutLive(latest));
  };

  const saved = savedPlaces(storage);
  if (saved) show(saved);

  async function load() {
    try {
      const list = await fetchPlaces(url, fetcher);
      if (stopped) return;
      fromList = true;
      latest = list;
      latestAt = Date.now();
      show(list);
      savePlaces(storage, list);
    } catch (err) {
      if (stopped || fromList || saved) return; // keep what's on screen
      try {
        const list = await old();
        if (!list || list.length === 0) throw err;
        show(list);
      } catch (e) {
        if (!stopped && !shown) onError(e);
      }
    }
  }
  const refresh = () => {
    dropOldLive();
    return (busy ??= load().finally(() => (busy = null)));
  };

  refresh();
  return { refresh, stop: () => (stopped = true) };
}
