import type { AdminClock, AdminKnob, AdminTuning } from "@garden-of-eden/shared";
import { el, emptyP } from "../../dom";
import { api } from "../api";
import type { View } from "./types";

/**
 * Tuning (N95 step 2): every number a system plays by that lives in the world's database now, by area, with its default and range. Set one
 * and the world plays by it from the next moment (through the game's queue and the input journal); "Default" puts it back. Drawn once and
 * redrawn only when a knob changes, so a half-typed number isn't wiped by the poll.
 */
export class TuningView implements View {
  readonly el = el("section", { className: "view tuning" });
  private readonly head = el("div", { className: "panel" });
  private readonly body = el("div");
  private readonly said = el("p", { className: "muted" });
  private readonly filter = el("input", { type: "search", placeholder: "Find a knob (key or words)" });
  private lastKey = "";

  constructor() {
    this.head.append(
      el("h3", { textContent: "Tuning" }),
      el("p", { className: "muted", textContent: "The numbers the world plays by, kept in its database. A changed knob is marked; Default puts it back. Each change is journaled with its reason." }),
      this.filter,
      this.said,
    );
    this.filter.style.width = "24em";
    this.filter.addEventListener("input", () => this.applyFilter());
    this.el.append(this.head, this.body);
  }

  /** Hundreds of knobs (N95 step 8): areas fold, and the box shows only the knobs whose key or text has every word typed. */
  private applyFilter(): void {
    const words = this.filter.value.toLowerCase().split(/\s+/).filter(Boolean);
    for (const area of this.body.querySelectorAll<HTMLDetailsElement>("details")) {
      let shown = 0;
      for (const li of area.querySelectorAll<HTMLElement>("li")) {
        const hit = words.every((w) => (li.dataset.find ?? "").includes(w));
        li.hidden = !hit;
        if (hit) shown++;
      }
      area.hidden = shown === 0;
      if (words.length) area.open = true;
      else area.open = area.dataset.changed === "1";
    }
  }

  async refresh(_clock: AdminClock): Promise<void> {
    const t = await api.tuning().catch(() => null);
    if (!t) return;
    const key = JSON.stringify(t.knobs.map((k) => [k.key, k.value]));
    if (key === this.lastKey) return;
    this.lastKey = key;
    this.draw(t);
  }

  private draw(t: AdminTuning): void {
    this.body.replaceChildren();
    if (t.knobs.length === 0) {
      this.body.append(emptyP("No knobs yet."));
      return;
    }
    const areas = new Map<string, AdminKnob[]>();
    for (const k of t.knobs) areas.set(k.area, [...(areas.get(k.area) ?? []), k]);
    for (const [area, list] of areas) {
      const panel = el("details", { className: "panel" });
      const changed = list.filter((k) => k.changed).length;
      panel.dataset.changed = changed ? "1" : "";
      panel.append(el("summary", { textContent: `${area} (${list.length}${changed ? `, ${changed} changed` : ""})` }));
      const ul = el("ul", { className: "list" });
      for (const k of list) ul.append(this.row(k));
      panel.append(ul);
      this.body.append(panel);
    }
    this.applyFilter();
  }

  private row(k: AdminKnob): HTMLElement {
    const li = el("li");
    li.dataset.find = `${k.key} ${k.about}`.toLowerCase();
    const input = el("input", { type: "number", value: String(k.value), step: k.int ? "1" : "any", min: String(k.min), max: String(k.max) });
    input.style.width = "7em";
    const why = el("input", { type: "text", placeholder: "why" });
    why.style.width = "14em";
    const setBtn = el("button", { type: "button", textContent: "Set" });
    const back = el("button", { type: "button", textContent: "Default" });
    back.disabled = !k.changed;
    const send = async (value: number | null) => {
      setBtn.disabled = back.disabled = true;
      const r = await api.tune({ key: k.key, value, why: why.value }).catch((err: Error) => ({ ok: false, message: err.message }));
      this.said.textContent = r.message;
      this.lastKey = "";
      await this.refresh(_noClock);
    };
    setBtn.addEventListener("click", () => void send(Number(input.value)));
    back.addEventListener("click", () => void send(null));
    const headRow = el("div", { className: "list-head" });
    const name = el("span");
    name.append(el("code", { textContent: k.key }), " ", ...(k.changed ? [el("span", { className: "tag", textContent: "changed" })] : []));
    const controls = el("span");
    controls.append(input, " ", why, " ", setBtn, " ", back);
    headRow.append(name, controls);
    li.append(headRow, el("div", { className: "muted", textContent: `${k.about} Default ${k.def}; ${k.min} to ${k.max}${k.int ? ", whole numbers" : ""}.` }));
    return li;
  }
}

const _noClock: AdminClock = { day: 0, hour: 0, minute: 0, paused: false };
