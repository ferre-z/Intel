# Intel News Platform — Design Specification

**Date:** 2026-08-02
**Status:** Approved (user greenlit full build, nothing cut)
**Platform target:** Arch Linux (first), Electron desktop app

## 1. Vision

A live news platform that watches the user's preferred sectors, pulls from as many
sources as possible (RSS/Atom primary, crawl4ai enrichment, SearXNG discovery),
clusters stories locally with zero-cost heuristics, classifies them per sector with
an LLM, and synthesizes everything into briefs — all viewable in a three-pane
Electron app. App-managed lifecycle: launch starts the backend (Docker containers
included), close tears everything down.

## 2. Locked Decisions

| Area | Decision |
|---|---|
| Ingestion | RSS/Atom feeds PRIMARY; crawl4ai ENRICHMENT/escalation only (missing content, scrape-only sources) |
| Sectors (8) | AI, Physical AI, Technology startups, Stocks, Politics, Finance, Relevant all-round news, Science |
| Clustering | Flavor A — local heuristics (normalized title overlap + shared entity extraction), zero model cost |
| LLM | NVIDIA Nemotron Ultra (`nvidia/nemotron-3-ultra-550b-a55b`) — synthesis + sector classification ONLY |
| Rate limits | Minimal: simple 429/Retry-After backoff. No elaborate limiter. |
| Agent | `@earendil-works/pi-agent-core` (v0.83, ESM, embeddable `Agent` class, `agent.prompt()`) |
| Architecture | Approach 3 — HYBRID: deterministic pipeline plumbing + agent at judgment points |
| Lifecycle | App-managed: Docker compose up on launch, teardown on close. No systemd. |
| Persistence | Host bind-mount `~/intel-news/data` (SQLite + files). Survives app close. |
| Sources | As many as possible per sector (curated seed + SearXNG discovery), core-first in v1 |
| Brief shape | Master brief + per-sector drill-down. Ranked clustered stories (headline + 2–3 sentence summary + all source links), rolling 24h window |
| Globe | In v1: source-level pinning (outlet → HQ city lat/lon) as placeholder. Real story-level geocoding deferred to v2. |
| Frontend | Electron + renderer (three-pane), black-and-white style with green→red heat coloring |

## 3. Architecture

```
┌─────────────────────────────────────────────────────────────┐
│  Electron renderer                                          │
│  ┌─────────┬──────────────────┬─────────┐                   │
│  │ Chat    │ Feed (sector     │ Brief/  │                   │
│  │ panel   │ tabs, filter)    │ notifs  │                   │
│  └────┬────┴────────┬─────────┴────┬────┘                   │
│       │             │              │                        │
│       └─────────────┼──────────────┘  IPC (contextBridge)   │
└─────────────────────┼──────────────────────────────────────┘
                      │
┌─────────────────────┼──────────────────────────────────────┐
│  Electron main process  (orchestrator — Node)              │
│  • app lifecycle ownership                                 │
│  • docker compose up/down                                  │
│  • spawns/supervises backend service child process         │
│  • crash → restart (max 3), then visible error state       │
└─────────────────────┼──────────────────────────────────────┘
                      │ spawns
┌─────────────────────┼──────────────────────────────────────┐
│  Backend service (separate Node process, ESM, same repo)   │
│  • node-cron scheduler                                     │
│  • pipeline: fetch→normalize→cluster→classify→store        │
│  • pi-agent-core Agent instances: chat agent, brief agent  │
│  • IPC server (localhost HTTP) for renderer                │
│  • docker-manager, crawler, searxng-client                 │
└─────────────────────┼──────────────────────────────────────┘
                      │ docker CLI
┌─────────────────────┼──────────────────────────────────────┐
│  Docker (localhost only)                                   │
│  • searxng-core + searxng-valkey (official compose)        │
│  • crawl4ai container (custom Dockerfile, Debian-based,    │
│    playwright chromium — deps installed INSIDE container)  │
└────────────────────────────────────────────────────────────┘
        host bind-mount: ~/intel-news/data  (SQLite + files)
```

### 3.1 Key rules
- Renderer never talks to Docker or the DB directly — all via backend IPC.
- Main process handles lifecycle + supervision ONLY. Backend is the data brain.
- All state on bind-mount; containers disposable.
- Backend service is ESM Node ≥22.19 (Electron 43 ships Node 24 — compatible).

