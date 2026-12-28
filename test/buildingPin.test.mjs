import assert from "node:assert/strict";
import test from "node:test";
import { BUILDING_MAX_SHOPS, planBuildingPin, readPoint } from "../lib/buildingPin.js";

const shop = (id, lat, lng, area = "Satellite, Ahmedabad", address = "") => ({ id, name: `Shop ${id}`, loc: lat == null ? null : { lat, lng, area, address } });

test("every ticked shop gets the pin and keeps its own area and address", () => {
  const r = planBuildingPin([shop("a", 23.0301, 72.5201, "Satellite, Ahmedabad", "2nd floor, 214"), shop("b", 23.031, 72.521, "Satellite")], { lat: 23.03, lng: 72.52 });
  assert.equal(r.updates.length, 2);
  assert.deepEqual(r.updates[0].location, { lat: 23.03, lng: 72.52, area: "Satellite, Ahmedabad", address: "2nd floor, 214" });
  assert.equal(r.updates[1].location.area, "Satellite");
  assert.ok(r.updates[0].movedKm < 0.02 && r.updates[1].movedKm > 0.1);
});

test("30 shops in one building all end on the identical pin", () => {
  const shops = Array.from({ length: 30 }, (_, i) => shop(`s${i}`, 23.03 + i * 0.0001, 72.52 - i * 0.0001));
  const r = planBuildingPin(shops, { lat: 23.0305, lng: 72.5205 });
  assert.equal(r.updates.length, 30);
  assert.equal(new Set(r.updates.map((u) => `${u.location.lat},${u.location.lng}`)).size, 1);
});

test("a shop with no pin and no area is skipped, unless a fallback area is typed", () => {
  const none = shop("n", null);
  const a = planBuildingPin([none, shop("a", 23.03, 72.52)], { lat: 23.03, lng: 72.52 });
  assert.equal(a.updates.length, 1);
  assert.equal(a.skipped[0].id, "n");
  const b = planBuildingPin([none], { lat: 23.03, lng: 72.52 }, "Satellite, Ahmedabad");
  assert.equal(b.updates.length, 1);
  assert.equal(b.updates[0].movedKm, null);
});

test("a pin outside India stops everything with one message", () => {
  assert.match(planBuildingPin([shop("a", 23.03, 72.52), shop("b", 23.03, 72.52)], { lat: 5, lng: 5 }).error, /India/);
});

test("nothing ticked, too many ticked, or no pin", () => {
  assert.match(planBuildingPin([], { lat: 23, lng: 72 }).error, /at least one/);
  assert.match(planBuildingPin(Array.from({ length: BUILDING_MAX_SHOPS + 1 }, (_, i) => shop(`x${i}`, 23, 72)), { lat: 23, lng: 72 }).error, /at most/);
  assert.ok(planBuildingPin([shop("a", 23, 72)], { error: "no" }).error);
});

test("the pin can be a Google Maps link, 'lat, lng' or numbers", () => {
  assert.deepEqual(readPoint("https://www.google.com/maps/place/X/@23.0300,72.5200,17z"), { lat: 23.03, lng: 72.52 });
  assert.deepEqual(readPoint(" 23.03, 72.52"), { lat: 23.03, lng: 72.52 });
  assert.deepEqual(readPoint({ lat: "23.03", lng: "72.52" }), { lat: 23.03, lng: 72.52 });
  assert.ok(readPoint("hello").error);
});
