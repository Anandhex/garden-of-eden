import { config } from "../config.js";
import type { ChatMessage, ChatRequest, ChatResult, GenerateRequest, LLMProvider, ToolCall } from "./provider.js";
import { failIfBad, readSse } from "./sse.js";

type Block =
  | { type: "text"; text: string }
  | { type: "tool_use"; id: string; name: string; input: Record<string, unknown> }
  | { type: "tool_result"; tool_use_id: string; content: string };
type AnthropicMessage = { role: "user" | "assistant"; content: Block[] };

/** Claude straight from the Anthropic Messages API (LLM_PROVIDER=anthropic), with ANTHROPIC_API_KEY. */
export class AnthropicProvider implements LLMProvider {
  private readonly inFlight = new Set<AbortController>();

  constructor(
    private readonly opts = config.anthropic,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  private async post<T>(body: Record<string, unknown>, use: (res: Response) => Promise<T>): Promise<T> {
    if (!this.opts.apiKey) throw new Error("ANTHROPIC_API_KEY is not set.");
    const ctl = new AbortController();
    this.inFlight.add(ctl);
    try {
      const res = await this.fetchFn(`${this.opts.baseUrl}/v1/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-api-key": this.opts.apiKey, "anthropic-version": "2023-06-01" },
        body: JSON.stringify({ model: this.opts.model, ...body }),
        signal: ctl.signal,
      });
      await failIfBad(res, "The Anthropic API");
      return await use(res);
    } finally {
      this.inFlight.delete(ctl);
    }
  }

  async chat(req: ChatRequest, onText?: (delta: string) => void): Promise<ChatResult> {
    const started = Date.now();
    return this.post(
      {
        system: req.system,
        messages: toAnthropic(req.messages),
        ...(req.tools?.length ? { tools: req.tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.parameters })) } : {}),
        max_tokens: req.maxTokens ?? config.maxReplyTokens,
        temperature: config.temperature,
        stream: true,
      },
      async (res) => {
        let text = "";
        let inputTokens = 0;
        let outputTokens = 0;
        const tools: Array<{ name: string; json: string } | undefined> = [];
        for await (const { data } of readSse(res.body!)) {
          let ev: {
            type?: string;
            index?: number;
            message?: { usage?: { input_tokens?: number } };
            content_block?: { type?: string; name?: string };
            delta?: { type?: string; text?: string; partial_json?: string };
            usage?: { output_tokens?: number };
            error?: { message?: string };
          };
          try {
            ev = JSON.parse(data);
          } catch {
            continue;
          }
          if (ev.type === "error") throw new Error(`The Anthropic API: ${ev.error?.message ?? "error"}`);
          if (ev.type === "message_start") inputTokens = ev.message?.usage?.input_tokens ?? 0;
          else if (ev.type === "content_block_start" && ev.content_block?.type === "tool_use") tools[ev.index ?? tools.length] = { name: ev.content_block.name ?? "", json: "" };
          else if (ev.type === "content_block_delta" && ev.delta?.type === "text_delta" && ev.delta.text) {
            text += ev.delta.text;
            onText?.(ev.delta.text);
          } else if (ev.type === "content_block_delta" && ev.delta?.type === "input_json_delta") {
            const t = tools[ev.index ?? -1];
            if (t) t.json += ev.delta.partial_json ?? "";
          } else if (ev.type === "message_delta") outputTokens = ev.usage?.output_tokens ?? outputTokens;
        }
        const toolCalls: ToolCall[] = [];
        for (const t of tools) {
          if (!t?.name) continue;
          try {
            toolCalls.push({ name: t.name, arguments: t.json ? (JSON.parse(t.json) as Record<string, unknown>) : {} });
          } catch {
            // dropped, like any bad model output
          }
        }
        return { text, toolCalls, stats: { inputTokens, outputTokens, durationMs: Date.now() - started } };
      },
    );
  }

  /** Structured output: Claude is made to call one tool whose input is the schema, and that input is the answer. */
  async generate(req: GenerateRequest): Promise<string> {
    const isObject = req.schema.type === "object";
    const schema = isObject ? req.schema : { type: "object", properties: { value: req.schema }, required: ["value"] };
    const body = await this.post(
      {
        system: req.system,
        messages: [{ role: "user", content: req.prompt }],
        tools: [{ name: "answer", description: "Give the answer.", input_schema: schema }],
        tool_choice: { type: "tool", name: "answer" },
        max_tokens: req.maxTokens ?? 300,
        temperature: req.temperature ?? 0.3,
      },
      (res) => res.json() as Promise<{ content?: Array<{ type: string; input?: Record<string, unknown> }> }>,
    );
    const input = body.content?.find((b) => b.type === "tool_use")?.input ?? {};
    return JSON.stringify(isObject ? input : input.value);
  }

  abort(): void {
    for (const c of this.inFlight) c.abort();
    this.inFlight.clear();
  }

  /** Nothing to load; only checks there is a key. */
  async warmUp(): Promise<void> {
    if (!this.opts.apiKey) throw new Error("ANTHROPIC_API_KEY is not set.");
  }
}

/** The game's turns as Anthropic messages: tool calls become tool_use blocks, their results tool_result blocks in the next user turn. */
function toAnthropic(messages: ChatMessage[]): AnthropicMessage[] {
  const out: AnthropicMessage[] = [];
  let n = 0;
  const pending: string[] = [];
  const add = (role: "user" | "assistant", blocks: Block[]) => {
    if (!blocks.length) return;
    const last = out[out.length - 1];
    if (last && last.role === role) last.content.push(...blocks);
    else out.push({ role, content: blocks });
  };
  for (const m of messages) {
    if (m.role === "user") add("user", [{ type: "text", text: m.content }]);
    else if (m.role === "assistant") {
      const blocks: Block[] = m.content ? [{ type: "text", text: m.content }] : [];
      for (const c of m.toolCalls ?? []) {
        const id = `toolu_${++n}`;
        pending.push(id);
        blocks.push({ type: "tool_use", id, name: c.name, input: c.arguments });
      }
      add("assistant", blocks.length ? blocks : [{ type: "text", text: "…" }]);
    } else add("user", [{ type: "tool_result", tool_use_id: pending.shift() ?? `toolu_${++n}`, content: m.content }]);
  }
  // The API wants the conversation to open with the user.
  if (out[0]?.role === "assistant") out.unshift({ role: "user", content: [{ type: "text", text: "(The conversation begins.)" }] });
  return out;
}
