import { config } from "../../config.js";
import type { WorldStore } from "../db.js";
import { EATEN_PER_YEAR } from "../realm/economy.js";
import type { Realm } from "../realm/types.js";
import type { Bound } from "../road/bounds.js";
import { pointsFor } from "./day.js";
import { householdsAt, holderExists, plotsOf } from "./fields.js";
import { knob } from "../../catalog/tuning.js";

/**
 * N26G's bounds, over each place whose fields are kept, for the last whole year (folded into `plot_years`):
 * `fields-feed` (its harvest is at least FEED_SHARE of what it eats from its stores in a year), `losses-band` (beasts,
 * weather, fire and theft take LOSSES of the tiles sown), `no-orphan-plots` (every plot's holder exists).
 *
 * With everyone living there are a hundred places and more, and a year is never good to all of them: from `MANY_PLACES` up, one in ten may
 * fall short (it buys grain; `no-permanent-famine` says nobody starves of it) and the band is of the middle eight in ten. A slice of a
 * few places is held to every one.
 */
export const MANY_PLACES = 20;
export const FEED_SHARE = knob("farm.feed_share", 0.85, [0, 1], "N26G's bounds, over each place whose fields are kept, for the last whole year (folded into `plot_years`): `fields-feed` (its harvest is at least FEED_SHARE of what it eats from its stores in a year), `losses-band` (beasts, weather, fire...");
/** Smaller than this isn't "a normal place" for `fields-feed`: a hamlet of twenty lives or starves by a few plots and hands. */
export const NORMAL_PLACE = knob("farm.normal_place", 40, [0, 160], "Smaller than this isn't \"a normal place\" for `fields-feed`: a hamlet of twenty lives or starves by a few plots and hands.", { int: true });
export const LOSSES: [number, number] = [0.03, 0.3];

export function checkFieldBounds(realm: Realm, store: WorldStore, day: number): Bound[] {
  const year = Math.floor((day - 1) / config.daysPerYear) - 1;
  const kept = Object.values(realm.settlements).filter((s) => s.fields?.kept && !s.abandoned && !s.fallen && s.population > 0);
  const feed: string[] = [];
  const losses: number[] = [];
  let orphans = 0;
  const whose: string[] = [];
  // A place that has lost most of its people keeps the fields laid out for many more: few hands sow them late and thin, a decline, not
  // land that can't feed a normal place (seed 8: Hollowwick had 322 people on day 10 and 49 in year 10: 158 tiles a head, against 24 on day 10).
  const perHead = new Map(kept.map((s) => [s.id, plotsOf(realm, s, day).reduce((a, p) => a + p.w * p.h, 0) / Math.max(1, s.population)]));
  const sorted = [...perHead.values()].sort((a, b) => a - b);
  const typical = sorted[Math.floor(sorted.length / 2)] ?? 0;
  const emptied: string[] = [];
  for (const s of kept) {
    const plots = plotsOf(realm, s, day);
    const size = new Map(plots.map((p) => [p.id, p.w * p.h]));
    const rows = store.farm.yearOfSite(s.id, year);
    if (year >= 0 && rows.length > 0) {
      const reaped = rows.reduce((a, r) => a + r.reaped, 0);
      const points = pointsFor(reaped, s.population);
      const lost = rows.reduce((a, r) => a + Object.values(JSON.parse(r.lost) as Record<string, number>).reduce((x, y) => x + y, 0), 0);
      const sown = [...size.keys()].filter((id) => store.farm.sowingOf(s.id, id, year)).reduce((a, id) => a + size.get(id)!, 0);
      const tiles = [...size.values()].reduce((a, b) => a + b, 0);
      // Name what the short place is: its people, land, plots sown of held and what was lost, so a short year can be told from a place that outgrew its land.
      // Likewise a place that sowed under half its land: what it reaped from what it sowed says the land would feed it, but it lacked the
      // hands (seed 5: Greyfell, 227 people at 2.4 times the usual land a head, sowed 4,288 of 13,504 tiles and reaped 59 of 70).
      const shrunk = (typical > 0 && perHead.get(s.id)! > 3 * typical) || (sown > 0 && sown < tiles / 2 && points * (tiles / sown) >= EATEN_PER_YEAR * FEED_SHARE());
      if (points < EATEN_PER_YEAR * FEED_SHARE() && s.population >= NORMAL_PLACE() && shrunk) emptied.push(`${s.name} ${Math.round(points)}`);
      else if (points < EATEN_PER_YEAR * FEED_SHARE() && s.population >= NORMAL_PLACE()) feed.push(`${s.name} ${Math.round(points)} (${s.population} people, ${s.terrain}, ${sown}/${tiles} tiles sown, ${Math.round(lost)} lost, reaped ${Math.round(reaped)})`);
      if (sown > 0 && s.population >= NORMAL_PLACE()) losses.push(lost / sown);
    }
    const hh = householdsAt(store, s.id, day).all;
    // A lord who died today, after the place's field work, is handed back on its next field day: not an orphan yet.
    const diedToday = (h: string) => h.startsWith("lord:") && realm.figures[h.slice(5)]?.deathDay === day;
    // A place that isn't worked out today (not live; a journey or a move caught it up to yesterday) hands plots back on its next field
    // day, whenever that is: a household that left it since or a lord who died since isn't an orphan of it yet (seed 10: four plots
    // of a Highfield home on day 481, Highfield last worked out on day 480). Live places are worked out today and checked.
    const behind = store.people.seq(s.id).stepped < day;
    if (!behind) for (const r of store.farm.plotsOf(s.id).values()) if (!holderExists(realm, s, r.holder, hh) && !diedToday(r.holder)) {
      orphans++;
      if (whose.length < 4) whose.push(`${s.name}: ${r.holder.split(":")[0]}${r.holder.startsWith("lord:") ? ` (${realm.figures[r.holder.slice(5)] ? "dead" : "unknown"})` : ""}, last field day ${store.people.seq(s.id).stepped}`);
    }
  }
  losses.sort((a, b) => a - b);
  const spare = kept.length >= MANY_PLACES ? Math.floor(losses.length / 10) : 0;
  const lo = losses[spare] ?? null;
  const hi = losses[losses.length - 1 - spare] ?? null;
  const mayShort = kept.length >= MANY_PLACES ? Math.floor(kept.length / 10) : 0;
  return [
    { name: "fields-feed", ok: feed.length <= mayShort, detail: feed.length <= mayShort ? `${kept.length} places' fields fed them last year${feed.length ? `, but for ${feed.length}: ${feed.slice(0, 4).join(", ")}` : ""}${emptied.length ? ` (short but emptied or short of hands, ${Math.round(typical)} tiles a head is usual: ${emptied.slice(0, 4).join(", ")})` : ""}` : `${feed.length} of ${kept.length} short last year: ${feed.slice(0, 4).join(", ")} (of ${Math.round(EATEN_PER_YEAR)} eaten)` },
    { name: "losses-band", ok: lo === null || (lo >= LOSSES[0] && hi! <= LOSSES[1]), detail: lo === null ? "no whole year yet" : `losses ${Math.round(lo * 100)}%..${Math.round(hi! * 100)}% of tiles sown` },
    { name: "no-orphan-plots", ok: orphans === 0, detail: `${orphans} plots held by someone who isn't there${whose.length ? ` (${whose.join("; ")})` : ""}` },
  ];
}
