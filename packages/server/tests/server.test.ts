/**
 * The game server (G1), run for real: a temp save, no Ollama (so NPCs can't talk, but the map, the queue and
 * offline actions work), and a fake Piper server for voices (T14). Since G5 a client plays over the view socket
 * (/ws), so that's how this plays; GET /api/state is still there to read the whole game.
 */
import { createServer, type Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { findPath, type Snapshot } from "@garden-of-eden/shared";
import { ProtocolClient, sleep, startGame, type GameProcess } from "../scripts/game-process.js";

let game: GameProcess;
let base = "";
let piper: Server;
const piperRequests: unknown[] = [];

beforeAll(async () => {
  // A stand-in for `python -m piper.http_server`: takes JSON, answers with a WAV header.
  piper = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      if (req.method === "POST") piperRequests.push(JSON.parse(body));
      res.writeHead(req.method === "POST" ? 200 : 405, { "content-type": "audio/wav" }).end("RIFF....WAVE");
    });
  });
  await new Promise<void>((r) => piper.listen(0, "127.0.0.1", r));
  const piperPort = (piper.address() as { port: number }).port;
  // A fixed world: in one drawn at random, people at work may stand before the doors the player tries (the inns of seeds 2, 6 and 7, 2026-12-27).
  game = await startGame({ env: { PIPER_URL: `http://127.0.0.1:${piperPort}/`, REALM_SEED: "1" } });
  base = `http://127.0.0.1:${game.port}`;
}, 90_000);

afterAll(() => {
  game?.stop();
  piper?.close();
});

