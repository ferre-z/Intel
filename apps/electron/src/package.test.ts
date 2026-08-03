import { test } from "node:test";
import assert from "node:assert";
import { wrapperScript, desktopEntry } from "./package-helpers.js";

test("wrapperScript execs system electron", () => {
  const s = wrapperScript("electron42");
  assert.ok(s.includes("exec /usr/bin/electron42"));
  assert.ok(s.includes("/usr/lib/intel-news"));
});

test("desktopEntry has exec and icon", () => {
  const d = desktopEntry();
  assert.ok(d.includes("Exec=intel-news"));
  assert.ok(d.includes("Name=Intel News"));
});
