import type { PersonRow } from "../../store/peopleStore.js";
import type { Rec } from "../../store/recordStore.js";
import { plotRoom } from "../ambition/careers.js";
import { temperOf } from "../chatter/person.js";
import { adjustRel } from "../chatter/rel.js";
import { config as cfg } from "../../config.js";

/** Feelings are kept only with chatter on (N37): off, nothing is written. */
const feel = (...a: Parameters<typeof adjustRel>): void => {
  if (cfg.chatter) adjustRel(...a);
};
import type { WorldStore } from "../db.js";
import { unitFor, type Rng } from "../dice.js";
import { killPerson } from "../people/index.js";
import { recordLifeEvent } from "../people/events.js";
import { traitsOfRow } from "../people/traits.js";
import { lose, tookLife } from "../realm/beasts.js";
import { killFigure } from "../realm/figures.js";
import { realmNews, tally } from "../realm/log.js";
import type { Pack, Realm, Settlement } from "../realm/types.js";
import { packSide } from "../realm/wilds.js";
import { homeCell } from "../wild/cells.js";
import { kindOf } from "../wild/roster.js";
import { peekWild } from "../wild/state.js";
import { ageOf, diceFor, dueToday, grown, homeRows, livedIn, round2 } from "../liveness/common.js";
import { relicsOf, type Relic } from "../legends/inspire.js";
import { believedCount } from "../reports/model.js";

/**
 * Dreams and daring (N82). Beyond the next rung of their N40 ambition, a few people want something big and will take a real risk for it:
 *
 * - `avenge`: a band of the wild killed their parent, child, sibling or spouse (the death record's killer is the band), and it still lives.
 * - `renown`: to make a name by bringing down a named band leader or a band that raids their place.
 * - `relic`: to find a relic a legend tells of (N89 puts it on them, from a song they heard).
 * - `found`: a place of their own, when their land ambition is stuck and their place has no plots left (N83 leads the party).
 * - `rise`: to beat a rival once and for all (N90).
 *
 * A dream is a record (kind `dream`, `a` the dreamer). It goes `ready` (they put coin by and win one or two friends to it) and then to its
 * **gamble**: a fight with the band, a delve for the relic, a challenge to the rival, the founding party; one roll with real stakes, read
 * against what they *believe* they face (N84) and what they really face. It ends `won`, `failed` or `dead`, as life events with witnesses,
 * so it goes into memory books, gossip, stories and legends. A child may take up a parent's unanswered `avenge`.
 *
 * Only the bold, ambitious or wronged dream, from 16 to 45, at most one in `PER_PEOPLE` of a place; looked at on the place's weekday.
 */
export const DREAM = {
  perPeople: 60,
  /** Candidates looked at a week in a place. */
  look: 14,
  minAge: 16,
  maxAge: 45,
  /** Weeks of readying before the gamble (fewer for the bold). */
  readyWeeks: 6,
  /** Most companions on a gamble. */
  companions: 2,
  /** A kin's death by a band this recent can start an `avenge`. */
  avengeDays: 1080,
  /** A dream not gambled within this many days is let go. */
  lapse: 720,
} as const;

export type DreamKind = "avenge" | "renown" | "relic" | "found" | "rise";
export type DreamStep = "ready" | "gamble" | "leading";

export interface DreamData {
  kind: DreamKind;
  /** A band (pack id), a relic id, a rivalry id, or null for `found`. */
  target: string | null;
  targetName: string;
  why: string;
  step: DreamStep;
  weeks: number;
  companions: string[];
  /** What the player's help (coin, gear, a lesson) adds to the party when it comes to a fight (N112). */
  help?: number;
  /** For a finished one: what came of it. */
  outcome?: string;
}
export type Dream = Rec<DreamData>;

export const dreamOf = (store: Pick<WorldStore, "records">, who: string): Dream | undefined => {
  const d = store.records.get<DreamData>(`dream:${who}`);
  return d && d.status === "open" ? d : undefined;
};

