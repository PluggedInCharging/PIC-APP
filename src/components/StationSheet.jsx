import { getDirectionsUrl } from "../lib/navigation";
import { getLiveCard, STATUS_STYLES } from "../lib/availability";

// Bottom sheet shown when a station pin is tapped.
export default function StationSheet({ station, onClose }) {
  if (!station) return null;

  const capacity = station.totalSlots ?? 0;
  // Stations the admin has a live reading for; null for all others.
  const live = getLiveCard(station.live);

  return (
    <>
      {/* Scrim */}
      <button
        onClick={onClose}
        aria-label="Close"
        className="absolute inset-0 z-30 animate-fade-in bg-black/50"
      />

      <div className="safe-bottom absolute bottom-0 left-0 right-0 z-40 animate-sheet-up">
        <div className="mx-auto max-w-md rounded-t-3xl bg-surface px-5 pb-6 pt-3 shadow-[var(--shadow-sheet)]">
          <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-line" />

          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <div className="mb-1 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center rounded-full bg-brand-green/15 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-brand-green">
                  P.I.C. Point
                </span>
                {live && (
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ${STATUS_STYLES[live.level].chip}`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${STATUS_STYLES[live.level].dot}`}
                    />
                    {live.label}
                  </span>
                )}
              </div>
              <h2 className="text-lg font-bold text-ink">{station.name}</h2>
              <p className="mt-0.5 text-sm text-muted">{station.address}</p>
            </div>
            <button
              onClick={onClose}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-raised text-muted"
              aria-label="Close"
            >
              ✕
            </button>
          </div>

          {/* What can be taken right now, or else the station's size */}
          {(live?.count || capacity > 0) && (
            <div className="mb-4 flex items-center gap-3 rounded-2xl border border-line bg-surface p-4 shadow-[var(--shadow-card)]">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-brand-green/15">
                <BatteryBoltIcon className="h-6 w-6 text-brand-green" />
              </div>
              <div>
                <p className="text-xs font-medium text-muted">
                  {live?.count ? "Available now" : "Battery Capacity"}
                </p>
                <p className="text-2xl font-bold leading-tight text-ink">
                  {live?.count ? live.count.number : capacity}{" "}
                  <span className="text-base font-semibold text-muted">
                    {live?.count
                      ? live.count.words
                      : capacity === 1
                        ? "battery"
                        : "batteries"}
                  </span>
                </p>
              </div>
            </div>
          )}

          {/* Venue website (hours live there, so they never go stale here) */}
          {safeWebsite(station.website) && (
            <a
              href={safeWebsite(station.website)}
              target="_blank"
              rel="noopener noreferrer"
              className="mb-4 flex items-center gap-3 rounded-xl border border-line bg-raised px-3 py-2.5 text-sm transition active:scale-[0.98]"
            >
              <GlobeIcon />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-ink">Venue website</span>
                <span className="block truncate text-xs text-muted">
                  Hours, menu and events
                </span>
              </span>
              <span className="text-muted" aria-hidden="true">↗</span>
            </a>
          )}

          <a
            href={getDirectionsUrl(station)}
            target="_blank"
            rel="noopener noreferrer"
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-brand-green py-3.5 text-base font-semibold text-ground shadow-lg shadow-brand-green/20 transition active:scale-[0.98]"
          >
            <NavIcon />
            Navigate
          </a>
        </div>
      </div>
    </>
  );
}

function BatteryBoltIcon({ className }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2" y="7" width="16" height="10" rx="2" />
      <path d="M22 11v2" />
      <path d="M10 9.5 8 12.5h2.2L9.5 15l3-3.2H10l.5-2.3z" fill="currentColor" stroke="none" />
    </svg>
  );
}
// Only ever link to a plain http(s) address.
function safeWebsite(url) {
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:" ? u.href : null;
  } catch {
    return null;
  }
}
function GlobeIcon() {
  return (
    <svg className="h-5 w-5 shrink-0 text-brand-green" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18" />
    </svg>
  );
}
function NavIcon() {
  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor">
      <path d="M22 2 2 9.5l7.5 3 3 7.5L22 2z" />
    </svg>
  );
}
