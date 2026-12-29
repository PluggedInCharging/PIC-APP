import { useEffect, useState } from "react";
import {
  supabase,
  isSupabaseConfigured,
  rowToStation,
} from "../supabase/client";
import { APP_CONFIG } from "../config";
import { watchPlaces } from "../lib/places";
import { MOCK_STATIONS } from "../data/mockStations";

const REFRESH_MS = 60 * 1000;

async function oldTable() {
  const { data, error } = await supabase.from("stations").select("*").order("name");
  if (error) throw error;
  return data.map(rowToStation);
}

/**
 * Returns the stations on the map.
 *
 * - Live: the shared list the admin console publishes (see lib/places.js).
 *   It's read again every minute while the app is on screen, and at once
 *   when the app comes back to the front or online.
 * - Without Supabase settings (demo mode): mock data, so the app is fully
 *   usable in dev.
 */
export function useStations() {
  const [stations, setStations] = useState(
    isSupabaseConfigured ? [] : MOCK_STATIONS,
  );
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!isSupabaseConfigured) return;

    let storage = null;
    try {
      storage = window.localStorage;
    } catch {
      // storage blocked: work without a saved copy
    }

    const feed = watchPlaces({
      url: APP_CONFIG.stationsUrl,
      storage,
      old: oldTable,
      onList: (list) => {
        setStations(list);
        setError(null);
        setLoading(false);
      },
      onError: (err) => {
        console.error("[PIC] Failed to load stations:", err);
        setError(err);
        setLoading(false);
      },
    });

    const wake = () => {
      if (document.visibilityState === "visible") feed.refresh();
    };
    const timer = setInterval(wake, REFRESH_MS);
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("focus", wake);
    window.addEventListener("online", wake);

    return () => {
      feed.stop();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("focus", wake);
      window.removeEventListener("online", wake);
    };
  }, []);

  return { stations, loading, error, isLive: isSupabaseConfigured };
}
