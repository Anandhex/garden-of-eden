import { capList } from "../liveness/common.js";
import { lettersOf, writeLetter } from "../follow/letters.js";
import { criedAt } from "../statecraft/edicts.js";
import { warOf } from "../realm/diplomacy.js";
import { lettersOf as readsLetters } from "../people/traits.js";
import type { PersonRow } from "../../store/peopleStore.js";
import { byIdOrder, type LeCtx } from "./ctx.js";
import { count, LEARN, learningPart, leUnit, note } from "./state.js";

/** Most letters in the realm's post before townsfolk stop writing (the post is the follow system's: follow/letters.ts). */
const POST_MAX = 300;

/**
 * R6 messengers and letters (N103). A crown's riders bring its word to its towns when a law is cried or the crown is at war (a rider in at
 * the gate). Townsfolk who can write send letters to kin living elsewhere (the post of follow/letters.ts: carried by real travellers, lost
 * with them, as slow as the road). A letter waiting for a carrier may be opened by a spy or a curious carrier (read; nothing more is taken:
 * no secret is made of it, the N46 bound). A letter that comes to someone who cannot read is read aloud to them by a reader (K1). Shown:
 * riders galloping in, and a letter read aloud in a doorway to someone who can't read.
 */
export function lettersWeek(c: LeCtx): void {
  const { realm, s, day, pl } = c;
  const st = learningPart(realm);
  // ---- A crown's rider ----
  const k = s.kingdom ? realm.kingdoms[s.kingdom] : undefined;
  const cried = criedAt(realm, s.id, day);
  if (k && k.capital !== s.id && ((cried && day - cried.day < 7) || warOf(realm, `k:${k.id}`))) {
    if (pl.rider === undefined || day - pl.rider >= 14) {
      pl.rider = day;
      count(realm, "riders");
    }
  }
  const post = lettersOf(realm);
  // ---- Kin elsewhere: a letter written ----
  if (post.length < POST_MAX && leUnit(realm, "write", s.id, day) < LEARN.write() * Math.min(4, Math.max(1, c.adults.length / 40))) {
    const writers = c.adults.filter((r) => readsLetters(r) >= 2).sort((a, b) => leUnit(realm, "writer", a.id, day) - leUnit(realm, "writer", b.id, day));
    for (const w of writers.slice(0, 6)) {
      const kin = [w.mother, w.father, w.spouse].filter((x): x is string => !!x).map((id) => c.store.people.get(id)).find((r): r is PersonRow => !!r && r.death === null && r.site !== s.id && !!realm.settlements[r.site]);
      if (!kin) continue;
      writeLetter(realm, { from: w.id, fromName: w.name, to: kin.id, toName: kin.name, about: [], text: `${w.name} writes from ${s.name}: all are well, the harvest is ${s.food > 50 ? "good" : "thin"}, and they hope to see ${kin.name} before the winter.`, written: day, fromSite: s.id, toSite: kin.site });
      pl.letters++;
      count(realm, "letters-written");
      c.evt("letter-written", w.id, `letter:${w.id}:${day}`, `${w.name} wrote to ${kin.name} at ${realm.settlements[kin.site]!.name}`, 1, { target: kin.id });
      break;
    }
  }
  // ---- A waiting letter opened by a spy or a curious carrier ----
  const waiting = post.filter((l) => l.at === s.id && l.arrived === undefined && !l.lost && !st.opened.some((o) => o.id === l.id)).sort((a, b) => (a.id < b.id ? -1 : 1));
  const spy = c.adults.filter((r) => ["spy", "informer", "thief"].includes(r.job)).sort(byIdOrder)[0];
  const l = waiting[0];
  if (l && leUnit(realm, "open", l.id, day) < LEARN.open() * (spy ? 2 : 1)) {
    st.opened.push({ id: l.id, by: spy?.name ?? "a curious carrier", day });
    capList(st.opened, 200);
    count(realm, "letters-opened");
    if (spy) c.evt("letter-opened", spy.id, `opened:${l.id}`, `${spy.name} slit the seal of ${l.fromName}'s letter to ${l.toName} and read it before it went on`, 2, { why: "to know what is written" });
    note(realm, day, s.id, `${l.fromName}'s letter to ${l.toName} was opened on the way`);
  }
  // ---- Letters come in: read by their reader, or read aloud ----
  for (const x of post.filter((y) => y.toSite === s.id && y.arrived !== undefined && y.read === undefined && y.to !== "player").sort((a, b) => (a.id < b.id ? -1 : 1)).slice(0, 4)) {
    const to = c.byId.get(x.to);
    x.read = day;
    if (!to) continue;
    const late = day - x.written > 40;
    if (readsLetters(to) >= 1) {
      if (late) note(realm, day, s.id, `${x.fromName}'s letter reached ${to.name} too late, ${day - x.written} days on the road`);
      continue;
    }
    const reader = c.adults.filter((r) => r.id !== to.id && readsLetters(r) >= 1).sort((a, b) => (a.home === to.home ? -1 : 0) - (b.home === to.home ? -1 : 0) || byIdOrder(a, b))[0];
    if (!reader) continue;
    pl.readAloud = day;
    count(realm, "letters-read-aloud");
    c.evt("letter-read-aloud", reader.id, `aloud:${x.id}`, `${reader.name} read ${x.fromName}'s letter aloud to ${to.name}, who cannot read${late ? "; it had been weeks on the road" : ""}`, 2, { target: to.id });
  }
}
