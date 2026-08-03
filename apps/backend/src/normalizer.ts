import { createHash } from "node:crypto";
import type { Article } from "./store.js";
import type { RawItem } from "./fetcher.js";

export function normalizeTitle(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[|][^-]*$/, "")         // strip "| Outlet" suffix
    .replace(/\s-\s[^-]*$/, "")       // strip " - Outlet" suffix (spaced hyphen only; em-dash content is kept)
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const COMPANY_PATTERN = /(?:\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2}\b)|(?:\b[A-Z]{2,}\b)/g;

export function extractEntities(title: string): string[] {
  const matches = title.match(COMPANY_PATTERN) ?? [];
  return [...new Set(matches.filter((m) => m.length >= 3))];
}

export function toArticle(item: RawItem, sourceId: string, now: number): Article {
  const id = createHash("sha1").update(`${sourceId}:${item.link}`).digest("hex").slice(0, 16);
  return {
    id,
    sourceId,
    url: item.link,
    title: item.title,
    normalizedTitle: normalizeTitle(item.title),
    summary: (item.description ?? "").replace(/<[^>]+>/g, "").slice(0, 500),
    content: "",
    publishedAt: item.pubDate ? Date.parse(item.pubDate) || now : now,
    fetchedAt: now,
  };
}