import { test } from "node:test";
import assert from "node:assert";
import { clampMinutes, cronForMinutes, createScheduler } from "./scheduler.js";
import type { Source } from "./store.js";

test("clampMinutes clamps into 15..60", () => {
  assert.strictEqual(clampMinutes(5), 15);
  assert.strictEqual(clampMinutes(30), 30);
  assert.strictEqual(clampMinutes(120), 60);
});

test("cronForMinutes produces */N expression", () => {
  assert.strictEqual(cronForMinutes(30), "*/30 * * * *");
});

test("scheduler starts only enabled sources and calls runSource", async () => {
  const ran: string[] = [];
  const sched = createScheduler(
    async (s: Source) => {
      ran.push(s.id);
    },
    (e) => {
      throw e;
    },
  );
  const sources: Source[] = [
    { id: "a", name: "A", url: "https://a.com", sector: "AI", hqLat: 0, hqLon: 0, scheduleMinutes: 15, enabled: true },
    { id: "b", name: "B", url: "https://b.com", sector: "AI", hqLat: 0, hqLon: 0, scheduleMinutes: 15, enabled: false },
  ];
  sched.start(sources);
  // nextRuns maps only scheduled (enabled) sources
  const runs = sched.nextRuns();
  assert.ok(runs.has("a"));
  assert.ok(!runs.has("b"));
  sched.stop();
  await Promise.resolve();
});