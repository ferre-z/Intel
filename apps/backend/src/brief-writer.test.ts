import { test } from "node:test";
import assert from "node:assert";
import { briefId, buildBriefSystemPrompt, buildBriefUserMessage, writeBriefs } from "./brief-writer.js";
import { openStore } from "./store.js";
import type { AppConfig } from "./config.js";

test("briefId is sector slug + date", () => {
  assert.strictEqual(briefId("Relevant all-round news", new Date("2026-08-02T10:00:00Z")), "brief-relevant-all-round-news-2026-08-02");
});

test("buildBriefSystemPrompt names the sector and demands factual ranked output", () => {
  const p = buildBriefSystemPrompt("AI");
  assert.ok(p.includes('"AI"'));
  assert.ok(p.includes("ranked brief"));
  assert.ok(p.includes("No opinions"));
});

test("buildBriefUserMessage serializes clusters with truncated summaries", () => {
  const msg = buildBriefUserMessage([
    {
      cluster: { id: "c1", sector: "AI", title: "T", rank: 1, createdAt: 1 },
      articles: [{ id: "a1", sourceId: "s1", url: "https://a.com", title: "T", normalizedTitle: "t", summary: "x".repeat(500), content: "", publishedAt: 1, fetchedAt: 1 }],
    },
  ]);
  const parsed = JSON.parse(msg) as { rank: number; articles: { summary: string }[] }[];
  assert.strictEqual(parsed.length, 1);
  const [first] = parsed;
  assert.ok(first);
  const summary = first.articles[0]?.summary;
  assert.ok(summary);
  assert.ok(summary.length <= 300);
});

test("writeBriefs groups by sector and upserts one brief per sector", async () => {
  const store = openStore(":memory:");
  const config = {
    dataRoot: "/tmp/x",
    ipcPort: 43110,
    sectors: [],
    llm: { model: "m", baseUrl: "u", maxTokens: 10 },
    freshnessMinutes: { min: 15, max: 60 },
    briefWindowHours: 24,
  } as AppConfig;
  const calls: string[] = [];
  const agentPrompt = async (system: string, user: string) => {
    calls.push(system);
    return `brief for ${user.slice(0, 20)}`;
  };
  const clusters = [
    {
      cluster: { id: "c1", sector: "AI", title: "AI story", rank: 1, createdAt: 1 },
      articles: [{ id: "a1", sourceId: "s1", url: "https://a.com", title: "AI story", normalizedTitle: "ai story", summary: "s", content: "", publishedAt: 1, fetchedAt: 1 }],
    },
    {
      cluster: { id: "c2", sector: "AI", title: "AI story 2", rank: 2, createdAt: 2 },
      articles: [{ id: "a2", sourceId: "s1", url: "https://a.com/2", title: "AI story 2", normalizedTitle: "ai story 2", summary: "s", content: "", publishedAt: 2, fetchedAt: 2 }],
    },
    {
      cluster: { id: "c3", sector: "Stocks", title: "Stock story", rank: 1, createdAt: 3 },
      articles: [{ id: "a3", sourceId: "s1", url: "https://a.com/3", title: "Stock story", normalizedTitle: "stock story", summary: "s", content: "", publishedAt: 3, fetchedAt: 3 }],
    },
  ];
  const briefs = await writeBriefs(clusters, config, store, agentPrompt);
  assert.strictEqual(briefs.length, 2);
  assert.deepStrictEqual(calls.map((c) => (c.includes('"AI"') ? "AI" : "Stocks")), ["AI", "Stocks"]);
  // stored rows readable back
  const readBack = store.briefs.list();
  assert.strictEqual(readBack.length, 2);
  store.close();
});

test("writeBriefs falls back to default sector for null-sector clusters", async () => {
  const store = openStore(":memory:");
  const config = {
    dataRoot: "/tmp/x",
    ipcPort: 43110,
    sectors: [],
    llm: { model: "m", baseUrl: "u", maxTokens: 10 },
    freshnessMinutes: { min: 15, max: 60 },
    briefWindowHours: 24,
  } as AppConfig;
  const briefs = await writeBriefs(
    [
      {
        cluster: { id: "c1", sector: null, title: "Unclassified", rank: 1, createdAt: 1 },
        articles: [{ id: "a1", sourceId: "s1", url: "https://a.com", title: "Unclassified", normalizedTitle: "unclassified", summary: "s", content: "", publishedAt: 1, fetchedAt: 1 }],
      },
    ],
    config,
    store,
    async () => "ok",
  );
  assert.strictEqual(briefs.length, 1);
  assert.strictEqual(briefs[0]?.sector, "Relevant all-round news");
  store.close();
});