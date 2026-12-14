import { config } from "../../config.js";
import { addGrievance } from "../chatter/grievance.js";
import { realmNews } from "../realm/log.js";
import { balanceOf, transfer } from "../realm/ledger.js";
import type { Realm, Settlement } from "../realm/types.js";
import { byIdOrder, type ScCtx } from "./ctx.js";
import { clamp, colourOf, count, nextId, note, peekStatecraft, SC, scUnit, statecraftPart, type LordFeud } from "./state.js";

const WHYS = ["a strip of land both claim", "an insult at a feast", "a marriage refused", "a mill on the boundary stream", "hunting rights in the wood between"];

const lordOf = (realm: Realm, s: Settlement) => {
  const f = s.leader ? realm.figures[s.leader] : undefined;
  return f?.alive && (f.role === "lord" || f.role === "noble" || f.role === "mayor" || f.role === "village head") ? f : undefined;
};

/**
 * G12 lords' private feuds, the realm's part (once a week): two neighbouring lords of one crown fall out over land, an insult or a match
 * (more often while the ruler is away on progress: G13); after enough raids the crown steps in and fines the one who began it (coin from
 * their place's coffers to the capital's, within the books), or the feud dies with a lord or after a year.
 */
export function feudsRealmWeek(realm: Realm, day: number, away: ReadonlySet<string>): void {
  const st = statecraftPart(realm);
  const open = Object.values(st.feuds).filter((f) => f.ended === undefined);
  for (const f of open.sort(byIdOrder)) {
    const a = realm.settlements[f.a];
    const b = realm.settlements[f.b];
    const la = realm.figures[f.lordA];
    const lb = realm.figures[f.lordB];
    if (!a || !b || !la?.alive || !lb?.alive || a.kingdom !== b.kingdom || day - f.since > config.daysPerYear) {
      f.ended = day;
      f.how = "it died away";
      continue;
    }
    if (f.raids >= SC.feudStep()) {
      const k = a.kingdom ? realm.kingdoms[a.kingdom] : undefined;
      const fine = Math.min(20, balanceOf(realm, `s:${a.id}`));
      const paid = k ? transfer(realm, `s:${a.id}`, `s:${k.capital}`, fine, `a fine for the feud with ${lb.name}`, undefined, day) : 0;
      f.ended = day;
      f.how = `the crown stepped in${paid > 0 ? `, and fined ${la.name} ${paid} copper` : ""}`;
      realmNews(realm, day, a.id, "politics", `The crown has ended the feud between ${la.name} of ${a.name} and ${lb.name} of ${b.name}${paid > 0 ? `; ${la.name} pays a fine of ${paid}` : ""}.`, 2, [la.name, lb.name]);
      count(realm, "feuds-settled");
      note(realm, day, a.id, `feud with ${b.name} ended by the crown`);
    }
  }
  const busy = new Set(Object.values(st.feuds).filter((f) => f.ended === undefined).flatMap((f) => [f.a, f.b]));
  for (const k of Object.values(realm.kingdoms).filter((x) => !x.fallen).sort(byIdOrder)) {
    const chance = SC.feud() * (away.has(k.id) ? 2 : 1);
    if (scUnit(realm, "feud", k.id, day) >= chance) continue;
    const places = Object.values(realm.settlements)
      .filter((s) => s.kingdom === k.id && s.id !== k.capital && !s.way && !s.abandoned && !s.fallen && !busy.has(s.id) && lordOf(realm, s))
      .sort(byIdOrder);
    let pair: [Settlement, Settlement] | null = null;
    for (const s of places) {
      const t = places.find((x) => x.id !== s.id && s.roads.includes(x.id));
      if (t) {
        pair = [s, t];
        break;
      }
    }
    if (!pair) continue;
    const [a, b] = pair;
    const la = lordOf(realm, a)!;
    const lb = lordOf(realm, b)!;
    const why = WHYS[Math.floor(scUnit(realm, "feud-why", a.id, b.id, day) * WHYS.length)]!;
    const f: LordFeud = { id: nextId(realm, "feud"), a: a.id, b: b.id, lordA: la.id, lordB: lb.id, why, since: day, raids: 0, colourA: colourOf(realm, la.name), colourB: colourOf(realm, lb.name) };
    st.feuds[f.id] = f;
    busy.add(a.id);
    busy.add(b.id);
    realmNews(realm, day, a.id, "politics", `${la.name} of ${a.name} and ${lb.name} of ${b.name} are at feud over ${why}.`, 2, [la.name, lb.name]);
    count(realm, "feuds");
    note(realm, day, a.id, `${la.name} feuds with ${lb.name} over ${why}`);
  }
}

