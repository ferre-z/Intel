import { CRAWL4AI_HEALTH } from "./docker-manager.js";
import type { Article, Store } from "./store.js";

export function buildCrawlRequest(url: string) { return { urls: [url], max_length: 8000 }; }

interface CrawlResult { markdown?: string; }
interface CrawlResponse { success?: boolean; results?: CrawlResult[]; result?: CrawlResult; }

export function extractMarkdown(resp: CrawlResponse): string {
  return resp?.results?.[0]?.markdown ?? resp?.result?.markdown ?? "";
}

export async function crawl(url: string): Promise<string> {
  const res = await fetch(`${CRAWL4AI_HEALTH.replace("/health", "")}/crawl`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(buildCrawlRequest(url)),
    signal: AbortSignal.timeout(90000),
  });
  if (!res.ok) throw new Error(`crawl ${url}: HTTP ${res.status}`);
  return extractMarkdown((await res.json()) as CrawlResponse);
}

export async function enrichArticles(articles: { id: string; url: string; content: string }[], store: Store): Promise<void> {
  let i = 0;
  const worker = async () => {
    while (i < articles.length) {
      const a = articles[i++];
      if (!a) break;
      if (a.content) continue;
      const cached = store.crawlCache.get(a.url);
      const html = cached ?? (await crawl(a.url).catch(() => ""));
      if (html) {
        if (!cached) store.crawlCache.set(a.url, html);
        store.articles.updateContent(a.id, html.slice(0, 8000));
      }
    }
  };
  await Promise.all([worker(), worker(), worker()]);
}