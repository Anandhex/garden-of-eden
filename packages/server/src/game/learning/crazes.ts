import { feastOn, FEAST_NAMES } from "../feasts/day.js";
import { loadGames } from "../leisure/games.js";
import { realmNews } from "../realm/log.js";
import type { Realm } from "../realm/types.js";
import { byIdOrder, neighbours, type LeCtx } from "./ctx.js";
import { count, LEARN, learningPart, leUnit, note, placeLe } from "./state.js";

/** Songs and dances that come and go (with the leisure catalog's games). */
const TUNES: Array<{ id: string; name: string; kind: string }> = [
  { id: "song_miller", name: "the Miller's Daughter", kind: "song" },
  { id: "song_crow", name: "Three Crows", kind: "song" },
  { id: "dance_ring", name: "the ring dance", kind: "dance" },
  { id: "dance_hey", name: "the hey", kind: "dance" },
  { id: "game_hoops", name: "hoop and stick", kind: "contest" },
  { id: "game_knucklebones", name: "knucklebones", kind: "table" },
];

/** Every pastime that can become the craze: the leisure games (N41) and the songs and dances. */
export function pastimes(): Array<{ id: string; name: string; kind: string }> {
  let games: Array<{ id: string; name: string; kind: string }> = [];
  try {
    games = loadGames().map((g) => ({ id: g.id, name: g.name, kind: g.kind }));
  } catch {
    games = [];
  }
  return [...games, ...TUNES].sort((a, b) => (a.id < b.id ? -1 : 1));
}

/**
 * K9 games and pastimes that change (N103). A new game, song or dance becomes the craze at a feast (N87) or comes along the road from a
 * neighbour that has it (realm.ts); it holds for some months and fades, and the next takes its place. Shown: the craze being played in the
 * square at the fair (a ring of people round two players, dancers in a ring, a singer), changing over the years.
 */
export function crazesWeek(c: LeCtx): void {
  const { realm, s, day, pl } = c;
  if (pl.craze && day - pl.craze.since >= LEARN.crazeWeeks() * 7) {
    note(realm, day, s.id, `${pl.craze.name} has had its day`);
    delete pl.craze;
  }
  const leader = () => c.adults.concat(c.children).slice().sort((a, b) => leUnit(realm, "crazer", a.id, day) - leUnit(realm, "crazer", b.id, day) || byIdOrder(a, b))[0];
  // Carried from a neighbour.
  if (pl.caughtCraze && pl.caughtCraze.day < day) {
    const cc = pl.caughtCraze;
    delete pl.caughtCraze;
    if (pl.craze?.id !== cc.id) {
      pl.craze = { id: cc.id, name: cc.name, kind: cc.kind, since: day, from: cc.from };
      count(realm, "crazes-caught");
      const who = leader();
      if (who) c.evt("craze", who.id, `craze:${s.id}:${cc.id}:${day}`, `Everyone at ${s.name} is mad for ${cc.name}, brought from ${realm.settlements[cc.from]?.name ?? "down the road"}`, 1);
      return;
    }
  }
  // Born at a feast.
  const feast = Array.from({ length: 7 }, (_, k) => feastOn(day + k)).find((f) => f !== null);
  if (!feast || leUnit(realm, "craze", s.id, day) >= LEARN.craze()) return;
  const all = pastimes().filter((p) => p.id !== pl.craze?.id);
  const p = all[Math.floor(leUnit(realm, "craze-which", s.id, day) * all.length)];
  if (!p) return;
  pl.craze = { id: p.id, name: p.name, kind: p.kind, since: day };
  count(realm, "crazes-born");
  const who = leader();
  if (who) c.evt("craze", who.id, `craze:${s.id}:${p.id}:${day}`, `${p.name} was the craze at ${FEAST_NAMES[feast]} in ${s.name}; nobody can stop playing it`, 1);
  realmNews(realm, day, s.id, "life", `At ${FEAST_NAMES[feast]} in ${s.name}, ${p.name} became all the rage.`, 1, [s.name]);
}

/** The realm's week (K9): a craze is carried along a road to a neighbour (taken up there next week). */
export function crazesRealmWeek(realm: Realm, day: number): void {
  const st = learningPart(realm);
  for (const id of Object.keys(st.places).sort()) {
    const s = realm.settlements[id];
    const cz = st.places[id]!.craze;
    if (!s || !cz || cz.since >= day) continue;
    for (const n of neighbours(realm, s)) {
      const np = placeLe(realm, n.id);
      if (np.craze?.id === cz.id || np.caughtCraze || leUnit(realm, "craze-spread", id, n.id, day) >= LEARN.crazeSpread()) continue;
      np.caughtCraze = { id: cz.id, name: cz.name, kind: cz.kind, from: id, day };
    }
  }
}
