import { broken } from "../../balance/break.js";
import type { PersonRow } from "../../store/peopleStore.js";
import { unitFor } from "../dice.js";
import { FAMINE } from "../realm/economy.js";
import { atWar } from "../realm/economy.js";
import { neighbours, travelDays } from "../realm/generate.js";
import { mint, sink, transfer } from "../realm/ledger.js";
import { realmNews, tally } from "../realm/log.js";
import { decidePolicy, policyAt, PRESSURES, rulerLean } from "../realm/policy.js";
import { statePower } from "./power.js";
import { crownPushes } from "./crown.js";
import type { Realm, RealmFaction, Settlement } from "../realm/types.js";
import type { Candidate } from "../realm/director.js";
import { ageOn } from "../realm/who.js";
import { beliefCell, beliefOf, faithFactions, faithOfPlace, peekFaith } from "./model.js";
import { seasonDays } from "../weather.js";
import { careOf } from "../upkeep/model.js";
import { knob } from "../../catalog/tuning.js";

/**
 * Faith that does things (N74 steps 3–5).
 *
 * - **Holy days and services** (step 3): every faith keeps one day in seven (`holyDay`, the same for all its places). In a place with a
 *   temple the devout attend; the place's mood lifts a little that day (game/mood/model.ts reads `servicesHere`).
 * - **Tithes and the clergy's keep** (step 3): those who attend give from their day's earnings, more the more devout (minted with their
 *   work, as members' dues are: townsfolk keep no purses in the books, §24), and a share goes to the priest's keep and the temple (sunk).
 * - **Devotion moves**: in a hungry place, prayers answered by alms (a faith's grain within the season) raise the attending flock's devotion;
 *   unanswered, they lower it.
 * - **The director's faith pushes** (step 4): `alms` (a faith buys grain for a hungry place of its flock from a neighbour, coin and grain
 *   moved, not made), `mission` (a faith with coin sends a preacher where few share it; N50's missions convert on arrival), and, heavy, behind
 *   N72's caps, `bless` (a crown at war gets its church's blessing: the ruler's support) and `denounce` (a state church speaks against a cult
 *   in its kingdom: the ruler leans to hunt it). Pilgrimages at a faith's festival were already N50's.
 * - **Laws lean on the state faith** (step 5): its tenets weigh on the ruler's choices (`PRESSURES`), and a ruler whose laws go against
 *   them loses the clergy's support each season.
 */

/** Is today a faith's holy day? */
export const holyDay = (realm: Realm, faith: string, day: number): boolean => (day + Math.floor(unitFor(realm.seed, "holy-day", faith) * 7)) % 7 === 0;

/** A place keeps services: it has a temple (or a shrine, a chapel) and a faith. */
export function serviceAt(realm: Realm, s: Settlement): string | null {
  const b = s.buildings as Record<string, number | undefined>;
  if (!((b.temple ?? 0) + (b.shrine ?? 0) + (b.chapel ?? 0) + (b.cathedral ?? 0) > 0)) return null;
  return faithOfPlace(realm, s.id);
}

/** Is there a service in a place today? (The mood reads this.) */
export function servicesHere(realm: Realm, s: Settlement, day: number): boolean {
  const f = serviceAt(realm, s);
  return !!f && holyDay(realm, f, day);
}

/** Copper a fully devout attendant tithes a holy day. */
export const TITHE = knob("faith.tithe", 0.6, [0, 1], "Copper a fully devout attendant tithes a holy day.");
/** Share of the tithes that keeps the priest and the temple. */
export const KEEP = knob("faith.keep", 0.35, [0, 1], "Share of the tithes that keeps the priest and the temple.");

/**
 * A place's holy day (its own day): the devout attend, tithe and, in hunger, pray. Returns how many attended and the tithe. Deterministic
 * from the place's rows and the realm's state that day.
 */
