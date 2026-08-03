import { test } from "node:test";
import assert from "node:assert";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadConfig } from "./config.js";
import { openStore } from "./store.js";
import { seedSources } from "./sources.js";
import { createPipeline } from "./pipeline.js";
import { writeBriefs } from "./brief-writer.js";

const RSS = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel>
<title>Test Feed</title>
<item>
  <title>NVIDIA Beats Earnings Expectations | CNBC</title>
  <link>http://example.com/nvidia-earnings</link>
  <pubDate>${new Date().toUTCString()}</pubDate>
  <description><![CDATA[NVIDIA posted record quarterly revenue driven by AI datacenter demand.]]></description>
</item>
<item>
  <title>OpenAI Ships New Model | TechCrunch</title>
  <link>http://example.com/openai-model</link>
  <pubDate>${new Date().toUTCString()}</pubDate>
  <description><![CDATA[OpenAI released its latest model with improved reasoning across benchmarks.]]></description>
</item>
</channel></rss>`;

test("full pipeline: seed -> fetch -> store -> cluster -> brief (mocked network + LLM)", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "intel-e2e-"));
  const cfg = loadConfig(join(root, "config"));
  cfg.dataRoot = join(root, "data");
  mkdirSync(cfg.dataRoot, { recursive: true });
  const store = openStore(join(cfg.dataRoot, "intel.db"));

  const fetchMock = t.mock.method(globalThis, "fetch", async () =>
    new Response(RSS, { status: 200, headers: { "content-type": "text/xml" } }),
  );

  for (const s of seedSources()) store.sources.upsert(s);

  const agentPrompt = async (system: string, user: string) => `${system}\n${user}`;
  const pipeline = createPipeline({
    store,
    config: cfg,
    classify: async (items) => new Map(items.map((i) => [i.id, "AI"])),
    briefWriter: writeBriefs,
    agentPrompt,
    minCycleMinutes: 15,
    onError: () => {},
  });

  const [src] = store.sources.list();
  assert.ok(src, "seeded source exists");

  const { inserted } = await pipeline.runSourceCycle(src);
  assert.equal(inserted, 2, "both feed items inserted");
  assert.equal(fetchMock.mock.callCount(), 1, "one feed fetch per cycle");

  const articles = store.articles.recentSince(0);
  assert.equal(articles.length, 2, "articles persisted");
  assert.ok(articles.every((a) => a.sector === "AI"), "classify applied sector");

  const clusters = store.clusters.listBySector(undefined);
  assert.ok(clusters.length >= 1, "at least one cluster formed");

  const briefs = store.briefs.list(undefined);
  assert.ok(briefs.length >= 1, "at least one brief written");

  store.close();
  fetchMock.mock.restore();
  rmSync(root, { recursive: true, force: true });
});
