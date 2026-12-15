// ------------------------------------------------------------------
// Supabase client.
//
// The app is designed to run WITHOUT Supabase (on mock data) until you
// create a project and fill in .env. `isSupabaseConfigured` gates all
// live data access so nothing crashes before then.
// ------------------------------------------------------------------
import { createClient } from "@supabase/supabase-js";

// Values pasted into a hosting dashboard can pick up stray spaces, line
// breaks or quote marks, which break the key; tidy them first.
const clean = (v) => (v ?? "").trim().replace(/^["']|["']$/g, "").trim();
const url = clean(import.meta.env.VITE_SUPABASE_URL)
  .replace(/[^\x21-\x7e]/g, "")
  .replace(/\/+$/, "");
// Supabase keys only ever use letters, digits, ".", "_" and "-"; drop
// anything else (hidden characters a copy-paste can carry along).
const anonKey = clean(import.meta.env.VITE_SUPABASE_ANON_KEY).replace(
  /[^A-Za-z0-9._-]/g,
  "",
);

export const isSupabaseConfigured = Boolean(url && anonKey);

export const supabase = isSupabaseConfigured
  ? createClient(url, anonKey)
  : null;

if (!isSupabaseConfigured && import.meta.env.DEV) {
  // eslint-disable-next-line no-console
  console.info(
    "[PIC] Supabase not configured — running on mock data. Add .env values to go live.",
  );
}

// ---- Row <-> app-object mapping ----------------------------------
// Postgres columns are snake_case; the UI uses camelCase + a nested
// coordinates object (same shape as the mock data), so the rest of the
// app is agnostic to the data source.

export function rowToStation(row) {
  return {
    id: row.id,
    name: row.name,
    address: row.address,
    coordinates: { latitude: row.latitude, longitude: row.longitude },
    hours: row.hours,
    website: row.website ?? "",
    terminalId: row.terminal_id,
    totalSlots: row.total_slots,
    availableBatteries: row.available_batteries,
    emptySlots: row.empty_slots,
    lastUpdated: row.last_updated,
    // created_at arrives once supabase/station-created-at.sql has run;
    // before that, last_updated is the best stand-in.
    createdAt: row.created_at ?? row.last_updated,
  };
}

export function stationToRow(s) {
  return {
    name: s.name,
    address: s.address,
    latitude: Number(s.latitude),
    longitude: Number(s.longitude),
    website: normalizeWebsite(s.website) || null,
    terminal_id: s.terminalId,
    total_slots: Number(s.totalSlots) || 0,
    available_batteries: Number(s.availableBatteries) || 0,
    empty_slots: Number(s.emptySlots) || 0,
  };
}

// Venue websites: accept "venue.com" from the admin form and store a full
// https:// address. Anything that isn't a plain http(s) web address is
// dropped, so a station card can never link to something unsafe.
export function normalizeWebsite(value) {
  let v = (value ?? "").trim();
  if (!v) return "";
  if (!/^https?:\/\//i.test(v)) v = `https://${v}`;
  try {
    const u = new URL(v);
    if (u.protocol !== "https:" && u.protocol !== "http:") return "";
    if (!u.hostname.includes(".")) return "";
    return u.href;
  } catch {
    return "";
  }
}
