import type { AdminCard, AdminCauseNode, AdminChart, AdminEvent, AdminSection } from "@garden-of-eden/shared";
import { api } from "./api";
import { el } from "../dom";
import { nav } from "./nav";
import { pins } from "./pins";

/** Cards: a person or place as a list of sections (N17). */

const linkButton = (text: string, onClick: () => void, title?: string): HTMLButtonElement => {
  const b = el("button", { className: "link", textContent: text, type: "button" });
  if (title) b.title = title;
  b.addEventListener("click", onClick);
  return b;
};

function sectionEl(s: AdminSection): HTMLElement {
  const d = el("details", { className: "section" });
  d.open = !("unavailable" in s) && s.rows.length > 0;
  d.append(el("summary", { textContent: s.title }));
  if ("unavailable" in s) {
    // Why the section is empty (switched off, nothing here yet, no database): said as it is, not as a missing feature.
    d.append(el("p", { className: "empty", textContent: s.unavailable.charAt(0).toUpperCase() + s.unavailable.slice(1) }));
    return d;
  }
  if (s.rows.length === 0) {
    d.append(el("p", { className: "empty", textContent: "Nothing to show." }));
    return d;
  }
  const t = el("table", { className: "rows" });
  for (const [label, value, ref] of s.rows) {
    const tr = el("tr");
    tr.append(el("th", { textContent: label }));
    const td = el("td");
    if (ref) td.append(linkButton(value, () => nav.openCard(ref), ref));
    else td.append(valueEl(label, value));
    tr.append(td);
    t.append(tr);
  }
  d.append(t);
  return d;
}

/**
 * A row's value, drawn by what it is: a ladder ("a → [b] → c", the rung reached in brackets) as steps, a share ("35% toward …") with a small
 * meter in front, anything else as text.
 */
function valueEl(label: string, value: string): Node {
  if (label === "Ladder" && value.includes("→")) {
    const steps = el("div", { className: "ladder" });
    const parts = value.split("→").map((x) => x.trim());
    const at = parts.findIndex((x) => x.startsWith("["));
    parts.forEach((x, i) => steps.append(el("span", { className: i < at ? "step done" : i === at ? "step now" : "step", textContent: x.replace(/^\[|\]$/g, "") })));
    return steps;
  }
  const pct = /^(\d{1,3})%/.exec(value);
  if (pct) {
    const box = el("div", { className: "metered" });
    const bar = el("span", { className: `meter${label === "Frustration" ? " hot" : ""}` });
    const fill = el("i");
    fill.style.width = `${Math.min(100, Number(pct[1]))}%`;
    bar.append(fill);
    box.append(bar, el("span", { textContent: value }));
    return box;
  }
  return document.createTextNode(value);
}

/** A townsperson's day, hour by hour. */
function dayEl(card: AdminCard, nowHour: number): HTMLElement {
  const d = el("details", { className: "section" });
  d.open = true;
  d.append(el("summary", { textContent: `Their day, hour by hour (rolled on day ${card.rolledOn ?? "?"})` }));
  const t = el("table", { className: "day" });
  for (const h of card.day ?? []) {
    const tr = el("tr", { className: h.hour === nowHour ? "now" : "" });
    tr.append(el("th", { textContent: `${String(h.hour).padStart(2, "0")}:00` }), el("td", { textContent: h.doing }), el("td", { className: "muted", textContent: h.visible ? `out at ${h.x}, ${h.y}` : h.inside ? `in ${h.inside}` : "out of sight" }));
    t.append(tr);
  }
  d.append(t);
  return d;
}

export interface CardOptions {
  nowHour: number;
  /** Show the follow view for this card. */
  onFollow?: (card: AdminCard) => void;
  following?: boolean;
}

export function renderCard(card: AdminCard, o: CardOptions): HTMLElement {
  const root = el("article", { className: `card ${card.alive ? "" : "dead"}` });
  const head = el("header", { className: "card-head" });
  const title = el("div");
  title.append(el("h2", { textContent: card.name }), el("p", { className: "muted", textContent: `${card.subtitle}${card.alive ? "" : " (dead)"}` }));
  const actions = el("div", { className: "actions" });
  const pinBtn = el("button", { textContent: pins.has(card.ref) ? "Unpin" : "Pin", type: "button" });
  pinBtn.addEventListener("click", () => pins.toggle(card.ref));
  actions.append(pinBtn);
  if (card.follow) {
    const f = el("button", { textContent: o.following ? "Stop following" : "Follow on map", type: "button" });
    f.addEventListener("click", () => o.onFollow?.(card));
    actions.append(f);
  }
  actions.append(linkButton("Events about them", () => nav.eventsAbout(card.ref)));
  head.append(title, actions);
  root.append(head);
  root.append(el("p", { className: "doing", textContent: `${card.siteName ? `${card.siteName}: ` : ""}${card.doing}` }));
  if (card.day) root.append(dayEl(card, o.nowHour));
  for (const s of card.sections) root.append(sectionEl(s));
  if (card.charts?.length) {
    const box = el("div", { className: "charts" });
    for (const c of card.charts) box.append(chartEl(c));
    root.append(box);
  }
  return root;
}

