import { cultureAt } from "../culture/model.js";
import type { Realm, Settlement } from "../realm/types.js";
import { byIdOrder, neighbours, type LeCtx } from "./ctx.js";
import { clamp, count, LEARN, leUnit, note, peekLearning, r2 } from "./state.js";

/** What neighbours call a place's people, by its land. */
export const FOLK: Record<string, string> = { hills: "hill folk", marsh: "marsh folk", coast: "fish-eaters", forest: "wood folk", plains: "flatlanders", valley: "valley folk" };

/** How far a place lies from its crown's seat, 0 (the seat) .. 1 (far off). */
export function farFromSeat(realm: Realm, s: Settlement): number {
  const k = s.kingdom ? realm.kingdoms[s.kingdom] : undefined;
  const seat = k ? realm.settlements[k.capital] : undefined;
  if (!seat) return 1;
  let span = 1;
  for (const o of Object.values(realm.settlements)) span = Math.max(span, Math.abs(o.pos.x - seat.pos.x), Math.abs(o.pos.y - seat.pos.y));
  return clamp((Math.hypot(seat.pos.x - s.pos.x, seat.pos.y - s.pos.y) / span) * 1.5);
}

/** A place's dress colour (K5): its culture's, shifted as its ways drift (a hex string), and a word for its accent. */
export function dressOf(realm: Realm, site: string): { colour: string; accent: string } | null {
  const c = cultureAt(realm, site);
  const pl = peekLearning(realm)?.places[site];
  if (!c) return null;
  const drift = pl?.drift ?? 0;
  const base = c.colours[Math.floor(leUnit(realm, "dress", site) * c.colours.length)] ?? c.colours[0] ?? "#8a7a5a";
  const hex = /^#?[0-9a-f]{6}$/i.test(base) ? base.replace("#", "") : "8a7a5a";
  const n = parseInt(hex, 16);
  // Drift turns the dye: each channel moves by up to 60 one way or the other, by the place.
  const shift = (v: number, k: string) => clamp(Math.round(v + (leUnit(realm, "dye", site, k) - 0.5) * 120 * drift), 0, 255);
  const out = (shift((n >> 16) & 255, "r") << 16) | (shift((n >> 8) & 255, "g") << 8) | shift(n & 255, "b");
  const accent = drift < 0.15 ? "the crown's own speech" : drift < 0.4 ? "a country burr" : "a thick accent hard to follow";
  return { colour: `#${out.toString(16).padStart(6, "0")}`, accent };
}

/**
 * K5 dialects and customs that drift (N103). Each place's speech, dress and food drift slowly from its kingdom's, the faster the farther
 * it lies from the crown's seat; incomers (people who came from elsewhere: their `origin`) bring their own and the mix shows. Neighbours
 * whose ways have drifted apart mock each other's ways ("those hill folk"). Shown: the dress colours of a place's people differ by place,
 * and NPC jokes about the neighbours.
 */
export function customsWeek(c: LeCtx): void {
  const { realm, s, day, pl } = c;
  pl.drift = r2(clamp(pl.drift + LEARN.drift() * (0.3 + farFromSeat(realm, s)) - (s.kind === "capital" ? 0.01 : 0)));
  const incomers = c.rows.filter((r) => !!r.origin).length;
  pl.mixed = c.rows.length > 0 ? r2(incomers / c.rows.length) : 0;
  // Incomers pull the place's ways a little toward the realm's mix (back toward the middle).
  if (pl.mixed > 0.2) pl.drift = r2(clamp(pl.drift - LEARN.drift() * 0.5));
  // Mocking the neighbours: one whose ways are far from ours, or of another people.
  const mine = cultureAt(realm, s.id);
  const others = neighbours(realm, s).filter((n) => {
    const np = peekLearning(realm)?.places[n.id];
    return cultureAt(realm, n.id)?.id !== mine?.id || Math.abs((np?.drift ?? 0) - pl.drift) > 0.15 || n.terrain !== s.terrain;
  });
  if (others.length === 0 || leUnit(realm, "mock", s.id, day) >= LEARN.mock()) {
    if (pl.mocks && leUnit(realm, "mock-end", s.id, day) < 0.1) delete pl.mocks;
    return;
  }
  const n = others[Math.floor(leUnit(realm, "mock-who", s.id, day) * others.length)]!;
  pl.mocks = n.id;
  const wit = c.adults.slice().sort((a, b) => leUnit(realm, "wit", a.id, day) - leUnit(realm, "wit", b.id, day) || byIdOrder(a, b))[0];
  if (wit) c.evt("ways-mocked", wit.id, `mock:${s.id}:${n.id}:${day}`, `${wit.name} of ${s.name} had the tavern laughing at the ways of the ${FOLK[n.terrain] ?? "folk"} of ${n.name}`, 1);
  count(realm, "ways-mocked");
  note(realm, day, s.id, `mocking the ${FOLK[n.terrain] ?? "folk"} of ${n.name}`);
}
