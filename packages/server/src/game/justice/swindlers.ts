import { peekEstates } from "../estates/state.js";
import { realmNews } from "../realm/log.js";
import type { Settlement } from "../realm/types.js";
import type { WeekCtx } from "./ctx.js";
import { byIdOrder, honesty, purseToPurse } from "./ctx.js";
import { count, JUS, jusDice, justicePart, note, type Swindler } from "./state.js";

const KINDS: Array<Swindler["kind"]> = ["quack", "cardsharp", "false heir"];
const TRICK: Record<Swindler["kind"], string> = { quack: "a cure-all of coloured water", cardsharp: "a game of cups and a pea", "false heir": "a tale of a lost inheritance and a loan to claim it" };

/**
 * C6 swindlers on the road (N100; the fake relic sellers are N99's H1). A sly soul of a place (little honesty, no trade of note) takes to
 * the road as a quack with a painted cart, a cardsharp or a false heir. Each week where they are, a crowd gathers and a few are gulled
 * (their households' purses to the swindler's own household, townsfolk coin between purses); then they move on to the next place before
 * they are caught. Sometimes they are not quick enough: a fraud case (theft before the law, N48) where they were caught. After half a year
 * they go home with what they made. Shown: the quack's painted cart in the square, and the crowd round it.
 */
export function swindlersWeek(c: WeekCtx): void {
  const { realm, s, day } = c;
  const st = justicePart(realm);
  const rng = jusDice(realm, "swindle", s.id, day);
  // A new one sets out from here.
  const out = Object.values(st.swindlers).some((x) => !x.fate && x.home === s.id);
  if (!out && rng() < JUS.swindler()) {
    const sly = c.adults
      .filter((r) => !r.figure && honesty(r) < 0.25 && r.job !== "guard" && r.job !== "priest" && (r.shop === null || r.shop === undefined) && !st.swindlers[r.id])
      .sort((a, b) => honesty(a) - honesty(b) || byIdOrder(a, b))[0];
    if (sly) {
      const kind = KINDS[Math.floor(rng() * KINDS.length)]!;
      st.swindlers[sly.id] = { id: sly.id, name: sly.name, home: s.id, at: s.id, kind, since: day, arrived: day, gulled: 0, coin: 0, paint: Math.floor(rng() * 6) };
      c.evt("swindle", sly.id, `swindler:${sly.id}`, `${sly.name} took to the road from ${s.name} as a ${kind}`, 2, { why: "easy coin" });
      count(realm, "swindlers");
      note(realm, day, s.id, `${sly.name} took to the road as a ${kind}`);
    }
  }
  // Those working this place (come before today).
  for (const sw of Object.values(st.swindlers).sort(byIdOrder)) {
    if (sw.fate || sw.at !== s.id || sw.arrived >= day) continue;
    const r2 = jusDice(realm, "swindle-work", sw.id, day);
    const home = peekEstates(realm)?.purses ?? {};
    const own = c.store.people.get(sw.id);
    if (!own || own.death !== null) {
      sw.fate = "home";
      sw.ended = day;
      continue;
    }
    const purse = own.home === null ? undefined : home[`hh:${sw.home}:${own.home}`];
    const marks = c.adults.filter((r) => r.id !== sw.id && honesty(r) > 0.2).sort(byIdOrder);
    const n = Math.min(marks.length, 2 + Math.floor(r2() * 4));
    let took = 0;
    const gulled: string[] = [];
    for (let k = 0; k < n; k++) {
      const m = marks[Math.floor(r2() * marks.length)]!;
      const got = purseToPurse(c.purseOf(m), purse, JUS.gull());
      if (got > 0) {
        took += got;
        gulled.push(m.id);
      }
    }
    sw.gulled += gulled.length;
    sw.coin += took;
    if (gulled.length > 0) c.evt("swindle", sw.id, `swindle:${sw.id}:${day}`, `${sw.name}, a ${sw.kind} at ${s.name}, sold ${TRICK[sw.kind]} to ${gulled.length} of the place`, 2, { witnesses: gulled.slice(0, 4) });
    // Caught before they could leave.
    if (r2() < JUS.caught()) {
      sw.fate = "caught";
      sw.ended = day;
      c.store.records.put({ id: `case:swindle:${sw.id}:${day}`, kind: "case", site: s.id, a: gulled[0] ?? null, b: sw.id, since: day, status: "open", ended: null, data: { crime: "theft", accused: sw.id, ...(gulled[0] ? { accuser: gulled[0], witnesses: gulled.slice(0, 3) } : {}), text: `swindling as a ${sw.kind}` } });
      realmNews(realm, day, s.id, "crime", `A ${sw.kind}, ${sw.name} of ${realm.settlements[sw.home]?.name ?? "elsewhere"}, was caught swindling in ${s.name}.`, 2, [s.name, sw.name]);
      count(realm, "swindlers-caught");
      continue;
    }
    if (day - sw.since >= JUS.swindleWeeks() * 7) {
      sw.fate = "home";
      sw.ended = day;
      continue;
    }
    // On to the next place before word gets round.
    const next = s.roads
      .map((id) => realm.settlements[id])
      .filter((x): x is Settlement => !!x && !x.abandoned && !x.fallen && !x.way && x.id !== s.id)
      .sort(byIdOrder);
    if (next.length > 0) {
      sw.at = next[Math.floor(r2() * next.length)]!.id;
      sw.arrived = day;
    }
  }
}

/** A swindler at work in a place this week (the view's cart). */
export const swindlerAt = (st: { swindlers: Record<string, Swindler> }, site: string): Swindler | undefined =>
  Object.values(st.swindlers)
    .filter((x) => !x.fate && x.at === site)
    .sort(byIdOrder)[0];
