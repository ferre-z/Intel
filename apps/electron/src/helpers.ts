import { existsSync } from "node:fs";
import { join } from "node:path";

export function backendBaseUrl(port: number): string {
  return `http://127.0.0.1:${port}`;
}

export function resolveBackendEntry(distDir: string): string {
  const packaged = join(distDir, "backend", "dist", "index.js");
  if (existsSync(packaged)) return packaged;
  return join(distDir, "..", "..", "..", "apps", "backend", "dist", "index.js");
}

export async function backendReadyCheck(baseUrl: string, fetchImpl: typeof fetch = fetch): Promise<boolean> {
  try {
    const r = await fetchImpl(`${baseUrl}/health`, { signal: AbortSignal.timeout(3000) });
    return r.ok;
  } catch {
    return false;
  }
}