import type { AdminCatalog, AdminClock, AdminDef, AdminDefRequest } from "@garden-of-eden/shared";
import { el, emptyP } from "../../dom";
import { api } from "../api";
import type { View } from "./types";

/**
 * Catalog (N95 step 4): the kinds of things the world knows, kept in its database. First the kinds this world made or changed (the
 * director's new feelings and traits, with what caused them), then any type's kinds; one kind's entry and history; and the admin's own
 * hand: make a feeling or trait, change one, retire a made one, undo the last change. Every change passes the director's gate (shape,
 * effects, no clones) and is journaled. Redrawn only when something changed, so a half-written entry isn't wiped by the poll.
 */
export class CatalogView implements View {
  readonly el = el("section", { className: "view catalog" });
  private readonly head = el("div", { className: "panel" });
  private readonly own = el("div", { className: "panel" });
  private readonly browse = el("div", { className: "panel" });
  private readonly detail = el("div", { className: "panel" });
  private readonly said = el("p", { className: "muted" });
  private readonly typeSel = el("select");
  private readonly kindSel = el("select");
  private readonly entry = el("textarea");
  private readonly why = el("input", { type: "text", placeholder: "why" });
  private lastKey = "";
  private type = "emotions";
  private picked: { type: string; id: string } | null = null;

  constructor() {
    for (const k of ["emotion", "trait"]) this.kindSel.append(el("option", { value: k, textContent: k }));
    this.entry.rows = 12;
    this.entry.style.width = "100%";
    this.entry.style.fontFamily = "monospace";
    this.why.style.width = "20em";
    this.kindSel.addEventListener("change", () => (this.entry.value = TEMPLATES[this.kindSel.value as "emotion" | "trait"]));
    this.entry.value = TEMPLATES.emotion;
    this.typeSel.addEventListener("change", () => {
      this.type = this.typeSel.value;
      this.lastKey = "";
      void this.refresh(NO_CLOCK);
    });
    const make = el("button", { type: "button", textContent: "Make new" });
    const change = el("button", { type: "button", textContent: "Change" });
    make.addEventListener("click", () => void this.send({ action: "new", kind: this.kindSel.value as "emotion" | "trait", data: this.parsed(), why: this.why.value }));
    change.addEventListener("click", () => void this.send({ action: "edit", kind: this.kindSel.value as "emotion" | "trait", data: this.parsed(), why: this.why.value }));
    const form = el("div");
    form.append(el("h3", { textContent: "Make or change a feeling or trait" }), this.kindSel, " ", this.why, " ", make, " ", change, this.entry);
    this.head.append(
      el("h3", { textContent: "Catalog" }),
      el("p", { className: "muted", textContent: "Every kind of thing the world knows lives in its database. The director makes new feelings and traits from what happens; each passes a gate (a cause, the right shape, effects the game knows, no clones, a budget a season) and can be retired or undone here." }),
      this.said,
      form,
    );
    this.el.append(this.head, this.own, this.browse, this.detail);
  }

  private parsed(): unknown {
    try {
      return JSON.parse(this.entry.value);
    } catch {
      return null;
    }
  }

  private async send(req: AdminDefRequest): Promise<void> {
    const r = await api.def(req).catch((err: Error) => ({ ok: false, message: err.message }));
    this.said.textContent = r.message;
    this.lastKey = "";
    await this.refresh(NO_CLOCK);
  }

  async refresh(_clock: AdminClock): Promise<void> {
    const c = await api.catalog(this.type, this.picked?.type === this.type ? this.picked.id : undefined).catch(() => null);
    if (!c) return;
    const key = JSON.stringify([c.own.map((d) => [d.type, d.id, d.rev, d.status]), c.types, this.type, c.def?.def.rev, c.def?.def.id]);
    if (key === this.lastKey) return;
    this.lastKey = key;
    this.draw(c);
  }

