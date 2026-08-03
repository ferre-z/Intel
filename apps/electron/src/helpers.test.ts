import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { backendReadyCheck, backendBaseUrl, resolveBackendEntry } from "./helpers.js";

test("backendBaseUrl builds localhost url", () => {
  assert.equal(backendBaseUrl(43110), "http://127.0.0.1:43110");
});

test("resolveBackendEntry prefers packaged path when present", () => {
  const root = mkdtempSync(join(tmpdir(), "intel-pkg-"));
  const installDir = join(root, "usr", "lib", "intel-news");
  const pkg = join(installDir, "backend", "dist");
  try {
    mkdirSync(pkg, { recursive: true });
    writeFileSync(join(pkg, "index.js"), "export {};\n");
    assert.equal(resolveBackendEntry(installDir), join(pkg, "index.js"));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("resolveBackendEntry falls back to dev monorepo path when packaged missing", () => {
  const root = mkdtempSync(join(tmpdir(), "intel-dev-"));
  const distDir = join(root, "apps", "electron", "dist");
  mkdirSync(distDir, { recursive: true });
  const expected = join(root, "apps", "backend", "dist", "index.js");
  assert.equal(resolveBackendEntry(distDir), expected);
  rmSync(root, { recursive: true, force: true });
});

test("backendReadyCheck resolves true on 2xx health", async () => {
  const ok = await backendReadyCheck("http://127.0.0.1:43110", async () => new Response("ok", { status: 200 }));
  assert.equal(ok, true);
});

test("backendReadyCheck resolves false on non-2xx and on network error", async () => {
  const bad = await backendReadyCheck("http://127.0.0.1:43110", async () => new Response("no", { status: 500 }));
  assert.equal(bad, false);
  const err = await backendReadyCheck("http://127.0.0.1:43110", async () => {
    throw new Error("down");
  });
  assert.equal(err, false);
});