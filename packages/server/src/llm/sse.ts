/** Reads a server-sent-events body and yields each event's `data` (the text after "data:"), with its `event` name if any. */
export async function* readSse(body: ReadableStream<Uint8Array>): AsyncGenerator<{ event?: string; data: string }> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  let event: string | undefined;
  let data: string[] = [];
  const flush = function* () {
    if (data.length) yield { event, data: data.join("\n") };
    event = undefined;
    data = [];
  };
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    let nl: number;
    while ((nl = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, nl).replace(/\r$/, "");
      buf = buf.slice(nl + 1);
      if (line === "") yield* flush();
      else if (line.startsWith("data:")) data.push(line.slice(5).trimStart());
      else if (line.startsWith("event:")) event = line.slice(6).trim();
    }
  }
  if (buf.startsWith("data:")) data.push(buf.slice(5).trimStart());
  yield* flush();
}

/** Throws a readable error for a failed HTTP call to a model server. */
export async function failIfBad(res: Response, who: string): Promise<void> {
  if (res.ok) return;
  let detail = "";
  try {
    detail = (await res.text()).slice(0, 300);
  } catch {
    // no body
  }
  throw new Error(`${who} answered ${res.status} ${res.statusText}${detail ? `: ${detail}` : ""}`);
}

/** The JSON in a model's text reply: code fences and talk around it stripped. */
export function jsonFromText(text: string): string {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(text);
  const t = (fenced ? fenced[1]! : text).trim();
  const start = t.search(/[{[]/);
  if (start < 0) return t;
  const end = Math.max(t.lastIndexOf("}"), t.lastIndexOf("]"));
  return end > start ? t.slice(start, end + 1) : t.slice(start);
}
