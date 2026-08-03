import { test } from "node:test";
import assert from "node:assert";
import { normalizeTitle, extractEntities, toArticle } from "./normalizer.js";

test("normalizeTitle strips suffixes and punctuation", () => {
  assert.strictEqual(normalizeTitle("NVIDIA Beats Earnings — Market Surges | CNBC"), "nvidia beats earnings market surges");
  assert.strictEqual(normalizeTitle("  Hello, World!!  "), "hello world");
  assert.strictEqual(normalizeTitle("OpenAI - TechCrunch"), "openai");
});

test("extractEntities finds acronyms and names", () => {
  const e = extractEntities("NVIDIA GPT-4 Tesla launches new robot in Berlin");
  assert.ok(e.includes("NVIDIA"));
  assert.ok(e.includes("GPT"));
  assert.ok(e.includes("Tesla"));
  assert.ok(e.includes("Berlin"));
});

test("toArticle produces stable id and normalized title", () => {
  const a1 = toArticle({ title: "AI News | Reuters", link: "https://x.com/1" }, "s1", 1000);
  const a2 = toArticle({ title: "AI News", link: "https://x.com/1" }, "s1", 99999);
  assert.strictEqual(a1.id, a2.id);
  assert.strictEqual(a1.normalizedTitle, "ai news");
  assert.strictEqual(a1.sourceId, "s1");
  assert.strictEqual(a1.url, "https://x.com/1");
  assert.strictEqual(a1.summary, "");
});