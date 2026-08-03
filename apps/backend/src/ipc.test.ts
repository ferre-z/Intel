import { test } from "node:test";
import assert from "node:assert";
import { EventEmitter } from "node:events";
import { handleRequest, json, type IpcHandlers } from "./ipc.js";

function req(url: string, method = "GET"): { url: string; method: string } {
  return { url, method };
}

const handlers: IpcHandlers = {
  health: async () => ({ up: true }),
  sources: async () => [{ id: "s1" }],
  addSource: async (body) => ({ added: body.name ?? "unknown" }),
  articles: async (q) => [{ id: "a1", since: q.get("since") }],
  clusters: async (q) => [{ id: "c1", sector: q.get("sector") }],
  briefs: async (q) => [{ id: "b1", sector: q.get("sector") }],
  feed: async () => [{ id: "f1" }],
  chat: async (body) => ({ reply: body.message }),
  status: async () => ({ docker: "up" }),
  // not in the type but used via cast only in one test; omitted for type safety
};

test("json helper wraps payloads", () => {
  assert.strictEqual(json({ ok: true, data: 1 }), '{"ok":true,"data":1}');
});

test("handleRequest 404s unknown routes", async () => {
  const res = await handleRequest(req("/nope") as never, handlers);
  assert.strictEqual(res.status, 404);
  assert.ok(res.body.includes('"ok":false'));
});

test("handleRequest dispatches GET routes", async () => {
  const res = await handleRequest(req("/health") as never, handlers);
  assert.strictEqual(res.status, 200);
  assert.ok(res.body.includes('"ok":true'));
  const data = JSON.parse(res.body).data as { up: boolean };
  assert.strictEqual(data.up, true);
});

test("handleRequest passes query params to handlers", async () => {
  const res = await handleRequest(req("/clusters?sector=AI") as never, handlers);
  const data = JSON.parse(res.body).data as Array<{ sector: string | null }>;
  assert.strictEqual(data[0]?.sector, "AI");
});

test("handleRequest parses POST bodies", async () => {
  const base = new EventEmitter();
  const bodyReq = Object.assign(base, {
    method: "POST",
    url: "/chat",
  }) as unknown as import("node:http").IncomingMessage;
  const resPromise = handleRequest(bodyReq, handlers);
  const raw = JSON.stringify({ message: "hello" });
  bodyReq.emit("data", Buffer.from(raw));
  bodyReq.emit("end");
  const res = await resPromise;
  assert.strictEqual(res.status, 200);
  const data = JSON.parse(res.body).data as { reply: string };
  assert.strictEqual(data.reply, "hello");
});