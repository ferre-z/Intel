# Research: NVIDIA Nemotron Ultra LLM API — Verification

Date: 2026-08-02 · Researcher: librarian (bg_03903299) · Decision #4 context
Purpose: verify the claim "free at 40 requests/minute and ~50 tokens/second, essentially unlimited" and pin down exact endpoint / auth / model ID / OpenAI-compat for the Intel News Platform LLM layer.

## VERDICT (TL;DR)

| Question | Answer |
|---|---|
| Does it exist as a consumable API? | YES. Exact name is **Nemotron 3 Ultra** (`nvidia/nemotron-3-ultra-550b-a55b`), released 2026-06-04 on build.nvidia.com. An older model `nvidia/llama-3.1-nemotron-ultra-253b-v1` also still exists in the API catalog under the same "Ultra" family. |
| Endpoint | `POST https://integrate.api.nvidia.com/v1/chat/completions` (base URL `https://integrate.api.nvidia.com/v1`) |
| Auth | Header `Authorization: Bearer nvapi-<API_KEY>`; key generated at https://build.nvidia.com/settings/api-keys after free NVIDIA Developer Program signup (phone verification, NO credit card) |
| Model ID (body) | `nvidia/nemotron-3-ultra-550b-a55b` |
| OpenAI-compatible? | YES. Chat/Completions shape matches OpenAI spec; official OpenAI Python/Node SDKs work by overriding `base_url` to `https://integrate.api.nvidia.com/v1` |
| 40 requests/minute | PARTIALLY VERIFIED — de facto ~40 RPM free-tier baseline, community-observed and repeatedly confirmed on NVIDIA's own forums; NOT an official published SLA. NVIDIA staff: trial limits are "dependent on model, use-case and the amount of current overall traffic". Cap appears ACCOUNT-WIDE (per `nvapi-` key, shared across all models), not per model. |
| ~50 tokens/second | NOT VERIFIED / LIKELY WRONG — NVIDIA publishes no tokens/sec guarantee or limit. Independent measurements of Nemotron 3 Ultra are 220–400+ tok/s (Artificial Analysis median 223.1 tok/s; 300+ tok/s at Computex announcement; >400 tok/s on a pre-release BlackBox AI deployment). "50 tok/s" contradicts all published measurements. |
| "Essentially unlimited" | QUALIFIED FALSE as stated — it is free of charge with no hard daily token cap reportedly (2026 credit-caps removed), BUT it is rate-limited (~40 RPM shared pool), a prototype/trial service under NVIDIA API Trial Terms, with NO SLA, and NVIDIA reserves the right to change/deprecate/throttle without notice. |

## 1. Naming — "Nemotron Ultra" exists, exact name is "Nemotron 3 Ultra"

- Current flagship: **Nemotron-3-Ultra-550B-A55B-NVFP4** — 550B total / 55B active LatentMoE (Mamba-2 + MoE + Attention hybrid, MTP speculative decoding), up to 1M context, released to build.nvidia.com + HuggingFace on **2026-06-04** under OpenMDW-1.1 license.
  - Source: model card https://docs.api.nvidia.com/nim/reference/nvidia-nemotron-3-ultra-550b-a55b ("Release Date June 4, 2026", "550B (55B active)", "Up to 1M tokens")
  - Build page: https://build.nvidia.com/nvidia/nemotron-3-ultra-550b-a55b
  - Technical report: https://research.nvidia.com/labs/nemotron/files/NVIDIA-Nemotron-3-Ultra-Technical-Report.pdf
- Older same-family model still in catalog: **nvidia/llama-3.1-nemotron-ultra-253b-v1** (Llama-3.1-Nemotron-Ultra-253B) — listed in the official LLM APIs index: https://docs.api.nvidia.com/nim/reference/llm-apis
- Not a hallucination: multiple independent aggregators track it (OpenRouter `nvidia/nemotron-3-ultra-550b-a55b`, Artificial Analysis, HF `nvidia/NVIDIA-Nemotron-3-Ultra-550B-A55B-NVFP4`).

## 2. Endpoint (official OpenAPI)

From the official per-model OpenAPI spec (servers + paths):
- Server: `https://integrate.api.nvidia.com/v1/`
- Path: `POST /chat/completions` → full URL `https://integrate.api.nvidia.com/v1/chat/completions`
- Response 200 (ChatCompletion), 202 with `NVCF-REQID`/`NVCF-STATUS` polling headers, 422/500 errors
- Security scheme: `http` / `bearer`
- Source: https://docs.api.nvidia.com/nim/reference/nvidia-nemotron-3-ultra-550b-a55b-infer (OpenAPI definition embedded; also LLM APIs overview: https://docs.api.nvidia.com/nim/reference/llm-apis)

## 3. Authentication

- `Authorization: Bearer nvapi-...` — key format is `nvapi-` prefix (community-verified across sources; OpenAPI confirms bearer scheme)
- Key creation: https://build.nvidia.com/settings/api-keys (free; NVIDIA Developer Program signup; phone-number verification, no credit card — reported by creeta.com July 2026 analysis)
- Caveat (community-reported, treat as unverified until tested): some model families return 403 until you visit the model's build page once and click "Try API" / register the model to your key.

## 4. Model ID

- Hosted API: `nvidia/nemotron-3-ultra-550b-a55b` — confirmed as the schema default in the official OpenAPI (`"model": {"default": "nvidia/nemotron-3-ultra-550b-a55b"}`) and used in all official request examples.
- Self-hosted NIM containers use served name `nvidia/nemotron-3-ultra` — do NOT reuse that string against the hosted API; the full ID is `nvidia/nemotron-3-ultra-550b-a55b`.

## 5. OpenAI compatibility — YES

