import { mkdirSync, existsSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";

export interface AppConfig {
  dataRoot: string;
  ipcPort: number;
  sectors: string[];
  llm: { model: string; baseUrl: string; maxTokens: number };
  freshnessMinutes: { min: number; max: number };
  briefWindowHours: number;
}

const DEFAULTS = {
  ipcPort: 43110,
  sectors: ["AI", "Physical AI", "Technology startups", "Stocks", "Politics", "Finance", "Relevant all-round news", "Science"],
  llm: { model: "nvidia/nemotron-3-ultra-550b-a55b", baseUrl: "https://integrate.api.nvidia.com/v1", maxTokens: 32768 },
  freshnessMinutes: { min: 15, max: 60 },
  briefWindowHours: 24,
};

export function loadConfig(configDir: string): AppConfig {
  mkdirSync(configDir, { recursive: true });
  const file = join(configDir, "config.json");
  if (!existsSync(file)) {
    const cfg: AppConfig = { dataRoot: join(process.env.HOME ?? ".", "intel-news", "data"), ...DEFAULTS };
    writeFileSync(file, JSON.stringify(cfg, null, 2));
    return cfg;
  }
  const saved = JSON.parse(readFileSync(file, "utf8")) as Partial<AppConfig>;
  return { ...DEFAULTS, dataRoot: join(process.env.HOME ?? ".", "intel-news", "data"), ...saved } as AppConfig;
}