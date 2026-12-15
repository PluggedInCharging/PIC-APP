import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Polyline,
  useMap,
  useMapEvents,
} from "react-leaflet";
import L from "leaflet";
import { APP_CONFIG } from "../config";

// ------------------------------------------------------------------
// Real map — Leaflet via react-leaflet, OpenStreetMap tiles.
// Tile provider is config-driven (APP_CONFIG.map.tileUrl) so switching
// to a keyed free-tier provider later is a one-line change.
//
// Props:
//   stations, selectedId, onSelectStation, userPosition, requests
//   fitStations  — on first load, zoom to fit every station
//   admin        — null for the public map. For the admin map:
//                  { movingId, movingPosition, onEdit, onMove, onDragEnd }
//
// Pins that would overlap at the current zoom are merged into a green
// count badge ("3"). Tapping it zooms in until they separate; if they
// can't separate (same building) they fan out so each one is tappable.
// ------------------------------------------------------------------
function pinSvg(color, circle = "white", bolt = color) {
  return `
    <svg width="34" height="44" viewBox="0 0 34 44" xmlns="http://www.w3.org/2000/svg">
      <path d="M17 0C7.6 0 0 7.4 0 16.6 0 28 17 44 17 44s17-16 17-27.4C34 7.4 26.4 0 17 0z" fill="${color}"/>
      <circle cx="17" cy="16" r="7" fill="${circle}"/>
      <path d="M18 9 12 18h4l-1 7 6-9h-4l1-7z" fill="${bolt}"/>
    </svg>`;
}

// Brand pins: black with a lime badge; lime with a black badge when selected.
function makeIcon(selected) {
  const pin = selected
    ? pinSvg("#9ef01a", "#050605", "#9ef01a")
    : pinSvg("#050605", "#9ef01a", "#050605");
  return L.divIcon({
    className: "pic-pin",
    html: `<div style="transform:${selected ? "scale(1.15)" : "scale(1)"};transform-origin:bottom center;filter:drop-shadow(0 3px 4px rgba(0,0,0,.45))">${pin}</div>`,
    iconSize: [34, 44],
    iconAnchor: [17, 44],
    popupAnchor: [0, -42],
  });
}

// Admin "Move" mode: the pin being repositioned is amber and bobs.
const movingIcon = L.divIcon({
  className: "pic-pin",
  html: `<div class="pic-pin-moving">${pinSvg("#ffc53d")}</div>`,
  iconSize: [34, 44],
  iconAnchor: [17, 44],
});

