/**
 * Pictures of plants (N129), painted pixel by pixel from what the catalog says of a kind: its build, height and colours. One painter a form,
 * so a new kind in the catalog has its picture without any drawing. A picture is of one kind as it looks on a day (`FloraLook`), in one of a
 * few shapes (`variant`), 16 pixels to a tile like the rest of the art. Pure: pixels in, pixels out; the views make textures of them.
 */
import { mixHex, type FloraForm, type FloraKind, type FloraLook } from "@garden-of-eden/shared/view";

export interface FloraPicture {
  w: number;
  h: number;
  /** RGBA, row by row. The plant stands on the middle of the bottom edge. */
  px: Uint8ClampedArray;
}

/** Shapes each kind comes in. */
export const FLORA_SHAPES = 3;

const DARK = "#1b1820";
/** A tree's height in tiles in this view, where people are about one: tall things are drawn shorter than they are, small ones a little bigger. */
export const floraTiles = (metres: number): number => (metres < 1.5 ? 0.2 + (metres / 1.5) * 0.85 : 1.05 + (metres - 1.5) * 0.17);

/** Four shades of a colour, from shadow to sunlit. */
const ramp = (c: string): string[] => [mixHex(c, "#142a30", 0.5), mixHex(c, "#1c3a30", 0.24), c, mixHex(c, "#f4f0a0", 0.27)];

