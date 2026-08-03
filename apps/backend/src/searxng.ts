import { SEARXNG_URL } from "./docker-manager.js";

export interface DiscoveredSource {
  host: string;
  url: string;
  title: string;
}

interface SearxResult {
  url?: string;
  title?: string;
}

export function dedupeHosts(hosts: string[]): string[] {
  return [...new Set(hosts)];
}

export function mapResults(results: SearxResult[]): DiscoveredSource[] {
  const seen = new Set<string>();
  const out: DiscoveredSource[] = [];
  for (const r of results) {
    if (!r.url) continue;
    try {
      const host = new URL(r.url).hostname;
      if (seen.has(host)) continue;
      seen.add(host);
      out.push({ host, url: r.url, title: r.title ?? host });
    } catch {
      // malformed url — skip
    }
  }
  return out;
}

export async function searchNews(query: string): Promise<DiscoveredSource[]> {
  const url = `${SEARXNG_URL}/search?q=${encodeURIComponent(query)}&format=json&categories=news`;
  const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`searxng search: HTTP ${res.status}`);
  const data = (await res.json()) as { results?: SearxResult[] };
  return mapResults(data?.results ?? []);
}

export async function discoverSources(
  sectors: string[],
  onSource: (s: DiscoveredSource, sector: string) => Promise<void>,
): Promise<void> {
  for (const sector of sectors) {
    for (const q of [`${sector} news RSS`, `${sector} feed`]) {
      const found = await searchNews(q).catch(() => []);
      for (const s of found) await onSource(s, sector);
    }
  }
}