### 3.2 Why crawl4ai in a container sidesteps the Arch gotcha
`playwright install --with-deps` fails natively on Arch (runs apt-get). Inside a
Debian-based container it works normally. No host Python, no host Chromium deps.

## 4. Components

### 4.1 Backend service (TypeScript, ESM)
| Module | Responsibility |
|---|---|
| `scheduler.ts` | node-cron jobs per source/sector, configurable intervals (15–60 min default) |
| `fetcher.ts` | RSS/Atom fetch + parse; retries w/ backoff; per-source degraded state |
| `normalizer.ts` | canonical titles, key entity extraction (companies/tickers/people) |
| `clusterer.ts` | Flavor A: title-overlap + shared-entity clustering, rolling window |
| `classifier.ts` | LLM sector classification (Nemotron direct API) |
| `brief-writer.ts` | pi-agent `agent.prompt()` per sector over day's clusters (1M ctx) |
| `chat-agent.ts` | pi-agent Agent instance for chat panel sessions |
| `docker-manager.ts` | compose up/down, health checks, container status |
| `crawler.ts` | crawl4ai enrichment calls (missing content, scrape-only sources) |
| `searxng-client.ts` | source discovery + fallback search via SearXNG |
| `store.ts` | SQLite (better-sqlite3) data layer |
| `ipc-server.ts` | localhost HTTP API for renderer |
| `llm.ts` | Nemotron client: chat completions, 429/Retry-After backoff, `enable_thinking:false` |

### 4.2 Electron
- `main.ts` — lifecycle, supervision, spawn backend, preload wiring
- `preload.ts` — contextBridge IPC surface
- Renderer (framework: plain TS/HTML/CSS or lightweight — no heavy SPA):
  - Left pane: chat panel (agent commands, add sources, set schedules)
  - Center: globe (source-level pinning, B/W + green→red heat)
  - Right: feed (sector tabs, filter/search, live updates)
  - Tabs: notifications (morning brief / updates / important) + feed settings

## 5. Data Model (SQLite)

| Table | Purpose |
|---|---|
| `sources` | name, feed_url, sector, enabled, fetch_interval, HQ city + lat/lon, last_fetched, degraded flags |
| `articles` | source_id, guid, title, url, author, published_at, fetched_at, content, summary |
| `article_entities` | extracted entities (type: company/ticker/person, value) |
| `clusters` | window_start/end, headline, sector, rank, summary |
| `cluster_articles` | cluster ↔ article join (source attribution) |
| `briefs` | sector, window, generated_at, content, items_json |
| `chat_messages` | chat history (session_id, role, content, ts) |
| `crawl_cache` | url, html, fetched_at |
| `fetch_log` | per-source fetch outcomes, errors, retry state |

## 6. Resilience & Error Handling
- Backend crash → main restarts (max 3 attempts, exponential backoff) → then persistent error state surfaced in renderer.
- Graceful shutdown (SIGTERM): stop cron → flush pending briefs → close DB → compose down.
- Docker health checks: searxng HTTP 200; crawl4ai /health.
- LLM: 429 → honor Retry-After; transient failures retried with backoff; batch LLM work to stay under shared ~40 RPM budget without a hard limiter.
- Network: per-source retry + degraded state; one dead feed never blocks the loop.
- Orphan cleanup: tracked child PIDs (pi-agent `NodeExecutionEnv`), abort on quit; `docker compose down` removes containers.

## 7. Packaging (Arch Linux)
- crawl4ai: custom Dockerfile (Debian bookworm-slim, `uv pip install crawl4ai`, `playwright install chromium --with-deps` inside container).
- searxng: official compose instancing (searxng-core + searxng-valkey), localhost-only ports.
- App: local PKGBUILD against system Electron (wrapper script exec `/usr/bin/electronNN`, resources in `/usr/lib/<app>`); AppImage + static runtime as portable fallback. Auto-update via AppImage blockmap if desired.
- Data at `~/intel-news/data`, config at `~/intel-news/config`.

## 8. Testing
- Unit: normalizer, clusterer, classifier prompts, store.
- Integration: fetch→cluster→classify→brief pipeline against fixture feeds (no network).
- Docker: container health checks.
- Manual: full app boot → backend up → brief generated → close → clean teardown.

## 9. Out of Scope (v2)
- Story-level geocoding / accurate globe pinning (v1 uses source-level placeholder).
- Semantic embedding clustering (Flavor B).
- 24/7 headless operation / systemd service.
- Non-Arch packaging (macOS/Windows).
