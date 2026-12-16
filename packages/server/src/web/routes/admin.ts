import { setPins } from "../../game/people/pins.js";
import type { IncomingMessage, ServerResponse } from "node:http";
import { ADMIN_DEF_ACTIONS, ADMIN_STEER_ACTIONS, type AdminCardKind, type AdminDefRequest, type AdminEventQuery, type AdminSource, type AdminSteerRequest, type AdminTimeRequest, type AdminTuneRequest, type AdminTuning } from "@garden-of-eden/shared";
import { steeringView } from "../../admin/steering.js";
import { knobHistory, knobList, setTuning } from "../../catalog/tuning.js";
import { adminDef, catalogView } from "../../game/invent/admin.js";
import { card, crowdOf, pinned } from "../../admin/person.js";
import { choicesView } from "../../admin/choices.js";
import type { AdminContext } from "../../admin/context.js";
import { eventByRef, events } from "../../admin/events.js";
import { health } from "../../admin/health.js";
import { clockOf, overview } from "../../admin/overview.js";
import { playerView } from "../../admin/player.js";
import { gossipOverview, knowersOf } from "../../admin/gossip.js";
import { newsChainOf, roadsOf } from "../../admin/roads.js";
import { search } from "../../admin/search.js";
import { timeControl } from "../../admin/time.js";
import { config } from "../../config.js";
import { stories, storiesWith } from "../../game/stories/detect.js";
import { chainBack, chainForward } from "../../game/stories/graph.js";
import { livenessDays } from "../../game/stories/liveness.js";
import { dramaLog } from "../../game/stories/drama.js";
import { encodeMbWorld, exportWorld } from "../../store/exchange.js";
import { causeTree, chronicleCard, followedCard } from "../../admin/chronicle.js";
import { seedsView } from "../../admin/seeds.js";

/**
 * The admin view's routes (N17). `GET /api/admin/*` only: nothing there writes, and any
 * other method answers 405, except the time controls (`POST /api/admin/time`), which move
 * the clock exactly as the player waiting would, and steering (`POST /api/admin/steer`), which
 * pushes an NPC or runs the master now (game/steer.ts, game/master.ts). It shows the truth (spoilers) and will
 * grow powers, so it answers only to this machine unless ADMIN=on.
 */

export const ADMIN_PREFIX = "/api/admin/";

const LOCAL = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);

/** Is this request from this machine (or is ADMIN=on)? */
export function adminAllowed(req: Pick<IncomingMessage, "socket">): boolean {
  return config.admin || LOCAL.has(req.socket?.remoteAddress ?? "");
}

function send(res: ServerResponse, status: number, body: unknown): true {
  res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" });
  res.end(JSON.stringify(body));
  return true;
}

/**
 * 405, once the request's body is read: answering before it is read and closing can reset the connection under the client while it is
 * still sending (CI saw `fetch failed: ECONNRESET` on a POST to a read-only path).
 */
async function refuse(req: IncomingMessage, res: ServerResponse, body: unknown): Promise<true> {
  if (!req.readableEnded) await new Promise<void>((done) => req.on("end", done).on("error", () => done()).resume());
  return send(res, 405, body);
}

/** Refuse a request for the admin page from another machine. */
export function refuseAdmin(res: ServerResponse): true {
  return send(res, 403, { error: "The admin view is only for this machine. (ADMIN=on lifts that.)" });
}

const num = (v: string | null): number | undefined => (v !== null && v !== "" && Number.isFinite(Number(v)) ? Number(v) : undefined);
const SOURCES: AdminSource[] = ["game", "realm", "director"];
const KINDS: AdminCardKind[] = ["cast", "figure", "townsperson", "beast", "player", "place"];

function eventQuery(q: URLSearchParams): AdminEventQuery {
  const out: AdminEventQuery = {};
  for (const key of ["site", "faction", "person", "kind", "after"] as const) {
    const v = q.get(key);
    if (v) out[key] = v;
  }
  const source = q.get("source") as AdminSource | null;
  if (source && SOURCES.includes(source)) out.source = source;
  const min = num(q.get("minImportance"));
  if (min !== undefined) out.minImportance = min;
  const limit = num(q.get("limit"));
  if (limit !== undefined) out.limit = limit;
  return out;
}

async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 10_000) throw new Error("Request too large.");
  }
  try {
    return raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
  } catch {
    throw new Error("Invalid JSON.");
  }
}

