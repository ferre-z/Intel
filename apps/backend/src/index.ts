import { join } from "node:path";
import { homedir } from "node:os";
import { loadConfig } from "./config.js";
import { openStore } from "./store.js";
import { seedSources } from "./sources.js";
import { DockerManager } from "./docker-manager.js";
import { makeChat } from "./llm.js";
import { classifyMany } from "./classifier.js";
import { createScheduler } from "./scheduler.js";
import { createPipeline } from "./pipeline.js";
import { startIpc, type IpcHandlers } from "./ipc.js";
import { writeBriefs } from "./brief-writer.js";
import { addSourceTool, type SourceParams } from "./chat-agent.js";
import type { Source } from "./store.js";

const configDir = process.env.INTEL_CONFIG_DIR ?? join(homedir(), "intel-news", "config");
const config = loadConfig(configDir);
const store = openStore(join(config.dataRoot, "intel.db"));

if (store.sources.list().length === 0) {
  for (const s of seedSources()) store.sources.upsert(s);
}

const docker = new DockerManager(join(import.meta.dirname, "..", "docker"), config.dataRoot);
const llm = makeChat(config.llm, process.env.NVIDIA_API_KEY ?? "");
const chatJson = <T>(messages: Parameters<typeof llm.chatCompleteJson<T>>[0]) => llm.chatCompleteJson<T>(messages);
const agentPrompt = async (system: string, user: string) => {
  const text = await llm.chatComplete([{ role: "system", content: system }, { role: "user", content: user }]);
  return text;
};

const pipeline = createPipeline({
  store,
  config,
  classify: (items) => classifyMany(items, chatJson),
  briefWriter: writeBriefs,
  agentPrompt,
  minCycleMinutes: config.freshnessMinutes.min,
  onError: (e) => console.error("[pipeline]", e),
});

const scheduler = createScheduler((s: Source) => pipeline.runSourceCycle(s).then(() => undefined), (e) => console.error("[scheduler]", e));

const upsertSource = (s: SourceParams) => {
  store.sources.upsert({
    id: `src-${Date.now()}`,
    name: s.name,
    url: s.url,
    sector: s.sector ?? "Relevant all-round news",
    hqLat: 0,
    hqLon: 0,
    scheduleMinutes: 30,
    enabled: true,
  });
  scheduler.reschedule(store.sources.list());
};

const handlers: IpcHandlers = {
  health: async () => ({ docker: await docker.status() }),
  sources: async () => store.sources.list(),
  addSource: async (body) => {
    const tool = addSourceTool({ upsert: upsertSource, reschedule: () => scheduler.reschedule(store.sources.list()) });
    const res = await tool.execute("1", body as unknown as SourceParams);
    return { ok: res.success, output: res.output };
  },
  articles: async (q) => {
    const sourceId = q.get("sourceId");
    if (sourceId) return store.articles.bySourceId(sourceId);
    return store.articles.recentSince(Number(q.get("since") ?? 0));
  },
  clusters: async (q) => store.clusters.listBySector(q.get("sector") ?? undefined),
  briefs: async (q) => store.briefs.list(q.get("sector") ?? undefined),
  feed: async () => ({ articles: store.articles.recentSince(Date.now() - 24 * 3600_000), clusters: store.clusters.listBySector(undefined) }),
  chat: async (body) => `[v1 stub] received: ${(body as { message?: string }).message ?? ""}`,
  status: async () => {
    const sources = store.sources.list();
    const enabled = sources.filter((s) => s.enabled).length;
    const recent = store.articles.recentSince(Date.now() - 24 * 3600_000).length;
    return { enabledSources: enabled, totalSources: sources.length, articles24h: recent };
  },
};

const ipc = await startIpc(config.ipcPort, handlers);
console.log(`backend listening on ${ipc.baseUrl}`);

docker.up().then(() => console.log("[docker] containers up")).catch((e) => console.error("[docker] failed to start:", e));
scheduler.start(store.sources.list());

let shuttingDown = false;
async function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log("shutting down");
  scheduler.stop();
  ipc.close();
  await docker.down().catch(() => undefined);
  store.close();
  process.exit(0);
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);