// Cluster badge: a green circle with the number of P.I.C. Points inside.
function clusterIcon(count, { selected, open }) {
  const size = count < 10 ? 42 : count < 100 ? 48 : 54;
  const cls = [
    "pic-cluster-inner",
    selected && "is-selected",
    open && "is-open",
  ]
    .filter(Boolean)
    .join(" ");
  return L.divIcon({
    className: "pic-cluster",
    html: `<div class="${cls}" role="button" aria-label="${count} P.I.C. Points here">${count}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

// Requested locations (admin-only) use a purple pin.
const requestIcon = L.divIcon({
  className: "pic-request-map-pin",
  html: `<div style="filter:drop-shadow(0 3px 4px rgba(0,0,0,.45))">${pinSvg("#7c3aed")}</div>`,
  iconSize: [34, 44],
  iconAnchor: [17, 44],
});

// User location: blue dot with a white ring.
const userIcon = L.divIcon({
  className: "pic-user",
  html: `<div style="position:relative;width:18px;height:18px">
      <span style="position:absolute;inset:0;border-radius:9999px;background:#5aaeff;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.3)"></span>
    </div>`,
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});

// ---- Clustering ----------------------------------------------------
// Two pins closer than this (in screen pixels at a given zoom) merge.
const CLUSTER_RADIUS_PX = 44;

function toLatLng(station) {
  return [station.coordinates.latitude, station.coordinates.longitude];
}

/**
 * Greedy pixel-distance clustering. Small station counts, so O(n²) is
 * fine and the result is stable (input order is stable).
 */
function buildClusters(stations, map, zoom) {
  const clusters = [];
  for (const s of stations) {
    const pt = map.project(toLatLng(s), zoom);
    let target = null;
    for (const cl of clusters) {
      if (pt.distanceTo(cl.point) <= CLUSTER_RADIUS_PX) {
        target = cl;
        break;
      }
    }
    if (target) {
      target.members.push(s);
      // Keep the badge at the running centroid of its members.
      const n = target.members.length;
      target.point = target.point
        .multiplyBy((n - 1) / n)
        .add(pt.divideBy(n));
    } else {
      clusters.push({ point: pt, members: [s] });
    }
  }
  return clusters.map((cl) => {
    const ll = map.unproject(cl.point, zoom);
    return {
      key: cl.members
        .map((m) => m.id)
        .sort()
        .join("|"),
      center: [ll.lat, ll.lng],
      members: cl.members,
    };
  });
}

/** Fan-out ("spider") positions around a centre, in map coordinates. */
function spiderPositions(map, center, n) {
  const zoom = map.getZoom();
  const cp = map.project(center, zoom);
  const radius = 36 + n * 4;
  return Array.from({ length: n }, (_, i) => {
    const angle = (2 * Math.PI * i) / n - Math.PI / 2;
    const p = cp.add([Math.cos(angle) * radius, Math.sin(angle) * radius]);
    const ll = map.unproject(p, zoom);
    return [ll.lat, ll.lng];
  });
}

// ---- Layers ----------------------------------------------------------

// Pans/zooms to the user once we have their position.
function RecenterOnUser({ userPosition }) {
  const map = useMap();
  useEffect(() => {
    if (userPosition) {
      map.flyTo([userPosition.latitude, userPosition.longitude], 15, {
        duration: 0.8,
      });
    }
  }, [userPosition, map]);
  return null;
}

// Once stations arrive, zoom so every pin is on screen (public and admin
// maps). Extra top/bottom padding keeps pins clear of the floating header
// and bottom bar.
function FitStationsOnce({ stations, skip }) {
  const map = useMap();
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    // The customer already asked for "Near Me": stay on them.
    if (skip) {
      done.current = true;
      return;
    }
    const pts = stations.filter((s) => s.coordinates).map(toLatLng);
    if (pts.length === 0) return;
    done.current = true;
    map.fitBounds(L.latLngBounds(pts), {
      paddingTopLeft: [32, 100],
      paddingBottomRight: [32, 120],
      maxZoom: 15,
    });
  }, [stations, map, skip]);
  return null;
}

function AdminPopup({ station, onEdit, onMove }) {
  const map = useMap();
  const c = station.coordinates;
  return (
    <div className="min-w-[200px]">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-brand-green">
        P.I.C. Point
      </p>
      <p className="mt-0.5 text-sm font-bold leading-snug text-ink">
        {station.name}
      </p>
      {station.address && (
        <p className="mt-0.5 text-xs leading-snug text-muted">
          {station.address}
        </p>
      )}
      <p className="mt-1 font-mono text-[11px] text-muted">
        {c.latitude.toFixed(5)}, {c.longitude.toFixed(5)}
      </p>
      <div className="mt-2.5 flex gap-2">
        <button
          type="button"
          onClick={() => {
            map.closePopup();
            onEdit(station);
          }}
          className="flex-1 rounded-lg bg-raised py-2 text-xs font-semibold text-white"
        >
          Edit
        </button>
        <button
          type="button"
          onClick={() => {
            map.closePopup();
            onMove(station);
          }}
          className="flex-1 rounded-lg bg-warning py-2 text-xs font-semibold text-ink"
        >
          Move
        </button>
      </div>
    </div>
  );
}

// ---- Draw order -------------------------------------------------------
// Leaflet stacks markers by screen y (southern pins on top). We override
// that so the newest P.I.C. Point wins when two pins overlap. Offsets are
// multiples of Z_STEP, which is larger than any screen height, so age
// always beats latitude. Badges, the selected pin and the moving pin sit
// above everything.
const Z_STEP = 10000;
const Z_SELECTED = 5_000_000;
const Z_BADGE = 6_000_000;
const Z_MOVING = 7_000_000;

function StationMarker({ station, position, selected, onSelect, admin, rank = 0 }) {
  const locked = Boolean(admin?.movingId);
  return (
    <Marker
      position={position}
      icon={makeIcon(selected)}
      zIndexOffset={selected ? Z_SELECTED : rank * Z_STEP}
      bubblingMouseEvents={false}
      eventHandlers={{
        click: () => {
          if (locked) return;
          onSelect?.(station);
        },
      }}
    >
      {admin && !locked && (
        <Popup
          closeButton={false}
          className="pic-admin-popup"
          minWidth={200}
          autoPanPadding={[24, 72]}
        >
          <AdminPopup
            station={station}
            onEdit={admin.onEdit}
            onMove={admin.onMove}
          />
        </Popup>
      )}
    </Marker>
  );
}

/**
 * Renders every station as either a lone pin, a cluster badge, or (when
 * a badge is "open") a fan of pins around the badge.
 */
// Tapping a badge never zooms past this — close enough to tell buildings
// apart, not so close that the block disappears.
const REVEAL_MAX_ZOOM = 18;

function StationLayer({ stations, selectedId, onSelectStation, admin }) {
  const map = useMap();
  const { maxZoom } = APP_CONFIG.map;
  const [zoom, setZoom] = useState(() => map.getZoom());
  // Keys of clusters currently fanned out.
  const [openKeys, setOpenKeys] = useState(() => new Set());
  // After a badge tap we zoom in, then fan out whatever is still stacked:
  // { ids: Set of member ids, zoom: the zoom we asked for }.
  const [reveal, setReveal] = useState(null);

  useMapEvents({
    zoomend: () => setZoom(map.getZoom()),
    zoomstart: () => setOpenKeys(new Set()),
    click: () => setOpenKeys(new Set()),
  });

  // The pin being moved (admin) is drawn separately, never clustered.
  const clusterable = useMemo(
    () =>
      stations.filter((s) => s.coordinates && s.id !== admin?.movingId),
    [stations, admin?.movingId],
  );
  const clusters = useMemo(
    () => buildClusters(clusterable, map, zoom),
    [clusterable, map, zoom],
  );

  // Newest station gets the highest rank (drawn on top).
  const rank = useMemo(() => {
    const byAge = [...stations].sort(
      (a, b) => new Date(a.createdAt ?? 0) - new Date(b.createdAt ?? 0),
    );
    return new Map(byAge.map((s, i) => [s.id, i]));
  }, [stations]);

  // Once the reveal zoom is reached, open every cluster made only of the
  // tapped badge's members — so all of them are visible in one step.
  useEffect(() => {
    if (!reveal || zoom !== reveal.zoom) return;
    const keys = clusters
      .filter(
        (c) =>
          c.members.length > 1 && c.members.every((m) => reveal.ids.has(m.id)),
      )
      .map((c) => c.key);
    setOpenKeys(new Set(keys));
    setReveal(null);
  }, [clusters, zoom, reveal]);

  // If an open cluster disappears (data changed), drop it.
  useEffect(() => {
    if (openKeys.size === 0) return;
    const live = new Set(clusters.map((c) => c.key));
    if ([...openKeys].every((k) => live.has(k))) return;
    setOpenKeys(new Set([...openKeys].filter((k) => live.has(k))));
  }, [clusters, openKeys]);

  function handleClusterClick(cluster) {
    if (openKeys.has(cluster.key)) {
      setOpenKeys((s) => {
        const n = new Set(s);
        n.delete(cluster.key);
        return n;
      });
      return;
    }
    const bounds = L.latLngBounds(cluster.members.map(toLatLng));
    const current = Math.round(map.getZoom());
    // Zoom so the whole group fits on screen (but no closer than
    // REVEAL_MAX_ZOOM). Members still stacked at that zoom — same
    // building — fan out automatically when the zoom finishes.
    const fitZoom = map.getBoundsZoom(bounds, false, L.point(70, 70));
    const zoomTo = Math.min(
      Math.max(fitZoom, current + 1),
      REVEAL_MAX_ZOOM,
      maxZoom,
    );
    if (zoomTo <= current) {
      // Already as close as we go: just fan this one out.
      setOpenKeys((s) => new Set(s).add(cluster.key));
      return;
    }
    setReveal({ ids: new Set(cluster.members.map((m) => m.id)), zoom: zoomTo });
    map.flyTo(bounds.getCenter(), zoomTo, { duration: 0.6 });
  }

  return (
    <>
      {clusters.map((cluster) => {
        if (cluster.members.length === 1) {
          const s = cluster.members[0];
          return (
            <StationMarker
              key={s.id}
              station={s}
              position={toLatLng(s)}
              selected={s.id === selectedId}
              onSelect={onSelectStation}
              admin={admin}
              rank={rank.get(s.id)}
            />
          );
        }

        const open = openKeys.has(cluster.key);
        const containsSelected = cluster.members.some(
          (m) => m.id === selectedId,
        );
        const fan = open
          ? spiderPositions(map, cluster.center, cluster.members.length)
          : null;

        return (
          <Fragment key={cluster.key}>
            <Marker
              position={cluster.center}
              icon={clusterIcon(cluster.members.length, {
                selected: containsSelected && !open,
                open,
              })}
              zIndexOffset={open ? -100 : Z_BADGE}
              bubblingMouseEvents={false}
              eventHandlers={{ click: () => handleClusterClick(cluster) }}
            />
            {fan &&
              cluster.members.map((s, i) => (
                <Fragment key={s.id}>
                  <Polyline
                    positions={[cluster.center, fan[i]]}
                    interactive={false}
                    pathOptions={{
                      color: "#050605",
                      weight: 1.5,
                      opacity: 0.55,
                      dashArray: "3 4",
                    }}
                  />
                  <StationMarker
                    station={s}
                    position={fan[i]}
                    selected={s.id === selectedId}
                    onSelect={onSelectStation}
                    admin={admin}
                    rank={rank.get(s.id)}
                  />
                </Fragment>
              ))}
          </Fragment>
        );
      })}
    </>
  );
}

// Admin "Move" mode: draggable amber pin; tapping the map also moves it.
function MovingMarker({ position, onDragEnd }) {
  const ref = useRef(null);
  useMapEvents({
    click(e) {
      onDragEnd(e.latlng.lat, e.latlng.lng);
    },
  });
  return (
    <Marker
      ref={ref}
      draggable
      position={position}
      icon={movingIcon}
      zIndexOffset={Z_MOVING}
      bubblingMouseEvents={false}
      eventHandlers={{
        dragend() {
          const ll = ref.current?.getLatLng();
          if (ll) onDragEnd(ll.lat, ll.lng);
        },
      }}
    />
  );
}

export default function MapView({
  stations,
  selectedId,
  onSelectStation,
  userPosition,
  requests = [],
  fitStations = false,
  admin = null,
}) {
  const { defaultCenter, defaultZoom, map: mapCfg } = APP_CONFIG;
  const center = useMemo(
    () => [defaultCenter.latitude, defaultCenter.longitude],
    [defaultCenter],
  );

  const moving =
    admin?.movingId && admin.movingPosition
      ? { id: admin.movingId, position: admin.movingPosition }
      : null;

  return (
    // `isolate` traps Leaflet's internal z-index (panes/controls up to 800)
    // in its own stacking context so the floating header/nav/sheets
    // (z-20+) render above the map.
    <div className="absolute inset-0 z-0 isolate">
      <MapContainer
        center={center}
        zoom={defaultZoom}
        zoomControl={false}
        attributionControl={true}
        className="h-full w-full"
      >
        <TileLayer
          url={mapCfg.tileUrl}
          attribution={mapCfg.tileAttribution}
          maxZoom={mapCfg.maxZoom}
        />

        <StationLayer
          stations={stations}
          selectedId={selectedId}
          onSelectStation={onSelectStation}
          admin={admin}
        />

        {moving && (
          <MovingMarker
            position={moving.position}
            onDragEnd={admin.onDragEnd}
          />
        )}

        {/* Admin-only purple pins for requested locations */}
        {requests.map((req) => {
          const c = req.coordinates;
          if (!c) return null;
          return (
            <Marker
              key={`req-${req.id}`}
              position={[c.latitude, c.longitude]}
              icon={requestIcon}
            >
              <Popup>
                <div style={{ minWidth: 160 }}>
                  <strong>Requested location</strong>
                  <div style={{ marginTop: 4 }}>{req.name}</div>
                  {req.description && (
                    <div style={{ marginTop: 4, color: "#a3a99b" }}>
                      {req.description}
                    </div>
                  )}
                  <div style={{ marginTop: 4, fontSize: 12, color: "#a3a99b" }}>
                    {req.phone} · {req.email}
                  </div>
                </div>
              </Popup>
            </Marker>
          );
        })}

        {userPosition && (
          <Marker
            position={[userPosition.latitude, userPosition.longitude]}
            icon={userIcon}
          />
        )}

        {fitStations && (
          <FitStationsOnce stations={stations} skip={!!userPosition} />
        )}
        <RecenterOnUser userPosition={userPosition} />
      </MapContainer>
    </div>
  );
}
