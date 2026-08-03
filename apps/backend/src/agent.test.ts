import { test } from "node:test";
import assert from "node:assert/strict";
import { buildSystemForBrief, extractFinalText } from "./agent.js";
import type { Message } from "@earendil-works/pi-ai";

test("buildSystemForBrief includes the sector name", () => {
  const sys = buildSystemForBrief("AI");
  assert.ok(sys.includes("AI"));
  assert.ok(sys.toLowerCase().includes("ranked"));
});

test("buildSystemForBrief includes ranking instruction", () => {
  const sys = buildSystemForBrief("Stocks");
  assert.ok(sys.toLowerCase().includes("rank"));
});

test("extractFinalText returns the last assistant text block", () => {
  const messages: Message[] = [
    { role: "user", content: "hello", timestamp: 1 },
    {
      role: "assistant",
      content: [{ type: "text", text: "first reply" }],
      api: "openai-completions",
      provider: "nvidia",
      model: "m",
      usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, totalTokens: 0, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } },
      stopReason: "stop",
      timestamp: 2,
    },
    { role: "user", content: "again", timestamp: 3 },
    {
      role: "assistant",
      content: [{ type: "text", text: "final reply" }],
      api: "openai-completions",
      provider: "nvidia",
      model: "m",
      usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, totalTokens: 0, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } },
      stopReason: "stop",
      timestamp: 4,
    },
  ];
  assert.equal(extractFinalText(messages), "final reply");
});

test("extractFinalText strips tool chatter and returns empty when no assistant text", () => {
  const messages: Message[] = [
    { role: "user", content: "hi", timestamp: 1 },
    {
      role: "assistant",
      content: [
        { type: "toolCall", id: "call_1", name: "add_source", arguments: { name: "x" } },
        { type: "text", text: "done" },
      ],
      api: "openai-completions",
      provider: "nvidia",
      model: "m",
      usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, totalTokens: 0, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } },
      stopReason: "stop",
      timestamp: 2,
    },
  ];
  assert.equal(extractFinalText(messages), "done");
  assert.equal(extractFinalText([{ role: "user", content: "only user", timestamp: 1 }]), "");
});
