import { realmNews } from "../realm/log.js";
import type { Realm } from "../realm/types.js";
import { seasonOf } from "../weather.js";
import { byIdOrder, neighbours, type LeCtx } from "./ctx.js";
import { guildsAt } from "./schools.js";
import { clamp, count, LEARN, learningPart, leUnit, note, placeLe, type WayKind } from "./state.js";

/** The better ways (K3): who hits on them, what they are called, what they do. */
export const WAYS: Record<WayKind, { jobs: readonly string[]; name: string; does: string }> = {
  plough: { jobs: ["farmer", "farmhand", "smith"], name: "the heavy plough", does: "turns the heavy soil" },
  loom: { jobs: ["weaver", "tailor"], name: "the treadle loom", does: "weaves twice the cloth" },
  crossbow: { jobs: ["smith", "guard", "fletcher"], name: "the crossbow", does: "makes a bowman of anyone" },
  medicine: { jobs: ["herbalist", "healer", "priest", "physician"], name: "a new medicine", does: "brings a fever down" },
  mill: { jobs: ["miller", "carpenter"], name: "the overshot wheel", does: "grinds in half the time" },
  kiln: { jobs: ["potter", "mason", "brickmaker"], name: "the hot kiln", does: "fires the pots hard" },
};
export const WAY_KINDS = Object.keys(WAYS) as WayKind[];

/** Does a place know a way (K3)? */
export const knowsWay = (realm: Realm, site: string, way: WayKind): boolean => !!learningPart(realm).places[site]?.ways[way];

/**
 * K3 know-how that spreads (N103). A better way of doing things (a heavier plough, a better loom, the crossbow, a medicine, a mill wheel, a
 * hot kiln) is hit on in one place by chance and the skill of its best hand at that trade; it is carried along the roads (realm.ts) and by
 * journeymen (E8), and a place it reaches takes it up, or its old hands scorn it. Places differ in what they know, and what they know does
 * something: a plough or a mill wheel adds to the stores in the growing season, a loom or a kiln to the place's living, a medicine to its
 * healers (K8). Shown: the new plough in a field, the new loom in a shop, and NPCs who boast of the new way or scorn it.
 */
export function waysWeek(c: LeCtx): void {
  const { realm, s, day, pl } = c;
  // ---- A way that reached the place (from the road, a journeyman or a stolen secret): taken up or scorned ----
  if (pl.caught && pl.caught.day < day) {
    const { way, from } = pl.caught;
    delete pl.caught;
    if (!pl.ways[way]) {
      const fromName = realm.settlements[from]?.name ?? "elsewhere";
      const best = c.adults.filter((r) => WAYS[way].jobs.includes(r.job)).sort((a, b) => (b.skill ?? 0) - (a.skill ?? 0) || byIdOrder(a, b))[0] ?? c.adults.slice().sort(byIdOrder)[0];
      if (leUnit(realm, "takeup", s.id, way, day) < LEARN.takeUp()) {
        pl.ways[way] = { since: day, from };
        pl.newWay = { way, day };
        count(realm, "ways-taken-up");
        if (best) c.evt("way-taken-up", best.id, `way:${s.id}:${way}`, `${best.name} of ${s.name} has taken up ${WAYS[way].name}, learned from ${fromName}: it ${WAYS[way].does}`, 2);
        note(realm, day, s.id, `took up ${WAYS[way].name} from ${fromName}`);
      } else {
        pl.newWay = { way, day, scorned: true };
        count(realm, "ways-scorned");
        if (best) c.evt("way-scorned", best.id, `scorn:${s.id}:${way}:${day}`, `${best.name} of ${s.name} will have nothing to do with ${WAYS[way].name} they use at ${fromName}`, 1);
      }
    }
  }
  // ---- Hit on by chance and skill ----
  for (const way of WAY_KINDS) {
    if (pl.ways[way]) continue;
    const hands = c.adults.filter((r) => WAYS[way].jobs.includes(r.job)).sort((a, b) => (b.skill ?? 0) - (a.skill ?? 0) || byIdOrder(a, b));
    const best = hands[0];
    if (!best) continue;
    if (leUnit(realm, "invent", s.id, way, day) >= LEARN.invent() * (1 + (best.skill ?? 0) / 2)) continue;
    const secret = guildsAt(realm, s.id).length > 0 && leUnit(realm, "secret", s.id, way, day) < LEARN.guard();
    pl.ways[way] = { since: day, ...(secret ? { secret: true } : {}) };
    pl.newWay = { way, day };
    count(realm, "ways-found");
    c.evt("new-way", best.id, `newway:${s.id}:${way}`, `${best.name} of ${s.name} hit on ${WAYS[way].name}: it ${WAYS[way].does}${secret ? ". The guild keeps it close" : ""}`, 3, { why: "skill and luck" });
    realmNews(realm, day, s.id, "life", `At ${s.name}, ${best.name} has hit on ${WAYS[way].name}${secret ? ", and the guild guards the secret" : ""}.`, 2, [best.name, s.name]);
    note(realm, day, s.id, `${best.name} found ${WAYS[way].name}${secret ? " (a guild secret)" : ""}`);
    break;
  }
  // ---- What the ways known here do ----
  const season = seasonOf(day);
  const growing = season === "spring" || season === "summer" || season === "autumn";
  if (growing && pl.ways.plough) s.food = clamp(s.food + 0.3, 0, 100);
  if (growing && pl.ways.mill) s.food = clamp(s.food + 0.2, 0, 100);
  if (pl.ways.loom) s.prosperity = clamp(s.prosperity + 0.05, 0, 100);
  if (pl.ways.kiln) s.prosperity = clamp(s.prosperity + 0.03, 0, 100);
}

/** The realm's week (K3): a way known in a place, not kept secret, is carried along a road to a neighbour that lacks it (taken up there next week). */
export function waysRealmWeek(realm: Realm, day: number): void {
  const st = learningPart(realm);
  for (const id of Object.keys(st.places).sort()) {
    const s = realm.settlements[id];
    const pl = st.places[id]!;
    if (!s) continue;
    const open = WAY_KINDS.filter((w) => pl.ways[w] && !pl.ways[w]!.secret && pl.ways[w]!.since < day);
    if (open.length === 0) continue;
    for (const n of neighbours(realm, s)) {
      const np = placeLe(realm, n.id);
      if (np.caught) continue;
      const way = open.filter((w) => !np.ways[w])[0];
      if (!way || leUnit(realm, "spread", id, n.id, way, day) >= LEARN.spread()) continue;
      np.caught = { way, from: id, day };
      count(realm, "ways-carried");
    }
  }
}
