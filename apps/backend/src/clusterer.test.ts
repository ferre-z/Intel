import { test } from "node:test";
import assert from "node:assert";
import { clusterArticles } from "./clusterer.js";

const art = (id: string, title: string, pub: number) => ({ id, sourceId: "s", url: `https://x/${id}`, title, normalizedTitle: title.toLowerCase(), summary: "", content: "", publishedAt: pub, fetchedAt: pub });

test("merges stories sharing two entities", () => {
  const ents: Record<string, string[]> = { a1: ["NVIDIA", "earnings"], a2: ["NVIDIA", "earnings"], a3: ["Apple", "iPhone"] };
  const res = clusterArticles([art("a1", "NVIDIA beats earnings", 1), art("a2", "NVIDIA earnings surge", 2), art("a3", "Apple iPhone launch", 3)], (id) => ents[id] ?? [], 100);
  const nvidia = res.find((c) => c.articleIds.includes("a1"));
  assert.ok(nvidia, "cluster for a1 exists");
  assert.ok(nvidia.articleIds.includes("a2"), "a2 joined NVIDIA cluster");
  assert.ok(!nvidia.articleIds.includes("a3"), "a3 separate");
});

test("title overlap merges when entities differ", () => {
  const ents: Record<string, string[]> = { b1: [], b2: [] };
  const res = clusterArticles([art("b1", "OpenAI releases new model", 1), art("b2", "OpenAI releases new model update", 2)], (id) => ents[id] ?? [], 100);
  assert.strictEqual(res.length, 1);
  const [only] = res;
  assert.ok(only, "one cluster");
  assert.deepStrictEqual(only.articleIds.sort(), ["b1", "b2"]);
});
