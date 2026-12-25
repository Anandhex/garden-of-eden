import { config } from "../../config.js";
import { realmNews } from "../realm/log.js";
import type { Realm } from "../realm/types.js";
import { seasonOf } from "../weather.js";
import { peekStatecraft } from "../statecraft/state.js";
import { byIdOrder, FARMING, type HuCtx } from "./ctx.js";
import { clamp, count, HU, huUnit, husbandryPart, nextId, note, peekHusbandry, type Planting } from "./state.js";

const WORD: Record<Planting["kind"], string> = { orchard: "an orchard", vineyard: "a vineyard", hedge: "a hedge" };

/** The plantings standing at a place (not burned), by id. */
export const plantingsAt = (realm: Realm, site: string): Planting[] =>
  Object.values(peekHusbandry(realm)?.plantings ?? {})
    .filter((p) => p.site === site && p.burned === undefined)
    .sort(byIdOrder);

/** How far a planting has grown toward bearing (0 new .. 1 bearing). */
export const grownShare = (p: Planting, day: number): number => clamp((day - p.planted) / Math.max(1, p.bears - p.planted));

/**
 * X12 orchards and long plantings (N102). A household with coin to spare and no debt plants young trees, vines or a hedge (coin out of its
 * purse): years before an orchard or vineyard bears, so it is a bet on the future. Once bearing, it adds to the stores in summer and autumn.
 * In war, when the enemy burns the place's fields (N101 W5) or raiders come, the trees may be burned too: a deep wound, remembered for life.
 * Shown: young trees growing in rows into an orchard over the years (their height by age), vines on stakes, a hedge line; black stumps.
 */
export function orchardsWeek(c: HuCtx): void {
  const { realm, s, day } = c;
  const st = husbandryPart(realm);
  const standing = plantingsAt(realm, s.id);
  // ---- Burned in war or a raid ----
  const scorched = (peekStatecraft(realm)?.places[s.id]?.scorched ?? 0) > day;
  const raided = s.lastRaided !== undefined && s.lastRaided < day && s.lastRaided >= day - 7;
  if (scorched || raided) {
    for (const p of standing) {
      if (huUnit(realm, "burn", p.id, day) >= 0.5) continue;
      p.burned = day;
      const owner = c.households.find((h) => h.key === p.hh);
      if (owner) c.evt("orchard-burned", owner.head.id, `burned:${p.id}`, `${scorched ? "The enemy" : "Raiders"} burned ${owner.head.name}'s ${p.kind} at ${s.name}, ${Math.round((day - p.planted) / config.daysPerYear)} years in the growing`, 4, { why: scorched ? "the war" : "a raid" });
      realmNews(realm, day, s.id, "war", `${scorched ? "The enemy" : "Raiders"} burned the ${p.kind === "vineyard" ? "vines" : "orchard"} of ${owner?.head.name ?? "a family"} at ${s.name}; years of work gone.`, 2, [s.name]);
      count(realm, "orchards-burned");
      note(realm, day, s.id, `${WORD[p.kind]} burned`);
    }
  }
  // ---- First fruit, and what the bearing trees give ----
  let fruit = 0;
  for (const p of plantingsAt(realm, s.id)) {
    if (p.kind === "hedge" || day < p.bears) continue;
    if (!p.bore) {
      p.bore = true;
      const owner = c.households.find((h) => h.key === p.hh);
      if (owner) c.evt("orchard-bore", owner.head.id, `bore:${p.id}`, `${p.kind === "vineyard" ? "The vines" : "The trees"} ${owner.head.name}'s family planted at ${s.name} years ago bore their first fruit`, 3);
      count(realm, "first-fruit");
    }
    const season = seasonOf(day);
    if (season === "summer" || season === "autumn") fruit += HU.fruit();
  }
  if (fruit > 0) s.food = clamp(s.food + Math.min(1, fruit), 0, 100);
  // ---- A household plants ----
  if (plantingsAt(realm, s.id).length >= 6 || huUnit(realm, "plant", s.id, day) >= HU.plant() * Math.max(1, c.households.length / 10)) return;
  const h = c.households
    .filter((x) => {
      const p = c.purseOf(x.key);
      return !!p && p.debt === 0 && p.coin >= HU.plantCost() * 4 && (x.rows.some((r) => FARMING.has(r.job)) || ["gentry", "noble", "clergy"].includes(x.head.cls));
    })
    .sort((a, b) => huUnit(realm, "planter", a.key, day) - huUnit(realm, "planter", b.key, day))[0];
  if (!h) return;
  const kind: Planting["kind"] = (s.terrain === "hills" || s.terrain === "valley" || s.terrain === "volcanic") && huUnit(realm, "vine", h.key, day) < 0.3 ? "vineyard" : huUnit(realm, "hedge", h.key, day) < 0.25 ? "hedge" : "orchard";
  c.purseOf(h.key)!.coin -= HU.plantCost();
  const p: Planting = { id: nextId(realm, "pt"), kind, site: s.id, hh: h.key, lot: h.lot, by: h.head.id, planted: day, bears: day + (kind === "hedge" ? 2 : HU.bearYears()) * config.daysPerYear };
  st.plantings[p.id] = p;
  c.evt("planted", h.head.id, `plant:${p.id}`, `${h.head.name} planted ${WORD[kind]} at ${s.name}; ${kind === "hedge" ? "it will be a good thick hedge in a couple of years" : `it will be ${HU.bearYears()} years before it bears, if it ever does`}`, 2, { why: "a bet on the years ahead" });
  count(realm, "planted");
  note(realm, day, s.id, `${h.head.name} planted ${WORD[kind]}`);
}
