interface ClusterView {
  title?: string;
  sector?: string | null;
  rank?: number;
}

interface ChatAgentReply {
  reply?: string;
}

interface ApiResponse {
  ok?: boolean;
  data?: unknown;
  error?: string;
}

interface WindowApi {
  get(path: string): Promise<ApiResponse>;
  post(path: string, body: unknown): Promise<ApiResponse>;
  on(event: string, cb: (...args: unknown[]) => void): void;
}

declare global {
  interface Window {
    api: WindowApi;
  }
}

import { statusFromHealth, tabId, type TabName } from "../src/renderer-helpers.js";
import { initGlobe } from "./globe.js";
import { statusText, type FetchLogRow } from "../src/notifications-helpers.js";

async function refreshStatus(): Promise<void> {
  const dot = document.getElementById("status-dot");
  if (!dot) return;
  const h = (await window.api.get("/health").catch(() => null)) as ApiResponse | null;
  dot.className = statusFromHealth(h ? { ok: h.ok ?? false, data: h.data as never } : null);
}

function renderFeed(clusters: unknown[]): void {
  const feed = document.getElementById("tab-feed");
  if (!feed) return;
  const items = clusters.slice(0, 30) as ClusterView[];
  feed.innerHTML =
    items
      .map(
        (c) =>
          `<div class="story"><h3>${escapeHtml(c.title ?? "Untitled")}</h3>` +
          `<div class="meta">${escapeHtml(c.sector ?? "unclassified")} · ${c.rank ?? 0} sources</div></div>`,
      )
      .join("") || `<p class="empty">No stories yet.</p>`;
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

async function refreshFeed(): Promise<void> {
  const feed = document.getElementById("tab-feed");
  const res = (await window.api.get("/feed").catch(() => null)) as ApiResponse | null;
  if (!feed) return;
  if (!res?.ok) {
    feed.innerHTML = `<p class="empty">Backend not ready.</p>`;
    return;
  }
  const data = res.data as { clusters?: unknown[] } | undefined;
  renderFeed(data?.clusters ?? []);
}

function bindTabs(): void {
  const buttons = document.querySelectorAll<HTMLButtonElement>("#tabs button");
  buttons.forEach((b) => {
    b.addEventListener("click", () => {
      buttons.forEach((x) => x.classList.remove("active"));
      document.querySelectorAll<HTMLDivElement>(".tab").forEach((t) => t.classList.remove("active"));
      b.classList.add("active");
      const name = b.getAttribute("data-tab") as TabName | null;
      if (name) document.getElementById(tabId(name))?.classList.add("active");
      if (name === "briefs") refreshBriefs();
      if (name === "notifications") refreshNotifications();
    });
  });
}

interface BriefRow {
  sector?: string;
  content?: string;
  createdAt?: number;
}
interface StatusRow {
  fetchLog?: FetchLogRow[];
}
interface SourceMapRow {
  id?: string;
  name?: string;
}

async function refreshBriefs(): Promise<void> {
  const el = document.getElementById("tab-briefs");
  const res = (await window.api.get("/briefs").catch(() => null)) as ApiResponse | null;
  if (!el) return;
  if (!res?.ok) {
    el.innerHTML = `<p class="empty">No briefs yet.</p>`;
    return;
  }
  const briefs = (res.data as BriefRow[] | undefined) ?? [];
  if (briefs.length === 0) {
    el.innerHTML = `<p class="empty">No briefs yet.</p>`;
    return;
  }
  el.innerHTML = briefs
    .map(
      (b) =>
        `<details class="brief"><summary><b>${escapeHtml(b.sector ?? "All sectors")}</b> · ${new Date(b.createdAt ?? 0).toLocaleString()}</summary>` +
        `<pre style="white-space:pre-wrap">${escapeHtml(b.content ?? "")}</pre></details>`,
    )
    .join("");
}

async function refreshNotifications(): Promise<void> {
  const el = document.getElementById("tab-notifications");
  if (!el) return;
  const [statusRes, sourcesRes, clustersRes] = await Promise.all([
    window.api.get("/status").catch(() => null),
    window.api.get("/sources").catch(() => null),
    window.api.get("/clusters").catch(() => null),
  ]);
  const names = new Map((((sourcesRes as ApiResponse | null)?.data as SourceMapRow[] | undefined) ?? []).map((s) => [s.id ?? "", s.name ?? ""]));
  const log = ((((statusRes as ApiResponse | null)?.data as StatusRow | undefined) ?? {}).fetchLog ?? []) as FetchLogRow[];
  const clusters = (((clustersRes as ApiResponse | null)?.data as ClusterView[] | undefined) ?? []) as ClusterView[];
  const important = clusters.filter((c) => (c.rank ?? 0) >= 3);
  const logRow = (r: FetchLogRow) =>
    `<div class="story"><span class="meta">${statusText(r, names)}</span></div>`;
  const failHtml = log
    .filter((r) => !r.ok)
    .slice(0, 20)
    .map(logRow)
    .join("");
  const impHtml = important
    .map((c) => {
      return `<div class="story"><h3>${escapeHtml(c.title ?? "Untitled")}</h3><div class="meta">${escapeHtml(c.sector ?? "unclassified")} · ${c.rank ?? 0} sources · important</div></div>`;
    })
    .join("");
  el.innerHTML =
    `<h3>Important</h3>` +
    (impHtml || `<p class="empty">No important clusters yet.</p>`) +
    `<h3>Recent failures</h3>` +
    (failHtml || `<p class="empty">No fetch failures.</p>`);
}

function bindChat(): void {
  const form = document.getElementById("chat-form");
  const input = document.getElementById("chat-input") as HTMLInputElement | null;
  const box = document.getElementById("chat-messages");
  if (!form || !input || !box) return;
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const msg = input.value;
    input.value = "";
    box.innerHTML += `<p><b>you:</b> ${escapeHtml(msg)}</p>`;
    const res = (await window.api.post("/chat", { message: msg }).catch(() => null)) as ApiResponse | null;
    const data = res?.data as ChatAgentReply | undefined;
    box.innerHTML += `<p><b>agent:</b> ${escapeHtml(data?.reply ?? "backend unavailable")}</p>`;
    box.scrollTop = box.scrollHeight;
  });
}

