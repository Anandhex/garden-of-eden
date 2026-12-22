import type { CrowdCast, CrowdDay, CrowdSim, Townsperson } from "@garden-of-eden/shared";
import { hashStr } from "@garden-of-eden/shared";
import type { LivePlace, LiveScene } from "./model.js";
import { wordsOf } from "./words.js";

/** Where a scene happens on the place's own map (N108): where the other one will be, how long the walk there is, and who stops to look. */

/** The longest anyone walks to have a word with someone; past it, it happens out of sight. */
const LONGEST_WALK = 150;
/** How near someone must be to stop and look, and the most who do. */
const EARSHOT = 9;
const LOOKERS = 6;

/** A spot in front of where someone is: their own tile out of doors, the doorstep when they're in. Null when they're asleep or away. */
function where(sim: CrowdSim, p: Townsperson, day: number, minute: number, today: CrowdDay): { x: number; y: number } | null {
  const at = sim.at(p, day, minute, today);
  if (at.doing === "asleep" || at.doing === "ill in bed") return null;
  if (at.inside !== undefined) return sim.map.buildings[at.inside]?.front ?? null;
  return at.visible ? { x: at.x, y: at.y } : null;
}

const RING = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [-1, 1],
  [1, -1],
  [-1, -1],
] as const;

/** Set a scene out on the map: they leave now, and meet when they get there. False when it can't be seen (someone asleep, too far, no map). */
export function setOut(sim: CrowdSim, today: CrowdDay, day: number, minute: number, sc: LiveScene): boolean {
  const a = sim.person(sc.who);
  const b = sim.person(sc.target);
  if (!a || !b || a === b) return false;
  const start = sim.at(a, day, minute, today);
  if (start.doing === "asleep" || start.doing === "ill in bed") return false;
  let meet = minute + 10;
  let spot: { x: number; y: number } | null = null;
  let side = { x: 0, y: 0 };
  for (let tries = 0; tries < 3; tries++) {
    const s = where(sim, b, day, meet, today);
    if (!s) return false;
    spot = s;
    const free = RING.map(([dx, dy]) => ({ x: s.x + dx, y: s.y + dy })).find((t) => sim.stands(t.x, t.y));
    if (!free) return false;
    side = free;
    const walk: CrowdDay = { ...today, cast: [{ id: a.id, x: side.x, y: side.y, via: [spot.x, spot.y], from: minute, to: 9999, doing: "" }] };
    let m = minute + 1;
    while (m <= minute + LONGEST_WALK && sim.at(a, day, m, walk).moving) m++;
    if (m > minute + LONGEST_WALK) return false;
    if (Math.abs(m - meet) <= 2) {
      meet = Math.max(meet, m);
      break;
    }
    meet = m;
  }
  sc.state = "coming";
  sc.from = { x: side.x, y: side.y, minute };
  sc.spot = spot!;
  sc.at = Math.max(meet, minute + 3);
  sc.until = sc.at + wordsOf(sc).minutes;
  return true;
}

/** Who is near enough to stop and look, now that it has begun: they stand round, facing it. */
export function gather(sim: CrowdSim, today: CrowdDay, day: number, minute: number, sc: LiveScene, busy: ReadonlySet<string>): void {
  const spot = sc.spot;
  if (!spot || !wordsOf(sc).hot) return;
  const taken = new Set([`${spot.x},${spot.y}`, `${sc.from!.x},${sc.from!.y}`]);
  const round: Array<{ x: number; y: number }> = [];
  for (const r of [2, 3]) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === r && sim.stands(spot.x + dx, spot.y + dy)) round.push({ x: spot.x + dx, y: spot.y + dy });
  const near = sim.roster.people
    .filter((p) => p.id !== sc.who && p.id !== sc.target && p.age >= 5 && !busy.has(p.id))
    .map((p) => ({ p, at: sim.at(p, day, minute, today) }))
    .filter(({ at }) => at.visible && Math.abs(at.x - spot.x) <= EARSHOT && Math.abs(at.y - spot.y) <= EARSHOT)
    .sort((x, y) => Math.hypot(x.at.x - spot.x, x.at.y - spot.y) - Math.hypot(y.at.x - spot.x, y.at.y - spot.y) || (x.p.id < y.p.id ? -1 : 1))
    .slice(0, LOOKERS);
  sc.watching = [];
  for (const { p, at } of near) {
    const free = round.filter((t) => !taken.has(`${t.x},${t.y}`)).sort((s, t) => Math.hypot(s.x - at.x, s.y - at.y) - Math.hypot(t.x - at.x, t.y - at.y))[0];
    if (!free) break;
    taken.add(`${free.x},${free.y}`);
    sc.watching.push({ id: p.id, x: free.x, y: free.y });
  }
}

const facing = (from: { x: number; y: number }, to: { x: number; y: number }): "n" | "e" | "s" | "w" => {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  return Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? "e" : "w") : dy >= 0 ? "s" : "n";
};

/** The parts people have in what goes on live here: walking to it, standing in it, looking on, carrying water to a fire. */
export function liveCast(place: LivePlace, sim: CrowdSim): CrowdCast[] {
  const out: CrowdCast[] = [];
  const first = (id: string | undefined) => sim.person(id)?.name ?? "someone";
  for (const sc of place.scenes) {
    if (!sc.spot || !sc.from || sc.until === undefined || !sc.target) continue;
    const w = wordsOf(sc);
    const via: [number, number] = [sc.spot.x, sc.spot.y];
    if (sc.from.minute < sc.until) out.push({ id: sc.who, x: sc.from.x, y: sc.from.y, via, from: sc.from.minute, to: sc.until, doing: `${w.doing} ${first(sc.target)}`, facing: facing(sc.from, sc.spot) });
    if (sc.at - 1 < sc.until) out.push({ id: sc.target, x: sc.spot.x, y: sc.spot.y, via, from: sc.at - 1, to: sc.until, doing: w.other === "about their business" ? w.other : `${w.other} ${first(sc.who)}`, facing: facing(sc.spot, sc.from) });
    for (const l of sc.watching ?? []) if (sc.at + 1 < sc.until) out.push({ id: l.id, x: l.x, y: l.y, via, from: sc.at + 1, to: sc.until, doing: `watching ${first(sc.who)} and ${first(sc.target)}`, facing: facing(l, sc.spot) });
  }
  const f = place.fire;
  if (f && f.hour >= 0 && f.line && Object.keys(f.lit).length > 0) {
    const burning = Object.keys(f.lit).map(Number).sort((a, b) => a - b);
    f.line.forEach((id, k) => {
      const b = sim.map.buildings[burning[k % burning.length]!];
      const door = b?.front;
      if (!b || !door) return;
      const spots: Array<{ x: number; y: number }> = [];
      for (let r = 1; r <= 3; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === r && sim.stands(door.x + dx, door.y + dy)) spots.push({ x: door.x + dx, y: door.y + dy });
      const s = spots[hashStr(id) % Math.max(1, spots.length)];
      if (s) out.push({ id, x: s.x, y: s.y, via: [door.x, door.y], from: f.at + 2, to: f.at + 24 * 60, doing: "fighting the fire", hold: "bucket", facing: facing(s, door) });
    });
  }
  return out;
}