export function serviceDay(realm: Realm, store: { people: { loadSite(site: string, mode: "full"): unknown[]; update(id: string, p: Partial<PersonRow>): void } }, site: string, day: number): { attended: number; tithe: number } {
  const s = realm.settlements[site];
  const faith = s ? serviceAt(realm, s) : null;
  if (!s || !faith || !holyDay(realm, faith, day) || !realm.factions[faith] || realm.factions[faith]!.dissolved !== undefined) return { attended: 0, tithe: 0 };
  const rows = (store.people.loadSite(site, "full") as PersonRow[]).filter((r) => r.death === null && !r.away && !r.captive && ageOn(r, day) >= 12);
  const flock = rows.filter((r) => {
    const b = beliefOf(r);
    return b?.faith === faith && b.devotion >= 0.35;
  });
  if (flock.length === 0) return { attended: 0, tithe: 0 };
  const sum = flock.reduce((t, r) => t + (beliefOf(r)?.devotion ?? 0), 0);
  const tithe = Math.round(sum * TITHE());
  if (tithe > 0) {
    // Given, not made (§24; N75 step 0, A5): the flock's tithe comes out of what their place earns (rows keep no purse of their own
    // yet), and a place with nothing to spare gives what it has.
    const given = transfer(realm, `s:${s.id}`, `f:${faith}`, tithe, `tithes at ${s.name}`, undefined, day);
    if (given > 0) sink(realm, `f:${faith}`, Math.round(given * KEEP()), `the priest's keep and the temple at ${s.name}`, undefined, day);
  }
  // Prayers in hunger: answered by alms within the season, or not.
  if (s.food < FAMINE()) {
    const answered = s.alms !== undefined && day - s.alms <= seasonDays();
    for (const r of flock) {
      const b = beliefOf(r)!;
      store.people.update(r.id, { faith: beliefCell(b.faith, b.devotion + (answered ? 0.03 : -0.02)) });
    }
  }
  tally(realm, "services");
  tally(realm, "tithes", tithe);
  return { attended: flock.length, tithe };
}

/** Copper a townsfolk member a faith's coffer keeps for its own (priests, roofs, candles); above that it gives (N74's `tithes-band`). */
export const CHURCH_KEEP = knob("faith.church_keep", 12, [0, 48], "Copper a townsfolk member a faith's coffer keeps for its own (priests, roofs, candles); above that it gives each season (N74's tithes-band).", { int: true });
/** The least a faith keeps, however small its flock. */
export const CHURCH_FLOOR = knob("faith.church_floor", 3000, [0, 12000], "The least a faith's coffer keeps, however small its flock.", { int: true });

/**
 * A church gives what it holds above its keep, once a season (N74's `tithes-band`): before this a faith's coffer only spent on alms in
 * famine and the odd mission, so dues and tithes piled up for ten years (seeds 1-10 ended with faiths holding 37,000-225,000 copper). Half of
 * what is over goes back to the places that keep its faith, through the books, the hungry and the neglected first (bread, and
 * coin for the streets the head can now pay for); a faith with no place of its own spends it on its houses and its poor.
 */
export function churchGivesSeason(realm: Realm, day: number): number {
  const season = day % seasonDays() === 2;
  let given = 0;
  for (const f of faithFactions(realm)) {
    const keep = Math.max(CHURCH_FLOOR(), (f.rows ?? 0) * CHURCH_KEEP());
    // Between seasons a faith gives only when its coffer passes twice its keep (N74's line): a small order with rich dues gathered more in a
    // season than it gave (2026-12-22, one seed: 6,967 for a flock of 205).
    if (!season && f.wealth <= 2 * keep) continue;
    // Half, not three quarters (2026-12-17): a church's coffer is part of its weight with the crown (faith/power.ts), and giving most of
    // it away left every church's coffer much alike (one seed's church power spread 29 of the 30 N76 asks for).
    // Nor more than half again its keep: a small faith with rich dues sat at its keep and a season's tithes (one seed: past N74's line).
    const spare = Math.floor(Math.max((f.wealth - keep) * 0.5, f.wealth - 1.5 * keep));
    if (spare < 100) continue;
    const places = Object.values(realm.settlements)
      .filter((s) => !s.abandoned && !s.fallen && !s.way && faithOfPlace(realm, s.id) === f.id)
      .sort((a, b) => a.id.localeCompare(b.id));
    if (places.length === 0) {
      given += sink(realm, `f:${f.id}`, spare, `spent on the houses and the poor of ${f.name}`, undefined, day);
      continue;
    }
    const need = (s: Settlement) => Math.max(1, s.population) * (1 + (s.food < FAMINE() + 10 ? 1 : 0) + (careOf(s) < 50 ? 1 : 0));
    const total = places.reduce((a, s) => a + need(s), 0);
    for (const s of places) {
      const share = Math.floor((spare * need(s)) / total);
      if (share > 0) given += transfer(realm, `f:${f.id}`, `s:${s.id}`, share, `alms and works from ${f.name}`, undefined, day);
    }
  }
  if (given > 0) tally(realm, "church_gifts", given);
  return given;
}