/**
 * G12 lords' private feuds, a place's week: the other lord's retainers may ride in and burn a barn or two (a farm household's: stores lost,
 * the household holds it against the lord who sent them). Nobody is killed (N22: private feuds must not raise the death rate). Shown:
 * burned barns (a few weeks), and armed retainers riding between the manors.
 */
export function feudsWeek(c: ScCtx): void {
  const { realm, s, day, pl } = c;
  pl.burned = pl.burned.filter((x) => x.until > day);
  const st = statecraftPart(realm);
  // The place hears of a feud begun or ended this week (its own lord's part in it).
  for (const f of Object.values(st.feuds).filter((x) => x.a === s.id || x.b === s.id).sort(byIdOrder)) {
    const ours = realm.figures[f.a === s.id ? f.lordA : f.lordB];
    if (!ours) continue;
    if (day - f.since < 7 && f.since < day) c.evt("lord-feud", ours.person ?? ours.id, `feud:${f.id}:${s.id}`, `${ours.name} of ${s.name} is at feud with ${realm.figures[f.a === s.id ? f.lordB : f.lordA]?.name ?? "a neighbour"} over ${f.why}`, 3, { why: f.why });
    if (f.ended !== undefined && day - f.ended < 7 && f.ended < day) c.evt("feud-settled", ours.person ?? ours.id, `feud-end:${f.id}:${s.id}`, `The feud of ${ours.name} of ${s.name} is over: ${f.how ?? "it ended"}`, 2);
  }
  for (const f of Object.values(st.feuds).filter((x) => x.ended === undefined && (x.a === s.id || x.b === s.id)).sort(byIdOrder)) {
    const theirs = f.a === s.id ? f.lordB : f.lordA;
    const lord = realm.figures[theirs];
    const from = realm.settlements[f.a === s.id ? f.b : f.a];
    if (!lord?.alive || !from) continue;
    if (scUnit(realm, "feud-raid", f.id, s.id, day) >= SC.feudRaid()) continue;
    const farms = c.adults.filter((r) => r.home !== null && (r.job === "farmer" || r.job === "herder" || r.job === "labourer")).sort(byIdOrder);
    const hit = farms.filter((r) => scUnit(realm, "barn", f.id, r.id, day) < 0.5).slice(0, 2);
    if (hit.length === 0 && farms[0]) hit.push(farms[0]);
    for (const r of hit) {
      pl.burned.push({ lot: r.home!, until: day + 28 });
      addGrievance(c.store, { who: r.id, against: lord.person ?? lord.id, cause: `barn:${f.id}`, weight: 0.4, day });
      c.evt("barn-burned", r.id, `barn:${f.id}:${r.id}:${day}`, `${lord.name}'s retainers rode in from ${from.name} and burned ${r.name}'s barn`, 3, { why: f.why });
    }
    s.food = clamp(s.food - 2 * Math.max(1, hit.length), 0, 100);
    pl.retainers = { colour: f.a === s.id ? f.colourB : f.colourA, to: from.id };
    f.raids++;
    count(realm, "barns-burned", Math.max(1, hit.length));
    note(realm, day, s.id, `${lord.name}'s men burned ${hit.length} barn(s)`);
  }
  pl.burned = pl.burned.slice(-6);
}

/** The open feud a place is in (the view and the talk). */
export const feudOf = (realm: Realm, site: string): LordFeud | undefined => Object.values(peekStatecraft(realm)?.feuds ?? {}).find((f) => f.ended === undefined && (f.a === site || f.b === site));
