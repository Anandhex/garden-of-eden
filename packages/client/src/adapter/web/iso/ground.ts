/**
 * The ground of the 2.5D view (G7): a square of tiles round the player as one mesh, filled from the frame's
 * patches with the same art and variants as the flat view; the Wang corner tiles where soft grounds meet grass,
 * on a grid half a tile off; water shimmering between its two frames. What stands on a tile is a sprite
 * (billboards.ts), except the town walls: blocks, cut down where they would stand between the camera and the player
 * (so a walled yard is seen into). The room the player is in is drawn as a room: a floor of its own, and thin walls, the two
 * away from the camera at full height and all the others low. Off a place's map is a plain dark ground.
 */
import * as THREE from "three";
import type { Frame } from "@garden-of-eden/shared/view";
import { SHEET_ART, type SheetArt } from "../art";
import { pixelTexture, tileHash } from "./atlas";
import { Billboards, type Standing } from "./billboards";
import type { IsoCtx } from "./ctx";
import { plantAt, type PlantHere } from "../flora/pictures";
import { IsoFlora, type Plant } from "./flora";
import { grassAt, greenTinted, leavesAt, yearAt } from "./season";
import { covers, landTinted, LandTints, SkinMesh } from "./skin";
import { hasModel } from "./models";

/** Tiles each way from the player that are drawn. */
export const POOL_R = 24;
const SOFT: Record<string, string> = { "terrain/path": "path", "terrain/road": "road", "terrain/water": "water", "terrain/sand": "sand" };
const GRASS = "terrain/grass";
/** What does not come in drifts. */
const LONE = new Set(["pads", "vine", "heads", "log", "stump", "hummock", "stones", "litter", "shells", "reed", "cattail"]);
const WATER_MS = 900;
const WALL_H = 1.5;
/** Walls nearer the camera than the player, within this many tiles of them, are cut down to CUT_H. */
const CUT_AHEAD = 4.5;
const CUT_SIDE = 3;
const CUT_H = 0.3;
/** A room's walls (N118): how thick, how high at the back, and how high where they would hide the room. */
const ROOM_THICK = 0.24;
const ROOM_H = 1.3;
const ROOM_LOW = 0.32;
/** A room's floors in the order they are painted, and the colour of its walls: daub, plaster, dressed stone. */
const FLOORS = ["earth", "boards", "stone"] as const;
const ROOM_WALL = { earth: 0xb99a70, boards: 0xe6d8b8, stone: 0xaaa69e } as const;
/** Furniture with a back: it stands with it to a wall. */
const BACKED = new Set(["props/hearth", "props/shelf", "props/shelf_full", "props/shelf_bare", "props/bed", "props/chest", "props/altar"]);

interface RoomBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  ground: (typeof FLOORS)[number];
}
/** A length of a room's wall: its middle and size (scene units), and the outer sides of the room it is part of (each end's). */
interface RoomWall {
  x: number;
  z: number;
  w: number;
  d: number;
  base: number;
  sides: { n: boolean; s: boolean; w: boolean; e: boolean };
}
/** A tile whose corners differ by more than this (tiles) is a bank: bare earth. */
const STEEP = 0.45;
/** Bare earth on a steep slope: art only this view picks (the server never sends it). */
const BANK = ["terrain/bank_0", "terrain/bank_1"];
/** Grounds that keep their own art on a slope. */
const HARD = new Set(["terrain/water", "terrain/path", "terrain/road", "terrain/town", "terrain/yard", "terrain/bridge", "terrain/ford"]);

const framesOf = (id: string): string[] => (SHEET_ART as Record<string, SheetArt>)[id]?.frames ?? [];
const variant = (id: string, hash: number): string | null => {
  const f = framesOf(id);
  return f.length ? f[Math.min(f.length - 1, Math.floor(hash * f.length))]! : null;
};

/** A tile's four corners, top-left, top-right, bottom-left, bottom-right: height and normal (x, z of the slope). */
export type Corners = [number, number, number, number];

/** A mesh of up to `n` quads on the land, rebuilt in place. */
export class QuadMesh {
  readonly mesh: THREE.Mesh;
  private pos: Float32Array;
  private uv: Float32Array;
  private normal: Float32Array;
  /** The colour each corner is stained, for a material that asks for it (`vertexColors`). */
  private stain: Float32Array | null = null;
  private used = 0;
  /** What the land does to the grass and the soil of each corner (skin.ts). */
  private grassTint: Float32Array;
  private soilTint: Float32Array;

