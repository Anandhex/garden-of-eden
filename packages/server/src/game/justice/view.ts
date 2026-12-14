import type { PersonRow } from "../../store/peopleStore.js";
import type { WorldStore } from "../db.js";
import { config } from "../../config.js";
import type { Realm } from "../realm/types.js";
import { courtAt } from "./courts.js";
import { outlawsNear } from "./outlaws.js";
import { roadsFrom } from "./roads.js";
import { swindlerAt } from "./swindlers.js";
import { JUS, peekJustice } from "./state.js";

/**
 * Crime and justice (N100) as it is seen. Read-only: only peeks at the realm (and the records, for the gaol).
 * - A place's `locale.justice` (drawn by the client's iso/justice.ts): thugs at the shops' doors at closing time and smashed windows (C2);
 *   the gaol with barred windows, a light per prisoner, families at the grate (C3); a stolen heirloom on a stall (C4); a watchman pocketing
 *   coin with his back to the den (C5); a quack's painted cart and its crowd (C6); ransom notes at families' doors, captives roped at the
 *   band's camp (C7); someone in the stocks pelted, at the whipping post, or the gallows on the hill (C8); blood money handed over before
 *   the elders (C9); an informer whispering in an alley (C10); trading at the back doors by night (C11); shut workshops and guildsmen with
 *   banners at the hall (E11); the judge's procession and the court in the square (G3); the outlaws' camp in the woods and the wanted
 *   notice (G8); a patrol on the road, a gibbet at the crossroads, a road with nobody on it (R7).
 * - A townsperson's talk lines (npc/depth/facts.ts).
 */
export interface LocaleJustice {
  thugs: number[];
  smashed: number[];
  gutted?: boolean;
  gaol?: { prisoners: number; grate: number[]; hungry: number; escaped?: boolean; waiting: number };
  stall?: { item: string; from: string };
  watch?: { pocketing: boolean; crooked: boolean };
  swindler?: { kind: string; paint: number; crowd: number };
  notes: number[];
  captives: number;
  punished?: { kind: string; jeers: boolean };
  gallows?: boolean;
  blood?: { amount: number };
  informer?: { side: string; unmasked?: boolean };
  black?: { goods: string[]; lots: number[] };
  strike?: { lots: number[]; colour: number; name: string };
  fined: number;
  court?: { judge: string; crowd: number; arriving: boolean };
  outlaws?: { n: number; hero: boolean; wanted: Array<{ name: string; price: number }> };
  road?: { danger: number; patrol: boolean; gibbet: boolean; empty: boolean };
}

