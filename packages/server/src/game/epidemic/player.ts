import type { PlayerState } from "../../npc/types.js";
import { unitFor } from "../dice.js";
import { fallIll, ILLNESSES, type IllnessId } from "../health.js";
import { realmNews, tally } from "../realm/log.js";
import type { Realm } from "../realm/types.js";
import { seedOutbreak } from "./day.js";
import { diseaseOf, gatesShut, outbreakAt, peekEpidemics, type Outbreak } from "./model.js";
import { knob } from "../../catalog/tuning.js";

/**
 * The player and the epidemics (N61 step 5): they can catch a sickness in a sick place, carry it where they go, and nurse the sick.
 *
 * - **Catching:** each day spent in a place with an open outbreak, a chance by the share sick there (more for a day spent nursing). Once
 *   over a disease they don't take it again for a long while.
 * - **Being ill:** the disease is an illness like N8.1's (its days, what it saps), and it costs HP each day by how deadly it is (halved
 *   when tended); it never kills the player outright (N49: setbacks, not game over), but it leaves them weak. A herb that cures it
 *   (kingsroot for the plague, feverfew for the pox, willow for the flux: N28's brewing) ends it; tending (a healer) halves the days.
 * - **Carrying:** while sick, a place they spend the day in that hasn't got it may catch it from them (an outbreak seeded "by" the player).
 * - **Nursing:** a few hours with the sick of a place (the `nurse` society op): fewer of them die for two days (more so with herbs, which
 *   are used up); the place remembers who came; the nurse risks catching it.
 *
 * All dice are hashed by the day and the place (`unitFor`), so a seeded game plays out the same.
 */

/** The epidemics' diseases that are illnesses the player can have. */
export const EPIDEMIC_ILLNESS: Readonly<Record<string, IllnessId>> = { plague: "plague", pox: "pox", flux: "flux", ague: "ague" };
const isEpidemic = (id: string | undefined): boolean => !!id && Object.values(EPIDEMIC_ILLNESS).includes(id as IllnessId);

/** A day among the people of a sick place counts as this many meetings with someone who may be sick; a day nursing as more. */
export const DAY_CONTACTS = knob("epidemic.day_contacts", 2, [0, 8], "A day among the people of a sick place counts as this many meetings with someone who may be sick; a day nursing as more.", { int: true });
export const NURSE_CONTACTS = knob("epidemic.nurse_contacts", 6, [0, 24], "NURSE_CONTACTS in game/epidemic/player.ts", { int: true });
/** Days the player is safe from a disease they came through. */
export const IMMUNE_DAYS = knob("epidemic.immune_days", 4 * 48, [0, 768], "Days the player is safe from a disease they came through.", { int: true });
/** A sick player gives it to a clean place they spend a day in with this chance. */
export const CARRY_CHANCE = knob("epidemic.carry_chance", 0.35, [0, 1], "A sick player gives it to a clean place they spend a day in with this chance.");
/** Herbs that serve for nursing (one is used up a time). */
export const NURSING_HERBS = ["wild herbs", "healing salve", "feverfew", "willow", "kingsroot", "sage", "elder"];
/** Days the nursing lasts. */
export const NURSE_DAYS = knob("epidemic.nurse_days", 2, [0, 8], "Days the nursing lasts.", { int: true });

interface PlayerSickness {
  /** Diseases come through, and the day they ended. */
  immune?: Record<string, number>;
  /** Outbreaks the player nursed in, and the last day. */
  nursed?: Record<string, number>;
  /** Places the player gave it to (outbreak ids). */
  carried?: string[];
}
const sickOf = (p: PlayerState): PlayerSickness => ((p.society ??= {}).sickness ??= {}) as PlayerSickness;
export const peekSickness = (p: Pick<PlayerState, "society">): PlayerSickness | undefined => p.society?.sickness as PlayerSickness | undefined;

const immuneTo = (p: PlayerState, disease: string, day: number): boolean => {
  const at = peekSickness(p)?.immune?.[disease];
  return at !== undefined && day - at < IMMUNE_DAYS();
};

/** The chance of catching it from an outbreak after so many contacts (a third of the sick are about and passing it on). */
export function catchChance(o: Pick<Outbreak, "share" | "disease">, contacts: number): number {
  const d = diseaseOf(o.disease);
  return 1 - (1 - Math.min(1, o.share * (d.r0 / 2))) ** contacts;
}

/** The player falls ill with an outbreak's disease (if not already ill or immune). Returns the lines to show. */
export function playerCatches(realm: Realm, p: PlayerState, o: Outbreak, day: number): string[] {
  const id = EPIDEMIC_ILLNESS[o.disease];
  if (!id || p.illness || immuneTo(p, o.disease, day)) return [];
  if (!fallIll(p, id, day)) return [];
  o.playerCaught = day;
  tally(realm, "player_caught");
  const where = realm.settlements[o.site]?.name ?? "this place";
  return [`You wake shivering, and find ${ILLNESSES[id].visible}: you've caught ${diseaseOf(o.disease).name} in ${where}.`];
}

/**
 * The player's day with the epidemics (Town.realmNights, after the realm's day): catch it, suffer it, give it to a place, get over it.
 */
