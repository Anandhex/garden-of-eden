import { config } from "../../config.js";
import { regionAt } from "../ecology/model.js";
import { realmNews } from "../realm/log.js";
import { seasonOf, weatherAtSite } from "../weather.js";
import { someone, type HuCtx } from "./ctx.js";
import { clamp, count, HU, huUnit, note, peekHusbandry, r2 } from "./state.js";

const LOW: ReadonlySet<string> = new Set(["valley", "marsh", "coast", "plains", "lakeland", "steppe"]);
const HIGH: ReadonlySet<string> = new Set(["hills", "forest", "mountain", "moor", "jungle", "volcanic", "snow"]);

/**
 * X3 clearing and regrowth (N102). A place that grows past what it has been clears a piece of its forest for a new field (not in winter):
 * the timber comes off its land's stock (N60, a cause the no-extinction bound reads), and the deer the woods carried go with it (N60's deer
 * follow the wood that is left). Rain on land cleared upstream (a neighbour by road in the hills or the forest) floods a low place's
 * fields more. A place that has shrunk well below its peak lets fields go: they go back to scrub, and in some years to woods again, and the
 * timber comes back. Shown: stumps where the wood stood and a new field at the forest edge; scrub and young trees on abandoned fields.
 */
export function clearingWeek(c: HuCtx): void {
  const { realm, s, day, pl } = c;
  const pop = c.rows.length;
  if (pl.peak <= 0) pl.peak = pop;
  const r = regionAt(realm, s.id);
  // ---- A growing place clears forest for a field ----
  if (pop > pl.peak) {
    pl.peak = pop;
    const wood = r && r.cap.timber > 0 ? r.stock.timber / r.cap.timber : 0;
    if (seasonOf(day) !== "winter" && wood > 0.3 && huUnit(realm, "clear", s.id, day) < HU.clear() * 4) {
      const cut = Math.min(r!.stock.timber - r!.cap.timber * 0.2, r!.cap.timber * HU.clearTimber());
      if (cut > 0) {
        r!.stock.timber = r2(r!.stock.timber - cut);
        r!.draws.cleared = r2((r!.draws.cleared ?? 0) + cut);
        (r!.taken ??= {}).timber = r2((r!.taken.timber ?? 0) + cut);
        pl.cleared++;
        pl.clearedDay = day;
        pl.stumps = day + 8 * 7;
        const who = someone(c, ["farmer", "labourer", "woodcutter"], "clear");
        if (who) c.evt("forest-cleared", who.id, `clear:${s.id}:${day}`, `The folk of ${s.name} felled and grubbed out a piece of the wood for a new field`, 2, { why: "more mouths to feed" });
        realmNews(realm, day, s.id, "land", `${s.name} has cleared more of its forest for fields.`, 1, [s.name]);
        count(realm, "cleared");
        note(realm, day, s.id, "cleared a piece of forest for a field");
      }
    }
  }
  // ---- A shrunken place's fields go back to scrub, then woods ----
  if (pop < pl.peak * 0.7) {
    pl.scrub = r2(clamp(pl.scrub + HU.regrow() * (pl.peak / Math.max(1, pop))));
    if (pl.scrub >= 1) {
      pl.scrub = 0;
      pl.regrown++;
      pl.peak = Math.max(pop, Math.round(pl.peak * 0.85));
      if (r && r.cap.timber > 0) r.stock.timber = r2(Math.min(r.cap.timber, r.stock.timber + r.cap.timber * HU.clearTimber()));
      const who = someone(c, ["farmer", "herder"], "scrub");
      if (who) c.evt("scrub-returned", who.id, `scrub:${s.id}:${day}`, `The old fields at the edge of ${s.name} have gone back to the woods; nobody has ploughed them in years`, 1);
      count(realm, "regrown");
      note(realm, day, s.id, "abandoned fields gone back to woods");
    }
  } else if (pl.scrub > 0) pl.scrub = r2(Math.max(0, pl.scrub - HU.regrow() * 2));
  // ---- Floods worse below cleared land ----
  if (LOW.has(s.terrain)) {
    const st = peekHusbandry(realm);
    const upstream = [...s.roads]
      .sort()
      .map((id) => ({ t: realm.settlements[id], p: st?.places[id] }))
      .filter((x) => x.t && HIGH.has(x.t.terrain) && x.p)
      .reduce((n, x) => n + Math.max(0, x.p!.cleared - (x.p!.clearedDay === day ? 1 : 0)), 0);
    const wet = [1, 2, 3, 4, 5, 6, 7].filter((k) => ["rain", "storm"].includes(weatherAtSite(realm, s.id, day - k))).length;
    if (upstream > 0 && wet >= 4 && (pl.flooded ?? -9999) < day - config.daysPerYear / 4 && huUnit(realm, "flood", s.id, day) < HU.flood() * Math.min(3, upstream)) {
      pl.flooded = day;
      s.food = clamp(s.food - 1.5, 0, 100);
      const who = someone(c, ["farmer", "farmhand"], "flood");
      if (who) c.evt("flooded", who.id, `flood:${s.id}:${day}`, `The river came over the low fields at ${s.name}; the old folk say it never used to, before they cleared the woods above`, 2, { why: "the woods cleared upstream" });
      realmNews(realm, day, s.id, "land", `Floods at ${s.name}: the water off the cleared hills came over the fields.`, 2, [s.name]);
      count(realm, "floods");
    }
  }
}
