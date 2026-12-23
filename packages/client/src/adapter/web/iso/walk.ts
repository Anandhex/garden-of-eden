/**
 * How people get about in the 2.5D view, worked out without Three.js so a test can check it. The server says where each one stands every game
 * minute and which way they went; here they walk that way at the pace the clock is going, one leg after another, and are never put down
 * somewhere new in plain sight. Nobody walks through anybody: walkers go round those in their way (each keeping to their own right when
 * they meet head on), those standing step aside, and two bound for one spot stand side by side. Drawing only: the tiles are the server's.
 */
export interface Pt {
  x: number;
  z: number;
}

/** Half the room a grown person takes (tiles). */
export const BODY = 0.4;
/** Someone this far behind where they are by now (tiles) isn't walked there: they fade out and in again. */
export const LOST = 26;
/** After hours have gone by at once, only those this near where they were are walked. */
export const NEAR_AFTER_SKIP = 6;
/** More minutes than this at once is a skip (a wait, a night's sleep), not walking. */
const SKIP = 5;
/** How far ahead a walker looks for people in the way (tiles). */
const LOOK = 1.7;
/** Speeds in tiles a second: the slowest walk, an easy walk. */
const SLOWEST = 0.5;
const EASY = 1.8;
/** In a village a run (the clock can go faster than legs while the player hurries: they catch up after); on the road the player's own pace. */
const RUN = 7;
const ROAD_PACE = 12;
/** How fast people are moved out of each other's way, and out of the player's. */
const ASIDE = 2.5;
const ASIDE_FOR_PLAYER = 9;

/** How long a game minute is lasting on the screen: two seconds standing about, a tenth of one on a brisk walk. */
export class Pace {
  ms = 2000;
  private minute: number | null = null;
  private at = 0;

  /** The clock as last told. Returns true when it leapt (a wait, a sleep). */
  heard(minute: number, now: number): boolean {
    const was = this.minute;
    const passed = was === null ? 0 : (minute - was + 1440) % 1440;
    if (was !== null && passed === 0) return false;
    const each = (now - this.at) / Math.max(1, passed);
    this.minute = minute;
    this.at = now;
    if (was === null) return false;
    if (passed > SKIP) return true;
    this.ms += (Math.max(80, Math.min(2500, each)) - this.ms) * 0.6;
    return false;
  }
}

export class Walker {
  /** Ways still to go, the next first; the last is where the server has them. */
  path: Pt[] = [];
  /** Where the server has them. */
  goal: Pt;
  speed = 1;
  /** Half the room they take; 0: nobody minds them (a bird, a flock). */
  body = BODY;
  /** They never give way: the player, the dead, someone lying down. */
  firm = false;
  player = false;
  /** Tiles walked, for the stride. */
  gone = 0;
  /** Tiles a second they are really moving, and which way (smoothed, so a side step doesn't turn them about). */
  going = 0;
  head: Pt = { x: 0, z: 0 };
  /** Who they are going round, and by which side. */
  round: { who: Walker; side: number } | null = null;
  private held = 0;
  /** Milliseconds left of pushing past, when a crowd had them shut in. */
  squeeze = 0;
  /** Milliseconds before they look again whether their own spot is free. */
  rest = 0;

  constructor(
    readonly id: string,
    public x: number,
    public z: number,
  ) {
    this.goal = { x, z };
  }

  get walking(): boolean {
    return this.path.length > 0;
  }

  /** Tiles still to walk. */
  get left(): number {
    let d = 0;
    let at: Pt = this;
    for (const p of this.path) {
      d += Math.hypot(p.x - at.x, p.z - at.z);
      at = p;
    }
    return d;
  }

  /** Put down at once. */
  place(to: Pt): void {
    this.path = [];
    this.x = to.x;
    this.z = to.z;
    this.goal = { x: to.x, z: to.z };
    this.round = null;
  }

  /** The scene's origin moved. */
  shift(dx: number, dz: number): void {
    for (const p of new Set<Pt>([this, this.goal, ...this.path])) {
      p.x -= dx;
      p.z -= dz;
    }
  }

  /**
   * A new place to be, by `way` from the last one: added to what they still have to walk, so nobody cuts through a house to catch up. A spot
   * already on their way ends the way there. `minute`: how long a game minute lasts (ms); `tiles`: how many they walk in one.
   */
  send(to: Pt, way: readonly Pt[], minute: number, tiles: number): void {
    if (to.x === this.goal.x && to.z === this.goal.z) return;
    this.goal = { x: to.x, z: to.z };
    const back = this.path.findIndex((p) => Math.hypot(p.x - to.x, p.z - to.z) < 0.01);
    if (back >= 0) this.path.length = back + 1;
    else if (Math.hypot(to.x - this.x, to.z - this.z) < 0.5) this.path = [{ ...to }];
    else this.path.push(...way.map((p) => ({ ...p })));
    this.speed = paceFor(this.left, minute, tiles);
  }

