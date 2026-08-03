import { join } from "node:path";
import { homedir } from "node:os";
import { mkdirSync } from "node:fs";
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
import { addSourceTool, validateSourceParams, type SourceParams } from "./chat-agent.js";
import { createBriefAgent, createChatAgentInstance } from "./agent.js";
import { enrichArticles } from "./crawler.js";
import { discoverSources } from "./searxng.js";
import type { Source } from "./store.js";

const configDir = process.env.INTEL_CONFIG_DIR ?? join(homedir(), "intel-news", "config");
const config = loadConfig(configDir);
mkdirSync(config.dataRoot, { recursive: true });
const store = openStore(join(config.dataRoot, "intel.db"));

if (store.sources.list().length === 0) {
  for (const s of seedSources()) store.sources.upsert(s);
}

const docker = new DockerManager(join(config.dataRoot, "docker"), config.dataRoot);
const llm = makeChat(config.llm, process.env.NVIDIA_API_KEY ?? "");
const chatJson = <T>(messages: Parameters<typeof llm.chatCompleteJson<T>>[0]) => llm.chatCompleteJson<T>(messages);
const briefAgent = createBriefAgent(config.llm, process.env.NVIDIA_API_KEY ?? "", llm.chatComplete);
const chatAgent = createChatAgentInstance(config.llm, process.env.NVIDIA_API_KEY ?? "", llm.chatComplete);
const agentPrompt = (system: string, user: string) => briefAgent.prompt(system, user);

const pipeline = createPipeline({
  store,
  config,
  classify: (items) => classifyMany(items, chatJson),
  briefWriter: writeBriefs,
  agentPrompt,
  minCycleMinutes: config.freshnessMinutes.min,
  onError: (e) => console.error("[pipeline]", e),
  enrich: (articles) => enrichArticles(articles, store),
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

const addSource = async (body: unknown): Promise<{ ok: boolean; output: string }> => {
  const tool = addSourceTool({ upsert: upsertSource, reschedule: () => scheduler.reschedule(store.sources.list()) });
  const res = await tool.execute("1", body as unknown as SourceParams);
  return { ok: res.success, output: res.output };
};

async function chatReply(message: string): Promise<string> {
  store.chat.insertMessage({ id: `c-u-${Date.now()}`, role: "user", content: message, createdAt: Date.now() });
  const m = /^add\s+source\s+(.+?)\s+(https?:\/\/\S+)(?:\s+(.+))?$/i.exec(message.trim());
  if (m) {
    const name = (m[1] ?? "").trim();
    const url = (m[2] ?? "").trim();
    const sector = (m[3] ?? "").trim();
    const v = validateSourceParams({ name, url, sector: sector || undefined });
    if (!v.ok) return `could not add source: ${v.error}`;
    upsertSource(v.value);
    return `added source ${v.value.name} (${v.value.url}) in sector ${v.value.sector}`;
  }
  let reply: string;
  try {
    const r = await chatAgent.ask(message);
    reply = r.reply || "no reply from model";
  } catch (e) {
    console.error("[chat] agent failed, falling back:", e);
    reply = "I can add RSS/Atom news sources. Try: add source <name> <url> [sector]";
  }
  store.chat.insertMessage({ id: `c-a-${Date.now()}`, role: "assistant", content: reply, createdAt: Date.now() });
  return reply;
}

const handlers: IpcHandlers = {
  health: async () => ({ docker: await docker.status() }),
  sources: async () => store.sources.list(),
  addSource: async (body) => addSource(body),
  articles: async (q) => {
    const sourceId = q.get("sourceId");
    if (sourceId) return store.articles.bySourceId(sourceId);
    return store.articles.recentSince(Number(q.get("since") ?? 0));
  },
  clusters: async (q) => store.clusters.listBySector(q.get("sector") ?? undefined),
  briefs: async (q) => store.briefs.list(q.get("sector") ?? undefined),
  feed: async () => ({ articles: store.articles.recentSince(Date.now() - 24 * 3600_000), clusters: store.clusters.listBySector(undefined) }),
  chat: async (body) => ({ reply: await chatReply((body as { message?: string }).message ?? "") }),
  status: async () => {
    const sources = store.sources.list();
    const enabled = sources.filter((s) => s.enabled).length;
    const recent = store.articles.recentSince(Date.now() - 24 * 3600_000).length;
    return { enabledSources: enabled, totalSources: sources.length, articles24h: recent, fetchLog: store.fetchLog.list(20) };
  },
};

const ipc = await startIpc(config.ipcPort, handlers);
console.log(`backend listening on ${ipc.baseUrl}`);

if (process.env.INTEL_E2E === "1") {
  console.log("e2e mode: docker skipped");
} else {
  docker.up().then(() => console.log("[docker] containers up")).catch((e) => console.error("[docker] failed to start:", e));
}
scheduler.start(store.sources.list());

async function discoverNew() {
  await discoverSources(config.sectors, async (s, sector) => {
    if (store.sources.list().some((x) => x.url === s.url)) return;
    upsertSource({ name: s.host, url: s.url, sector });
  }).catch((e) => console.error("[discovery]", e));
  scheduler.reschedule(store.sources.list());
}
if (process.env.INTEL_E2E !== "1") setTimeout(discoverNew, 60_000);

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