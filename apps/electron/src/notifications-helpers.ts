export interface RankedCluster {
  rank: number;
}

export function importantClusters(clusters: RankedCluster[]): RankedCluster[] {
  return clusters.filter((c) => c.rank >= 3);
}

export function formatBrief(sector: string, content: string): string {
  const safeSector = sector.replace(/[\r\n]/g, " ");
  return `## ${safeSector}\n\n${content}`;
}

export interface FetchLogRow {
  sourceId: string;
  ok: boolean;
  at: number;
}

export function statusText(r: FetchLogRow, names: Map<string, string>): string {
  return `${r.ok ? "ok" : "FAILED"} ${names.get(r.sourceId) ?? r.sourceId} ${new Date(r.at).toLocaleTimeString()}`;
}