// ---- The director's faith pushes ----

const holyName = (f: RealmFaction) => f.name;

/** Faith pushes for a place, beside N72's own. */
export function faithPushes(realm: Realm, s: Settlement, day: number, out: Candidate[]): void {
  const st = peekFaith(realm);
  if (!st || s.fallen || s.way) return;
  const mine = faithOfPlace(realm, s.id);
  const faith = mine ? realm.factions[mine] : undefined;
  // Alms: a hungry place, its faith with coin, a neighbour with grain.
  // (Alms are famine relief too: the `no-famine-relief` break switch turns them off with the rest, N22.)
  if (faith && faith.dissolved === undefined && s.food < FAMINE() && faith.wealth >= 120 && !(s.alms !== undefined && day - s.alms < 8) && !broken("no-famine-relief")) {
    const giver = neighbours(realm, s.id).filter((n) => n.food > 55 && !n.abandoned).sort((a, b) => b.food - a.food || a.id.localeCompare(b.id))[0];
    if (giver) {
      out.push({ kind: "alms", target: s.id, reason: `${s.name} is hungry and ${holyName(faith)} has coin for grain`, score: 5 + (FAMINE() - s.food) / 10, run: () => {
        const cost = Math.max(30, Math.min(Math.floor(faith.wealth * 0.3), Math.round(s.population * 1)));
        const paid = transfer(realm, `f:${faith.id}`, `s:${giver.id}`, cost, `grain for the hungry of ${s.name}`, undefined, day);
        if (paid < 30) return false;
        s.food = Math.min(100, s.food + 12);
        giver.food = Math.max(0, giver.food - 6);
        s.alms = day;
        tally(realm, "alms");
        realmNews(realm, day, s.id, "faith", `${cap(holyName(faith))} brought grain from ${giver.name} to feed the hungry of ${s.name}.`, 4, [faith.name, giver.name, s.name]);
        return true;
      } });
    }
  }
  // Mission: a faith with coin sends a preacher where few share it (one faith a place: the richest that can).
  if (s.kind !== "hamlet" && day % 4 === 0) {
    const sender = faithFactions(realm)
      .filter((f) => f.id !== mine && f.wealth >= 200 && f.seat && travelDays(realm, f.seat, s.id) <= 3 && !st.missions.some((m) => m.faith === f.id && m.to === s.id && !m.done))
      .filter((f) => policyAt(realm, s.id, "heresy", day) !== "persecute" || policyAt(realm, s.id, "state_faith", day) === f.id)
      .sort((a, b) => b.wealth - a.wealth || a.id.localeCompare(b.id))[0];
    if (sender) {
      out.push({ kind: "mission", target: s.id, reason: `${sender.name} has coin and few in ${s.name} share its creed`, score: 2.5, run: () => {
        if (sink(realm, `f:${sender.id}`, 60, `a mission to ${s.name}`, undefined, day) < 60) return false;
        const who = sender.leader ?? sender.members[0] ?? `mission:${sender.id}`;
        st.missions.push({ faith: sender.id, who, from: sender.seat!, to: s.id, arrives: day + Math.max(1, travelDays(realm, sender.seat!, s.id)) });
        tally(realm, "missions");
        realmNews(realm, day, s.id, "faith", `${cap(sender.name)} is sending a preacher to ${s.name}.`, 3, [sender.name, s.name]);
        return true;
      } });
    }
  }
  // Heavy pushes, at a capital: bless a crown at war, denounce a cult.
  const k = s.kingdom ? realm.kingdoms[s.kingdom] : undefined;
  if (!k || k.capital !== s.id || k.fallen) return;
  const church = realm.factions[policyAt(realm, s.id, "state_faith", day)];
  if (!church || church.dissolved !== undefined) return;
  // N76 step 4-5: casting out a ruler, seizing the church's goods, mediating a peace, a holy war (heavy, behind the same caps).
  crownPushes(realm, k, church, day, out);
  const ruler = k.ruler ? realm.figures[k.ruler] : undefined;
  if (ruler?.alive && atWar(realm, s)) {
    out.push({ kind: "bless", target: k.id, place: s.id, kingdom: k.id, reason: `${k.name} is at war and ${church.name} stands with its crown`, score: 3, run: () => {
      ruler.support = Math.min(20, (ruler.support ?? 0) + 4);
      tally(realm, "blessings");
      realmNews(realm, day, s.id, "faith", `${cap(church.name)} blessed the arms of ${k.name} and its ruler ${ruler.name}.`, 4, [church.name, k.name, ruler.name]);
      return true;
    } });
  }
  const places = new Set(Object.values(realm.settlements).filter((x) => x.kingdom === k.id).map((x) => x.id));
  const cult = faithFactions(realm).find((f) => f.kind === "cult" && f.id !== church.id && ((f.seat && places.has(f.seat)) || f.branches.some((b) => places.has(b))) && (church.stances[f.id] ?? 0) > -80);
  if (cult && policyAt(realm, s.id, "heresy", day) !== "persecute") {
    out.push({ kind: "denounce", target: cult.id, place: s.id, kingdom: k.id, reason: `${church.name} will not suffer ${cult.name} in ${k.name}`, score: 2.5, run: () => {
      church.stances[cult.id] = Math.max(-100, (church.stances[cult.id] ?? 0) - 30);
      cult.stances[church.id] = Math.max(-100, (cult.stances[church.id] ?? 0) - 30);
      tally(realm, "denounced");
      realmNews(realm, day, s.id, "faith", `${cap(church.name)} denounced ${cult.name} from the pulpits of ${k.name}.`, 4, [church.name, cult.name, k.name]);
      decidePolicy(realm, k.id, "heresy", day, `denounce:${cult.id}`, { persecute: 0.35 }, `${church.name} denounced ${cult.name}`);
      return true;
    } });
  }
}

