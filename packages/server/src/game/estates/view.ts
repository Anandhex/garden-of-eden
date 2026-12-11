import type { PersonRow } from "../../store/peopleStore.js";
import { config } from "../../config.js";
import type { Realm } from "../realm/types.js";
import { GOOD_DEFS } from "../trade/goods.js";
import { marriagePayment, peekEstates } from "./state.js";

/**
 * Land, money and class (N97) as it is seen: a place's collectors, bailiffs, evicted families, fences, moneylender, counting house, clerk,
 * snares and hunt, shop signs, guild funeral, scandal and the royal arms of a charter (`locale.estates`, drawn by the client's
 * iso/estates.ts); a townsperson's household purse and debts in their hover text, a "fine coat" on an official who skims (G4), and the
 * lines their talk sheet carries. Read-only: only peeks at the realm.
 */
export interface LocaleEstates {
  /** Homes (building ids) the rent collector and the tax collector (with two guards) are calling at. */
  rent: number[];
  tax: number[];
  /** The taxes are farmed out here (the collector squeezes). */
  farmed?: boolean;
  /** Homes bailiffs are carrying goods out of. */
  bailiff: number[];
  /** Homes of families put out on the road. */
  evicted: number[];
  /** Plots of the commons fenced in (hedges and fences at the edge of the place). */
  enclosed: number;
  /** The moneylender's house (a guard at the door). */
  lender?: number;
  /** A merchant house's counting house stands here (cities), and whether it has fallen. */
  counting?: { fallen: boolean };
  /** A clerk with a ledger counts hearths door to door. */
  clerk?: boolean;
  /** Poachers' snares in the woods, and the lord's hunting party. */
  snares: number;
  hunt?: boolean;
  /** Shops with a family's sign over the door. */
  signs: number[];
  /** A guild funeral (members in their colours), and a scandal cried in the square. */
  funeral?: boolean;
  scandal?: boolean;
  /** The royal arms over the house of a good granted by charter ("salt"). */
  charter?: string;
  /** A tax revolt (people with staves). */
  revolt?: boolean;
}

export function localeEstates(realm: Realm | null | undefined, site: string | null | undefined, day: number): LocaleEstates | null {
  if (!config.society.estates || !realm || !site) return null;
  const e = peekEstates(realm);
  const pl = e?.places[site];
  const s = realm.settlements[site];
  if (!e || !pl || !s) return null;
  // The collectors are about on the first three days after the place's week; the bailiffs and the hunt likewise.
  const fresh = (pl.seen ?? -99) >= day - 3;
  const house = Object.values(e.houses).find((h) => h.site === site);
  const crown = s.kingdom ? e.crowns[s.kingdom] : undefined;
  // G4: an audit's scandal cried in the square, from the realm's news of the past week.
  const scandal = (pl.scandal ?? 0) > day || realm.news.some((n) => n.at === site && n.kind === "office" && n.day >= day - 7 && /audit/.test(n.text));
  const out: LocaleEstates = {
    rent: fresh ? pl.rent.slice(0, 6) : [],
    tax: fresh ? pl.tax.slice(0, 6) : [],
    ...(fresh && pl.farmed ? { farmed: true } : {}),
    bailiff: fresh ? pl.bailiff.slice(0, 4) : [],
    evicted: pl.evicted.filter((x) => x.until > day).map((x) => x.home),
    enclosed: pl.enclosed,
    ...(pl.lender !== undefined ? { lender: pl.lender } : {}),
    ...(house || ((s.kind === "city" || s.kind === "capital") && Object.keys(crown?.debts ?? {}).length > 0) ? { counting: { fallen: !!house?.fallen } } : {}),
    ...((pl.clerk ?? 0) > day ? { clerk: true } : {}),
    snares: Math.min(6, pl.snares),
    ...((pl.hunt ?? 0) > day ? { hunt: true } : {}),
    signs: pl.signs,
    ...((pl.funeral ?? 0) > day ? { funeral: true } : {}),
    ...(scandal ? { scandal: true } : {}),
    ...(crown?.charter && (s.kind !== "hamlet" && s.kind !== "village") ? { charter: crown.charter.good } : {}),
    ...((pl.revolt ?? 0) > day ? { revolt: true } : {}),
  };
  const any = out.rent.length || out.tax.length || out.bailiff.length || out.evicted.length || out.enclosed || out.lender !== undefined || out.counting || out.clerk || out.snares || out.hunt || out.signs.length || out.funeral || out.scandal || out.charter || out.revolt;
  return any ? out : null;
}

