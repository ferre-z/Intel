import { test } from "node:test";
import assert from "node:assert";
import { latLonToVec3, clusterColor, mergeDense } from "./globe-helpers.js";

test("latLonToVec3 maps equator prime meridian to +x", () => {
  const v = latLonToVec3(0, 0, 1);
  assert.ok(Math.abs(v.x - 1) < 1e-9 && Math.abs(v.y) < 1e-9 && Math.abs(v.z) < 1e-9);
});

test("latLonToVec3 maps north pole to +y", () => {
  const v = latLonToVec3(90, 0, 1);
  assert.ok(Math.abs(v.x) < 1e-9 && Math.abs(v.y - 1) < 1e-9 && Math.abs(v.z) < 1e-9);
});

test("clusterColor goes green to red by rank", () => {
  const low = clusterColor(1);
  const high = clusterColor(5);
  assert.ok(low.g > high.g, "green channel falls with rank");
  assert.ok(high.r > low.r, "red channel rises with rank");
});

test("mergeDense collapses nearby pins", () => {
  const out = mergeDense(
    [
      { id: "a", lat: 40.71, lon: -74.0 },
      { id: "b", lat: 40.72, lon: -74.01 },
    ],
    0.5,
  );
  assert.strictEqual(out.length, 1);
  const [merged] = out;
  assert.ok(merged);
  assert.deepStrictEqual(merged.ids.sort(), ["a", "b"]);
});

test("mergeDense keeps distant pins separate", () => {
  const out = mergeDense(
    [
      { id: "a", lat: 40.71, lon: -74.0 },
      { id: "c", lat: 51.5, lon: -0.12 },
    ],
    0.5,
  );
  assert.strictEqual(out.length, 2);
});
