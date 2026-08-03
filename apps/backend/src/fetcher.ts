import { XMLParser } from "fast-xml-parser";
import type { Source } from "./store.js";

export interface RawItem {
  title: string;
  link: string;
  pubDate?: string;
  description?: string;
}

const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@_" });

export function parseXml(xml: string): RawItem[] {
  const doc = parser.parse(xml);
  const channel = doc?.rss?.channel;
  if (channel?.item) {
    return (Array.isArray(channel.item) ? channel.item : [channel.item]).map((it: any) => ({
      title: String(it.title ?? ""),
      link: String(it.link ?? ""),
      pubDate: it.pubDate ? String(it.pubDate) : undefined,
      description: it.description ? String(it.description) : undefined,
    }));
  }
  const feed = doc?.feed;
  if (feed?.entry) {
    return (Array.isArray(feed.entry) ? feed.entry : [feed.entry]).map((en: any) => ({
      title: String(en.title ?? ""),
      link: String(en.link?.["@_href"] ?? en.link ?? ""),
      pubDate: en.updated ? String(en.updated) : undefined,
      description: en.summary ? String(en.summary) : undefined,
    }));
  }
  return [];
}

export async function fetchFeed(source: Source): Promise<RawItem[]> {
  const res = await fetch(source.url, {
    headers: { "user-agent": "intel-news/0.1 (+local personal reader)" },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`fetch ${source.url}: HTTP ${res.status}`);
  return parseXml(await res.text());
}