  constructor(
    material: THREE.Material,
    private readonly n: number,
    y: number,
  ) {
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(n * 4 * 3);
    this.uv = new Float32Array(n * 4 * 2);
    const normal = new Float32Array(n * 4 * 3);
    for (let i = 0; i < n * 4; i++) normal[i * 3 + 1] = 1;
    this.normal = normal;
    const index = new Uint32Array(n * 6);
    for (let q = 0; q < n; q++) index.set([q * 4, q * 4 + 2, q * 4 + 1, q * 4 + 1, q * 4 + 2, q * 4 + 3], q * 6);
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute("uv", new THREE.BufferAttribute(this.uv, 2));
    g.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
    if (material.vertexColors) g.setAttribute("color", new THREE.BufferAttribute((this.stain = new Float32Array(n * 4 * 3).fill(1)), 3));
    g.setIndex(new THREE.BufferAttribute(index, 1));
    this.grassTint = new Float32Array(n * 12).fill(1);
    this.soilTint = new Float32Array(n * 12).fill(1);
    g.setAttribute("grassTint", new THREE.BufferAttribute(this.grassTint, 3));
    g.setAttribute("soilTint", new THREE.BufferAttribute(this.soilTint, 3));
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.position.y = y;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
  }

  begin(): void {
    this.used = 0;
  }

  /** A quad from (x, z) one tile each way at its corners' heights, showing `r` of the texture. Returns its index. */
  add(x: number, z: number, r: { u0: number; v0: number; u1: number; v1: number }, h: Corners = [0, 0, 0, 0], slope?: Array<{ dx: number; dy: number }>, stain?: readonly number[]): number {
    if (this.used >= this.n) return -1;
    const q = this.used++;
    this.pos.set([x, h[0], z, x + 1, h[1], z, x, h[2], z + 1, x + 1, h[3], z + 1], q * 12);
    for (let k = 0; k < 4; k++) {
      const s = slope?.[k] ?? { dx: 0, dy: 0 };
      const len = Math.hypot(s.dx, 1, s.dy);
      this.normal.set([-s.dx / len, 1 / len, -s.dy / len], q * 12 + k * 3);
    }
    if (this.stain) for (let k = 0; k < 4; k++) this.stain.set(stain ? stain.slice(k * 3, k * 3 + 3) : [1, 1, 1], (q * 4 + k) * 3);
    this.setUv(q, r);
    return q;
  }

  /** A corner's (0 to 3) grass and soil, as the land there has them. */
  tint(q: number, corner: number, t: { grass: readonly number[]; soil: readonly number[] }): void {
    if (q < 0) return;
    this.grassTint.set(t.grass, (q * 4 + corner) * 3);
    this.soilTint.set(t.soil, (q * 4 + corner) * 3);
  }

  setUv(q: number, r: { u0: number; v0: number; u1: number; v1: number }): void {
    this.uv.set([r.u0, r.v1, r.u1, r.v1, r.u0, r.v0, r.u1, r.v0], q * 8);
  }

  end(): void {
    const g = this.mesh.geometry;
    g.setDrawRange(0, this.used * 6);
    g.getAttribute("position").needsUpdate = true;
    g.getAttribute("uv").needsUpdate = true;
    g.getAttribute("normal").needsUpdate = true;
    if (this.stain) g.getAttribute("color").needsUpdate = true;
    g.getAttribute("grassTint").needsUpdate = true;
    g.getAttribute("soilTint").needsUpdate = true;
    g.computeBoundingSphere();
  }

  touchUv(): void {
    this.mesh.geometry.getAttribute("uv").needsUpdate = true;
  }
}

/** Puddles drawn at once, at most. */
const PUDDLES = 160;
/** Grounds rain turns to mud and lies on. */
const SOAKS: Record<string, number> = { "terrain/path": 0.3, "terrain/road": 0.24, "terrain/town": 0.16, "terrain/yard": 0.2, "terrain/farm": 0.12, [GRASS]: 0.02 };

/** Ways that show how they are kept (N133): what a neglected one is trodden to, and how much of each kind shows it. */
const FILTH = new THREE.Color(0x6e5a40);
const TRODDEN: Record<string, number> = { "terrain/path": 0.75, "terrain/road": 0.6, "terrain/town": 0.85, "terrain/yard": 0.8, [GRASS]: 0.18 };

