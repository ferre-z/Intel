import { test } from "node:test";
import assert from "node:assert";
import { mkdtempSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadConfig } from "./config.js";

test("loadConfig creates config dir + file on first run", () => {
  const root = mkdtempSync(join(tmpdir(), "intel-cfg-"));
  const cfg = loadConfig(join(root, "config"));
  assert.ok(existsSync(join(root, "config", "config.json")));
  assert.deepStrictEqual(cfg.sectors, ["AI", "Physical AI", "Technology startups", "Stocks", "Politics", "Finance", "Relevant all-round news", "Science"]);
  assert.strictEqual(cfg.ipcPort, 43110);
});

test("loadConfig preserves existing config on disk", () => {
  const root = mkdtempSync(join(tmpdir(), "intel-cfg-"));
  const dir = join(root, "config");
  loadConfig(dir);
  const file = join(dir, "config.json");
  const edited = JSON.parse(readFileSync(file, "utf8"));
  edited.ipcPort = 9999;
  writeFileSync(file, JSON.stringify(edited, null, 2));
  const second = loadConfig(dir);
  assert.strictEqual(second.ipcPort, 9999);
});