export const DREAM_WORDS: Record<DreamKind, string> = {
  avenge: "to avenge their kin on",
  renown: "to make a name by bringing down",
  relic: "to find",
  found: "to found a place of their own",
  rise: "to beat their rival",
};

/** Give someone a dream (N89's songs and N83's crowded places call this too). Returns it, or undefined when they already have one. */
export function giveDream(realm: Realm, store: WorldStore, r: PersonRow, kind: DreamKind, target: string | null, targetName: string, why: string, day: number): Dream | undefined {
  if (dreamOf(store, r.id)) return undefined;
  const rec: Dream = { id: `dream:${r.id}`, kind: "dream", site: r.site, a: r.id, b: target, since: day, status: "open", ended: null, data: { kind, target, targetName, why, step: "ready", weeks: 0, companions: [] } };
  store.records.put<DreamData>(rec);
  recordLifeEvent(realm, store, { kind: "dream", actor: r.id, site: r.site, day, key: `dream:${r.id}:${day}`, details: `${r.name} has set their heart on ${kind === "found" ? DREAM_WORDS.found : `${DREAM_WORDS[kind]} ${targetName}`}`, importance: 3, why });
  tally(realm, `dreams_${kind}`);
  return rec;
}

const DEATH_KIN_ORDER = ["mother", "father", "spouse"] as const;

/** The realm's day: each place on its weekday. */
export function dreamsDay(realm: Realm, store: WorldStore, day: number): void {
  for (const s of livedIn(realm)) {
    if (!dueToday(s.id, day)) continue;
    const rows = homeRows(realm, store, s.id, day);
    if (rows.length < 12) continue;
    dreamsAt(realm, store, s, rows, day);
  }
}

export function dreamsAt(realm: Realm, store: WorldStore, s: Settlement, rows: readonly PersonRow[], day: number): void {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const open = store.records.openAt<DreamData>("dream", s.id);
  // 1. New dreamers, while there is room.
  let room = Math.floor(rows.length / DREAM.perPeople) - open.length;
  if (room > 0) {
    const rng = diceFor(realm, "dream-pick", s.id, day);
    const pool = rows.filter((r) => grown(r, day) && ageOf(r, day) >= DREAM.minAge && ageOf(r, day) <= DREAM.maxAge && !r.figure && !dreamOf(store, r.id));
    for (let i = 0; i < DREAM.look && room > 0 && pool.length > 0; i++) {
      const r = pool.splice(Math.floor(rng() * pool.length), 1)[0]!;
      if (pickDream(realm, store, s, r, day)) room--;
    }
  }
  // 2. Each dream's week.
  for (const d of store.records.openAt<DreamData>("dream", s.id)) {
    const r = byId.get(d.a!) ?? store.people.get(d.a!);
    if (!r || r.death !== null) {
      store.records.end(d.id, day, "ended", { outcome: "the dreamer died" });
      continue;
    }
    if (r.site !== s.id || r.away || r.captive) continue;
    weekOf(realm, store, s, d, r, byId, day);
  }
}