- Official description: "Compatible with OpenAI. See https://platform.openai.com/docs/api-reference/chat/create"
- Request body fields: `model`, `messages` (system/context/user/assistant), `temperature` (max 1), `top_p`, `max_tokens` (max 32768, default 16384), `seed`, `stream`, `stop` — standard OpenAI chat/completions.
- NVIDIA extensions (extra fields, not in OpenAI spec): `chat_template_kwargs` (`enable_thinking` true/false, `medium_effort`, `force_nonempty_content`), `reasoning_effort` (`none`/`medium`/`high`, default `high`), `reasoning_budget` (max 32768), `tools`/`tool_choice` supported.
- Works with official OpenAI SDKs by setting base_url (official Python/Node examples in the API reference):
  ```python
  from openai import OpenAI
  client = OpenAI(base_url="https://integrate.api.nvidia.com/v1", api_key="$NVIDIA_API_KEY")
  ```
- For synthesis use (brief writing, sector classification) recommend `reasoning_effort: "none"` (via `chat_template_kwargs: {"enable_thinking": false}`) to avoid paying reasoning-token overhead — the model defaults to full thinking otherwise.

## 6. Rate-limit claim verification

### 40 requests/minute — PARTIALLY VERIFIED (de facto baseline, NOT a published SLA)
- NVIDIA publishes NO official RPM/TPM/RPD table for the free tier (no stable table exists; creeta.com 2026-07-09 analysis; decodethefuture.org 2026-04-01).
- The only on-record NVIDIA staff statement (developer forum, 2026-04-16): trial limits are "dependent on model, use-case and the amount of current overall traffic"; the team "cannot approve rate-limit increases directly from the forum".
- Numerous NVIDIA developer forum threads describe "the default rate limit of 40 Requests Per Minute" and request increases to 200 RPM (e.g. threads 366043, 373344, 372755...). Forum = user reports, not official docs.
- Community analysis (July 2026): the ~40 RPM cap is ACCOUNT-WIDE — one throttle pool per `nvapi-` key shared across all models; exceeding it returns HTTP 429 honoring `Retry-After`.
- Third-party trackers record "40 RPM (可申请提升到 200 RPM)" (yangmao.ai, updated 2026-06-24; freellm.net 2026-07-30: "~40 requests/minute").
- Practical implication for the news platform: 40 requests/min is a HARD ceiling per key for ALL LLM calls (briefs + classification + geocoding) if they share one key. Budget it.

