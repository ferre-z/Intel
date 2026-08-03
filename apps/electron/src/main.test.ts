import { test } from "node:test";
import assert from "node:assert";
import { backendBaseUrl, backendReadyCheck } from "./helpers.js";

test("backendBaseUrl points at ipc port", () => {
  assert.strictEqual(backendBaseUrl(43110), "http://127.0.0.1:43110");
});

test("backendReadyCheck resolves true on 200", async () => {
  const ok = await backendReadyCheck(backendBaseUrl(43110), async () => new Response("ok", { status: 200 }));
  assert.strictEqual(ok, true);
});

test("backendReadyCheck resolves false on 500 and on throw", async () => {
  const bad500 = await backendReadyCheck("http://x", async () => new Response("bad", { status: 500 }));
  assert.strictEqual(bad500, false);
  const thrown = await backendReadyCheck("http://x", () => Promise.reject(new Error("conn refused")));
  assert.strictEqual(thrown, false);
});