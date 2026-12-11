import type { PersonRow } from "../../store/peopleStore.js";
import { config } from "../../config.js";
import { addGrievance } from "../chatter/grievance.js";
import { adjustRel } from "../chatter/rel.js";
import type { WorldStore } from "../db.js";
import { recordLifeEvent } from "../people/events.js";
import { fullTraitsOf } from "../people/drift.js";
import { isGrown } from "../people/rules.js";
import { speciesOf } from "../../world/species.js";
import type { Realm } from "../realm/types.js";
import { hateOn } from "../chatter/grievance.js";
import { kinInOrder, willOf } from "../kin/estate.js";
import { ageOf, count, isElder, LIFE, lifeUnit, note, placeLife } from "./state.js";

/**
 * Care of the old (F10), retirement and handing on (F11) and wills written (F2), N93: a place's week.
 *
 * - An old person left alone (no spouse) goes to live in a grown child's house in the place; one with no child here and no means is one
 *   of the place's poor (E16: the almshouse, or begging).
 * - A village or hamlet keeps a greybeards' council: its five eldest who still have their wits (not past the elder age by twenty years).
 * - A master with a shop who is past the elder age hands it to a grown child of the trade, or else an apprentice, while still alive (about a
 *   third a year), sits by and watches, and a hot-tempered old master quarrels with the young one about how it is run.
 * - An old person with two or more grown children writes a will by favour, grudges and who stayed: a child who left the place, or one they
 *   hold a grudge against, is passed over (the reading is in site.ts, at the death).
 */

const weekChance = (yearly: number): number => 1 - (1 - yearly) ** (7 / config.daysPerYear);

export function eldersWeek(realm: Realm, store: WorldStore, site: string, rows: readonly PersonRow[], day: number): void {
  const pl = placeLife(realm, site);
  const s = realm.settlements[site];
  const byId = new Map(rows.map((r) => [r.id, r]));
  const old = rows.filter((r) => isElder(r, day));
  pl.poor = pl.poor.filter((p) => byId.has(p.id) && !p.why.startsWith("old"));
  for (const r of old) {
    // ---- F10 living with a child ----
    if (!r.spouse) {
      const kids = store.people.childrenOf(r.id).filter((c) => byId.has(c.id) && isGrown(c.species, ageOf(c, day)));
      const keeper = kids.find((c) => c.home === r.home) ?? kids.sort((a, b) => a.born_day - b.born_day || (a.id < b.id ? -1 : 1))[0];
      if (keeper && keeper.home !== r.home && keeper.home !== null) {
        store.people.update(r.id, { home: keeper.home });
        recordLifeEvent(realm, store, { kind: "moved", actor: keeper.id, target: r.id, site, day, key: `keep:${r.id}`, details: `${keeper.name} took old ${r.name} into their house`, importance: 2 });
        count(realm, "elders-taken-in");
      } else if (!keeper && ["slave", "serf", "commoner"].includes(r.cls) && r.shop === null) {
        pl.poor.push({ id: r.id, name: r.name, why: "old and alone" });
      }
    }
    // ---- F2 a will ----
    if (!willOf(r) && lifeUnit(realm, "will-week", r.id, day) < weekChance(0.25)) writeWill(realm, store, r, byId, day);
    // ---- F11 handing on ----
    if (r.shop !== null && r.shop !== undefined && r.job !== "elder") handOn(realm, store, r, rows, day);
  }
  // ---- F10 the greybeards' council ----
  if (s && (s.kind === "village" || s.kind === "hamlet")) {
    const wits = old.filter((r) => ageOf(r, day) < speciesOf(r.species).elderAge + 20).sort((a, b) => a.born_day - b.born_day || (a.id < b.id ? -1 : 1));
    const was = pl.council.join(",");
    pl.council = wits.slice(0, LIFE.councilSize).map((r) => r.id);
    if (pl.council.length >= 3 && pl.council.join(",") !== was && was === "") {
      recordLifeEvent(realm, store, { kind: "elders-council", actor: pl.council[0]!, site, day, key: `council:${site}`, details: `The elders of ${s.name} sat in council under the village tree`, importance: 2, witnesses: pl.council.slice(1) });
    }
  } else pl.council = [];
  pl.watching = pl.watching.filter((w) => byId.has(w.id));
}

