import { describe, expect, it } from "vitest";
import { AnthropicProvider } from "../src/llm/anthropic.js";
import { HermesProvider } from "../src/llm/hermes.js";
import { parseToolText, TagFilter, toolTurnsAsText } from "../src/llm/toolPrompt.js";

/** A fetch that answers every call with the given SSE events (or JSON), and keeps the requests. */
function fakeFetch(answer: { sse?: string[]; json?: unknown; status?: number }) {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const fn = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    if (answer.json !== undefined) return new Response(JSON.stringify(answer.json), { status: answer.status ?? 200 });
    // Split mid-event so the reader has to stitch chunks back together.
    const text = answer.sse!.map((d) => `data: ${d}\n\n`).join("");
    const enc = new TextEncoder();
    const body = new ReadableStream<Uint8Array>({
      start(c) {
        for (let i = 0; i < text.length; i += 7) c.enqueue(enc.encode(text.slice(i, i + 7)));
        c.close();
      },
    });
    return new Response(body, { status: answer.status ?? 200 });
  }) as unknown as typeof fetch;
  return { fn, calls, body: (i = 0) => JSON.parse(calls[i]!.init.body as string) as Record<string, unknown> };
}

const hermesOpts = { url: "http://hermes", key: "k", provider: "anthropic", model: "claude-haiku-5-5", tools: "prompt" as "prompt" | "native" };
const chunk = (content: string) => JSON.stringify({ choices: [{ delta: { content } }] });
const tools = [{ name: "change_mood", description: "Change mood", parameters: { type: "object", properties: { mood: { type: "string" } } } }];

describe("HermesProvider", () => {
  it("asks Hermes for Haiku on Anthropic, with the key, and streams the reply", async () => {
    const f = fakeFetch({ sse: [chunk("Well met, "), chunk("traveler."), JSON.stringify({ choices: [], usage: { prompt_tokens: 50, completion_tokens: 4 } }), "[DONE]"] });
    const deltas: string[] = [];
    const r = await new HermesProvider(hermesOpts, f.fn).chat({ kind: "talk", system: "You are Bram.", messages: [{ role: "user", content: "hi" }] }, (d) => deltas.push(d));
    expect(f.calls[0]!.url).toBe("http://hermes/v1/chat/completions");
    expect((f.calls[0]!.init.headers as Record<string, string>).Authorization).toBe("Bearer k");
    expect(f.body()).toMatchObject({ model: "claude-haiku-5-5", provider: "anthropic", stream: true });
    expect(deltas.join("")).toBe("Well met, traveler.");
    expect(r.text).toBe("Well met, traveler.");
    expect(r.stats).toMatchObject({ inputTokens: 50, outputTokens: 4 });
  });

  it("puts the game's tools in the prompt and reads <tool_call> tags, never showing them", async () => {
    const f = fakeFetch({ sse: [chunk("Get out! <tool"), chunk('_call>{"name": "change_mood", "arguments": {"mood": "angry"}}</tool_call>'), "[DONE]"] });
    const deltas: string[] = [];
    const r = await new HermesProvider(hermesOpts, f.fn).chat({ kind: "talk", system: "sys", messages: [{ role: "user", content: "x" }], tools }, (d) => deltas.push(d));
    const sent = f.body() as { messages: Array<{ content: string }>; tools?: unknown };
    expect(sent.tools).toBeUndefined();
    expect(sent.messages[0]!.content).toContain('"name":"change_mood"');
    expect(deltas.join("")).not.toContain("<");
    expect(r.text).toBe("Get out!");
    expect(r.toolCalls).toEqual([{ name: "change_mood", arguments: { mood: "angry" } }]);
  });

  it("native mode sends OpenAI tools and stitches streamed tool calls", async () => {
    const tc = (args: string, name?: string) => JSON.stringify({ choices: [{ delta: { tool_calls: [{ index: 0, function: { ...(name ? { name } : {}), arguments: args } }] } }] });
    const f = fakeFetch({ sse: [tc('{"mo', "change_mood"), tc('od":"sad"}'), "[DONE]"] });
    const r = await new HermesProvider({ ...hermesOpts, tools: "native" }, f.fn).chat({ kind: "talk", system: "sys", messages: [{ role: "user", content: "x" }], tools });
    expect((f.body().tools as unknown[]).length).toBe(1);
    expect(r.toolCalls).toEqual([{ name: "change_mood", arguments: { mood: "sad" } }]);
  });

  it("generate cuts the JSON out of the reply", async () => {
    const f = fakeFetch({ json: { choices: [{ message: { content: 'Here:\n```json\n{"a": 1}\n```' } }] } });
    expect(await new HermesProvider(hermesOpts, f.fn).generate({ kind: "plan", system: "s", prompt: "p", schema: { type: "object" } })).toBe('{"a": 1}');
  });

  it("says what went wrong when Hermes refuses", async () => {
    const f = fakeFetch({ json: { error: "bad key" }, status: 401 });
    await expect(new HermesProvider(hermesOpts, f.fn).warmUp()).rejects.toThrow(/401/);
  });
});

