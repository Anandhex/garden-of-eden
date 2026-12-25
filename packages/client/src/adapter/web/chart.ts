/**
 * The player's own map (N126), drawn from `ui.chart`: a small one in the corner of the world view, and a big one over it (M, or a click on
 * the small one) to drag, zoom and point at. Seen country is inked in; country only on a map someone drew them is pale; the rest is bare
 * parchment. A place they have been to is filled in, one only passed is an outline, one on a map or heard of is dashed.
 */
import type { Chart } from "@garden-of-eden/shared/view";
import type { Core } from "../../core";
import { el } from "../../dom";

type Place = Chart["places"][number];
interface View {
  /** The tile in the middle, and pixels to a tile. */
  x: number;
  y: number;
  scale: number;
}

const INK = "#3a2a18";
const PAPER = "#cdb98f";
const COUNTRY: Record<string, [number, number, number]> = { g: [156, 168, 104], w: [88, 122, 72], h: [158, 138, 100], m: [112, 134, 112], s: [214, 196, 142], f: [196, 178, 92], d: [226, 202, 140], n: [232, 236, 238], k: [146, 140, 134], a: [92, 86, 84], e: [138, 122, 128], y: [200, 184, 118], r: [186, 112, 78], l: [112, 152, 176] };
const TOWNS: Record<string, number> = { hamlet: 7, village: 8, town: 10, city: 12, capital: 14 };
const KNOWN: Record<Place["known"], string> = { been: "Visited", seen: "Seen, not visited", map: "On your map, not visited", told: "Heard of, not visited" };
const LEGEND_ORDER: Array<Place["known"]> = ["been", "seen", "map", "told"];