export function localeJustice(realm: Realm | null | undefined, site: string | null | undefined, day: number, store?: Pick<WorldStore, "records">): LocaleJustice | null {
  if (!config.society.justice || !realm || !site) return null;
  const st = peekJustice(realm);
  if (!st) return null;
  const pl = st.places[site];
  // What shows of the place's week stays up for its seven days.
  const wk = !!pl && day - pl.week < 7;
  const out: LocaleJustice = {
    thugs: wk ? pl!.thugs.slice(0, 4) : [],
    smashed: pl ? pl.smashed.filter((x) => x.until > day).map((x) => x.lot).slice(0, 6) : [],
    notes: Object.values(st.captives)
      .filter((k) => !k.fate && k.home === site && k.homeNo !== undefined)
      .map((k) => k.homeNo!)
      .slice(0, 4),
    captives: Object.values(st.captives).filter((k) => !k.fate && k.home === site).length,
    fined: wk ? pl!.fined : 0,
  };
  if (wk && pl!.gutted) out.gutted = true;
  const prisoners = store ? store.records.open<{ until: number }>("jail", (j) => j.site === site && j.data.until > day).length : 0;
  if (prisoners > 0 || (wk && (pl!.grate.length > 0 || pl!.escaped))) out.gaol = { prisoners: Math.min(8, prisoners), grate: wk ? pl!.grate : [], hungry: wk ? pl!.hungry : 0, ...(wk && pl!.escaped ? { escaped: true } : {}), waiting: pl?.waiting ?? 0 };
  const stall = Object.values(st.stalls).find((x) => x.at === site && x.seen === undefined && x.sold === undefined && x.since < day);
  if (stall) out.stall = { item: stall.name, from: realm.settlements[stall.from]?.name ?? "" };
  if (pl?.captain || (wk && pl!.pocketed > 0)) out.watch = { pocketing: wk && pl!.pocketed > 0, crooked: !!pl?.captain?.crooked };
  const sw = swindlerAt(st, site);
  if (sw && sw.arrived < day) out.swindler = { kind: sw.kind, paint: sw.paint, crowd: Math.min(10, 3 + (sw.gulled % 8)) };
  if (wk && pl!.punished) out.punished = { kind: pl!.punished.kind, jeers: pl!.punished.jeers };
  if (pl?.gallows !== undefined) out.gallows = true;
  if (wk && pl!.blood) out.blood = { amount: pl!.blood.amount };
  if (wk && (pl!.whisper || pl!.unmasked)) out.informer = { side: pl!.whisper ?? "watch", ...(pl!.unmasked ? { unmasked: true } : {}) };
  if (wk && pl!.black) out.black = { goods: pl!.black.goods, lots: pl!.black.lots };
  if (pl?.strike && pl.strike.until > day) out.strike = { lots: pl.strike.lots, colour: pl.strike.colour, name: pl.strike.name };
  const s = realm.settlements[site];
  const court = s ? courtAt(realm, s, day) : undefined;
  if (court) out.court = { judge: court.judgeName, crowd: wk && pl!.court ? pl!.court.crowd : 4, arriving: day - court.arrived < 7 && !(wk && pl!.court) };
  const ols = outlawsNear(st, site);
  if (ols.length > 0) out.outlaws = { n: Math.min(6, ols.length), hero: ols.some((o) => o.hero), wanted: ols.slice(0, 2).map((o) => ({ name: o.name, price: o.price })) };
  const rd = roadsFrom(realm, site)[0];
  if (rd && (rd.danger >= 0.2 || rd.patrol || rd.gibbet)) out.road = { danger: rd.danger, patrol: rd.patrol, gibbet: rd.gibbet, empty: rd.danger >= JUS.deadlyAt() };
  const any =
    out.thugs.length || out.smashed.length || out.gaol || out.stall || out.watch || out.swindler || out.notes.length || out.captives || out.punished || out.gallows || out.blood || out.informer || out.black || out.strike || out.fined || out.court || out.outlaws || out.road;
  return any ? out : null;
}

/** What a talking person knows of crime and justice about them, as plain lines for their talk sheet. */
export function justiceTalkLines(realm: Realm | null | undefined, row: Pick<PersonRow, "id" | "name" | "site" | "home" | "faction"> | null, day: number): string[] {
  if (!config.society.justice || !realm || !row) return [];
  const st = peekJustice(realm);
  if (!st) return [];
  const out: string[] = [];
  const pl = st.places[row.site];
  if (pl?.captain?.id === row.id) out.push(pl.captain.crooked ? "You are captain of the watch here, and the gangs pay well for your blind eye." : "You are captain of the watch here, and you keep it honest.");
  const sw = st.swindlers[row.id];
  if (sw && !sw.fate) out.push(`You work the roads as a ${sw.kind}, and have gulled ${sw.gulled} so far.`);
  for (const k of Object.values(st.captives)) if (!k.fate && k.home === row.site && k.homeNo !== undefined && k.homeNo === row.home && k.id !== row.id) out.push(`${k.bandName} hold ${k.name}, and ask ${k.asked} copper we do not have.`);
  if (pl?.strike && pl.strike.until > day && row.faction === pl.strike.guild) out.push(`The guild has shut its workshops over ${pl.strike.why}. We stand at the hall till they listen.`);
  const s = realm.settlements[row.site];
  const court = s ? courtAt(realm, s, day) : undefined;
  if (court) out.push(`The crown's judge, ${court.judgeName}, sits here this week. The whole place has come to see.`);
  const hero = outlawsNear(st, row.site).find((o) => o.hero);
  if (hero) out.push(`They say ${hero.name}, out in the woods, robs the rich and gives to the poor.`);
  const rd = roadsFrom(realm, row.site)[0];
  if (rd && rd.danger >= JUS.deadlyAt()) out.push(`Nobody takes the road to ${realm.settlements[rd.to]?.name ?? "the next place"} these days; it is death to travel it.`);
  if (pl && day - pl.week < 7 && pl.smashed.length > 0) out.push("The gangs smashed a shop's window this week, for not paying them.");
  return out;
}
