import type { AdminClock, AdminSteering } from "@garden-of-eden/shared";
import { el, emptyP } from "../../dom";
import { api } from "../api";
import { nav } from "../nav";
import type { View } from "./types";

/**
 * Steer: the master model's pushes and the admin's (game/master.ts, game/steer.ts). Who carries a whisper, a goal or a call now (with
 * Clear), the latest pushes with their reasons (the master's refused ones too), and a button to run the master's morning now.
 */
export class SteeringView implements View {
  readonly el = el("section", { className: "view steering" });
  private readonly status = el("p", { className: "muted" });
  private readonly people = el("div", { className: "panel" });
  private readonly log = el("div", { className: "panel" });
  private lastKey = "";

  constructor() {
    const head = el("div", { className: "panel" });
    const run = el("button", { type: "button", textContent: "Run the master now" });
    const said = el("span", { className: "muted small" });
    run.addEventListener("click", async () => {
      run.disabled = true;
      const r = await api.steer({ action: "master", who: "" }).catch((err: Error) => ({ ok: false, message: err.message }));
      run.disabled = false;
      said.textContent = ` ${r.message}`;
    });
    head.append(el("h3", { textContent: "The master" }), this.status, run, said);
    this.el.append(head, this.people, this.log);
  }

  async refresh(_clock: AdminClock): Promise<void> {
    const s = await api.steering().catch(() => null);
    if (!s) return;
    const key = JSON.stringify(s);
    if (key === this.lastKey) return;
    this.lastKey = key;
    this.draw(s);
  }

  private draw(s: AdminSteering): void {
    this.status.textContent = s.master.on
      ? `On: every morning the model picks up to ${s.master.pushes} people anywhere in the world and pushes them. Push anyone yourself from their card ("Steer them").`
      : "Off (MASTER=off). You can still push anyone from their card.";
    this.people.replaceChildren(el("h3", { textContent: "Carrying a push now" }));
    if (s.npcs.length === 0) this.people.append(emptyP("Nobody is being steered."));
    const ul = el("ul", { className: "list" });
    for (const p of s.npcs) {
      for (const n of p.notes) {
        const li = el("li");
        const headRow = el("div", { className: "list-head" });
        const who = el("button", { className: "link", type: "button", textContent: p.name });
        who.addEventListener("click", () => nav.openCard(p.ref));
        const clear = el("button", { type: "button", textContent: "Clear" });
        clear.addEventListener("click", async () => {
          clear.disabled = true;
          await api.steer({ action: "clear", who: p.id, id: n.id }).catch(() => null);
          this.lastKey = "";
          await this.refresh(_noClock);
        });
        const left = el("span");
        left.append(who, ` ${p.where ? `(${p.where}) ` : ""}`, el("span", { className: "tag", textContent: `${n.kind} · ${n.by}` }));
        headRow.append(left, clear);
        li.append(headRow, el("div", { className: "muted", textContent: `${n.text}${n.why ? ` (why: ${n.why})` : ""}. Until day ${n.until}${n.raised ? "; raised with the player" : ""}.` }));
        ul.append(li);
      }
    }
    this.people.append(ul);
    this.log.replaceChildren(el("h3", { textContent: "Latest pushes" }));
    if (s.log.length === 0) this.log.append(emptyP("No pushes yet."));
    const lu = el("ul", { className: "list" });
    for (const l of s.log) {
      const li = el("li");
      li.append(el("div", { className: "list-head", textContent: `Day ${l.day} · ${l.by}${l.ok ? "" : " · refused"}` }), el("div", { textContent: l.text }), el("div", { className: "muted", textContent: l.why }));
      for (const r of l.people) {
        const b = el("button", { className: "link small", type: "button", textContent: r.replace(/^[a-z]+:/, "") });
        b.addEventListener("click", () => nav.openCard(r));
        li.append(b, " ");
      }
      lu.append(li);
    }
    this.log.append(lu);
  }
}

const _noClock: AdminClock = { day: 0, hour: 0, minute: 0, paused: false };
