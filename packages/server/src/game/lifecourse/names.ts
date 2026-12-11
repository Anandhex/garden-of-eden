import type { PersonRow } from "../../store/peopleStore.js";
import type { WorldStore } from "../db.js";
import { recordLifeEvent } from "../people/events.js";
import { fullTraitsOf } from "../people/drift.js";
import type { Realm } from "../realm/types.js";
import { ageOf, capMap, count, givenOf, isElder, LIFE, lifePart, placeLife, surnameOf, type WoundKind } from "./state.js";

/**
 * Earned bynames (P6) and family repute (F6), N93.
 *
 * A byname comes from what is true of someone: a wound ("Tom One-Hand", "Mara One-Eye", "the Lame"), the war ("Sergeant Ash", "Old
 * Soldier"), a deed on record (held the line: "the Bold"), being caught thieving ("Light-Fingers"), an honest long life ("Honest Mara"),
 * a master's hand ("Master Smith"), a great age ("Old Tom"). A place names at most one in `bynamePer` of its people, the plainest facts
 * last, and the name is given as a life event its neighbours saw, so gossip (N33) carries it. It is kept while they live.
 *
 * Family repute: a family (a surname in a place) is known by what its members did these last weeks: thieving, crimes and sentences pull it
 * down, deeds and honours raise it, and it fades by a tenth a week. A family past ±0.3 has a word ("thieves", "good stock") that
 * strangers greet its children with (the talk sheet, npc/depth/facts.ts).
 */
const WOUND_NAME: Partial<Record<WoundKind, [string, boolean]>> = { lost_hand: ["One-Hand", false], lost_eye: ["One-Eye", false], lost_leg: ["Peg-Leg", false], limp: ["the Lame", false], blind: ["the Blind", false], scar: ["Scarface", false] };

/** A byname for someone, or null: [the name, whether it goes before the given name]. */
function earned(realm: Realm, r: PersonRow, deeds: ReadonlySet<string>, thieves: ReadonlySet<string>, day: number): [string, boolean] | null {
  const l = lifePart(realm);
  for (const w of l.wounds[r.id] ?? []) if (WOUND_NAME[w] && w !== "scar") return WOUND_NAME[w]!;
  if (thieves.has(r.id)) return ["Light-Fingers", false];
  if (deeds.has(r.id)) return ["the Bold", false];
  const v = l.vets[r.id];
  if (v && (v.rank === "sergeant" || v.rank === "lieutenant" || v.rank === "captain")) return [v.rank === "sergeant" ? "Sergeant" : "Captain", true];
  if (v && v.path === "teller") return ["Old Soldier", false];
  if ((l.wounds[r.id] ?? []).includes("scar")) return WOUND_NAME.scar!;
  const t = fullTraitsOf(r);
  if (isElder(r, day) && t.honesty > 0.85) return ["Honest", true];
  if ((r.skill ?? 0) >= 5 && r.shop !== null && r.shop !== undefined) return ["Master", true];
  if (ageOf(r, day) >= 80) return ["Old", true];
  return null;
}

/** A place's week of names. */
export function namesWeek(realm: Realm, store: WorldStore, site: string, rows: readonly PersonRow[], day: number): void {
  const l = lifePart(realm);
  const deeds = new Set<string>();
  const thieves = new Set<string>();
  const marks: Record<string, number> = {};
  const fam = (id: string, by: number) => {
    const r = rows.find((x) => x.id === id);
    const sur = r ? surnameOf(r.name) : "";
    if (sur) marks[sur] = (marks[sur] ?? 0) + by;
  };
  for (let d = day - 6; d <= day; d++) {
    for (const e of store.eventsAt(site, d, ["deed", "theft-caught", "caught-stealing", "sentence", "crime", "executed", "knighted", "made-a-name", "raid-repelled"])) {
      if (e.kind === "deed" || e.kind === "raid-repelled") deeds.add(e.actor);
      if (e.kind === "theft-caught" || e.kind === "caught-stealing") thieves.add(e.kind === "theft-caught" ? e.actor : e.target || e.actor);
      const bad = e.kind === "theft-caught" || e.kind === "caught-stealing" || e.kind === "sentence" || e.kind === "crime" || e.kind === "executed";
      const who = e.kind === "sentence" || e.kind === "executed" ? e.target || e.actor : e.kind === "caught-stealing" ? e.target || e.actor : e.actor;
      fam(who, bad ? -0.15 : 0.12);
    }
  }
  // ---- P6 bynames ----
  const named = rows.filter((r) => l.bynames[r.id]).length;
  let room = Math.max(1, Math.floor(rows.length / LIFE.bynamePer)) - named;
  for (const r of rows) {
    if (room <= 0) break;
    if (l.bynames[r.id] || ageOf(r, day) < 14) continue;
    const e = earned(realm, r, deeds, thieves, day);
    if (!e) continue;
    const given = givenOf(r.name);
    const full = e[1] ? `${e[0]} ${given}` : `${given} ${e[0]}`;
    l.bynames[r.id] = full;
    room--;
    const witnesses = rows.filter((x) => x.home === r.home && x.id !== r.id).slice(0, 3).map((x) => x.id);
    recordLifeEvent(realm, store, { kind: "byname", actor: r.id, site, day, key: `byname:${r.id}`, details: `${r.name} has come to be called ${full}`, importance: 2, witnesses });
    count(realm, "bynames");
  }
  capMap(l.bynames, LIFE.maxBynames, () => 0);
  // ---- F6 family repute ----
  const pl = placeLife(realm, site);
  for (const k of Object.keys(pl.repute)) pl.repute[k]!.score = Math.round(pl.repute[k]!.score * 0.9 * 100) / 100;
  for (const [sur, by] of Object.entries(marks)) {
    const was = pl.repute[sur]?.score ?? 0;
    pl.repute[sur] = { score: Math.max(-1, Math.min(1, Math.round((was + by) * 100) / 100)), word: "" };
  }
  for (const [k, v] of Object.entries(pl.repute)) {
    if (Math.abs(v.score) < 0.05) delete pl.repute[k];
    else v.word = v.score <= -0.3 ? (v.score <= -0.6 ? "thieves and worse" : "trouble") : v.score >= 0.3 ? (v.score >= 0.6 ? "good stock, brave and true" : "decent folk") : "";
  }
  capMap(pl.repute, 40, (v) => Math.abs(v.score));
}

/** A family's word in a place, if it has one (F6). */
export function familyWord(realm: Realm | null | undefined, site: string, name: string): string | null {
  const v = (realm?.society as { lifecourse?: { places?: Record<string, { repute?: Record<string, { word: string }> }> } } | undefined)?.lifecourse?.places?.[site]?.repute?.[surnameOf(name)];
  return v?.word ? v.word : null;
}
