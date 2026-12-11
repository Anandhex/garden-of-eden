import { AsyncLocalStorage } from "node:async_hooks";
import type { WorldStore } from "../db.js";
import type { CallKind, ChatRequest, ChatResult, GenerateRequest, LLMProvider } from "../../llm/provider.js";

/**
 * The input journal (N23 step 2). A world is not a pure function of its seed: the player's inputs, the model's replies and real time
 * feed it from outside. Every one of them that changes state is appended here, in the order it was applied, so a played world can be
 * replayed exactly: the world as it was when the session began (`journal_start`, a whole `.mbworld` document), then the entries in order,
 * with the model replaced by what it said.
 *
 * Kinds:
 * - `act`, `step`, `tick`, `combat`, `advance`: the player's actions, a minute standing about, a combat turn timed out, the admin clock
 *   (each what the server's queue ran, in its order); `steer`: the admin steering an NPC, or running the master now (game/steer.ts);
 *   `tune`: a knob set from /admin's Tuning tab (N95 step 2, catalog/tuning.ts);
 *   `def`: a feeling or trait made, changed, retired or undone from /admin's Catalog tab (N95 step 4, game/invent/admin.ts);
 * - `model`: a reply to a call made while the player acted (talk, mostly), as the provider returned it;
 * - `bg`: a background job (a plan, a summary, the chronicle) that finished and applied its result, with the replies it got;
 *   `bg-drop`: one shed without running (its template words stand);
 * - `check`: the world hash after a game day turned over, so a replay knows where it went wrong.
 *
 * A model reply that was fetched and then thrown away (a background job aborted for the player) is never journaled: replies made inside a
 * background job are held by the job (`bgContext`) and written only with its `bg` entry when it finishes.
 */
export const INPUT_KINDS = ["act", "step", "tick", "combat", "advance", "steer", "tune", "def", "model", "bg", "bg-drop", "check"] as const;
export type InputKind = (typeof INPUT_KINDS)[number];

export interface InputEntry {
  seq: number;
  day: number;
  hour: number;
  minute: number;
  kind: InputKind;
  payload: unknown;
}

/**
 * A model reply as journaled: a chat's text and tool calls, a structured call's JSON text, or the call's failure (a caller that catches it
 * uses its template words, and that is an outcome too).
 */
export type ModelReply = { kind: CallKind; chat: Pick<ChatResult, "text" | "toolCalls"> } | { kind: CallKind; json: string } | { kind: CallKind; error: string };

/** The background job running now (its key, and the replies it has had): set by `BackgroundWork` around each job. */
export interface BgFrame {
  key: string;
  replies: ModelReply[];
  /** In a replay: the replies the job had when it was recorded, served in order. */
  replay?: ModelReply[];
}
export const bgContext = new AsyncLocalStorage<BgFrame>();

type Clock = () => { day: number; hour: number; minute?: number };

export class InputJournal {
  private nextSeq: number;

  constructor(
    private readonly store: Pick<WorldStore, "sql">,
    private readonly clock: Clock,
    /** Off (JOURNAL=off, a replay, a test): nothing is written. */
    public on = true,
  ) {
    this.nextSeq = Number((store.sql("SELECT COALESCE(MAX(seq), 0) AS n FROM inputs").get() as { n: number }).n) + 1;
  }

  /** A new session: the world as it is now (a gzipped `.mbworld`) is where its entries start. Older sessions' entries go. */
  begin(start: Uint8Array): void {
    if (!this.on) return;
    this.store.sql("DELETE FROM inputs").run();
    this.store.sql("DELETE FROM journal_start").run();
    const { day } = this.clock();
    this.store.sql("INSERT INTO journal_start (id, day, data) VALUES (1, ?, ?)").run(day, start);
    this.nextSeq = 1;
  }

  /** Append one input. A model reply made inside a background job waits with the job (see `bgContext`). */
  record(kind: InputKind, payload: unknown): void {
    if (!this.on) return;
    if (kind === "model") {
      const frame = bgContext.getStore();
      if (frame) return void frame.replies.push(payload as ModelReply);
    }
    const { day, hour, minute = 0 } = this.clock();
    this.store.sql("INSERT INTO inputs (seq, day, hour, minute, kind, payload) VALUES (?, ?, ?, ?, ?, ?)").run(this.nextSeq++, day, hour, minute, kind, JSON.stringify(payload ?? null));
  }

  get length(): number {
    return this.nextSeq - 1;
  }
}

