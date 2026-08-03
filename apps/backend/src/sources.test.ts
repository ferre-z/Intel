import { test } from "node:test";
import assert from "node:assert";
import { seedSources } from "./sources.js";

test("seed list covers all 8 sectors with valid geolocation", () => {
  const seeds = seedSources();
  const sectors = new Set(["AI", "Physical AI", "Technology startups", "Stocks", "Politics", "Finance", "Relevant all-round news", "Science"]);
  const covered = new Set(seeds.map((s) => s.sector));
  for (const s of sectors) assert.ok(covered.has(s), `missing sector ${s}`);
  const ids = new Set();
  for (const s of seeds) {
    assert.ok(Number.isFinite(s.hqLat) && Number.isFinite(s.hqLon), `bad geo for ${s.name}`);
    assert.ok(s.url.startsWith("http"), `bad url for ${s.name}`);
    assert.ok(!ids.has(s.id), `duplicate id ${s.id}`);
    ids.add(s.id);
    assert.ok(s.scheduleMinutes >= 15 && s.scheduleMinutes <= 60, `bad schedule for ${s.name}`);
  }
  assert.ok(seeds.length >= 40, `expected at least 40 curated sources, got ${seeds.length}`);
});