const NS = "http://www.w3.org/2000/svg";
const svgEl = (tag: string, attrs: Record<string, string | number>): SVGElement => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e as SVGElement;
};
const CHART_COLOURS = ["#2a6fdb", "#d9822b", "#3a9b5c", "#b0413e"];

/** A small line chart (N92 A3): days along the bottom, each series on its own scale, with its lowest and highest written by it. */
function chartEl(c: AdminChart): HTMLElement {
  const W = 320;
  const H = 110;
  const pad = 6;
  const box = el("figure", { className: "chart" });
  box.append(el("figcaption", { textContent: `${c.title} (days ${c.x[0]}–${c.x.at(-1)})` }));
  const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: "img", "aria-label": c.title });
  svg.append(svgEl("rect", { x: 0, y: 0, width: W, height: H, fill: "none", stroke: "#ccc" }));
  const x0 = c.x[0]!;
  const span = Math.max(1, c.x.at(-1)! - x0);
  const legend: string[] = [];
  c.series.forEach((s, i) => {
    const lo = Math.min(...s.values);
    const hi = Math.max(...s.values);
    const range = Math.max(1, hi - lo);
    const pts = s.values.map((v, j) => `${pad + ((c.x[j]! - x0) / span) * (W - 2 * pad)},${H - pad - ((v - lo) / range) * (H - 2 * pad)}`).join(" ");
    svg.append(svgEl("polyline", { points: pts, fill: "none", stroke: CHART_COLOURS[i % CHART_COLOURS.length]!, "stroke-width": 1.5 }));
    legend.push(`${s.name} ${lo}–${hi} (now ${s.values.at(-1)})`);
  });
  box.append(svg as unknown as Node, el("p", { className: "muted small", textContent: legend.join(" · ") }));
  return box;
}

/** A cause tree (N92 A4) as nested lists: each step's day and words, what came before it (or after) indented under it. */
function treeEl(n: AdminCauseNode): HTMLElement {
  const li = el("li");
  li.append(el("span", { textContent: `${n.day !== null ? `day ${n.day}, ` : ""}${n.kind}: ${n.text}` }));
  if (n.children.length) {
    const ul = el("ul", { className: "cause-tree" });
    for (const c of n.children) ul.append(treeEl(c));
    li.append(ul);
  }
  return li;
}

/** Load and draw an event's cause tree into a box: back to what led to it, forward to what it set off. */
function causeTreeBox(ref: string): HTMLElement {
  const box = el("details", { className: "section" });
  box.append(el("summary", { textContent: "Why did this happen? (cause tree)" }));
  let loaded = false;
  box.addEventListener("toggle", () => {
    if (!box.open || loaded) return;
    loaded = true;
    const body = el("div");
    body.textContent = "Loading…";
    box.append(body);
    api
      .causeTree(ref)
      .then((t) => {
        const back = el("ul", { className: "cause-tree" });
        back.append(treeEl(t.back));
        const fwd = el("ul", { className: "cause-tree" });
        fwd.append(treeEl(t.forward));
        body.replaceChildren(el("h4", { textContent: "What led to it" }), back, el("h4", { textContent: "What it set off" }), fwd);
      })
      .catch((err: Error) => (body.textContent = err.message));
  });
  return box;
}

/** One event as a block: its text, why, people (links) and what caused it. */
export function renderEvent(e: AdminEvent, names: (ref: string) => string): HTMLElement {
  const root = el("article", { className: "card" });
  root.append(el("h2", { textContent: e.text }));
  const t = el("table", { className: "rows" });
  const row = (label: string, value: string | HTMLElement) => {
    const tr = el("tr");
    tr.append(el("th", { textContent: label }));
    const td = el("td");
    td.append(value);
    tr.append(td);
    t.append(tr);
  };
  row("When", `day ${e.day}${e.source === "game" ? `, ${String(e.hour).padStart(2, "0")}:00` : ""}`);
  row("Kind", `${e.kind} (${e.source}), importance ${e.importance}`);
  row("Why", e.why ?? "no reason recorded");
  if (e.site) row("Place", names(`place:${e.site}`));
  const people = el("span");
  e.people.forEach((p, i) => {
    if (i > 0) people.append(", ");
    people.append(linkButton(names(p), () => nav.openCard(p), p));
  });
  row("People", e.people.length ? people : "none recorded");
  row("Caused by", e.causedBy.length ? e.causedBy.join(", ") : "nothing recorded");
  row("Led to", e.ledTo?.length ? e.ledTo.join(", ") : "nothing yet");
  row("Player knows", e.playerKnows === undefined || e.playerKnows === null ? "not yet" : `since day ${e.playerKnows}`);
  row("Ref", e.ref);
  root.append(t);
  if (e.ref.startsWith("e:") || e.ref.startsWith("n:")) root.append(causeTreeBox(e.ref));
  return root;
}
