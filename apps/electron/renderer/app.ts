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
    });
  });
}

async function refreshBriefs(): Promise<void> {
  const el = document.getElementById("tab-briefs");
  const res = (await window.api.get("/briefs").catch(() => null)) as ApiResponse | null;
  if (!el) return;
  el.innerHTML = res?.ok
    ? `<pre style="white-space:pre-wrap">${escapeHtml(String(res.data ?? "no briefs yet"))}</pre>`
    : `<p class="empty">No briefs yet.</p>`;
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

bindTabs();
bindChat();
setInterval(refreshStatus, 5000);
setInterval(refreshFeed, 10000);
void refreshStatus();
void refreshFeed();