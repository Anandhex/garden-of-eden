import { siteMap } from "../../web/sites.js";
import { cultureAt } from "../culture/model.js";
import { realmNews } from "../realm/log.js";
import type { PersonRow } from "../../store/peopleStore.js";
import { byIdOrder, type CoCtx } from "./ctx.js";
import { COM, count, note, type QuarterKind } from "./state.js";

/** Crafts that gather on one street, and the word for it (tanners by the river). */
const CRAFTS: Record<string, string> = { weaver: "weavers", potter: "potters", cobbler: "cobblers", tailor: "tailors", baker: "bakers", carpenter: "carpenters", washer: "fullers and dyers", smith: "smiths", tanner: "tanners", butcher: "butchers", brewer: "brewers" };
/** Trades that want the water (they go down by the river or the shore). */
export const WATER_TRADES: ReadonlySet<string> = new Set(["washer", "tanner", "potter"]);

const WORDS: Record<QuarterKind, string> = { rich: "has gone up in the world: fresh plaster and flower boxes", poor: "has gone down: shutters hanging, muck in the gutter", foreign: "has become the foreigners' quarter", trade: "has become a street of" };

/** Where a person came from, if they came from elsewhere (their `origin`), else null. */
export function originSite(r: Pick<PersonRow, "origin">): string | null {
  if (!r.origin) return null;
  try {
    return (JSON.parse(r.origin) as { site?: string }).site ?? null;
  } catch {
    return null;
  }
}

/**
 * B4 quarters that change (N104). The place's streets (its N26H districts) are weighed each week from the households who live on them: a
 * street whose households have laid by much more coin than the place's (N97 purses) turns rich, one with much less turns poor; where many
 * of the people came from another people's land (their `origin`, N53 mixing) it becomes a foreign quarter; where one craft gathers it is
 * that trade's street (the tanners and fullers by the river). Shown: house fronts, signs and people change street by street.
 */
export function quartersWeek(c: CoCtx): void {
  const { realm, s, day, pl } = c;
  const map = siteMap(s, "village", realm);
  const districtOf = (lot: number): string | null => map.buildings[lot]?.district ?? null;
  const by = new Map<string, Array<(typeof c.households)[number]>>();
  for (const h of c.households) {
    const d = districtOf(h.lot);
    if (d) (by.get(d) ?? by.set(d, []).get(d)!).push(h);
  }
  if (by.size < 2) {
    pl.quarters = [];
    return;
  }
  const coin = (h: (typeof c.households)[number]) => c.purseOf(h.key)?.coin ?? 0;
  const all = c.households.reduce((n, h) => n + coin(h), 0) / Math.max(1, c.households.length);
  const mine = cultureAt(realm, s.id)?.id;
  const next: typeof pl.quarters = [];
  for (const d of [...by.keys()].sort()) {
    const hs = by.get(d)!;
    if (hs.length < 2) continue;
    const homes = hs.map((h) => h.lot).sort((a, b) => a - b).slice(0, 12);
    const people = hs.flatMap((h) => h.rows);
    // Foreigners: people who came from a place of another people.
    const foreign = people.filter((r) => {
      const o = originSite(r);
      return o !== null && o !== s.id && cultureAt(realm, o)?.id !== mine;
    }).length;
    const kinds: Array<{ kind: QuarterKind; trade?: string }> = [];
    if (people.length >= 4 && foreign / people.length >= COM.foreign()) kinds.push({ kind: "foreign" });
    const jobs = new Map<string, number>();
    for (const r of people) if (CRAFTS[r.job]) jobs.set(r.job, (jobs.get(r.job) ?? 0) + 1);
    const top = [...jobs.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0];
    if (top && top[1] >= COM.trade()) kinds.push({ kind: "trade", trade: top[0] });
    const avg = hs.reduce((n, h) => n + coin(h), 0) / hs.length;
    if (all > 0 && avg >= all * (1 + COM.turn())) kinds.push({ kind: "rich" });
    else if (all > 0 && avg <= all * (1 - COM.turn())) kinds.push({ kind: "poor" });
    for (const k of kinds) {
      const was = pl.quarters.find((q) => q.district === d && q.kind === k.kind && q.trade === k.trade);
      next.push({ district: d, kind: k.kind, homes, ...(k.trade ? { trade: k.trade } : {}), since: was?.since ?? day });
      if (was || pl.week === 0) continue;
      // A street newly turned: the talk of the place.
      const who = people.filter((r) => r.job !== "child").sort(byIdOrder)[0];
      const name = d.replace(/^d:/, "").replace(/_/g, " ");
      const text = k.kind === "trade" ? `${WORDS.trade} ${CRAFTS[k.trade!]}${WATER_TRADES.has(k.trade!) ? " down by the water" : ""}` : WORDS[k.kind];
      if (who) c.evt("quarter-turned", who.id, `quarter:${s.id}:${d}:${k.kind}:${day}`, `In ${s.name}, the ${name} ${text}`, 1);
      count(realm, `quarter-${k.kind}`);
      note(realm, day, s.id, `the ${name} ${text}`);
      if (k.kind === "foreign" && s.kind !== "hamlet" && s.kind !== "village") realmNews(realm, day, s.id, "life", `Strangers have made a quarter of their own in ${s.name}.`, 1, [s.name]);
    }
  }
  pl.quarters = next;
}
