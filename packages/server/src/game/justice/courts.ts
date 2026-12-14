import type { Realm, Settlement } from "../realm/types.js";
import { crimes } from "../law/sentence.js";
import { jail, type CaseData } from "../law/trial.js";
import { realmNews } from "../realm/log.js";
import type { WeekCtx } from "./ctx.js";
import { count, JUS, justicePart, note, type Circuit } from "./state.js";

/** Held for the judge and never reached: let the place try it itself after half a year. */
const HOLD_MAX = 182;
const FAR = 100000;
const TOWNS = new Set(["town", "city", "capital"]);

/** A kingdom's towns on the judge's round, in a fixed order. */
const roundOf = (realm: Realm, k: string): string[] =>
  Object.values(realm.settlements)
    .filter((s) => s.kingdom === k && TOWNS.has(s.kind) && !s.abandoned && !s.fallen && !s.way)
    .map((s) => s.id)
    .sort();

/**
 * G3 travelling courts, the realm's part (N100): once a week (day % 7 === 0) each kingdom's judge (the crown's justice: the head of its
 * capital, else its ruler) rides on to the next town of the round when their stay is done. Reads only the places and figures.
 */
export function circuitsDay(realm: Realm, day: number): void {
  if (day % 7 !== 0) return;
  const st = justicePart(realm);
  for (const k of Object.values(realm.kingdoms).sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const towns = roundOf(realm, k.id);
    const cap = realm.settlements[k.capital];
    const judge = [cap?.leader, k.ruler].map((id) => (id ? realm.figures[id] : undefined)).find((f) => f?.alive);
    if (k.fallen || towns.length === 0 || !judge) {
      delete st.circuits[k.id];
      continue;
    }
    const c: Circuit | undefined = st.circuits[k.id];
    if (!c) {
      st.circuits[k.id] = { judge: judge.id, judgeName: judge.name, towns, at: towns.includes(k.capital) ? k.capital : towns[0]!, arrived: day, until: day + JUS.circuitWeeks() * 7 };
      continue;
    }
    c.towns = towns;
    c.judge = judge.id;
    c.judgeName = judge.name;
    if (day < c.until) continue;
    const i = towns.indexOf(c.at);
    c.at = towns[(i + 1) % towns.length]!;
    c.arrived = day;
    c.until = day + JUS.circuitWeeks() * 7;
  }
}

/** The circuit whose judge sits at a place now, if any. */
export const courtAt = (realm: Realm, s: Pick<Settlement, "id" | "kingdom">, day: number): Circuit | undefined => {
  const c = s.kingdom ? justicePart(realm).circuits[s.kingdom] : undefined;
  return c && c.at === s.id && day < c.until ? c : undefined;
};

/**
 * G3 travelling courts, a place's week (N100). In a town on the judge's round, a serious case (a crime of weight `assize_at` or more:
 * banditry, kidnapping, killing, sedition, arson, murder) is not tried by the place's head (N48) but waits for the judge, the accused in
 * the gaol (C3) meanwhile. When the judge has come (the week after they arrive), the held cases are put before the court that day
 * (`assize` set: N48's trials take them), the waiting are let out of the cell to stand trial, and judgement day draws a crowd to the hall
 * or the square. A case held half a year with no judge goes before the place's head. Shown: the judge's procession arriving and the court
 * held in the square with its crowd.
 */
export function courtsWeek(c: WeekCtx): void {
  const { realm, store, s, day, pl } = c;
  delete pl.court;
  pl.waiting = 0;
  const circuit = s.kingdom ? justicePart(realm).circuits[s.kingdom] : undefined;
  if (!circuit || !circuit.towns.includes(s.id)) return;
  const open = store.records.openAt<CaseData>("case", s.id, (x) => x.data.accused !== "player").sort((a, b) => (a.id < b.id ? -1 : 1));
  // Serious cases held for the judge, the accused in the cell.
  for (const cs of open) {
    if (cs.data.assize !== undefined) continue;
    if ((crimes()[cs.data.crime]?.weight ?? 0) < JUS.assizeAt()) continue;
    store.records.patch<CaseData>(cs.id, { data: { assize: FAR } });
    cs.data.assize = FAR;
    const row = store.people.get(cs.data.accused);
    if (row && row.death === null && row.site === s.id) jail(store, row, day + FAR, day, "awaiting the judge");
  }
  const held = open.filter((x) => x.data.assize === FAR);
  const sitting = circuit.at === s.id && circuit.arrived < day && day < circuit.until;
  const release = (id: string) => {
    store.records.patch<CaseData>(id, { data: { assize: day } });
    const accused = store.records.get<CaseData>(id)?.data.accused;
    for (const j of store.records.open<{ until: number; why: string }>("jail", (x) => x.a === accused && x.data.why === "awaiting the judge")) store.records.end(j.id, day, "to trial");
  };
  if (sitting && held.length > 0) {
    for (const cs of held) release(cs.id);
    const crowd = Math.min(40, Math.round(c.adults.length / 5));
    pl.court = { judge: circuit.judgeName, cases: held.length, crowd };
    c.evt("assize", circuit.judge, `assize:${s.id}:${day}`, `${circuit.judgeName} held the crown's court in ${s.name}, with ${held.length} case${held.length > 1 ? "s" : ""} before it`, 3, { witnesses: c.adults.slice(0, 6).map((r) => r.id) });
    realmNews(realm, day, s.id, "justice", `The crown's judge, ${circuit.judgeName}, sits in ${s.name}: ${held.length} case${held.length > 1 ? "s" : ""} to be heard, and the town has come to see.`, 2, [s.name]);
    count(realm, "assizes");
    count(realm, "assize-cases", held.length);
    note(realm, day, s.id, `assize under ${circuit.judgeName}: ${held.length} cases`);
    return;
  }
  if (sitting) pl.court = { judge: circuit.judgeName, cases: 0, crowd: Math.min(12, Math.round(c.adults.length / 12)) };
  for (const cs of held) if (day - cs.since > HOLD_MAX) release(cs.id);
  pl.waiting = held.filter((cs) => day - cs.since <= HOLD_MAX).length;
}