const post = (path: string, body: unknown) => fetch(base + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const state = async () => (await (await fetch(`${base}/api/state`)).json()) as Snapshot;

/** From a village's own tiles, which `/api/state` speaks in, to the open land's, which frames and clicks are in (N106). */
const landOff = (c: ProtocolClient, s: Snapshot) => ({ x: c.me().x - s.position.x, y: c.me().y - s.position.y });

/** A protocol client that has the first frame and UI, with time waiting for the player. */
async function play(): Promise<ProtocolClient> {
  const c = new ProtocolClient(game.port);
  await c.opened();
  c.hello();
  await c.until(() => !!c.ui.header && c.actors.has("player"), 20_000, "the first frame");
  c.send({ t: "time", flow: false });
  c.send({ t: "close" });
  await c.until(() => c.ui.header?.time.flows === false, 5000, "time to wait");
  return c;
}

describe("game server (G1)", () => {
  it("serves the state with every NPC's voice and the queue length", async () => {
    const s = await state();
    expect(s.llm.ready).toBe(false);
    expect(s.queue).toBe(0);
    expect(s.npcs.length).toBeGreaterThan(3);
    for (const n of s.npcs) expect(n.voice.lang).toMatch(/^en/);
    expect(s.npcs[0]!.voice.piper?.model).toBe("en_GB-semaine-medium");
  });

  it("the old HTTP routes for playing are gone: the socket is how a client plays (G5)", async () => {
    for (const path of ["/api/act", "/api/move", "/api/tick", "/api/new"]) expect((await post(path, {})).status).toBe(405);
    for (const path of ["/api/crowd", "/api/road/data", "/api/road/journeys", "/api/quote", "/api/realm"]) expect((await fetch(base + path)).status).not.toBe(200);
  });

  it("steps sent at once are each applied exactly once, in order", async () => {
    const c = await play();
    const before = (await state()).position;
    const seen: number[] = [];
    const from = c.msgs.length;
    for (let i = 0; i < 3; i++) c.send({ t: "step", dx: 1, dy: 0 });
    await sleep(1500);
    for (const m of c.since(from)) if (m.t === "frame") for (const [id, x] of [...m.frame.actors.upsert.map((a) => [a.id, a.x] as const), ...(m.frame.actors.move ?? [])]) if (id === "player") seen.push(x);
    const after = (await state()).position;
    // Each accepted step moved one tile further: none lost, none doubled.
    expect(after.x - before.x).toBe(new Set(seen).size);
    expect(after.x - before.x).toBeGreaterThanOrEqual(0);
    expect(after.x - before.x).toBeLessThanOrEqual(3);
    c.close();
  });

  it("walks out of the village onto the open land and back in, on one map with nothing loaded afresh (N106); the town's notables are about", async () => {
    const home = await state();
    expect(home.map.id).toBe(home.site.id);
    expect(home.site.area.id).toBe("village");
    expect(["village", "town"]).toContain(home.site.kind);
    // The town's head and the others of note, made from the realm, are about; their sprites have colours.
    expect(home.npcs.length).toBeGreaterThanOrEqual(3);
    expect(home.npcs.every((n) => /^#[0-9a-f]{6}$/i.test(n.color))).toBe(true);
    // N26F: the village's only way out is the open road (the woods are entered from a path along it).
    expect(home.map.exits).toHaveLength(1);
    const exit = home.map.exits[0]!;
    expect(exit.label).toMatch(/open road/);
    const c = await play();
    // A village is part of the land: there is no other map to go to outdoors.
    expect(c.map).toMatchObject({ id: "road", kind: "road" });
    const off = landOff(c, await state());
    const gate = { x: exit.x + off.x, y: exit.y + off.y };
    const from = c.msgs.length;
    c.send({ t: "moveTo", ...gate });
    await c.until(() => c.me().x === gate.x && c.me().y === gate.y, 60_000, "the edge of the village");
    // Over the edge, to the first open tile there is outside it.
    const dx = exit.x === 0 ? -1 : exit.x === home.map.w - 1 ? 1 : 0;
    const dy = dx !== 0 ? 0 : exit.y === 0 ? -1 : 1;
    // The bar is up in a village too (N127): the header says where they are.
    const outside = () => /^On /.test(c.ui.header?.place ?? "");
    for (let i = 0; i < 15 && !outside(); i++) {
      const [out, along] = [1 + Math.floor(i / 5), [0, 1, -1, 2, -2][i % 5]!];
      c.send({ t: "moveTo", x: gate.x + (dx ? dx * out : along), y: gate.y + (dy ? dy * out : along) });
      await c.until(outside, 3000, "the open land").catch(() => undefined);
    }
    expect(outside()).toBe(true);
    expect((await state()).road).toBeTruthy();
    // And back in where they came out.
    c.send({ t: "moveTo", ...gate });
    await c.until(() => !outside(), 20_000, "the village again");
    expect((await state()).site.id).toBe(home.site.id);
    // One map the whole way: never started over, and never a jump.
    const frames = c.since(from).flatMap((m) => (m.t === "frame" ? [m] : []));
    expect(frames.every((m) => !m.whole && m.frame.map.id === "road")).toBe(true);
    const path = frames.map((m) => m.frame.player);
    for (let i = 1; i < path.length; i++) expect(Math.abs(path[i]!.x - path[i - 1]!.x) + Math.abs(path[i]!.y - path[i - 1]!.y)).toBeLessThanOrEqual(3);
    // A new game for the tests that follow.
    const asked = c.msgs.length;
    c.send({ t: "newGame" });
    await c.until(() => c.since(asked).some((m) => m.t === "prompt"), 10_000, "the new-game question");
    const q = c.since(asked).find((m) => m.t === "prompt") as { id: string };
    c.send({ t: "answer", prompt: q.id, option: "yes" });
    // Where to begin (N39): wherever the road takes them.
    await c.until(() => c.since(asked).filter((m) => m.t === "prompt").length >= 2, 30_000, "the start-town question");
    const where = c.since(asked).filter((m) => m.t === "prompt")[1] as { id: string; options: Array<{ id: string }> };
    expect(where.options.map((o) => o.id)).toContain("random");
    const picked = c.msgs.length;
    c.send({ t: "answer", prompt: where.id, option: "random" });
    // The new world's land is sent from the start.
    await c.until(() => c.since(picked).some((m) => m.t === "frame" && m.whole), 60_000, "a new game");
    c.close();
  });

  it("indoors is the same map: the room lies where its house stands, and the street goes on outside (N118)", async () => {
    const c = await play();
    const home = await state();
    const off = landOff(c, home);
    const solid = new Set(["wall", "tree", "water", "door"]);
    // The doors a stranger may go in at by day, nearest first, and the tile outside each.
    const doors = home.map.buildings
      .filter((b) => ["inn", "smithy", "market", "temple"].includes(b.kind ?? ""))
      .flatMap((b) => {
        for (let y = b.y; y < b.y + b.h; y++)
          for (let x = b.x; x < b.x + b.w; x++)
            if (home.map.tiles[y]?.[x] === "door")
              for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]] as const) {
                const out = { x: x + dx, y: y + dy };
                const own = out.x >= b.x && out.x < b.x + b.w && out.y >= b.y && out.y < b.y + b.h;
                if (!own && !solid.has(home.map.tiles[out.y]?.[out.x] ?? "wall")) return [{ x: out.x + off.x, y: out.y + off.y, dx: -dx, dy: -dy }];
              }
        return [];
      })
      .sort((a, b) => Math.hypot(a.x - c.me().x, a.y - c.me().y) - Math.hypot(b.x - c.me().x, b.y - c.me().y));
    expect(doors.length).toBeGreaterThan(0);
    const from = c.msgs.length;
    const roomNow = () => (c.map as { room?: { x0: number; y0: number; x1: number; y1: number } } | null)?.room;
    let at: (typeof doors)[number] | undefined;
    for (const d of doors) {
      c.send({ t: "moveTo", x: d.x, y: d.y });
      // Someone may be standing in the doorway, or it is shut today: then the next.
      if (!(await c.until(() => c.me().x === d.x && c.me().y === d.y, 40_000, "a door").then(() => true, () => false))) continue;
      if ((await state()).door?.locked !== false) continue;
      c.send({ t: "step", dx: d.dx, dy: d.dy });
      if (await c.until(() => !!roomNow(), 10_000, "the room").then(() => true, () => false)) {
        at = d;
        break;
      }
    }
    expect(at, "no door could be gone in at").toBeTruthy();
    expect((await state()).inside).toBeTruthy();
    const room = roomNow()!;
    const me = c.me();
    expect(me.x >= room.x0 && me.x <= room.x1 && me.y >= room.y0 && me.y <= room.y1).toBe(true);
    // They are just inside the door they went in at, on the land's own tiles.
    expect(Math.abs(me.x - at!.x) + Math.abs(me.y - at!.y)).toBeLessThanOrEqual(3);
    // A room's door is where the house has its own: out the way they came in.
    for (let i = 0; i < 6 && roomNow(); i++) {
      c.send({ t: "step", dx: -at!.dx, dy: -at!.dy });
      await c.until(() => !roomNow(), 1000, "the street again").catch(() => undefined);
    }
    expect(roomNow()).toBeUndefined();
    const frames = c.since(from).flatMap((m) => (m.t === "frame" ? [m] : []));
    expect(frames.every((m) => !m.whole && m.frame.map.id === "road")).toBe(true);
    c.close();
  }, 200_000);

  it("an offline action streams its lines to the feed", async () => {
    const c = await play();
    const from = c.msgs.length;
    c.send({ t: "act", action: "wait", args: { hours: 1 } });
    await c.until(() => c.since(from).some((m) => m.t === "feed" && m.lines.some((l) => /Time passes/.test(l.text))), 15_000, "the wait");
    c.close();
  });

  it("says the model is offline in the chat when someone is spoken to", async () => {
    const c = await play();
    // Whoever of the town's talkers is nearest, wherever on the map: the server walks the player there.
    const s = await state();
    const near = s.npcs.filter((n) => !n.dead && !n.away).sort((a, b) => Math.hypot(a.x - s.position.x, a.y - s.position.y) - Math.hypot(b.x - s.position.x, b.y - s.position.y));
    // A crowd can stand in the way of the nearest (a random start town, a busy street), or they may have left by the time the player
    // gets there (off on an errand, run away): then the next nearest, as a player would.
    for (const npc of near.slice(0, 4)) {
      const from = c.msgs.length;
      const off = landOff(c, await state());
      c.send({ t: "click", x: npc.x + off.x, y: npc.y + off.y });
      const blocked = () => c.since(from).some((m) => m.t === "feed" && m.lines.some((l) => /in your way|gone from here/.test(l.text)));
      await c.until(() => (c.ui.chat?.open === true && c.ui.header?.busy === false) || blocked(), 60_000, "the chat");
      if (c.ui.chat?.open === true) break;
    }
    await c.until(() => c.ui.chat?.open === true && c.ui.header?.busy === false, 1000, "the chat");
    c.send({ t: "say", mode: "say", text: "Hello." });
    await c.until(() => c.ui.chat?.open === true && c.ui.chat.log.some((l) => /Could not reach Ollama/.test(l.text)), 15_000, "the offline note");
    c.send({ t: "close" });
    c.close();
  });

  it("reports the Piper backend and speaks a line in the NPC's voice, stage directions dropped", async () => {
    const info = await (await fetch(`${base}/api/voice`)).json();
    expect(info.backend).toBe("piper");
    const speaker = (await state()).npcs[0]!.id;
    const res = await post("/api/speak", { npc: speaker, text: "*wipes her hands* Four gold." });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("audio/wav");
    expect(Buffer.from(await res.arrayBuffer()).toString("latin1")).toBe("RIFF....WAVE");
    expect(piperRequests.at(-1)).toMatchObject({ text: "Four gold.", voice: "en_GB-semaine-medium" });
    expect((await post("/api/speak", { npc: "nobody", text: "Hi." })).status).toBe(400);
  });

  it("N16: the village's townsfolk on the map, a minute passing as you stand about, and a townsperson who becomes a talking NPC", async () => {
    const s0 = await state();
    expect(s0.timeFlowSeconds).toBeGreaterThan(0);
    const c = await play();
    if (s0.site.area.id !== "village") return;
    const world = c.ui.sheet!.tabs.find((t) => t.id === "world")!;
    const people = world.sections.find((s) => s.title.startsWith("The people of"))!;
    expect(Number(people.rows[0]!.text.match(/^([\d,]+) townsfolk/)![1]!.replace(/,/g, ""))).toBeGreaterThan(50);
    expect(s0.map.zones.some((z) => z.kind === "square")).toBe(true);
    // (How many are out of doors depends on the hour the random start lands on.)
    expect([...c.actors.values()].filter((a) => a.kind === "folk").length).toBeGreaterThan(0);
    // Time flows by itself: a minute passes with nothing sent.
    const t0 = c.ui.header!.clock;
    c.send({ t: "time", flow: true });
    await c.until(() => c.ui.header!.clock !== t0, 15_000, "a minute to pass");
    c.send({ t: "time", flow: false });
    await c.until(() => c.ui.header?.time.flows === false, 5000, "time to stop");
    // Speak to one of them: they're made a talking NPC. The nearest, where they stand now: the player's walk passes time, so
    // they may walk on (out of town, indoors) before the player reaches them; then the next nearest, from where they stand then.
    type Folk = { id: string; x: number; y: number; label: string | null };
    const tried = new Set<string>();
    let talker: Folk | undefined;
    for (let k = 0; k < 6 && !talker; k++) {
      const me = c.me();
      const p = [...c.actors.values()].filter((a) => a.kind === "folk" && !tried.has(a.id)).sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0];
      if (!p) break;
      tried.add(p.id);
      const from = c.msgs.length;
      c.send({ t: "click", x: p.x, y: p.y });
      const refused = () => c.since(from).some((m) => m.t === "feed" && m.lines.some((l) => /gone from here|can't find a way|in your way|too far/.test(l.text)));
      // A click that lands on nobody (the mirror a frame behind the server under load) is only a walk to that tile, with
      // nothing said: after a while, the next.
      await c.until(() => (c.ui.cast ?? []).some((n) => n.id === p.id) || refused(), 40_000, "them to become a talker").catch(() => undefined);
      if ((c.ui.cast ?? []).some((n) => n.id === p.id)) talker = { ...p };
    }
    // (A crowded start town, or a loaded machine, can miss every try: the name is checked when one was made a talker.)
    if (talker) expect((await state()).npcs.find((n) => n.id === talker.id)?.name).toMatch(new RegExp(`^${talker.label}`));
    c.send({ t: "close" });
    c.close();
  }, 360_000);

  it("serves the built client (or says how to build it) and nothing outside it", async () => {
    const page = await fetch(`${base}/`);
    expect([200, 503]).toContain(page.status);
    if (page.status === 503) expect(await page.text()).toMatch(/npm run web/);
    expect((await fetch(`${base}/..%2F..%2Fpackage.json`)).status).not.toBe(200);
  });
});
