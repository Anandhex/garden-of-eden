/**
 * The cast: which of the place's own people have a part in its scenes today. The scenes (`map.locale`, laid out by `layStage`) set the
 * stage; nobody is ever drawn who does not live here, so the listeners at a sermon, the guards at the gaol, the elders under the tree and
 * the hands at a building site are townsfolk from the roster, sent to their tile there for a few hours (shared crowd.ts `CrowdCast`).
 *
 * Whoever the world names is that very person (the elders of the council, a circle's regulars, a cloister's sisters, an order's knights,
 * the street children, the poor in the soup line). Bystanders are drawn by lot among those it would suit, the same ones all day. A part that
 * would put a name to a wrong (a thug, a swindler, one in the stocks) goes only to the one the world says did it, else to nobody.
 * Read-only: it peeks at the realm and changes nothing, and only the view uses it (the world's own hours never see it).
 */
import { seedOf, type CrowdCast, type CrowdDay, type CrowdMap, type Townsperson } from "@garden-of-eden/shared";
import type { Spot, Stage } from "@garden-of-eden/shared/view";
import { peekDevotion } from "../game/devotion/state.js";
import { peekJustice } from "../game/justice/state.js";
import { LEARN, peekLearning } from "../game/learning/state.js";
import { peekLife } from "../game/lifecourse/state.js";
import { peekMind } from "../game/mind/state.js";
import type { Realm } from "../game/realm/types.js";
import { peekStatecraft } from "../game/statecraft/state.js";
import type { Locale } from "./locale.js";

/** At most this share of the place has a part at once: the rest go about their day. */
const SHARE = 0.35;

type Facing = "n" | "e" | "s" | "w";
interface Part {
  hold?: string;
  mount?: boolean;
  lying?: boolean;
  facing?: Facing;
  /** People come to it and leave it in their own time, over this many minutes at either end (else a quarter of an hour or so). */
  loose?: number;
}
/** Where a scene is played: a spot of the stage, or a tile (a door). */
type Place = Spot | { x: number; y: number };
type Offsets = ReadonlyArray<readonly [number, number]>;

const H = 60;
const ring = (n: number, r: number): Offsets => Array.from({ length: n }, (_, k) => [Math.round(Math.cos((k / n) * Math.PI * 2) * r), Math.round(Math.sin((k / n) * Math.PI * 2) * r)] as const);
/** Rows of people before something, the front row `d` tiles south of it. */
const rows = (n: number, d = 1, wide = 4): Offsets => Array.from({ length: n }, (_, k) => [(k % wide) - Math.floor(Math.min(wide, n) / 2), d + Math.floor(k / wide)] as const);
/** A line of people one behind another, going south from the middle. */
const queue = (n: number, d = 1): Offsets => Array.from({ length: n }, (_, k) => [0, d + k] as const);

type Who = (p: Townsperson) => boolean;
const job = (...jobs: string[]): Who => (p) => jobs.includes(p.job);
const WHO = {
  guard: job("guard", "sellsword"),
  fighter: job("guard", "sellsword", "knight", "hunter", "adventurer"),
  priest: job("priest", "acolyte"),
  child: job("child"),
  elder: ((p) => p.age >= 55 && p.cls !== "slave") as Who,
  clerk: job("clerk", "scholar", "courtier"),
  labourer: job("labourer", "carpenter", "porter", "apprentice", "slave"),
  high: ((p) => ["noble", "royal", "gentry"].includes(p.cls) && p.job !== "child") as Who,
  servant: job("servant"),
  poor: ((p) => p.job === "beggar" || ((p.cls === "commoner" || p.cls === "serf") && p.job !== "child")) as Who,
  craft: ((p) => p.cls === "artisan" && p.job !== "child") as Who,
  youth: ((p) => p.age >= 15 && p.age <= 28 && p.job !== "slave") as Who,
  carter: job("porter", "merchant", "labourer"),
  fisher: job("fisher"),
  /** Anyone grown who can be spared: not those with a counter, a forge or a post to keep. */
  folk: ((p) => p.job !== "child" && !["guard", "innkeeper", "smith", "baker", "royal", "noble", "slave", "priest"].includes(p.job)) as Who,
};

export interface CastInput {
  realm: Realm;
  site: string;
  day: number;
  locale: Locale;
  stage: Stage;
  map: CrowdMap;
  people: readonly Townsperson[];
  /** Today's weather, light and orders. */
  today: Pick<CrowdDay, "weather" | "set" | "curfew" | "festival">;
}

