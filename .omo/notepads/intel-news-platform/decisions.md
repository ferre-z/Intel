# Decisions — Intel News Platform

Grill session in progress. Decisions locked so far (append-only, newest at bottom):

## Locked Decisions

1. **Ingestion strategy**: RSS/Atom feeds are the PRIMARY ingestion path. crawl4ai is the ENRICHMENT/escalation layer — used only when a feed doesn't carry enough content, or for specific sources. NOT full-scrape-everything on a schedule.
   - Implication: source discovery still via SearXNG (per original pitch), but ongoing collection is feed-based.

2. **Sectors** (8): AI, Physical AI, Technology startups, Stocks, Politics, Finance, Relevant all-round news, Science.

3. **Story clustering**: Flavor A — cheap heuristics, local, zero model cost. Normalized titles + key entity extraction (company names, tickers, people); cluster on shared entities + title overlap. Flavor B (semantic embeddings) rejected as too heavy for v1.
   - Open: clustering quality for stocks/politics is genuinely hard (same story mutates all day — earnings → analyst reaction → stock move: one story or three?). Needs a design decision on story-merging policy.

4. **LLM**: NVIDIA Nemotron Ultra via API. User claims: free at 40 requests/minute, ~50 tokens/sec output ("basically unlimited"). USE: synthesis only — brief writing, sector classification. NOT clustering (that's Flavor A local). VERIFICATION PENDING: librarian agent bg_03903299 researching exact endpoint/model ID/OpenAI-compat/rate-limit reality.

5. **UI layout** (three-pane Electron app):
   - LEFT: chat panel — instructions to the search agent, add sources, set schedules, "and more"
   - CENTER: 3D globe, black-and-white style, news points colored green→red, pinned to exact news locations, zoom in/out, click point → open article, clustered points in dense areas (e.g. NYC) switchable between them, relevance lines between related points forming a network, updates constantly
   - RIGHT: feed panel — constantly updating feed, filter/search, per-sector view, multiple tabs: notifications window (morning brief / updates / important), and a feed settings window

## Open Questions (awaiting user answers)

- **Pipeline placement**: (A) pipeline inside Electron main process [live only while app open] vs (B) headless backend daemon + Electron thin client [24/7 ingestion, app is a viewer]. NOT YET ANSWERED.
- **Source count**: total across 8 sectors — 30 curated? 150? fully auto-discovered via SearXNG? NOT YET ANSWERED.
- **Globe scope**: v1 or v2? If v1, is source-level pinning acceptable as placeholder? NOT YET ANSWERED. Geolocation options: (1) source-level pinning [cheap, false granularity], (2) LLM entity extraction + geocoding [accurate, sparse for stocks/politics/abstract stories], (3) network lines = clustering output rendered as edges.
- **Brief artifact shape**: granularity (per-sector vs master brief vs both), shape (ranked list vs prose), freshness window (12h/24h/rolling live), cap (10-15 items vs everything). NOT YET ANSWERED.
- **Chat agent scope**: what can the left chat actually DO in v1 (add sources, set schedules, query the pipeline?) vs "and more" being v2. NOT YET ANSWERED.
- **Storage/stack**: SQLite vs Postgres, cron vs in-app scheduler, Arch packaging. NOT YET ANSWERED.

## Research In Flight

- bg_03903299 (librarian): Nemotron Ultra API — endpoint, auth, model ID, OpenAI-compat, rate limit verification. → research.md
- bg_9c4c7e3a (librarian): Arch deployment — SearXNG native vs docker, crawl4ai install, systemd user service for headless backend, Electron packaging (AppImage vs PKGBUILD). → research.md

## [2026-08-02] Pipeline decision (locked)

6. **Pipeline placement: Option B architecture with APP-MANAGED lifecycle** (user's call, m0024):
   - Backend = Docker containers (SearXNG, crawl4ai) + pipeline logic, orchestrated by the agent on **pi-agent-core** (user's TypeScript agent).
   - Electron app is orchestrator + viewer: launch → starts containers (slow startup acknowledged, UI must handle "backend booting" state), close → tears backend down.
   - NOT 24/7 systemd daemon. Arch research (bg_9c4c7e3a) recommended systemd for 24/7, but app-managed `docker compose up/down` is the right call for this personal tool.
   - **Gotcha flagged from research**: process supervision becomes the app's job (crashed crawler, orphaned Chromium children). Must design supervision/restart into the app-managed backend.
   - **ASSUMED (pending user confirmation)**: persistent data on host bind-mount (e.g. ~/intel-news/data) so containers are disposable and history survives app close. If wrong, data model changes.

7. **Research verified (bg_03903299 + bg_9c4c7e3a → research.md, 314 lines, all cited)**:
   - Nemotron Ultra = `nvidia/nemotron-3-ultra-550b-a55b`, OpenAI-compatible, endpoint `https://integrate.api.nvidia.com/v1/chat/completions`, Bearer `nvapi-` key, free. **User's "40 RPM" ≈ true (de facto, account-wide, not SLA); "~50 tok/s" WRONG (measured 220-400+ tok/s); "essentially unlimited" = qualified false (rate-limited, trial terms, no SLA).** Design for ~40 RPM shared key budget + 429/Retry-After handling. Use `chat_template_kwargs: {"enable_thinking": false}` for synthesis.
   - Arch: SearXNG not in official repos (AUR `searxng-git` native OR docker — docker is upstream-blessed, searxng-docker repo archived 2026-03, compose instancing is canonical). crawl4ai: uv pip install, needs Playwright Chromium headless, `--with-deps` FAILS on Arch (manual pacman libs), avoid WebKit. systemd user service = Arch standard for headless backend (but we chose app-managed). Electron: system Electron via PKGBUILD is Arch norm; AppImage needs static runtime 1.0.3 (no FUSE2); avoid electron-builder `pacman` target if auto-update wanted.

## Open Questions (STILL awaiting user answers)
- pi-agent-core: framework/package the user runs vs user's own code containing pipeline logic?
- Source count: 30 curated / 150 / auto-discovered via SearXNG?
- Globe: v1 or v2? If v1, source-level pinning OK as placeholder?
- Brief shape: per-sector vs master? ranked list vs prose? freshness window? item cap?

## [2026-08-02] Approaches phase — presented, awaiting user choice
### The fork: how much runs through the agent loop vs plain code
1. **Agent-as-spine** — cron tick calls agent.prompt("check feeds, fetch, cluster, summarize"); agent decides each run via custom tools. Pro: max flexibility, chat = same agent. Con: non-deterministic, slow, token-hungry per tick, debug an LLM not a loop.
2. **Deterministic spine, agent at edge** — pipeline is plain TS (cron → RSS fetch → normalize → Flavor A cluster → classify → brief, direct Nemotron calls); pi-agent ONLY for chat panel (add source, change schedule, "investigate this"). Pro: reliable/testable/cheap core. Con: agent is thin add-on.
3. **HYBRID (recommended)** — deterministic code owns plumbing (fetch/normalize/cluster/schedule, no LLM); agent at two judgment points: (a) brief synthesis — one agent.prompt() per sector with all clustered items in context (1M ctx shines here), (b) chat panel commands that can kick live runs. Pro: reliable core + agent where judgment matters. Con: two patterns to maintain.

### Sub-recommendations (user said "focus on the core")
- **Globe: defer real globe to v2.** v1 = feed + brief + working pipeline. Optional v1 placeholder: source-level pinning (outlet → HQ city). Globe = most expensive feature, doesn't affect core loop.
- **Brief shape: master brief + per-sector drill-down.** Ranked clustered stories (headline + 2-3 sentence summary + all source links), rolling 24h window. Master for morning, sector tabs to drill down.