/** The journal of a world's last session: where it started (gzipped `.mbworld`) and its entries in order, or null when it has none. */
export function journalOf(store: Pick<WorldStore, "sql">): { start: Uint8Array; startDay: number; inputs: InputEntry[] } | null {
  const s = store.sql("SELECT day, data FROM journal_start WHERE id = 1").get() as { day: number; data: Uint8Array } | undefined;
  if (!s) return null;
  const rows = store.sql("SELECT seq, day, hour, minute, kind, payload FROM inputs ORDER BY seq").all() as Array<{ seq: number; day: number; hour: number; minute: number; kind: InputKind; payload: string }>;
  return { start: s.data, startDay: s.day, inputs: rows.map((r) => ({ ...r, payload: JSON.parse(r.payload) as unknown })) };
}

/** A provider whose replies are journaled as they come back, failures too (an aborted background job's are dropped with the job). */
export class RecordingProvider implements LLMProvider {
  generate?: (req: GenerateRequest) => Promise<string>;

  constructor(
    private readonly inner: LLMProvider,
    private readonly journal: Pick<InputJournal, "record">,
  ) {
    if (inner.generate) {
      this.generate = async (req) => {
        let json: string;
        try {
          json = await inner.generate!(req);
        } catch (err) {
          journal.record("model", { kind: req.kind, error: (err as Error).message } satisfies ModelReply);
          throw err;
        }
        journal.record("model", { kind: req.kind, json } satisfies ModelReply);
        return json;
      };
    }
  }

  async chat(req: ChatRequest, onText?: (delta: string) => void): Promise<ChatResult> {
    let res: ChatResult;
    try {
      res = await this.inner.chat(req, onText);
    } catch (err) {
      this.journal.record("model", { kind: req.kind, error: (err as Error).message } satisfies ModelReply);
      throw err;
    }
    this.journal.record("model", { kind: req.kind, chat: { text: res.text, toolCalls: res.toolCalls } } satisfies ModelReply);
    return res;
  }

  abort(): void {
    this.inner.abort?.();
  }

  /** Warm-up and the like pass through. */
  warmUp(): Promise<void> {
    return (this.inner as { warmUp?: () => Promise<void> }).warmUp?.() ?? Promise.resolve();
  }
}

/** The replay went another way than the recording: a call the journal has no reply for, or the wrong kind of call. */
export class ReplayDiverged extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ReplayDiverged";
  }
}

/**
 * The model, replaced by the journal. Replies to calls made while the player acted are served in order, per call kind; a background job's
 * replies come with its `bg` entry (`bgContext`). A call with nothing recorded for it means the code or the world went another way.
 */
export class ReplayProvider implements LLMProvider {
  private readonly fg = new Map<CallKind, ModelReply[]>();
  /** Replies served, for the replay's report. */
  served = 0;
  /** The first divergence (the caller may have caught the error and used its template words: the replay must still stop). */
  diverged: string | null = null;

  constructor(entries: readonly InputEntry[]) {
    for (const e of entries) {
      if (e.kind !== "model") continue;
      const r = e.payload as ModelReply;
      const list = this.fg.get(r.kind) ?? [];
      list.push(r);
      this.fg.set(r.kind, list);
    }
  }

  generate = async (req: GenerateRequest): Promise<string> => {
    const r = this.next(req.kind);
    if ("error" in r) throw new Error(r.error);
    if (!("json" in r)) throw this.fail(`replay diverged: a structured ${req.kind} call, but the journal has a chat reply`);
    return r.json;
  };

  async chat(req: ChatRequest, onText?: (delta: string) => void): Promise<ChatResult> {
    const r = this.next(req.kind);
    if ("error" in r) throw new Error(r.error);
    if (!("chat" in r)) throw this.fail(`replay diverged: a ${req.kind} chat, but the journal has a structured reply`);
    if (r.chat.text) onText?.(r.chat.text);
    return { text: r.chat.text, toolCalls: r.chat.toolCalls ?? [] };
  }

  /** Replies not yet asked for (a finished replay should have none). */
  left(): number {
    let n = 0;
    for (const l of this.fg.values()) n += l.length;
    return n;
  }

  private fail(message: string): ReplayDiverged {
    this.diverged ??= message;
    return new ReplayDiverged(message);
  }

  private next(kind: CallKind): ModelReply {
    const frame = bgContext.getStore();
    const list = frame ? frame.replay : this.fg.get(kind);
    const r = list?.shift();
    const where = frame ? ` in background job ${frame.key}` : "";
    if (!r) throw this.fail(`replay diverged: a ${kind} call${where} that the journal has no reply for`);
    if (r.kind !== kind) throw this.fail(`replay diverged: a ${kind} call${where}, but the journal's next reply is for ${r.kind}`);
    this.served++;
    return r;
  }
}
