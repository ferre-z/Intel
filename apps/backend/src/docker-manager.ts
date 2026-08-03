import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const SEARXNG_URL = "http://127.0.0.1:8888";
export const CRAWL4AI_HEALTH = "http://127.0.0.1:11235/health";
const exec = promisify(execFile);

export function composeFile(dataRoot: string): string {
  return `services:
  searxng-core:
    image: searxng/searxng:latest
    container_name: intel-searxng
    ports: ["127.0.0.1:8888:8080"]
    environment:
      SEARXNG_BASE_URL: "http://127.0.0.1:8888/"
    volumes:
      - searxng-data:/etc/searxng
  searxng-valkey:
    image: valkey/valkey:latest
    container_name: intel-valkey
    command: valkey-server --save 30 1
    volumes:
      - valkey-data:/data
  crawl4ai:
    build: ./crawl4ai
    container_name: intel-crawl4ai
    ports: ["127.0.0.1:11235:11235"]
    volumes:
      - ${dataRoot}:/app/data
    shm_size: 2g
volumes:
  searxng-data:
  valkey-data:
`;
}

export class DockerManager {
  constructor(private composeDir: string, private dataRoot: string) {}
  private composeArgs(args: string[]) { return ["compose", "-f", join(this.composeDir, "compose.yaml"), ...args]; }
  async isDockerAvailable(): Promise<boolean> {
    try { await exec("docker", ["info"], { timeout: 5000 }); return true; } catch { return false; }
  }
  async up(): Promise<void> {
    mkdirSync(this.composeDir, { recursive: true });
    writeFileSync(join(this.composeDir, "compose.yaml"), composeFile(this.dataRoot));
    const crawlTpl = join(import.meta.dirname, "..", "docker", "crawl4ai", "Dockerfile");
    const crawlDst = join(this.composeDir, "crawl4ai", "Dockerfile");
    if (existsSync(crawlTpl) && !existsSync(crawlDst)) {
      mkdirSync(join(this.composeDir, "crawl4ai"), { recursive: true });
      copyFileSync(crawlTpl, crawlDst);
    }
    await exec("docker", this.composeArgs(["up", "-d", "--build"]), { timeout: 600000 });
    const deadline = Date.now() + 180000;
    while (Date.now() < deadline) {
      const st = await this.status();
      if (st.searxng && st.crawl4ai) return;
      await new Promise((r) => setTimeout(r, 2000));
    }
    throw new Error("docker: containers did not become healthy in 180s");
  }
  async down(): Promise<void> { await exec("docker", this.composeArgs(["down"]), { timeout: 60000 }); }
  async status(): Promise<{ searxng: boolean; crawl4ai: boolean }> {
    const probe = async (url: string) => { try { const r = await fetch(url, { signal: AbortSignal.timeout(3000) }); return r.ok; } catch { return false; } };
    return { searxng: await probe(SEARXNG_URL), crawl4ai: await probe(CRAWL4AI_HEALTH) };
  }
}