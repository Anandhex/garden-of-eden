import { outbreakAt } from "../epidemic/model.js";
import type { PersonRow } from "../../store/peopleStore.js";
import { addRowRenown } from "../office/repute.js";
import type { Realm } from "../realm/types.js";
import { byIdOrder, hhOf, neighbours, type LeCtx } from "./ctx.js";
import { count, LEARN, leUnit, note, peekLearning, type HealMethod } from "./state.js";

export const HEALING_JOBS: ReadonlySet<string> = new Set(["healer", "herbalist", "physician", "nurse", "barber", "priest", "wisewoman"]);

/** A healer's method (K8), the same every time: their trade's, else by their hand; an unskilled one may be a quack. */
export function methodOf(realm: Realm, r: Pick<PersonRow, "id" | "job" | "skill">): HealMethod {
  if ((r.skill ?? 0) <= 1 && leUnit(realm, "quack", r.id) < 0.4) return "quackery";
  if (r.job === "herbalist" || r.job === "wisewoman") return "herbs";
  if (r.job === "priest") return "prayer";
  if (r.job === "physician" || r.job === "barber") return "surgery";
  const u = leUnit(realm, "method", r.id);
  return u < 0.5 ? "herbs" : u < 0.75 ? "prayer" : "surgery";
}

/** How much good a healer does, 0..1: skill, method (herbs and surgery above prayer, quackery none), and a new medicine known (K3). */
export function careOf(method: HealMethod, skill: number, medicine: boolean): number {
  if (method === "quackery") return 0;
  return Math.min(1, (skill / 5) * (method === "prayer" ? 0.6 : 1) + (medicine ? 0.2 : 0));
}

/**
 * K8 healing knowledge (N103). Healers differ in skill and method: herbs, prayer, surgery or quackery. The best healer of a place nurses its
 * sick when a sickness is there (N61's `nursed`: fewer die; herbs more than prayer) if no guild has already; a good one's name draws the
 * sick from the neighbouring places, where the healers are worse (a queue at the door), and grows their renown; patients pay a fee (purse to
 * purse). A quack does no good, takes the fee, and now and then lays a patient low (never kills: the N22 bound). A new medicine (K3) makes
 * every healer of the place better. Shown: a healer's house with a sign and a queue, and herb beds by it.
 */
export function healersWeek(c: LeCtx): void {
  const { realm, s, day, pl } = c;
  const medicine = !!pl.ways.medicine;
  const healers = c.adults
    .filter((r) => HEALING_JOBS.has(r.job))
    .map((r) => ({ r, method: methodOf(realm, r), care: careOf(methodOf(realm, r), r.skill ?? 0, medicine) }))
    .sort((a, b) => b.care - a.care || byIdOrder(a.r, b.r));
  const best = healers.find((h) => h.method !== "quackery") ?? healers[0];
  if (!best) {
    delete pl.healer;
    pl.queue = 0;
    return;
  }
  pl.healer = { id: best.r.id, name: best.r.name, method: best.method, skill: best.r.skill ?? 0 };
  // ---- Sought from far: neighbours whose best healer is worse send their sick ----
  const worse = neighbours(realm, s).filter((n) => {
    const h = peekLearning(realm)?.places[n.id]?.healer;
    return !h || careOf(h.method, h.skill, !!peekLearning(realm)?.places[n.id]?.ways.medicine) < best.care - 0.2;
  }).length;
  const o = outbreakAt(realm, s.id);
  pl.queue = Math.min(8, Math.round((best.care >= 0.5 ? worse * LEARN.far() : 0) + (o ? 3 : 0)));
  if (best.care >= 0.6 && pl.queue >= 3 && leUnit(realm, "famed", best.r.id, day) < 0.1) {
    addRowRenown(realm, c.store, best.r.id, 1);
    count(realm, "healers-sought");
    c.evt("healer-sought", best.r.id, `sought:${best.r.id}:${day}`, `The sick come from all round to ${best.r.name} of ${s.name}, whose ${best.method} cure where others fail`, 2);
  }
  // ---- A sickness here: the best healer nurses it, if no guild has ----
  if (o && o.since < day && best.care >= 0.3 && !(o.nursed && o.nursed.until >= day)) {
    o.nursed = { until: day + 6, herbs: best.method === "herbs" || medicine, by: best.r.id };
    count(realm, "outbreaks-nursed");
    note(realm, day, s.id, `${best.r.name} nursed the sick (${best.method})`);
  }
  // ---- Fees: a patient or two pays the best healer (purse to purse) ----
  const hp = hhOf(best.r) ? c.purseOf(hhOf(best.r)!) : undefined;
  if (hp && pl.queue > 0) {
    const patient = c.households.filter((h) => h.key !== hhOf(best.r) && (c.purseOf(h.key)?.coin ?? 0) >= LEARN.fee() * 4).sort((a, b) => leUnit(realm, "patient", a.key, day) - leUnit(realm, "patient", b.key, day))[0];
    if (patient) {
      c.purseOf(patient.key)!.coin -= LEARN.fee();
      hp.coin += LEARN.fee();
    }
  }
  // ---- A quack harms a patient (laid low, never killed) ----
  const quack = healers.find((h) => h.method === "quackery");
  if (quack && leUnit(realm, "harm", s.id, day) < LEARN.quack()) {
    const victim = c.adults.filter((r) => r.id !== quack.r.id).sort((a, b) => leUnit(realm, "victim", a.id, day) - leUnit(realm, "victim", b.id, day))[0];
    if (victim) {
      pl.harmed = day;
      const vp = hhOf(victim) ? c.purseOf(hhOf(victim)!) : undefined;
      const qp = hhOf(quack.r) ? c.purseOf(hhOf(quack.r)!) : undefined;
      if (vp && qp && vp !== qp && vp.coin >= LEARN.fee()) {
        vp.coin -= LEARN.fee();
        qp.coin += LEARN.fee();
      }
      c.evt("quack-harm", quack.r.id, `quack:${s.id}:${day}`, `${quack.r.name}'s cure left ${victim.name} sicker than before, and ${LEARN.fee()} copper the poorer`, 2, { target: victim.id, why: "a quack's remedy" });
      count(realm, "quack-harms");
    }
  }
}
