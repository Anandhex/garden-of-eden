import type { NpcPersona } from "../../npc/types.js";
import type { WorldStore } from "../db.js";
import type { Figure, Realm } from "../realm/types.js";
import type { LiberationData, RunawayData } from "./runaways.js";

/**
 * A liberation leader who becomes a talking NPC (N59 step "a liberation leader can rise to a talking NPC with their own history"). The
 * runaway who founded a liberation group is a realm figure from the day they found it (bands.ts `riseRow`); each raid adds a deed and
 * renown. Once they lead a group, they're worth talking to (realm/rise.ts `readyToTalk` asks `leadsLiberation`), and their file is written
 * from what really happened (`liberationPersona`): where they were a slave and to whom, how they ran, where they were sheltered, the raids
 * and how many they freed. No word of it is made up.
 */

/** The liberation group a figure leads (its faction is one whose cause is a slave kingdom's slaves, and they are its leader), or null. */
export function leadsLiberation(realm: Realm, f: Pick<Figure, "id" | "faction" | "alive">): string | null {
  if (!f.alive || !f.faction) return null;
  const libs = (realm.society as { liberators?: Record<string, string> } | undefined)?.liberators;
  const fac = realm.factions[f.faction];
  return libs?.[f.faction] && fac && fac.dissolved === undefined && fac.leader === f.id ? f.faction : null;
}

/** The story of a liberation leader, from the records: their run, their refuge, their raids. */
export function liberationHistory(realm: Realm, store: WorldStore, f: Figure): { backstory: string; role: string; goals: string[] } | null {
  const facId = leadsLiberation(realm, f);
  if (!facId || !f.person) return null;
  const g = store.records.get<LiberationData>(`lib:${facId}`);
  const fac = realm.factions[facId]!;
  const against = realm.kingdoms[g?.data.against ?? ""]?.name ?? "a slave kingdom";
  const run = store.records.list<RunawayData>("runaway", (x) => x.a === f.person).at(-1);
  const from = run ? realm.settlements[run.data.from]?.name : undefined;
  const master = run?.data.master ? store.people.get(run.data.master)?.name : undefined;
  const refuge = run?.data.refuge ? realm.settlements[run.data.refuge]?.name : undefined;
  const raids = g?.data.raids ?? [];
  const won = raids.filter((r) => r.won);
  const freed = won.reduce((n, r) => n + r.freed.length, 0);
  const places = [...new Set(won.map((r) => realm.settlements[r.at]?.name).filter((x): x is string => !!x))].slice(0, 3);
  const camp = realm.settlements[g?.data.camp.near ?? ""]?.name;
  const backstory = [
    `${f.name} was a slave${from ? ` in ${from}` : ""}${master ? `, the property of ${master}` : ""}, in ${against}.`,
    run ? `They ran${run.data.festival ? " on a festival night, when nobody was watching" : ""}${refuge ? ` and made it to ${refuge}` : ""}${run.data.end?.how === "sheltered" ? ", where they were given shelter" : run.data.end?.how === "hiding" ? ", and hid in the wilds" : ""}.` : null,
    `Now they lead ${fac.name}, sworn to "${fac.creed}"${camp ? `, from a hidden camp near ${camp}` : ""}.`,
    won.length > 0 ? `Their raids on ${places.join(", ")} have freed ${freed} slaves${raids.length > won.length ? `; ${raids.length - won.length} went wrong` : ""}.` : raids.length > 0 ? "Their first raids were beaten off." : "They have not yet raided.",
    (g?.data.members.length ?? 0) > 1 ? `${g!.data.members.length - 1} ride with them.` : null,
    "They trust free folk slowly, slavers never, and anyone who sends runaways back is an enemy.",
  ]
    .filter(Boolean)
    .join(" ")
    .slice(0, 500);
  return {
    backstory,
    role: `the leader of ${fac.name}`.slice(0, 80),
    goals: [`Free the slaves of ${against}`, "Keep the camp hidden", "Find friends among free folk who will shelter runaways"],
  };
}

/** Write a liberation leader's own history into the persona made for them (in place). Returns whether it did. */
export function asLiberationLeader(realm: Realm, store: WorldStore | undefined, f: Figure, persona: NpcPersona): boolean {
  const h = store ? liberationHistory(realm, store, f) : null;
  if (!h) return false;
  persona.backstory = h.backstory;
  persona.role = h.role;
  persona.goals = h.goals;
  return true;
}