class Pic {
  readonly px: Uint8ClampedArray;
  private s: number;
  constructor(
    readonly w: number,
    readonly h: number,
    seed: number,
  ) {
    this.px = new Uint8ClampedArray(w * h * 4);
    this.s = (seed * 2654435761 + 12345) >>> 0;
  }
  /** The next random number, 0..1. */
  r(): number {
    this.s = (Math.imul(this.s ^ (this.s >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0;
    return ((this.s ^ (this.s >>> 13)) >>> 0) / 4294967296;
  }
  /** Between two numbers. */
  b(a: number, z: number): number {
    return a + (z - a) * this.r();
  }
  put(x: number, y: number, c: string): void {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const v = parseInt(c.slice(1), 16);
    this.px.set([v >> 16, (v >> 8) & 255, v & 255, 255], (y * this.w + x) * 4);
  }
  full(x: number, y: number): boolean {
    x = Math.round(x);
    y = Math.round(y);
    return x >= 0 && y >= 0 && x < this.w && y < this.h && this.px[(y * this.w + x) * 4 + 3]! > 0;
  }
  line(x0: number, y0: number, x1: number, y1: number, c: string, wide = 1): void {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
    for (let i = 0; i <= n; i++) for (let k = 0; k < wide; k++) this.put(x0 + ((x1 - x0) * i) / n + k - (wide - 1) / 2, y0 + ((y1 - y0) * i) / n, c);
  }
  /** A trunk or limb, lit from the left, `w0` wide at its foot and `w1` at its end. */
  limb(x0: number, y0: number, x1: number, y1: number, w0: number, w1: number, bark: string): void {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
    const c = ramp(bark);
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const w = Math.max(1, Math.round(w0 + (w1 - w0) * t));
      const x = x0 + (x1 - x0) * t - (w - 1) / 2;
      const y = y0 + (y1 - y0) * t;
      for (let k = 0; k < w; k++) this.put(x + k, y, w === 1 ? c[1]! : k === 0 ? c[3]! : k >= w - 1 ? c[0]! : c[(i * 7 + k * 3) % 5 === 0 ? 1 : 2]!);
    }
  }
  /** A clump of leaves: a rough ball lit from the upper left. */
  clump(cx: number, cy: number, rx: number, ry: number, c: string[], rough = 0.22): void {
    const wob = [this.b(0, 6.3), this.b(0, 6.3)];
    for (let y = Math.floor(cy - ry - 1); y <= cy + ry + 1; y++) {
      for (let x = Math.floor(cx - rx - 1); x <= cx + rx + 1; x++) {
        const dx = (x - cx) / rx;
        const dy = (y - cy) / ry;
        const a = Math.atan2(dy, dx);
        const edge = 1 + rough * (0.5 * Math.sin(a * 5 + wob[0]!) + 0.5 * Math.sin(a * 9 + wob[1]!)) - rough * 0.4;
        const d = Math.hypot(dx, dy);
        if (d > edge) continue;
        const light = -dx * 0.5 - dy * 0.8 + (this.r() - 0.5) * 0.5;
        this.put(x, y, c[light > 0.52 ? 3 : light > -0.18 ? 2 : light > -0.66 ? 1 : 0]!);
      }
    }
  }
  /** Something small on what is already painted: blossom, fruit. */
  dots(c: string, share: number, y0 = 0, y1 = this.h, only?: (x: number, y: number) => boolean): void {
    const light = mixHex(c, "#ffffff", 0.35);
    const dark = mixHex(c, "#3a2040", 0.28);
    for (let y = y0; y < y1; y++) for (let x = 0; x < this.w; x++) if (this.full(x, y) && this.r() < share && (!only || only(x, y))) this.put(x, y, this.r() < 0.3 ? light : this.r() < 0.3 ? dark : c);
  }
  /** A dark edge round what is painted, as the rest of the art has. */
  outline(c: string): void {
    const edge: Array<[number, number]> = [];
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (!this.full(x, y) && (this.full(x - 1, y) || this.full(x + 1, y) || this.full(x, y + 1) || this.full(x, y - 1))) edge.push([x, y]);
    for (const [x, y] of edge) this.put(x, y, c);
  }
}

interface Ask {
  k: FloraKind;
  look: FloraLook;
  /** Height of the plant in pixels, and its picture's middle and foot. */
  H: number;
  cx: number;
  foot: number;
  leaf: string[];
  bark: string;
}

const TREES = new Set<FloraForm>(["round", "dome", "column", "cone", "spire", "scots", "umbrella", "birch", "weeping", "gnarled", "palm", "fruit", "multi", "larch", "snag", "pollard"]);
const SHRUBS = new Set<FloraForm>(["bush", "mound", "spiny", "arch"]);
export const isFloraTree = (k: FloraKind): boolean => TREES.has(k.form);
/** A picture's width for its height, by form. */
const WIDE: Partial<Record<FloraForm, number>> = { round: 0.95, dome: 1.1, column: 0.42, cone: 0.66, spire: 0.56, scots: 0.85, umbrella: 1.2, birch: 0.68, weeping: 1.15, gnarled: 1.2, palm: 1.15, fruit: 1.05, multi: 1.1, larch: 0.62, snag: 0.8, pollard: 0.95 };

/** Boughs from a trunk's top: a bare tree, or what shows through a thin one. */
function boughs(p: Pic, x: number, y: number, len: number, a: number, w: number, bark: string, depth: number): Array<[number, number]> {
  const ex = x + Math.cos(a) * len;
  const ey = y - Math.sin(a) * len;
  p.limb(x, y, ex, ey, w, Math.max(1, w * 0.6), bark);
  if (depth === 0) return [[ex, ey]];
  const out: Array<[number, number]> = [];
  for (const s of [-1, 1]) out.push(...boughs(p, ex, ey, len * p.b(0.6, 0.78), a + s * p.b(0.28, 0.62), w * 0.6, bark, depth - 1));
  if (p.r() < 0.5) out.push(...boughs(p, x + (ex - x) * 0.6, y + (ey - y) * 0.6, len * 0.55, a + (p.r() < 0.5 ? -0.9 : 0.9), w * 0.5, bark, Math.max(0, depth - 2)));
  return out;
}

/** A crown of clumps inside an ellipse, back ones first. */
function crown(p: Pic, cx: number, cy: number, rx: number, ry: number, n: number, size: number, c: string[], rough = 0.24): void {
  const at: Array<[number, number]> = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283 + p.b(-0.3, 0.3);
    at.push([cx + Math.cos(a) * rx * 0.62, cy + Math.sin(a) * ry * 0.6]);
  }
  at.push([cx, cy], [cx - rx * 0.25, cy - ry * 0.3]);
  at.sort((q, r) => r[1] - q[1]);
  // The shaded underside first, then clumps from low to high, so each upper one overlaps the shadow of the next.
  for (const [x, y] of at) {
    p.clump(x, y + 1, rx * size, ry * size, [c[0]!, c[0]!, c[1]!, c[1]!], rough);
    p.clump(x, y, rx * size * 0.94, ry * size * 0.9, c, rough);
  }
}

function tree(p: Pic, a: Ask): void {
  const { k, look, H, cx, foot, leaf, bark } = a;
  const W = H * (WIDE[k.form] ?? 1);
  const top = foot - H;
  const tw = Math.max(2, H * 0.09);
  const bare = look.state === "bare" || k.form === "snag";
  const lean = p.b(-1, 1);
  if (bare && k.form !== "cone") {
    if (k.form === "multi") {
      for (const s of [-1, 0, 1]) boughs(p, cx + s * 1.5, foot, H * 0.42, 1.57 - s * 0.32 + p.b(-0.1, 0.1), Math.max(1, tw * 0.6), bark, 2);
    } else if (k.form === "pollard") {
      p.limb(cx, foot, cx + lean, foot - H * 0.45, tw * 1.7, tw * 1.9, bark);
      for (let i = 0; i < 9; i++) p.line(cx + lean + (i - 4) * 0.6, foot - H * 0.45, cx + (i - 4) * W * 0.09, foot - H * p.b(0.75, 1), mixHex(bark, "#c87c3c", 0.45));
    } else if (k.form === "column" || k.form === "larch") {
      p.limb(cx, foot, cx, top + 1, tw, 1, bark);
      for (let y = foot - H * 0.22; y > top + 3; y -= 2) {
        const r = k.form === "larch" ? ((y - top) / H) * W * 0.5 : W * 0.32;
        for (const s of [-1, 1]) p.line(cx, y, cx + s * r * p.b(0.6, 1), y - (k.form === "larch" ? -0.5 : r * 1.3), ramp(bark)[1]!);
      }
    } else {
      const th = H * (k.form === "fruit" || k.form === "gnarled" ? 0.24 : 0.36);
      p.limb(cx, foot, cx + lean, foot - th, tw * 1.15, tw, bark);
      const spread = k.form === "birch" ? 0.3 : k.form === "snag" ? 0.6 : 0.62;
      for (const s of k.form === "birch" ? [0, -1, 1] : [-1, 1, 0]) boughs(p, cx + lean, foot - th + 1, H * p.b(0.24, 0.3), 1.57 + s * spread, tw * 0.6, bark, k.form === "snag" ? 1 : 3);
      if (k.form === "weeping") for (let i = 0; i < 16; i++) { const x = cx + p.b(-W * 0.45, W * 0.45); const y0 = foot - H * p.b(0.6, 0.95); p.line(x, y0, x + p.b(-1, 1), y0 + H * p.b(0.2, 0.45), mixHex(bark, "#c8a850", 0.5)); }
    }
    if (k.bark === "#e8e4da") ticks(p, cx + lean, foot, H * 0.4);
    // Blossom on the bare wood; fruit that hangs on.
    if (look.flower) for (let y = top; y < foot - H * 0.25; y++) for (let x = 0; x < p.w; x++) if (p.full(x, y) && p.r() < 0.5) (p.put(x + (p.r() < 0.5 ? 1 : 0), y - 1, look.flower), p.put(x, y, mixHex(look.flower, "#ffffff", 0.3)));
    if (look.fruit) p.dots(look.fruit, 0.14, top, Math.round(foot - H * 0.3));
    return;
  }
  const thick = k.form === "fruit" || k.form === "birch" ? 0.42 : 0.46;
  switch (k.form) {
    case "cone":
    case "larch": {
      p.limb(cx, foot, cx, foot - H * 0.2, tw, tw, bark);
      const tiers = Math.max(4, Math.round(H / 6));
      for (let i = 0; i < tiers; i++) {
        const y1 = foot - H * 0.12 - (i / tiers) * H * 0.8;
        const y0 = y1 - (H * 0.88) / tiers - 3;
        const r = (W / 2) * (1 - (i / tiers) * 0.86);
        for (let y = Math.floor(y0); y <= y1; y++) {
          const t = Math.max(0, (y - y0) / (y1 - y0));
          const half = r * t + 0.5 - (k.form === "larch" ? p.r() * 1.6 : 0);
          for (let x = Math.ceil(cx - half); x <= cx + half; x++) {
            // Its boughs end in points.
            if (t > 0.86 && (x + i) % 3 === 0) continue;
            const s = (x - cx) / Math.max(1, half);
            const light = -s * 0.8 + (1 - t) * 0.5 - 0.15 + (p.r() - 0.5) * 0.6;
            if (k.form === "larch" && p.r() < 0.12) continue;
            p.put(x, y, leaf[t > 0.8 ? (light > 0.4 ? 1 : 0) : light > 0.45 ? 3 : light > -0.25 ? 2 : 1]!);
          }
        }
      }
      break;
    }
    case "column":
    case "spire": {
      p.limb(cx, foot, cx, foot - H * 0.15, tw, tw, bark);
      const y0 = top;
      const y1 = foot - H * (k.form === "column" ? 0.07 : 0.04);
      for (let y = Math.floor(y0); y <= y1; y++) {
        const t = (y - y0) / (y1 - y0);
        const half = (W / 2) * (k.form === "column" ? Math.min(1, Math.sin(Math.min(1, t * 1.15 + 0.06) * 2.6) * 1.05 + 0.08) : Math.min(1, t * 1.7 + 0.05) * (t > 0.85 ? 1 - (t - 0.85) * 3 : 1)) + (p.r() - 0.5) * 1.6;
        for (let x = Math.ceil(cx - half); x <= cx + half; x++) {
          const light = (-(x - cx) / Math.max(1, half)) * 0.8 + (p.r() - 0.5) * 0.8 + 0.1 * Math.sin(y * 1.3 + x);
          p.put(x, y, leaf[light > 0.5 ? 3 : light > -0.2 ? 2 : light > -0.62 ? 1 : 0]!);
        }
      }
      break;
    }
    case "scots": {
      p.limb(cx, foot, cx + lean * 2, foot - H * 0.78, tw, tw * 0.6, bark);
      for (const [fx, fy, r] of [[-0.55, 0.52, 0.3], [0.5, 0.6, 0.32], [-0.3, 0.74, 0.42], [0.32, 0.82, 0.4], [0, 0.92, 0.42]] as const) {
        const x = cx + lean * 2 + fx * W * 0.5 + p.b(-1, 1);
        const y = foot - H * fy;
        p.limb(cx + lean * 1.5, y + H * 0.08, x, y + 1, 1.5, 1, bark);
        p.clump(x, y + 1, W * r * 0.62, H * 0.085, [leaf[0]!, leaf[0]!, leaf[0]!, leaf[1]!], 0.3);
        p.clump(x, y, W * r * 0.62, H * 0.08, leaf, 0.3);
      }
      break;
    }
    case "umbrella": {
      p.limb(cx, foot, cx + lean * 1.5, foot - H * 0.66, tw, tw * 0.8, bark);
      for (const s of [-1, 1, 0.3]) p.limb(cx + lean, foot - H * 0.55, cx + s * W * 0.3, foot - H * 0.75, 1.6, 1, bark);
      for (const s of [-0.34, 0.34, -0.12, 0.14]) p.clump(cx + s * W, foot - H * 0.78, W * 0.2, H * 0.1, [leaf[0]!, leaf[0]!, leaf[1]!, leaf[1]!]);
      for (const s of [-0.3, 0.3, 0]) p.clump(cx + s * W, foot - H * (0.86 - Math.abs(s) * 0.12), W * 0.22, H * 0.11, leaf);
      break;
    }
    case "palm": {
      p.limb(cx, foot, cx + lean * 2, foot - H * 0.62, tw * 1.1, tw * 0.9, bark);
      for (let y = foot - 1; y > foot - H * 0.6; y -= 2) p.put(cx + lean * 2 * ((foot - y) / (H * 0.62)), y, ramp(bark)[0]!);
      const x0 = cx + lean * 2;
      const y0 = foot - H * 0.64;
      for (const f of [[-1, 0.1], [1, 0.12], [-0.9, -0.5], [0.9, -0.48], [-0.5, -0.95], [0.5, -0.95], [0, -1.05]] as const) {
        const ex = x0 + f[0] * W * 0.42;
        const ey = y0 + f[1] * H * 0.32;
        // A fan of blades at the end of each stalk.
        p.line(x0, y0, ex, ey, leaf[1]!);
        for (let i = -3; i <= 3; i++) p.line(x0 + (ex - x0) * 0.45, y0 + (ey - y0) * 0.45, ex + i * 1.1 * (Math.abs(f[1]) + 0.2), ey + Math.abs(i) * 0.9 + i * 0.8 * Math.abs(f[0]), leaf[i < 0 ? 3 : i < 2 ? 2 : 1]!);
      }
      break;
    }
    case "gnarled": {
      const m = foot - H * 0.32;
      p.limb(cx, foot, cx + lean * 2, m, tw * 2, tw * 1.4, bark);
      for (const s of [-1, 1, 0.1]) p.limb(cx + lean * 2, m + 1, cx + s * W * 0.27, foot - H * 0.58, tw, 1.4, bark);
      crownOf(p, [[-0.3, 0.6, 0.23], [0.3, 0.62, 0.24], [-0.1, 0.72, 0.23], [0.14, 0.82, 0.21]], a, W);
      break;
    }
    case "multi": {
      for (const s of [-1, 0, 1]) p.limb(cx + s, foot, cx + s * W * 0.24, foot - H * 0.55, Math.max(1, tw * 0.6), 1, bark);
      crown(p, cx, foot - H * 0.6, W * 0.5, H * 0.4, 6, 0.44, leaf, 0.3);
      break;
    }
    case "pollard": {
      p.limb(cx, foot, cx + lean, foot - H * 0.45, tw * 1.8, tw * 2, bark);
      for (let i = 0; i < 26; i++) {
        const s = p.b(-1, 1);
        const len = H * p.b(0.4, 0.55);
        const y0 = foot - H * 0.43;
        p.line(cx + lean + s * 2, y0, cx + s * W * 0.48, y0 - len * (1 - s * s * 0.5), leaf[s < -0.3 ? 3 : s < 0.35 ? 2 : 1]!, 2);
      }
      p.clump(cx + lean, foot - H * 0.55, W * 0.22, H * 0.12, leaf);
      break;
    }
    case "weeping": {
      p.limb(cx, foot, cx + lean, foot - H * 0.5, tw * 1.3, tw, bark);
      crown(p, cx, foot - H * 0.68, W * 0.44, H * 0.32, 6, 0.46, leaf);
      for (let i = 0; i < W * 1.1; i++) {
        const s = p.b(-1, 1);
        const y0 = foot - H * (0.62 + 0.18 * (1 - s * s)) + p.b(0, 3);
        p.line(cx + s * W * 0.46, y0, cx + s * W * 0.5, Math.min(foot - 2, y0 + H * p.b(0.22, 0.52)), leaf[s < -0.35 ? 3 : i % 3 === 0 ? 1 : 2]!);
      }
      break;
    }
    case "birch": {
      p.limb(cx, foot, cx + lean * 1.5, top + H * 0.2, Math.max(2, tw * 0.8), 1, bark);
      for (const [fx, fy, r] of [[-0.45, 0.42, 0.26], [0.45, 0.5, 0.27], [-0.35, 0.6, 0.3], [0.32, 0.7, 0.28], [-0.1, 0.8, 0.27], [0.1, 0.92, 0.18]] as const) p.clump(cx + fx * W * 0.5 + lean, foot - H * fy, W * r, H * 0.115, leaf, 0.42);
      if (k.bark === "#e8e4da") ticks(p, cx + lean * 0.4, foot, H * 0.36);
      break;
    }
    case "fruit": {
      p.limb(cx, foot, cx + lean, foot - H * 0.36, tw * 1.1, tw * 0.8, bark);
      for (const s of [-1, 1]) p.limb(cx + lean, foot - H * 0.28, cx + s * W * 0.24, foot - H * 0.48, 1.6, 1, bark);
      crown(p, cx, foot - H * 0.64, W * 0.5, H * 0.36, 7, thick, leaf, 0.3);
      break;
    }
    case "dome": {
      p.limb(cx, foot, cx + lean, foot - H * 0.36, tw * 1.35, tw, bark);
      crown(p, cx, foot - H * 0.61, W * 0.5, H * 0.39, 9, 0.42, leaf);
      break;
    }
    default: {
      p.limb(cx, foot, cx + lean, foot - H * 0.44, tw * 1.2, tw * 0.9, bark);
      crown(p, cx, foot - H * 0.64, W * 0.49, H * 0.37, 7, thick, leaf, 0.28);
    }
  }
  if (look.flower) p.dots(look.flower, k.form === "fruit" || k.id === "hawthorn" ? 0.62 : 0.2, 0, Math.round(foot - H * 0.28));
  if (look.fruit) p.dots(look.fruit, k.form === "cone" ? 0.03 : 0.08, 0, Math.round(foot - H * 0.3));
}

function crownOf(p: Pic, at: ReadonlyArray<readonly [number, number, number]>, a: Ask, W: number): void {
  for (const [fx, fy, r] of at) {
    p.clump(a.cx + fx * W, a.foot - a.H * fy + 1, W * r, a.H * r * 0.85, [a.leaf[0]!, a.leaf[0]!, a.leaf[1]!, a.leaf[1]!], 0.3);
    p.clump(a.cx + fx * W, a.foot - a.H * fy, W * r * 0.95, a.H * r * 0.8, a.leaf, 0.3);
  }
}

/** The dark marks on a birch's white bark. */
function ticks(p: Pic, x: number, foot: number, h: number): void {
  for (let y = foot - 1; y > foot - h; y -= 2) if (p.r() < 0.7) p.put(x + (p.r() < 0.5 ? -1 : 0), y, "#4a4540");
}

function shrub(p: Pic, a: Ask): void {
  const { k, look, H, cx, foot, leaf, bark } = a;
  const W = Math.max(9, k.form === "arch" ? H * 1.3 : k.form === "mound" ? H * 1.5 : H * 1.05);
  const twig = mixHex(bark, "#a87850", 0.3);
  if (look.state === "bare") {
    for (let i = 0; i < 9; i++) {
      const s = (i - 4) / 4;
      p.line(cx + s * 2, foot, cx + s * W * 0.46, foot - H * (1 - s * s * 0.45) * p.b(0.8, 1), i % 3 === 0 ? ramp(twig)[0]! : twig);
      p.line(cx + s * W * 0.25, foot - H * 0.5, cx + s * W * 0.4 + p.b(-2, 2), foot - H * p.b(0.6, 0.9), ramp(twig)[1]!);
    }
    if (look.flower) p.dots(look.flower, 0.35);
    if (look.fruit) p.dots(look.fruit, 0.16);
    return;
  }
  if (k.form === "arch") {
    for (let i = 0; i < 12; i++) {
      const s = p.b(-1, 1);
      const r = W * 0.5 * Math.abs(s);
      for (let t = 0; t <= 1; t += 0.06) {
        const x = cx + Math.sign(s) * r * t;
        const y = foot - H * p.b(0.94, 1) * Math.sin(Math.min(1, t * 0.8 + 0.12) * 2.9) * (0.55 + 0.45 * (1 - Math.abs(s) * 0.4));
        p.put(x, y, leaf[t < 0.4 ? 1 : 2]!);
        p.put(x, y - 1, leaf[3 - (i % 2)]!);
        if (p.r() < 0.5) p.put(x + 1, y + 1, leaf[0]!);
      }
    }
    p.clump(cx, foot - H * 0.35, W * 0.4, H * 0.36, leaf, 0.4);
  } else if (k.form === "mound") {
    p.clump(cx, foot - H * 0.42, W * 0.5, H * 0.55, leaf, 0.24);
  } else {
    p.line(cx, foot, cx, foot - H * 0.2, bark, 2);
    for (const [fx, fy, r] of [[-0.26, 0.36, 0.28], [0.27, 0.38, 0.28], [0, 0.42, 0.34], [-0.12, 0.66, 0.29], [0.16, 0.7, 0.25]] as const) p.clump(cx + fx * W, foot - H * fy, W * r, H * r * 1.05, leaf, k.id === "box" ? 0.05 : 0.32);
    if (k.form === "spiny") for (let i = 0; i < W * 0.8; i++) { const x = cx + p.b(-W * 0.42, W * 0.42); const y = foot - H * p.b(0.35, 0.85); p.line(x, y, x + (x - cx) * 0.12, y - 3, leaf[(i % 3) + 1]!); }
  }
  if (look.flower) {
    if (k.form === "mound" && k.h < 1) {
      // Heath and lavender flower in spikes above their leaves.
      for (let x = Math.ceil(cx - W * 0.44); x <= cx + W * 0.44; x++) if (p.r() < 0.8) { const y = foot - H * 0.5 - H * 0.42 * Math.sqrt(Math.max(0, 1 - ((x - cx) / (W * 0.5)) ** 2)); for (let i = 0; i < (k.id === "lavender" ? 4 : 2); i++) p.put(x, y + i, i === 0 ? mixHex(look.flower, "#ffffff", 0.3) : look.flower); }
      p.dots(look.flower, 0.4, 0, Math.round(foot - H * 0.3));
    } else p.dots(look.flower, k.form === "spiny" ? 0.5 : k.id.startsWith("rose") ? 0.2 : 0.17);
  }
  if (look.fruit) p.dots(look.fruit, 0.13);
}

/** What grows low: a few stems of one plant close together, with its own sort of flower. */
function herb(p: Pic, a: Ask): void {
  const { k, look, H, cx, foot, leaf } = a;
  const f = look.flower;
  const light = f ? mixHex(f, "#ffffff", 0.4) : "";
  const deep = f ? mixHex(f, "#301838", 0.3) : "";
  const half = p.w / 2 - 2;
  const stem = (x: number, h: number, sway = 1): [number, number] => {
    const tx = x + p.b(-sway, sway);
    // Out of flower it is a plant of leaves, its stalks not up yet or down again.
    if (!f && !look.fruit && k.flower && k.winter !== "dry") h *= 0.55;
    // Some stand further back than others.
    const back = k.on.includes("crop") ? p.b(0, 2) : p.b(0, 5);
    p.line(x, foot - back, tx, foot - back - h, leaf[1]!);
    return [Math.round(tx), Math.round(foot - back - h)];
  };
  /** A tuft of blades. */
  const blades = (n: number, h: number, spread: number, c = leaf) => {
    for (let i = 0; i < n; i++) {
      const s = p.b(-1, 1);
      p.line(cx + s * spread * 0.4, foot, cx + s * spread, foot - h * (1 - s * s * 0.4) * p.b(0.65, 1), c[1 + Math.floor(p.r() * 3)]!);
    }
  };
  const low = (n = 5) => {
    for (let i = 0; i < n; i++) p.clump(cx + p.b(-half, half) * 0.8, foot - p.b(0, 1.5), 2, 1.4, leaf, 0.2);
  };
  const xs = (n: number) => Array.from({ length: n }, (_, i) => cx + ((i + 0.5) / n - 0.5) * 2 * half + p.b(-0.8, 0.8));
  switch (k.form) {
    case "daisy":
    case "star": {
      blades(9, H * 0.6, half);
      low(4);
      for (const x of xs(k.form === "star" ? 6 : 5)) {
        const [sx, sy] = stem(x, H * p.b(0.6, 1));
        if (!f) continue;
        const eye = ["#f0b81c", "#f4d030", "#f0c81e", "#f4eaa0"].includes(f) ? deep : k.id === "cornflower" ? deep : "#e8b830";
        for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) p.put(sx + dx, sy + dy, dy < 0 || dx < 0 ? light : f);
        p.put(sx, sy, eye);
      }
      break;
    }
    case "cup": {
      blades(8, H * 0.55, half);
      for (const x of xs(5)) {
        const [sx, sy] = stem(x, H * p.b(0.62, 1));
        if (!f) continue;
        p.put(sx - 1, sy, light), p.put(sx, sy, f), p.put(sx + 1, sy, f), p.put(sx, sy + 1, deep), p.put(sx - 1, sy - 1, f), p.put(sx + 1, sy - 1, deep);
        if (k.h > 0.7) p.put(sx, sy - 1, light);
      }
      break;
    }
    case "bell": {
      blades(10, H * 0.7, half);
      for (const x of xs(5)) {
        const [sx, sy] = stem(x, H * p.b(0.7, 1));
        if (f) p.put(sx + 1, sy, f), p.put(sx + 1, sy + 1, deep), p.put(sx - 1, sy + 1, light), p.put(sx - 1, sy + 2, f), p.put(sx, sy, f);
        else if (look.fruit) p.put(sx + 1, sy + 1, look.fruit);
      }
      break;
    }
    case "ball": {
      if (k.winter === "dry") blades(7, H * 0.7, half * 0.8);
      else low(6), blades(6, H * 0.6, half);
      for (const x of xs(k.h > 0.9 ? 3 : 5)) {
        const [sx, sy] = stem(x, H * p.b(0.7, 1));
        const c = f ?? look.fruit ?? (k.winter === "dry" ? leaf[0]! : null);
        if (!c) continue;
        p.put(sx, sy - 1, mixHex(c, "#ffffff", 0.3)), p.put(sx - 1, sy, c), p.put(sx, sy, c), p.put(sx + 1, sy, mixHex(c, "#201020", 0.25)), p.put(sx, sy + 1, leaf[2]!);
      }
      break;
    }
    case "umbel": {
      blades(6, H * 0.5, half);
      low(4);
      for (const x of xs(k.h > 1.2 ? 2 : 4)) {
        const [sx, sy] = stem(x, H * p.b(0.72, 1));
        const c = f ?? (look.state === "turned" ? leaf[1]! : null);
        for (const s of [-1, 1]) p.put(sx + s, sy + 1, leaf[1]!);
        if (c) for (let d = -2; d <= 2; d++) if (Math.abs(d) < 2 || p.r() < 0.8) p.put(sx + d, sy + (Math.abs(d) === 2 ? 1 : 0), d < 0 && f ? light : c);
        if (f) p.put(sx, sy - 1, light);
      }
      break;
    }
    case "spike": {
      low(5);
      blades(6, H * 0.4, half);
      for (const x of xs(k.h > 1.1 ? 3 : 4)) {
        const h = H * p.b(0.72, 1);
        const [sx, sy] = stem(x, h, 0.6);
        for (let y = foot - 2; y > sy + h * 0.55; y -= 2) p.put(sx + (y % 4 ? 1 : -1), y, leaf[2]!);
        const c = f ?? null;
        if (c) for (let y = sy; y < sy + h * 0.55; y++) { const wide = y > sy + 2; p.put(sx, y, y % 2 ? c : light); if (wide && y % 2) p.put(sx - 1, y, light); if (wide && y % 3) p.put(sx + 1, y, deep); }
      }
      break;
    }
    case "iris": {
      blades(9, H * 0.95, half * 0.8);
      if (f) for (const x of xs(3)) { const [sx, sy] = stem(x, H * p.b(0.8, 1)); p.put(sx, sy - 1, light), p.put(sx - 1, sy, f), p.put(sx + 1, sy, f), p.put(sx, sy, "#f0d060"), p.put(sx - 1, sy + 1, deep), p.put(sx + 1, sy + 1, deep); }
      break;
    }
    case "fern": {
      for (let i = 0; i < 7; i++) {
        const s = (i - 3) / 3;
        for (let t = 0; t <= 1; t += 1.2 / Math.max(5, H)) {
          const x = cx + s * half * t;
          const y = foot - H * Math.sin(t * 2) * (1 - Math.abs(s) * 0.35) * 1.05;
          p.put(x, y, leaf[t > 0.6 ? 3 : 2]!);
          if (t < 0.85) p.put(x, y + 1, leaf[1]!), p.put(x + (i % 2 ? 1 : -1), y, leaf[(i % 3) + 1]!);
        }
      }
      break;
    }
    case "leafy": {
      for (let i = 0; i < 9; i++) { const x = cx + p.b(-half, half) * 0.8; const y = foot - H * p.b(0.15, 0.8); p.line(x, foot, x, y, leaf[0]!); p.clump(x, y, 2.4, 1.7, leaf, 0.15); }
      if (f) p.dots(f, 0.16, 0, Math.round(foot - H * 0.35));
      if (look.fruit) p.dots(look.fruit, 0.12);
      break;
    }
    case "heads": {
      for (const x of xs(3)) { p.clump(x, foot - H * 0.4, half * 0.36, H * 0.42, leaf, 0.2); p.put(x, foot - H * 0.55, mixHex(leaf[3]!, "#ffffff", 0.35)), p.put(x - 1, foot - H * 0.45, mixHex(leaf[3]!, "#ffffff", 0.2)); }
      break;
    }
    case "tuft":
      blades(k.on.includes("crop") ? 24 : 17, H, half);
      if (f) for (let i = 0; i < 4; i++) p.put(cx + p.b(-half, half), foot - H * p.b(0.55, 0.9), look.flower!);
      break;
    case "plume":
    case "ears": {
      blades(k.on.includes("crop") ? 18 : 12, H * 0.85, half);
      for (let i = 0; i < (k.on.includes("crop") ? 8 : 5); i++) {
        const [sx, sy] = stem(cx + p.b(-half, half) * 0.9, H * p.b(0.78, 0.95), 1.5);
        const c = f ?? leaf[3]!;
        const lean = p.r() < 0.6 ? 1 : -1;
        if (k.form === "ears") for (let d = 0; d < 3; d++) p.put(sx, sy + d, d === 0 ? mixHex(c, "#ffffff", 0.3) : c), d < 2 && p.put(sx + lean, sy + d + 1, mixHex(c, "#604010", 0.25));
        else p.put(sx, sy, c), p.put(sx + lean, sy, mixHex(c, "#ffffff", 0.3)), p.put(sx + lean * 2, sy + 1, c), p.put(sx - lean, sy + 1, mixHex(c, "#604010", 0.2));
      }
      break;
    }
    case "reed":
    case "cattail": {
      for (const x of xs(k.id === "papyrus" ? 5 : 9)) {
        const h = H * p.b(0.65, 1);
        const [sx, sy] = stem(x, h, 1.5);
        p.line(sx, foot - h * 0.5, sx + p.b(-3, 3), foot - h * p.b(0.6, 0.85), leaf[2]!);
        if (k.id === "papyrus") for (let i = -3; i <= 3; i++) p.line(sx, sy, sx + i, sy - 2 + Math.abs(i), leaf[3 - (i & 1)]!);
        else if (f && k.form === "cattail" && p.r() < 0.6) p.line(sx, sy, sx, sy + 3, f, 2);
        else if (f) p.put(sx, sy, f), p.put(sx + 1, sy + 1, f), p.put(sx, sy + 2, mixHex(f, "#ffffff", 0.2));
      }
      blades(8, H * 0.5, half);
      break;
    }
    case "cotton": {
      blades(9, H * 0.7, half);
      if (f) for (const x of xs(5)) { const [sx, sy] = stem(x, H * p.b(0.7, 1)); p.put(sx, sy, f), p.put(sx + 1, sy, f), p.put(sx, sy - 1, f), p.put(sx + 1, sy + 1, mixHex(f, "#8090a0", 0.3)), p.put(sx - 1, sy, f); }
      break;
    }
    case "cushion":
    case "moss":
    case "mat": {
      const n = k.form === "cushion" ? 3 : 5;
      for (let i = 0; i < n; i++) p.clump(cx + ((i + 0.5) / n - 0.5) * 2 * half * 0.8, foot - H * 0.35, half * (k.form === "cushion" ? 0.42 : 0.34), Math.max(1.6, H * 0.5), leaf, 0.25);
      if (f) {
        if (k.id === "thrift" || k.id === "sundew") for (const x of xs(6)) { const [sx, sy] = stem(x, H + p.b(1, 3), 0.5); p.put(sx, sy, f), p.put(sx + 1, sy, deep), p.put(sx, sy - 1, light); }
        else p.dots(f, 0.34);
      }
      if (look.fruit) p.dots(look.fruit, 0.2);
      break;
    }
    case "shroom": {
      for (const [dx, s] of [[-3, 0.8], [2, 1], [5, 0.6]] as const) {
        const h = Math.max(2, Math.round(H * s));
        const x = Math.round(cx + dx);
        p.line(x, foot, x, foot - h, "#efe6d2", 1);
        for (let d = -2; d <= 2; d++) p.put(x + d, foot - h, look.leaf);
        for (let d = -1; d <= 1; d++) p.put(x + d, foot - h - 1, d < 0 ? mixHex(look.leaf, "#ffffff", 0.35) : look.leaf);
        if (k.id === "fly_agaric") p.put(x, foot - h - 1, "#fbf4ea"), p.put(x + 2, foot - h, "#fbf4ea"), p.put(x - 1, foot - h, "#fbf4ea");
      }
      break;
    }
    case "pads": {
      for (const [dx, dy, r] of [[-4, -2, 3], [3, -1, 3.4], [-1, -5, 2.8], [5, -5, 2.2]] as const) {
        const up = k.id === "lotus" ? p.b(1, H * 0.5) : 0;
        if (up) p.line(cx + dx, foot + dy, cx + dx, foot + dy - up, leaf[0]!);
        p.clump(cx + dx, foot + dy - up, r, r * 0.52, [leaf[1]!, leaf[2]!, leaf[2]!, leaf[3]!], 0.05);
        p.put(cx + dx + r * 0.5, foot + dy - up, leaf[0]!);
      }
      if (f) for (const [dx, dy] of [[-3, -4], [4, -3]] as const) { const y = foot + dy - (k.id === "lotus" ? H * 0.75 : 0); p.put(cx + dx - 1, y, light), p.put(cx + dx, y, f), p.put(cx + dx + 1, y, f), p.put(cx + dx, y - 1, light), p.put(cx + dx, y + 1, "#f0c840"); }
      break;
    }
    case "vine": {
      // On its frame of poles.
      const pole = "#8a5e3c";
      for (const x of [cx - half, cx, cx + half]) p.line(x, foot, x, foot - H, pole);
      p.line(cx - half, foot - H * 0.55, cx + half, foot - H * 0.55, pole), p.line(cx - half, foot - H * 0.95, cx + half, foot - H * 0.95, pole);
      if (look.state === "bare") { for (let i = 0; i < 4; i++) p.line(cx + p.b(-half, half), foot - H * 0.2, cx + p.b(-half, half), foot - H * 0.9, "#6b4d36"); break; }
      for (let i = 0; i < 12; i++) p.clump(cx + p.b(-half, half), foot - H * p.b(0.35, 0.98), 2.6, 2, leaf, 0.35);
      if (look.fruit) for (let i = 0; i < 5; i++) { const x = cx + p.b(-half, half) * 0.9; const y = foot - H * p.b(0.35, 0.7); p.put(x, y, look.fruit), p.put(x + 1, y, look.fruit), p.put(x, y + 1, look.fruit), p.put(x, y - 1, mixHex(look.fruit, "#ffffff", 0.35)); }
      break;
    }
    case "log": {
      const moss = k.bark ? ramp(k.bark) : null;
      if (k.h < 0.2) {
        // Fallen boughs: a few crossed sticks.
        for (let i = 0; i < 4; i++) { const x = cx + p.b(-half, half) * 0.5, l = half * p.b(0.4, 0.8), y = foot - p.b(0, 3), up = p.b(-2, 2); p.line(x - l, y, x + l, y - up, leaf[i % 3]!), p.line(x, y - up / 2, x + l * 0.5, y - 3, leaf[1]!); }
        break;
      }
      const r = Math.max(2, Math.round(H * 0.45));
      for (let x = -half; x <= half - 1; x++) for (let y = 0; y < r * 2; y++) p.put(cx + x, foot - y, leaf[y >= r * 2 - 1 ? 3 : y > r * 0.6 ? 2 : y > 0 ? 1 : 0]!);
      for (let y = 0; y < r * 2; y++) p.put(cx + half, foot - y, mixHex(look.leaf, "#f0d8a8", y % 2 ? 0.55 : 0.35)), p.put(cx + half - 1, foot - y, mixHex(look.leaf, "#f0d8a8", 0.3));
      p.line(cx - half * 0.3, foot - r * 2, cx - half * 0.5, foot - r * 2 - 3, leaf[1]!, 2);
      if (moss) for (let i = 0; i < 9; i++) p.clump(cx + p.b(-half, half * 0.7), foot - r * 2 + p.b(0, 1.4), 1.8, 1.1, moss, 0.2);
      break;
    }
    case "stump": {
      const w = Math.max(3, Math.round(half * 0.6)), top = Math.round(H * 0.85), moss = ramp(k.bark ?? "#5c8040");
      for (let y = 0; y < top; y++) for (let x = -w - (y < 2 ? 1 : 0); x <= w + (y < 2 ? 1 : 0); x++) p.put(cx + x, foot - y, leaf[x < -w * 0.4 ? 3 : x > w * 0.5 ? 0 : (x * 3 + y) % 4 === 0 ? 1 : 2]!);
      for (let x = -w; x <= w; x++) p.put(cx + x, foot - top, mixHex(look.leaf, "#f0d8a8", 0.5)), Math.abs(x) < w && p.put(cx + x, foot - top - 1, mixHex(look.leaf, "#f0d8a8", Math.abs(x) < 2 ? 0.3 : 0.6));
      for (let i = 0; i < 4; i++) p.clump(cx + p.b(-w, w) * 1.2, foot - p.b(0, 2), 1.8, 1.2, moss, 0.2);
      break;
    }
    case "stones": {
      const small = k.h < 0.16, moss = k.bark ? ramp(k.bark) : null;
      for (let i = small ? 7 : 3; i >= 0; i--) {
        const r = small ? p.b(0.9, 1.7) : i === 0 ? half * 0.5 : half * p.b(0.18, 0.34), x = cx + (i === 0 ? p.b(-2, 2) : p.b(-half, half) * 0.8), y = foot - r * 0.55 - (i === 0 ? 0 : p.b(0, 2.5));
        p.clump(x, y, r, r * 0.68, leaf, 0.14);
        if (moss && i < 2) p.clump(x - 0.6, y - r * 0.45, r * 0.6, 0.9, moss, 0.2);
      }
      break;
    }
    case "shells":
      for (let i = 0; i < 7; i++) { const x = cx + p.b(-half, half), y = foot - p.b(0, 6), c = ["#f4ece0", "#d8a090", "#c8bcb0"][i % 3]!; p.put(x, y, c), p.put(x + 1, y, mixHex(c, "#806050", 0.3)); }
      break;
    case "litter":
      for (let i = 0; i < 26; i++) { const x = cx + p.b(-half, half), y = foot - p.b(0, 8), c = leaf[1 + Math.floor(p.r() * 3)]!; p.put(x, y, c), p.r() < 0.6 && p.put(x + 1, y, c); }
      break;
    case "hummock": {
      const top = Math.max(3, Math.round(H * 0.8));
      p.clump(cx, foot - top * 0.45, half * 0.75, top * 0.62, leaf, 0.12), p.clump(cx + half * 0.55, foot - top * 0.22, half * 0.42, top * 0.36, leaf, 0.12);
      if (k.id !== "molehills" && k.id !== "snow_heap") blades(6, H * 1.15, half * 0.6);
      break;
    }
    default:
      blades(12, H, half);
  }
}