/** Small line icons, on a 16 by 16 square. */
const ICONS: Record<string, string> = {
  house: "M2 8 8 3l6 5M4 7v6h8V7",
  town: "M1 13V8l3-3 3 3v5M7 13V5l3-3 4 3v8M1 13h13",
  waystation: "M2 8 7 4l5 4M3 8v5h8V8M13 3v5M11 4h4v3h-4z",
  farmstead: "M2 8 8 4l6 4v5H2zM6 13V9h4v4",
  shrine: "M8 2v12M4 6h8",
  tollgate: "M3 3v11M3 6h11M13 5v2",
  bridge: "M1 11c3-6 11-6 14 0M4 8v4M12 8v4M8 7v4",
  ferry: "M2 9h12l-2 4H4zM8 9V3l4 4H8",
  stones: "M3 13V7h2v6M7 13V4h2v9M11 13V8h2v5",
  ruin: "M3 13V5l2 2V5l2 3M10 13V7l3-2v8M2 13h12",
  cave: "M2 13c0-12 12-12 12 0M6 13c0-5 4-5 4 0",
  herbs: "M8 14V5M8 9C4 9 3 6 3 4c3 0 5 2 5 5M8 7c0-3 2-5 5-5 0 3-2 5-5 5",
  ore: "M8 2l5 5-5 7-5-7zM3 7h10",
  woods: "M5 2 2 9h6zM5 9v5M11 4 8 11h6zM11 11v3",
  grove: "M8 2 4 10h8zM8 10v4",
  mine: "M3 5c3-3 7-3 10 0M8 4v10",
  hut: "M3 13V8l5-5 5 5v5z",
  camp: "M2 13 8 3l6 10zM8 3v10",
  watchpost: "M5 14V6h6v8M4 6V3h2v1h1V3h2v1h1V3h2v3",
  lair: "M4 9a4 3 0 0 0 8 0M4 6v.1M7 4v.1M10 4v.1M12.5 6v.1M5 10h6",
  dungeon: "M3 14V7c0-6 10-6 10 0v7M6 14v-3h2V8h3",
  abandoned: "M3 13V7l3-3 2 3M11 13V8M2 13h12",
  battlefield: "M3 3l10 10M13 3 3 13M3 10l3 3M13 10l-3 3",
};
const icons = new Map<string, Path2D>();
const iconOf = (kind: string): Path2D => {
  const name = kind in ICONS ? kind : kind === "hamlet" || kind === "village" ? "house" : kind in TOWNS ? "town" : "stones";
  let p = icons.get(name);
  if (!p) icons.set(name, (p = new Path2D(ICONS[name])));
  return p;
};
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export class ChartMap {
  private chart: Chart | null = null;
  private land: HTMLCanvasElement | null = null;
  private readonly small = el("canvas", { className: "chart-small", title: "Your map (M)" });
  private readonly big = el("div", { className: "chart-big", hidden: true });
  private readonly sheet = el("canvas");
  private readonly tip = el("div", { className: "chart-tip", hidden: true });
  /** Where the big map is looking; `follow` keeps it on the player until it is dragged. */
  private look: View = { x: 0, y: 0, scale: 0.6 };
  private follow = true;
  private drawn = "";

  constructor(
    private readonly host: HTMLElement,
    private readonly core: Core,
    /** Which way on the grid is up the screen: the 2.5D camera turns. */
    private readonly up: () => { dx: number; dy: number },
  ) {
    this.small.tabIndex = -1;
    this.small.onclick = () => this.toggle();
    const bar = el("div", { className: "chart-bar" });
    const button = (label: string, title: string, does: () => void) => {
      const b = el("button", { type: "button", textContent: label, title });
      b.onclick = () => (does(), b.blur());
      return b;
    };
    bar.append(
      el("strong", { textContent: "Your map" }),
      el("span", { className: "spacer" }),
      button("+", "Closer", () => this.zoom(1.4)),
      button("−", "Farther", () => this.zoom(1 / 1.4)),
      button("◎", "Back to where you are", () => ((this.follow = true), this.paint(true))),
      button("✕", "Close (M or Esc)", () => this.toggle(false)),
    );
    const key = el("div", { className: "chart-key" });
    for (const k of LEGEND_ORDER) {
      const c = el("canvas", { width: 44, height: 44 });
      const g = c.getContext("2d")!;
      g.scale(2, 2);
      this.mark(g, 11, 11, 8, "village", k);
      const item = el("span");
      item.append(c, KNOWN[k]);
      key.append(item);
    }
    key.append(el("span", { textContent: "Pale land: only on a map you hold. North is up." }));
    this.big.append(bar, this.sheet, key, this.tip);
    host.append(this.small, this.big);
    this.wire();
    new ResizeObserver(() => this.paint(true)).observe(host);
  }

  get open(): boolean {
    return !this.big.hidden;
  }

  toggle(open = this.big.hidden): void {
    if (open && !this.chart) return;
    this.big.hidden = !open;
    this.small.hidden = open;
    this.tip.hidden = true;
    this.follow = true;
    this.paint(true);
  }

  set(chart: Chart | null): void {
    this.chart = chart;
    this.land = chart ? landOf(chart) : null;
    this.small.hidden = !chart || this.open;
    if (!chart) this.big.hidden = true;
    this.paint(true);
  }

  /** The player has moved (or the camera has turned): drawn again only then. */
  paint(force = false): void {
    if (!this.chart) return;
    const at = this.here();
    const up = this.up();
    const key = `${at.x},${at.y},${up.dx},${up.dy}`;
    if (!force && key === this.drawn) return;
    this.drawn = key;
    this.draw(this.small, { ...at, scale: 0.3 }, 0.62);
    if (!this.open) return;
    if (this.follow) this.look = { ...this.look, ...at };
    this.draw(this.sheet, this.look, 1);
  }

  /** On the open land the frame has the player in the same tiles, fresher than the map; lost, the map only knows the last sure place roughly. */
  private here(): { x: number; y: number } {
    const f = this.core.frame;
    return f.map?.kind === "road" ? { x: Math.round(f.player.x), y: Math.round(f.player.y) } : this.chart!.at;
  }

  private zoom(by: number, at?: { x: number; y: number }): void {
    const was = this.look.scale;
    const scale = Math.max(0.08, Math.min(1.6, was * by));
    // The point under the pointer stays under it.
    if (at && !this.follow) {
      this.look.x += at.x / was - at.x / scale;
      this.look.y += at.y / was - at.y / scale;
    }
    this.look.scale = scale;
    this.paint(true);
  }

  private wire(): void {
    let from: { x: number; y: number } | null = null;
    const spot = (e: MouseEvent) => {
      const r = this.sheet.getBoundingClientRect();
      return { x: e.clientX - r.left - r.width / 2, y: e.clientY - r.top - r.height / 2 };
    };
    this.sheet.addEventListener("pointerdown", (e) => {
      from = spot(e);
      this.sheet.setPointerCapture(e.pointerId);
    });
    this.sheet.addEventListener("pointermove", (e) => {
      const p = spot(e);
      if (from) {
        this.follow = false;
        this.look.x -= (p.x - from.x) / this.look.scale;
        this.look.y -= (p.y - from.y) / this.look.scale;
        from = p;
        this.tip.hidden = true;
        return this.paint(true);
      }
      this.point(p);
    });
    for (const ev of ["pointerup", "pointercancel"] as const) this.sheet.addEventListener(ev, () => (from = null));
    this.sheet.addEventListener("pointerleave", () => (this.tip.hidden = true));
    this.sheet.addEventListener("wheel", (e) => (e.preventDefault(), this.zoom(e.deltaY < 0 ? 1.2 : 1 / 1.2, spot(e))), { passive: false });
  }

  /** What the pointer is on: its name, whether they have been, and how they know of it. */
  private point(p: { x: number; y: number }): void {
    const v = this.look;
    let best: Place | null = null;
    let d = 14;
    for (const q of this.chart?.places ?? []) {
      const e = Math.hypot((q.x - v.x) * v.scale - p.x, (q.y - v.y) * v.scale - p.y);
      if (e < d) (d = e), (best = q);
    }
    this.tip.hidden = !best;
    if (!best) return;
    this.tip.replaceChildren(el("strong", { textContent: capital(best.name) }), el("span", { textContent: `${KNOWN[best.known]}: ${best.note}.` }));
    const w = this.sheet.clientWidth;
    this.tip.style.left = `${this.sheet.offsetLeft + Math.max(90, Math.min(w - 90, (best.x - v.x) * v.scale + w / 2))}px`;
    this.tip.style.top = `${this.sheet.offsetTop + (best.y - v.y) * v.scale + this.sheet.clientHeight / 2 - 14}px`;
  }

  private draw(canvas: HTMLCanvasElement, v: View, size: number): void {
    const c = this.chart!;
    const [w, h] = [canvas.clientWidth, canvas.clientHeight];
    if (!w || !h) return;
    const dpr = Math.min(2, devicePixelRatio || 1);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const g = canvas.getContext("2d")!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = PAPER;
    g.fillRect(0, 0, w, h);
    const X = (x: number) => (x - v.x) * v.scale + w / 2;
    const Y = (y: number) => (y - v.y) * v.scale + h / 2;
    g.imageSmoothingEnabled = true;
    if (this.land) g.drawImage(this.land, X(c.x0), Y(c.y0), c.w * c.cell * v.scale, c.h * c.cell * v.scale);
    const line = (pts: number[]) => {
      g.beginPath();
      for (let i = 0; i < pts.length; i += 2) g.lineTo(X(pts[i]!), Y(pts[i + 1]!));
      g.stroke();
    };
    g.lineJoin = g.lineCap = "round";
    g.strokeStyle = "#5f8fae";
    for (const r of c.rivers) {
      g.lineWidth = Math.max(2 * size, r.half * 2 * v.scale);
      line(r.pts);
    }
    for (const r of c.roads) {
      g.strokeStyle = "#7a5a34";
      g.lineWidth = (r.main ? 3 : 2) * size;
      g.setLineDash(r.main ? [] : [5 * size, 4 * size]);
      line(r.pts);
    }
    g.setLineDash([]);
    const words = size === 1;
    const near = (q: { x: number; y: number }) => X(q.x) > -20 && Y(q.y) > -20 && X(q.x) < w + 20 && Y(q.y) < h + 20;
    const text = (s: string, x: number, y: number, font: string, faint: boolean) => {
      g.font = font;
      g.textAlign = "center";
      g.lineWidth = 3;
      g.strokeStyle = "#e9dcbccc";
      g.strokeText(s, x, y);
      g.fillStyle = faint ? "#6d5a3f" : INK;
      g.fillText(s, x, y);
    };
    // Settlements last, so nothing is drawn over them, and their names first claim on the room.
    const order = c.places.filter(near).sort((a, b) => (TOWNS[a.kind] ?? 0) - (TOWNS[b.kind] ?? 0));
    for (const q of order) this.mark(g, X(q.x), Y(q.y), (TOWNS[q.kind] ?? 6.5) * size, q.kind, q.known);
    if (words) {
      const taken: Array<[number, number, number]> = [];
      const room = (x: number, y: number, half: number) => !taken.some(([a, b, r]) => Math.abs(a - x) < r + half && Math.abs(b - y) < 13);
      for (const q of order.reverse()) {
        const town = q.kind in TOWNS;
        if (!town && v.scale < 0.45) continue;
        const font = town ? "600 13px Georgia, serif" : "italic 11px Georgia, serif";
        g.font = font;
        const name = capital(q.name);
        const [x, y, half] = [X(q.x), Y(q.y) + (TOWNS[q.kind] ?? 7) + 13, g.measureText(name).width / 2];
        if (!room(x, y, half)) continue;
        taken.push([x, y, half]);
        text(name, x, y, font, q.known !== "been");
      }
      this.edges(g, c.places, X, Y, w, h, text);
      for (const q of c.ways) if (near(q)) text(q.text, X(q.x), Y(q.y) - 6, "italic 12px Georgia, serif", true);
    }
    this.player(g, X, Y, v, size);
  }

  /** The settlements they know of past the edge of the map: an arrow and a name at the edge, that way. */
  private edges(g: CanvasRenderingContext2D, places: Place[], X: (x: number) => number, Y: (y: number) => number, w: number, h: number, text: (s: string, x: number, y: number, font: string, faint: boolean) => void): void {
    const out = places.filter((q) => q.kind in TOWNS).map((q) => ({ q, dx: X(q.x) - w / 2, dy: Y(q.y) - h / 2 })).filter((e) => Math.abs(e.dx) > w / 2 || Math.abs(e.dy) > h / 2);
    const taken: Array<[number, number]> = [];
    for (const { q, dx, dy } of out.sort((a, b) => Math.hypot(a.dx, a.dy) - Math.hypot(b.dx, b.dy)).slice(0, 10)) {
      const k = Math.min((w / 2 - 14) / Math.abs(dx || 1), (h / 2 - 14) / Math.abs(dy || 1));
      const [x, y] = [w / 2 + dx * k, h / 2 + dy * k];
      if (taken.some(([a, b]) => Math.abs(a - x) < 90 && Math.abs(b - y) < 26)) continue;
      taken.push([x, y]);
      g.save();
      g.translate(x, y);
      g.rotate(Math.atan2(dy, dx));
      g.fillStyle = q.known === "been" ? "#7c3f1d" : "#8b7550";
      g.beginPath();
      g.moveTo(9, 0);
      g.lineTo(-4, -6);
      g.lineTo(-4, 6);
      g.fill();
      g.restore();
      const font = "600 12px Georgia, serif";
      g.font = font;
      const half = g.measureText(q.name).width / 2;
      text(q.name, Math.max(half + 20, Math.min(w - half - 20, x)), y + (y > h / 2 ? -10 : 20), font, q.known !== "been");
    }
  }

  private player(g: CanvasRenderingContext2D, X: (x: number) => number, Y: (y: number) => number, v: View, size: number): void {
    const at = this.here();
    const [x, y] = [X(at.x), Y(at.y)];
    g.strokeStyle = "#a5281b";
    if (this.chart!.lost) {
      // Lost (N27): somewhere about here.
      g.lineWidth = 2;
      g.setLineDash([5, 5]);
      g.beginPath();
      g.arc(x, y, Math.max(24, 260 * v.scale), 0, Math.PI * 2);
      g.stroke();
      g.setLineDash([]);
      return;
    }
    const up = this.up();
    const r = 8 * Math.max(0.8, size);
    g.save();
    g.translate(x, y);
    // The arrow points up the screen, however the camera is turned.
    g.rotate(Math.atan2(up.dx, -up.dy));
    g.beginPath();
    g.moveTo(0, -r);
    g.lineTo(r * 0.7, r * 0.75);
    g.lineTo(0, r * 0.35);
    g.lineTo(-r * 0.7, r * 0.75);
    g.closePath();
    g.fillStyle = "#d23c2a";
    g.fill();
    g.lineWidth = 1.5;
    g.strokeStyle = "#fff4dc";
    g.stroke();
    g.restore();
  }

  /** A place: filled in once visited, an outline when only seen, dashed when only on a map or heard of. */
  private mark(g: CanvasRenderingContext2D, x: number, y: number, r: number, kind: string, known: Place["known"]): void {
    g.save();
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fillStyle = known === "been" ? "#7c3f1d" : known === "seen" ? "#f0e4c6" : "#e3d5b0b0";
    g.fill();
    g.lineWidth = known === "been" ? 1.5 : 1.2;
    g.strokeStyle = known === "been" ? "#ffe2a6" : INK;
    if (known === "map" || known === "told") g.setLineDash(known === "map" ? [3, 2] : [1, 2.5]);
    g.stroke();
    g.setLineDash([]);
    const k = (r * 1.35) / 16;
    g.translate(x - 8 * k, y - 8 * k);
    g.scale(k, k);
    g.lineWidth = 1.2 / Math.max(k, 0.4);
    g.lineCap = g.lineJoin = "round";
    g.strokeStyle = known === "been" ? "#fff0cf" : INK;
    g.globalAlpha = known === "told" ? 0.6 : 1;
    g.stroke(iconOf(kind));
    g.restore();
  }
}

/** The country as an image, a pixel to a cell: stretched and smoothed when drawn, so its edges run like a wash. */
function landOf(c: Chart): HTMLCanvasElement {
  const canvas = el("canvas", { width: c.w, height: c.h });
  const g = canvas.getContext("2d")!;
  const img = g.createImageData(c.w, c.h);
  c.rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const ch = row[x]!;
      const rgb = COUNTRY[ch.toLowerCase()];
      if (!rgb) continue;
      const i = (y * c.w + x) * 4;
      img.data[i] = rgb[0];
      img.data[i + 1] = rgb[1];
      img.data[i + 2] = rgb[2];
      img.data[i + 3] = ch === ch.toLowerCase() ? 70 : 245;
    }
  });
  g.putImageData(img, 0, 0);
  return canvas;
}
