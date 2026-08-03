import { test } from "node:test";
import assert from "node:assert";
import { nextCycleAllowed, createPipeline, type PipelineDeps } from "./pipeline.js";
import { openStore, type Source, type Article } from "./store.js";

test("nextCycleAllowed enforces per-source min interval", () => {
  assert.ok(nextCycleAllowed(undefined, 15));
  assert.ok(nextCycleAllowed(0, 15));
  assert.ok(!nextCycleAllowed(Date.now(), 15));
});

function makeSource(): Source {
  return {
    id: "s1",
    name: "Test Source",
    url: "http://example.com/feed",
    sector: "AI",
    hqLat: 0,
    hqLon: 0,
    scheduleMinutes: 30,
    enabled: true,
  };
}

function feedXml(items: Array<{ title: string; link: string; pubDate: string }>): string {
  return (
    `<?xml version="1.0"?><rss><channel>` +
    items
      .map((it) => `<item><title>${it.title}</title><link>${it.link}</link><description>d</description><pubDate>${it.pubDate}</pubDate></item>`)
      .join("") +
    `</channel></rss>`
  );
}

function makeDeps(store: ReturnType<typeof openStore>): PipelineDeps {
  return {
    store,
    config: {
      dataRoot: "/tmp/intel-test-data",
      ipcPort: 43110,
      sectors: ["AI", "Physical AI", "Technology startups", "Stocks", "Politics", "Finance", "Relevant all-round news", "Science"],
      llm: { model: "nvidia/nemotron-3-ultra-550b-a55b", baseUrl: "https://integrate.api.nvidia.com/v1", maxTokens: 32768 },
      freshnessMinutes: { min: 15, max: 60 },
      briefWindowHours: 24,
    },
    classify: async (items) => new Map(items.map((i) => [i.id, "AI"])),
    agentPrompt: async (system, user) => `${system}\n${user}`,
    briefWriter: async (clusters) =>
      clusters.map((c) => ({
        id: c.cluster.id,
        sector: c.cluster.sector ?? "Relevant all-round news",
        content: "brief",
        windowStart: Date.now() - 24 * 3600_000,
        windowEnd: Date.now(),
        createdAt: Date.now(),
      })),
    minCycleMinutes: 15,
    onError: (e) => {
      throw e;
    },
  };
}

test("runSourceCycle fetches, inserts, classifies, persists clusters, writes briefs", async (t) => {
  const store = openStore(":memory:");
  const source = makeSource();
  let briefCalled = 0;

  const items = [
    { title: "NVIDIA Beats Earnings", link: "http://example.com/a1", pubDate: "Mon, 02 Aug 2026 10:00:00 GMT" },
    { title: "OpenAI Ships New Model", link: "http://example.com/a2", pubDate: "Mon, 02 Aug 2026 09:00:00 GMT" },
  ];

  const deps = makeDeps(store);
  const orig = deps.briefWriter;
  deps.briefWriter = async (clusters, _cfg, _store, agentPrompt) => {
    briefCalled++;
    assert.strictEqual(await agentPrompt("sys", "usr"), "sys\nusr");
    return orig(clusters, _cfg, _store, agentPrompt);
  };

  const fetchMock = t.mock.method(globalThis, "fetch", async () => new Response(feedXml(items), { status: 200 }));

  try {
    const pipeline = createPipeline(deps);
    const { inserted } = await pipeline.runSourceCycle(source);
    assert.strictEqual(inserted, 2);

    const all = store.articles.recentSince(0);
    assert.strictEqual(all.length, 2);
    assert.ok(all.every((a) => a.sector === "AI"));

    const clusters = store.clusters.listBySector(undefined);
    assert.ok(clusters.length >= 1);
    assert.strictEqual(briefCalled, 1);
  } finally {
    fetchMock.mock.restore();
  }
});

test("runSourceCycle dedupes re-observed urls", async (t) => {
  const store = openStore(":memory:");
  const source = makeSource();
  const existing: Article = {
    id: "a1",
    sourceId: "s1",
    url: "http://example.com/a1",
    title: "NVIDIA Beats Earnings",
    normalizedTitle: "nvidia beats earnings",
    summary: "",
    content: "",
    publishedAt: Date.now(),
    fetchedAt: Date.now(),
  };
  store.articles.insert(existing);
  store.entities.upsertForArticle("a1", ["NVIDIA"]);

  const items = [
    { title: "NVIDIA Beats Earnings", link: "http://example.com/a1", pubDate: "Mon, 02 Aug 2026 10:00:00 GMT" },
    { title: "OpenAI Ships New Model", link: "http://example.com/a2", pubDate: "Mon, 02 Aug 2026 09:00:00 GMT" },
  ];
  const fetchMock = t.mock.method(globalThis, "fetch", async () => new Response(feedXml(items), { status: 200 }));

  try {
    const pipeline = createPipeline(makeDeps(store));
    const { inserted } = await pipeline.runSourceCycle(source);
    assert.strictEqual(inserted, 1);
    assert.strictEqual(store.articles.recentSince(0).length, 2);
  } finally {
    fetchMock.mock.restore();
  }
});