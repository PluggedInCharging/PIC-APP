import { APP_CONFIG } from "../config";

// Top app bar. Compact, branded, with a "How it works" button and a
// Demo badge when the app is running on sample data.
export default function Header({ isLive, onAdmin, onHelp }) {
  return (
    <header className="safe-top absolute top-0 left-0 right-0 z-20 px-4 pt-3">
      <div className="mx-auto flex max-w-md items-center justify-between rounded-2xl bg-surface/90 px-4 py-2.5 shadow-[var(--shadow-card)] backdrop-blur">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 shrink-0 overflow-hidden rounded-xl ring-1 ring-white/10">
            <img
              src={`${import.meta.env.BASE_URL}logo-mark.svg`}
              alt="Plugged In Charging"
              className="h-full w-full object-cover"
            />
          </div>
          <div className="leading-none" aria-label={APP_CONFIG.name}>
            <p className="font-wordmark text-[17px] font-black tracking-wide text-ink">
              PLUGGED IN
            </p>
            <p className="mt-1 flex items-center gap-1.5 text-[9px] font-bold tracking-[0.32em] text-brand-green">
              <span className="h-[2px] w-3 rounded-full bg-brand-green" />
              CHARGING
              <span className="h-[2px] w-3 rounded-full bg-brand-green" />
            </p>
          </div>
        </div>

        <div className="flex flex-col items-end gap-1">
          {onHelp && (
            <button
              onClick={onHelp}
              className="flex items-center gap-1.5 rounded-full bg-brand-green/15 px-2.5 py-1 text-[11px] font-semibold text-brand-green transition active:scale-95"
            >
              <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full border border-brand-green text-[9px] leading-none">
                ?
              </span>
              How it works
            </button>
          )}
          {!isLive && (
            <span className="flex items-center gap-1.5 rounded-full bg-warning/15 px-2.5 py-1 text-[11px] font-semibold text-warning">
              <span className="h-1.5 w-1.5 rounded-full bg-warning" />
              Demo
            </span>
          )}
          {onAdmin && (
            <button
              onClick={onAdmin}
              className="px-1 text-[10px] font-medium tracking-wide text-muted/70"
            >
              Admin
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