export class IsoGround {
  /** Rain lying on the ground (N123): how wet it is, 0 to 1, and its puddles. */
  private wet = 0;
  private readonly puddles = new THREE.InstancedMesh(new THREE.CircleGeometry(0.5, 14).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x7f93a6, emissive: 0x18222c, transparent: true, opacity: 0, depthWrite: false }), PUDDLES);
  private tiles: QuadMesh;
  private blends: QuadMesh;
  private base: THREE.Mesh;
  /** Snow, broken rock, ash, heath, dry grass, red earth: over the grass, thinning out at its edges. */
  private readonly skin: SkinMesh;
  private readonly tints = new LandTints((x, y) => this.ctx.core.frame.landAt(x, y));
  /** The colour the grass has turned, and how far (N114). */
  private grass = { value: new THREE.Color(0xffffff) };
  private grassK = { value: 0 };
  private year = -1;
  readonly props: Billboards;
  private readonly flora: IsoFlora;
  private walls: THREE.InstancedMesh;
  private wallCap = 0;
  private wallTiles: Array<{ x: number; z: number; lo: number; hi: number }> = [];
  private at = { x: Number.NaN, y: Number.NaN };
  private water = 0;
  private waterQuads: Array<{ q: number; gx: number; gy: number }> = [];
  private readonly floor: QuadMesh;
  private roomWalls: THREE.InstancedMesh;
  private roomParts: RoomWall[] = [];
  private cutYaw = Number.NaN;
  private cutAt = { x: Number.NaN, z: Number.NaN };
  dirty = true;
  /** Door tiles a building's template draws (so the map's own door isn't drawn twice), as "x,y". */
  dressedDoors = new Set<string>();
  /** Tree tiles in the pool (for fireflies). */
  trees: Array<{ x: number; y: number }> = [];

  constructor(private readonly ctx: IsoCtx) {
    const tex = ctx.atlas.texture("terrain");
    const n = (POOL_R * 2 + 1) ** 2;
    this.tiles = new QuadMesh(landTinted(greenTinted(new THREE.MeshLambertMaterial({ map: tex, color: tex ? 0xffffff : 0x4a7a3f, vertexColors: true }), this.grass, this.grassK)), n, 0);
    this.blends = new QuadMesh(landTinted(greenTinted(new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.5, color: tex ? 0xffffff : 0x4a7a3f, vertexColors: true }), this.grass, this.grassK)), (POOL_R * 2 + 2) ** 2, 0.003);
    this.base = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x24391f }));
    this.base.position.y = -0.02;
    this.base.receiveShadow = true;
    this.skin = new SkinMesh(n);
    ctx.scene.add(this.base, this.tiles.mesh, this.blends.mesh, this.skin.mesh);
    this.puddles.frustumCulled = false;
    this.puddles.visible = false;
    ctx.scene.add(this.puddles);
    this.props = new Billboards(ctx);
    this.flora = new IsoFlora(ctx);
    this.walls = this.makeWalls(64);
    this.floor = new QuadMesh(new THREE.MeshLambertMaterial({ map: this.paintFloors() }), 512, 0.006);
    ctx.scene.add(this.floor.mesh);
    this.roomWalls = this.makeRoomWalls(256);
  }

  /** The room the player is in, in the map's tiles, or null out of doors. */
  private room(): RoomBox | null {
    const map = this.ctx.core.frame.map;
    if (map?.room) return { ...map.room, ground: map.room.ground ?? "boards" };
    return map?.id.startsWith("in:") ? { x0: 0, y0: 0, x1: (map.w ?? 1) - 1, y1: (map.h ?? 1) - 1, ground: "boards" } : null;
  }

  /** The three floors side by side, a tile each: beaten earth with rushes, boards, flagstones. */
  private paintFloors(): THREE.Texture {
    const c = document.createElement("canvas");
    c.width = 16 * FLOORS.length;
    c.height = 16;
    const g = c.getContext("2d")!;
    const dot = (color: string, x: number, y: number, w = 1, h = 1) => ((g.fillStyle = color), g.fillRect(x, y, w, h));
    dot("#7c6244", 0, 0, 16, 16);
    for (const [x, y] of [[2, 3], [9, 1], [13, 7], [5, 10], [11, 13], [1, 14]] as const) dot("#6d553a", x, y, 2, 1);
    for (const [x, y] of [[6, 5], [14, 11], [3, 8], [10, 9]] as const) dot("#a68c56", x, y, 2, 1);
    dot("#94694a", 16, 0, 16, 16);
    for (let k = 0; k < 4; k++) {
      if (k % 2) dot("#8a6042", 16, k * 4, 16, 4);
      dot("#6b4933", 16, k * 4 + 3, 16, 1);
      dot("#6b4933", 16 + ((k * 7 + 3) % 16), k * 4, 1, 3);
    }
    dot("#8f8b85", 32, 0, 16, 16);
    dot("#9a968f", 33, 1, 6, 6);
    dot("#868279", 41, 9, 6, 6);
    for (const k of [0, 8]) (dot("#6c6964", 32, k, 16, 1), dot("#6c6964", 32 + k, 0, 1, 16));
    return pixelTexture(new THREE.CanvasTexture(c));
  }

  /** A room's walls: plaster between a sill and a dark top beam, coloured by the kind of house. */
  private makeRoomWalls(cap: number): THREE.InstancedMesh {
    const c = document.createElement("canvas");
    c.width = 1;
    c.height = 16;
    const g = c.getContext("2d")!;
    for (const [color, y, h] of [["#6b4a34", 0, 2], ["#ffffff", 2, 11], ["#8d7258", 13, 3]] as const) ((g.fillStyle = color), g.fillRect(0, y, 1, h));
    const side = new THREE.MeshLambertMaterial({ map: pixelTexture(new THREE.CanvasTexture(c)) });
    const top = new THREE.MeshLambertMaterial({ color: 0x7a5640 });
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), [side, side, top, top, side, side], cap);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.count = 0;
    this.ctx.scene.add(mesh);
    return mesh;
  }

  /** The lengths of wall one wall tile of the room stands for: a post in its middle, and a half length towards each wall, door or doorway beside it. */
  private wallsOf(r: RoomBox, gx: number, gy: number, base: number): RoomWall[] {
    const at = (x: number, y: number): string | null => (x < r.x0 || x > r.x1 || y < r.y0 || y > r.y1 ? null : (this.ctx.core.frame.tileAt(x, y)?.object ?? null));
    const wall = (x: number, y: number) => at(x, y) === "buildings/wall";
    const x = gx - this.ctx.origin.x + 0.5;
    const z = gy - this.ctx.origin.y + 0.5;
    const sides = { n: gy === r.y0, s: gy === r.y1, w: gx === r.x0, e: gx === r.x1 };
    const out: RoomWall[] = [{ x, z, w: ROOM_THICK, d: ROOM_THICK, base, sides }];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const doorway = wall(gx - dx, gy - dy) && wall(gx + 2 * dx, gy + 2 * dy);
      if (!wall(gx + dx, gy + dy) && at(gx + dx, gy + dy) !== "buildings/door" && !doorway) continue;
      const len = (1 - ROOM_THICK) / 2;
      const mid = (ROOM_THICK + len) / 2;
      // A length along an outer side is part of that side only; one leading in from it is an inner wall.
      const of = dx !== 0 ? { n: sides.n, s: sides.s, w: false, e: false } : { n: false, s: false, w: sides.w, e: sides.e };
      out.push({ x: x + dx * mid, z: z + dy * mid, w: dx ? len : ROOM_THICK, d: dy ? len : ROOM_THICK, base, sides: of });
    }
    return out;
  }

  private wallMaterials: THREE.Material[] | null = null;

  /** Town wall blocks: the wall's face on the sides (a face and a half high), its top on top. */
  private makeWalls(cap: number): THREE.InstancedMesh {
    if (!this.wallMaterials) {
      const side = document.createElement("canvas");
      side.width = 16;
      side.height = 24;
      const s = side.getContext("2d")!;
      this.ctx.atlas.draw(s, "buildings/wall_face", 0, 8);
      this.ctx.atlas.draw(s, "buildings/wall_face", 0, 0, 16, 8);
      const top = document.createElement("canvas");
      top.width = top.height = 16;
      this.ctx.atlas.draw(top.getContext("2d")!, "buildings/wall_top", 0, 0);
      const sideM = new THREE.MeshLambertMaterial({ map: pixelTexture(new THREE.CanvasTexture(side)) });
      const topM = new THREE.MeshLambertMaterial({ map: pixelTexture(new THREE.CanvasTexture(top)) });
      this.wallMaterials = [sideM, sideM, topM, topM, sideM, sideM];
    }
    const g = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    const mesh = new THREE.InstancedMesh(g, this.wallMaterials, cap);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.count = 0;
    this.wallCap = cap;
    this.ctx.scene.add(mesh);
    return mesh;
  }

  /** How wet the ground is: earth darkens to mud, and water stands in the hollows of it till it dries. */
  setWet(wet: number): void {
    if (wet === this.wet) return;
    this.wet = wet;
    const tint = new THREE.Color(0xffffff).lerp(new THREE.Color(0xa89c8c), wet);
    if (this.ctx.atlas.texture("terrain")) for (const q of [this.tiles, this.blends]) (q.mesh.material as THREE.MeshLambertMaterial).color.copy(tint);
    (this.puddles.material as THREE.MeshLambertMaterial).opacity = 0.42 * Math.min(1, wet * 1.3);
    this.puddles.visible = wet > 0.05;
    this.dirty = true;
  }

  /** How well the place's streets are kept, 0 to 1 (N133), or null out of a place: neglected ones are brown with muck, in patches. */
  private care: number | null = null;
  /** Tiles something of the place stands on (N133), as "x,y": nothing grows wild there. */
  private kept: ReadonlySet<string> = new Set();
  setKept(kept: ReadonlySet<string>): void {
    if (kept === this.kept) return;
    this.kept = kept;
    this.dirty = true;
  }

  setCare(care: number | null): void {
    if (care === this.care) return;
    this.care = care;
    this.dirty = true;
  }

  /** A tile's four corners' colours, each by its own spot, so the muck runs on from tile to tile. */
  private stainOf(ground: string, gx: number, gy: number): number[] | undefined {
    const how = TRODDEN[ground];
    // Kept streets are clean; from there down it shows more and more.
    const worst = this.care === null ? 0 : Math.max(0, Math.min(1, (0.72 - this.care) / 0.5));
    if (!how || worst === 0) return undefined;
    const out: number[] = [];
    for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) {
      // The edges' tiles lie half a tile off: there it is between the corners round it.
      const x = Math.floor(gx + i);
      const y = Math.floor(gy + j);
      const spot = (a: number, b: number) => tileHash(a + 13, b + 57);
      const own = Number.isInteger(gx) ? spot(x, y) : (spot(x, y) + spot(x + 1, y) + spot(x, y + 1) + spot(x + 1, y + 1)) / 4;
      const k = how * worst * (0.35 + 0.65 * own);
      out.push(1 + (FILTH.r * 1.6 - 1) * k, 1 + (FILTH.g * 1.6 - 1) * k, 1 + (FILTH.b * 1.6 - 1) * k);
    }
    return out;
  }

  /** The day of the year: the grass turns, and the trees are drawn again as they are now. */
  setSeason(a: Frame["ambience"]): void {
    const at = yearAt(a);
    if (at === this.year) return;
    this.year = at;
    const g = grassAt(at);
    this.grass.value.set(g.color);
    this.grassK.value = g.k;
    (this.base.material as THREE.MeshLambertMaterial).color.set(0x24391f).lerp(new THREE.Color(g.color).multiplyScalar(0.35), g.k);
    this.dirty = true;
  }

  /** Redraw round the player's tile when it moved a tile or the patches changed; else just turn the water. */
  draw(cx: number, cy: number, time: number): void {
    const water = Math.floor(time / WATER_MS) % 2;
    this.base.position.x = cx - this.ctx.origin.x;
    this.base.position.z = cy - this.ctx.origin.y;
    if (!this.dirty && cx === this.at.x && cy === this.at.y) {
      if (water !== this.water) {
        this.water = water;
        for (const w of this.waterQuads) this.tiles.setUv(w.q, this.uvOf(variant("terrain/water", (tileHash(w.gx, w.gy) + water * 0.5) % 1)));
        this.tiles.touchUv();
      }
      this.cutWalls(false);
      return;
    }
    this.dirty = false;
    this.at = { x: cx, y: cy };
    this.water = water;
    const H = this.ctx.height;
    H.build(cx, cy, POOL_R + 1);
    const cornersOf = (x: number, y: number): Corners => [H.cornerAt(x, y), H.cornerAt(x + 1, y), H.cornerAt(x, y + 1), H.cornerAt(x + 1, y + 1)];
    const slopesOf = (x: number, y: number) => [H.slopeAt(x, y), H.slopeAt(x + 1, y), H.slopeAt(x, y + 1), H.slopeAt(x + 1, y + 1)];
    this.waterQuads = [];
    let pools = 0;
    this.trees = [];
    const m = this.ctx.core.frame;
    const o = this.ctx.origin;
    const off = (gx: number, gy: number) => m.map?.kind === "place" && (gx < 0 || gy < 0 || gx >= (m.map.w ?? 0) || gy >= (m.map.h ?? 0));
    const groundAt = (gx: number, gy: number) => (off(gx, gy) ? null : (m.tileAt(gx, gy)?.ground ?? GRASS));
    const standing: Standing[] = [];
    const plants: Plant[] = [];
    // A drift of the small ones, a little apart; the second plant of a tile stands to one side of the first.
    const again = (p: PlantHere, gx: number, gy: number, layer: 0 | 1) => {
      const n = p.kind.on.includes("crop") || p.kind.h > 0.8 || LONE.has(p.kind.form) ? layer : p.kind.h < 0.35 ? 2 : 1 + layer;
      for (let i = 0; i < n; i++) {
        const a = tileHash(gx * 3 + i, gy + 57 + layer * 9);
        const b = tileHash(gy * 3 + i, gx + 23 + layer * 5);
        const fx = 0.04 + 0.92 * a;
        const fz = 0.1 + 0.86 * b;
        plants.push({ key: p.key, pic: p.pic, x: gx - o.x + fx, y: H.at(gx + fx, gy + fz), z: gy - o.y + fz, flip: a < 0.5, scale: 0.78 + 0.2 * b });
      }
    };
    const year = this.year < 0 ? 0.3 : this.year;
    this.wallTiles = [];
    const room = this.room();
    this.roomParts = [];
    this.floor.begin();
    this.tiles.begin();
    this.skin.begin();
    this.tints.begin();
    for (let gy = cy - POOL_R; gy <= cy + POOL_R; gy++) {
      for (let gx = cx - POOL_R; gx <= cx + POOL_R; gx++) {
        if (off(gx, gy)) continue;
        const t = m.tileAt(gx, gy);
        const ground = t?.ground ?? GRASS;
        const isWater = ground === "terrain/water";
        const hash = isWater ? (tileHash(gx, gy) + water * 0.5) % 1 : tileHash(gx, gy);
        const h = cornersOf(gx, gy);
        // Hill grass is grass here: its slope and its plants tell it (its own art repeats too plainly).
        // A steep slope shows bare earth (the bank art), unless it is water or a made way.
        const steep = Math.max(...h) - Math.min(...h) > STEEP && !HARD.has(ground);
        const art = (steep ? BANK[Math.floor(hash * BANK.length)]! : null) ?? variant(ground === "terrain/hill" || covers(ground) ? GRASS : ground, hash) ?? variant(GRASS, hash);
        const q = this.tiles.add(gx - o.x, gy - o.y, this.uvOf(art), h, slopesOf(gx, gy), this.stainOf(steep ? "" : ground, gx, gy));
        for (let k = 0; k < 4; k++) this.tiles.tint(q, k, this.tints.at(gx + (k & 1), gy + (k >> 1)));
        if (isWater) this.waterQuads.push({ q, gx, gy });
        if (covers(ground) || covers(groundAt(gx - 1, gy)) || covers(groundAt(gx + 1, gy)) || covers(groundAt(gx, gy - 1)) || covers(groundAt(gx, gy + 1)) || covers(groundAt(gx - 1, gy - 1)) || covers(groundAt(gx + 1, gy + 1)) || covers(groundAt(gx + 1, gy - 1)) || covers(groundAt(gx - 1, gy + 1))) {
          if (!isWater && !HARD.has(ground)) this.skin.add(gx, gy, gx - o.x, gy - o.y, h, groundAt);
        }
        const inside = !!room && gx >= room.x0 && gx <= room.x1 && gy >= room.y0 && gy <= room.y1;
        if (inside) {
          const k = FLOORS.indexOf(room.ground);
          this.floor.add(gx - o.x, gy - o.y, { u0: k / FLOORS.length, v0: 0, u1: (k + 1) / FLOORS.length, v1: 1 }, h, slopesOf(gx, gy));
        }
        const lies = !inside && this.wet > 0.05 && pools < PUDDLES && !t?.object && Math.max(...h) - Math.min(...h) < 0.12 ? (SOAKS[ground] ?? 0) : 0;
        const pool = tileHash(gx + 91, gy + 17);
        if (pool < lies * this.wet) {
          const size = 0.45 + tileHash(gy, gx + 5) * 0.75;
          this.puddles.setMatrixAt(pools++, new THREE.Matrix4().compose(new THREE.Vector3(gx - o.x + 0.3 + pool, Math.max(...h) + 0.012, gy - o.y + 0.5), new THREE.Quaternion(), new THREE.Vector3(size, 1, size * 0.6)));
        }
        // A bridge's plank deck, its rails along the way across (the water is to its sides).
        if (ground === "terrain/bridge") {
          const across = groundAt(gx - 1, gy) === "terrain/water" || groundAt(gx + 1, gy) === "terrain/water";
          standing.push({ frame: "model/bridge", x: gx - o.x + 0.5, y: H.at(gx + 0.5, gy + 0.5), z: gy - o.y + 0.5, rot: across ? 0 : Math.PI / 2 });
        }
        const what = t?.object;
        // The plant here (N129): it is the tree of a tree tile and the reeds of a reeds tile, and grows beside whatever else stands.
        const grows = inside || (this.kept.has(`${gx},${gy}`) && t?.object !== "props/tree") ? undefined : m.floraAt(gx, gy);
        const plant = grows ? plantAt(grows, gx, gy, year) : null;
        if (plant) {
          const tall = plant.kind.h >= 1.5;
          const beside = what === "props/rock";
          const fx = beside ? (plant.own < 0.5 ? 0.12 : 0.88) : 0.5 + (tall ? 0.16 : 0.34) * (plant.own - 0.5);
          const fz = beside ? 0.86 : 0.6 + (tall ? 0.16 : 0.34) * (((plant.own * 7.3) % 1) - 0.5);
          plants.push({ key: plant.key, pic: plant.pic, x: gx - o.x + fx, y: H.at(gx + fx, gy + fz), z: gy - o.y + fz, flip: (plant.own * 13) % 1 < 0.5, scale: 1 });
          if (!beside && what !== "props/tree") again(plant, gx, gy, 0);
        }
        // What lies or grows beside it (N132).
        const second = inside ? null : plantAt(m.underAt(gx, gy), gx + 311, gy + 173, year);
        if (second) again(second, gx, gy, 1);
        if (grows !== undefined && (what === "props/tree" || what === "props/reeds")) {
          if (what === "props/tree") this.trees.push({ x: gx, y: gy });
          continue;
        }
        if (!what || (what === "buildings/door" && this.dressedDoors.has(`${gx},${gy}`))) continue;
        if (what === "buildings/wall" && inside) {
          this.roomParts.push(...this.wallsOf(room, gx, gy, Math.min(...h)));
          continue;
        }
        if (what === "buildings/wall") {
          this.wallTiles.push({ x: gx - o.x, z: gy - o.y, lo: Math.min(...h), hi: Math.max(...h) });
          continue;
        }
        if (what === "props/tree") this.trees.push({ x: gx, y: gy });
        let frame = variant(what, tileHash(gx, gy));
        // A broadleaf tree is as the season has it.
        if (frame === "props/tree_0") {
          const leaves = leavesAt(this.year < 0 ? 0.3 : this.year, tileHash(gy + 7, gx), tileHash(gx, gy + 31));
          frame = leaves === "bare" ? `model/bare_${Math.floor(tileHash(gy, gx) * 3)}` : leaves === "green" ? frame : `${frame}#${leaves}`;
        }
        // A shop's shelves are drawn as full as they are; the flat art has one shelf for all of them.
        if (what === "props/shelf_full" || what === "props/shelf_bare") frame = what.replace("props/", "model/");
        // Rocks lie any way round; furniture with a back has it to the wall, the rest faces the room's front.
        const wallAt = (dx: number, dy: number) => m.tileAt(gx + dx, gy + dy)?.object === "buildings/wall";
        const turned = !inside || !BACKED.has(what) || wallAt(0, -1) ? 0 : wallAt(-1, 0) ? Math.PI / 2 : wallAt(1, 0) ? -Math.PI / 2 : wallAt(0, 1) ? Math.PI : 0;
        // A sprite's foot is a little forward of the tile's middle (as the flat view draws it); a model stands in it.
        const fz = hasModel(frame ?? "") ? 0.5 : 0.62;
        if (frame) standing.push({ frame, x: gx - o.x + 0.5, y: H.at(gx + 0.5, gy + fz), z: gy - o.y + fz, rot: what === "props/rock" || what === "props/tree" ? Math.floor(tileHash(gy, gx) * 4) * (Math.PI / 2) + 0.4 : turned });
      }
    }
    this.tiles.end();
    this.skin.end();
    this.floor.end();
    this.puddles.count = pools;
    this.puddles.instanceMatrix.needsUpdate = true;
    // The half-tile grid: each corner point takes the four tiles round it (as the flat view does).
    this.blends.begin();
    for (let gy = cy - POOL_R; gy <= cy + POOL_R + 1; gy++) {
      for (let gx = cx - POOL_R; gx <= cx + POOL_R + 1; gx++) {
        const corners = [groundAt(gx - 1, gy - 1), groundAt(gx, gy - 1), groundAt(gx, gy), groundAt(gx - 1, gy)];
        let soft: string | null = null;
        let mask = 0;
        let ok = true;
        corners.forEach((c, k) => {
          // Hill grass and what a cover lies on are drawn as grass, so an edge against them is one against grass.
          if (c === GRASS || c === "terrain/hill" || covers(c)) return;
          const s = c ? SOFT[c] : undefined;
          if (!s || (soft && s !== soft)) ok = false;
          else {
            soft = s;
            mask |= [1, 2, 4, 8][k]!;
          }
        });
        if (!ok || !soft || mask === 0 || mask === 15) continue;
        const f = this.ctx.atlas.frame(`terrain/wang/${soft}_${mask}`);
        if (!f) continue;
        const q = this.blends.add(gx - o.x - 0.5, gy - o.y - 0.5, this.ctx.atlas.uv(f), [H.at(gx - 0.5, gy - 0.5), H.at(gx + 0.5, gy - 0.5), H.at(gx - 0.5, gy + 0.5), H.at(gx + 0.5, gy + 0.5)], [H.slopeAt(gx, gy), H.slopeAt(gx, gy), H.slopeAt(gx, gy), H.slopeAt(gx, gy)], this.stainOf(`terrain/${soft}`, gx - 0.5, gy - 0.5));
        for (let k = 0; k < 4; k++) this.blends.tint(q, k, this.tints.at(gx, gy));
      }
    }
    this.blends.end();
    this.props.set(standing);
    this.flora.set(plants);
    if (this.wallTiles.length > this.wallCap) {
      this.ctx.scene.remove(this.walls);
      this.walls.dispose();
      this.walls = this.makeWalls(Math.ceil(this.wallTiles.length * 1.5));
    }
    if (this.roomParts.length > this.roomWalls.instanceMatrix.count) {
      this.ctx.scene.remove(this.roomWalls);
      this.roomWalls.dispose();
      this.roomWalls = this.makeRoomWalls(Math.ceil(this.roomParts.length * 1.5));
    }
    if (room) for (const mat of [0, 1, 4, 5]) (this.roomWalls.material as THREE.MeshLambertMaterial[])[mat]!.color.setHex(ROOM_WALL[room.ground]);
    this.cutWalls(true);
  }

  private uvOf(frame: string | null): { u0: number; v0: number; u1: number; v1: number } {
    const f = frame ? this.ctx.atlas.frame(frame) : null;
    return f ? this.ctx.atlas.uv(f) : { u0: 0, v0: 0, u1: 0.001, v1: 0.001 };
  }

  private readonly mat = new THREE.Matrix4();

  /** Place the wall blocks, the ones between the camera and the player cut down; again when either moved. */
  private cutWalls(force: boolean): void {
    const me = this.ctx.core.frame.player;
    const px = me.x - this.ctx.origin.x + 0.5;
    const pz = me.y - this.ctx.origin.y + 0.5;
    if (!force && this.cutYaw === this.ctx.yaw && this.cutAt.x === px && this.cutAt.z === pz) return;
    this.cutYaw = this.ctx.yaw;
    this.cutAt = { x: px, z: pz };
    const dx = Math.sin(this.ctx.yaw);
    const dz = Math.cos(this.ctx.yaw);
    this.wallTiles.forEach((w, k) => {
      const vx = w.x + 0.5 - px;
      const vz = w.z + 0.5 - pz;
      const ahead = vx * dx + vz * dz;
      const side = Math.abs(vx * dz - vz * dx);
      const cut = ahead > 0.2 && ahead < CUT_AHEAD && side < CUT_SIDE;
      // From below the lowest corner, so a wall on a slope never floats.
      this.mat.makeScale(1, (cut ? CUT_H : WALL_H) + (w.hi - w.lo) + 0.1, 1).setPosition(w.x + 0.5, w.lo - 0.1, w.z + 0.5);
      this.walls.setMatrixAt(k, this.mat);
    });
    // A room's walls stand at full height only on the sides away from the camera, whatever the player does.
    this.roomParts.forEach((p, k) => {
      const back = (p.sides.w && dx > 0.01) || (p.sides.e && dx < -0.01) || (p.sides.n && dz > 0.01) || (p.sides.s && dz < -0.01);
      this.mat.makeScale(p.w, (back ? ROOM_H : ROOM_LOW) + 0.1, p.d).setPosition(p.x, p.base - 0.1, p.z);
      this.roomWalls.setMatrixAt(k, this.mat);
    });
    this.roomWalls.count = this.roomParts.length;
    this.roomWalls.instanceMatrix.needsUpdate = true;
    this.walls.count = this.wallTiles.length;
    this.walls.instanceMatrix.needsUpdate = true;
  }

  update(): void {
    this.props.update();
    this.flora.update();
  }

  /** The land's mesh (clicks hit it; snow lies on it). */
  get surface(): THREE.Mesh {
    return this.tiles.mesh;
  }
}
