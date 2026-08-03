import { test } from "node:test";
import assert from "node:assert";
import { composeFile, CRAWL4AI_HEALTH, SEARXNG_URL, DockerManager } from "./docker-manager.js";

test("constants point at localhost ports", () => {
  assert.strictEqual(SEARXNG_URL, "http://127.0.0.1:8888");
  assert.strictEqual(CRAWL4AI_HEALTH, "http://127.0.0.1:11235/health");
});

test("compose file template contains both services", () => {
  const f = composeFile("/tmp/intel-data");
  assert.ok(f.includes("searxng-core"));
  assert.ok(f.includes("crawl4ai"));
  assert.ok(f.includes("/tmp/intel-data"));
});

test("status probes both endpoints and reports unreachable", async (t) => {
  t.mock.method(globalThis, "fetch", async () => new Response("down", { status: 503 }));
  const dm = new DockerManager("/tmp/compose-dir", "/tmp/intel-data");
  const st = await dm.status();
  assert.strictEqual(st.searxng, false);
  assert.strictEqual(st.crawl4ai, false);
});