  private draw(c: AdminCatalog): void {
    this.own.replaceChildren(el("h3", { textContent: "Made or changed in this world" }));
    this.own.append(el("p", { className: "muted", textContent: `The director's budget: ${c.budget.season} of ${c.budget.perSeason} new kinds this season (${c.budget.perKingdom} a kingdom); ${c.budget.alive} of at most ${c.budget.maxMade} made kinds alive.` }));
    if (c.own.length === 0) this.own.append(emptyP("Nothing yet: the world's catalog is the starting pack."));
    else {
      const ul = el("ul", { className: "list" });
      for (const d of c.own) ul.append(this.row(d));
      this.own.append(ul);
    }

    this.typeSel.replaceChildren(...c.types.map((t) => el("option", { value: t.type, textContent: `${t.type} (${t.count}${t.own ? `, ${t.own} own` : ""})`, selected: t.type === this.type })));
    this.browse.replaceChildren(el("h3", { textContent: "Every kind of a type" }), this.typeSel);
    const ul = el("ul", { className: "list" });
    for (const d of c.list ?? []) ul.append(this.row(d));
    this.browse.append(ul);

    this.detail.replaceChildren();
    if (c.def) {
      const d = c.def;
      this.detail.append(el("h3", { textContent: `${d.def.type}/${d.def.id}: ${d.def.name}` }));
      const pre = el("pre", { textContent: JSON.stringify(d.data, null, 2) });
      pre.style.whiteSpace = "pre-wrap";
      this.detail.append(pre);
      if (d.history.length === 0) this.detail.append(emptyP("As the starting pack has it: never changed."));
      else {
        const hl = el("ul", { className: "list" });
        for (const h of [...d.history].reverse()) hl.append(el("li", { textContent: `rev ${h.rev}, day ${h.day}, by ${h.by}: ${h.why}${h.status === "retired" ? " (retired)" : ""}` }));
        this.detail.append(el("h3", { textContent: "History, newest first" }), hl);
      }
    }
  }

  private row(d: AdminDef): HTMLElement {
    const li = el("li");
    const headRow = el("div", { className: "list-head" });
    const name = el("span");
    name.append(el("code", { textContent: `${d.type}/${d.id}` }), ` ${d.name} `, el("span", { className: "tag", textContent: d.origin }), ...(d.status !== "active" ? [" ", el("span", { className: "tag", textContent: d.status })] : []));
    const controls = el("span");
    const look = el("button", { type: "button", textContent: "Look" });
    look.addEventListener("click", () => {
      this.picked = { type: d.type, id: d.id };
      this.type = d.type;
      this.lastKey = "";
      void this.refresh(NO_CLOCK).then(() => this.loadEntry(d));
    });
    controls.append(look);
    if (d.type === "emotions" || d.type === "traits" || d.type === "weapons") {
      const retire = el("button", { type: "button", textContent: "Retire" });
      retire.disabled = d.status !== "active" || d.born === 0;
      retire.addEventListener("click", () => void this.send({ action: "retire", type: d.type, id: d.id, why: this.why.value }));
      const undo = el("button", { type: "button", textContent: "Undo last change" });
      undo.disabled = d.rev === 0;
      undo.addEventListener("click", () => void this.send({ action: "undo", type: d.type, id: d.id, why: this.why.value }));
      controls.append(" ", retire, " ", undo);
    }
    headRow.append(name, controls);
    const said = [d.born > 0 ? `made day ${d.born}` : "", d.parent ? `from ${d.parent}` : "", d.cause ? `because: ${d.cause}` : "", d.about].filter((x) => x);
    li.append(headRow, el("div", { className: "muted", textContent: said.join(" · ") }));
    return li;
  }

  /** Put a feeling's or trait's entry in the form, to change it. */
  private async loadEntry(d: AdminDef): Promise<void> {
    if (d.type !== "emotions" && d.type !== "traits") return;
    const c = await api.catalog(d.type, d.id).catch(() => null);
    if (!c?.def) return;
    this.kindSel.value = d.type === "emotions" ? "emotion" : "trait";
    this.entry.value = JSON.stringify(c.def.data, null, 2);
  }
}

const TEMPLATES = {
  emotion: JSON.stringify({ id: "new_feeling", name: "new feeling", valence: -1, fade: { base: 0.1, forgiveness: 0.2 }, mood: "sad", moodFrom: 0.4, how: "You feel something new", colour: "#808080", parts: {}, about: "What it is, in a line." }, null, 2),
  trait: JSON.stringify({ id: "new_trait", name: "new trait", core: false, low: "not at all", high: "very much", about: "What it is, in a line.", parts: {} }, null, 2),
};

const NO_CLOCK: AdminClock = { day: 0, hour: 0, minute: 0, paused: false };