/** Does this person dream now, and of what? The first that fits: a kin killed by a band, a stuck land ambition, a band to make a name on. */
function pickDream(realm: Realm, store: WorldStore, s: Settlement, r: PersonRow, day: number): boolean {
  const tr = traitsOfRow(r);
  const t = temperOf(r);
  // Avenge: a parent or spouse (or child) killed by a band of the wild that still lives.
  const kin = [...DEATH_KIN_ORDER.map((k) => r[k]).filter((x): x is string => !!x), ...store.people.childrenOf(r.id).map((c) => c.id)];
  for (const k of kin) {
    const dead = store.people.get(k);
    if (!dead?.death) continue;
    const rec = JSON.parse(dead.death) as { killer?: string; day: number };
    const band = rec.killer ? realm.packs[rec.killer] : undefined;
    if (!band || band.count <= 0 || day - rec.day > DREAM.avengeDays) continue;
    if (tr.bravery + (1 - t.forgiveness) < 0.9) continue;
    return !!giveDream(realm, store, r, "avenge", band.id, bandWords(realm, band), `${dead.name} was killed by ${bandWords(realm, band)}`, day);
  }
  const bold = tr.bravery > 0.6 || tr.ambition > 0.65;
  if (!bold) return false;
  // Found: their land ambition is stuck and their place has no plots left to have.
  const amb = store.careers.ambitionOf(r.id);
  if (amb && amb.kind === "land" && amb.step === 0 && amb.frustration >= 0.4 && tr.bravery > 0.45) {
    const room = plotRoom({ population: s.population, plots: plotsHeld(store, s.id), s });
    if (room <= 0 || amb.frustration >= 0.6) return !!giveDream(realm, store, r, "found", null, "a new place", `no land to be had in ${s.name}`, day);
  }
  // Renown: a band that raids this place, or a named leader near it.
  if (tr.bravery > 0.7) {
    const band = bandsAbout(realm, s).find((p) => p.alpha || p.foe === s.id);
    if (band) return !!giveDream(realm, store, r, "renown", band.id, bandWords(realm, band), band.foe === s.id ? `${bandWords(realm, band)} raided ${s.name}` : `${bandWords(realm, band)} is feared round ${s.name}`, day);
  }
  return false;
}

/** Freeholds held in a place: its people whose land ambition has a plot (N40's rung 1 or more). */
function plotsHeld(store: WorldStore, site: string): number {
  let n = 0;
  for (const a of store.careers.allAmbitions()) if (a.kind === "land" && a.step >= 1 && store.people.get(a.who)?.site === site) n++;
  return n;
}

/** The bands of the wild within two cells of a place, strongest first. */
export function bandsAbout(realm: Realm, s: Settlement): Pack[] {
  const st = peekWild(realm);
  const c = st ? homeCell(st.cells, s.pos) : undefined;
  if (!st || !c) return [];
  const out: Pack[] = [];
  for (const p of Object.values(realm.packs)) {
    if (!p.cell || p.count <= 0) continue;
    const pc = st.cells[p.cell];
    if (pc && Math.abs(pc.cx - c.cx) <= 2 && Math.abs(pc.cy - c.cy) <= 2) out.push(p);
  }
  return out.sort((a, b) => b.count - a.count || (a.id < b.id ? -1 : 1));
}

export function bandWords(realm: Realm, p: Pack): string {
  const lead = p.alpha ? realm.figures[p.alpha] : undefined;
  const k = p.kind ? kindOf(p.kind) : undefined;
  return lead?.alive ? `${lead.name} and their ${k?.plural ?? p.species}` : `the ${k?.plural ?? p.species} of ${p.cell ? `the wild at ${p.cell}` : "the woods"}`;
}

/** A dream's week: readying (coin put by, friends won to it), then the gamble. */
function weekOf(realm: Realm, store: WorldStore, s: Settlement, d: Dream, r: PersonRow, byId: ReadonlyMap<string, PersonRow>, day: number): void {
  if (day - d.since > DREAM.lapse) {
    store.records.end(d.id, day, "let-go", { outcome: "they let it go" });
    return;
  }
  const data = { ...d.data, weeks: d.data.weeks + 1 };
  if (data.step === "ready") {
    // Friends who would follow them: fond of them, grown, here, brave enough, not dreaming themselves.
    if (data.companions.length < DREAM.companions && (data.kind === "avenge" || data.kind === "renown" || data.kind === "relic")) {
      const friends = store.social
        .relsOf(r.id)
        .filter((x) => x.affection >= 30)
        .map((x) => byId.get(x.b))
        .filter((f): f is PersonRow => !!f && grown(f, day) && ageOf(f, day) <= 55 && !data.companions.includes(f.id) && !dreamOf(store, f.id) && traitsOfRow(f).bravery > 0.4)
        .sort((a, b) => (a.id < b.id ? -1 : 1));
      if (friends[0]) data.companions = [...data.companions, friends[0].id];
    }
    const need = traitsOfRow(r).bravery > 0.75 ? DREAM.readyWeeks - 2 : DREAM.readyWeeks;
    if (data.weeks >= need) data.step = data.kind === "found" ? "leading" : "gamble";
    store.records.patch<DreamData>(d.id, { data });
    return;
  }
  if (data.step !== "gamble") {
    store.records.patch<DreamData>(d.id, { data });
    return;
  }
  // The gamble: once readied, on the next look of their place.
  const rng = diceFor(realm, "dream-gamble", d.id, day);
  const party = [r, ...data.companions.map((c) => byId.get(c)).filter((x): x is PersonRow => !!x && x.death === null)];
  if (data.kind === "avenge" || data.kind === "renown") return huntBand(realm, store, s, d, r, party, rng, day);
  if (data.kind === "relic") return seekRelic(realm, store, s, d, r, party, rng, day);
  if (data.kind === "rise") return riseOver(realm, store, s, d, r, rng, day);
}

