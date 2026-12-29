import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import Header from "../components/Header";
import BottomNav from "../components/BottomNav";
import MapView from "../components/MapView";
import StationSheet from "../components/StationSheet";
import ContactModal from "../components/ContactModal";
import AdminLoginModal from "../components/AdminLoginModal";
import RequestStationModal from "../components/RequestStationModal";
import InstallPrompt from "../components/InstallPrompt";
import HowItWorksModal from "../components/HowItWorksModal";
import { useStations } from "../hooks/useStations";
import { useGeolocation } from "../hooks/useGeolocation";
import { useAuth } from "../hooks/useAuth";
import { useRequests } from "../hooks/useRequests";
import { isSupabaseConfigured } from "../supabase/client";

// Primary screen: full-bleed map with floating header/nav and overlays.
export default function MapPage() {
  const { stations, loading, error, isLive } = useStations();
  const { position, status, locate } = useGeolocation();

  // Admin-only: when signed in, overlay purple pins for requested locations.
  const { session } = useAuth();
  const { requests } = useRequests(!!session);

  const navigate = useNavigate();
  const [selected, setSelected] = useState(null);

  // A station that was changed or taken away while its sheet is open.
  useEffect(() => {
    setSelected((cur) => cur && (stations.find((s) => s.id === cur.id) ?? null));
  }, [stations]);
  const [contactOpen, setContactOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [requestOpen, setRequestOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  // Supabase configured -> open the login dialog; demo -> go to /admin passcode.
  const handleAdmin = () =>
    isSupabaseConfigured ? setAdminOpen(true) : navigate("/admin");

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden">
      <MapView
        stations={stations}
        fitStations
        selectedId={selected?.id}
        onSelectStation={setSelected}
        userPosition={position}
        requests={session ? requests : []}
      />

      <Header
        isLive={isLive}
        onAdmin={handleAdmin}
        onHelp={() => setHelpOpen(true)}
      />

      {error && !loading && (
        <div className="absolute left-0 right-0 top-24 z-20 px-4">
          <p className="mx-auto max-w-md rounded-xl bg-critical/15 px-3 py-2 text-center text-xs font-semibold text-critical">
            Couldn't load stations ({error.message || "connection error"})
          </p>
        </div>
      )}

      {loading && (
        <div className="absolute inset-0 z-10 flex items-center justify-center">
          <span className="rounded-full bg-surface/90 px-4 py-2 text-sm font-medium text-ink shadow">
            Loading P.I.C. Points…
          </span>
        </div>
      )}

      <BottomNav
        onLocate={locate}
        onContact={() => setContactOpen(true)}
        onRequest={() => setRequestOpen(true)}
        locating={status === "locating"}
      />

      <InstallPrompt />

      <StationSheet station={selected} onClose={() => setSelected(null)} />
      <HowItWorksModal
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        onContact={() => setContactOpen(true)}
      />
      <ContactModal
        open={contactOpen}
        onClose={() => setContactOpen(false)}
        onRequest={() => setRequestOpen(true)}
      />
      <RequestStationModal
        open={requestOpen}
        onClose={() => setRequestOpen(false)}
      />
      <AdminLoginModal open={adminOpen} onClose={() => setAdminOpen(false)} />
    </div>
  );
}