  /** One small step of time. */
  step(ms: number, near: (x: number, z: number, r: number) => Walker[], blocked: (x: number, z: number) => boolean): void {
    const s = ms / 1000;
    this.squeeze = Math.max(0, this.squeeze - ms);
    if (this.path.length === 0) {
      this.goHome(ms, near);
      if (this.path.length === 0) return;
    }
    let budget = this.speed * s;
    let done = 0;
    while (this.path.length > 0 && budget > 1e-6) {
      const next = this.path[0]!;
      const last = this.path.length === 1;
      const dx = next.x - this.x;
      const dz = next.z - this.z;
      const d = Math.hypot(dx, dz);
      // A turn in the way is rounded, not marched to the middle of.
      if (!last && d < (this.player ? 0.02 : 0.4)) {
        this.path.shift();
        continue;
      }
      if (last && !this.firm && this.body > 0 && this.squeeze === 0 && d < 1.6 && this.taken(next, d, near)) {
        this.path = [];
        this.rest = 1500;
        break;
      }
      if (d <= budget) {
        this.x = next.x;
        this.z = next.z;
        this.path.shift();
        budget -= d;
        done += d;
        if (d > 1e-4) this.turn(dx / d, dz / d, ms);
        continue;
      }
      const n = { x: dx / d, z: dz / d };
      const v = this.firm || this.body === 0 || this.squeeze > 0 ? n : this.around(n, d, near);
      let to = { x: this.x + v.x * budget, z: this.z + v.z * budget };
      // Round someone, never into a wall: then straight on.
      if (v !== n && blocked(to.x, to.z)) to = { x: this.x + n.x * budget, z: this.z + n.z * budget };
      this.turn(v.x, v.z, ms);
      this.x = to.x;
      this.z = to.z;
      done += budget;
      budget = 0;
    }
    this.gone += done;
  }

  /** Is someone standing on the spot they are walking to, and they are as near it as they will get? */
  private taken(spot: Pt, d: number, near: (x: number, z: number, r: number) => Walker[]): boolean {
    return near(spot.x, spot.z, 1).some((o) => o !== this && !o.walking && o.body > 0 && Math.hypot(o.x - spot.x, o.z - spot.z) < o.body + this.body && d < o.body + this.body + 0.3);
  }

  /** Moved out of someone's way, they go back to their own spot when it is free. */
  private goHome(ms: number, near: (x: number, z: number, r: number) => Walker[]): void {
    if (this.firm || Math.hypot(this.goal.x - this.x, this.goal.z - this.z) < 0.2) return;
    this.rest -= ms;
    if (this.rest > 0) return;
    this.rest = 1500;
    if (near(this.goal.x, this.goal.z, 1.2).some((o) => o !== this && o.body > 0 && Math.hypot(o.x - this.goal.x, o.z - this.goal.z) < o.body + this.body + 0.05)) return;
    this.path = [{ ...this.goal }];
    this.speed = 0.9;
  }

  /** The way to go now: straight on, or bent round the nearest one in the way. */
  private around(n: Pt, d: number, near: (x: number, z: number, r: number) => Walker[]): Pt {
    let who: Walker | null = null;
    let best = LOOK;
    let lat = 0;
    for (const o of near(this.x, this.z, LOOK)) {
      if (o === this || o.body === 0) continue;
      const dx = o.x - this.x;
      const dz = o.z - this.z;
      const along = dx * n.x + dz * n.z;
      const side = -dx * n.z + dz * n.x;
      if (along <= 0 || along >= best || along > d + 0.3 || Math.abs(side) >= this.body + o.body + 0.04) continue;
      // Someone going the same way as fast is followed, not overtaken.
      if (o.walking && o.head.x * n.x + o.head.z * n.z > 0.5 && o.speed >= this.speed * 0.9) continue;
      best = along;
      who = o;
      lat = side;
    }
    if (!who) {
      this.round = null;
      return n;
    }
    // Head on, each to their own right; else by the side with more room, and keep to it.
    if (this.round?.who !== who) this.round = { who, side: Math.abs(lat) < 0.1 ? 1 : lat > 0 ? -1 : 1 };
    const need = this.body + who.body + 0.04;
    const bend = this.round.side * Math.min(2.5, (1 - best / LOOK) * 1.6 + (best < need ? 1.5 : 0));
    const x = n.x - n.z * bend;
    const z = n.z + n.x * bend;
    const l = Math.hypot(x, z);
    return { x: x / l, z: z / l };
  }

  private turn(x: number, z: number, ms: number): void {
    const k = this.head.x === 0 && this.head.z === 0 ? 1 : 1 - Math.exp(-ms / 90);
    this.head = { x: this.head.x + (x - this.head.x) * k, z: this.head.z + (z - this.head.z) * k };
  }

  /** After everyone has moved: how fast they really went, and whether they are shut in. */
  settle(from: Pt, ms: number): void {
    const v = (Math.hypot(this.x - from.x, this.z - from.z) * 1000) / Math.max(1, ms);
    this.going += (v - this.going) * (1 - Math.exp(-ms / 80));
    if (!this.walking || v > this.speed * 0.25) this.held = 0;
    else if ((this.held += ms) > 900) {
      this.held = 0;
      this.squeeze = 700;
    }
  }
}

