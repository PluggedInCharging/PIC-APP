import { APP_CONFIG } from "../config";

// ------------------------------------------------------------------
// Coordinate helpers shared by the admin forms and the map "Move" flow.
//
// Why this exists: on 2026-08-30 a P.I.C. Point was saved with longitude
// +81.3792 instead of -81.3792 (a dropped minus sign). Nothing checked it,
// so the pin quietly jumped to the other side of the planet. checkCoords()
// catches the common typos (missing sign, swapped lat/lng, non-numbers)
// and offers a one-tap fix instead of silently saving nonsense.
// ------------------------------------------------------------------

const EARTH_RADIUS_M = 6371000;

/** Great-circle distance in metres between two {latitude, longitude}. */
export function distanceMeters(a, b) {
  if (!a || !b) return 0;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLng = toRad(b.longitude - a.longitude);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.latitude)) *
      Math.cos(toRad(b.latitude)) *
      Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(s));
}

export function formatDistance(m) {
  if (m < 1000) return `${Math.round(m)} m`;
  if (m < 100000) return `${(m / 1000).toFixed(1)} km`;
  return `${Math.round(m / 1000).toLocaleString()} km`;
}

// Accepts "−" (unicode minus) and en/em dashes that phone keyboards and
// autocorrect like to substitute for a plain hyphen.
function toNumber(v) {
  if (typeof v === "number") return v;
  const s = String(v ?? "")
    .trim()
    .replace(/[−–—]/g, "-")
    .replace(/,/g, ".");
  if (s === "") return NaN;
  return Number(s);
}

function inArea(lat, lng, area) {
  return (
    lat >= area.minLat &&
    lat <= area.maxLat &&
    lng >= area.minLng &&
    lng <= area.maxLng
  );
}

/**
 * Validate a latitude / longitude pair typed by an admin (or produced by
 * a map drag).
 *
 * Returns:
 *   { status: "ok",    lat, lng }
 *   { status: "warn",  lat, lng, message }          // unusual but allowed
 *   { status: "error", message, fix? }              // must not be saved
 *
 * `fix` (when present) is { lat, lng, label } — the value we think the
 * admin meant, so the UI can offer a one-tap correction.
 */
export function checkCoords(latInput, lngInput) {
  const area = APP_CONFIG.serviceArea;
  const lat = toNumber(latInput);
  const lng = toNumber(lngInput);

  if (Number.isNaN(lat) || Number.isNaN(lng)) {
    return {
      status: "error",
      message:
        "Latitude and longitude must both be numbers, e.g. 28.5422 and -81.3792.",
    };
  }

  if (inArea(lat, lng, area)) return { status: "ok", lat, lng };

  // Missing minus sign on longitude (the 2026-08-30 incident).
  if (lng > 0 && inArea(lat, -lng, area)) {
    return {
      status: "error",
      lat,
      lng,
      message: `Longitude is positive, which puts this point on the other side of the world. In ${area.label} it must be negative.`,
      fix: { lat, lng: -lng, label: `Use ${-lng}` },
    };
  }

  // Wrong sign on latitude.
  if (lat < 0 && inArea(-lat, lng, area)) {
    return {
      status: "error",
      lat,
      lng,
      message: `Latitude is negative, which is in the southern hemisphere. In ${area.label} it must be positive.`,
      fix: { lat: -lat, lng, label: `Use ${-lat}` },
    };
  }

  // Latitude and longitude typed in the wrong boxes.
  if (inArea(lng, lat, area)) {
    return {
      status: "error",
      lat,
      lng,
      message: "Latitude and longitude look swapped.",
      fix: { lat: lng, lng: lat, label: "Swap them" },
    };
  }

  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return {
      status: "error",
      message:
        "That isn't a valid coordinate. Latitude runs -90 to 90 and longitude -180 to 180.",
    };
  }

  return {
    status: "warn",
    lat,
    lng,
    message: `This location is outside the ${area.label} service area. Double-check it before saving.`,
  };
}