/** The picture of a kind as it looks, in one of its shapes. */
export function paintFlora(k: FloraKind, look: FloraLook, shape: number): FloraPicture {
  const big = TREES.has(k.form);
  const seed = [...k.id].reduce((n, c) => (Math.imul(n, 31) + c.charCodeAt(0)) | 0, 7) + shape * 977;
  // Each shape is its own size too, within a fifth.
  const H = Math.max(3, Math.round(floraTiles(k.h) * 16 * (big ? 0.88 + shape * 0.12 : 0.92 + shape * 0.08)));
  const w = big ? Math.ceil(H * Math.max(0.5, WIDE[k.form] ?? 1)) + 6 : SHRUBS.has(k.form) ? Math.max(15, Math.ceil(H * 1.55) + 4) : 17;
  const h = H + (big ? 5 : SHRUBS.has(k.form) ? 6 : 10);
  const p = new Pic(w, h, seed);
  const pads = k.form === "pads";
  const a: Ask = { k, look, H, cx: (w - 1) / 2, foot: h - 2 - (pads ? 0 : 0), leaf: ramp(look.leaf), bark: k.bark ?? "#6b4d36" };
  if (big) tree(p, a);
  else if (SHRUBS.has(k.form)) shrub(p, a);
  else herb(p, a);
  if (big || SHRUBS.has(k.form)) p.outline(mixHex(look.state === "bare" ? a.bark : look.leaf, DARK, 0.72));
  return { w, h, px: p.px };
}

/** What makes two plants look the same: one key, one picture. */
export const floraKey = (n: number, look: FloraLook, shape: number): string => `${n}|${look.state}|${look.leaf}|${look.flower ?? ""}|${look.fruit ?? ""}|${shape}`;