/** Tiles a second to walk `left` tiles in, so they get there as the next minute comes; never faster than they would walk in the time. */
export function paceFor(left: number, minute: number, tiles: number): number {
  const secs = (minute * 1.1) / 1000;
  return Math.max(SLOWEST, Math.min(tiles > 3 ? ROAD_PACE : RUN, Math.max(EASY, (tiles * 1.6) / secs), left / secs));
}

const CELL = 1;
const cellOf = (x: number, z: number) => Math.floor(x / CELL) * 8192 + Math.floor(z / CELL);

const hashOf = (id: string) => {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return h;
};

/** Everyone in view, a frame on: walked, then moved out of each other's way. `blocked`: walls, water, trees (scene tiles). */
export function walkAll(all: readonly Walker[], ms: number, blocked: (x: number, z: number) => boolean): void {
  const from = all.map((w) => ({ x: w.x, z: w.z }));
  const fastest = all.reduce((v, w) => (w.walking ? Math.max(v, w.speed) : v), 1);
  const steps = Math.max(1, Math.min(5, Math.ceil((fastest * ms) / 300)));
  for (let i = 0; i < steps; i++) stepAll(all, ms / steps, blocked);
  all.forEach((w, i) => w.settle(from[i]!, ms));
}

function stepAll(all: readonly Walker[], ms: number, blocked: (x: number, z: number) => boolean): void {
  let cells = new Map<number, Walker[]>();
  const sort = () => {
    cells = new Map();
    for (const w of all) {
      if (w.body === 0) continue;
      const k = cellOf(w.x, w.z);
      const c = cells.get(k);
      if (c) c.push(w);
      else cells.set(k, [w]);
    }
  };
  const near = (x: number, z: number, r: number): Walker[] => {
    const out: Walker[] = [];
    for (let cx = Math.floor((x - r) / CELL); cx <= Math.floor((x + r) / CELL); cx++) for (let cz = Math.floor((z - r) / CELL); cz <= Math.floor((z + r) / CELL); cz++) out.push(...(cells.get(cx * 8192 + cz) ?? []));
    return out;
  };
  sort();
  for (const w of all) w.step(ms, near, blocked);
  sort();
  for (const a of all) {
    if (a.body === 0) continue;
    for (const b of near(a.x, a.z, a.body + 0.8)) if (a.id < b.id) apart(a, b, ms, blocked);
  }
}

/** Two who stand too close: each gives way by how free they are to (a walker most, someone standing less, the player and the dead not at all). */
function apart(a: Walker, b: Walker, ms: number, blocked: (x: number, z: number) => boolean): void {
  const give = (w: Walker) => (w.firm ? 0 : w.walking ? 1 : 0.4);
  const ga = give(a);
  const gb = give(b);
  if (ga + gb === 0) return;
  const player = a.player || b.player;
  const need = (a.body + b.body) * (a.squeeze > 0 || b.squeeze > 0 ? 0.6 : 1) + (player ? 0.06 : 0);
  let dx = b.x - a.x;
  let dz = b.z - a.z;
  let d = Math.hypot(dx, dz);
  if (d >= need) return;
  if (d < 0.02) {
    const t = ((hashOf(a.id) ^ hashOf(b.id)) % 628) / 100;
    d = 0.02;
    dx = Math.cos(t) * d;
    dz = Math.sin(t) * d;
  }
  let nx = dx / d;
  let nz = dz / d;
  // Someone right in front of a walker steps to the side; they aren't driven along ahead.
  const w = a.walking && (a.firm || !b.walking) ? a : b.walking && (b.firm || !a.walking) ? b : null;
  if (w) {
    const s = w === a ? 1 : -1;
    const ahead = (nx * w.head.x + nz * w.head.z) * s;
    if (ahead > 0.5) {
      const side = nx * s * -w.head.z + nz * s * w.head.x >= 0 ? 1 : -1;
      nx = -w.head.z * side * s;
      nz = w.head.x * side * s;
    }
  }
  const by = Math.min(need - d, ((player ? ASIDE_FOR_PLAYER : ASIDE) * ms) / 1000);
  push(a, -nx, -nz, (by * ga) / (ga + gb), blocked);
  push(b, nx, nz, (by * gb) / (ga + gb), blocked);
}

function push(w: Walker, nx: number, nz: number, by: number, blocked: (x: number, z: number) => boolean): void {
  if (by <= 0) return;
  const x = w.x + nx * by;
  const z = w.z + nz * by;
  // Along the wall when there is one; someone who already stands in a doorway may be moved out of it.
  if (!blocked(x, z) || blocked(w.x, w.z)) {
    w.x = x;
    w.z = z;
  } else if (!blocked(x, w.z)) w.x = x;
  else if (!blocked(w.x, z)) w.z = z;
  if (!w.walking) w.rest = Math.max(w.rest, 600);
}
