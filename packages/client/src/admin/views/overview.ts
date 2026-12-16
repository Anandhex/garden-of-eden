import type { AdminClock, AdminOverview, AdminRealmYear, RealmView } from "@garden-of-eden/shared";
import { coins, el, emptyP } from "../../dom";
import { drawRealmMap, realmLegend } from "../../realmMap";
import { api } from "../api";
import { renderCard } from "../card";
import { forgetCrowds } from "../follow";
import { nav } from "../nav";
import { pins } from "../pins";
import type { View } from "./types";

/** The realm: the map with its packs and war fronts, the numbers, and the places in a table. */
export class OverviewView implements View {
  readonly el = el("section", { className: "view overview" });
  private data: AdminOverview | null = null;
  private selected: string | null = null;
  private lastKey = "";
  private markers: Array<{ x: number; y: number; label: string }> = [];
  private busy = false;
  /** The liveness heat layer (N92 A9), on or off. */
  private heat = false;
  /** N104 A6: the year of the realm's history shown on the map (an index into `history`), or null for now. */
  private year: number | null = null;

  constructor() {
    pins.onChange(() => void this.loadMarkers().then(() => this.draw()));
  }

  async refresh(clock: AdminClock): Promise<void> {
    if (this.busy) return;
    // The realm only changes when a day passes; the class counts fill in a few places a request.
    const key = `${clock.day}`;
    if (this.data && key === this.lastKey && this.data.classesPending === 0) return;
    this.busy = true;
    try {
      const next = await api.overview();
      if (this.lastKey !== key) forgetCrowds();
      this.lastKey = key;
      this.data = next;
      await this.loadMarkers();
      this.draw();
      // Class counts come a few places at a time: ask again soon rather than wait for the next poll.
      if (next.classesPending > 0) setTimeout(() => void this.refresh(clock), 300);
    } catch (err) {
      this.el.replaceChildren(emptyP(`Couldn't load the realm: ${(err as Error).message}`));
    } finally {
      this.busy = false;
    }
  }

  /** Pinned people who are on a journey are marked on the map where their journey has them. */
  private async loadMarkers(): Promise<void> {
    const people = new Set(pins.list().filter((p) => p.startsWith("town:")));
    if (people.size === 0) {
      this.markers = [];
      return;
    }
    try {
      const roads = await api.roads();
      this.markers = roads.journeys.flatMap((j) => j.party.filter((p) => people.has(p.ref)).map((p) => ({ x: j.x, y: j.y, label: `${p.name}: ${j.where}` })));
    } catch {
      this.markers = [];
    }
  }

  private draw(): void {
    const o = this.data;
    if (!o) return;
    this.el.replaceChildren();
    if (!o.realm) {
      this.el.append(emptyP("This world has no realm (REALM=off)."));
      return;
    }
    const history = o.history ?? [];
    const past = this.year !== null && history[this.year] ? history[this.year]! : null;
    const r = past ? pastRealm(o.realm, past) : o.realm;
    const left = el("div", { className: "col" });
    const pinnedPlaces = new Set(pins.list().filter((p) => p.startsWith("place:")).map((p) => p.slice(6)));
    // N104 A6: a time slider over the realm's years (borders, places founded and lost, wars and plagues as they were).
    if (history.length > 0) {
      const box = el("label", { className: "time-slider" });
      const range = el("input", { type: "range", min: "0", max: String(history.length), step: "1", value: String(this.year ?? history.length) });
      const words = past ? `Year ${past.year}: ${past.places.filter((p) => !p.lost && !p.fallen).length} places, ${past.places.reduce((n, p) => n + p.pop, 0).toLocaleString()} people, ${past.wars.length} wars, ${past.plagues.length} places sick, ${past.roads} roads` : `Now (day ${o.realm.day}); drag back through ${history.length} years`;
      range.addEventListener("input", () => {
        const v = Number(range.value);
        this.year = v >= history.length ? null : v;
        this.draw();
      });
      box.append(document.createTextNode("The realm over time "), range, el("span", { textContent: ` ${words}` }));
      left.append(box);
    }
    left.append(
      drawRealmMap(r, {
        selected: this.selected,
        layer: past ? { packs: [], fronts: [], caravans: [], missing: [] } : o.layer,
        pinned: pinnedPlaces,
        markers: past ? past.plagues.map((id) => r.settlements.find((x) => x.id === id)).filter((x): x is RealmView["settlements"][number] => !!x).map((x) => ({ x: x.x, y: x.y, label: `sickness in ${x.name}` })) : this.markers,
        heat: past ? false : this.heat,
        onPick: (id) => {
          this.selected = id;
          this.draw();
        },
      }),
      realmLegend(r, `◆ dungeon · red ring: war · amber: raided · dashed red: war front · dots: beast packs · squares: journeys on the road (${o.layer.caravans.length}) · triangles: armies in the field (${o.layer.armies?.length ?? 0})${o.layer.missing.length ? ` · not yet: ${o.layer.missing.join(", ")}` : ""}`),
    );

    // N92 A9: the heat layer, how many kinds of thing happened at each place lately, so dead corners stand out.
    const heatBox = el("label", { className: "heat-toggle" });
    const heatOn = el("input", { type: "checkbox", checked: this.heat });
    heatOn.addEventListener("change", () => {
      this.heat = heatOn.checked;
      this.draw();
    });
    const dead = (o.layer.heat ?? []).filter((h) => h.kinds === 0).length;
    heatBox.append(heatOn, document.createTextNode(` Liveness heat (blue: little happening, red: much)${o.layer.heat ? `; ${dead} dead corners` : ""}`));
    left.append(heatBox);

    const t = o.totals;
    const totals = el("div", { className: "totals" });
    for (const [label, value] of [
      ["Kingdoms", t.kingdoms],
      ["Settlements", t.settlements],
      ["People", t.population.toLocaleString()],
      ["Notables alive", t.figuresAlive],
      ["Notables dead", t.figuresDead],
      ["Factions", t.factions],
      ["Wars", t.wars],
      ["Treaties", t.treaties],
    ] as const) {
      const box = el("div", { className: "stat" });
      box.append(el("b", { textContent: String(value) }), el("span", { textContent: label }));
      totals.append(box);
    }
    left.append(totals);

    const right = el("div", { className: "col" });
    if (this.selected) {
      const box = el("div", { className: "place-card" });
      box.append(emptyP("Loading…"));
      right.append(box);
      void api.card(`place:${this.selected}`).then((c) => box.replaceChildren(renderCard(c, { nowHour: o.clock.hour }))).catch((err: Error) => box.replaceChildren(emptyP(err.message)));
    } else {
      right.append(emptyP("Click a place on the map for its card."));
    }
    // Wars, treaties and factions: a panel each, one row per item (what it is, then the detail in grey).
    const panel = (title: string, items: Array<[string, string, string?]>, none: string) => {
      const box = el("section", { className: "panel" });
      box.append(el("h3", { textContent: title }));
      if (items.length === 0) box.append(emptyP(none));
      const ul = el("ul", { className: "list" });
      for (const [head, detail, tag] of items) {
        const li = el("li");
        const top = el("div", { className: "list-head" });
        top.append(el("span", { textContent: head }));
        if (tag) top.append(el("span", { className: "tag", textContent: tag }));
        li.append(top, el("div", { className: "muted", textContent: detail }));
        ul.append(li);
      }
      if (items.length > 0) box.append(ul);
      right.append(box);
    };
    const wars = r.wars.filter((w) => w.end === null);
    panel("At war", wars.map((w) => [`${w.attackers.join(" & ")} against ${w.defenders.join(" & ")}`, `${w.cause}, from day ${w.start}: ${w.battles} battles, score ${w.score}`, "war"]), "Peace, for now.");
    panel(`Treaties in force (${r.treaties.length})`, r.treaties.slice(0, 10).map((x) => [`${x.a} and ${x.b}`, `${x.why}, until day ${x.until}`, x.kind.replace("_", " ")]), "None.");
    panel(`Factions (${r.factions.length})`, r.factions.map((f) => [f.name, `${f.size} members (${f.named} named, ${f.sworn} townsfolk), led by ${f.leader ?? "no one"}${f.parent ? `; split from ${f.parent}` : ""}`, f.kind]), "None.");

    const top = el("div", { className: "split" });
    top.append(left, right);
    const places = el("section", { className: "panel wide" });
    places.append(el("h3", { textContent: `Every place (${r.settlements.length})` }), el("div", { className: "table-wrap" }));
    places.lastElementChild!.append(this.table(o));
    this.el.append(top, places);
  }

