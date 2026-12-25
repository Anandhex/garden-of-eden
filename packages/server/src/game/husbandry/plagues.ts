import { realmNews } from "../realm/log.js";
import type { Realm } from "../realm/types.js";
import { seasonOf, weatherAtSite } from "../weather.js";
import { outbreakAt } from "../epidemic/model.js";
import { FARMING, someone, type HuCtx } from "./ctx.js";
import { animalsAt } from "./animals.js";
import { loseCattle, syncHerd } from "./herd.js";
import { clamp, count, HU, huUnit, note, peekHusbandry, type PestKind } from "./state.js";

const WORDS: Record<PestKind, { start: string; news: string; event: "murrain" | "granary-rats" | "crop-blight" }> = {
  murrain: { start: "A murrain is among the cattle", news: "A murrain has broken out among the cattle at", event: "murrain" },
  rats: { start: "Rats have got into the granary", news: "Rats are eating the granary at", event: "granary-rats" },
  blight: { start: "Blight is in the standing crop", news: "Blight has taken the crop at", event: "crop-blight" },
  locusts: { start: "Locusts came down on the fields", news: "Locusts have come down on the fields of", event: "crop-blight" },
};

/** Open warm country where locusts swarm. */
const LOCUST_LANDS: ReadonlySet<string> = new Set(["plains", "valley", "desert", "steppe", "badlands"]);

/** The cattle a place keeps, by its farming households (two head a farming household, a few for a hamlet). */
export const cattleFor = (c: HuCtx): number => Math.max(2, c.households.filter((h) => h.rows.some((r) => FARMING.has(r.job))).length * 2);

/**
 * X1 animal plagues and pests (N102). A murrain kills a place's cattle; rats eat a full granary (a household's cat keeps them down); blight
 * after wet weeks, or now and then locusts, take a standing crop. Each runs some weeks, and spreads like an N61 outbreak: the realm's week
 * carries it along a road to a neighbour (`caught`), which takes it up on its own week. Stores lost bring the famine line nearer (N30's
 * relief and N81's pleas follow from the stores, as for any hunger). Shown: dead cattle in the fields and a fire of burning carcasses, rats
 * at the granary, a blighted crop's brown.
 */
export function plaguesWeek(c: HuCtx): void {
  const { realm, s, day, pl } = c;
  const want = cattleFor(c);
  if (pl.cattle < 0) pl.cattle = want;
  else if (!pl.pest || pl.pest.kind !== "murrain") pl.cattle = Math.min(want, pl.cattle + 1);
  syncHerd(c);
  if (pl.pest && pl.pest.until <= day) {
    note(realm, day, s.id, `the ${pl.pest.kind} is over`);
    delete pl.pest;
  }
  if (!pl.pest) {
    const season = seasonOf(day);
    const wet = [1, 2, 3, 4, 5, 6, 7].filter((k) => ["rain", "storm"].includes(weatherAtSite(realm, s.id, day - k))).length;
    const cats = animalsAt(realm, s.id).filter((a) => a.kind === "cat").length;
    let kind: PestKind | undefined;
    const crop = (k: PestKind) => k === "blight" || k === "locusts";
    if (pl.caught && pl.caught.day < day && (!crop(pl.caught.kind) || season === "summer" || season === "autumn")) kind = pl.caught.kind;
    else if (huUnit(realm, "murrain", s.id, day) < HU.murrain()) kind = "murrain";
    else if (s.food > 60 && huUnit(realm, "rats", s.id, day) < HU.rats() * (cats > 0 ? 0.3 : 1)) kind = "rats";
    else if ((season === "summer" || season === "autumn") && huUnit(realm, "blight", s.id, day) < HU.blight() * (wet >= 4 ? 3 : 1)) kind = huUnit(realm, "locust", s.id, day) < 0.2 && LOCUST_LANDS.has(s.terrain) ? "locusts" : "blight";
    const from = pl.caught?.from;
    delete pl.caught;
    if (!kind) return;
    pl.pest = { kind, since: day, until: day + HU.pestWeeks() * 7, dead: 0, ...(from ? { from } : {}) };
    const w = WORDS[kind];
    const who = someone(c, kind === "murrain" ? ["herder", "farmer"] : ["farmer", "farmhand"], kind);
    const fromName = from ? realm.settlements[from]?.name : undefined;
    if (who) c.evt(w.event, who.id, `${kind}:${s.id}:${day}`, `${w.start} at ${s.name}${fromName ? `, come along the road from ${fromName}` : ""}`, kind === "locusts" ? 4 : 3, { why: fromName ? `caught from ${fromName}` : "the season" });
    realmNews(realm, day, s.id, "pest", `${w.news} ${s.name}${fromName ? `, carried from ${fromName}` : ""}.`, kind === "locusts" ? 3 : 2, [s.name]);
    count(realm, kind);
    note(realm, day, s.id, `${kind} began${fromName ? ` (from ${fromName})` : ""}`);
  }
  const p = pl.pest;
  if (!p) return;
  if (p.kind === "murrain") {
    const dead = Math.min(pl.cattle, Math.max(1, Math.round(pl.cattle * 0.2)));
    loseCattle(realm, s.id, dead, day, "the murrain");
    p.dead += dead;
    s.food = clamp(s.food - HU.pestFood() * 0.5, 0, 100);
    // The oxen of the place sicken too: one may die (the household's disaster, told by X2).
    for (const a of animalsAt(realm, s.id).filter((x) => x.kind === "ox")) {
      if (huUnit(realm, "murrain-ox", a.id, day) < 0.1) {
        a.died = day;
        a.how = "the murrain";
        break;
      }
    }
    count(realm, "cattle-dead", dead);
  } else {
    const loss = HU.pestFood() * (p.kind === "locusts" ? 2 : 1);
    s.food = clamp(s.food - Math.min(3, loss), 0, 100);
  }
}

/**
 * X1, the realm's week: a plague or pest at a place goes along its roads to a neighbour now and then (`caught`, taken up on that place's
 * own week; a place under N61 quarantine or with its gates shut is passed by). Reads only this phase's state from before today.
 */
export function plaguesRealmWeek(realm: Realm, day: number): void {
  const st = peekHusbandry(realm);
  if (!st) return;
  for (const [site, pl] of Object.entries(st.places).sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    if (!pl.pest || pl.pest.since >= day || pl.pest.kind === "rats") continue;
    const s = realm.settlements[site];
    if (!s) continue;
    for (const to of [...s.roads].sort()) {
      const t = realm.settlements[to];
      if (!t || t.abandoned || t.fallen || t.way) continue;
      const tp = st.places[to];
      if (!tp || tp.pest || tp.caught) continue;
      if (outbreakAt(realm, to)?.quarantine) continue;
      if (huUnit(realm, "spread", site, to, day) >= HU.spread()) continue;
      tp.caught = { kind: pl.pest.kind, day, from: site };
    }
  }
}
