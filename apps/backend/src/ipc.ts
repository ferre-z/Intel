import { createServer, type IncomingMessage, type ServerResponse } from "node:http";

export function json(o: unknown): string {
  return JSON.stringify(o);
}

export interface IpcHandlers {
  health: () => Promise<unknown>;
  sources: () => Promise<unknown>;
  addSource: (body: Record<string, unknown>) => Promise<unknown>;
  articles: (q: URLSearchParams) => Promise<unknown>;
  clusters: (q: URLSearchParams) => Promise<unknown>;
  briefs: (q: URLSearchParams) => Promise<unknown>;
  feed: () => Promise<unknown>;
  chat: (body: Record<string, unknown>) => Promise<unknown>;
  status: () => Promise<unknown>;
}

type Route = (h: IpcHandlers, req: IncomingMessage, body: Record<string, unknown>) => Promise<unknown>;

const ROUTES: Record<string, Route> = {
  "GET /health": (h) => h.health(),
  "GET /sources": (h) => h.sources(),
  "POST /sources": (h, _r, body) => h.addSource(body),
  "GET /articles": (h, r) => h.articles(new URL(r.url ?? "/", "http://localhost").searchParams),
  "GET /clusters": (h, r) => h.clusters(new URL(r.url ?? "/", "http://localhost").searchParams),
  "GET /briefs": (h, r) => h.briefs(new URL(r.url ?? "/", "http://localhost").searchParams),
  "GET /feed": (h) => h.feed(),
  "POST /chat": (h, _r, body) => h.chat(body),
  "GET /status": (h) => h.status(),
};

async function readBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const raw = await new Promise<string>((resolve) => {
    let acc = "";
    req.on("data", (c: Buffer) => {
      acc += c;
      if (acc.length > 1e6) req.destroy();
    });
    req.on("end", () => resolve(acc));
  });
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    return typeof parsed === "object" && parsed !== null ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export async function handleRequest(
  req: IncomingMessage,
  handlers: IpcHandlers,
): Promise<{ status: number; body: string }> {
  const key = `${req.method ?? "GET"} ${req.url?.split("?")[0] ?? "/"}`;
  const route = ROUTES[key];
  if (!route) return { status: 404, body: json({ ok: false, error: `no route ${key}` }) };
  const body = req.method === "POST" ? await readBody(req) : {};
  try {
    const data = await route(handlers, req, body);
    return { status: 200, body: json({ ok: true, data }) };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return { status: 500, body: json({ ok: false, error: message }) };
  }
}

export async function startIpc(
  port: number,
  handlers: IpcHandlers,
): Promise<{ close(): Promise<void>; baseUrl: string }> {
  const server = createServer((req, res) => {
    res.setHeader("content-type", "application/json");
    res.setHeader("access-control-allow-origin", "*");
    res.setHeader("access-control-allow-methods", "GET, POST, OPTIONS");
    res.setHeader("access-control-allow-headers", "content-type");
    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }
    handleRequest(req, handlers).then(({ status, body }) => {
      res.writeHead(status);
      res.end(body);
    });
  });
  await new Promise<void>((resolve) => server.listen(port, "127.0.0.1", resolve));
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}