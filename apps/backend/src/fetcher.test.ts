import { test } from "node:test";
import assert from "node:assert";
import { parseXml, fetchFeed } from "./fetcher.js";
import type { Source } from "./store.js";

const src: Source = { id: "s1", name: "T", url: "https://example.com/rss", sector: "AI", hqLat: 1, hqLon: 1, scheduleMinutes: 30, enabled: true };

test("parses RSS items", () => {
  const xml = `<?xml version="1.0"?><rss version="2.0"><channel><item><title>Hello</title><link>https://x.com/1</link><pubDate>Tue, 01 Jan 2026 12:00:00 GMT</pubDate><description>Body</description></item></channel></rss>`;
  const items = parseXml(xml);
  assert.strictEqual(items.length, 1);
  assert.strictEqual(items[0]!.title, "Hello");
  assert.strictEqual(items[0]!.link, "https://x.com/1");
  assert.strictEqual(items[0]!.description, "Body");
});

test("parses Atom entries", () => {
  const xml = `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><entry><title>AtomPost</title><link href="https://x.com/2"/><updated>2026-01-01T12:00:00Z</updated></entry></feed>`;
  const items = parseXml(xml);
  assert.strictEqual(items.length, 1);
  assert.strictEqual(items[0]!.title, "AtomPost");
  assert.strictEqual(items[0]!.link, "https://x.com/2");
});

test("fetchFeed returns parsed items on 200", async (t) => {
  const orig = globalThis.fetch;
  t.mock.method(globalThis, "fetch", async () => new Response(`<?xml version="1.0"?><rss><channel><item><title>N</title><link>https://x.com/3</link></item></channel></rss>`, { status: 200 }));
  const items = await fetchFeed(src);
  assert.strictEqual(items.length, 1);
  assert.strictEqual(items[0]!.title, "N");
  globalThis.fetch = orig;
});

test("fetchFeed throws on non-2xx", async (t) => {
  const orig = globalThis.fetch;
  t.mock.method(globalThis, "fetch", async () => new Response("err", { status: 503 }));
  await assert.rejects(() => fetchFeed(src), /HTTP 503/);
  globalThis.fetch = orig;
});