/**
 * N23's input journal, end to end: a game played over the protocol (steps, a conversation with a stand-in model, a long wait, the
 * talkers' stories written in the background) journals every input; its export carries the journal; a second server replays it as an
 * observer, with no model at all, and ends on the very same world hash, matching every check on the way. Drop one input and the replay
 * says where it went wrong.
 */
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Snapshot } from "@garden-of-eden/shared";
import { fakeModel, ProtocolClient, sleep, startGame, type GameProcess } from "../scripts/game-process.js";
import { decodeMbWorld, prepareReplay, type MbWorld } from "../src/store/exchange.js";

interface Status {
  mode: string;
  entries: number;
  applied: number;
  checks: number;
  done: boolean;
  diverged: string | null;
  hash: string;
  day: number;
}

const LINE = "Good day to you, traveller.";
let model: Awaited<ReturnType<typeof fakeModel>>;
let game: GameProcess;
const others: GameProcess[] = [];
let doc: MbWorld;
let played: Status;

const status = async (g: GameProcess) => (await (await fetch(`http://127.0.0.1:${g.port}/api/admin/journal`)).json()) as Status;

/** Replay a document on a new server; wait until it has played everything. */
async function replayOf(d: MbWorld): Promise<{ g: GameProcess; s: Status }> {
  const r = prepareReplay(d, mkdtempSync(join(tmpdir(), "goe-replay-")));
  const g = await startGame({ env: { ...r.env, TIME_FLOW_SECONDS: "0", REALM_SEED: "1" } });
  others.push(g);
  let s = await status(g);
  for (let i = 0; i < 600 && !s.done; i++) {
    await sleep(200);
    s = await status(g);
  }
  return { g, s };
}

beforeAll(async () => {
  model = await fakeModel(LINE);
  game = await startGame({ env: { OLLAMA_HOST: model.url, TIME_FLOW_SECONDS: "0", REALM_SEED: "1" } });
  const c = new ProtocolClient(game.port);
  await c.opened();
  c.hello();
  await c.until(() => !!c.ui.header && c.actors.has("player"), 20_000, "the first frame");
  c.send({ t: "time", flow: false });
  c.send({ t: "close" });
  for (let i = 0; i < 2; i++) {
    const x = c.me().x;
    c.send({ t: "step", dx: 1, dy: 0 });
    await c.until(() => c.me().x !== x || c.msgs.at(-1)?.msg.t === "error", 5000, "a step");
  }
  // A conversation: the model's reply is an input like any other.
  const me = c.me();
  const snap = (await (await fetch(`http://127.0.0.1:${game.port}/api/state`)).json()) as Snapshot;
  // The state is in the village's own tiles, a click in the open land's (N106).
  const at = snap.position;
  const npc = snap.npcs.filter((n) => !n.dead && !n.away).sort((a, b) => Math.hypot(a.x - at.x, a.y - at.y) - Math.hypot(b.x - at.x, b.y - at.y))[0]!;
  c.send({ t: "click", x: npc.x + me.x - at.x, y: npc.y + me.y - at.y });
  await c.until(() => c.ui.chat?.open === true && c.ui.header?.busy === false, 60_000, "the chat to open");
  const said = c.msgs.length;
  c.send({ t: "say", mode: "say", text: "Hello there." });
  await c.until(() => c.since(said).some((m) => m.t === "speech" && m.done), 30_000, "the reply");
  await c.until(() => c.ui.header?.busy === false, 30_000, "the turn to end");
  c.send({ t: "close" });
  // A day passes: the journal writes the world's hash when the day turns.
  const waited = c.msgs.length;
  c.send({ t: "act", action: "wait", args: { hours: 24 } });
  await c.until(() => c.since(waited).some((m) => m.t === "ui" && m.ui.header?.busy === false) && c.ui.header?.busy === false, 120_000, "the wait");
  c.close();
  // Background work (the talkers' stories) settles: the journal stops growing.
  let last = -1;
  for (let i = 0; i < 50; i++) {
    played = await status(game);
    if (played.entries === last) break;
    last = played.entries;
    await sleep(500);
  }
  doc = decodeMbWorld(Buffer.from(await (await fetch(`http://127.0.0.1:${game.port}/api/admin/export`)).arrayBuffer()));
}, 300_000);

afterAll(() => {
  game?.stop();
  for (const g of others) g.stop();
  model?.close();
});

describe("N23: the input journal", () => {
  it("journals the steps, the act, the model's reply and the day's check, and the export carries it", () => {
    expect(played.mode).toBe("recording");
    const kinds = new Set(doc.journal!.inputs.map((e) => e.kind));
    for (const k of ["step", "act", "model", "check"]) expect(kinds).toContain(k);
    const talk = doc.journal!.inputs.find((e) => e.kind === "model" && (e.payload as { kind: string }).kind === "talk");
    expect((talk!.payload as { chat: { text: string } }).chat.text).toBe(LINE);
    expect(doc.journal!.inputs.map((e) => e.seq)).toEqual(doc.journal!.inputs.map((_, i) => i + 1));
  });

  it("a replay on another server, with no model, ends on the same world, matching every check", async () => {
    const { g, s } = await replayOf(doc);
    expect(s.diverged).toBeNull();
    expect(s.mode).toBe("replay");
    expect(s.applied).toBe(doc.journal!.inputs.length);
    expect(s.checks).toBeGreaterThanOrEqual(1);
    expect(s.day).toBe(played.day);
    expect(s.hash).toBe(played.hash);
    // An observer: a step is refused, and the world doesn't move.
    const c = new ProtocolClient(g.port);
    await c.opened();
    c.hello();
    await c.until(() => c.actors.has("player"), 20_000, "the first frame");
    c.send({ t: "step", dx: 1, dy: 0 });
    await sleep(1000);
    expect((await status(g)).hash).toBe(played.hash);
    c.close();
  }, 180_000);

  it("a journal missing the model's reply diverges, and says where", async () => {
    const inputs = doc.journal!.inputs;
    const reply = inputs.findIndex((e) => e.kind === "model" && (e.payload as { kind: string }).kind === "talk");
    const broken = { ...doc, journal: { ...doc.journal!, inputs: inputs.filter((_, i) => i !== reply) } };
    const { s } = await replayOf(broken);
    expect(s.diverged).toMatch(/replay diverged: a talk call that the journal has no reply for \(at seq \d+\)/);
  }, 180_000);
});
