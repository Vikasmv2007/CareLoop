export interface Coordinates {
  lat: number;
  lng: number;
}

export interface NearbyHospitalItem {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  distanceKm: number;
  bearingDeg: number;
  emergency: boolean;
  openingHours: string | null;
  phone: string | null;
  category: "hospital" | "clinic";
  directionsUrl: string;
  source: "openstreetmap";
}

export interface NearbyHospitalsApiResponse {
  ok: boolean;
  center: Coordinates;
  locationLabel: string;
  radiusKm: number;
  hospitals: NearbyHospitalItem[];
  source: "openstreetmap-nominatim";
  error?: string;
}

export interface RawNominatimHospital {
  place_id?: number;
  osm_type?: string;
  osm_id?: number;
  lat?: string;
  lon?: string;
  name?: string;
  display_name?: string;
  category?: string;
  type?: string;
  address?: Record<string, string | undefined>;
  extratags?: Record<string, string | undefined>;
}

const EARTH_RADIUS_KM = 6371;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function toDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

export function isValidCoordinates(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

export function calculateDistanceKm(from: Coordinates, to: Coordinates): number {
  const dLat = toRad(to.lat - from.lat);
  const dLng = toRad(to.lng - from.lng);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(from.lat)) * Math.cos(toRad(to.lat)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(EARTH_RADIUS_KM * c * 100) / 100;
}

export function calculateBearingDeg(from: Coordinates, to: Coordinates): number {
  const lat1 = toRad(from.lat);
  const lat2 = toRad(to.lat);
  const dLng = toRad(to.lng - from.lng);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return Math.round((toDeg(Math.atan2(y, x)) + 360) % 360);
}

export function formatDistance(km: number): string {
  if (!Number.isFinite(km) || km < 0) return "—";
  if (km < 1) return `${Math.max(50, Math.round(km * 1000))} m`;
  if (km < 10) return `${km.toFixed(1)} km`;
  return `${Math.round(km)} km`;
}

export function buildDirectionsUrl(destination: Coordinates, origin?: Coordinates | null): string {
  const dest = `${destination.lat.toFixed(6)},${destination.lng.toFixed(6)}`;
  if (origin && isValidCoordinates(origin.lat, origin.lng)) {
    const orig = `${origin.lat.toFixed(6)},${origin.lng.toFixed(6)}`;
    return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(orig)}&destination=${encodeURIComponent(dest)}&travelmode=driving`;
  }
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(dest)}`;
}

export function buildBoundingBox(
  center: Coordinates,
  radiusKm: number,
): { left: number; top: number; right: number; bottom: number } {
  const clampedKm = Math.min(40, Math.max(1, radiusKm));
  const latDelta = clampedKm / 111.0;
  const cosLat = Math.max(0.2, Math.cos(toRad(center.lat)));
  const lngDelta = clampedKm / (111.0 * cosLat);
  return {
    left: Math.max(-180, center.lng - lngDelta),
    top: Math.min(90, center.lat + latDelta),
    right: Math.min(180, center.lng + lngDelta),
    bottom: Math.max(-90, center.lat - latDelta),
  };
}

export function formatShortAddress(raw: RawNominatimHospital): string {
  const addr = raw.address;
  if (addr) {
    const parts = [
      addr["road"],
      addr["neighbourhood"] || addr["suburb"] || addr["city_district"],
      addr["city"] || addr["town"] || addr["village"] || addr["state_district"],
    ].filter((part): part is string => typeof part === "string" && part.trim().length > 0);
    if (parts.length > 0) {
      return [...new Set(parts)].slice(0, 3).join(", ");
    }
  }
  if (raw.display_name) {
    const pieces = raw.display_name
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    // Skip exact hospital name if repeated as first piece
    const startIdx = raw.name && pieces[0]?.toLowerCase() === raw.name.toLowerCase() ? 1 : 0;
    return pieces.slice(startIdx, startIdx + 3).join(", ");
  }
  return "Address unavailable";
}

export function normalizeNearbyHospitals(
  rawList: RawNominatimHospital[],
  origin: Coordinates,
  maxDistanceKm: number,
): NearbyHospitalItem[] {
  const seen = new Set<string>();
  const items: NearbyHospitalItem[] = [];

  for (const raw of rawList) {
    const lat = raw.lat ? Number.parseFloat(raw.lat) : Number.NaN;
    const lng = raw.lon ? Number.parseFloat(raw.lon) : Number.NaN;
    if (!isValidCoordinates(lat, lng)) continue;

    const displayName =
      (raw.name && raw.name.trim()) || (raw.display_name?.split(",")[0]?.trim() ?? "");
    if (!displayName) continue;

    const distanceKm = calculateDistanceKm(origin, { lat, lng });
    if (distanceKm > maxDistanceKm + 0.5) continue;

    const dedupeKey = `${displayName.toLowerCase()}-${Math.round(lat * 500)}-${Math.round(lng * 500)}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const extra = raw.extratags ?? {};
    const emergencyTag = (extra["emergency"] ?? "").toLowerCase();
    const hours = extra["opening_hours"]?.trim() || null;
    const phone =
      extra["phone"]?.trim() ||
      extra["contact:phone"]?.trim() ||
      extra["emergency:phone"]?.trim() ||
      null;
    const isEmergency =
      emergencyTag === "yes" ||
      (hours !== null && hours.includes("24/7")) ||
      /\b(general hospital|multispeciality|multi-speciality|emergency|medical college|trauma|aiims|apollo|manipal|fortis|narayana|aster|max hospital)\b/i.test(
        displayName,
      );

    const category: "hospital" | "clinic" =
      raw.type === "clinic" || raw.type === "doctors" ? "clinic" : "hospital";

    items.push({
      id: `${raw.osm_type ?? "osm"}-${raw.osm_id ?? raw.place_id ?? items.length}`,
      name: displayName,
      address: formatShortAddress(raw),
      lat,
      lng,
      distanceKm,
      bearingDeg: calculateBearingDeg(origin, { lat, lng }),
      emergency: isEmergency,
      openingHours: hours,
      phone,
      category,
      directionsUrl: buildDirectionsUrl({ lat, lng }, origin),
      source: "openstreetmap",
    });
  }

  return items.sort((a, b) => a.distanceKm - b.distanceKm).slice(0, 12);
}

export function formatReverseLocationLabel(
  payload: { address?: Record<string, string | undefined>; display_name?: string } | null,
  coords: Coordinates,
): string {
  const addr = payload?.address;
  if (addr) {
    const parts = [
      addr["neighbourhood"] || addr["suburb"] || addr["road"],
      addr["city"] || addr["town"] || addr["village"] || addr["state_district"],
    ].filter((s): s is string => typeof s === "string" && s.trim().length > 0);
    if (parts.length > 0) return [...new Set(parts)].join(", ");
  }
  if (payload?.display_name) {
    const parts = payload.display_name
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length >= 2) return `${parts[0]}, ${parts[1]}`;
    if (parts[0]) return parts[0];
  }
  return `${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}`;
}
