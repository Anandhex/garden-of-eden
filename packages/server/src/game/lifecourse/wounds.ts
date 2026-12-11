import type { PersonRow } from "../../store/peopleStore.js";
import type { Rec } from "../../store/recordStore.js";
import type { WorldStore } from "../db.js";
import { recordLifeEvent } from "../people/events.js";
import { fullTraitsOf } from "../people/drift.js";
import { speciesOf } from "../../world/species.js";
import type { Realm } from "../realm/types.js";
import type { SoldierData } from "../war/armies.js";
import { ageOf, count, LIFE, lifePart, lifeUnit, note, WOUND_WORDS, type Veteran, type WoundKind } from "./state.js";

/**
 * Lasting wounds (P11), ageing bodies (M5) and veterans (W3), N93.
 *
 * - An injury in the week (a brawl, the lists, a dream gone wrong, a fall at work: every `injury` event of the place's people) leaves a
 *   lasting mark one time in eight: a limp, a scar, a lost eye, a lost hand, a lost leg, blindness. A lost hand, leg or the eyes end hard
 *   work: a skilled hand loses a step of skill; a poor labourer, farmer or porter so maimed ends up begging (E16).
 * - A soldier home from the war (a `soldier` record discharged this week) may carry a wound (more the more battles they fought), and
 *   takes a road by temper: the watch (the brave and loyal), the inn telling the war (the proud, the long-served), drink (the broken),
 *   outlawry (the hot and dishonest, who join a gang with a hall here), or a quiet life.
 * - Ageing is worked out from age, never stored (`ageLook`): stooped past the elder age, a stick ten years on, eyes and memory failing.
 */

/** Work that needs two hands, two legs and eyes. */
const HARD = new Set(["farmer", "labourer", "porter", "washer", "miner", "hunter", "fisher", "smith", "carpenter", "guard", "sellsword", "courier", "stallholder", "baker", "weaver", "potter", "cobbler", "tailor"]);
const POOR = new Set(["slave", "serf", "commoner"]);

function rollWound(u: number): WoundKind {
  if (u < 0.35) return "limp";
  if (u < 0.6) return "scar";
  if (u < 0.75) return "lost_eye";
  if (u < 0.9) return "lost_hand";
  if (u < 0.97) return "lost_leg";
  return "blind";
}

/** Give someone a lasting wound, with what it does to their work. Returns the wound, or null if they had it already. */
export function wound(realm: Realm, store: WorldStore, r: PersonRow, kind: WoundKind, how: string, day: number): WoundKind | null {
  const l = lifePart(realm);
  const have = (l.wounds[r.id] ??= []);
  if (have.includes(kind) || (kind === "lost_eye" && have.includes("blind"))) return null;
  have.push(kind);
  const maimed = kind === "lost_hand" || kind === "lost_leg" || kind === "blind";
  if (maimed && HARD.has(r.job)) {
    if (POOR.has(r.cls) && r.shop === null) store.people.update(r.id, { job: "beggar", work: null });
    else if ((r.skill ?? 0) > 0) store.people.update(r.id, { skill: Math.max(0, (r.skill ?? 0) - 1) });
  }
  recordLifeEvent(realm, store, { kind: "lasting-wound", actor: r.id, site: r.site, day, key: `wound:${r.id}:${kind}`, details: `${r.name} was left with ${WOUND_WORDS[kind]} ${how}${maimed && HARD.has(r.job) && POOR.has(r.cls) && r.shop === null ? ", and can work no more, and begs" : ""}`, importance: maimed ? 3 : 2 });
  count(realm, `wound-${kind}`);
  return kind;
}

/** A place's week: injuries that leave a mark, and soldiers home from the war. */
export function woundsWeek(realm: Realm, store: WorldStore, site: string, rows: readonly PersonRow[], day: number): void {
  const byId = new Map(rows.map((r) => [r.id, r]));
  for (let d = day - 6; d <= day; d++) {
    for (const e of store.eventsAt(site, d, ["injury"])) {
      const r = byId.get(e.actor);
      if (!r) continue;
      if (lifeUnit(realm, "lasting", e.id) >= LIFE.injuryLasting) continue;
      wound(realm, store, r, rollWound(lifeUnit(realm, "wound-kind", e.id)), /lists|contest|game|inn/.test(e.details) ? "from a fight" : "from the hurt they took", day);
    }
  }
  // ---- W3 veterans ----
  const home = store.records.listAt<SoldierData>("soldier", site, (s) => s.status === "discharged" && (s.ended ?? 0) >= day - 6 && (s.ended ?? 0) <= day && !!s.a && !lifePart(realm).vets[s.a]);
  for (const sol of home) veteran(realm, store, sol, byId.get(sol.a!), rows, day);
}

