import { test } from "node:test";
import assert from "node:assert";
import { importantClusters, formatBrief, type RankedCluster } from "./notifications-helpers.js";

test("importantClusters filters rank >= 3", () => {
  const clusters: RankedCluster[] = [{ rank: 2 }, { rank: 5 }, { rank: 3 }];
  const out = importantClusters(clusters);
  assert.strictEqual(out.length, 2);
  assert.strictEqual(out[0]?.rank, 5);
  assert.strictEqual(out[1]?.rank, 3);
});

test("importantClusters returns empty for none qualifying", () => {
  assert.strictEqual(importantClusters([{ rank: 1 }, { rank: 2 }]).length, 0);
  assert.strictEqual(importantClusters([]).length, 0);
});

test("formatBrief wraps sector brief into section", () => {
  const out = formatBrief("AI", "# content");
  assert.ok(out.includes("## AI"));
  assert.ok(out.includes("# content"));
});

test("formatBrief escapes sector to avoid markdown injection", () => {
  const out = formatBrief("A\n# injected", "body");
  assert.ok(!out.includes("\n# injected"));
});