function writeWill(realm: Realm, store: WorldStore, r: PersonRow, here: ReadonlyMap<string, PersonRow>, day: number): void {
  const { children } = kinInOrder(store, r, day);
  if (children.length < 2) return;
  let best: PersonRow | null = null;
  let top = -Infinity;
  for (const c of children) {
    const rel = config.chatter ? store.social.rel(r.id, c.id) : null;
    const left = here.has(c.id) ? 0 : -1.2;
    const grudge = config.chatter ? -2 * hateOn(store, r.id, c.id, day) : 0;
    const sc = (rel?.affection ?? 0) / 40 + (c.skill ?? 0) * 0.25 + left + grudge + lifeUnit(realm, "will-pick", r.id, c.id) * 0.8 + (c.id === children[0]!.id ? 0.6 : 0);
    if (sc > top) [best, top] = [c, sc];
  }
  if (!best) return;
  store.people.update(r.id, { will: JSON.stringify({ heir: best.id, day }) });
  count(realm, "wills-written");
}

function handOn(realm: Realm, store: WorldStore, r: PersonRow, rows: readonly PersonRow[], day: number): void {
  if (lifeUnit(realm, "hand-on", r.id, day) >= weekChance(LIFE.handOn)) return;
  const site = r.site;
  const grown = (x: PersonRow) => x.id !== r.id && isGrown(x.species, ageOf(x, day)) && !isElder(x, day) && (x.shop === null || x.shop === undefined);
  const kids = new Set(store.people.childrenOf(r.id).map((c) => c.id));
  const heir = rows.filter((x) => grown(x) && kids.has(x.id) && x.job === r.job).sort((a, b) => a.born_day - b.born_day)[0] ?? rows.filter((x) => grown(x) && x.master_id === r.id).sort((a, b) => (b.skill ?? 0) - (a.skill ?? 0) || (a.id < b.id ? -1 : 1))[0];
  if (!heir) return;
  const job = store.careers.openJobs(r.id).find((j) => j.job.startsWith(`shop:${site}:`));
  if (!job) return;
  store.careers.endJob(r.id, job.job, day);
  store.careers.startJob(heir.id, job.job, site, day);
  store.people.update(heir.id, { shop: r.shop, work: `front:${r.shop}`, job: r.job, master_id: null, master: null });
  store.people.update(r.id, { shop: null, job: "elder", work: "home" });
  const trade = job.job.split(":")[2] ?? r.job;
  const quarrel = fullTraitsOf(r).temper > 0.6 || lifeUnit(realm, "hand-quarrel", r.id) < 0.2;
  recordLifeEvent(realm, store, { kind: "retired", actor: r.id, target: heir.id, site, day, key: `retire:${r.id}`, details: `Old ${r.name} handed the ${trade}'s work to ${heir.name}${quarrel ? ", and still finds fault with how it is done" : ", and sits by to watch"}`, importance: 3 });
  if (quarrel) {
    adjustRel(store, heir.id, r.id, { affection: -8 }, day);
    if (lifeUnit(realm, "hand-grudge", r.id) < 0.3) addGrievance(store, { who: heir.id, against: r.id, cause: `meddling:${r.id}`, weight: 0.15, day });
  }
  const pl = placeLife(realm, site);
  pl.watching = [...pl.watching.filter((w) => w.id !== r.id), { id: r.id, home: r.home, trade }].slice(-8);
  count(realm, "handed-on");
  note(realm, day, site, `${r.name} handed the ${trade}'s work to ${heir.name}`);
}
