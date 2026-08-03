export interface HealthDocker {
  searxng?: boolean;
  crawl4ai?: boolean;
}

export interface HealthData {
  docker?: HealthDocker;
}

export interface HealthResponse {
  ok: boolean;
  data?: HealthData;
}

export type StatusColor = "green" | "yellow" | "red";

export function statusFromHealth(h: HealthResponse | null | undefined): StatusColor {
  if (!h) return "yellow";
  if (!h.ok) return "red";
  const d = h.data?.docker;
  if (d?.searxng && d?.crawl4ai) return "green";
  return "yellow";
}

export type TabName = "feed" | "briefs" | "notifications";

export function tabId(tab: TabName): string {
  return `tab-${tab}`;
}