// ---- Laws leaning on the state faith (step 5) ----

/** What each tenet asks of the crown's laws. */
export const TENET_LAWS: Record<string, Array<{ key: string; value: string; push: number }>> = {
  mercy: [{ key: "punishments", value: "lenient", push: 0.3 }],
  purity: [{ key: "heresy", value: "persecute", push: 0.3 }],
  charity: [{ key: "tax_relief", value: "lowered", push: 0.25 }],
  martial: [{ key: "levy", value: "heavy", push: 0.3 }],
  obedience: [{ key: "unrest", value: "repress", push: 0.3 }],
  liberation: [{ key: "runaways:", value: "shelter", push: 0.3 }],
};

const tenetKey = (rule: { key: string }, key: string) => (rule.key.endsWith(":") ? key.startsWith(rule.key) : key === rule.key);

PRESSURES.push((realm, kingdom, key, day) => {
  const k = realm.kingdoms[kingdom];
  const fid = k ? policyAt(realm, k.capital, "state_faith", day) : "none";
  // A kingdom with no state faith has no church to lean on its laws, and lets heresy be (N76 decision 5).
  if (k && fid === "none") return key === "heresy" ? { pressures: { tolerate: 0.4 }, why: `${k.name} keeps no state faith to defend` } : null;
  const f = peekFaith(realm)?.faiths[fid];
  if (!f || !k) return null;
  // N76: the pull is the church's power (0..100, 50 is a middling church) and the ruler's own piety: 0 to 2x, and from half to one and a half.
  const scale = (statePower(realm, kingdom, day) / 50) * (0.5 + rulerLean(realm, k).pious);
  const p: Record<string, number> = {};
  const why: string[] = [];
  for (const t of f.tenets) for (const rule of TENET_LAWS[t] ?? []) if (tenetKey(rule, key)) {
    p[rule.value] = (p[rule.value] ?? 0) + rule.push * scale;
    why.push(t);
  }
  return why.length ? { pressures: p, why: `the crown's faith (${realm.factions[fid]?.name ?? fid}) holds to ${why.join(" and ")}` } : null;
});