describe("AnthropicProvider", () => {
  const opts = { apiKey: "sk-test", model: "claude-haiku-5-5", baseUrl: "https://api.anthropic.test" };

  it("streams text and tool calls from the Messages API", async () => {
    const f = fakeFetch({
      sse: [
        JSON.stringify({ type: "message_start", message: { usage: { input_tokens: 40 } } }),
        JSON.stringify({ type: "content_block_start", index: 0, content_block: { type: "text", text: "" } }),
        JSON.stringify({ type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "Hmph." } }),
        JSON.stringify({ type: "content_block_start", index: 1, content_block: { type: "tool_use", id: "t", name: "change_mood", input: {} } }),
        JSON.stringify({ type: "content_block_delta", index: 1, delta: { type: "input_json_delta", partial_json: '{"mood":' } }),
        JSON.stringify({ type: "content_block_delta", index: 1, delta: { type: "input_json_delta", partial_json: '"wary"}' } }),
        JSON.stringify({ type: "message_delta", usage: { output_tokens: 12 } }),
      ],
    });
    const r = await new AnthropicProvider(opts, f.fn).chat({
      kind: "talk",
      system: "sys",
      messages: [
        { role: "user", content: "hi" },
        { role: "assistant", content: "", toolCalls: [{ name: "change_mood", arguments: { mood: "calm" } }] },
        { role: "tool", toolName: "change_mood", content: "ok" },
      ],
      tools,
    });
    expect((f.calls[0]!.init.headers as Record<string, string>)["x-api-key"]).toBe("sk-test");
    const sent = f.body() as { model: string; messages: Array<{ role: string; content: Array<{ type: string; tool_use_id?: string; id?: string }> }> };
    expect(sent.model).toBe("claude-haiku-5-5");
    expect(sent.messages.map((m) => m.role)).toEqual(["user", "assistant", "user"]);
    expect(sent.messages[2]!.content[0]!.tool_use_id).toBe(sent.messages[1]!.content[0]!.id);
    expect(r.text).toBe("Hmph.");
    expect(r.toolCalls).toEqual([{ name: "change_mood", arguments: { mood: "wary" } }]);
    expect(r.stats).toMatchObject({ inputTokens: 40, outputTokens: 12 });
  });

  it("generate forces one tool and returns its input as JSON", async () => {
    const f = fakeFetch({ json: { content: [{ type: "tool_use", input: { plan: "sleep" } }] } });
    expect(await new AnthropicProvider(opts, f.fn).generate({ kind: "plan", system: "s", prompt: "p", schema: { type: "object" } })).toBe('{"plan":"sleep"}');
    expect(f.body()).toMatchObject({ tool_choice: { type: "tool", name: "answer" } });
  });

  it("won't start without a key", async () => {
    await expect(new AnthropicProvider({ ...opts, apiKey: "" }).warmUp()).rejects.toThrow(/ANTHROPIC_API_KEY/);
  });
});

describe("tool calls as text", () => {
  it("drops tags that don't parse and keeps the words", () => {
    expect(parseToolText("Aye. <tool_call>not json</tool_call>")).toEqual({ text: "Aye.", toolCalls: [] });
  });
  it("holds back a partial tag until it is known", () => {
    const f = new TagFilter();
    expect(f.push("a <to")).toBe("a ");
    expect(f.push("day")).toBe("<today");
    expect(f.end()).toBe("");
  });
  it("writes earlier calls and results back as text, merging turns", () => {
    const out = toolTurnsAsText([
      { role: "user", content: "hi" },
      { role: "assistant", content: "", toolCalls: [{ name: "a", arguments: {} }] },
      { role: "tool", toolName: "a", content: "done" },
      { role: "user", content: "and?" },
    ]);
    expect(out.map((m) => m.role)).toEqual(["user", "assistant", "user"]);
    expect(out[2]!.content).toContain("<tool_response>");
    expect(out[2]!.content).toContain("and?");
  });
});