window.api.on("backend-crashed", () => {
  const dot = document.getElementById("status-dot");
  if (dot) dot.className = "red";
});

interface SourceRow {
  id?: string;
  name?: string;
  hqLat?: number;
  hqLon?: number;
}

function initGlobePanel(): void {
  const canvas = document.getElementById("globe-canvas") as HTMLCanvasElement | null;
  if (!canvas) return;
  const overlay = document.createElement("div");
  overlay.id = "pin-overlay";
  overlay.style.cssText =
    "position:absolute;top:8px;left:8px;background:#111;border:1px solid #333;border-radius:6px;padding:8px;max-width:280px;font-size:12px;display:none;z-index:10;";
  canvas.parentElement?.appendChild(overlay);
  const globe = initGlobe(canvas, async (pin) => {
    const res = (await window.api.get(`/articles?sourceId=${encodeURIComponent(pin.id)}`).catch(() => null)) as
      | ApiResponse
      | null;
    const arts = (res?.data as { title?: string; url?: string }[] | undefined) ?? [];
    overlay.innerHTML = `<b>${escapeHtml(pin.title)}</b>${arts
      .slice(0, 8)
      .map((a) => `<div><a href="#" data-url="${escapeHtml(a.url ?? "")}">${escapeHtml(a.title ?? "")}</a></div>`)
      .join("")}`;
    overlay.style.display = "block";
    overlay.querySelectorAll("a[data-url]").forEach((a) =>
      a.addEventListener("click", (e) => {
        e.preventDefault();
        const url = a.getAttribute("data-url");
        if (url) window.open(url, "_blank");
      }),
    );
  });

  async function refreshGlobe(): Promise<void> {
    const sres = await window.api.get("/sources").catch(() => null);
    const sources = (sres?.data as SourceRow[] | undefined) ?? [];
    const pins = sources
      .filter((s) => typeof s.hqLat === "number" && typeof s.hqLon === "number")
      .map((s) => ({
        id: s.id ?? "",
        lat: s.hqLat ?? 0,
        lon: s.hqLon ?? 0,
        rank: 1,
        title: s.name ?? "",
      }));
    globe.update(pins);
  }

  setInterval(refreshGlobe, 30000);
  void refreshGlobe();
}

bindTabs();
bindChat();
initGlobePanel();
setInterval(refreshStatus, 5000);
setInterval(refreshFeed, 10000);
setInterval(refreshNotifications, 15000);
void refreshStatus();
void refreshFeed();