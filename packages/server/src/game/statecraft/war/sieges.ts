import { realmNews } from "../../realm/log.js";
import { balanceOf, sink, transfer } from "../../realm/ledger.js";
import type { Realm } from "../../realm/types.js";
import { moated } from "../../works/model.js";
import { peekArmies } from "../../war/armies.js";
import { campOfArmy, STARVED } from "../../war/campaign.js";
import { byIdOrder, type ScCtx } from "../ctx.js";
import { clamp, count, note, peekStatecraft, r2, SC, scUnit, statecraftPart, type Siege } from "../state.js";

/** The attackers' army besieging a place now (N55 camps), if any. */
export function besiegerOf(realm: Realm, site: string) {
  for (const a of peekArmies(realm)) {
    if (a.status === "disbanded" || a.side !== "attackers") continue;
    const w = realm.wars.find((x) => x.id === a.war);
    const c = campOfArmy(a);
    if (w && w.end === undefined && c?.siege?.site === site) return { army: a, camp: c, war: w };
  }
  return null;
}

/**
 * W1 sieges that take time (N101). N55's camps besiege a walled place and it eats its stores (war/campaign.ts); this makes the siege a
 * process the place lives week by week. Its granary rations the stores (a level of granary gives back a little each week, so a town with
 * one holds out longer); its walls slow the miners digging under them (a breach when the mines are done: the attackers press, the war's
 * score moves their way); the garrison sallies out now and then (the camp's heart and wagons suffer); the townsfolk go hungry. When the camp
 * goes the terms are told: the place surrendered (starved), was sacked (breached and taken: coffers and goods lost), bought the besiegers
 * off (a ransom from its coffers to the attacker's capital), or the siege was lifted. Nobody extra is killed here (N22: sieges must not
 * raise the death rate much). Shown: the camp round the town with its engines and smoke, the mines and the breach, starving townsfolk.
 */
export function siegesWeek(c: ScCtx): void {
  const { realm, s, day, pl } = c;
  const st = statecraftPart(realm);
  const cur = st.sieges[s.id] && !st.sieges[s.id]!.terms ? st.sieges[s.id] : undefined;
  const b = besiegerOf(realm, s.id);
  if (!b) {
    pl.starving = false;
    if (cur) endSiege(c, cur);
    return;
  }
  const sg: Siege = cur && cur.war === b.war.id ? cur : (st.sieges[s.id] = { site: s.id, army: b.army.id, war: b.war.id, since: b.camp.siege!.since, mines: 0, sallies: 0, began: Math.round(s.food), starved: 0 });
  if (sg.since >= day) return;
  // The granary rations the stores.
  const granary = s.buildings.granary ?? 0;
  if (granary > 0) s.food = clamp(s.food + SC.ration() * granary, 0, 100);
  pl.starving = s.food < 30;
  // The mines under the wall.
  // Nobody digs under a wet moat quickly (N135).
  const walls = Math.max(1, s.buildings.walls ?? 1) + (moated(s) ? 3 : 0);
  if (sg.breach === undefined) {
    sg.mines = r2(Math.min(1, sg.mines + SC.mine() / walls));
    if (sg.mines >= 1) {
      sg.breach = day;
      b.camp.morale = Math.min(100, b.camp.morale + 15);
      b.war.score = Math.max(-100, Math.min(100, b.war.score + 8));
      const guard = c.adults.find((r) => r.job === "guard") ?? c.adults[0];
      if (guard) c.evt("walls-breached", guard.id, `breach:${s.id}:${sg.war}`, `The besiegers' mines brought down a stretch of ${s.name}'s wall`, 4, { why: "the siege" });
      realmNews(realm, day, s.id, "siege", `The walls of ${s.name} are breached: the besiegers' mines brought a stretch down.`, 4, [s.name]);
      count(realm, "breaches");
      note(realm, day, s.id, "the wall breached");
    }
  }
  // A sally.
  if (scUnit(realm, "sally", s.id, day) < SC.sally()) {
    sg.sallies++;
    b.camp.morale = Math.max(0, b.camp.morale - 5);
    b.camp.supply = Math.max(0, b.camp.supply - 2);
    const lead = c.adults.filter((r) => r.job === "guard" || r.job === "knight").sort(byIdOrder)[0];
    if (lead) c.evt("siege-sally", lead.id, `sally:${s.id}:${day}`, `${lead.name} led a sally out of ${s.name} by night and fired the besiegers' wagons`, 3);
    count(realm, "sallies");
  }
  if (pl.starving) sg.starved++;
}

/** The camp has gone: the terms, told. */
function endSiege(c: ScCtx, sg: Siege): void {
  const { realm, s, day } = c;
  const w = realm.wars.find((x) => x.id === sg.war);
  const attacker = w?.attackers.find((p) => p.startsWith("k:"))?.slice(2);
  const taken = !!attacker && s.kingdom === attacker;
  let kind: NonNullable<Siege["terms"]>["kind"] = "lifted";
  let words = `the siege of ${s.name} was lifted`;
  if (taken && sg.breach !== undefined && s.food >= STARVED()) {
    kind = "sack";
    const lost = sink(realm, `s:${s.id}`, Math.floor(balanceOf(realm, `s:${s.id}`) * 0.3), "sacked after the breach", undefined, day);
    s.prosperity = clamp(s.prosperity - 10, 0, 100);
    words = `${s.name} was sacked through the breach (${lost} copper of its coffers carried off)`;
  } else if (taken) {
    kind = "surrender";
    words = `${s.name}, starved, surrendered on terms`;
  } else if (w && w.end !== undefined && attacker && realm.kingdoms[attacker] && balanceOf(realm, `s:${s.id}`) >= 20) {
    kind = "ransom";
    const paid = transfer(realm, `s:${s.id}`, `s:${realm.kingdoms[attacker]!.capital}`, Math.min(40, Math.floor(balanceOf(realm, `s:${s.id}`) / 3)), `the ransom of ${s.name} to lift the siege`, undefined, day);
    words = `${s.name} paid ${paid} copper to see the besiegers off`;
  }
  sg.terms = { day, kind };
  const head = c.adults.find((r) => r.job === "elder" || r.job === "guard") ?? c.adults[0];
  if (head) c.evt("siege-terms", head.id, `terms:${s.id}:${sg.war}`, `After ${Math.max(1, Math.round((day - sg.since) / 7))} weeks: ${words}`, 4, { why: "the siege" });
  realmNews(realm, day, s.id, "siege", `${words[0]!.toUpperCase()}${words.slice(1)}.`, 3, [s.name]);
  count(realm, `sieges-${kind}`);
  note(realm, day, s.id, words);
}

/** The siege at a place (the view: the camp, engines, mines, a breach). */
export const siegeAt = (realm: Realm, site: string): Siege | undefined => {
  const sg = peekStatecraft(realm)?.sieges[site];
  return sg && !sg.terms ? sg : undefined;
};