/** What one of a party brings to a fight: nerve, their trade (soldiers, guards and hunters are fighters), and their youth. */
export function personPower(r: PersonRow, day: number): number {
  const tr = traitsOfRow(r);
  const fighter = ["soldier", "guard", "hunter", "knight", "mercenary", "adventurer", "watchman"].includes(r.job) ? 5 : 0;
  const age = ageOf(r, day);
  return 3 + 4 * tr.bravery + fighter + (age > 50 ? -1 : 0);
}

export function finish(realm: Realm, store: WorldStore, d: Dream, r: PersonRow, status: "won" | "failed" | "dead", outcome: string, day: number, witnesses: string[], importance: number): void {
  store.records.end(d.id, day, status, { outcome });
  recordLifeEvent(realm, store, { kind: status === "won" ? "dream-won" : "dream-failed", actor: r.id, ...(d.b ? { target: d.b } : {}), site: d.site ?? r.site, day, key: `dream:${r.id}:${status}:${day}`, details: outcome, importance, witnesses, why: d.data.why });
  tally(realm, `dreams_${status}`);
  if (status === "won") {
    const amb = store.careers.ambitionOf(r.id);
    if (amb) store.careers.setAmbition({ ...amb, strength: Math.min(1, round2(amb.strength + 0.15)), frustration: Math.max(0, round2(amb.frustration - 0.3)) });
  }
}

