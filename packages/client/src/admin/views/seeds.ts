import type { AdminClock, AdminSeeds, AdminSeedYear } from "@garden-of-eden/shared";
import { el, emptyP } from "../../dom";
import { svg } from "../../realmMap";
import { api } from "../api";
import type { View } from "./types";

/** The numbers charted, one small chart each. */
const METRICS: Array<[keyof AdminSeedYear, string]> = [
  ["population", "People"],
  ["food", "Food (mean)"],
  ["prosperity", "Prosperity (mean)"],
  ["wars", "Wars"],
  ["factions", "Factions"],
  ["abandoned", "Places given up"],
  ["fallen", "Places overrun"],
  ["starving", "Places starving"],
  ["coin", "Coin in the realm"],
  ["journeys", "Journeys on the road"],
];
const COLOURS = ["#c0392b", "#2980b9", "#27ae60", "#8e44ad", "#d35400", "#16a085", "#7f8c8d", "#f1c40f", "#2c3e50", "#e84393"];

/**
 * N104 A7, seeds side by side: the yearly numbers of the last `npm run sim:years` as small line charts, one line a seed, so a balance
 * change shows its effect at a glance. Read from saves/balance-report.json by the server; nothing is run.
 */
export class SeedsView implements View {
  readonly el = el("section", { className: "view seeds" });
  private loaded = false;

  async refresh(_clock: AdminClock): Promise<void> {
    if (this.loaded) return;
    try {
      this.draw(await api.seeds());
      this.loaded = true;
    } catch (err) {
      this.el.replaceChildren(emptyP(`Couldn't load the seeds: ${(err as Error).message}`));
    }
  }

  private draw(d: AdminSeeds): void {
    this.el.replaceChildren();
    if (!d.file || d.seeds.length === 0) {
      this.el.append(emptyP("No sim:years report yet: run `npm run sim:years` (SEEDS=1..5 YEARS=10) and reload."));
      return;
    }
    const reload = el("button", { type: "button", textContent: "Reload" });
    reload.addEventListener("click", () => {
      this.loaded = false;
      void this.refresh({} as AdminClock);
    });
    this.el.append(el("p", { className: "muted", textContent: `${d.seeds.length} seeds × ${d.years} years (live: ${d.live}), from ${d.file}. ` }), reload);
    const legend = el("p");
    d.seeds.forEach((s, i) => {
      const sp = el("span", { textContent: `■ seed ${s.seed}${s.failed.length ? ` (failed: ${s.failed.join(", ")})` : ""}   ` });
      sp.style.color = COLOURS[i % COLOURS.length]!;
      legend.append(sp);
    });
    this.el.append(legend);
    const grid = el("div", { className: "seed-charts" });
    grid.style.cssText = "display:flex;flex-wrap:wrap;gap:12px";
    for (const [key, label] of METRICS) grid.append(chart(d, key, label));
    this.el.append(grid);
  }
}

function chart(d: AdminSeeds, key: keyof AdminSeedYear, label: string): HTMLElement {
  const W = 260;
  const H = 120;
  const P = 24;
  const box = el("div", { className: "panel" });
  box.append(el("h3", { textContent: label }));
  const all = d.seeds.flatMap((s) => s.yearly.map((y) => ({ day: y.day, v: y[key] })));
  const maxDay = Math.max(1, ...all.map((p) => p.day));
  const minDay = Math.min(...all.map((p) => p.day));
  const maxV = Math.max(1, ...all.map((p) => p.v));
  const minV = Math.min(0, ...all.map((p) => p.v));
  const x = (day: number) => P + ((day - minDay) / Math.max(1, maxDay - minDay)) * (W - P - 6);
  const y = (v: number) => H - P + 6 - ((v - minV) / Math.max(1, maxV - minV)) * (H - P - 6);
  const s = svg("svg", { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: "img", "aria-label": label });
  s.append(svg("line", { x1: P, y1: H - P + 6, x2: W, y2: H - P + 6, stroke: "#999" }), svg("line", { x1: P, y1: 0, x2: P, y2: H - P + 6, stroke: "#999" }));
  const top = svg("text", { x: 2, y: 10, "font-size": 9, fill: "#666" });
  top.textContent = String(Math.round(maxV));
  const bottom = svg("text", { x: 2, y: H - P + 6, "font-size": 9, fill: "#666" });
  bottom.textContent = String(Math.round(minV));
  s.append(top, bottom);
  d.seeds.forEach((seed, i) => {
    if (seed.yearly.length === 0) return;
    const pts = seed.yearly.map((p) => `${x(p.day).toFixed(1)},${y(p[key]).toFixed(1)}`).join(" ");
    s.append(svg("polyline", { points: pts, fill: "none", stroke: COLOURS[i % COLOURS.length]!, "stroke-width": 1.5 }));
    if (seed.yearly.length === 1) s.append(svg("circle", { cx: x(seed.yearly[0]!.day), cy: y(seed.yearly[0]![key]), r: 3, fill: COLOURS[i % COLOURS.length]! }));
  });
  box.append(s);
  return box;
}
