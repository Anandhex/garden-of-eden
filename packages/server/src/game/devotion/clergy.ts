import { temperOf } from "../chatter/person.js";
import { crownOf as faithCrown } from "../faith/crown.js";
import { mint, sink } from "../realm/ledger.js";
import { realmNews } from "../realm/log.js";
import type { WeekCtx } from "./ctx.js";
import { firstName } from "./ctx.js";
import { count, DEV, devotionPart, devUnit, note, type Cleric } from "./state.js";

const RANKS: Cleric["rank"][] = ["priest", "canon", "bishop"];
/** The highest rank a place's church has room for: a canon of a town's church, a bishop's seat in a city. */
const topRank = (kind: string): number => (kind === "city" || kind === "capital" ? 2 : kind === "town" ? 1 : 0);

/**
 * H9 clergy careers and scandal (N99). A place's priests (townsfolk of the job) have careers: a parish priest may rise to a canon (in a
 * town) and to the bishop's seat (one to a city), by piety, by family (the well-born rise faster) and by coin: a greedy priest with money
 * buys the post (simony: the price minted into the church). Some keep a vice from the start (by their temper and the seed): a lover, or
 * a hand in the tithes (a copper or two a week sunk from the church into their household's purse). Each week a vice may come out: the
 * priest is stripped of the robes (they become a labourer), the church is shamed (N76 scandal), and the place sees it.
 */
export function clergyWeek(c: WeekCtx): void {
  const { realm, store, s, day } = c;
  const d = devotionPart(realm);
  delete c.pl.stripped;
  const church = c.faith ? realm.factions[c.faith] : undefined;
  if (!church) return;
  const priests = c.adults.filter((r) => r.job === "priest" && c.faithOf(r) === c.faith);
  const top = topRank(s.kind);
  for (const r of priests) {
    let cl = d.clergy[r.id];
    if (!cl) {
      const t = temperOf(r);
      const u = devUnit(realm, "vice", r.id);
      const vice: Cleric["vice"] | undefined = t.greed > 0.65 && u < 0.3 ? "tithes" : !r.spouse && u > 0.93 ? "lover" : undefined;
      cl = d.clergy[r.id] = { rank: "priest", site: s.id, since: day, ...(vice ? { vice } : {}) };
    }
    if (cl.stripped) continue;
    cl.site = s.id;
    const rank = RANKS.indexOf(cl.rank);
    // ---- A hand in the tithes ----
    if (cl.vice === "tithes") {
      const p = c.purseOf(r);
      const took = p ? sink(realm, `f:${church.id}`, 1 + (rank > 0 ? 1 : 0), `tithes gone missing in ${s.name}`, undefined, day) : 0;
      if (p) p.coin += took;
    }
    // ---- Found out ----
    if (cl.vice && devUnit(realm, "caught", r.id, day) < DEV.caught() * (cl.vice === "simony" ? 0.5 : 1)) {
      cl.stripped = day;
      store.people.update(r.id, { job: "labourer" });
      c.pl.stripped = firstName(r.name);
      const what = cl.vice === "lover" ? "kept a lover" : cl.vice === "tithes" ? "stole from the tithes" : "bought the office";
      const cs = faithCrown(realm);
      cs.scandal[church.id] = (cs.scandal[church.id] ?? 0) + (rank === 2 ? 1 : 0.5);
      c.evt("defrocked", r.id, `defrock:${r.id}`, `${r.name}, ${cl.rank} of ${s.name}, was found to have ${what} and was stripped of the robes before the people`, rank === 2 ? 5 : 3, { why: what });
      realmNews(realm, day, s.id, "faith", `${r.name}, ${cl.rank} of ${s.name}, was stripped of the robes: they ${what}.`, rank === 2 ? 4 : 2, [s.name, church.name], { why: what });
      count(realm, `defrocked-${cl.vice}`);
      note(realm, day, s.id, `${r.name} defrocked (${cl.vice})`);
      continue;
    }
    // ---- Rising ----
    if (rank >= top) continue;
    const holder = Object.entries(d.clergy).find(([id, x]) => x.site === s.id && x.rank === RANKS[rank + 1] && !x.stripped && store.people.get(id)?.death === null && id !== r.id);
    if (holder) continue;
    const p = c.purseOf(r);
    const t = temperOf(r);
    const buys = t.greed > 0.6 && (p?.coin ?? 0) >= 30;
    const pull = 1 + c.devotionOf(r) + (r.cls === "noble" || r.cls === "gentry" ? 1 : 0) + (buys ? 1.5 : 0);
    if (devUnit(realm, "clergy-rise", r.id, day) >= DEV.rise9() * pull) continue;
    if (buys && p) {
      p.coin -= 20;
      mint(realm, `f:${church.id}`, 20, `the price of a post in ${s.name}`, undefined, day);
      cl.vice ??= "simony";
    }
    cl.rank = RANKS[rank + 1]!;
    cl.since = day;
    c.evt("clergy-rise", r.id, `rise:${r.id}:${cl.rank}`, `${r.name} was made ${cl.rank === "bishop" ? `bishop of ${s.name}` : `a canon of ${s.name}`}${buys ? ", for a price, they whisper" : ""}`, cl.rank === "bishop" ? 3 : 2);
    if (cl.rank === "bishop") realmNews(realm, day, s.id, "faith", `${r.name} is made bishop of ${s.name}.`, 2, [s.name, church.name]);
    count(realm, `clergy-${cl.rank}`);
  }
}

/** The bishop seated in a place now (a row id and the cleric), for the view and the admin. */
export function bishopOf(d: { clergy: Record<string, Cleric> } | undefined, site: string): string | undefined {
  if (!d) return undefined;
  return Object.entries(d.clergy).find(([, x]) => x.site === site && x.rank === "bishop" && !x.stripped)?.[0];
}
