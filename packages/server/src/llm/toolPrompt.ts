import type { ChatMessage, ToolCall, ToolDef } from "./provider.js";

/**
 * Tool calls written in the reply's text, for servers that don't hand tool calls back (Hermes Agent runs its own tools).
 * The tools are described in the system prompt; the model writes each call as
 * <tool_call>{"name": "...", "arguments": {...}}</tool_call>, the format Hermes models are trained on.
 */
export function toolsSystemPrompt(system: string, tools: ToolDef[] | undefined): string {
  if (!tools?.length) return system;
  const specs = tools.map((t) => JSON.stringify({ name: t.name, description: t.description, parameters: t.parameters })).join("\n");
  return `${system}

You may call these game functions:
<tools>
${specs}
</tools>
To call one, write it on its own line as <tool_call>{"name": "<function name>", "arguments": {...}}</tool_call>. Only these functions exist; never use any other tool. Speak your line as plain text outside the tags.`;
}

const TAG = /<tool_call>\s*([\s\S]*?)\s*<\/tool_call>/g;

/** Splits a reply into its spoken text and the tool calls written in it. Calls that don't parse are dropped. */
export function parseToolText(text: string): { text: string; toolCalls: ToolCall[] } {
  const toolCalls: ToolCall[] = [];
  for (const m of text.matchAll(TAG)) {
    try {
      const v = JSON.parse(m[1]!) as { name?: unknown; arguments?: unknown };
      if (typeof v.name !== "string") continue;
      const args = typeof v.arguments === "string" ? (JSON.parse(v.arguments) as unknown) : v.arguments;
      toolCalls.push({ name: v.name, arguments: args && typeof args === "object" ? (args as Record<string, unknown>) : {} });
    } catch {
      // not a call we can read
    }
  }
  return { text: text.replace(TAG, "").replace(/\n{3,}/g, "\n\n").trim(), toolCalls };
}

/** Writes earlier tool calls and their results back as plain text, for the same servers. */
export function toolTurnsAsText(messages: ChatMessage[]): Array<{ role: "user" | "assistant"; content: string }> {
  const out: Array<{ role: "user" | "assistant"; content: string }> = [];
  for (const m of messages) {
    let msg: { role: "user" | "assistant"; content: string };
    if (m.role === "tool") msg = { role: "user", content: `<tool_response>{"name": ${JSON.stringify(m.toolName)}, "content": ${JSON.stringify(m.content)}}</tool_response>` };
    else if (m.role === "assistant" && m.toolCalls?.length)
      msg = {
        role: "assistant",
        content: [m.content, ...m.toolCalls.map((c) => `<tool_call>${JSON.stringify({ name: c.name, arguments: c.arguments })}</tool_call>`)].filter(Boolean).join("\n"),
      };
    else msg = { role: m.role, content: m.content };
    // Two turns in a row from the same side are merged (several tool results after one call).
    const last = out[out.length - 1];
    if (last && last.role === msg.role) last.content += `\n${msg.content}`;
    else out.push(msg);
  }
  return out;
}

/**
 * Holds back text that may be the start of a <tool_call> tag while streaming, so tags never reach the player.
 * push() returns the text that is safe to show now; end() returns what is left once the reply is done.
 */
export class TagFilter {
  private pending = "";
  private inTag = false;

  push(delta: string): string {
    this.pending += delta;
    let shown = "";
    for (;;) {
      if (this.inTag) {
        const close = this.pending.indexOf("</tool_call>");
        if (close < 0) return shown;
        this.pending = this.pending.slice(close + "</tool_call>".length);
        this.inTag = false;
        continue;
      }
      const open = this.pending.indexOf("<tool_call>");
      if (open >= 0) {
        shown += this.pending.slice(0, open);
        this.pending = this.pending.slice(open + "<tool_call>".length);
        this.inTag = true;
        continue;
      }
      // Keep back a tail that could be the start of "<tool_call>".
      const lt = this.pending.lastIndexOf("<");
      if (lt >= 0 && "<tool_call>".startsWith(this.pending.slice(lt))) {
        shown += this.pending.slice(0, lt);
        this.pending = this.pending.slice(lt);
      } else {
        shown += this.pending;
        this.pending = "";
      }
      return shown;
    }
  }

  end(): string {
    const rest = this.inTag ? "" : this.pending;
    this.pending = "";
    return rest;
  }
}