export function playerEpidemicDay(realm: Realm, p: PlayerState, day: number): string[] {
  const out: string[] = [];
  const site = p.road ? null : (p.site ?? null);
  const ill = p.illness && isEpidemic(p.illness.id) ? p.illness : null;
  if (ill) {
    const disease = Object.keys(EPIDEMIC_ILLNESS).find((k) => EPIDEMIC_ILLNESS[k] === ill.id)!;
    const d = diseaseOf(disease);
    // It costs HP by how deadly it is; tended, half. Never to death: the player pulls through weak (N49).
    const hurt = Math.max(1, Math.round(p.maxHp * d.mortality * 0.6 * (ill.cared ? 0.5 : 1)));
    p.hp = Math.max(1, p.hp - hurt);
    // A place they spend the day in may catch it from them.
    if (site) {
      const here = (peekEpidemics(realm)?.outbreaks ?? []).some((o) => o.site === site && o.disease === disease && o.ended === undefined);
      if (!here && !gatesShut(realm, site, day) && unitFor(realm.seed, "player-carry", site, day) < CARRY_CHANCE()) {
        const o = seedOutbreak(realm, site, disease, day, { via: `${p.name}, who came here sick with it`, origin: site }, 1);
        if (o) {
          const st = sickOf(p);
          st.carried = [...(st.carried ?? []), o.id];
          tally(realm, "player_carried");
        }
      }
    }
    ill.daysLeft -= ill.cared ? 2 : 1;
    if (ill.daysLeft <= 0) {
      p.illness = null;
      (sickOf(p).immune ??= {})[disease] = day;
      out.push(`The worst of ${d.name} has passed. You're weak, but you'll live.`);
    } else out.push(`${cap(d.name)} has you in its grip (−${hurt} HP).`);
    return out;
  }
  if (!site || p.illness) return out;
  const o = outbreakAt(realm, site);
  if (!o || o.share <= 0 || immuneTo(p, o.disease, day)) return out;
  const nursedToday = peekSickness(p)?.nursed?.[o.id] === day;
  const contacts = nursedToday ? NURSE_CONTACTS() : DAY_CONTACTS();
  if (unitFor(realm.seed, "player-catch", o.id, day) < catchChance(o, contacts)) out.push(...playerCatches(realm, p, o, day));
  return out;
}

/** Can the player nurse here, and if not, why. */
export function nurseRefusal(realm: Realm, p: PlayerState, site: string): string | null {
  const o = outbreakAt(realm, site);
  if (!o || o.share <= 0) return "Nobody here is sick of anything you could nurse.";
  if (p.illness && isEpidemic(p.illness.id)) return "You're sick yourself: you'd only spread it.";
  return null;
}

/**
 * The player nurses the sick of the place they're in: a few hours of broth, clean linen and herbs. Fewer die there for two days (more so
 * with a herb from their pack, used up); the place hears of it once; and the day's catching is by nursing's contacts.
 */
export function nurse(realm: Realm, p: PlayerState, site: string, day: number): { ok: boolean; lines: string[] } {
  const why = nurseRefusal(realm, p, site);
  if (why) return { ok: false, lines: [why] };
  const o = outbreakAt(realm, site)!;
  const herb = NURSING_HERBS.find((h) => (p.inventory[h] ?? 0) > 0);
  if (herb) {
    p.inventory[herb] = (p.inventory[herb] ?? 1) - 1;
    if ((p.inventory[herb] ?? 0) <= 0) delete p.inventory[herb];
  }
  const herbs = !!herb || !!(o.nursed && o.nursed.until >= day && o.nursed.herbs);
  o.nursed = { until: day + NURSE_DAYS() - 1, herbs, by: "player" };
  const st = sickOf(p);
  const first = st.nursed?.[o.id] === undefined;
  (st.nursed ??= {})[o.id] = day;
  tally(realm, "player_nursed");
  const s = realm.settlements[site]!;
  const d = diseaseOf(o.disease);
  if (first) {
    p.renown = Math.min(100, (p.renown ?? 0) + 2);
    realmNews(realm, day, site, "sickness", `${p.name} has been nursing the sick of ${s.name} through ${d.name}.`, 3, [p.name, s.name]);
  }
  const lines = [`You spend the hours among the sick of ${s.name}: broth, clean linen, ${herb ? `and the ${herb} from your pack steeped for them` : "and what comfort you can give"}. Fewer will die of it these two days.`];
  // The risk is taken at once, not only at night: nursing puts you among the sick.
  const caught = immuneTo(p, o.disease, day) || p.illness ? [] : unitFor(realm.seed, "player-nurse-catch", o.id, day) < catchChance(o, NURSE_CONTACTS()) / 2 ? playerCatches(realm, p, o, day) : [];
  return { ok: true, lines: [...lines, ...caught] };
}

/** For the admin and the panels: the player's part in the epidemics, in words. */
export function playerSicknessRows(realm: Realm, p: PlayerState): string[] {
  const st = peekSickness(p);
  const out: string[] = [];
  if (p.illness && isEpidemic(p.illness.id)) out.push(`Sick with ${ILLNESSES[p.illness.id].name}, ${p.illness.daysLeft} days to go${p.illness.cared ? ", tended" : ""}.`);
  for (const [dis, at] of Object.entries(st?.immune ?? {}).sort()) out.push(`Came through ${diseaseOf(dis).name} on day ${at}.`);
  const all = peekEpidemics(realm)?.outbreaks ?? [];
  for (const [oid, at] of Object.entries(st?.nursed ?? {}).sort()) {
    const o = all.find((x) => x.id === oid);
    if (o) out.push(`Nursed the sick of ${realm.settlements[o.site]?.name ?? o.site} (${diseaseOf(o.disease).name}), last on day ${at}; ${Math.round(o.saved ?? 0)} lives saved there by nursing.`);
  }
  for (const oid of st?.carried ?? []) {
    const o = all.find((x) => x.id === oid);
    if (o) out.push(`Carried ${diseaseOf(o.disease).name} to ${realm.settlements[o.site]?.name ?? o.site} on day ${o.since}.`);
  }
  return out;
}

const cap = (t: string) => t[0]!.toUpperCase() + t.slice(1);
