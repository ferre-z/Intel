import { app, BrowserWindow, ipcMain } from "electron";
import { spawn, type ChildProcess } from "node:child_process";
import { dirname, join } from "node:path";
import { backendBaseUrl, backendReadyCheck, resolveBackendEntry } from "./helpers.js";

let backend: ChildProcess | null = null;
let restarts = 0;
const MAIN_DIR = import.meta.dirname;
const BACKEND_ENTRY = resolveBackendEntry(MAIN_DIR);
const PORT = 43110;
const MAX_RESTARTS = 3;

function startBackend(): void {
  backend = spawn("node", [BACKEND_ENTRY], {
    cwd: dirname(BACKEND_ENTRY),
    env: {
      ...process.env,
      INTEL_CONFIG_DIR: `${process.env.HOME ?? ""}/intel-news/config`,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  backend.stdout?.on("data", (d) => console.log("[backend]", String(d).trim()));
  backend.stderr?.on("data", (d) => console.error("[backend]", String(d).trim()));
  backend.on("exit", (code) => {
    console.error(`[electron] backend exited ${code}`);
    if (code !== 0 && restarts < MAX_RESTARTS) {
      restarts++;
      setTimeout(startBackend, 2000);
    } else if (code !== 0) {
      for (const w of BrowserWindow.getAllWindows()) w.webContents.send("backend-crashed");
    }
  });
}

async function waitForBackend(): Promise<void> {
  const base = backendBaseUrl(PORT);
  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    if (await backendReadyCheck(base)) return;
    await new Promise((r) => setTimeout(r, 2000));
  }
  throw new Error("backend did not become healthy in 90s");
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.whenReady().then(async () => {
    startBackend();
    try {
      await waitForBackend();
    } catch (e) {
      console.error(e);
    }
    const win = new BrowserWindow({
      width: 1600,
      height: 1000,
      webPreferences: {
        preload: join(import.meta.dirname, "preload.cjs"),
        contextIsolation: true,
        nodeIntegration: false,
      },
    });
    win.loadFile(join(MAIN_DIR, "renderer", "index.html"));
    win.on("closed", () => app.quit());
    ipcMain.handle("api:get", async (_e, path: string) => {
      const r = await fetch(`${backendBaseUrl(PORT)}${path}`);
      return r.json();
    });
    ipcMain.handle("api:post", async (_e, path: string, body: unknown) => {
      const r = await fetch(`${backendBaseUrl(PORT)}${path}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      return r.json();
    });
  });

  app.on("before-quit", () => {
    if (backend && !backend.killed) backend.kill("SIGTERM");
  });
}