/** Laws of a kingdom that go against its state faith's tenets now. */
export function lawsAgainstFaith(realm: Realm, kingdom: string, day: number): Array<{ key: string; tenet: string }> {
  const k = realm.kingdoms[kingdom];
  if (!k) return [];
  const fid = policyAt(realm, k.capital, "state_faith", day);
  const f = peekFaith(realm)?.faiths[fid];
  if (!f) return [];
  const out: Array<{ key: string; tenet: string }> = [];
  for (const t of f.tenets)
    for (const rule of TENET_LAWS[t] ?? []) {
      if (rule.key.endsWith(":")) continue;
      const v = policyAt(realm, k.capital, rule.key, day);
      // Against it: the opposite end of the law (a harsh law under mercy, a tolerant one under purity...).
      const against: Record<string, string> = { lenient: "harsh", persecute: "tolerate", heavy: "light", repress: "concede" };
      if (against[rule.value] === v) out.push({ key: rule.key, tenet: t });
    }
  return out;
}

/** Each season: a ruler whose laws go against the church's tenets loses its clergy's support (and the devout's). */
export function faithLawsSeason(realm: Realm, day: number): void {
  if (day % seasonDays() !== 2) return;
  for (const k of Object.values(realm.kingdoms).sort((a, b) => a.id.localeCompare(b.id))) {
    if (k.fallen || !k.ruler) continue;
    const ruler = realm.figures[k.ruler];
    if (!ruler?.alive) continue;
    // The church gives up on a law this ruler has kept through two rebukes (N75 step 0, A4): it rebuked one king 160 times in a run.
    const rebuked = ((realm.society ??= {}) as { rebukes?: Record<string, number> }).rebukes ??= {};
    const bad = lawsAgainstFaith(realm, k.id, day).filter((b) => (rebuked[`${k.id}:${ruler.id}:${b.key}`] ?? 0) < 2);
    if (bad.length === 0) continue;
    // N76: a rebuke costs the church's power over 25 a law (0 to 4): a church with no hold on the crown costs it nothing.
    const power = statePower(realm, k.id, day);
    ruler.support = Math.max(-20, (ruler.support ?? 0) - (power / 25) * bad.length);
    tally(realm, "faith_rebukes");
    const church = realm.factions[policyAt(realm, k.capital, "state_faith", day)];
    realmNews(realm, day, k.capital, "faith", `${cap(church?.name ?? "The church")} rebukes ${ruler.name}: the laws of ${k.name} go against ${bad.map((b) => b.tenet).join(" and ")}.`, 4, [church?.name ?? "", ruler.name, k.name].filter(Boolean), { why: "the crown's laws and its faith's tenets disagree" });
    // A rebuked ruler weighs the law again at once, with the rebuke behind the tenet's own pressure: some give in, most don't.
    for (const b of bad) {
      rebuked[`${k.id}:${ruler.id}:${b.key}`] = (rebuked[`${k.id}:${ruler.id}:${b.key}`] ?? 0) + 1;
      const want = TENET_LAWS[b.tenet]?.find((r) => r.key === b.key)?.value;
      if (want) decidePolicy(realm, k.id, b.key, day, `rebuke:${day}`, { [want]: 0.2 * (power / 50) }, `${ruler.name} heeded ${church?.name ?? "the church"}'s rebuke`);
    }
  }
}

const cap = (t: string) => t[0]!.toUpperCase() + t.slice(1);