  private table(o: AdminOverview): HTMLElement {
    const r = o.realm!;
    const table = el("table", { className: "grid" });
    const head = el("tr");
    for (const h of ["Place", "Kind", "Kingdom", "People", "By class", "Prosperity", "Food", "Coffers", "Head", "Now"]) head.append(el("th", { textContent: h }));
    table.append(head);
    const kingdom = (id: string | null) => r.kingdoms.find((k) => k.id === id)?.name ?? "free";
    for (const s of r.settlements.slice().sort((a, b) => b.population - a.population)) {
      const tr = el("tr", { className: s.id === this.selected ? "sel" : "" });
      const name = el("td");
      const b = el("button", { className: "link", textContent: s.name, type: "button" });
      b.addEventListener("click", () => nav.openCard(`place:${s.id}`));
      name.append(b);
      const classes = o.classes[s.id];
      tr.append(
        name,
        el("td", { textContent: `${s.abandoned ? "abandoned " : ""}${s.kind}` }),
        el("td", { textContent: kingdom(s.kingdom) }),
        el("td", { className: "num", textContent: s.population.toLocaleString() }),
        el("td", { className: "muted small", textContent: classes ? Object.entries(classes).map(([c, n]) => `${c} ${n}`).join(", ") : "…" }),
        el("td", { className: "num", textContent: String(s.prosperity) }),
        el("td", { className: "num", textContent: String(s.food) }),
        el("td", { className: "num nowrap", textContent: coins(s.treasury) }),
        el("td", { className: "nowrap", textContent: s.leader ?? "no one" }),
        el("td", { textContent: [s.atWar ? "at war" : "", s.raided ? "raided" : "", s.project ?? ""].filter(Boolean).join(", ") }),
      );
      table.append(tr);
    }
    if (o.classesPending > 0) table.append(el("caption", { className: "muted", textContent: `Counting people by class… ${o.classesPending} places to go.` }));
    return table;
  }
}

/** The realm map as it was in a year of its history (N104 A6): crowns, people, places lost or overrun, places not yet founded left out, the wars then. */
function pastRealm(now: RealmView, y: AdminRealmYear): RealmView {
  const at = new Map(y.places.map((p) => [p.id, p]));
  const warring = new Set(y.wars.flat());
  return {
    ...now,
    day: y.day,
    settlements: now.settlements
      .filter((s) => at.has(s.id))
      .map((s) => {
        const p = at.get(s.id)!;
        return { ...s, kingdom: p.k, population: p.pop, abandoned: !!p.lost || !!p.fallen, atWar: !!p.k && warring.has(p.k), raided: !!p.fallen, here: false };
      }),
    wars: y.wars.map(([a, b]) => ({ attackers: [`k:${a}`], defenders: [`k:${b}`], cause: "", start: y.day, score: 0, battles: 0, end: null, outcome: null })),
  };
}
