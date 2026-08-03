import type { AppConfig } from "./config.js";

export interface LlmMessage { role: "system" | "user" | "assistant"; content: string; }
export class LlmError extends Error {}

export function extractJson(raw: string): unknown {
  const cleaned = raw.replace(/```(?:json)?/g, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1) throw new LlmError(`no JSON in response: ${raw.slice(0, 200)}`);
  return JSON.parse(cleaned.slice(start, end + 1));
}

interface ChatChoice { message?: { content?: string }; }
interface ChatResponse { choices?: ChatChoice[]; }

export function makeChat(llmCfg: AppConfig["llm"], apiKey: string) {
  async function chatComplete(messages: LlmMessage[]): Promise<string> {
    let retries = 0;
    while (true) {
      const res = await fetch(`${llmCfg.baseUrl}/chat/completions`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({ model: llmCfg.model, messages, max_tokens: llmCfg.maxTokens, chat_template_kwargs: { enable_thinking: false } }),
        signal: AbortSignal.timeout(120000),
      });
      if (res.ok) {
        const data = (await res.json()) as ChatResponse;
        return data.choices?.[0]?.message?.content ?? "";
      }
      if (res.status === 429 && retries < 3) {
        const after = Number(res.headers.get("retry-after") ?? "5");
        await new Promise((r) => setTimeout(r, (Number.isFinite(after) ? after : 5) * 1000));
        retries++;
        continue;
      }
      throw new LlmError(`chat ${res.status}: ${(await res.text()).slice(0, 300)}`);
    }
  }
  async function chatCompleteJson<T>(messages: LlmMessage[]): Promise<T> {
    return extractJson(await chatComplete(messages)) as T;
  }
  return { chatComplete, chatCompleteJson };
}