/** Hunt the band: the party against its real strength; they went out sized to what they believed (N84), which may have been less. */
function huntBand(realm: Realm, store: WorldStore, s: Settlement, d: Dream, r: PersonRow, party: PersonRow[], rng: Rng, day: number): void {
  const p = d.data.target ? realm.packs[d.data.target] : undefined;
  if (!p || p.count <= 0) {
    finish(realm, store, d, r, "failed", `${r.name} went out for ${d.data.targetName}, but someone else had already brought them down`, day, [], 2);
    return;
  }
  const believed = believedCount(realm, s.id, p.id) ?? p.count;
  const side = packSide(realm, p);
  // Wise heads wait: a party that believes the band far too strong for it waits another week (the dream lapses in time).
  const ours = party.reduce((a, x) => a + personPower(x, day), d.data.help ?? 0);
  const believedStrength = side.strength * (believed / Math.max(1, p.count));
  if (believedStrength > ours * 3 && rng() < 0.7) {
    store.records.patch<DreamData>(d.id, { data: { weeks: d.data.weeks + 1 } });
    return;
  }
  const win = ours / (ours + side.strength);
  const won = rng() < win;
  const names = party.map((x) => x.name);
  if (won) {
    const killed = Math.max(1, Math.min(p.count, Math.round(p.count * (0.3 + 0.5 * rng()))));
    lose(p, killed, day, `killed by ${names.join(" and ")}`, r.id);
    let leader = "";
    const lead = p.alpha ? realm.figures[p.alpha] : undefined;
    if (lead?.alive && rng() < 0.5) {
      killFigure(realm, lead, day, `killed by ${r.name}`, { cause: "battle", killer: r.id });
      leader = `, and ${lead.name} fell to ${r.name}'s hand`;
    }
    const text = `${names.join(" and ")} went out after ${d.data.targetName} and killed ${killed}${leader}`;
    finish(realm, store, d, r, "won", text, day, party.map((x) => x.id), d.data.kind === "avenge" ? 6 : 5);
    for (const x of party) if (x.id !== r.id) feel(store, x.id, r.id, { respect: 15, affection: 8 }, day);
    if (leader || killed >= 5) realmNews(realm, day, s.id, "deed", `${r.name} of ${s.name} ${d.data.kind === "avenge" ? "avenged their kin on" : "brought down"} ${d.data.targetName}${leader}.`, leader ? 6 : 4, [r.name, s.name], { why: d.data.why, people: [r.id] });
    return;
  }
  // Lost: the band's dice for each of the party, the dreamer first.
  const dead: string[] = [];
  for (const x of party) {
    if (rng() < (x.id === r.id ? 0.45 : 0.3)) {
      killPerson(realm, store, x.id, { cause: "beast", day, site: s.id, killer: p.id, note: `killed going after ${d.data.targetName}` });
      tookLife(p, day, { who: x.id, name: x.name });
      dead.push(x.name);
    } else {
      recordLifeEvent(realm, store, { kind: "injury", actor: x.id, target: p.id, site: s.id, day, key: `dream-hurt:${x.id}:${day}`, details: `${x.name} was hurt going after ${d.data.targetName}`, importance: 3 });
    }
  }
  const rDied = dead.includes(r.name);
  const text = `${names.join(" and ")} went out after ${d.data.targetName}${believed < p.count * 0.7 ? `, thinking them ${believed} when they were ${p.count},` : ""} and were beaten${dead.length > 0 ? `: ${dead.join(" and ")} did not come back` : ""}`;
  if (!rDied) finish(realm, store, d, r, "failed", text, day, party.map((x) => x.id), 4);
  else {
    store.records.end(d.id, day, "dead", { outcome: text });
    tally(realm, "dreams_dead");
    passAvenge(realm, store, r, p, day);
  }
  if (dead.length > 0) realmNews(realm, day, s.id, "beast", `${cap(text)}.`, 3, [s.name], { why: d.data.why });
}

/** A dreamer killed by the band they went after: a grown child, brave and unforgiving, may take it up. */
function passAvenge(realm: Realm, store: WorldStore, r: PersonRow, p: Pack, day: number): void {
  for (const c of store.people.childrenOf(r.id).sort((a, b) => a.born_day - b.born_day || (a.id < b.id ? -1 : 1))) {
    if (c.death !== null || !grown(c, day) || ageOf(c, day) > DREAM.maxAge) continue;
    const tr = traitsOfRow(c);
    if (tr.bravery + (1 - temperOf(c).forgiveness) < 1) continue;
    giveDream(realm, store, c, "avenge", p.id, bandWords(realm, p), `${r.name} died going after ${bandWords(realm, p)}`, day);
    return;
  }
}

