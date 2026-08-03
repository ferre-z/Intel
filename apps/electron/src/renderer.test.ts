import { test } from "node:test";
import assert from "node:assert";
import { statusFromHealth, tabId } from "./renderer-helpers.js";

test("statusFromHealth maps states", () => {
  assert.strictEqual(
    statusFromHealth({ ok: true, data: { docker: { searxng: true, crawl4ai: true } } }),
    "green",
  );
  assert.strictEqual(statusFromHealth(null), "yellow");
  assert.strictEqual(statusFromHealth({ ok: false }), "red");
  assert.strictEqual(statusFromHealth({ ok: true, data: { docker: { searxng: true, crawl4ai: false } } }), "yellow");
});

test("tabId maps tabs", () => {
  assert.strictEqual(tabId("feed"), "tab-feed");
  assert.strictEqual(tabId("briefs"), "tab-briefs");
  assert.strictEqual(tabId("notifications"), "tab-notifications");
});
