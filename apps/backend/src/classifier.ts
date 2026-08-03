import type { LlmMessage } from "./llm.js";

export const SECTORS = ["AI", "Physical AI", "Technology startups", "Stocks", "Politics", "Finance", "Relevant all-round news", "Science"];

export function pickSector(raw: string): string {
  const clean = raw.trim().toLowerCase();
  const hit = SECTORS.find((s) => s.toLowerCase() === clean);
  return hit ?? "Relevant all-round news";
}

export function classifyMany(
  items: { id: string; title: string; summary: string }[],
  chatJson: <T>(m: LlmMessage[]) => Promise<T>,
): Promise<Map<string, string>> {
  const list = items.map((i) => `- ${i.id}: ${i.title} — ${i.summary.slice(0, 200)}`).join("\n");
  const messages: LlmMessage[] = [
    { role: "system", content: `Classify each news item into exactly one sector: ${SECTORS.join(", ")}. Respond ONLY with JSON: {"<id>": "<sector>", ...}.` },
    { role: "user", content: list },
  ];
  return chatJson<Record<string, string>>(messages).then((map) => new Map(Object.entries(map).map(([k, v]) => [k, pickSector(v)])));
}