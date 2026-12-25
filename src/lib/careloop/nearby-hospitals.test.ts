import test from "node:test";
import assert from "node:assert/strict";
import {
  buildBoundingBox,
  buildDirectionsUrl,
  calculateBearingDeg,
  calculateDistanceKm,
  formatDistance,
  formatReverseLocationLabel,
  isValidCoordinates,
  normalizeNearbyHospitals,
} from "./nearby-hospitals";

test("validates coordinates correctly", () => {
  assert.equal(isValidCoordinates(12.9279, 77.6271), true);
  assert.equal(isValidCoordinates(95, 77), false);
  assert.equal(isValidCoordinates(12, -190), false);
  assert.equal(isValidCoordinates(Number.NaN, 12), false);
});

test("calculates accurate Haversine distance and formatting", () => {
  const km = calculateDistanceKm({ lat: 12.9279, lng: 77.6271 }, { lat: 12.9352, lng: 77.6245 });
  assert.ok(km > 0.7 && km < 1.0, `Unexpected km: ${km}`);
  assert.equal(formatDistance(0.45), "450 m");
  assert.equal(formatDistance(2.34), "2.3 km");
  assert.equal(formatDistance(14.8), "15 km");
});

test("computes bearing and bounding box properly", () => {
  const north = calculateBearingDeg({ lat: 12.9, lng: 77.6 }, { lat: 13.0, lng: 77.6 });
  assert.equal(north, 0);
  const east = calculateBearingDeg({ lat: 12.9, lng: 77.6 }, { lat: 12.9, lng: 77.7 });
  assert.ok(east >= 88 && east <= 92);

  const box = buildBoundingBox({ lat: 12.9279, lng: 77.6271 }, 5);
  assert.ok(box.left < 77.6271 && box.right > 77.6271);
  assert.ok(box.bottom < 12.9279 && box.top > 12.9279);
});

test("normalizes, deduplicates, and sorts nearby hospitals nearest-first", () => {
  const origin = { lat: 12.9279, lng: 77.6271 };
  const items = normalizeNearbyHospitals(
    [
      {
        osm_type: "way",
        osm_id: 2,
        lat: "12.9610",
        lon: "77.6380",
        name: "Farther Multispeciality Hospital",
        type: "hospital",
        address: { road: "100 Feet Road", suburb: "Indiranagar", city: "Bengaluru" },
        extratags: { emergency: "yes", phone: "+91 80 1111 2222" },
      },
      {
        osm_type: "way",
        osm_id: 1,
        lat: "12.9310",
        lon: "77.6280",
        name: "Close City Clinic",
        type: "clinic",
        address: { road: "80 Feet Road", suburb: "Koramangala", city: "Bengaluru" },
        extratags: { opening_hours: "Mo-Sa 08:00-20:00" },
      },
      {
        osm_type: "node",
        osm_id: 3,
        lat: "12.93105",
        lon: "77.62805",
        name: "Close City Clinic",
        type: "clinic",
      },
      {
        osm_type: "node",
        osm_id: 4,
        lat: "14.5000",
        lon: "79.0000",
        name: "Too Far Hospital",
        type: "hospital",
      },
    ],
    origin,
    10,
  );

  assert.equal(items.length, 2);
  assert.equal(items[0]?.name, "Close City Clinic");
  assert.equal(items[0]?.category, "clinic");
  assert.equal(items[0]?.openingHours, "Mo-Sa 08:00-20:00");
  assert.equal(items[1]?.name, "Farther Multispeciality Hospital");
  assert.equal(items[1]?.emergency, true);
  assert.equal(items[1]?.phone, "+91 80 1111 2222");
  assert.ok(items[0]!.distanceKm < items[1]!.distanceKm);
  assert.match(items[0]!.directionsUrl, /google\.com\/maps\/dir/);
});

test("builds directions URL and reverse location label", () => {
  const url = buildDirectionsUrl({ lat: 12.9352, lng: 77.6245 }, { lat: 12.9279, lng: 77.6271 });
  assert.match(url, /origin=12\.927900%2C77\.627100/);
  assert.match(url, /destination=12\.935200%2C77\.624500/);

  const label = formatReverseLocationLabel(
    { address: { suburb: "Koramangala", city: "Bengaluru" } },
    { lat: 12.9279, lng: 77.6271 },
  );
  assert.equal(label, "Koramangala, Bengaluru");
});
