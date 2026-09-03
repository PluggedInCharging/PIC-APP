import { useEffect, useState } from "react";
import { supabase, isSupabaseConfigured } from "../supabase/client";

function rowToRequest(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    description: row.description,
    coordinates:
      row.latitude != null && row.longitude != null
        ? { latitude: row.latitude, longitude: row.longitude }
        : null,
    status: row.status,
    saved: row.saved,
    createdAt: row.created_at,
  };
}

/**
 * Station requests for the admin (inbox + purple map pins).
 * Only fetches when `enabled` (i.e. an admin is signed in) — RLS also blocks
 * anyone else from reading them.
 */
export function useRequests(enabled) {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isSupabaseConfigured || !enabled) {
      setRequests([]);
      return;
    }
    let active = true;
    setLoading(true);

    async function load() {
      const { data, error } = await supabase
        .from("station_requests")
        .select("*")
        .order("created_at", { ascending: false });
      if (!active) return;
      if (error) console.error("[PIC] Failed to load requests:", error);
      else setRequests(data.map(rowToRequest));
      setLoading(false);
    }

    load();
    const channel = supabase
      .channel("requests-changes")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "station_requests" },
        () => load(),
      )
      .subscribe();

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, [enabled]);

  async function markRead(id) {
    if (!isSupabaseConfigured) return;
    await supabase.from("station_requests").update({ status: "read" }).eq("id", id);
  }

  async function toggleSaved(id, saved) {
    if (!isSupabaseConfigured) return;
    await supabase.from("station_requests").update({ saved: !saved }).eq("id", id);
  }

  async function remove(id) {
    if (!isSupabaseConfigured) return;
    await supabase.from("station_requests").delete().eq("id", id);
  }

  return { requests, loading, markRead, toggleSaved, remove };
}
