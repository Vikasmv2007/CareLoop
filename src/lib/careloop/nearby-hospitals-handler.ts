import {
  buildBoundingBox,
  formatReverseLocationLabel,
  isValidCoordinates,
  normalizeNearbyHospitals,
  type Coordinates,
  type NearbyHospitalsApiResponse,
  type RawNominatimHospital,
} from "./nearby-hospitals";

const NOMINATIM_BASE = "https://nominatim.openstreetmap.org";
const USER_AGENT = "CareLoopWalkinLocator/1.0 (+https://careloop.demo)";
const FETCH_TIMEOUT_MS = 7000;

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

async function fetchNominatimJson<T>(url: string): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method: "GET",
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "application/json",
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`Geocoding service returned HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

async function geocodePlaceQuery(
  query: string,
): Promise<{ coords: Coordinates; label: string } | null> {
  const url = `${NOMINATIM_BASE}/search?q=${encodeURIComponent(query)}&format=jsonv2&limit=1&addressdetails=1`;
  const results = await fetchNominatimJson<RawNominatimHospital[]>(url);
  const first = results[0];
  if (!first?.lat || !first?.lon) return null;
  const lat = Number.parseFloat(first.lat);
  const lng = Number.parseFloat(first.lon);
  if (!isValidCoordinates(lat, lng)) return null;
  const label = formatReverseLocationLabel(first, { lat, lng });
  return { coords: { lat, lng }, label };
}

async function reverseGeocode(coords: Coordinates): Promise<string> {
  try {
    const url = `${NOMINATIM_BASE}/reverse?lat=${coords.lat.toFixed(6)}&lon=${coords.lng.toFixed(6)}&format=jsonv2&addressdetails=1`;
    const data = await fetchNominatimJson<{
      address?: Record<string, string | undefined>;
      display_name?: string;
    }>(url);
    return formatReverseLocationLabel(data, coords);
  } catch {
    return `${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}`;
  }
}

async function searchHospitalsAround(
  coords: Coordinates,
  radiusKm: number,
  includeClinics: boolean,
): Promise<RawNominatimHospital[]> {
  const box = buildBoundingBox(coords, radiusKm);
  const viewbox = `${box.left.toFixed(5)},${box.top.toFixed(5)},${box.right.toFixed(5)},${box.bottom.toFixed(5)}`;
  const searchQuery = includeClinics ? "clinic" : "hospital";
  const url =
    `${NOMINATIM_BASE}/search?q=${encodeURIComponent(searchQuery)}` +
    `&format=jsonv2&limit=20&bounded=1&viewbox=${viewbox}&addressdetails=1&extratags=1`;
  return fetchNominatimJson<RawNominatimHospital[]>(url);
}

export async function handleNearbyHospitalsRequest(request: Request): Promise<Response> {
  if (request.method !== "GET") {
    return jsonResponse({ ok: false, error: "Method not allowed." }, 405);
  }

  const reqUrl = new URL(request.url);
  const latParam = reqUrl.searchParams.get("lat");
  const lngParam = reqUrl.searchParams.get("lng");
  const queryParam = reqUrl.searchParams.get("q")?.trim() ?? "";
  const requestedRadiusRaw = Number.parseFloat(reqUrl.searchParams.get("radiusKm") ?? "6");
  const baseRadiusKm = Number.isFinite(requestedRadiusRaw)
    ? Math.min(25, Math.max(2, requestedRadiusRaw))
    : 6;

  try {
    let center: Coordinates;
    let locationLabel: string;

    if (queryParam) {
      if (queryParam.length < 2 || queryParam.length > 120) {
        return jsonResponse({ ok: false, error: "Enter a valid area or city name." }, 400);
      }
      const found = await geocodePlaceQuery(queryParam);
      if (!found) {
        return jsonResponse(
          {
            ok: false,
            error: `Could not find location "${queryParam}". Try adding your city or pincode.`,
          },
          404,
        );
      }
      center = found.coords;
      locationLabel = found.label;
    } else {
      const lat = latParam ? Number.parseFloat(latParam) : Number.NaN;
      const lng = lngParam ? Number.parseFloat(lngParam) : Number.NaN;
      if (!isValidCoordinates(lat, lng)) {
        return jsonResponse(
          {
            ok: false,
            error: "Valid latitude and longitude (or a place name) are required.",
          },
          400,
        );
      }
      center = { lat, lng };
      locationLabel = await reverseGeocode(center);
    }

    // Try requested radius first; expand once if results are sparse (e.g., suburbs/rural areas)
    let usedRadiusKm = baseRadiusKm;
    let rawResults = await searchHospitalsAround(center, usedRadiusKm, false);
    let hospitals = normalizeNearbyHospitals(rawResults, center, usedRadiusKm);

    if (hospitals.length < 3 && usedRadiusKm < 15) {
      usedRadiusKm = Math.max(15, usedRadiusKm * 2);
      const expanded = await searchHospitalsAround(center, usedRadiusKm, false);
      rawResults = [...rawResults, ...expanded];
      hospitals = normalizeNearbyHospitals(rawResults, center, usedRadiusKm);
    }

    if (hospitals.length === 0) {
      const clinics = await searchHospitalsAround(center, Math.max(12, usedRadiusKm), true);
      hospitals = normalizeNearbyHospitals(clinics, center, Math.max(12, usedRadiusKm));
    }

    const body: NearbyHospitalsApiResponse = {
      ok: true,
      center,
      locationLabel,
      radiusKm: usedRadiusKm,
      hospitals,
      source: "openstreetmap-nominatim",
    };
    return jsonResponse(body, 200);
  } catch (err) {
    const isAbort = err instanceof Error && err.name === "AbortError";
    return jsonResponse(
      {
        ok: false,
        error: isAbort
          ? "Nearby hospital lookup timed out. Please try again."
          : "Could not reach the hospital directory service right now.",
      },
      502,
    );
  }
}
