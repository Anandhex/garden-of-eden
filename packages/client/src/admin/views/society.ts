import type { AdminClock } from "@garden-of-eden/shared";
import { el, emptyP } from "../../dom";
import { api } from "../api";
import { renderCard } from "../card";
import type { View } from "./types";

/**
 * Society (N70): the realm's Stages 4–5 state, as the server's `society` card: open feuds, cases and plots, omens and readings, armies
 * with their levies, and each war's roll of the fallen by battle. Drawn like any card; everything in it comes from the server. The same view
 * draws N92's realm cards: `alarms` (the stuck alarms and the bounds card) and `years` (each kingdom's year in review).
 */
export class SocietyView implements View {
  readonly el: HTMLElement;
  private busy = false;
  private lastDay = -1;

  /** The card to draw: `society` (N70), or `stories` (N20: stories, liveness and the drama manager), drawn the same way. */
  constructor(private readonly ref: "society" | "stories" | "alarms" | "years" = "society") {
    this.el = el("section", { className: `view ${ref}` });
  }

  async refresh(clock: AdminClock): Promise<void> {
    if (this.busy || (clock.day === this.lastDay && this.el.childElementCount > 0)) return;
    this.busy = true;
    try {
      const card = await api.card(this.ref);
      this.lastDay = clock.day;
      this.el.replaceChildren(card ? renderCard(card, { nowHour: clock.hour }) : emptyP("No realm in this world."));
    } finally {
      this.busy = false;
    }
  }
}
