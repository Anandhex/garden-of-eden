/**
 * The realm map as SVG: roads, dungeons and settlements coloured by kingdom. Shared by
 * the game's Realm tab (N13.9) and the admin page (N17), so both draw the same map.
 * The admin page adds a layer on top: packs, war fronts, journeys, armies and pinned places.
 */
import type { AdminMapLayer, RealmView } from "@garden-of-eden/shared";
import { el } from "./dom";
import "./realmMap.css";

const NS = "http://www.w3.org/2000/svg";

export const svg = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>): SVGElementTagNameMap[K] => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
};

export const RADIUS: Record<string, number> = { hamlet: 7, village: 10, town: 14, city: 18, capital: 22 };

export interface RealmMapOptions {
  /** The settlement to ring as "you are here" (the game's player). */
  here?: string | null;
  selected?: string | null;
  /** Called with a settlement id when one is clicked or entered. */
  onPick?: (id: string) => void;
  /** Admin extras drawn over the map. */
  layer?: AdminMapLayer;
  /** Settlements with a pinned card (admin). */
  pinned?: ReadonlySet<string>;
  /** Draw the liveness heat layer (N92 A9) when the layer has one. */
  heat?: boolean;
  /** People on the road to mark (admin: the pinned travellers, placed by their journey's formula), in map units. */
  markers?: Array<{ x: number; y: number; label: string }>;
}

