import type { PersonRow } from "../../store/peopleStore.js";
import { config } from "../../config.js";
import { giftOf } from "../magic/model.js";
import { realmNews } from "../realm/log.js";
import { neighbours } from "../realm/generate.js";
import { policyAt } from "../realm/policy.js";
import { addGrievance } from "../chatter/grievance.js";
import { temperOf } from "../chatter/person.js";
import { killPerson } from "../people/index.js";
import { departHouseholds } from "../people/migration.js";
import { inDrought } from "../disaster/model.js";
import { seasonOf, yearNo } from "../weather.js";
import type { WeekCtx } from "./ctx.js";
import { ready } from "./ctx.js";
import { clamp, count, DEV, devDice, devotionPart, devUnit, note, r2, type Hunt } from "./state.js";

/**
 * H3 scapegoats and witch hunts (N99). A place keeps a running sense of its bad luck (`luck`, 0..1): hunger, sickness, a poor harvest,
 * drought (N86), raids and beasts, and its fear (N36 mood). When it runs high and the place is afraid, the zealous look for someone to
 * blame: the hedge witch (N51), a herbalist, a believer of another faith (N50), or an outsider who came from elsewhere. A hunt follows: a
 * trial (a sorcery or heresy case before the law, N48), a flight (the household leaves down the road), a lynching (rare: the mob kills
 * them; a holy one so killed may be a martyr, H1) or, when cooler heads win, nothing. The house gets a mark daubed on its door.
 */