### ~50 tokens/second — NOT VERIFIED / LIKELY WRONG
- NVIDIA documents no tokens/sec guarantee or limit anywhere in the NIM/API docs.
- Published third-party measurements for Nemotron 3 Ultra are 3–8x higher than the claim:
  - Artificial Analysis: 223.1 output tok/s (median across providers, #3/97 speed rank): https://artificialanalysis.ai/models/nvidia-nemotron-3-ultra-550b-a55b
  - Artificial Analysis release article: >400 tok/s on pre-release BlackBox AI deployment: https://artificialanalysis.ai/articles/nvidia-nemotron-3-ultra-released
  - Computex 2026 coverage: 300+ tok/s: https://aitoolsrecap.com/Blog/nvidia-nemotron-3-ultra-550b-computex-2026
- Speculation (labeled): the "50 tok/s" figure may be from a different/older model or a slow shared-endpoint observation; treat it as unreliable. Real throughput on the free tier will vary with load and is not guaranteed.

### "Essentially unlimited" — QUALIFIED FALSE
- Free of charge: VERIFIED — "Start Prototyping for Free" with free API endpoints (nvidia.com Nemotron page; build.nvidia.com), no credit card required.
- No daily token cap: PLAUSIBLE but unverified officially — the old credit system (1,000 personal / 5,000 enterprise credits) is reported removed in 2026 in favor of pure rate limiting (yangmao.ai 2026-06-24 "已取消额度限制"). NVIDIA publishes no quota table to confirm.
- NOT "unlimited": the service is explicitly a TRIAL/PROTOTYPE: model card states "The trial service is governed by the NVIDIA API Trial Terms of Service" (https://assets.ngc.nvidia.com/products/api-catalog/legal/NVIDIA%20API%20Trial%20Terms%20of%20Service.pdf); NVIDIA Technology Access TOU disclaims warranties of availability and reserves the right to change/deprecate/slow the technology without prior notice; model pages are labeled "Prototype" with no uptime commitment.

## 7. Free-tier caveats summary

1. Free but rate-limited (~40 RPM, account-wide, shared across models per community observation).
2. Trial/prototype terms — NOT production SLA; can be throttled/changed/deprecated without notice.
3. Requires NVIDIA Developer Program account + API key (phone verification; no credit card).
4. Some models may 403 until the model page is "registered" via the Try API button (community-reported, unverified).
5. Data is NOT used for model training (official marketing claim on nvidia.com Nemotron page).
6. Sensitive/regulated data (PHI, PCI, confidential, personal) prohibited on free tier per Technology Access TOU.
7. `max_tokens` capped at 32,768 per request on the hosted API (OpenAPI); reasoning models consume thinking tokens, so account for them in output budgets.

## 8. Exact request shape (official curl template, verbatim structure)

```bash
invoke_url='https://integrate.api.nvidia.com/v1/chat/completions'

payload=$(cat <<'JSON'
{
  "model": "nvidia/nemotron-3-ultra-550b-a55b",
  "messages": [{"role": "user", "content": "Write a limerick about GPU computing."}],
  "temperature": 1.0,
  "top_p": 0.95,
  "max_tokens": 8192,
  "seed": 42,
  "stream": true,
  "chat_template_kwargs": {"enable_thinking": false}
}
JSON
)

curl -sS -N \
  --request POST \
  --url "$invoke_url" \
  --header "Authorization: Bearer $NVIDIA_API_KEY" \
  --header "Accept: application/json" \
  --header "Content-Type: application/json" \
  --data "$payload"
```
Source: official template in the per-model API reference (https://docs.api.nvidia.com/nim/reference/nvidia-nemotron-3-ultra-550b-a55b-infer).

## 9. Recommendation for the news platform

- The API is REAL, free, and OpenAI-compatible → standard OpenAI client with `base_url="https://integrate.api.nvidia.com/v1"`, model `nvidia/nemotron-3-ultra-550b-a55b`, `chat_template_kwargs: {"enable_thinking": false}` for synthesis-only workloads.
- Treat ~40 RPM account-wide as the design constraint; one key for briefs+classification+geocoding shares one pool. Add retry/backoff honoring `Retry-After` on 429.
- Do NOT design around "unlimited" or "50 tok/s": no SLA, prototype terms, throughput varies with load.
- Pin the model ID in config (not code) — model strings can be deprecated/reclassified without notice (e.g., kimi-k2-thinking precedent, creeta.com).

## Sources

- Model card / docs: https://docs.api.nvidia.com/nim/reference/nvidia-nemotron-3-ultra-550b-a55b
- OpenAPI / infer reference: https://docs.api.nvidia.com/nim/reference/nvidia-nemotron-3-ultra-550b-a55b-infer
- LLM APIs index (older llama-3.1-nemotron-ultra-253b-v1 listed): https://docs.api.nvidia.com/nim/reference/llm-apis
- Build page: https://build.nvidia.com/nvidia/nemotron-3-ultra-550b-a55b
- API key settings: https://build.nvidia.com/settings/api-keys
- Nemotron overview (free prototyping claim): https://www.nvidia.com/en-us/ai-data-science/foundation-models/nemotron/
- Rate limits (community): https://forums.developer.nvidia.com/t/api-rate-limit-increase-for-nvidia-nim/366043 ; https://forums.developer.nvidia.com/t/request-for-nvidia-nim-api-rate-limit-increase-40-200-rpm/373344
- Rate limits (analysis): https://news.creeta.com/en/nvidia-nim-free-tier-limits-2026 ; https://decodethefuture.org/en/nvidia-nim-api-explained ; https://yangmao.ai/en/providers/nvidia-build/free-tier ; https://freellm.net/providers/nvidia-nim
- Speed: https://artificialanalysis.ai/models/nvidia-nemotron-3-ultra-550b-a55b ; https://artificialanalysis.ai/articles/nvidia-nemotron-3-ultra-released ; https://aitoolsrecap.com/Blog/nvidia-nemotron-3-ultra-550b-computex-2026
- Trial terms: https://assets.ngc.nvidia.com/products/api-catalog/legal/NVIDIA%20API%20Trial%20Terms%20of%20Service.pdf ; Technology Access TOU https://assets.ngc.nvidia.com/products/api-catalog/legal/NVIDIA_Technology_Access_TOU.pdf

## Verification status

- VERIFIED (official docs): model exists, model ID, endpoint, bearer auth, OpenAI-compat, free/trial status, max_tokens cap.
- COMMUNITY-VERIFIED (not official): ~40 RPM baseline, account-wide pool, 429 + Retry-After, no daily cap.
- UNVERIFIED: exact per-account RPM (varies), "50 tok/s" (contradicted by benchmarks), 403-until-register behavior, removal of credit caps.
# Research: Arch Linux deployment story for the news platform
Date: 2026-08-02 · Researcher: THE LIBRARIAN · Status: facts + recommendations, citations inline

Scope: (a) SearXNG install method on Arch, (b) crawl4ai on Arch, (c) headless backend
as systemd user service vs Electron main-process pipeline, (d) Electron packaging on Arch.
Architecture question (in-process vs headless backend) is still OPEN — sections marked [ARCH-DEP].

---

## 1. SearXNG on Arch

### Availability (verified 2026-08-02)
- **NOT in official Arch repos.** `https://archlinux.org/packages/?q=searxng` → 0 matching packages.
- **No Arch wiki page.** `wiki.archlinux.org/title/SearXNG` → 404. (The "recommendation" thus comes from the AUR package and upstream docs, not the wiki.)
- **AUR: `searxng-git`** is the only native package (maintainer HLFH, last updated 2026-02-02, 14 votes, popularity ~0.01–0.024): https://aur.archlinux.org/packages/searxng-git
- Upstream's container docs are the other fully-supported path.

### Option A — native install via AUR `searxng-git` (the "Arch way")
From the actual PKGBUILD (cloned from https://aur.archlinux.org/searxng-git.git, 2026-08-02):
- Ships a venv at `/var/lib/searxng/venv/` + `/usr/bin/searxng-run` symlink; `depends=('valkey')` (Valkey = the Redis-compatible limiter/cache backend); user/group `searxng` via `sysusers.d`; `tmpfiles.d` for cache dirs.
- **Config**: `/etc/searxng/settings.yml` (+ `/etc/searxng/limiter.toml`), declared `backup=()` so pacman preserves it on upgrades. Secret key randomized at build time.
- **systemd unit**: `/usr/lib/systemd/system/searxng.service` (installed by the package):
  ```
  [Unit]
  Description=SearXNG metasearch engine
  After=network.target
  [Service]
  Type=simple
  User=searxng
  Group=searxng
  WorkingDirectory=/var/lib/searxng
  Environment=SEARX_SETTINGS_PATH=/etc/searxng/settings.yml
  ExecStart=/usr/bin/searxng-run
  Restart=on-failure
  RestartSec=5
  [Install]
  WantedBy=multi-user.target
  ```
  Start with `sudo systemctl enable --now searxng.service` (system-level unit, `multi-user.target`).
- The shipped settings.yml uses `use_default_settings: true` + a Valkey URL on unix socket `unix:///run/valkey/valkey.sock?...` — so **Valkey must also run** (`sudo systemctl enable --now valkey`, `valkey` is in extra).

### Option B — upstream official docs (native, manual venv + uWSGI)
SearXNG's step-by-step install has an Arch tab: https://docs.searxng.org/admin/installation-searxng.html
- `sudo pacman -S python python-pip python-lxml python-babel uwsgi uwsgi-plugin-python git base-devel libxml2`
- venv at `/usr/local/searxng/searx-pyenv`, git clone into `/usr/local/searxng/searxng-src`, `pip install -e .`
- Config copied from `utils/templates/etc/searxng/settings.yml` → `/etc/searxng/settings.yml`, exported via `SEARXNG_SETTINGS_PATH`.
- Arch systemd story: uWSGI template unit `uwsgi@searxng` (ini at `/etc/uwsgi/searxng.ini`, linked from `apps-available/`): https://docs.searxng.org/admin/installation-uwsgi.html

### Option C — Docker (upstream-recommended container path)
- The old `searxng/searxng-docker` repo is **archived (2026-03-28)** and superseded by the official docs: https://docs.searxng.org/admin/installation-docker.html ("Compose instancing" is the recommended container deployment).
- Compose setup (current, from docs):
  ```
  mkdir -p ./searxng/core-config/ && cd ./searxng/
  curl -fsSL -O https://raw.githubusercontent.com/searxng/searxng/master/container/docker-compose.yml \
               -O https://raw.githubusercontent.com/searxng/searxng/master/container/.env.example
  cp -i .env.example .env
  docker compose up -d
  ```
  Runs two services: `searxng-core` (exposes `0.0.0.0:8080`) + `searxng-valkey` (internal only). Settings go in `core-config/settings.yml` (mounted at `/etc/searxng`).
- Manual run: `docker run --name searxng -d -p 8888:8080 -v ./config/:/etc/searxng/ -v ./data/:/var/cache/searxng/ docker.io/searxng/searxng:latest`
- Volumes: `/etc/searxng` (config) + `/var/cache/searxng` (data). Env vars `$SEARXNG_*`, `$GRANIAN_*` (container now runs **Granian**, not uWSGI), `$FORCE_OWNERSHIP`. Images on DockerHub + GHCR mirror (`ghcr.io/searxng/searxng`; DockerHub rate-limits unauthenticated pulls).

### Localhost-only instance for a personal app
- Native: in `/etc/searxng/settings.yml` set `server: bind_address: "127.0.0.1"`, `port: 8888`, `public_instance: false` — documented at https://docs.searxng.org/admin/settings/settings_server.html (bind_address/port are also env-overridable: `$SEARXNG_BIND_ADDRESS`, `$SEARXNG_PORT`). The limiter needs the Valkey DB.
- Docker: bind only loopback — `-p 127.0.0.1:8888:8080` (or edit the compose `ports:`; the default template binds 0.0.0.0).

### Tradeoffs / recommendation
| Aspect | AUR searxng-git | Docker (compose) |
|---|---|---|
| Install | `yay -S searxng-git`, pacman-managed | `docker compose up -d` in a folder |
| Config | `/etc/searxng/settings.yml` | `./searxng/core-config/settings.yml` |
| Service | `searxng.service` (system unit) | `docker compose` / `docker.service` daemon |
| Backend dep | Valkey (system package) | bundled `searxng-valkey` container |
| Upstream-supported | partial (AUR is community, git-rolling, low activity) | yes (official image, `docker compose pull` updates) |
| Footprint | light, no daemon | docker daemon + images (~265 MB) |
- **Recommendation**: For a personal desktop Arch box, the AUR native install is the more Arch-idiomatic choice (single pacman-managed package, `searxng.service`, config in `/etc`, no docker daemon) — but note it is a `-git` rolling package with modest maintenance, and it forces the Valkey dependency. Docker is the upstream-blessed path, isolates the app, and is trivially updatable; pay the docker-daemon cost if you already run containers (crawl4ai's self-hosted server is also a container, so a docker-first strategy is coherent). Both work fine localhost-only; pick by whether the rest of the stack is containerized.

## 2. crawl4ai on Arch

### Install method
- Official docs (v0.9.x): https://docs.crawl4ai.com/core/installation/ — `pip install crawl4ai` (core only; torch/transformers are optional extras `crawl4ai[torch]`, `crawl4ai[all]` and are heavy — avoid), then `crawl4ai-setup` (installs/updates Playwright browsers + OS checks), diagnostics via `crawl4ai-doctor`.
- Manual browser fallback per project README: `python -m playwright install chromium` (or `--with-deps chromium`). Playwright downloads its own Chromium into `~/.cache/ms-playwright`.
- **uv** is fine and idiomatic for a personal venv (`uv venv .venv && uv pip install crawl4ai`) — generic Python packaging practice, no crawl4ai-specific doc; label: standard tooling, works with the pip-installed package.
- **Headless by default**: `BrowserConfig(headless=True, browser_type="chromium")` is the default; no display server needed (https://docs.crawl4ai.com/core/browser-crawler-config/). A browser IS required — crawl4ai is Playwright-based; it cannot crawl JS pages without a Chromium binary.

### Arch-specific gotchas (verified via community sources)
1. **`playwright install --with-deps` / `install-deps` breaks on Arch**: Playwright's OS-dependency installer only targets Debian/Ubuntu; on Arch it warns "your OS is not officially supported… installing dependencies for ubuntu24.04-x64 as a fallback" and then fails trying `apt-get` (microsoft/playwright#8100; community gist + MockForge notes). The browser binaries themselves download fine (Ubuntu-fallback builds) and run, but **system libs must be installed manually**:
   ```
   sudo pacman -S --needed nss nspr at-spi2-core libcups libdrm dbus libxcb libxkbcommon \
     libx11 libxcomposite libxdamage libxext libxfixes libxrandr mesa pango cairo alsa-lib \
     xorg-server-xvfb
   ```
   (Chromium set; these are required even in headless mode.)
2. **WebKit on Arch is a nightmare** (libwoff2dec, flite/icu66/libffi7/libpcre3 symlink hacks, AUR-only old libs — see microsoft/playwright#8100, #30538). **Irrelevant here**: crawl4ai defaults to Chromium; do not use `browser_type="webkit"` on Arch.
3. **Headless shell vs full Chromium**: Playwright ships a separate `chromium_headless_shell`; `playwright install --only-shell` skips the full browser when you only run headless (playwright.dev/docs/browsers). crawl4ai's default headless mode uses the headless shell path.
4. **Alternative**: point Playwright at system Chromium (`pacman -S chromium`, then `executablePath: /usr/bin/chromium`) — a known Arch workaround when the bundled binary misbehaves (community gist, tested Playwright 1.52+/Chromium 138+).
5. **Docker server**: crawl4ai now ships an official self-hosted server (`unclecode/crawl4ai:latest`, port 11235, `--shm-size=1g`; docs "Self-Hosting Guide": https://docs.crawl4ai.com/core/self-hosting/). v0.9.0 made it secure-by-default (auth token, loopback binding, declarative hooks replacing inline Python). Note: the *installation* page still carries stale "Docker is experimental"/"2023 Edition" framing while the *self-hosting* guide presents Docker as the recommended server path — flagging the docs inconsistency.
- **Recommendation**: `uv venv` + `uv pip install crawl4ai` (no extras), manual pacman deps above, `python -m playwright install chromium` (skip `--with-deps`), headless Chromium. Runs fine under a headless systemd service. The Docker server is a viable alternative only if you prefer containerizing the crawler; for a personal pipeline embedded in Python, the pip install is the standard path.

## 3. Headless Python backend: systemd user service vs Electron main process  [ARCH-DEP]

### systemd user services — the Arch-standard way
- Canonical reference: https://wiki.archlinux.org/title/Systemd/User — user units live in `~/.config/systemd/user/`, managed with `systemctl --user`; `WantedBy=default.target`; `journalctl --user -u <unit>`.
- **Lingering is required** for a service that must survive logout / start at boot: `loginctl enable-linger` (with polkit) or `sudo loginctl enable-linger $USER`. Without it the user instance dies with the last session (wiki "Automatic start-up of systemd user instances"; the wiki also warns systemd services are not logind sessions — don't use linger for auto-login hacks).
- Environment: units do NOT inherit shell env; use `Environment=`/`EnvironmentFile=` in the unit or `~/.config/environment.d/` (wiki §Environment variables).
- Concrete unit for a Python pipeline (patterns from wiki examples + man systemd.exec(5)):
  ```
  # ~/.config/systemd/user/news-pipeline.service
  [Unit]
  Description=News pipeline (RSS + crawl4ai enrichment)
  After=network-online.target

  [Service]
  Type=exec            # 'exec' = readiness right after exec (systemd >= 240); 'simple' also fine
  WorkingDirectory=%h/news-platform/backend
  EnvironmentFile=%h/news-platform/backend/.env
  ExecStart=%h/news-platform/backend/.venv/bin/python -m pipeline
  Restart=always
  RestartSec=5
  # optional hardening
  # ProtectSystem=strict
  # PrivateTmp=yes

  [Install]
  WantedBy=default.target
  ```
  Then: `systemctl --user daemon-reload && systemctl --user enable --now news-pipeline.service`; logs: `journalctl --user -u news-pipeline.service -f`.
- `WorkingDirectory` details: systemd.exec(5) notes it auto-adds Requires=/After= mount dependencies; `%h` expands to $HOME (man systemd.unit(5) specifiers).
- **Supervisor alternative**: `supervisor` (4.3.0-3) IS in the official extra repo (https://archlinux.org/packages/?q=supervisor) — but on Arch, systemd user units are the native, recommended mechanism ("manage daemons or automated tasks with all the benefits of systemd, such as socket activation, timers, dependency system, and strict process control via cgroups" — wiki). A plain `nohup`/tmux daemon is not a service manager. For Python-specific readiness signaling, `Type=notify` + `sd_notify` is optional polish (torfsen/python-systemd-tutorial).
- **Recommendation**: systemd user service + linger. It is the Arch convention, restart/logging/timers come free, and it cleanly decouples the backend from the Electron UI lifecycle.

### Electron main-process pipeline — constraint analysis  [ARCH-DEP]
- Fact: Electron's main process runs **Node.js**, not Python. A crawl4ai (Python + Playwright) pipeline therefore cannot literally live "in" the main process; the only shapes are (a) spawn a Python sidecar from the main process (`child_process`/`utilityProcess`), or (b) rewrite the pipeline in Node. SearXNG is an HTTP service either way — it can never be in-process.
- If the pipeline is spawned by the Electron app, process supervision/restart becomes the app's job (crashed crawler, orphaned Chromium children), the pipeline dies when the app closes unless detached+logged, and packaging must now include a Python runtime (pyinstaller/uv-built bundle) inside the Electron artifact — a substantial packaging delta vs. a systemd-managed backend.
- **Recommendation (analysis, not citation)**: the research supports a **separate headless backend under systemd --user** for the pipeline, with the Electron app as a pure UI client over localhost HTTP/WebSocket. The systemd route keeps crawl4ai as a plain pip package, gives free restart/timers/journaling, and keeps the Electron artifact small. Revisit only if offline-single-binary distribution becomes a hard requirement.

## 4. Electron packaging for Arch

### System Electron is the Arch norm
- Official repos ship **versioned Electron runtimes** + a metapackage: `electron39` … `electron43` (current: `electron43` 43.2.0-1, `electron` metapackage 1:43-1, updated 2026-07-06/29) — https://archlinux.org/packages/?q=electron.
- Arch wiki **Electron package guidelines** (https://wiki.archlinux.org/title/Electron_package_guidelines):
  - Apps should run on the **system electron** via a wrapper: `exec /usr/bin/electron43 /path/to/app "$@"`.
  - electron-builder with system electron: set `electronDist` = `/usr/lib/electron43` and `electronVersion` = contents of `/usr/lib/electron43/version` (strip leading `v`); or CLI: `electron-builder --linux --x64 --dir $dist -c.electronDist=... -c.electronVersion=...`.
  - Directory conventions: arch-dependent → `resources/app/` into `/usr/lib/<appname>`; arch-independent → `/usr/share/<appname>`; **bundled prebuilt electron → whole distribution into `/opt/<appname>`** (this is the VS Code/Spotify/Discord pattern).
  - Native modules must be built against the matching Electron: `npm pkg set devDependencies.electron=$(cat /usr/lib/electron*/version)`.
  - Wiki flags two open accuracy disputes: current `electronDist` still copies the runtime, and Arch's Electron discards electron-builder's fuses bits.
- **Real-world AUR pattern** (e.g., freeshow PKGBUILD on bbs.archlinux.org, electron-builder#4059): build with `electron-builder --linux dir`, install `dist/linux-unpacked` → `/opt/<appname>` for bundled builds, `.desktop` file + `usr/bin` symlink.

### electron-builder targets on Arch
- **AppImage**: default Linux target (electron.build/docs/appimage). Legacy runtime needs **FUSE2** — on Arch `sudo pacman -S fuse2` (docs.appimage.org) or run `--appimage-extract-and-run` / `APPIMAGE_EXTRACT_AND_RUN=1`. **New static runtime `toolsets.appimage: "1.0.3"` removes the FUSE2 dependency entirely** and is recommended for new projects (default in v27) — directly relevant since Arch's FUSE2 is legacy/deprecated territory. Desktop integration via **AppImageLauncher** (AUR: `appimagelauncher` 3.0.0_beta_3-1, popular; https://aur.archlinux.org/packages/appimagelauncher). Auto-update works: electron-updater reads the embedded blockmap.
- **`pacman` target**: electron-builder can emit a `.pacman` file installable with `pacman -U` — but it does **not** generate the `latest-linux.yml` manifest, breaking `electron-updater` auto-update on Arch (electron-userland/electron-builder#8710).
- **PKGBUILD/AUR**: the Arch-native distribution path; for a personal app, a local `PKGBUILD` + `makepkg -si` (no need to publish to AUR).

### Recommendation for this project
- **Best practice: local PKGBUILD building the app against the system Electron** (`electronDist`/`electronVersion` per wiki guidelines, wrapper script, `resources/app` → `/usr/lib/<appname>`; or `/opt/<appname>` only if you must bundle). Arch-native, pacman-managed, no FUSE, no auto-update machinery needed for a personal app.
- **AppImage with `toolsets.appimage: "1.0.3"` (static runtime)** is the sensible fallback if you want a single portable artifact or future electron-updater support; install `fuse2` or rely on extract-and-run.
- Avoid the `pacman` target if you ever want electron-updater self-update; avoid bundling the full Electron runtime unless you need zero-dependency distribution (it forces `/opt` layout and arch-dependent packages).

---

## Key sources
- Arch package search (SearXNG absent; electron versions): https://archlinux.org/packages/?q=searxng · https://archlinux.org/packages/?q=electron · https://archlinux.org/packages/?q=supervisor
- AUR searxng-git: https://aur.archlinux.org/packages/searxng-git (+ PKGBUILD cloned from https://aur.archlinux.org/searxng-git.git)
- SearXNG docs: https://docs.searxng.org/admin/installation-searxng.html · https://docs.searxng.org/admin/installation-docker.html · https://docs.searxng.org/admin/installation-uwsgi.html · https://docs.searxng.org/admin/settings/settings_server.html
- crawl4ai: https://docs.crawl4ai.com/core/installation/ · https://docs.crawl4ai.com/core/self-hosting/ · https://docs.crawl4ai.com/core/browser-crawler-config/ · https://github.com/unclecode/crawl4ai
- Playwright on Arch: https://github.com/microsoft/playwright/issues/8100 · https://playwright.dev/docs/browsers · community gist (system Chromium workaround) · MockForge INSTALL_BROWSER_DEPS.md
- systemd user: https://wiki.archlinux.org/title/Systemd/User · https://man.archlinux.org/man/systemd.exec.5 · https://github.com/torfsen/python-systemd-tutorial
- Electron: https://wiki.archlinux.org/title/Electron_package_guidelines · https://www.electron.build/docs/appimage/ · https://github.com/electron-userland/electron-builder/issues/8710 · https://github.com/electron-userland/electron-builder/issues/4059 · https://docs.appimage.org/user-guide/troubleshooting/fuse.html · https://aur.archlinux.org/packages/appimagelauncher

---

## pi-agent-core  [2026-08-02, research by THE LIBRARIAN]

### Identity — what "pi" / "pi-agent-core" actually is
- **The user's "pi" is the Pi Coding Agent** (https://pi.dev), a minimal terminal coding-agent harness (Claude Code / OpenCode alternative) by Mario Zechner (badlogic), org **earendil-works**. Repo: **https://github.com/earendil-works/pi** (formerly badlogic/pi-mono). Monorepo, `packages/` = `agent`, `ai`, `coding-agent`, `tui`, `client`, `server`, `storage`, `protocol`, `evals`.
- **`pi-agent-core` = `@earendil-works/pi-agent-core`** — the *agent runtime library* (Agent class, tool calling, state management, event streaming). **It is NOT the CLI.** The CLI is a separate package `@earendil-works/pi-coding-agent` (bin `pi` → `dist/cli.js`).
- **Verified npm metadata** (registry.npmjs.org/@earendil-works/pi-agent-core, fetched 2026-08-02):
  - latest **0.83.0** (dist-tag `latest`; `legacy-node20` = 0.74.2 for old Node), 35 versions, created 2026-05-07, MIT.
  - description: "General-purpose agent with transport abstraction, state management, and attachment support"
  - deps (only 5): `diff 8.0.4`, `yaml 2.9.0`, `ignore 7.0.5`, `typebox 1.3.7`, `@earendil-works/pi-ai ^0.83.0`. **No native modules**.
  - `"type": "module"` → **ESM-only**, exports: `.` (dist/index.js), `./node` (adds `NodeExecutionEnv`), `./package.json`. `engines: node >=22.19.0`.
  - npmjs page reports ~1.96M weekly downloads / 215 dependents (npm's own aggregate; treat magnitude as approximate).
- **Decoy candidates found & eliminated**:
  1. Unscoped **`pi-agent-core`** on npm = **placeholder name reservation** by Armin Ronacher (mitsuhiko), v0.0.1, readme literally "Placeholder package used to reserve the npm package name." **NOT the real thing.**
  2. **`@mariozechner/pi-agent-core`** v0.73.1 = *older scope* of the same project (pre-rename). Superseded by `@earendil-works/*`.
  - **Verdict: the real package is `@earendil-works/pi-agent-core`.** Match on "coding agent, minimal, easy to build on": Pi's own pitch — "Pi is a minimal agent harness. Adapt Pi to your workflows… Extend it with TypeScript extensions, skills, prompt templates, themes."

### Extension model / API surface (source-verified, SHA 88ed89dbab71bf2a5158102d9ac01a18f6df5f71)
- **Main export surface** (`packages/agent/src/index.ts`): `Agent`, `AgentState`, `agentLoop`/`agentLoopContinue` (low-level streams), `streamProxy`, `AgentTool`, `AgentEvent`, compaction utilities, session repositories (InMemory/Jsonl; SQLite lives in separate `@earendil-works/pi-storage-sqlite-node`), plus Node harness tools (`createBashTool`, `createReadTool`, `createEditTool`, `createWriteTool`).
- **`Agent` class** ([agent.ts#L171](https://github.com/earendil-works/pi/blob/88ed89dbab71bf2a5158102d9ac01a18f6df5f71/packages/agent/src/agent.ts#L171)):
  - Constructor options ([agent.ts#L97](https://github.com/earendil-works/pi/blob/88ed89dbab71bf2a5158102d9ac01a18f6df5f71/packages/agent/src/agent.ts#L97)): `initialState {systemPrompt, model, thinkingLevel, tools, messages}`, `streamFn` (required, e.g. `models.streamSimple.bind(models)`), `convertToLlm`, `transformContext` (pruning/compaction hook), `beforeToolCall`/`afterToolCall` (block/terminate/augment results), `toolExecution: "parallel" | "sequential"`, `steeringMode`/`followUpMode`, `sessionId`, `getApiKey` (dynamic key refresh), `thinkingBudgets`.
  - `subscribe(listener: (event: AgentEvent, signal) => ...)` ([agent.ts#L243](https://github.com/earendil-works/pi/blob/88ed89dbab71bf2a5158102d9ac01a18f6df5f71/packages/agent/src/agent.ts#L243)) — stream events: `agent_start/end`, `turn_start/end`, `message_start/update/end`, `tool_execution_start/update/end` ([types.ts#L422](https://github.com/earendil-works/pi/blob/88ed89dbab71bf2a5158102d9ac01a18f6df5f71/packages/agent/src/types.ts#L422)).
  - **Programmatic invocation**: `await agent.prompt("…")` ([agent.ts#L337-L339](https://github.com/earendil-works/pi/blob/88ed89dbab71bf2a5158102d9ac01a18f6df5f71/packages/agent/src/agent.ts#L337)) — headless, no TUI needed.
- **Custom tools** = `AgentTool<TParams, TDetails>` ([types.ts#L380](https://github.com/earendil-works/pi/blob/88ed89dbab71bf2a5158102d9ac01a18f6df5f71/packages/agent/src/types.ts#L380)): `{ name, label, description, parameters (TypeBox schema), execute(toolCallId, params, signal?, onUpdate?) → Promise<AgentToolResult>, executionMode? }`. Params validated against the TypeBox schema; `AgentToolResult` supports streaming partial results and `terminate` hint. Built-in example: `createReadTool` (read.ts) — a plain object with schema + async execute.
- **Minimal code example** (from package README quick start):
```typescript
import { Agent } from "@earendil-works/pi-agent-core";
import { createModels } from "@earendil-works/pi-ai";
import { anthropicProvider } from "@earendil-works/pi-ai/providers/anthropic";

const models = createModels();
models.setProvider(anthropicProvider());
const model = models.getModel("anthropic", "claude-sonnet-4-6");

const agent = new Agent({
  initialState: { systemPrompt: "You are a helpful assistant.", model },
  streamFn: models.streamSimple.bind(models),
});
agent.subscribe((event) => {
  if (event.type === "message_update" && event.assistantMessageEvent.type === "text_delta")
    process.stdout.write(event.assistantMessageEvent.delta);
});
await agent.prompt("Hello!");
```
- **Higher-level SDK** (if you want the full harness incl. extensions/skills/prompts/themes): `@earendil-works/pi-coding-agent` exports `createAgentSession()`, `createAgentSessionRuntime()`, `SessionManager`, `DefaultResourceLoader`, tool factories (`createCodingTools`, `createBashTool`…), custom tools via `pi.registerTool()` extensions; discovery dirs `~/.pi/agent/extensions/`, `.pi/`. Docs: `packages/coding-agent/docs/sdk.md`, examples `packages/coding-agent/examples/sdk/01-minimal.ts` … `13-session-runtime.ts`. The SDK is in the same package as the CLI — `npm install @earendil-works/pi-coding-agent` gives both.

### Embedding — can it run inside a larger Node/TS app?
- **YES. It is a library, not a CLI.** No `bin` on pi-agent-core; everything is `import`. The `Agent` class runs headless in-process; the TUI lives only in the separate `pi-tui` package used by the CLI. `agent.prompt()` is a plain async call — safe to drive from any host (Express server, Electron main process, cron tick).
- **Scheduling/cron: NOT built in.** Grep of `packages/agent` + `packages/ai` source finds no scheduler, no `setInterval` timers, no cron API. *Inference: bring your own (e.g. `node-cron`); the API is trivially cron-friendly — `cron.schedule(..., () => agent.prompt(task))`. Fact-checkable gap, not a blocker.*
- **Arbitrary async work / subprocesses: YES.** `NodeExecutionEnv` ([env/nodejs.ts#L344](https://github.com/earendil-works/pi/blob/88ed89dbab71bf2a5158102d9ac01a18f6df5f71/packages/agent/src/harness/env/nodejs.ts#L344)) implements shell exec (`exec(command, {cwd, timeout, abortSignal, env})`, child-pid tracking) — import from `@earendil-works/pi-agent-core/node`; `createBashTool` ([bash.ts#L51](https://github.com/earendil-works/pi/blob/88ed89dbab71bf2a5158102d9ac01a18f6df5f71/packages/agent/src/harness/tools/bash.ts#L51)) exposes it as an agent tool. So: RSS fetch, `docker exec`/`docker run` for crawl4ai, LLM calls (pi-ai providers) are all expressible as custom tools or plain async code around `agent.prompt()`.
- **Programmatic agent invocation: YES** — `prompt()`, `subscribe()` events, steering/follow-up queues, abort signals through the whole stack.

### Install & config
- Library: `npm install @earendil-works/pi-agent-core` (+ `@earendil-works/pi-ai` for model providers). CLI (only if you want the interactive `pi`): `npm install -g --ignore-scripts @earendil-works/pi-coding-agent`.
- **No config files needed for the library** — everything is constructor options + code. CLI config lives in `~/.pi/agent/` (settings.json); API keys via provider env vars or `AuthStorage`/`ModelRuntime` (coding-agent SDK); `getApiKey` callback for expiring/OAuth keys.
- Node requirement: **>= 22.19.0** (engines). Arch user note: system Node is fine (nodejs ≥ 22/24 in extra repo).

### Gotchas for Electron main process / headless Node service
1. **ESM-only.** `"type": "module"`, exports map has only `import` conditions. Electron main process must be ESM (Electron ≥28 supports ESM main) or use dynamic `import()`. No CJS build.
2. **Node version**: needs ≥22.19. Electron 43 (current Arch `electron43`, per previous research) ships **Node v24.17.0** — compatible (verified electronjs.org/blog/electron-43-0). Older Electron (<38-ish) may be too old.
3. **No native modules** in core deps → no electron-rebuild/ABI pain. (SQLite session backend is optional and in a separate package using `node:sqlite`.)
4. **Shutdown**: `Agent`/tools accept `AbortSignal`; `NodeExecutionEnv.exec` honors `abortSignal` and tracks child PIDs — Electron `before-quit` can `abort()` in-flight runs, kill child processes, and close session repos. `JsonlSessionRepository` gives file persistence; `InMemorySessionRepository` for stateless runs.
5. **Version churn**: 0.x with fast cadence (0.80→0.83 within weeks; created 2026-05-07). Pin exact versions; `legacy-node20` tag exists if you must run older Node 20.
6. **Alternative process isolation**: if you'd rather not embed, `@earendil-works/pi-server` + `@earendil-works/pi-client` provide an RPC mode (length-prefixed CBOR over unix socket/WebSocket; `PiClient` with exclusive/shared session leases) — spawn pi as a sidecar from Electron instead of in-process. Matches the earlier systemd-sidecar pattern in this notepad.
7. **API drift risk**: README (npm) vs repo `main` differ slightly (e.g. `getModel` vs `createModels`+`setProvider`); trust `main` at the pinned SHA above, and prefer the shipped `dist/*.d.ts` of the exact version you install.

### Key sources
- npm registry (verified): https://registry.npmjs.org/@earendil-works/pi-agent-core · https://registry.npmjs.org/@earendil-works/pi-coding-agent · https://registry.npmjs.org/pi-agent-core (placeholder)
- Repo: https://github.com/earendil-works/pi (snapshot SHA 88ed89dbab71bf2a5158102d9ac01a18f6df5f71, 2026-08-02)
- pi.dev (product site) · coding-agent SDK docs: https://github.com/earendil-works/pi/blob/main/packages/coding-agent/docs/sdk.md
- Electron 43 = Node v24.17.0: https://www.electronjs.org/blog/electron-43-0
