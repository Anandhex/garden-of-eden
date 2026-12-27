/**
 * The latest of what the server sent (G5): the frame applied change by change (actors, the patch cache, buildings,
 * lights, signs) and the UI model panel by panel. No rules: it only keeps what it was told.
 */
import { landFar, OBJECT_IDS, TERRAIN_IDS, type Actor, type Frame, type Patch, type UiModel } from "@garden-of-eden/shared/view";

export interface FrameChange {
  /** A new map (or the first frame): everything was replaced. */
  whole: boolean;
  added: string[];
  updated: string[];
  moved: string[];
  removed: string[];
  patches: Patch[];
  buildings: boolean;
  lights: boolean;
  signs: boolean;
  marks?: boolean;
}

export const PATCH = 16;

export class Mirror {
  map: Frame["map"] | null = null;
  box: Frame["box"] = { x0: 0, y0: 0, x1: 0, y1: 0 };
  readonly actors = new Map<string, Actor>();
  readonly patches = new Map<string, Patch>();
  buildings: NonNullable<Frame["buildings"]> = [];
  lights: NonNullable<Frame["lights"]> = [];
  signs: NonNullable<Frame["signs"]> = [];
  /** The place's whole plan (every building), for what is laid out round the town; the buildings above are only those in view. */
  plan: NonNullable<Frame["plan"]> = [];
  /** Where each of the place's scenes has its ground (null where there are none: the road, a room, the woods), and its key: a new one per stage. */
  stage: Frame["stage"] = null;
  stageKey = 0;
  /** What stands about in the place's yards and lanes (null where there is none), and its key: a new one whenever it changes. */
  dressing: Frame["dressing"] = null;
  dressingKey = 0;
  /** What is set out to work and sit at in the place (empty where there is none): a new list whenever it changes. */
  stands: NonNullable<Frame["stands"]> = [];
  /** The place's marks (N31): burned houses, scaffolding, graves, banners, empty stalls. */
  marks: NonNullable<Frame["marks"]> = [];
  player = { id: "player" as const, x: 0, y: 0 };
  ambience: Frame["ambience"] = { light: 1, timeOfDay: "day", weather: "clear", season: "spring" };
  prompt: Frame["prompt"] = null;
  /** The fight clock, and when it was heard (performance.now), so it can count down between frames. */
  fight: (NonNullable<Frame["fight"]> & { at: number }) | null = null;
  stepMs = 100;
  ui: UiModel | null = null;

  applyFrame(f: Frame, whole: boolean): FrameChange {
    const change: FrameChange = { whole, added: [], updated: [], moved: [], removed: [], patches: f.patches ?? [], buildings: !!f.buildings, lights: !!f.lights, signs: !!f.signs, marks: !!f.marks };
    if (whole) {
      this.marks = [];
      this.actors.clear();
      this.patches.clear();
      this.buildings = [];
      this.lights = [];
      this.signs = [];
      this.plan = [];
    }
    this.map = f.map;
    this.box = f.box;
    for (const p of change.patches) this.patches.set(this.patchKey(p.x0, p.y0), p);
    // On the open land, what is far behind goes (N106): the server forgets it by the same rule and sends it again on the way back.
    if (f.map.kind === "road") for (const [k, p] of this.patches) if (landFar(p.x0, p.y0, f.player)) this.patches.delete(k);
    for (const a of f.actors.upsert) {
      (this.actors.has(a.id) ? change.updated : change.added).push(a.id);
      this.actors.set(a.id, a);
    }
    const routes = new Map((f.actors.routes ?? []).map((r) => [r.id, r.route]));
    for (const [id, x, y] of f.actors.move ?? []) {
      const a = this.actors.get(id);
      if (!a) continue;
      a.x = x;
      a.y = y;
      const route = routes.get(id);
      if (route) a.route = route;
      else delete a.route;
      change.moved.push(id);
    }
    for (const id of f.actors.remove) if (this.actors.delete(id)) change.removed.push(id);
    if (f.drop) {
      // Changes only: drop what left the view, then put in the new and changed by id.
      this.buildings = mergeById(this.buildings, f.buildings ?? [], f.drop.buildings);
      this.lights = mergeById(this.lights, f.lights ?? [], f.drop.lights);
      change.buildings = !!f.buildings?.length || f.drop.buildings.length > 0;
      change.lights = !!f.lights?.length || f.drop.lights.length > 0;
    } else {
      if (f.buildings) this.buildings = f.buildings;
      if (f.lights) this.lights = f.lights;
    }
    if (f.signs) this.signs = f.signs;
    if (f.plan) this.plan = f.plan;
    for (const k of ["stage", "dressing"] as const) {
      // A whole frame without one has none; a change without one leaves it as it was.
      if (whole || f[k] !== undefined) Object.assign(this, { [k]: f[k] ?? null, [`${k}Key`]: this[`${k}Key`] + 1 });
    }
    if (f.stands || whole) this.stands = f.stands ?? [];
    if (f.marks) this.marks = f.marks;
    this.player = f.player;
    this.ambience = f.ambience;
    this.prompt = f.prompt;
    this.fight = f.fight ? { ...f.fight, at: performance.now() } : null;
    this.stepMs = f.stepMs;
    return change;
  }

