import { config } from "../config.js";
import type { ChatRequest, ChatResult, GenerateRequest, LLMProvider, ToolCall } from "./provider.js";
import { failIfBad, jsonFromText, readSse } from "./sse.js";
import { parseToolText, TagFilter, toolsSystemPrompt, toolTurnsAsText } from "./toolPrompt.js";

type OpenAiMessage =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string; tool_calls?: Array<{ id: string; type: "function"; function: { name: string; arguments: string } }> }
  | { role: "tool"; tool_call_id: string; content: string };

/**
 * A running Hermes Agent (Nous Research) through its OpenAI-compatible API server, `POST /v1/chat/completions`.
 * Each request names the provider and model Hermes should run (config.hermes: Anthropic's Claude Haiku by default).
 * Works with any OpenAI-compatible server too (HERMES_URL, HERMES_PROVIDER="" and HERMES_TOOLS=native).
 */
export class HermesProvider implements LLMProvider {
  private readonly inFlight = new Set<AbortController>();
  /** The model Hermes said answered the last request (its `model` field), for checks. */
  lastModel = "";

  constructor(
    private readonly opts = config.hermes,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  private headers(): Record<string, string> {
    return { "Content-Type": "application/json", ...(this.opts.key ? { Authorization: `Bearer ${this.opts.key}` } : {}) };
  }

  private route(): Record<string, string> {
    return this.opts.provider ? { model: this.opts.model, provider: this.opts.provider } : { model: this.opts.model || "hermes-agent" };
  }

  /** Runs `use` on the response; abort() cancels it until `use` is done (the stream included). */
  private async post<T>(body: Record<string, unknown>, use: (res: Response) => Promise<T>): Promise<T> {
    const ctl = new AbortController();
    this.inFlight.add(ctl);
    try {
      const res = await this.fetchFn(`${this.opts.url}/v1/chat/completions`, { method: "POST", headers: this.headers(), body: JSON.stringify({ ...this.route(), ...body }), signal: ctl.signal });
      await failIfBad(res, `Hermes at ${this.opts.url}`);
      return await use(res);
    } finally {
      this.inFlight.delete(ctl);
    }
  }

  async chat(req: ChatRequest, onText?: (delta: string) => void): Promise<ChatResult> {
    const native = this.opts.tools === "native";
    const messages: OpenAiMessage[] = native
      ? [{ role: "system", content: req.system }, ...toOpenAi(req.messages)]
      : [{ role: "system", content: toolsSystemPrompt(req.system, req.tools) }, ...toolTurnsAsText(req.messages)];
    const started = Date.now();
    return this.post({
      messages,
      ...(native && req.tools?.length ? { tools: req.tools.map((t) => ({ type: "function", function: t })) } : {}),
      stream: true,
      stream_options: { include_usage: true },
      max_tokens: req.maxTokens ?? config.maxReplyTokens,
      temperature: config.temperature,
    }, (res) => this.readChat(res, native, started, onText));
  }

  private async readChat(res: Response, native: boolean, started: number, onText?: (delta: string) => void): Promise<ChatResult> {
    let raw = "";
    const filter = native ? null : new TagFilter();
    const partial: Array<{ name: string; args: string }> = [];
    let usage: { prompt_tokens?: number; completion_tokens?: number } | undefined;
    for await (const { data } of readSse(res.body!)) {
      if (data === "[DONE]") break;
      let chunk: { model?: string; choices?: Array<{ delta?: { content?: string | null; tool_calls?: Array<{ index?: number; function?: { name?: string; arguments?: string } }> } }>; usage?: typeof usage };
      try {
        chunk = JSON.parse(data);
      } catch {
        continue; // Hermes' own progress events
      }
      if (chunk.usage) usage = chunk.usage;
      if (chunk.model) this.lastModel = chunk.model;
      // Only `content` is the NPC's line: `reasoning_content` can talk about Hermes' own prompt and is never read.
      const delta = chunk.choices?.[0]?.delta;
      if (delta?.content) {
        raw += delta.content;
        const shown = filter ? filter.push(delta.content) : delta.content;
        if (shown) onText?.(shown);
      }
      for (const tc of delta?.tool_calls ?? []) {
        const i = tc.index ?? partial.length;
        partial[i] ??= { name: "", args: "" };
        if (tc.function?.name) partial[i].name += tc.function.name;
        if (tc.function?.arguments) partial[i].args += tc.function.arguments;
      }
    }
    const tail = filter?.end();
    if (tail) onText?.(tail);

    let text = raw;
    let toolCalls: ToolCall[] = [];
    if (native) {
      for (const p of partial) {
        if (!p?.name) continue;
        try {
          toolCalls.push({ name: p.name, arguments: p.args ? (JSON.parse(p.args) as Record<string, unknown>) : {} });
        } catch {
          // a call whose arguments don't parse is dropped, like any bad model output
        }
      }
    } else {
      ({ text, toolCalls } = parseToolText(raw));
    }
    return {
      text: text.trim(),
      toolCalls,
      stats: { inputTokens: usage?.prompt_tokens ?? 0, outputTokens: usage?.completion_tokens ?? 0, durationMs: Date.now() - started },
    };
  }

  /** Structured output: the schema goes in the prompt (Hermes doesn't promise `response_format`), and the JSON is cut out of the reply. */
  async generate(req: GenerateRequest): Promise<string> {
    const body = await this.post({
      messages: [
        { role: "system", content: `${req.system}\n\nAnswer with one JSON value only, no other words, matching this JSON Schema:\n${JSON.stringify(req.schema)}` },
        { role: "user", content: req.prompt },
      ],
      stream: false,
      max_tokens: req.maxTokens ?? 300,
      temperature: req.temperature ?? 0.3,
    }, (res) => res.json() as Promise<{ choices?: Array<{ message?: { content?: string | null } }> }>);
    return jsonFromText(body.choices?.[0]?.message?.content ?? "");
  }

  abort(): void {
    for (const c of this.inFlight) c.abort();
    this.inFlight.clear();
  }

  /** Checks Hermes is up and takes the key. */
  async warmUp(): Promise<void> {
    const res = await this.fetchFn(`${this.opts.url}/v1/models`, { headers: this.headers() });
    await failIfBad(res, `Hermes at ${this.opts.url}`);
  }
}

function toOpenAi(messages: ChatRequest["messages"]): OpenAiMessage[] {
  const out: OpenAiMessage[] = [];
  let n = 0;
  const pending: string[] = [];
  for (const m of messages) {
    if (m.role === "user") out.push({ role: "user", content: m.content });
    else if (m.role === "assistant") {
      const calls = (m.toolCalls ?? []).map((c) => {
        const id = `call_${++n}`;
        pending.push(id);
        return { id, type: "function" as const, function: { name: c.name, arguments: JSON.stringify(c.arguments) } };
      });
      out.push({ role: "assistant", content: m.content, ...(calls.length ? { tool_calls: calls } : {}) });
    } else out.push({ role: "tool", tool_call_id: pending.shift() ?? `call_${++n}`, content: m.content });
  }
  return out;
}
