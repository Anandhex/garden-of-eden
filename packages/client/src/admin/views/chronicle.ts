import type { AdminCard, AdminClock } from "@garden-of-eden/shared";
import { el, emptyP } from "../../dom";
import { api } from "../api";
import { renderCard } from "../card";
import { pins } from "../pins";
import type { View } from "./types";

/**
 * The chronicle (N92 A1): each day's notable happenings across the realm, a line each, with filters by kingdom, place and kind and how many
 * days back. Drawn as the server's card; the filters come with it.
 */
export class ChronicleView implements View {
  readonly el = el("section", { className: "view chronicle" });
  private readonly bar = el("div", { className: "filters" });
  private readonly body = el("div");
  private readonly kingdom = el("select");
  private readonly place = el("select");
  private readonly kind = el("select");
  private readonly days = el("select");
  private lastKey = "";
  private busy = false;

  constructor() {
    for (const n of [7, 14, 48]) this.days.append(el("option", { value: String(n), textContent: `last ${n} days` }));
    for (const s of [this.kingdom, this.place, this.kind, this.days]) s.addEventListener("change", () => void this.load());
    this.bar.append(this.kingdom, this.place, this.kind, this.days);
    this.el.append(this.bar, this.body);
  }

  private fill(select: HTMLSelectElement, all: string, items: Array<[string, string]>): void {
    const keep = select.value;
    select.replaceChildren(el("option", { value: "", textContent: all }), ...items.map(([v, t]) => el("option", { value: v, textContent: t })));
    select.value = items.some(([v]) => v === keep) ? keep : "";
  }

  private async load(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      const card: AdminCard = await api.chronicle({ kingdom: this.kingdom.value, site: this.place.value, kind: this.kind.value, days: Number(this.days.value || 7) });
      if (card.filters) {
        this.fill(this.kingdom, "every kingdom", card.filters.kingdoms);
        this.fill(this.place, "every place", card.filters.places);
        this.fill(this.kind, "every kind", card.filters.kinds.map((k) => [k, k]));
      }
      this.body.replaceChildren(renderCard(card, { nowHour: 0 }));
    } catch (err) {
      this.body.replaceChildren(emptyP(`Couldn't load the chronicle: ${(err as Error).message}`));
    } finally {
      this.busy = false;
    }
  }

  async refresh(clock: AdminClock): Promise<void> {
    if (`${clock.day}` === this.lastKey && this.body.childElementCount > 0) return;
    this.lastKey = `${clock.day}`;
    await this.load();
  }
}

/** Followed (N92 A8): every happening about the pinned people (with their nearest family) and places, in one feed. */
export class FollowedView implements View {
  readonly el = el("section", { className: "view followed" });
  private lastKey = "";
  private busy = false;

  constructor() {
    pins.onChange(() => (this.lastKey = ""));
  }

  async refresh(clock: AdminClock): Promise<void> {
    const refs = pins.list().filter((r) => /^(town|figure|place):/.test(r));
    const key = `${clock.day}|${refs.join(",")}`;
    if (this.busy || key === this.lastKey) return;
    this.busy = true;
    try {
      const card = await api.followed(refs);
      this.lastKey = key;
      this.el.replaceChildren(renderCard(card, { nowHour: clock.hour }));
    } catch (err) {
      this.el.replaceChildren(emptyP(`Couldn't load the feed: ${(err as Error).message}`));
    } finally {
      this.busy = false;
    }
  }
}
