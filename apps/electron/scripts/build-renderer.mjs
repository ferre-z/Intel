// Bundles the renderer (app.ts + globe.ts + three.js + helpers)
// into ONE self-contained IIFE script at dist/renderer/app.js.
// index.html loads it with a classic <script src="app.js"> tag, so the
// bundle must be IIFE (not ESM) and fully self-contained: no bare
// specifiers, no relative imports that would fail to resolve from file://.
import { build } from "esbuild";

await build({
  entryPoints: ["renderer/app.ts"],
  outfile: "dist/renderer/app.js",
  bundle: true,
  format: "iife",
  platform: "browser",
  target: ["chrome126"],
  sourcemap: false,
  logLevel: "warning",
  define: {
    // three.js checks process.env.NODE_ENV in a few dev branches; pin it
    "process.env.NODE_ENV": '"production"',
  },
});

console.log("[renderer] bundled dist/renderer/app.js");

// Preload scripts run sandboxed in Electron and MUST be CommonJS. The
// workspace is "type": "module", so tsc would emit ESM (import statements
// are illegal in a sandboxed preload). Bundle it to CJS here instead.
await build({
  entryPoints: ["src/preload.ts"],
  outfile: "dist/preload.cjs",
  bundle: true,
  format: "cjs",
  platform: "node",
  target: ["node22"],
  external: ["electron"],
  logLevel: "warning",
});

console.log("[preload] bundled dist/preload.cjs");