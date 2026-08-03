import { test } from "node:test";
import assert from "node:assert";
import { extractJson, makeChat, LlmError } from "./llm.js";

test("extractJson strips code fences and picks first object", () => {
  const raw = "```json\n{\"sector\": \"AI\"}\n```";
  assert.deepStrictEqual(extractJson(raw), { sector: "AI" });
});

test("chatJson posts to baseUrl and returns parsed answer", async (t) => {
  const calls: Array<{ url: string; body: string; headers: Record<string, string> }> = [];
  t.mock.method(globalThis, "fetch", async (url: unknown, init: unknown) => {
    const u = String(url);
    const initObj = init as { body?: string; headers?: Record<string, string> };
    calls.push({ url: u, body: String(initObj?.body ?? ""), headers: initObj?.headers ?? {} });
    return new Response(JSON.stringify({ choices: [{ message: { content: "ok" } }] }), { status: 200 });
  });
  const { chatComplete } = makeChat({ model: "m", baseUrl: "https://llm.test/v1", maxTokens: 32768 }, "key-1");
  const out = await chatComplete([{ role: "user", content: "hi" }]);
  assert.strictEqual(out, "ok");
  assert.strictEqual(calls.length, 1);
  const first = calls[0];
  assert.ok(first, "one call");
  assert.ok(first.url.startsWith("https://llm.test/v1/chat/completions"), `url ${first.url}`);
  const body = JSON.parse(first.body);
  assert.strictEqual(body.model, "m");
  assert.strictEqual(body.max_tokens, 32768);
  assert.deepStrictEqual(body.chat_template_kwargs, { enable_thinking: false });
  assert.strictEqual(first.headers["authorization"], "Bearer key-1");
});

test("429 with retry-after retries then succeeds", async (t) => {
  let n = 0;
  t.mock.method(globalThis, "fetch", async () => {
    n++;
    if (n === 1) return new Response("slow down", { status: 429, headers: { "retry-after": "0" } });
    return new Response(JSON.stringify({ choices: [{ message: { content: "done" } }] }), { status: 200 });
  });
  const { chatComplete } = makeChat({ model: "m", baseUrl: "https://x/v1", maxTokens: 32768 }, "k");
  const out = await chatComplete([{ role: "user", content: "q" }]);
  assert.strictEqual(out, "done");
  assert.strictEqual(n, 2);
});

test("429 after 3 retries throws LlmError", async (t) => {
  t.mock.method(globalThis, "fetch", async () => new Response("rate limited", { status: 429, headers: { "retry-after": "0" } }));
  const { chatComplete } = makeChat({ model: "m", baseUrl: "https://x/v1", maxTokens: 32768 }, "k");
  await assert.rejects(chatComplete([{ role: "user", content: "q" }]), LlmError);
});

test("extractJson throws on non-json", () => {
  assert.throws(() => extractJson("no braces here"), LlmError);
});