export function drawRealmMap(r: RealmView, o: RealmMapOptions = {}): SVGSVGElement {
  const at = (id: string | null) => r.settlements.find((x) => x.id === id);
  const map = svg("svg", { viewBox: `0 0 ${r.size.w} ${r.size.h}`, class: "realm-map", role: "img", "aria-label": "Map of the realm" });
  const drawn = new Set<string>();
  for (const a of r.settlements) {
    for (const id of a.roads) {
      const b = at(id);
      const key = [a.id, id].sort().join("|");
      if (!b || drawn.has(key)) continue;
      drawn.add(key);
      map.append(svg("line", { x1: a.x, y1: a.y, x2: b.x, y2: b.y, class: a.liege === b.id || b.liege === a.id ? "road liege" : "road" }));
    }
  }
  // Liveness by place (N92 A9): a soft disc under each place, cold blue where little of any kind happened lately, warm where much did.
  if (o.heat) {
    const most = Math.max(1, ...(o.layer?.heat ?? []).map((h) => h.kinds));
    for (const h of o.layer?.heat ?? []) {
      const t = h.kinds / most;
      const c = svg("circle", { cx: h.x, cy: h.y, r: 26 + 22 * t, class: "heat", fill: `hsl(${Math.round(220 - 200 * t)}, 85%, 50%)`, "fill-opacity": 0.28 + 0.2 * t });
      const title = svg("title", {});
      title.textContent = `${at(h.site)?.name ?? h.site}: ${h.kinds} kinds of happening, ${h.events} all told, lately${h.kinds === 0 ? " (a dead corner)" : ""}`;
      c.append(title);
      map.append(c);
    }
  }
  // War fronts go under the places so the rings stay clear.
  for (const f of o.layer?.fronts ?? []) {
    const line = svg("line", { x1: f.from.x, y1: f.from.y, x2: f.to.x, y2: f.to.y, class: "front" });
    const t = svg("title", {});
    t.textContent = `${f.attackers} against ${f.defenders} (${f.cause}), score ${f.score}`;
    line.append(t);
    map.append(line);
  }
  for (const d of r.dungeons) {
    const g = svg("g", { class: `dungeon${d.cleared ? " cleared" : ""}` });
    g.append(svg("rect", { x: d.x - 8, y: d.y - 8, width: 16, height: 16, transform: `rotate(45 ${d.x} ${d.y})` }));
    const t = svg("title", {});
    t.textContent = `${d.name} (rank ${d.tier}, ${d.depth} levels, danger ${d.danger}${d.cleared ? ", cleared" : ""})`;
    g.append(t);
    map.append(g);
  }
  for (const x of r.settlements) {
    const k = r.kingdoms.find((k) => k.id === x.kingdom);
    const g = svg("g", { class: `place${x.id === o.here ? " here" : ""}${x.abandoned ? " abandoned" : ""}${x.id === o.selected ? " selected" : ""}${o.pinned?.has(x.id) ? " pinned" : ""}`, tabindex: 0 });
    if (x.atWar || x.raided) g.append(svg("circle", { cx: x.x, cy: x.y, r: (RADIUS[x.kind] ?? 6) + 5, class: x.atWar ? "war-ring" : "raid-ring" }));
    g.append(svg("circle", { cx: x.x, cy: x.y, r: RADIUS[x.kind] ?? 6, fill: k?.color ?? "#888" }));
    if (x.kind === "capital" || x.kind === "city" || x.kind === "town" || x.here || x.id === o.selected) {
      const label = svg("text", { x: x.x, y: x.y - (RADIUS[x.kind] ?? 6) - 4, "text-anchor": "middle" });
      // A place known for something (N104 B9) is labelled by it: "Oakmere of the Horses".
      label.textContent = x.byname ?? x.name;
      g.append(label);
    }
    const t = svg("title", {});
    t.textContent = x.known === "heard" ? `${x.byname ?? x.name} (heard of, never visited)` : `${x.byname ?? x.name}, ${x.kind} of ${k?.name ?? "no crown"}: ${x.population} people, prosperity ${x.prosperity}`;
    g.append(t);
    const pick = () => o.onPick?.(x.id);
    g.addEventListener("click", pick);
    g.addEventListener("keydown", (e) => (e as KeyboardEvent).key === "Enter" && pick());
    map.append(g);
  }
  // Packs: a small paw-coloured dot beside their settlement, sized by how many.
  (o.layer?.packs ?? []).forEach((p, i) => {
    const a = (i * 2.4) % (Math.PI * 2);
    const near = at(p.near);
    const rad = (near ? (RADIUS[near.kind] ?? 6) : 8) + 10;
    const g = svg("g", { class: "pack" });
    g.append(svg("circle", { cx: p.x + Math.cos(a) * rad, cy: p.y + Math.sin(a) * rad, r: 3 + Math.min(6, p.count / 3) }));
    const t = svg("title", {});
    t.textContent = `${p.count} ${p.species}s near ${near?.name ?? p.near}`;
    g.append(t);
    map.append(g);
  });
  // Journeys on the road (N26): a small square for each, sized by its party.
  for (const c of o.layer?.caravans ?? []) {
    const n = Math.min(6, 2 + (c.size ?? 1) / 3);
    const g = svg("g", { class: `journey ${c.kind ?? ""}` });
    g.append(svg("rect", { x: c.x - n / 2, y: c.y - n / 2, width: n, height: n }));
    const t = svg("title", {});
    t.textContent = `${c.kind ?? "a journey"}${c.size ? ` of ${c.size}` : ""}: ${c.from} to ${c.to}`;
    g.append(t);
    map.append(g);
  }
  // Armies in the field (N55): a banner triangle at the camp, with a dashed line to where it marches.
  for (const a of o.layer?.armies ?? []) {
    const g = svg("g", { class: `army${a.siege ? " siege" : ""}` });
    if (a.target) g.append(svg("line", { x1: a.x, y1: a.y, x2: a.target.x, y2: a.target.y, class: "army-march" }));
    g.append(svg("polygon", { points: `${a.x},${a.y - 9} ${a.x - 7},${a.y + 5} ${a.x + 7},${a.y + 5}` }));
    const t = svg("title", {});
    t.textContent = `Army: ${a.name}`;
    g.append(t);
    map.append(g);
  }
  for (const m of o.markers ?? []) {
    const g = svg("g", { class: "traveller" });
    g.append(svg("circle", { cx: m.x, cy: m.y, r: 6 }));
    const label = svg("text", { x: m.x, y: m.y - 10, "text-anchor": "middle" });
    label.textContent = m.label;
    g.append(label);
    const t = svg("title", {});
    t.textContent = m.label;
    g.append(t);
    map.append(g);
  }
  return map;
}

/** Kingdom chips and a key to the symbols. */
export function realmLegend(r: RealmView, extra = "◆ dungeon · red ring: war · amber: raided"): HTMLElement {
  const legend = el("div", { className: "realm-legend" });
  for (const k of r.kingdoms) {
    const chip = el("span", { className: "chip", textContent: `${k.name}${k.ruler ? ` · ${k.ruler}` : ""}` });
    chip.style.borderColor = k.color;
    legend.append(chip);
  }
  legend.append(el("span", { className: "key", textContent: extra }));
  return legend;
}
