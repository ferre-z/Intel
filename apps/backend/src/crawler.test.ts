import { test } from "node:test";
import assert from "node:assert";
import { buildCrawlRequest, extractMarkdown, crawl, enrichArticles } from "./crawler.js";
import { openStore } from "./store.js";

test("buildCrawlRequest wraps url in expected shape", () => {
  const body = buildCrawlRequest("https://example.com/a");
  assert.deepStrictEqual(body, { urls: ["https://example.com/a"], max_length: 8000 });
});

test("extractMarkdown pulls markdown from response", () => {
  const resp = { success: true, results: [{ markdown: "# Hello" }] };
  assert.strictEqual(extractMarkdown(resp), "# Hello");
});

test("crawl posts to crawl4ai endpoint and returns markdown", async (t) => {
  let seenUrl = "";
  let seenBody = "";
  t.mock.method(globalThis, "fetch", async (url: unknown, init: unknown) => {
    seenUrl = String(url);
    seenBody = String((init as { body?: string }).body ?? "");
    return new Response(JSON.stringify({ success: true, results: [{ markdown: "# Crawled" }] }), { status: 200 });
  });
  const md = await crawl("https://example.com/x");
  assert.strictEqual(md, "# Crawled");
  assert.ok(seenUrl.includes("/crawl"), `url ${seenUrl}`);
  assert.ok(seenBody.includes("example.com/x"), `body ${seenBody}`);
});

test("enrichArticles fills empty content via cache then crawl", async (t) => {
  const store = openStore(":memory:");
  const a1 = { id: "a1", sourceId: "s", url: "https://example.com/1", title: "t", normalizedTitle: "t", summary: "", content: "", publishedAt: 1, fetchedAt: 1, sector: undefined };
  const a2 = { id: "a2", sourceId: "s", url: "https://example.com/2", title: "t", normalizedTitle: "t", summary: "", content: "", publishedAt: 2, fetchedAt: 2, sector: undefined };
  store.articles.insert(a1);
  store.articles.insert(a2);
  store.crawlCache.set(a2.url, "cached md for a2");
  t.mock.method(globalThis, "fetch", async () => new Response(JSON.stringify({ success: true, results: [{ markdown: "fresh md" }] }), { status: 200 }));
  await enrichArticles([a1, a2], store);
  const got1 = store.articles.getById("a1");
  const got2 = store.articles.getById("a2");
  assert.strictEqual(got1?.content, "fresh md");
  assert.strictEqual(got2?.content, "cached md for a2");
});