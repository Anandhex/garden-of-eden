import { config } from "../../config.js";
import { peekDevotion } from "../devotion/state.js";
import { peekLegends } from "../legends/model.js";
import { realmNews } from "../realm/log.js";
import type { Realm } from "../realm/types.js";
import { guildAt } from "../thieves/guilds.js";
import { peekTrade, targetOf } from "../trade/model.js";
import type { Good } from "../trade/goods.js";
import { byIdOrder, neighbours, type CoCtx } from "./ctx.js";
import { COM, count, note, peekCommons } from "./state.js";

/** Goods a place can be known for, and the word for it. */
const GOODS_KNOWN: Partial<Record<Good, string>> = { horses: "the Horses", wool: "the Fleece", cloth: "the Looms", salt: "the Salt", iron: "the Forges", ale: "Good Ale", timber: "the Woods", stone: "the Quarry", meat: "the Cheeses", herbs: "Herbs" };
/** Legends a place can be known for (N68), by kind. */
const LEGENDS_KNOWN: Record<string, string> = { war: "the Battle", fall: "the Battle", dragon: "the Dragon", plague: "the Plague", hero: "Heroes", revolt: "the Rising", crown: "Kings", disaster: "the Burning" };
/** What a name does to how the neighbours take a place's folk (V1). */
const TREATED: Record<string, number> = { thieves: -0.02, shrine: 0.01, legend: 0, trade: 0.005 };

/** The claims a place has to a name this week, best first (kind, the word). */
export function claimsOf(realm: Realm, site: string): Array<{ by: string; kind: string; score: number }> {
  const out: Array<{ by: string; kind: string; score: number }> = [];
  for (const l of peekLegends(realm)?.legends ?? []) {
    if (l.facts.place !== site || l.faded !== undefined || !LEGENDS_KNOWN[l.kind]) continue;
    out.push({ by: LEGENDS_KNOWN[l.kind]!, kind: "legend", score: 2 + Math.min(4, l.weight / 3) });
  }
  if (guildAt(realm, site)) out.push({ by: "Thieves", kind: "thieves", score: 3 });
  if (Object.values(peekDevotion(realm)?.saints ?? {}).some((x) => x.shrine === site)) out.push({ by: "the Shrine", kind: "shrine", score: 4 });
  const s = realm.settlements[site];
  const m = config.society.trade ? peekTrade(realm)?.places[site] : undefined;
  if (s && m) {
    for (const g of Object.keys(GOODS_KNOWN).sort() as Good[]) {
      const ratio = (m.stock[g] ?? 0) / Math.max(1, targetOf(s, g));
      if (ratio >= 2) out.push({ by: GOODS_KNOWN[g]!, kind: "trade", score: Math.min(5, ratio) });
    }
  }
  return out.sort((a, b) => b.score - a.score || (a.by < b.by ? -1 : 1));
}

/** A place's byname, "Oakmere of the Horses", or null. */
export function bynameOf(realm: Realm | null | undefined, site: string): string | null {
  if (!realm || !config.society.commons) return null;
  const k = peekCommons(realm)?.places[site]?.known;
  const s = realm.settlements[site];
  return k && s ? `${s.name} of ${k.by}` : null;
}

/**
 * B9 a place's character (N104). A place earns a name for what it is known for: a legend of its own (N68: a battle, a dragon, a plague), a
 * saint's shrine (N99), a thieves' guild (N47), or a good its market is full of (N94: horses, salt, wool). The best claim must hold for some
 * weeks before the name sticks; then it is the place's byname, and its neighbours treat its folk by it (a name for thieves sours them, a
 * shrine warms them: V1). Shown: a byname on the map label ("Oakmere of the Horses"), a sign at the gate, and talk.
 */
export function characterWeek(c: CoCtx): void {
  const { realm, s, day, pl } = c;
  const best = claimsOf(realm, s.id)[0];
  if (!best) {
    delete pl.claim;
    return;
  }
  if (pl.known?.by === best.by) {
    delete pl.claim;
  } else {
    pl.claim = pl.claim?.by === best.by ? { ...pl.claim, weeks: pl.claim.weeks + 1 } : { by: best.by, kind: best.kind, weeks: 1 };
    if (pl.claim.weeks >= COM.bynameAfter()) {
      pl.known = { by: best.by, kind: best.kind, since: day };
      delete pl.claim;
      count(realm, "bynames");
      note(realm, day, s.id, `known now as ${s.name} of ${best.by}`);
      const elder = c.adults.slice().sort((a, b) => a.born_day - b.born_day || byIdOrder(a, b))[0];
      if (elder) c.evt("byname-earned", elder.id, `byname:${s.id}:${day}`, `Folk all round call it ${s.name} of ${best.by} now`, 2);
      realmNews(realm, day, s.id, "life", `Up and down the roads, ${s.name} is called ${s.name} of ${best.by}.`, 2, [s.name]);
    }
  }
  const treat = pl.known ? (TREATED[pl.known.kind] ?? 0) : 0;
  if (treat !== 0) for (const n of neighbours(realm, s)) pl.nudge[n.id] = (pl.nudge[n.id] ?? 0) + treat;
}
