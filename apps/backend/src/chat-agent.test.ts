import { test } from "node:test";
import assert from "node:assert";
import { addSourceTool, validateSourceParams } from "./chat-agent.js";
import type { Source } from "./store.js";

test("validateSourceParams accepts valid and rejects bad", () => {
  const ok = validateSourceParams({ name: "X", url: "https://x.com/rss", sector: "AI" });
  assert.ok(ok.ok);
  if (ok.ok) {
    assert.strictEqual(ok.value.name, "X");
    assert.strictEqual(ok.value.url, "https://x.com/rss");
    assert.strictEqual(ok.value.sector, "AI");
    assert.ok(ok.value.id.startsWith("src-"));
    assert.strictEqual(ok.value.enabled, true);
  }
  const bad = validateSourceParams({ name: "", url: "nope", sector: "Bogus" });
  assert.deepStrictEqual(bad, { ok: false, error: "invalid name, url, or sector" });
});

test("validateSourceParams rejects unknown sector", () => {
  const r = validateSourceParams({ name: "X", url: "https://x.com/rss", sector: "NotASector" });
  assert.deepStrictEqual(r, { ok: false, error: "invalid name, url, or sector" });
});

test("addSourceTool exposes expected metadata", () => {
  const t = addSourceTool({ upsert: () => {}, reschedule: () => {} });
  assert.strictEqual(t.name, "add_source");
  assert.ok(t.description.includes("sector"));
});

test("addSourceTool execute upserts and reschedules on valid params", async () => {
  const calls: { upsert: Source[]; reschedule: number } = { upsert: [], reschedule: 0 };
  const t = addSourceTool({
    upsert: (s: Source) => calls.upsert.push(s),
    reschedule: () => {
      calls.reschedule += 1;
    },
  });
  const res = await t.execute("tc1", { name: "TechFeed", url: "https://tech.example.com/rss", sector: "AI" });
  assert.strictEqual(res.success, true);
  assert.strictEqual(calls.upsert.length, 1);
  assert.strictEqual(calls.upsert[0]?.name, "TechFeed");
  assert.strictEqual(calls.reschedule, 1);
});

test("addSourceTool execute fails cleanly on bad params", async () => {
  const t = addSourceTool({ upsert: () => {}, reschedule: () => {} });
  const res = await t.execute("tc2", { name: "", url: "nope" });
  assert.strictEqual(res.success, false);
  assert.ok(String(res.output).includes("invalid"));
});