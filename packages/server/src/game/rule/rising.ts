import { pietyOf } from "../faith/piety.js";
import { unitFor } from "../dice.js";
import type { Kingdom, Realm } from "../realm/types.js";
import { churchHead, claimantOf, creedOfAim, mayChange, type Aim } from "./change.js";
import { pressureOf } from "./pressure.js";
import { ruleStateOf } from "./model.js";
import { knob } from "../../catalog/tuning.js";

/**
 * Risings at a capital (N77 step 3, decision 2 "Revolution"): the N56 bands may now rise against the ruler of a kingdom at its capital, with a
 * higher bar than anywhere else: the kingdom is not just changed (two years' immunity, one change a season in the realm), the crown is weak or
 * the people angry, and the sworn and the sympathisers must outnumber the capital's guards and garrison by more than anywhere (`RISING_BAR`
 * where a place's bar is 1.5). The band's creed carries the form it would set up (`aim`), which rule/change.ts applies on a win.
 */
export const RISING_BAR = knob("rule.rising_bar", 2.5, [0, 10], "Risings at a capital (N77 step 3, decision 2 \"Revolution\"): the N56 bands may now rise against the ruler of a kingdom at its capital, with a higher bar than anywhere else: the kingdom is not just changed (two years' immunity, one change...");
/** Weakness and anger together (the crown's and the people's pressures) a kingdom needs before its capital may rise. */
export const RISING_PRESSURE = knob("rule.rising_pressure", 40, [0, 160], "Weakness and anger together (the crown's and the people's pressures) a kingdom needs before its capital may rise.", { int: true });

/** The kingdom a band's target rules, if the place is its capital and the target is its ruler. */
export function capitalRuledBy(realm: Realm, site: string, target: string): Kingdom | undefined {
  const k = Object.values(realm.kingdoms).find((x) => !x.fallen && x.capital === site && x.ruler === target);
  return k && realm.settlements[site]?.kingdom === k.id ? k : undefined;
}

/** May a band at a kingdom's capital rise on this day? Not within its immunity or the realm's season, and only under pressure. */
export function mayRiseAtCapital(realm: Realm, k: Kingdom, day: number): boolean {
  if (!mayChange(realm, k, day)) return false;
  const p = pressureOf(realm, k, day);
  return p.crown + p.people >= RISING_PRESSURE();
}

/**
 * What a band at a capital means to bring about, from who swore (most of them) and the pressures: serfs or slaves swearing want a council of all
 * the free and the unfree freed; the towns' strength a council of the guilds; the people's anger a council of the freeholders; a strong church in
 * a pious land the faith's rule; a kingdom that changed before the old laws; otherwise the crown for the band's leader (a new house).
 */
export function risingAim(realm: Realm, k: Kingdom, most: string, day: number, salt: string): Aim {
  const p = pressureOf(realm, k, day);
  if (most === "serf" || most === "slave") return { form: "council", franchise: "all_free", free: true };
  const options: Array<{ score: number; aim: Aim }> = [{ score: 10 + 10 * unitFor(realm.seed, "rising-aim", k.id, salt, "crown"), aim: { form: "crown" } }];
  if (p.towns >= 30) options.push({ score: p.towns + 10 * unitFor(realm.seed, "rising-aim", k.id, salt, "towns"), aim: { form: "council", franchise: "guilds" } });
  if (p.people >= 20) options.push({ score: p.people + 10 * unitFor(realm.seed, "rising-aim", k.id, salt, "people"), aim: { form: "council", franchise: "freeholders" } });
  if (p.church >= 50 && pietyOf(realm, k.id) >= 0.6 && churchHead(realm, k, day)) options.push({ score: p.church, aim: { form: "church" } });
  if ((ruleStateOf(realm).changes ?? []).some((c) => c.k === k.id && c.was && c.was.form !== (k.rule?.form ?? "crown"))) options.push({ score: 35, aim: { form: "old" } });
  if (claimantOf(realm, k)) options.push({ score: 25, aim: { form: "crown" } });
  return options.sort((a, b) => b.score - a.score)[0]!.aim;
}

/** A band's creed with what it stands for added, for a band at a capital (the model may word it afterwards: the aim is kept on the band). */
export const creedWithAim = (creed: string, aim: Aim, leader: string, kingdom: string): string => `${creed}; for ${aim.form === "crown" ? "a new crown" : creedOfAim(aim, leader, kingdom)}`;
