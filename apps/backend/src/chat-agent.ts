import type { Source } from "./store.js";
import { SECTORS } from "./classifier.js";

export interface SourceParams {
  name: string;
  url: string;
  sector?: string;
}

export type ValidateResult = { ok: true; value: Source } | { ok: false; error: string };

export function validateSourceParams(p: SourceParams): ValidateResult {
  if (
    !p ||
    typeof p.name !== "string" ||
    !p.name.trim() ||
    typeof p.url !== "string" ||
    !p.url.startsWith("http")
  ) {
    return { ok: false, error: "invalid name, url, or sector" };
  }
  const sector = p.sector ?? "Relevant all-round news";
  if (!SECTORS.some((s) => s.toLowerCase() === sector.toLowerCase())) {
    return { ok: false, error: "invalid name, url, or sector" };
  }
  return {
    ok: true,
    value: {
      id: `src-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: p.name.trim(),
      url: p.url.trim(),
      sector: SECTORS.find((s) => s.toLowerCase() === sector.toLowerCase()) ?? sector,
      hqLat: 0,
      hqLon: 0,
      scheduleMinutes: 30,
      enabled: true,
    },
  };
}

export interface AddSourceDeps {
  upsert: (s: Source) => void;
  reschedule: () => void;
}

export function addSourceTool(deps: AddSourceDeps) {
  return {
    name: "add_source",
    label: "Add news source",
    description:
      "Add a new RSS/Atom news source. Parameters: name (string), url (string, must start with http), sector (one of the 8 sectors).",
    parameters: {
      type: "object",
      properties: {
        name: { type: "string" },
        url: { type: "string" },
        sector: { type: "string" },
      },
      required: ["name", "url"],
    },
    async execute(toolCallId: string, params: SourceParams) {
      const v = validateSourceParams(params);
      if (!v.ok) return { success: false, output: v.error };
      deps.upsert(v.value);
      deps.reschedule();
      return {
        success: true,
        output: `added source ${v.value.name} (${v.value.url}) in sector ${v.value.sector}`,
      };
    },
  };
}
