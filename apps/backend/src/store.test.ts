import { test } from "node:test";
import assert from "node:assert";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openStore } from "./store.js";

test("store persists article + entities + cluster round-trip", () => {
  const root = mkdtempSync(join(tmpdir(), "intel-db-"));
  const store = openStore(join(root, "intel.db"));
  store.sources.upsert({ id: "s1", name: "Example", url: "https://example.com/rss", sector: "AI", hqLat: 37.77, hqLon: -122.41, scheduleMinutes: 30, enabled: true });
  store.articles.insert({ id: "a1", sourceId: "s1", url: "https://example.com/a", title: "AI chip breakthrough", normalizedTitle: "ai chip breakthrough", summary: "", content: "", publishedAt: Date.now(), fetchedAt: Date.now() });
  store.entities.upsertForArticle("a1", ["NVIDIA", "chip"]);
  const cl = store.clusters.insert({ id: "c1", sector: "AI", title: "AI chip breakthrough", rank: 1, createdAt: Date.now() });
  store.clusters.linkArticle("c1", "a1");
  store.fetchLog.record("s1", true);
  store.close();
  const store2 = openStore(join(root, "intel.db"));
  assert.strictEqual(store2.sources.list().length, 1);
  const [firstSrc] = store2.sources.list();
  assert.ok(firstSrc);
  assert.strictEqual(firstSrc.name, "Example");
  assert.deepStrictEqual(store2.entities.forArticle("a1"), ["NVIDIA", "chip"]);
  assert.deepStrictEqual(store2.clusters.articlesOf("c1"), ["a1"]);
  assert.deepStrictEqual(store2.articles.recentSince(0).map((a: any) => a.id), ["a1"]);
  store2.close();
  rmSync(root, { recursive: true, force: true });
});

test("store crawlCache and brief upsert round-trip", () => {
  const root = mkdtempSync(join(tmpdir(), "intel-db-"));
  const store = openStore(join(root, "intel.db"));
  store.crawlCache.set("https://example.com/x", "<html>hi</html>");
  assert.strictEqual(store.crawlCache.get("https://example.com/x"), "<html>hi</html>");
  assert.strictEqual(store.crawlCache.get("https://missing"), undefined);
  store.briefs.upsert({ id: "b1", sector: "AI", content: "# Brief", windowStart: 1, windowEnd: 2, createdAt: Date.now() });
  store.chat.insertMessage({ id: "c1", role: "user", content: "hi", createdAt: Date.now() });
  assert.strictEqual(store.chat.listMessages().length, 1);
  store.close();
  rmSync(root, { recursive: true, force: true });
});