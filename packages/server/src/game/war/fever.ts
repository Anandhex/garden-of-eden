import { config } from "../../config.js";
import { unitFor } from "../dice.js";
import { seedOutbreak } from "../epidemic/day.js";
import { peekEpidemics } from "../epidemic/model.js";
import type { Realm } from "../realm/types.js";
import type { Army } from "./armies.js";
import { knob } from "../../catalog/tuning.js";

/**
 * Camp fever and the realm's epidemics (N55 with N61). The camp's sickness (`camp.sick`, war/campaign.ts) used to stay in the camp: it
 * killed soldiers and went nowhere. Now it is part of N61's outbreaks, both ways:
 *
 * - **A sick place sickens the camp.** An army camped at a place with an open outbreak takes some of it in (its share sick, by half).
 * - **A sick camp sickens the place.** A camp sick past `GIVE_AT` before or in a place may start the camp fever there: its sick and its lice
 *   among the place's people.
 * - **The soldiers bring it home.** When an army is stood down with fever in its camp, the places that sent it soldiers may get the fever,
 *   by how many they sent and how sick the camp was.
 *
 * Realm-level and from the realm's own numbers and dice, so a seed gives the same outbreaks however its places were lived. Outbreaks begun
 * this way carry the army's id (`camp`) for the admin, and an id of their own (`ob:<army>:<place>:<day>`) outside the realm's running count,
 * so the outbreaks that come after keep their ids and their dice.
 */
/** The camp's sickness past which it may pass the fever to the place it sits at, and the daily chance per point of sickness. */
export const GIVE_AT = knob("war.give_at", 0.2, [0, 1], "Camp fever and the realm's epidemics (N55 with N61). The camp's sickness (`camp.sick`, war/campaign.ts) used to stay in the camp: it killed soldiers and went nowhere. Now it is part of N61's outbreaks, both ways: - **A sick place...");
export const GIVE_DAILY = knob("war.give_daily", 0.06, [0, 1], "GIVE_DAILY in game/war/fever.ts");
/** How much of a place's sickness the camp takes in each day. */
export const CATCH = knob("war.catch", 0.5, [0, 1], "How much of a place's sickness the camp takes in each day.");
/** The camp's sickness under which the soldiers go home clean. */
export const HOME_AT = knob("war.home_at", 0.1, [0, 1], "The camp's sickness under which the soldiers go home clean.");
/** The disease a camp spreads: the camp fever (N61's `camp_fever`), which flares where the camp brings it and dies down within weeks. */
export const CAMP_DISEASE = "camp_fever";

const on = () => config.society.armies && config.society.epidemics;

/** The camps' day, after the campaign's: each arrived camp catches the sickness of its place, or passes its own on. */
export function campFeverRealmDay(realm: Realm, armies: readonly Army[], day: number): void {
  if (!on()) return;
  const open = (peekEpidemics(realm)?.outbreaks ?? []).filter((o) => o.ended === undefined);
  for (const a of armies) {
    const c = a.camp;
    if (a.status === "disbanded" || !c?.arrived) continue;
    const at = c.siege?.site ?? c.target;
    const s = at ? realm.settlements[at] : undefined;
    if (!s || s.abandoned) continue;
    const there = open.filter((o) => o.site === s.id).reduce((m, o) => Math.max(m, o.share), 0);
    if (there > 0) c.sick = Math.round(Math.min(0.5, (c.sick ?? 0) + there * CATCH()) * 1000) / 1000;
    const sick = c.sick ?? 0;
    if (sick < GIVE_AT() || open.some((o) => o.site === s.id && o.disease === CAMP_DISEASE)) continue;
    if (unitFor(realm.seed, "camp-gives", a.id, day) >= sick * GIVE_DAILY()) continue;
    const o = seedOutbreak(realm, s.id, CAMP_DISEASE, day, { via: `the fever in the camp of ${armyName(realm, a)} at ${s.name}`, id: `ob:${a.id}:${s.id}:${day}` }, 2 + Math.round(sick * 20));
    if (o) o.camp = a.id;
  }
}

/** An army stood down: if its camp was sick, the soldiers may carry the fever home to the places that sent them. Returns the places struck. */
export function feverGoesHome(realm: Realm, a: Army, day: number): string[] {
  if (!on()) return [];
  const sick = a.camp?.sick ?? 0;
  if (sick < HOME_AT()) return [];
  const sent = new Map<string, number>();
  for (const [site, n] of [...Object.entries(a.raised), ...Object.entries(a.hired ?? {})]) if (n > 0) sent.set(site, (sent.get(site) ?? 0) + n);
  const out: string[] = [];
  for (const [site, n] of [...sent].sort((x, y) => x[0].localeCompare(y[0]))) {
    // Each soldier home is a carrier by a third of the camp's sickness (the sick still on their feet).
    const chance = 1 - (1 - sick / 3) ** n;
    if (unitFor(realm.seed, "fever-home", a.id, site) >= chance) continue;
    const o = seedOutbreak(realm, site, CAMP_DISEASE, day, { via: `soldiers home from the fevered camp of ${armyName(realm, a)}`, id: `ob:${a.id}:${site}:${day}` }, Math.max(1, Math.round((n * sick) / 3)));
    if (!o) continue;
    o.camp = a.id;
    out.push(site);
  }
  return out;
}

function armyName(realm: Realm, a: Army): string {
  const p = a.party;
  if (p.startsWith("k:")) return realm.kingdoms[p.slice(2)]?.name ?? p;
  if (p.startsWith("s:")) return realm.settlements[p.slice(2)]?.name ?? p;
  return realm.factions[p.slice(2)]?.name ?? p;
}
