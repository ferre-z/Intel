import { test } from "node:test";
import assert from "node:assert";
import { dedupeHosts, mapResults, searchNews } from "./searxng.js";

test("mapResults extracts sources and dedupes by hostname", () => {
  const results = [
    { url: "https://news.example.com/rss", title: "Example News", engine: "google" },
    { url: "https://news.example.com/feed", title: "Example News 2", engine: "google" },
    { url: "https://other.org/feed", title: "Other", engine: "bing" },
  ];
  const out = mapResults(results);
  assert.strictEqual(out.length, 2);
  assert.ok(out.some((s) => s.host === "news.example.com"));
});

test("dedupeHosts collapses same host", () => {
  assert.deepStrictEqual(dedupeHosts(["a.com", "a.com", "b.org"]), ["a.com", "b.org"]);
});

test("searchNews fetches searxng json and maps results", async (t) => {
  const orig = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = orig;
  });
  globalThis.fetch = (async (input: string | URL | Request) => {
    const u = String(input);
    assert.ok(u.includes("/search?"));
    assert.ok(u.includes("format=json"));
    assert.ok(u.includes("categories=news"));
    assert.ok(encodeURIComponent("AI news RSS").length > 0);
    return {
      ok: true,
      status: 200,
      json: async () => ({ results: [{ url: "https://rss.example.com/xml", title: "RSS Ex" }] }),
    } as unknown as Response;
  }) as typeof fetch;
  const out = await searchNews("AI news RSS");
  assert.strictEqual(out.length, 1);
  assert.strictEqual(out[0]?.host, "rss.example.com");
});

test("searchNews throws on non-ok", async (t) => {
  const orig = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = orig;
  });
  globalThis.fetch = (async () => {
    return { ok: false, status: 503 } as unknown as Response;
  }) as typeof fetch;
  await assert.rejects(() => searchNews("politics"), /searxng search: HTTP 503/);
});