export function huntsWeek(c: WeekCtx): void {
  const { realm, store, s, day, sd } = c;
  const d = devotionPart(realm);
  const fear = sd.mood?.fear ?? 30;
  const signs =
    sd.famine * 0.5 +
    Math.min(0.4, sd.plague * 4) +
    (sd.harvest === "poor" && (seasonOf(day) === "autumn" || seasonOf(day) === "winter") ? 0.15 : 0) +
    (inDrought(realm, s.id, yearNo(day)) ? 0.15 : 0) +
    (sd.raided || sd.beasts ? 0.15 : 0) +
    (fear >= 60 ? 0.1 : 0) +
    // H8: a desecrated holy place's dread.
    ((c.pl.dread ?? 0) > day ? 0.15 : 0);
  c.pl.luck = r2(clamp(c.pl.luck * DEV.luckKeep() + signs * 0.5));
  const last = d.hunts[s.id];
  if (last && day - last.day < DEV.huntRest() * 7) return;
  if (c.pl.luck < DEV.blame() || fear < 50 || devUnit(realm, "hunt", s.id, day) >= DEV.hunt()) return;

  // Whom to blame.
  const persecutes = policyAt(realm, s.id, "heresy", day) === "persecute";
  const weigh = (r: PersonRow): [Hunt["as"], number] | null => {
    if (r.figure || r.job === "child" || r.cls === "noble" || r.cls === "royal") return null;
    if (giftOf(r)?.role === "hedge") return ["witch", 3];
    const f = c.faithOf(r);
    if (f && c.faith && f !== c.faith) return ["heretic", persecutes ? 3 : 1.5];
    if (r.job === "herbalist" || r.job === "healer") return ["herbalist", 1.5];
    if (r.origin) return ["outsider", 1];
    return null;
  };
  const pool = c.adults.map((r) => ({ r, w: weigh(r) })).filter((x): x is { r: PersonRow; w: [Hunt["as"], number] } => !!x.w);
  if (pool.length === 0) return;
  const rng = devDice(realm, "hunt-pick", s.id, day);
  const total = pool.reduce((a, x) => a + x.w[1], 0);
  let at = rng() * total;
  const pick = pool.find((x) => (at -= x.w[1]) < 0) ?? pool[0]!;
  const target = pick.r;
  const as = pick.w[0];
  const zealots = c.adults.filter((r) => r.id !== target.id && c.faithOf(r) === c.faith && c.devotionOf(r) >= 0.6).sort((a, b) => temperOf(b).temper * c.devotionOf(b) - temperOf(a).temper * c.devotionOf(a) || (a.id < b.id ? -1 : 1));
  const leader = zealots[0];
  if (!leader) return;
  const why = sd.plague > 0 ? "the sickness" : sd.famine > 0.3 ? "the hunger" : sd.harvest === "poor" ? "the failed harvest" : sd.raided ? "the raids" : "the run of bad luck";
  const blamedAs: Record<Hunt["as"], string> = { witch: "a witch", herbalist: "a poisoner with her herbs", heretic: "a heretic who angered the gods", outsider: "an outsider with the evil eye" };
  const mob = zealots.slice(0, 8).map((r) => r.id);
  c.evt("scapegoat", leader.id, `blame:${target.id}:${day}`, `${leader.name} stirred ${s.name} to blame ${target.name}, ${blamedAs[as]}, for ${why}`, 4, { target: target.id, witnesses: mob, why });
  addGrievance(store, { who: target.id, against: leader.id, cause: "scapegoat", weight: 0.6, day });

  // What follows.
  const u = rng();
  const lynch = 0.08 + (fear >= 80 ? 0.1 : 0) + ((sd.mood?.anger ?? 0) >= 70 ? 0.06 : 0) + (policyAt(realm, s.id, "punishments", day) === "harsh" ? 0.04 : 0);
  let outcome: Hunt["outcome"] = u < lynch ? "lynched" : u < lynch + 0.45 && config.society.trials ? "trial" : u < lynch + 0.72 ? "fled" : "spared";
  if (outcome === "trial") {
    const crime = as === "heretic" ? "heresy" : "sorcery";
    store.records.put({ id: `case:${crime}:${target.id}:${day}`, kind: "case", site: s.id, a: leader.id, b: target.id, since: day, status: "open", ended: null, data: { crime, accused: target.id, accuser: leader.id, witnesses: mob.slice(0, 4) } });
  } else if (outcome === "lynched") {
    if (killPerson(realm, store, target.id, { cause: "murder", day, killer: leader.id, note: `killed by a mob in ${s.name} as ${blamedAs[as]}` })) {
      c.evt("lynching", leader.id, `lynch:${target.id}`, `A mob led by ${leader.name} killed ${target.name} in ${s.name}, blamed for ${why}`, 6, { target: target.id, witnesses: mob });
      realmNews(realm, day, s.id, "crime", `A mob in ${s.name} killed ${target.name} as ${blamedAs[as]}, blaming them for ${why}.`, 5, [s.name], { why: `fear after ${why}` });
    } else outcome = "spared";
  } else if (outcome === "fled") {
    const to = neighbours(realm, s.id).filter((n) => !n.fallen && !n.way && n.food > 20).sort((a, b) => (a.id < b.id ? -1 : 1))[0];
    const house = c.rows.filter((x) => x.home === target.home && x.home !== null && !x.figure).map((x) => x.id);
    const gone = to && house.length && ready(store, realm, to.id, day) ? departHouseholds({ realm, store }, s, to, house.length, devDice(realm, "hunt-flee", target.id, day), day, { only: new Set(house), purpose: `fleeing ${s.name}, blamed for ${why}` }) : 0;
    if (gone > 0 && to) {
      s.population = store.people.livingCount(s.id);
      to.population = store.people.livingCount(to.id);
    } else outcome = "spared";
  }
  d.hunts[s.id] = { site: s.id, target: target.id, name: target.name, why, as, outcome, day, ...(target.home !== null ? { home: target.home } : {}) };
  if (outcome !== "lynched") realmNews(realm, day, s.id, "faith", `${s.name} turned on ${target.name}, blamed as ${blamedAs[as]} for ${why}${outcome === "trial" ? "; they are to stand trial" : outcome === "fled" ? "; the family fled" : ""}.`, 3, [s.name], { why });
  c.pl.luck = 0.2;
  count(realm, `hunt-${outcome}`);
  note(realm, day, s.id, `${target.name} blamed (${as}) for ${why}: ${outcome}`);
}
