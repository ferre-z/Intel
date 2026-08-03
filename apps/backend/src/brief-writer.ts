import type { AppConfig } from "./config.js";
import type { Cluster, Article, Brief, Store } from "./store.js";

export interface ClusterWithArticles {
  cluster: Cluster;
  articles: Article[];
}

export function briefId(sector: string, d: Date): string {
  const slug = sector.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const day = d.toISOString().slice(0, 10);
  return `brief-${slug}-${day}`;
}

export function buildBriefSystemPrompt(sector: string): string {
  return `You are the news brief editor for the "${sector}" sector. ` +
    "Given clustered stories from the last 24 hours, produce a ranked brief. " +
    "For each cluster output: HEADLINE, a 2-3 sentence factual summary, and all source links. " +
    "Rank by importance. No opinions, no speculation.";
}

export function buildBriefUserMessage(clusters: ClusterWithArticles[]): string {
  return JSON.stringify(clusters.map(({ cluster, articles }) => ({
    rank: cluster.rank,
    title: cluster.title,
    articles: articles.map((a) => ({ title: a.title, url: a.url, summary: a.summary.slice(0, 300) })),
  })));
}

export type AgentPrompt = (system: string, user: string) => Promise<string>;

export async function writeBriefs(
  clusters: ClusterWithArticles[],
  config: AppConfig,
  store: Store,
  agentPrompt: AgentPrompt,
): Promise<Brief[]> {
  const bySector = new Map<string, ClusterWithArticles[]>();
  for (const c of clusters) {
    const sector = c.cluster.sector ?? "Relevant all-round news";
    bySector.set(sector, [...(bySector.get(sector) ?? []), c]);
  }
  const now = Date.now();
  const windowStart = now - config.briefWindowHours * 3600_000;
  const briefs: Brief[] = [];
  for (const [sector, items] of bySector) {
    const content = await agentPrompt(buildBriefSystemPrompt(sector), buildBriefUserMessage(items));
    const b: Brief = { id: briefId(sector, new Date()), sector, content, windowStart, windowEnd: now, createdAt: now };
    store.briefs.upsert(b);
    briefs.push(b);
  }
  return briefs;
}