  private patchKey(x0: number, y0: number): string {
    return `${Math.floor(x0 / PATCH)}:${Math.floor(y0 / PATCH)}`;
  }

  /** The patch a tile lies in and its place there, if the patch has come. */
  private spot(x: number, y: number, p = this.patches.get(this.patchKey(x, y))) {
    return p && x >= p.x0 && y >= p.y0 && x < p.x0 + p.w && y < p.y0 + p.h ? { p, i: (y - p.y0) * p.w + (x - p.x0) } : undefined;
  }

  /** The art at a tile, if its patch has come (undefined until then). */
  tileAt(x: number, y: number): { ground: (typeof TERRAIN_IDS)[number]; object: (typeof OBJECT_IDS)[number] } | undefined {
    const at = this.spot(x, y);
    return at && { ground: TERRAIN_IDS[at.p.ground[at.i]!] ?? "terrain/grass", object: OBJECT_IDS[at.p.objects[at.i]!] ?? null };
  }

  /** The plant on a tile (N129): a kind's number, 0 for none, undefined where the patch says nothing of plants (or has not come). */
  floraAt(x: number, y: number, at = this.spot(x, y)): number | undefined {
    return at?.p.flora?.[at.i];
  }

  /** The second plant or thing lying on a tile (N132), numbered as `floraAt`'s; undefined where there is none. */
  underAt(x: number, y: number, at = this.spot(x, y)): number | undefined {
    return at?.p.under?.[at.i] || undefined;
  }

  /** The kind of land a tile's patch lies in (LAND_LOOKS), if it says. */
  landAt(x: number, y: number): string | undefined {
    return this.spot(x, y)?.p.land;
  }

  /** The land's height at a tile in tiles (G7 Part B), if its patch has come; a patch without heights is flat. */
  heightAt(x: number, y: number): number | undefined {
    const at = this.spot(x, y);
    return at && (at.p.height?.[at.i] ?? 0) / 8;
  }

  /** A mark on a tile, if any (its words go in the hover). */
  markAt(x: number, y: number): NonNullable<Frame["marks"]>[number] | undefined {
    return this.marks.find((m) => x >= m.x && x < m.x + m.w && y >= m.y && y < m.y + m.h);
  }

  /** Someone to point at on a tile (the nearest actor within half a tile; travellers stand between tiles). */
  actorAt(x: number, y: number): Actor | undefined {
    let best: Actor | undefined;
    let bd = 0.75;
    for (const a of this.actors.values()) {
      if (a.id === "player") continue;
      const d = Math.hypot(a.x - x, a.y - y);
      if (d < bd) {
        bd = d;
        best = a;
      }
    }
    return best;
  }

  buildingAt(x: number, y: number): NonNullable<Frame["buildings"]>[number] | undefined {
    return this.buildings.find((b) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h);
  }

  applyUi(u: Partial<UiModel>): Array<keyof UiModel> {
    const keys = Object.keys(u) as Array<keyof UiModel>;
    this.ui = { ...(this.ui ?? ({} as UiModel)), ...u } as UiModel;
    return keys;
  }

  appendFeed(lines: UiModel["feed"]["lines"]): void {
    if (!this.ui) return;
    const all = [...(this.ui.feed?.lines ?? []), ...lines];
    this.ui.feed = { lines: all.slice(-200) };
  }
}

/** A list with `gone` taken out and `upsert` put in by id (in place where it was, at the end if new). */
function mergeById<T extends { id: K }, K>(list: T[], upsert: T[], gone: K[]): T[] {
  const drop = new Set(gone);
  const byId = new Map(upsert.map((x) => [x.id, x]));
  const out = list.filter((x) => !drop.has(x.id)).map((x) => byId.get(x.id) ?? x);
  const have = new Set(out.map((x) => x.id));
  for (const x of upsert) if (!have.has(x.id)) out.push(x);
  return out;
}
