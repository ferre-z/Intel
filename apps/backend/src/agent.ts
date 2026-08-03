import { Agent } from "@earendil-works/pi-agent-core";
import type { AgentMessage, StreamFn } from "@earendil-works/pi-agent-core";
import { createAssistantMessageEventStream } from "@earendil-works/pi-ai";
import type { AssistantMessage, Context, Message, Model, TextContent, ThinkingContent, ToolCall, Usage } from "@earendil-works/pi-ai";
import type { AppConfig } from "./config.js";
import type { LlmMessage } from "./llm.js";
import type { Store } from "./store.js";

/** Build the system prompt for the per-sector news brief agent. */
export function buildSystemForBrief(sector: string): string {
  return [
    `You are the news brief editor for the "${sector}" sector.`,
    "Given clustered stories from the last 24 hours, produce a ranked brief.",
    "For each cluster output: HEADLINE, a 2-3 sentence factual summary, and all source links.",
    "Rank by importance. No opinions, no speculation.",
  ].join(" ");
}

/**
 * Extract the final assistant text from an agent's message history.
 * Returns the joined text blocks of the last assistant message, or "" if none.
 */
export function extractFinalText(messages: AgentMessage[]): string {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (m?.role !== "assistant") continue;
    const parts: string[] = [];
    for (const block of (m as AssistantMessage).content) {
      if (block?.type === "text") parts.push((block as TextContent).text);
    }
    return parts.join("");
  }
  return "";
}

function contentToText(content: string | (TextContent | ImageContent)[]): string {
  if (typeof content === "string") return content;
  return content
    .filter((b): b is TextContent => b.type === "text")
    .map((b) => b.text)
    .join("");
}

/** Map a pi-ai Message history to the backend's LlmMessage[] for chatComplete. */
function toLlmMessages(context: Context): LlmMessage[] {
  const out: LlmMessage[] = [];
  if (context.systemPrompt) out.push({ role: "system", content: context.systemPrompt });
  for (const m of context.messages) {
    if (m.role === "user") out.push({ role: "user", content: contentToText(m.content) });
    else if (m.role === "assistant") {
      const text = (m.content as (TextContent | ThinkingContent | ToolCall)[])
        .filter((b): b is TextContent => b.type === "text")
        .map((b) => b.text)
        .join("");
      if (text) out.push({ role: "assistant", content: text });
    } else if (m.role === "toolResult") {
      out.push({ role: "user", content: contentToText(m.content) });
    }
  }
  return out;
}

function makeNvidiaModel(llmCfg: AppConfig["llm"]): Model<"openai-completions"> {
  return {
    id: llmCfg.model,
    name: llmCfg.model,
    api: "openai-completions",
    provider: "nvidia",
    baseUrl: llmCfg.baseUrl,
    reasoning: false,
    input: ["text"],
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    contextWindow: 1_000_000,
    maxTokens: llmCfg.maxTokens,
  };
}

const ZERO_USAGE: Usage = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, totalTokens: 0, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } };

/**
 * Build a streaming function that runs the backend's chatComplete (with 429
 * backoff) through the pi-ai event stream protocol the Agent loop consumes.
 */
function makeStreamFn(chatComplete: (messages: LlmMessage[]) => Promise<string>): StreamFn {
  return async (model, context) => {
    const stream = createAssistantMessageEventStream();
    void (async () => {
      try {
        const text = await chatComplete(toLlmMessages(context));
        const message: AssistantMessage = {
          role: "assistant",
          content: [{ type: "text", text }],
          api: "openai-completions",
          provider: "nvidia",
          model: model.id,
          usage: ZERO_USAGE,
          stopReason: "stop",
          timestamp: Date.now(),
        };
        stream.push({ type: "start", partial: message });
        stream.push({ type: "text_start", contentIndex: 0, partial: message });
        stream.push({ type: "text_end", contentIndex: 0, content: text, partial: message });
        stream.push({ type: "done", reason: "stop", message });
        stream.end();
      } catch (e) {
        const message: AssistantMessage = {
          role: "assistant",
          content: [],
          api: "openai-completions",
          provider: "nvidia",
          model: model.id,
          usage: ZERO_USAGE,
          stopReason: "error",
          errorMessage: e instanceof Error ? e.message : String(e),
          timestamp: Date.now(),
        };
        stream.push({ type: "error", reason: "error", error: message });
        stream.end();
      }
    })();
    return stream;
  };
}

export interface BriefAgent {
  /** Ask the agent to write a brief for the given system+user prompt; returns the assistant text. */
  prompt(system: string, user: string): Promise<string>;
}

/**
 * Create the news-brief agent backed by the pi-agent-core Agent and the
 * backend LLM client. Falls back to a plain chatComplete passthrough if no
 * API key is configured.
 */
export function createBriefAgent(llmCfg: AppConfig["llm"], apiKey: string, chatComplete: (messages: LlmMessage[]) => Promise<string>): BriefAgent {
  if (!apiKey) {
    return {
      prompt: async (system, user) => chatComplete([{ role: "system", content: system }, { role: "user", content: user }]),
    };
  }
  const agent = new Agent({
    initialState: {
      systemPrompt: "",
      model: makeNvidiaModel(llmCfg),
      thinkingLevel: "off",
      tools: [],
      messages: [],
    },
    streamFn: makeStreamFn(chatComplete),
    getApiKey: () => apiKey,
  });
  return {
    prompt: async (system, user) => {
      await agent.prompt(`[system]\n${system}\n\n[user]\n${user}`);
      return extractFinalText(agent.state.messages);
    },
  };
}

export interface ChatAgent {
  ask(message: string): Promise<{ reply: string }>;
}

/**
 * Create the chat agent (v1: free-form assistant over the embedded prompt;
 * source-add commands are still handled by the deterministic inline parser
 * in index.ts, which is more reliable than tool calling for one command).
 */
export function createChatAgentInstance(llmCfg: AppConfig["llm"], apiKey: string, chatComplete: (messages: LlmMessage[]) => Promise<string>): ChatAgent {
  const system = [
    "You are Intel News, an assistant for the user's personal news pipeline.",
    "You can help understand the feed, the briefs, and the sources.",
    "The user can also add sources with: add source <name> <url> [sector].",
    "Keep answers short and factual.",
  ].join(" ");
  if (!apiKey) {
    return {
      ask: async (message) => ({
        reply: await chatComplete([{ role: "system", content: system }, { role: "user", content: message }]),
      }),
    };
  }
  const agent = new Agent({
    initialState: {
      systemPrompt: system,
      model: makeNvidiaModel(llmCfg),
      thinkingLevel: "off",
      tools: [],
      messages: [],
    },
    streamFn: makeStreamFn(chatComplete),
    getApiKey: () => apiKey,
  });
  return {
    ask: async (message) => {
      await agent.prompt(message);
      return { reply: extractFinalText(agent.state.messages) };
    },
  };
}

// Imported solely for the ImageContent type in contentToText's signature.
type ImageContent = { type: "image"; data: string; mimeType?: string };
