import { useEffect, useRef, useState } from "react";
import { MapContainer, TileLayer, Marker, useMapEvents } from "react-leaflet";
import L from "leaflet";
import { supabase, isSupabaseConfigured } from "../supabase/client";
import { APP_CONFIG } from "../config";

// Navy pin the requester drops for their desired location.
const requestPin = L.divIcon({
  className: "pic-request-pin",
  html: `<div style="filter:drop-shadow(0 3px 4px rgba(19,41,75,.35))">
    <svg width="34" height="44" viewBox="0 0 34 44" xmlns="http://www.w3.org/2000/svg">
      <path d="M17 0C7.6 0 0 7.4 0 16.6 0 28 17 44 17 44s17-16 17-27.4C34 7.4 26.4 0 17 0z" fill="#13294b"/>
      <circle cx="17" cy="16" r="7" fill="white"/>
      <circle cx="17" cy="16" r="3.2" fill="#13294b"/>
    </svg></div>`,
  iconSize: [34, 44],
  iconAnchor: [17, 44],
});

// Draggable marker + tap-to-move.
function PlacePin({ position, onChange }) {
  const markerRef = useRef(null);
  useMapEvents({
    click(e) {
      onChange(e.latlng.lat, e.latlng.lng);
    },
  });
  return (
    <Marker
      draggable
      position={position}
      icon={requestPin}
      ref={markerRef}
      eventHandlers={{
        dragend() {
          const m = markerRef.current;
          if (m) {
            const ll = m.getLatLng();
            onChange(ll.lat, ll.lng);
          }
        },
      }}
    />
  );
}

function BoltIcon() {
  return (
    <svg className="h-6 w-6" viewBox="0 0 24 24" fill="currentColor">
      <path d="M13 2 4.5 13.5H11l-1 8.5 9.5-12H13l0-8z" />
    </svg>
  );
}

const EMPTY = { name: "", email: "", phone: "", description: "" };

export default function RequestStationModal({ open, onClose }) {
  const [form, setForm] = useState(EMPTY);
  const [pos, setPos] = useState(null); // [lat, lng]
  const [state, setState] = useState("idle"); // idle | sending | sent | error
  const [trap, setTrap] = useState(""); // honeypot

  const update = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  // On open, default the pin to the user's current location (fallback = region center).
  useEffect(() => {
    if (!open) return;
    setForm(EMPTY);
    setState("idle");
    setPos(null);
    const fallback = () =>
      setPos([
        APP_CONFIG.defaultCenter.latitude,
        APP_CONFIG.defaultCenter.longitude,
      ]);
    if ("geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition(
        (p) => setPos([p.coords.latitude, p.coords.longitude]),
        fallback,
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 },
      );
    } else {
      fallback();
    }
  }, [open]);

  if (!open) return null;

  async function handleSubmit(e) {
    e.preventDefault();
    if (trap) return; // bot
    if (!form.name.trim() || !form.email.trim() || !form.phone.trim()) return;
    setState("sending");
    try {
      if (isSupabaseConfigured) {
        const { error } = await supabase.from("station_requests").insert({
          name: form.name.trim(),
          email: form.email.trim(),
          phone: form.phone.trim(),
          description: form.description.trim() || null,
          latitude: pos ? pos[0] : null,
          longitude: pos ? pos[1] : null,
          user_agent: navigator.userAgent,
        });
        if (error) throw error;
      } else {
        console.info("[PIC] (demo) station request:", form, pos);
        await new Promise((r) => setTimeout(r, 500));
      }
      setState("sent");
    } catch (err) {
      console.error("[PIC] request submit failed:", err);
      setState("error");
    }
  }

  return (
    <div className="absolute inset-0 z-50 flex items-end justify-center animate-fade-in">
      <button
        onClick={onClose}
        aria-label="Close"
        className="absolute inset-0 bg-navy/30"
      />

      <div className="safe-bottom relative max-h-[92dvh] w-full animate-sheet-up overflow-y-auto">
        <div className="mx-auto max-w-md rounded-t-3xl bg-white px-5 pb-6 pt-3 shadow-[var(--shadow-sheet)]">
          <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-200" />

          <div className="mb-1 flex items-center justify-between">
            <h2 className="text-lg font-bold text-navy">Request a Station</h2>
            <button
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-navy-400"
              aria-label="Close"
            >
              ✕
            </button>
          </div>

          {state === "sent" ? (
            <div className="rounded-2xl bg-brand-green-light px-5 py-8 text-center">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-brand-green text-white">
                <BoltIcon />
              </div>
              <p className="text-lg font-bold text-brand-green-dark">
                Thanks for being Plugged In!
              </p>
              <p className="mt-2 text-sm leading-relaxed text-brand-green-dark/90">
                Your request is in. Thank you for helping make Plugged In
                Charging better — we'll review your location and be in touch.
              </p>
              <button
                onClick={onClose}
                className="mt-5 rounded-xl bg-navy px-6 py-2.5 text-sm font-semibold text-white"
              >
                Done
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3">
              <p className="text-sm text-navy-400">
                Want a P.I.C. Point at your venue? Drop a pin where you'd like
                one and we'll take a look.
              </p>

              {/* Pin picker */}
              <div>
                <p className="mb-1 text-xs font-medium text-navy-400">
                  Drag the pin to the exact spot
                </p>
                <div className="h-52 overflow-hidden rounded-2xl border border-slate-200">
                  {pos ? (
                    <MapContainer
                      center={pos}
                      zoom={15}
                      zoomControl={false}
                      className="h-full w-full"
                    >
                      <TileLayer
                        url={APP_CONFIG.map.tileUrl}
                        attribution={APP_CONFIG.map.tileAttribution}
                        maxZoom={APP_CONFIG.map.maxZoom}
                      />
                      <PlacePin
                        position={pos}
                        onChange={(lat, lng) => setPos([lat, lng])}
                      />
                    </MapContainer>
                  ) : (
                    <div className="flex h-full items-center justify-center text-sm text-navy-400">
                      Getting your location…
                    </div>
                  )}
                </div>
              </div>

              <input
                type="text"
                placeholder="Your name"
                required
                value={form.name}
                onChange={update("name")}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-3 text-sm outline-none focus:border-brand-green"
              />
              <input
                type="email"
                placeholder="Email"
                required
                value={form.email}
                onChange={update("email")}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-3 text-sm outline-none focus:border-brand-green"
              />
              <input
                type="tel"
                placeholder="Phone"
                required
                value={form.phone}
                onChange={update("phone")}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-3 text-sm outline-none focus:border-brand-green"
              />
              <textarea
                placeholder="Anything else? (venue name, best spot, hours…)"
                rows={2}
                value={form.description}
                onChange={update("description")}
                className="w-full resize-none rounded-xl border border-slate-200 px-3.5 py-3 text-sm outline-none focus:border-brand-green"
              />

              {/* Honeypot */}
              <input
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={trap}
                onChange={(e) => setTrap(e.target.value)}
                className="hidden"
                aria-hidden="true"
              />

              {state === "error" && (
                <p className="text-sm font-medium text-red-600">
                  Something went wrong. Please try again.
                </p>
              )}

              <button
                type="submit"
                disabled={state === "sending"}
                className="w-full rounded-2xl bg-brand-green py-3.5 text-base font-semibold text-white transition active:scale-[0.98] disabled:opacity-60"
              >
                {state === "sending" ? "Sending…" : "Submit request"}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