/** What shows of a townsperson's household purse (E23), class (P8) and office (G4): words for the hover text and tags for the body. */
export function folkPurse(realm: Realm | null | undefined, id: string, site: string, home: number | null): { words: string[]; tags: string[] } | null {
  if (!config.society.estates || !realm) return null;
  const e = peekEstates(realm);
  if (!e) return null;
  const words: string[] = [];
  const tags: string[] = [];
  const p = home !== null ? e.purses[`hh:${site}:${home}`] : undefined;
  if (p) words.push(`household purse ${Math.max(0, p.coin)}c${p.debt > 0 ? `, owes ${p.debt}c` : ""}`);
  const r = e.ranks[id];
  if (r) words.push(r.why);
  const skims = Object.values(realm.offices ?? {}).some((o) => o.holder === id && o.row && o.took > 20);
  if (skims) {
    tags.push("fine_coat");
    words.push("a fine new coat");
  }
  return words.length || tags.length ? { words, tags } : null;
}

/** A talking person's lines about money, land and rank, for their talk sheet. */
export function estatesTalkLines(realm: Realm | null | undefined, row: Pick<PersonRow, "id" | "site" | "home" | "cls" | "gender" | "spouse"> | null, day: number): string[] {
  if (!config.society.estates || !realm || !row) return [];
  const e = peekEstates(realm);
  if (!e) return [];
  const out: string[] = [];
  const p = row.home !== null ? e.purses[`hh:${row.site}:${row.home}`] : undefined;
  if (p) {
    out.push(`Your household has ${Math.max(0, p.coin)} copper laid by; last week ${p.inc} came in and ${p.out} went out${p.rent ? `, ${p.rent} of it rent` : ""}${p.tax ? `, ${p.tax} the tax` : ""}.`);
    if (p.debt > 0) out.push(`You owe ${p.debt} copper${p.lender?.startsWith("temple:") ? " to the temple" : p.lender ? " to a moneylender" : ""}${p.missed >= 3 ? ", you are weeks behind, and you fear the bailiffs" : ""}.`);
    if (p.short) out.push(`You are saving for your daughter's dowry; "what she brings" is all the talk, and she must wait until it is ready.`);
    if (p.ox) out.push("You bought an ox, and the ploughing is easier for it.");
  }
  const r = e.ranks[row.id];
  if (r && day - r.day < 3 * config.daysPerYear) out.push(`You ${r.why}, and were a ${r.from} before; you are a ${r.to} now, and people treat you so.`);
  const s = realm.settlements[row.site];
  const c = s?.kingdom ? e.crowns[s.kingdom] : undefined;
  if (c && c.purity < 0.95) out.push(`The king's bad silver: the new coins are thin, you bite them before you take them, and prices have risen.`);
  if (c?.charter) out.push(`The ${GOOD_DEFS[c.charter.good as keyof typeof GOOD_DEFS]?.word ?? c.charter.good} is ${c.charter.name}'s alone by royal charter, and dearer for it; people hate it.`);
  const pl = e.places[row.site];
  if (pl?.farmed) out.push("The taxes here are farmed out, and the farmer's men squeeze harder than the crown's ever did.");
  if ((pl?.revolt ?? 0) > day) out.push("The people here drove off the tax collector, and everyone waits for what the lord will do.");
  if (pl && pl.evicted.some((x) => x.until > day)) out.push(`A family here was put out on the road for the rent.`);
  if (pl && pl.enclosed > 0) out.push(`The lord has fenced in ${pl.enclosed === 1 ? "a piece" : "pieces"} of the common pasture.`);
  const pay = s ? marriagePayment(realm, s.id) : "none";
  if (pay !== "none" && row.gender === "female" && !row.spouse) out.push(pay === "dowry" ? "A bride here brings a dowry to her husband's house." : "Here a groom's family pays a bride-price to the bride's.");
  return out;
}
