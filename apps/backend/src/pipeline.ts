import type { AppConfig } from "./config.js";
import type { Source, Store, Article } from "./store.js";
import { fetchFeed } from "./fetcher.js";
import { toArticle, extractEntities } from "./normalizer.js";
import { clusterArticles, type ClusterResult } from "./clusterer.js";
import { writeBriefs } from "./brief-writer.js";
import type { ClusterWithArticles, AgentPrompt } from "./brief-writer.js";

export function nextCycleAllowed(lastRunAt: number | undefined, minMinutes: number): boolean {
  if (!lastRunAt) return true;
  return Date.now() - lastRunAt >= minMinutes * 60_000;
}

export interface PipelineDeps {
  store: Store;
  config: AppConfig;
  classify: (items: { id: string; title: string; summary: string }[]) => Promise<Map<string, string>>;
  briefWriter: typeof writeBriefs;
  agentPrompt: AgentPrompt;
  minCycleMinutes: number;
  onError: (e: unknown) => void;
  /** Optional crawl4ai enrichment for freshly inserted articles. */
  enrich?: (articles: Article[]) => Promise<void>;
}

export interface Pipeline {
  runSourceCycle(source: Source): Promise<{ inserted: number }>;
}

/** Sector for a cluster = majority sector among its articles (first non-null wins ties). */
function sectorOf(articles: Article[], fallback: string): string {
  const counts = new Map<string, number>();
  for (const a of articles) {
    if (a.sector) counts.set(a.sector, (counts.get(a.sector) ?? 0) + 1);
  }
  let best = fallback;
  let bestN = 0;
  for (const [s, n] of counts) {
    if (n > bestN) {
      best = s;
      bestN = n;
    }
  }
  return best;
}

export function createPipeline(deps: PipelineDeps): Pipeline {
  const lastRun = new Map<string, number>();

  async function runSourceCycle(source: Source): Promise<{ inserted: number }> {
    const last = lastRun.get(source.id);
    if (!nextCycleAllowed(last, deps.minCycleMinutes)) return { inserted: 0 };
    lastRun.set(source.id, Date.now());
    try {
      const items = await fetchFeed(source);
      const now = Date.now();
      const articles = items.map((it) => toArticle(it, source.id, now));
      let inserted = 0;
      const fresh: Article[] = [];
      for (const a of articles) {
        if (deps.store.articles.getByUrl(a.url)) continue;
        deps.store.articles.insert(a);
        deps.store.entities.upsertForArticle(a.id, extractEntities(a.title));
        inserted++;
        fresh.push(a);
      }
      if (inserted > 0) {
        if (deps.enrich) await deps.enrich(fresh);
        const windowStart = now - deps.config.briefWindowHours * 3600_000;
        const recent = deps.store.articles.recentSince(windowStart);
        const toClassify = recent.filter((a) => !a.sector);
        if (toClassify.length > 0) {
          const map = await deps.classify(toClassify.map((a) => ({ id: a.id, title: a.title, summary: a.summary })));
          for (const [id, sector] of map) deps.store.articles.setSector(id, sector);
        }
        const cutoff = now - deps.config.briefWindowHours * 3600_000;
        deps.store.clusters.pruneBefore(cutoff);
        const clusters = clusterArticles(recent, (id) => deps.store.entities.forArticle(id), now);
        const withSector: ClusterWithArticles[] = [];
        for (const c of clusters) {
          const members = c.articleIds
            .map((id) => recent.find((a) => a.id === id))
            .filter((a): a is Article => a !== undefined);
          const sector = sectorOf(members, deps.config.sectors[6] ?? "Relevant all-round news");
          const stored: ClusterResult = { ...c, sector };
          deps.store.clusters.insert({ ...stored, id: c.id });
          for (const a of members) deps.store.clusters.linkArticle(c.id, a.id);
          withSector.push({ cluster: stored, articles: members });
        }
        if (withSector.length > 0) {
          await deps.briefWriter(withSector, deps.config, deps.store, deps.agentPrompt);
        }
      }
      deps.store.fetchLog.record(source.id, true);
      return { inserted };
    } catch (e) {
      deps.store.fetchLog.record(source.id, false);
      deps.onError(e);
      return { inserted: 0 };
    }
  }

  return { runSourceCycle };
}