/** Seek the relic (N89): a delve at the place the legend tells of, against the danger there. */
function seekRelic(realm: Realm, store: WorldStore, s: Settlement, d: Dream, r: PersonRow, party: PersonRow[], rng: Rng, day: number): void {
  const relic: Relic | undefined = relicsOf(realm).find((x) => x.id === d.data.target);
  if (!relic || relic.found) {
    finish(realm, store, d, r, "failed", `${r.name} set out to find ${d.data.targetName}, but it had already been found`, day, [], 2);
    return;
  }
  const ours = party.reduce((a, x) => a + personPower(x, day), d.data.help ?? 0);
  const odds = ours / (ours + relic.danger);
  const names = party.map((x) => x.name).join(" and ");
  if (rng() < odds * 0.6) {
    relic.found = { by: r.id, name: r.name, day };
    const row = store.notables.get(relic.item);
    if (row) {
      store.notables.put({ ...row, holder: r.id, holder_since: day, lost: null, history: JSON.stringify([...JSON.parse(row.history), { day, kind: "found", who: r.id, name: r.name, site: relic.site }]) });
    }
    finish(realm, store, d, r, "won", `${names} found ${relic.name}, lost at ${relic.placeName}`, day, party.map((x) => x.id), 6);
    recordLifeEvent(realm, store, { kind: "relic-found", actor: r.id, site: s.id, day, key: `relic:${relic.id}`, details: `${r.name} found ${relic.name}`, importance: 6, witnesses: party.map((x) => x.id) });
    realmNews(realm, day, relic.site, "discovery", `${r.name} of ${s.name} has found ${relic.name}, lost since ${relic.lostHow}.`, 8, [r.name, s.name], { why: `a song of ${relic.legendTitle}`, people: [r.id] });
    tally(realm, "relics_found");
    return;
  }
  const died = rng() < 0.25;
  const text = `${names} went looking for ${relic.name} at ${relic.placeName} and came back with nothing${died ? `; ${r.name} never came back at all` : ""}`;
  if (died) {
    killPerson(realm, store, r.id, { cause: "accident", day, site: s.id, note: `lost seeking ${relic.name}` });
    store.records.end(d.id, day, "dead", { outcome: text });
    tally(realm, "dreams_dead");
  } else {
    // One try a year: back to readying.
    if (rng() < 0.5) finish(realm, store, d, r, "failed", text, day, party.map((x) => x.id), 3);
    else store.records.patch<DreamData>(d.id, { data: { step: "ready", weeks: -40 } });
  }
}

/** Beat the rival once and for all (N90): a contest in front of the place; the winner's rivalry ends, the loser's dream does. */
function riseOver(realm: Realm, store: WorldStore, s: Settlement, d: Dream, r: PersonRow, rng: Rng, day: number): void {
  const rv = d.data.target ? store.records.get<{ heat: number }>(d.data.target) : undefined;
  const otherId = rv ? (rv.a === r.id ? rv.b : rv.a) : null;
  const other = otherId ? store.people.get(otherId) : null;
  if (!rv || rv.status !== "open" || !other || other.death !== null) {
    finish(realm, store, d, r, "failed", `${r.name}'s rival was gone before they could settle it`, day, [], 2);
    return;
  }
  const mine = (r.skill ?? 1) + 3 * traitsOfRow(r).bravery + 3 * rng();
  const theirs = (other.skill ?? 1) + 3 * traitsOfRow(other).bravery + 3 * rng();
  if (mine >= theirs) {
    store.records.end(rv.id, day, "settled", { winner: r.id });
    finish(realm, store, d, r, "won", `${r.name} beat ${other.name} before all ${s.name}, and their rivalry is settled`, day, [other.id], 4);
  } else {
    store.records.patch<{ heat: number }>(rv.id, { data: { heat: Math.min(1, rv.data.heat + 0.2) } });
    finish(realm, store, d, r, "failed", `${r.name} tried to best ${other.name} before all ${s.name}, and lost`, day, [other.id], 4);
  }
}

/** Give a rival dream to the sorer of a hot rivalry (N90 calls it). */
export function rivalDream(realm: Realm, store: WorldStore, r: PersonRow, rivalryId: string, otherName: string, day: number): void {
  if (unitFor(realm.seed, "rival-dream", r.id, rivalryId) > traitsOfRow(r).ambition) return;
  giveDream(realm, store, r, "rise", rivalryId, otherName, `their rivalry with ${otherName}`, day);
}

const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);

/** Counts for the admin. */
export function dreamCounts(store: Pick<WorldStore, "records">): { open: Record<string, number>; ended: Record<string, number> } {
  const open: Record<string, number> = {};
  const ended: Record<string, number> = {};
  for (const d of store.records.list<DreamData>("dream")) {
    if (d.status === "open") open[`${d.data.kind} (${d.data.step})`] = (open[`${d.data.kind} (${d.data.step})`] ?? 0) + 1;
    else ended[`${d.data.kind} ${d.status}`] = (ended[`${d.data.kind} ${d.status}`] ?? 0) + 1;
  }
  return { open, ended };
}
