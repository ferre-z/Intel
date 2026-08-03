import type { Article } from "./store.js";

export interface ClusterResult { id: string; sector: string | null; title: string; articleIds: string[]; rank: number; createdAt: number; }

function tokens(title: string): Set<string> { return new Set(title.toLowerCase().split(/\s+/).filter((t) => t.length > 3)); }
function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const t of a) if (b.has(t)) inter++;
  return inter / (a.size + b.size - inter);
}
function shareEntities(e1: string[], e2: string[]): boolean {
  const set = new Set(e1);
  return e2.filter((e) => set.has(e)).length >= 2;
}

export function clusterArticles(articles: Article[], entitiesFor: (id: string) => string[], now: number): ClusterResult[] {
  const clusters: ClusterResult[] = [];
  const assigned = new Set<string>();
  for (const a of articles) {
    if (assigned.has(a.id)) continue;
    const group = [a];
    assigned.add(a.id);
    const ea = entitiesFor(a.id);
    for (const b of articles) {
      if (assigned.has(b.id)) continue;
      const eb = entitiesFor(b.id);
      if (shareEntities(ea, eb) || jaccard(tokens(a.title), tokens(b.title)) >= 0.5) {
        group.push(b);
        assigned.add(b.id);
      }
    }
    group.sort((x, y) => y.publishedAt - x.publishedAt);
    clusters.push({ id: `c${now}-${clusters.length}`, sector: null, title: group[0]!.title, articleIds: group.map((g) => g.id), rank: group.length, createdAt: now });
  }
  clusters.sort((a, b) => b.rank - a.rank);
  return clusters;
}