const SOLID = new Set(["tree", "wall", "water", "door"]);

export function castOf(c: CastInput): CrowdCast[] {
  const { realm, site, day, locale: L, stage, map, people } = c;
  if (people.length === 0) return [];
  const out: CrowdCast[] = [];
  const used = new Set<string>();
  const tiles = new Set<string>();
  const byId = new Map(people.map((p) => [p.id, p]));
  const cap = Math.max(4, Math.floor(people.length * SHARE));
  const storm = c.today.weather === "storm";
  const dusk = c.today.curfew ? Math.min(c.today.set ?? 19 * H, 20 * H) : 24 * H;

  const middle = (at: Place): [number, number] => ("w" in at ? [at.x + (at.w >> 1), at.y + (at.h >> 1)] : [at.x, at.y]);
  const open = (x: number, y: number) => {
    const t = map.tiles[y]?.[x];
    return t !== undefined && !SOLID.has(t) && !tiles.has(`${x},${y}`);
  };
  /** The free tile nearest one (within three), or null. */
  const near = (x: number, y: number): { x: number; y: number } | null => {
    for (let r = 0; r <= 3; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === r && open(x + dx, y + dy)) return { x: x + dx, y: y + dy };
    return null;
  };
  /** People for a part, by lot: the same ones all day. Those who are out at the fields, the mine or the woods only when nobody else will do. */
  const draw = (who: Who, n: number, salt: string): Townsperson[] => {
    const room = Math.min(n, cap - used.size);
    if (room <= 0) return [];
    return people
      .filter((p) => !used.has(p.id) && who(p))
      .map((p) => ({ p, k: seedOf(`cast|${salt}|${day}|${p.id}`) >>> 0 }))
      .sort((a, b) => Number(a.p.work.startsWith("out:")) - Number(b.p.work.startsWith("out:")) || a.k - b.k || (a.p.id < b.p.id ? -1 : 1))
      .slice(0, room)
      .map((x) => x.p);
  };
  const named = (ids: readonly string[] | undefined): Townsperson[] => (ids ?? []).map((id) => byId.get(id)).filter((p): p is Townsperson => !!p && !used.has(p.id));
  const unit = (...key: Array<string | number>) => (seedOf(`hours|${realm.seed}|${site}|${day}|${key.join("|")}`) >>> 0) / 4294967296;
  /**
   * Nothing here happens at the same hour every day (N122). A thing done once (a quarrel at a door, a tryst, news cried) comes at a time of
   * its own between two hours, for so long; what goes on all day begins and ends a little earlier or later (`set`, by its ground and day).
   */
  const some = (what: string, lo: number, hi: number, long: number): [number, number] => {
    const from = Math.round(lo * H + unit("some", what) * Math.max(0, (hi - lo) * H - long));
    return [from, from + long];
  };
  /** Set people in a scene: each at an offset from its middle, from about one hour to another, each coming and going in their own time. */
  const set = (who: readonly Townsperson[], at: Place | null | undefined, offs: Offsets, from: number, to: number, doing: string, part: Part | ((k: number) => Part) = {}): void => {
    if (!at || storm) return;
    const [mx, my] = middle(at);
    // The same for everyone at that ground, so a preacher and their crowd keep together.
    const early = Math.round((unit("shift", mx, my) - 0.5) * Math.min(50, (to - from) * 0.3));
    from += early;
    to += Math.round((unit("late", mx, my) - 0.5) * Math.min(50, (to - from) * 0.3));
    const end = Math.min(to, dusk);
    if (end - from < 30) return;
    who.forEach((p, k) => {
      const o = offs[k % Math.max(1, offs.length)] ?? [0, 0];
      const t = near(mx + o[0], my + o[1]);
      if (!t || used.has(p.id)) return;
      used.add(p.id);
      tiles.add(`${t.x},${t.y}`);
      const { loose = 15, ...as } = typeof part === "function" ? part(k) : part;
      const own = Math.min(loose, (end - from) * 0.3);
      out.push({ id: p.id, x: t.x, y: t.y, via: [mx, my], from: Math.round(from + unit("comes", p.id) * own), to: Math.round(end - unit("goes", p.id) * own), doing, ...as });
    });
  };
  const S = stage.spots;
  /** The step before a building's door, by its id. */
  const door = (id: number | undefined): { x: number; y: number } | null => (id !== undefined ? (map.buildings[id]?.front ?? null) : null);
  const kindDoor = (...kinds: string[]) => {
    for (const k of kinds) {
      const b = map.buildings.find((x) => x.kind === k && x.front);
      if (b) return b.front!;
    }
    return null;
  };
  const household = (id: number, n: number) => people.filter((p) => p.home === id && !used.has(p.id)).slice(0, n);

  // ---------- first those the world names ----------
  const life = peekLife(realm)?.places[site];
  const lc = L.lifecourse;
  if (lc?.council) set(named(life?.council), S.council, ring(Math.max(3, lc.council), 1), 10 * H, 12 * H + 30, "sitting on the elders' council");
  if (lc?.almshouse) set(named(life?.poor.map((p) => p.id)).slice(0, 8), kindDoor("temple"), queue(8), 11 * H, 13 * H, "waiting for the soup", { hold: "bowl", facing: "n" });
  if (lc?.street) set(named(life?.street), S.stalls ?? S.street, ring(6, 2), 8 * H, 18 * H, "begging about the market");
  for (const w of life?.watching ?? []) if (w.home !== null && lc?.benches.includes(w.home)) set(named([w.id]), door(w.home), [[1, 0]], 9 * H, 16 * H, "watching the young ones at the old work", { facing: "s" });

  const mind = peekMind(realm);
  for (const x of mind?.places[site]?.circles ?? []) {
    const ids = named(x.ids);
    if (x.kind === "regulars") set(ids, S.regulars, ring(5, 1), 17 * H, 21 * H, "with the usual company at the inn", { hold: "mug" });
    else if (x.kind === "well") set(ids, S.well, ring(5, 1), 7 * H, 9 * H, "talking at the well", { hold: "bucket" });
    else if (x.kind === "bench") set(ids, S.bench, [[-1, 1], [0, 1], [1, 1]], 13 * H, 17 * H, "on the old men's bench", { facing: "s" });
    else set(ids, S.speech, ring(5, 1), 18 * H, 21 * H, "at the youths' corner");
  }
  for (const l of Object.values(mind?.lovers ?? {}).slice(0, 3)) {
    const two = named([l.a, l.b]);
    if (two.length === 2) set(two, S.orchard0 ?? S.scrub, [[0, 0], [1, 0]], ...some(`lovers${l.a}`, 20.5, 24, 100), "meeting in secret", (k) => ({ facing: k === 0 ? "e" : "w" }));
  }
  if (L.mind?.quarrel) L.mind.quarrel.homes.forEach((h, k) => set(household(h, 1), door(L.mind!.quarrel!.homes[0]), [[k === 0 ? 1 : 3, 0]], ...some("quarrel", 6.5, 20, 90), `quarrelling with a neighbour over ${L.mind!.quarrel!.what}`, { facing: k === 0 ? "e" : "w" }));

  const dev = peekDevotion(realm);
  const D = L.devotion;
  if (D?.house) set(named(dev?.houses[site]?.members), S.house, [[-1, 2], [0, 3], [1, 2], [-2, 3], [2, 3], [0, 4], [1, 4], [-1, 4]], 8 * H, 16 * H, `at work in the field of ${D.house.name}`, { hold: "hoe" });
  if (D?.preacher) {
    const pr = Object.values(dev?.preachers ?? {}).find((x) => !x.fate && x.at === site);
    set(named(pr ? [pr.id] : []), S.preacher, [[0, -1]], 10 * H, 13 * H, "preaching to the crowd", { facing: "s", hold: "scroll" });
    set(named(pr?.followers), S.preacher, rows(4, 1), 10 * H, 13 * H, "following the preacher", { facing: "n" });
    set(draw(WHO.folk, Math.min(10, D.preacher.crowd), "preacher"), S.preacher, rows(12, 1, 5), 10 * H, 13 * H, `listening to ${D.preacher.name}`, { facing: "n" });
  }
  if (D?.knights) for (const o of Object.values(dev?.orders ?? {})) set(named(o.knights), S.knights, [[-2, 0], [0, 0], [2, 0], [-1, 1], [1, 1], [0, -1]], 7 * H, 18 * H, `riding out with ${o.name}`, (k) => ({ mount: true, ...(k === 0 ? { hold: "banner" } : { hold: "lance" }) }));

  const jus = peekJustice(realm);
  const J = L.justice;
  if (J?.watch?.pocketing && jus?.places[site]?.captain) set(named([jus.places[site]!.captain!.id]), S.counting ?? S.board, [[1, 0]], ...some("pocketing", 8, 20, 110), "taking a purse with a turned back", { hold: "purse", facing: "n" });
  if (J?.swindler) {
    const sw = Object.values(jus?.swindlers ?? {}).find((x) => !x.fate && (x as { at?: string }).at === site);
    set(named(sw ? [sw.id] : []), S.swindler, [[0, 1]], 9 * H, 16 * H, "crying up wonders from the cart", { facing: "s", hold: "bottle" });
    set(draw(WHO.folk, Math.min(8, J.swindler.crowd), "swindler"), S.swindler, rows(8, 2), 11 * H, 14 * H, "watching the painted cart", { facing: "n" });
  }

  const st = peekStatecraft(realm);
  const C = L.statecraft;
  if (C?.wards) set(named(Object.values(st?.wards ?? {}).filter((w) => w.host === site && w.status !== "home").map((w) => w.id)), S.reception, [[-1, 0], [1, 0], [0, 1]], 10 * H, 15 * H, "a ward at a court far from home");
  if (C?.knights) set(named(Object.values(st?.knights ?? {}).filter((k) => k.ended === undefined).map((k) => k.id)), S.tourney, [[-2, 1], [0, 1], [2, 1]], 9 * H, 16 * H, "riding at the ring", { mount: true, hold: "lance" });
  if (C?.likeness) {
    const lk = st?.places[site]?.likeness;
    set(named(lk ? [lk.child, ...(lk.owned ? [lk.father] : [])] : []), S.reception, [[0, 1], [1, 1]], ...some("likeness", 9, 19, 3 * H), "by the high house");
  }
  if (C?.speech) {
    const who = st?.places[site]?.speech?.who;
    set(named(who ? [who] : []), S.speech, [[0, -1]], ...some("speech", 9, 18, 2 * H), "speaking for votes", { facing: "s" });
    set(draw(WHO.folk, Math.min(9, C.speech.crowd), "speech"), S.speech, rows(9, 1), ...some("speech", 9, 18, 2 * H), `hearing ${C.speech.name} speak`, { facing: "n" });
  }

  const le = peekLearning(realm)?.places[site];
  const E = L.learning;
  if (E?.school) {
    set(named(le?.school?.master ? [le.school.master] : []), S.school, [[-2, 0]], 8 * H, 12 * H, "teaching the letters", { facing: "e", hold: "book" });
    set(draw((p) => WHO.child(p) && p.age >= LEARN.schoolAge() && p.age < LEARN.schoolEnd(), Math.min(8, E.school.pupils), "school"), S.school, [[0, -1], [0, 0], [0, 1], [1, -1], [1, 0], [1, 1], [2, 0], [2, 1]], 8 * H, 12 * H, "at school", { facing: "w" });
  }
  if (E?.healer) {
    const at = le?.healer ? byId.get(le.healer.id) : undefined;
    const d = at ? door(at.home) : null;
    if (at) set([at], d, [[0, 0]], 8 * H, 12 * H, "seeing to the sick", { hold: "bottle", facing: "s" });
    if (d) set(draw(WHO.poor, Math.min(6, E.healer.queue), "healer"), d, queue(6), 8 * H, 12 * H, "waiting for the healer", { facing: "n" });
  }
  if (E?.mapmaker) set(named(le?.mapmaker ? [le.mapmaker.id] : []), S.mapmaker, [[0, -1]], 9 * H, 16 * H, "selling maps", { facing: "s", hold: "scroll" });

  // ---------- the watch, and whoever must be there ----------
  if (J?.gaol) set(draw(WHO.guard, 1, "gaol"), S.gaol, [[-1, 2]], 6 * H, 20 * H, "guarding the gaol", { hold: "spear", facing: "s" });
  for (const h of J?.gaol?.grate ?? []) set(household(h, 1), S.gaol, [[1, 2], [2, 2], [0, 2]], 11 * H, 13 * H, "at the gaol's grate with a basket", { hold: "basket", facing: "n" });
  if (L.trade?.watch || L.trade?.riot) set(draw(WHO.guard, 2, "market"), S.goods, [[-2, 0], [2, 0]], 8 * H, 18 * H, "keeping an eye on the market", { hold: "spear", facing: "s" });
  if (L.help?.call) set(draw(WHO.fighter, Math.min(8, Math.max(3, L.help.call.fighters)), "muster"), S.muster, rows(8, 0), 8 * H, 17 * H, `mustering against ${L.help.call.against}`, (k) => ({ hold: k === 0 ? "banner" : "spear", facing: "n" }));
  if (L.help?.asking) set(draw(WHO.poor, Math.min(5, L.help.asking), "asking"), kindDoor("hall", "manor"), [[0, 1], [1, 1], [-1, 1], [0, 2], [1, 2]], 9 * H, 12 * H, "waiting to ask for help", { facing: "n" });
  if (C?.gang) {
    set(draw((p) => p.cls === "slave" || p.cls === "serf", Math.min(6, C.gang), "gang"), S.gang, [[-3, 0], [-2, 0], [-1, 0], [0, 0], [1, 0], [2, 0]], 7 * H, 18 * H, "at work in the gang", { hold: "pick" });
    set(draw(WHO.guard, 1, "gang"), S.gang, [[3, 1]], 7 * H, 18 * H, "guarding the gang", { hold: "spear", facing: "w" });
  }
  if (J?.road?.patrol) set(draw(WHO.guard, 2, "patrol"), S.patrol, [[-1, 0], [1, 0]], ...some("patrol", 6.5, 18, 3 * H), "riding out on patrol", { mount: true, hold: "spear" });
  if ((L.built?.roads ?? []).some((r) => r.toll)) set(draw(WHO.guard, 1, "toll"), S.waiting, [[0, 0]], 7 * H, 19 * H, "taking the toll", { hold: "ledger" });
  if (C?.siege || C?.barred) set(draw(WHO.guard, 2, "gate"), S.waiting, [[-1, 0], [1, 0]], 6 * H, 20 * H, "holding the shut gate", { hold: "spear", facing: "w" });

  // ---------- land, money and class ----------
  const A = L.estates;
  for (const [k, id] of (A?.rent ?? []).slice(0, 2).entries()) set(draw(WHO.clerk, 1, `rent${id}`), door(id), [[0, 1]], ...some(`rent${k}`, 8.5, 18, 55), "collecting the rent", { hold: "ledger", facing: "n" });
  for (const id of (A?.tax ?? []).slice(0, 1)) {
    set(draw(WHO.clerk, 1, "tax"), door(id), [[0, 1]], ...some("tax", 8.5, 17.5, 2 * H), "collecting the tax", { hold: "ledger", facing: "n" });
    set(draw(WHO.guard, 2, "tax"), door(id), [[-1, 2], [1, 2]], ...some("tax", 8.5, 17.5, 2 * H), "guarding the tax collector", { hold: "spear", facing: "n" });
  }
  for (const id of (A?.bailiff ?? []).slice(0, 1)) set(draw((p) => WHO.guard(p) || WHO.labourer(p), 2, "bailiff"), door(id), [[-1, 1], [1, 1]], ...some("bailiff", 8, 18, 2 * H), "carrying a family's goods out", { hold: "chest" });
  for (const [k, id] of (A?.evicted ?? []).slice(0, 3).entries()) set(household(id, 3), S.convoy, [[k * 3 - 3, 1], [k * 3 - 2, 1], [k * 3 - 3, -1]], 8 * H, 18 * H, "put out on the road", { hold: "sack" });
  if (A?.lender !== undefined) set(draw(WHO.guard, 1, "lender"), door(A.lender), [[1, 0]], 9 * H, 18 * H, "guarding the moneylender's door", { hold: "spear", facing: "s" });
  if (A?.clerk) set(draw(WHO.clerk, 1, "census"), S.board, [[1, 1]], 9 * H, 15 * H, "counting hearths for the crown", { hold: "ledger" });
  if (A?.hunt) set(draw(WHO.high, 3, "hunt"), S.hunt, [[-2, 0], [0, 0], [2, 0]], 7 * H, 14 * H, "out hunting", (k) => ({ mount: true, hold: k === 0 ? "banner" : "bow" }));
  if (A?.funeral) set(draw(WHO.craft, 6, "funeral"), S.funeral, [[-1, 1], [0, 1], [1, 1], [-1, -1], [0, -1], [1, -1]], ...some("funeral", 9, 16.5, 2 * H), "at a guild funeral");
  if (A?.revolt) set(draw(WHO.poor, 8, "revolt"), S.muster, rows(8, 0), 9 * H, 18 * H, "standing against the tax", { hold: "staff" });

  // ---------- the market and what is being built ----------
  if (L.trade?.riot) set(draw(WHO.poor, 8, "riot"), S.stalls, ring(8, 2), 9 * H, 16 * H, "shouting for bread", { hold: "club" });
  else if (L.trade?.panic || L.trade?.hoard) set(draw(WHO.folk, 5, "hoard"), S.goods, ring(5, 1), 8 * H, 15 * H, "buying all the grain there is", { hold: "sack" });
  const B = L.built;
  // The market's people, and the hands at each building site, are there as part of their own day (N122, game/occasions/).
  if (B?.practice) set(draw(WHO.fighter, 4, "butts"), S.butts, [[-1, 2], [0, 2], [1, 2], [2, 2]], 15 * H, 18 * H, "shooting at the butts", { hold: "bow", facing: "n" });
  (L.trade?.carts ?? []).slice(0, 3).forEach((x, k) => set(draw(WHO.carter, 1, `cart${k}`), S.carts, [[1, k * 2 - 2]], 8 * H, 12 * H, x.dir === "in" ? `unloading ${x.good}` : `loading ${x.good}`, { hold: "sack" }));

  // ---------- faith ----------
  if (D?.hunt?.mob) set(draw(WHO.folk, 7, "mob"), D.hunt.mark !== undefined ? door(D.hunt.mark) : S.speech, rows(7, 1), ...some("mob", 16.5, 23, 3 * H), `crying ${D.hunt.as} at a door`, (k) => ({ hold: k % 2 ? "staff" : "torch", facing: "n" }));
  if (D?.shrine?.crowd) set(draw(WHO.folk, Math.min(8, D.shrine.crowd), "saint"), S.shrine, rows(8, 1), 9 * H, 12 * H, `keeping the day of ${D.shrine.saint}`, { hold: "candle", facing: "n" });
  for (const id of (D?.deathbeds ?? []).slice(0, 2)) set(draw(WHO.priest, 1, `death${id}`), door(id), [[0, 1]], ...some(`deathbed${id}`, 5, 23, 2 * H), "come to a deathbed", { hold: "cross", facing: "n" });
  if (D?.confession) set(draw(WHO.folk, Math.min(5, D.confession), "confess"), kindDoor("temple"), queue(5), ...some("confess", 9, 19, 2 * H), "waiting to confess", { facing: "n" });
  if (D?.pardons) set(draw(WHO.priest, 1, "pardon"), S.counting, [[0, 1]], 10 * H, 14 * H, "selling pardons", { hold: "scroll", facing: "s" });
  if (D?.fast) set(draw(WHO.fisher, 2, "fish"), S.fish, [[-1, 1], [1, 1]], 8 * H, 14 * H, "selling fish for the fast", { hold: "fish", facing: "s" });

  // ---------- justice ----------
  if (J?.punished) set(draw(WHO.folk, J.punished.jeers ? 6 : 2, "stocks"), S.stocks, rows(6, 1), ...some("stocks", 8.5, 18, 3 * H), J.punished.jeers ? "jeering at the stocks" : "pitying the one in the stocks", { facing: "n" });
  if (J?.blood) set(draw(WHO.elder, 3, "blood"), S.blood, [[-1, 0], [1, 0], [0, 1]], ...some("blood", 8.5, 18, 100), "seeing blood money paid", (k) => (k === 0 ? { hold: "purse" } : {}));
  if (J?.strike) set(draw(WHO.craft, 6, "strike"), S.strike, rows(6, 0, 3), 9 * H, 17 * H, `standing out with ${J.strike.name}`, (k) => ({ ...(k % 3 === 0 ? { hold: "banner" } : {}), facing: "n" }));
  if (J?.court && !J.court.arriving) {
    set(draw(WHO.guard, 2, "court"), S.court, [[-2, 0], [2, 0]], 10 * H, 14 * H, "keeping order in the court", { hold: "spear", facing: "s" });
    set(draw(WHO.folk, Math.min(9, J.court.crowd), "court"), S.court, rows(9, 1, 5), 10 * H, 14 * H, `watching ${J.court.judge} judge`, { facing: "n" });
  }

  // ---------- politics and war ----------
  if (C?.cried || E?.crier || A?.scandal) {
    set(draw(WHO.clerk, 1, "crier"), S.crier, [[0, 0]], ...some("crier", 8.5, 18.5, 110), "crying the news", { hold: "bell", facing: "s" });
    set(draw(WHO.folk, 5, "crier"), S.crier, rows(5, 1, 3), ...some("crier", 8.5, 18.5, 110), "hearing the crier", { facing: "n" });
  }
  if (C?.moot) set(draw((p) => WHO.folk(p) || WHO.elder(p), Math.min(12, C.moot.crowd), "moot"), S.moot, ring(12, 2), 10 * H, 13 * H, "at the moot under the old tree");
  if (C?.custom) set(draw(WHO.elder, 4, "custom"), S.custom, [[-1, 1], [0, 1], [-1, -1], [0, -1]], ...some("custom", 9, 18, 2 * H), "standing by the old ways", { facing: "w" });
  if (C?.whispers) set(draw(WHO.clerk, 2, "whisper"), S.reception, [[-1, 1], [0, 1]], ...some("whisper", 9, 22.5, 100), "whispering by the hall", (k) => ({ facing: k ? "w" : "e" }));
  if (C?.procession?.court) set(draw(WHO.folk, 8, "royal"), S.royal, rows(8, 1, 5), ...some("royal", 9.5, 18, 4 * H), `before ${C.procession.ruler}'s court`, { facing: "n" });
  if (C?.siege?.starving) set(draw(WHO.poor, 5, "granary"), S.granary, rows(5, 1, 3), ...some("granary", 7, 19, 6 * H), "at the empty granary", { hold: "bowl", facing: "n" });
  if (C?.rebuild) set(draw(WHO.labourer, 3, "rebuild"), S.ruins, [[-2, 1], [0, 1], [2, 1]], 8 * H, 17 * H, "rebuilding what the war broke", { hold: "hammer" });

  // ---------- land and animals ----------
  const U = L.husbandry;
  (U?.oxen ?? []).slice(0, 2).forEach((id, k) => set(household(id, 1), S.plough, [[k * 4 - 3, 1]], 7 * H, 15 * H, "ploughing with the ox", { hold: "whip" }));
  if (U?.crowds?.sled) set(draw(WHO.child, Math.min(5, U.crowds.sled), "sled"), S.sled, ring(5, 2), 10 * H, 16 * H, "sledding");
  if (U?.crowds?.river) set(draw(WHO.folk, Math.min(6, U.crowds.river), "river"), S.water, [[-6, -2], [-6, 0], [-6, 2], [-6, 1], [-6, -1], [-6, 3]], 13 * H, 17 * H, "cooling off by the water");
  if (U?.crowds?.tavern) set(draw(WHO.folk, Math.min(6, U.crowds.tavern), "tavern"), S.regulars, ring(6, 1), 16 * H, 20 * H, "crowding at the inn's door", { hold: "mug" });

  // ---------- learning, and the young ----------
  if (E?.library) set(draw((p) => WHO.priest(p) || WHO.clerk(p), Math.min(4, E.library.copyists), "copy"), S.library, [[-2, 1], [-1, 1], [0, 1], [1, 1]], 8 * H, 16 * H, "copying books", { hold: "book", facing: "n" });
  if (E?.reading) {
    set(draw(WHO.clerk, 1, "reader"), S.board, [[0, 1]], ...some("reading", 8, 19, 100), "reading the notice aloud", { hold: "scroll", facing: "s" });
    set(draw(WHO.folk, 4, "reading"), S.board, rows(4, 2), ...some("reading", 8, 19, 100), "having the notice read out", { facing: "n" });
  }
  if (E?.kids) {
    set(draw(WHO.child, Math.min(3, E.kids.water), "water"), S.well, [[-1, 1], [1, 1], [0, 1]], 9 * H + 30, 11 * H, "fetching water", { hold: "bucket" });
    set(draw(WHO.child, Math.min(4, E.kids.play), "play"), S.street, ring(4, 1), 12 * H, 16 * H, "playing ball");
    if (E.kids.geese) set(draw(WHO.child, 1, "geese"), S.geese, [[-1, 0]], 9 * H, 16 * H, "minding the geese", { hold: "staff" });
  }
  if (E?.bench) set(draw(job("apprentice"), Math.min(3, E.bench), "bench"), S.workbench, [[-1, 1], [0, 1], [1, 1]], 8 * H, 16 * H, "at the master's bench", { hold: "hammer", facing: "n" });
  if (E?.remembering) set(draw(WHO.folk, 7, "remember"), S.memorial, ring(7, 1), ...some("remember", 16.5, 22, 2 * H), "remembering, with candles", { hold: "candle" });
  if (E?.craze) set(draw(WHO.youth, 5, "craze"), S.craze, ring(5, 1), ...some("craze", 10, 20, 3 * H), `mad for ${E.craze.name}`);
  if (E?.black?.stayed) set(draw(WHO.carter, Math.min(4, E.black.stayed), "black"), S.waiting, [[-1, 1], [0, 1], [1, 1], [2, 1]], 8 * H, 14 * H, "not setting out on the black day", { hold: "sack" });
  if (E?.boats && !E.boats.idle) set(draw(WHO.fisher, 2, "quay"), S.water, [[-6, 0], [-6, 1]], 6 * H, 14 * H, "at the boats", { hold: "net" });

  // ---------- neighbours, streets, daily life ----------
  const O = L.commons;
  if (O?.street) {
    set(draw(WHO.youth, Math.min(2, O.street.performers), "juggler"), S.street, [[0, 0], [1, 0]], ...some("juggler", 9.5, 20, 4 * H), "juggling for coins", { hold: "balls", facing: "s" });
    if (O.street.performers) set(draw(WHO.folk, 5, "watchjuggler"), S.street, rows(5, 2, 3), ...some("juggler", 9.5, 20, 4 * H), "watching the jugglers", { facing: "n" });
    set(draw(WHO.poor, Math.min(3, O.street.hawkers), "hawker"), S.goods, [[-2, 1], [0, 1], [2, 1]], 8 * H, 16 * H, O.street.cry ? `crying "${O.street.cry}"` : "hawking", { hold: "tray" });
    if (O.street.procession) set(draw((p) => WHO.priest(p) || WHO.craft(p), 6, "procession"), S.speech, [[-2, 0], [-1, 0], [0, 0], [1, 0], [2, 0], [3, 0]], ...some("procession", 9, 19, 2 * H), "walking in the procession", (k) => ({ hold: k === 0 ? "banner" : "candle", facing: "w" }));
  }
  if (O?.game) set(draw(WHO.youth, 8, "game"), S.game, O.game.kind === "tug" ? [[-3, 0], [-2, 0], [-1, 0], [1, 0], [2, 0], [3, 0]] : ring(8, 2), ...some("game", 11, 18.5, 3 * H), O.game.kind === "tug" ? "pulling on the rope" : "playing football");
  if (O?.inKind) set(draw(job("farmer"), 1, "inkind"), kindDoor("hall", "manor"), [[1, 2]], ...some("inkind", 8, 18, 90), "paying with a sack of grain", { hold: "sack", facing: "n" });
  if (O?.guests) set(draw(WHO.folk, 1, "guests"), S.visitors, [[1, 1]], ...some("guests", 9, 20, 100), "meeting kin off the road");
  const rich = O?.quarters.find((q) => q.kind === "rich")?.homes[0];
  if (O?.servants) set(draw(WHO.servant, Math.min(3, O.servants), "water"), door(rich) ?? kindDoor("manor", "hall"), [[-1, 1], [-2, 1], [-3, 1]], 7 * H, 9 * H, "carrying water to a rich house", { hold: "bucket" });
  if (O?.quarrel?.how === "fought") set(draw(WHO.youth, 6, "staves"), S.boundary, [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 0], [1, 1]], ...some("staves", 8, 18, 3 * H), `at the boundary over the ${O.quarrel.over}`, (k) => ({ hold: "staff", facing: k < 3 ? "e" : "w" }));

  // ---------- a feast, last: everyone left who will come ----------
  const F = L.life?.feast;
  if (F && F.how !== "none") {
    set(draw(WHO.youth, 1, "lute"), S.feast, [[4, -2]], 15 * H, 22 * H, "playing for the feast", { hold: "lute", facing: "s", loose: 60 });
    set(draw((p) => WHO.folk(p) || WHO.child(p) || WHO.craft(p), F.how === "poor" ? 8 : 18, "feast"), S.feast, [...ring(8, 2), ...ring(12, 3)], 15 * H, 22 * H, F.kind === "midsummer" ? "dancing round the maypole" : "at the feast", (k) => ({ loose: 150, ...(k % 3 === 2 ? { hold: "mug" } : {}) }));
  }
  if (L.life?.wanted) set(draw(WHO.folk, 2, "wanted"), S.board, [[-1, 1], [1, 1]], ...some("wanted", 8, 19, 100), "reading the wanted names", { facing: "n" });
  return out;
}