/** Answer an `/api/admin/*` request. Returns false for anything else (the caller carries on). */
export async function handleAdmin(req: IncomingMessage, res: ServerResponse, ctx: AdminContext): Promise<boolean> {
  const url = new URL(req.url ?? "/", "http://x");
  if (!url.pathname.startsWith(ADMIN_PREFIX)) return false;
  if (!adminAllowed(req)) return refuseAdmin(res);
  const route = url.pathname.slice(ADMIN_PREFIX.length);
  const q = url.searchParams;

  if (route === "time") {
    if (req.method !== "POST") return refuse(req, res, { error: "Use POST for the time controls." });
    try {
      const body = await readJson(req);
      const action = String(body.action ?? "") as AdminTimeRequest["action"];
      return send(res, 200, await timeControl(ctx, { action, ...(body.days !== undefined ? { days: Number(body.days) } : {}) }));
    } catch (err) {
      return send(res, 400, { error: (err as Error).message });
    }
  }
  // Steering NPCs (game/steer.ts) and the master's morning on demand (game/master.ts).
  if (route === "steer") {
    if (req.method !== "POST") return refuse(req, res, { error: "Use POST to steer." });
    try {
      const body = (await readJson(req)) as unknown as AdminSteerRequest;
      if (!ADMIN_STEER_ACTIONS.includes(body.action)) return send(res, 400, { error: "Unknown steering action." });
      const r = ctx.steer ? await ctx.steer(body) : ctx.town().steer(body);
      return send(res, r.ok ? 200 : 400, r);
    } catch (err) {
      return send(res, 400, { error: (err as Error).message });
    }
  }
  // N95 step 2: set a knob (catalog/tuning.ts).
  if (route === "tune") {
    if (req.method !== "POST") return refuse(req, res, { error: "Use POST to set a knob." });
    try {
      const body = (await readJson(req)) as unknown as AdminTuneRequest;
      const value = body.value === null || body.value === undefined ? null : Number(body.value);
      const r = ctx.tune ? await ctx.tune({ key: String(body.key ?? ""), value, ...(body.why ? { why: String(body.why) } : {}) }) : setTuning({ key: String(body.key ?? ""), value, ...(body.why ? { why: String(body.why) } : {}) }, ctx.world().day, "admin");
      return send(res, r.ok ? 200 : 400, r);
    } catch (err) {
      return send(res, 400, { error: (err as Error).message });
    }
  }
  // N95 step 4: make, change, retire or undo a feeling or trait (game/invent/admin.ts).
  if (route === "def") {
    if (req.method !== "POST") return refuse(req, res, { error: "Use POST to change the catalog." });
    try {
      const body = (await readJson(req)) as unknown as AdminDefRequest;
      if (!ADMIN_DEF_ACTIONS.includes(body.action)) return send(res, 400, { error: "Unknown catalog action." });
      const r = ctx.def ? await ctx.def(body) : adminDef(body, ctx.world().day);
      return send(res, r.ok ? 200 : 400, r);
    } catch (err) {
      return send(res, 400, { error: (err as Error).message });
    }
  }
  if (req.method !== "GET") return refuse(req, res, { error: "The admin view is read-only: GET only (but the clock, steering, tuning and the catalog)." });

  switch (route) {
    case "overview":
      return send(res, 200, overview(ctx));
    case "clock":
      return send(res, 200, clockOf(ctx));
    // N104 A7: the yearly numbers of the last sim:years for each seed.
    case "seeds":
      return send(res, 200, seedsView());
    case "health":
      return send(res, 200, health(ctx));
    case "events":
      return send(res, 200, events(ctx, eventQuery(q)));
    case "event": {
      const e = eventByRef(ctx, q.get("ref") ?? "");
      return e ? send(res, 200, e) : send(res, 404, { error: "No such event." });
    }
    case "search": {
      const kind = q.get("kind") as AdminCardKind | null;
      return send(res, 200, search(ctx, q.get("q") ?? "", { ...(kind && KINDS.includes(kind) ? { kind } : {}), ...(q.get("site") ? { site: q.get("site")! } : {}) }));
    }
    case "card": {
      const c = card(ctx, q.get("ref") ?? "");
      return c ? send(res, 200, c) : send(res, 404, { error: "Nobody there." });
    }
    case "choices": {
      const ref = (q.get("ref") ?? "").replace(/^(town|cast):/, "");
      const v = choicesView(ctx, ref);
      if (!v) return send(res, 404, { error: "Nobody there." });
      // `say=1`: the last things they did that were not their day, in their own voice (a model call when it is wanted: `choice-reason`).
      return send(res, 200, q.get("say") ? { ...v, says: await ctx.town().sayWhy(ref) } : v);
    }
    case "pinned": {
      const refs = (q.get("refs") ?? "").split(",").filter(Boolean);
      // A pinned person's place is worked out in full each day (N17 rest): a viewing choice, not world state.
      setPins(refs);
      return send(res, 200, { ...pinned(ctx, refs), player: refs.includes("player") ? playerView(ctx) : null });
    }
    case "player":
      return send(res, 200, playerView(ctx));
    case "steering":
      return send(res, 200, steeringView(ctx));
    // N95 step 2: every knob with its value now, and one knob's history.
    case "tuning": {
      const key = q.get("key");
      return send(res, 200, { day: ctx.world().day, knobs: knobList(), ...(key ? { history: { key, changes: knobHistory(key) } } : {}) } satisfies AdminTuning);
    }
    // N95 step 4: the world's catalog, its own kinds first; a type's kinds; one kind with its history.
    case "catalog":
      return send(res, 200, catalogView(ctx.world().day, { type: q.get("type"), id: q.get("id") }));
    case "roads":
      return send(res, 200, roadsOf(ctx));
    case "gossip":
      return send(res, 200, gossipOverview(ctx));
    // N20: the best stories, how alive the last days were, the drama manager's nudges, and the whole chain behind (and after) an event.
    case "stories":
      return send(res, 200, ctx.store ? { stories: stories(ctx.store, 100), liveness: livenessDays(ctx.store, 30), drama: dramaLog(ctx.store, 50), dramaOn: config.drama } : { stories: [], liveness: [], drama: [], dramaOn: config.drama });
    // N23: the input journal (recording) or the replay of one: entries, checks, where it diverged, the world's hash now.
    case "journal":
      return send(res, 200, ctx.journal?.() ?? { mode: "off" });
    case "causes": {
      const ref = (q.get("ref") ?? "").replace(/^e:/, "");
      if (!ctx.store || !ref) return send(res, 404, { error: "No such event." });
      return send(res, 200, { ref, back: chainBack(ctx.store, ref), forward: chainForward(ctx.store, ref), stories: storiesWith(ctx.store, ref).map((x) => x.id) });
    }
    // N92: the chronicle with its filters (A1), the followed feed for the pinned refs (A8), an event's cause tree (A4).
    case "chronicle": {
      const f = { ...(q.get("kingdom") ? { kingdom: q.get("kingdom")! } : {}), ...(q.get("site") ? { site: q.get("site")! } : {}), ...(q.get("kind") ? { kind: q.get("kind")! } : {}) };
      const days = num(q.get("days"));
      const min = num(q.get("minImportance"));
      return send(res, 200, chronicleCard(ctx, { ...f, ...(days !== undefined ? { days } : {}), ...(min !== undefined ? { minImportance: min } : {}) }));
    }
    case "followed":
      return send(res, 200, followedCard(ctx, (q.get("refs") ?? "").split(",").filter(Boolean)));
    case "causetree": {
      const t = causeTree(ctx, q.get("ref") ?? "", Math.min(6, num(q.get("depth")) ?? 4));
      return t ? send(res, 200, t) : send(res, 404, { error: "No such event." });
    }
    case "knowers": {
      const k = knowersOf(ctx, q.get("ref") ?? "");
      return k ? send(res, 200, k) : send(res, 404, { error: "Nobody knows that." });
    }
    case "chain": {
      const c = newsChainOf(ctx, q.get("news") ?? "", q.get("site") ?? "");
      return c ? send(res, 200, c) : send(res, 404, { error: "No such news." });
    }
    case "export": {
      // The whole world as one file (N18): read-only, like every other GET here.
      if (!ctx.store) return send(res, 404, { error: "This world has no database to export." });
      const body = encodeMbWorld(exportWorld(ctx.world(), ctx.store));
      res.writeHead(200, { "content-type": "application/gzip", "content-length": body.length, "content-disposition": `attachment; filename="garden-of-eden-day${ctx.world().day}.mbworld"`, "cache-control": "no-store" });
      res.end(body);
      return true;
    }
    case "crowd": {
      const c = crowdOf(ctx, q.get("site") ?? "");
      return c ? send(res, 200, { ...c, clock: clockOf(ctx) }) : send(res, 404, { error: "No such place." });
    }
    default:
      return send(res, 404, { error: "Not an admin route." });
  }
}
