import { config } from "../../config.js";
import { mint } from "../realm/ledger.js";
import { realmNews } from "../realm/log.js";
import { policyAt, rulerLean, setPolicy } from "../realm/policy.js";
import type { Realm } from "../realm/types.js";
import { stockOf, takeStock } from "../trade/model.js";
import { byIdOrder, neighbours, POOR, purseMove, RICH, type CoCtx } from "./ctx.js";
import { COM, commonsPart, coUnit, count, note, peekCommons, placeCo } from "./state.js";

/** The court's colours and cuts that come and go. */
export const COLOURS = ["#7a1f3d", "#1f3d7a", "#2f6b3a", "#c8a040", "#5a2a6a", "#d86a2a", "#202020", "#e8e0d0"];
export const CUTS = ["tall hennin", "liripipe hood", "short doublet", "long houppelande", "slashed sleeves", "pointed shoes"];

/**
 * E15 luxury and fashion (N104). Now and then the court at a crown's seat takes up a new fashion (a colour and a cut); it travels down the
 * roads to the next places over the months (as `caughtFashion`, taken up there on their own week). Where it is, the rich households buy
 * silk, spice and fine cloth from the place's merchants (purse to purse, and a unit of luxuries from the market), and after a while the
 * commons copy it, unless the crown's sumptuary law (N74) keeps silk and the court's colours for the high-born: then a commoner caught in
 * them is fined (the fine minted into the place's coffers, as N97 has a household's payments). A proud ruler who sees commoners in silk may
 * bring in the law. Shown: the colours and cuts of the rich (and later the commons) in the view, changing over the years by place and class.
 */
export function fashionRealmWeek(realm: Realm, day: number): void {
  const st = commonsPart(realm);
  // A new fashion at court.
  for (const k of Object.values(realm.kingdoms).sort((a, b) => (a.id < b.id ? -1 : 1))) {
    if (k.fallen || !realm.settlements[k.capital]) continue;
    const f = st.fashions[k.id];
    if (f && day - f.since < 48 * 7) continue;
    if (coUnit(realm, "fashion", k.id, day) >= COM.fashion()) continue;
    const colour = COLOURS[Math.floor(coUnit(realm, "fashion-colour", k.id, day) * COLOURS.length)]!;
    const cut = CUTS[Math.floor(coUnit(realm, "fashion-cut", k.id, day) * CUTS.length)]!;
    st.fashions[k.id] = { colour, cut, since: day };
    const pl = placeCo(realm, k.capital);
    pl.fashion = { colour, cut, since: day, commons: false };
    count(realm, "fashions");
    note(realm, day, k.capital, `the court has taken up the ${cut}`);
    realmNews(realm, day, k.capital, "life", `At the court of ${k.name}, everyone who is anyone wears the ${cut} this season.`, 1, [k.name]);
  }
  // Carried down the roads (taken up there next week).
  for (const id of Object.keys(st.places).sort()) {
    const s = realm.settlements[id];
    const f = st.places[id]!.fashion;
    if (!s || !f || f.since >= day || s.abandoned) continue;
    for (const n of neighbours(realm, s)) {
      const np = placeCo(realm, n.id);
      if ((np.fashion && np.fashion.since >= f.since) || np.caughtFashion || coUnit(realm, "fashion-spread", id, n.id, day) >= COM.fashionSpread()) continue;
      np.caughtFashion = { colour: f.colour, cut: f.cut, from: id, day };
    }
  }
  // A proud ruler who hears of commoners in silk brings in a sumptuary law.
  for (const k of Object.values(realm.kingdoms).sort((a, b) => (a.id < b.id ? -1 : 1))) {
    if (k.fallen || policyAt(realm, k.capital, "sumptuary", day) === "enforced") continue;
    const copied = Object.entries(st.places).some(([id, p]) => p.fashion?.commons && realm.settlements[id]?.kingdom === k.id);
    if (!copied || rulerLean(realm, k).proud < 0.6 || coUnit(realm, "sumptuary", k.id, day) >= 0.05) continue;
    if (setPolicy(realm, k.id, "sumptuary", "enforced", day, "commoners are dressing like lords")) count(realm, "sumptuary-laws");
  }
}

export function fashionWeek(c: CoCtx): void {
  const { realm, s, day, pl } = c;
  if (pl.caughtFashion && pl.caughtFashion.day < day) {
    const cf = pl.caughtFashion;
    delete pl.caughtFashion;
    pl.fashion = { colour: cf.colour, cut: cf.cut, since: day, from: cf.from, commons: false };
    const rich = c.adults.filter((r) => RICH.has(r.cls)).sort(byIdOrder)[0];
    if (rich) c.evt("fashion-taken", rich.id, `fashion:${s.id}:${day}`, `${rich.name} was the first in ${s.name} seen in the ${cf.cut}, the fashion from ${realm.settlements[cf.from]?.name ?? "the capital"}`, 1);
    count(realm, "fashions-carried");
  }
  const f = pl.fashion;
  delete pl.fined;
  if (!f) return;
  // The rich buy silk and fine cloth from a merchant here (purse to purse; a unit of luxuries off the market).
  const merchant = c.households.find((h) => h.rows.some((r) => r.cls === "merchant" || r.job === "merchant" || r.job === "tailor"));
  const buyers = c.households.filter((h) => h !== merchant && h.rows.some((r) => RICH.has(r.cls)) && (c.purseOf(h.key)?.coin ?? 0) >= COM.silk() * 3);
  for (const h of buyers.slice(0, 3)) {
    if (coUnit(realm, "silk", h.key, day) >= 0.3) continue;
    if (merchant) purseMove(c, h.key, merchant.key, COM.silk());
    if (config.society.trade && stockOf(realm, s.id, "luxuries") >= 1) takeStock(realm, s.id, "luxuries", 1);
    count(realm, "silk-bought");
  }
  // After some months the commons copy it, unless the law forbids.
  const banned = policyAt(realm, s.id, "sumptuary", day) === "enforced";
  if (!f.commons && day - f.since >= 8 * 7) {
    f.commons = true;
    note(realm, day, s.id, `even the commons wear the ${f.cut} now`);
  }
  if (f.commons && banned) {
    const caught = c.households.filter((h) => h.rows.every((r) => POOR.has(r.cls)) && (c.purseOf(h.key)?.coin ?? 0) >= COM.fine()).sort((a, b) => coUnit(realm, "fined", a.key, day) - coUnit(realm, "fined", b.key, day))[0];
    if (caught && coUnit(realm, "fine", s.id, day) < 0.2) {
      const p = c.purseOf(caught.key)!;
      p.coin -= COM.fine();
      mint(realm, `s:${s.id}`, COM.fine(), `sumptuary fine at ${s.name}`, undefined, day);
      pl.fined = day;
      count(realm, "sumptuary-fines");
      c.evt("sumptuary-fined", caught.head.id, `fined:${s.id}:${day}`, `${caught.head.name} was fined ${COM.fine()} copper for wearing the ${f.cut} like a lord`, 1, { why: "the sumptuary law" });
    }
  }
}

/** What a person of this class wears here now (E15): the fashion's colour and cut, if their class wears it. */
export function wornBy(realm: Realm, site: string, cls: string): { colour: string; cut: string } | null {
  const f = peekCommons(realm)?.places[site]?.fashion;
  if (!f) return null;
  if (RICH.has(cls)) return { colour: f.colour, cut: f.cut };
  if (f.commons && policyAt(realm, site, "sumptuary") !== "enforced") return { colour: f.colour, cut: f.cut };
  return null;
}