function veteran(realm: Realm, store: WorldStore, sol: Rec<SoldierData>, r: PersonRow | undefined, rows: readonly PersonRow[], day: number): void {
  if (!r) return;
  const battles = sol.data.battles;
  const harvest = (sol.data as SoldierData & { harvest?: boolean }).harvest === true;
  if (!harvest && lifeUnit(realm, "vet-wound", r.id, sol.data.war) < Math.min(0.6, LIFE.veteranWound + LIFE.veteranWoundPerBattle * battles)) {
    wound(realm, store, r, rollWound(lifeUnit(realm, "vet-wound-kind", r.id, sol.data.war)), "in the war", day);
  }
  if (harvest) return;
  const t = fullTraitsOf(r);
  const broke = t.bravery < 0.3;
  let path: Veteran["path"] = "quiet";
  const guards = rows.filter((x) => x.job === "guard").length;
  if (t.temper > 0.65 && t.honesty < 0.35) path = "outlaw";
  else if (broke || (battles >= 4 && lifeUnit(realm, "vet-drink", r.id) < 0.3)) path = "drunk";
  else if (t.bravery > 0.6 && t.loyalty > 0.5 && guards < Math.max(2, rows.length / 40)) path = "watch";
  else if (battles >= 2 || t.pride > 0.6) path = "teller";
  const veteran: Veteran = { war: sol.data.war, rank: sol.data.rank, battles, path, since: day };
  lifePart(realm).vets[r.id] = veteran;
  const words: Record<Veteran["path"], string> = {
    watch: "joined the watch, the war still in the set of the shoulders",
    teller: "sits at the inn of an evening, telling the war to anyone who'll stand a cup",
    drunk: "drinks to keep the war out of the dreams",
    outlaw: "could not settle after the war, and took to the road with hard men",
    quiet: "came home to a quiet life, and does not speak of the war",
  };
  if (path === "watch" && r.shop === null) store.people.update(r.id, { job: "guard", work: null });
  if (path === "outlaw") {
    const gang = Object.values(realm.factions).filter((f) => !f.dissolved && f.kind === "gang" && f.branches.includes(r.site)).sort((a, b) => (a.id < b.id ? -1 : 1))[0];
    if (gang && !r.faction) store.people.update(r.id, { faction: gang.id });
  }
  recordLifeEvent(realm, store, { kind: path === "teller" ? "war-tale" : "veteran", actor: r.id, site: r.site, day, key: `vet:${r.id}:${sol.data.war}`, details: `${r.name}, a ${sol.data.rank} of ${battles} battle${battles === 1 ? "" : "s"}, ${words[path]}`, importance: 2 });
  count(realm, `veteran-${path}`);
  note(realm, day, r.site, `${r.name} home from the war: ${path}`);
}

/** M5: how age shows on a body (never stored): stooped, a stick, failing eyes and memory. */
export function ageLook(r: Pick<PersonRow, "born_day" | "species">, day: number): { tags: string[]; words: string[] } {
  const sp = speciesOf(r.species);
  const age = ageOf(r, day);
  const tags: string[] = [];
  const words: string[] = [];
  if (age >= sp.elderAge) {
    tags.push("stoop");
    words.push("stooped with age");
  }
  if (age >= sp.elderAge + 10) {
    tags.push("stick");
    words.push("walks with a stick, eyes failing");
  }
  if (age >= sp.elderAge + 20) words.push("memory going");
  return { tags, words };
}

/** M5: a body's strength, sight and memory, 0..1, fading from the elder age at rates of their own (seeded by the person). */
export function ageing(seed: number, r: Pick<PersonRow, "id" | "born_day" | "species">, day: number): { strength: number; sight: number; memory: number } {
  const sp = speciesOf(r.species);
  const past = Math.max(0, ageOf(r, day) - (sp.elderAge - 10));
  const span = Math.max(10, sp.maxAge - sp.elderAge + 10);
  const fade = (key: string) => Math.max(0.1, 1 - (past / span) * (0.6 + lifeUnit({ seed }, "age-rate", key, r.id) * 0.8));
  return { strength: fade("strength"), sight: fade("sight"), memory: fade("memory") };
}
