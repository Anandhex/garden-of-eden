import { useCatalog } from "../../catalog/catalog.js";
import { madeWeapons, type MadeWeapon } from "../../catalog/weapons.js";
import { knob } from "../../catalog/tuning.js";
import type { PersonRow } from "../../store/peopleStore.js";
import { recipeOf, rollOutputTier } from "../crafting.js";
import type { WorldStore } from "../db.js";
import type { Rng } from "../dice.js";
import { purseOfRow } from "../estates/state.js";
import { itemKey, itemValue, type ItemTier } from "../items.js";
import { makeNotable, moveItem } from "../items/notable.js";
import { diceFor, dueToday, grown, homeRows, livedIn } from "../liveness/common.js";
import { recordLifeEvent } from "../people/events.js";
import { realmNews, tally } from "../realm/log.js";
import { packsNear } from "../realm/packIndex.js";
import type { Realm, Settlement } from "../realm/types.js";
import { seasonOf, yearNo } from "../weather.js";
import { addWeapon, badName, BASES, levelFor, MATERIALS, rollDesign, tidyName, type Base } from "./design.js";
import { designsAt, learnDesign } from "./state.js";
import "./heartbeats.js";

/**
 * Townsfolk smiths and new weapon types (N130). Once a week for each place, on its own weekday: a design known down the road may be copied
 * by a smith skilled enough for it; the best smith may come up with one of their own, likelier in a week of raids, beasts or war, which also
 * says what they reach for; and someone who lives by arms may buy one, with their household's own coin. The first piece of a new type, and every
 * one bought, is an item with a history (N43), so it is held, handed down, stolen and sung of like any other. Everything is by seeded dice.
 */
const INVENT = knob("arms.invent", 0.012, [0, 1], "Weekly chance a place's best smith tries a weapon type of their own (more with skill, and three times in a week of raids, beasts or war).");
const PER_SEASON = knob("arms.per_season", 1, [0, 20], "New weapon types townsfolk smiths may invent in the whole realm in a season.", { int: true });
const MAX_MADE = knob("arms.max_made", 40, [0, 400], "Most weapon types invented by townsfolk still being made at once.", { int: true });
const COPY = knob("arms.copy", 0.08, [0, 1], "Weekly chance a smith copies a weapon type known in a neighbouring place.");
const BUY = knob("arms.buy", 0.12, [0, 1], "Weekly chance someone who lives by arms looks to buy an invented weapon where one is made.");
const PER_TYPE = knob("arms.per_type", 6, [0, 60], "Most pieces of one invented type townsfolk hold at once.", { int: true });
/** The least smithing to try. */
const LEAST_SKILL = 3;

const FIGHTERS: ReadonlySet<string> = new Set(["guard", "knight", "sellsword", "adventurer"]);
const byId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : 1);
const skillOf = (r: PersonRow): number => r.skill ?? 0;

export function armsDay(realm: Realm, store: WorldStore, day: number): void {
  // This world's own catalog, even where one process runs several worlds (as the director's day does).
  useCatalog(store.defs);
  for (const s of livedIn(realm)) {
    if (!dueToday(s.id, day)) continue;
    const rows = homeRows(realm, store, s.id, day).filter((r) => grown(r, day));
    const smith = rows.filter((r) => r.job === "smith").sort((a, b) => skillOf(b) - skillOf(a) || byId(a, b))[0];
    if (!smith) continue;
    copyOne(realm, store, s, smith, day);
    inventOne(realm, store, s, smith, day);
    sellOne(realm, store, s, smith, rows, day);
  }
}

/** A design from down the road, taken up by a smith who is up to it. */
function copyOne(realm: Realm, store: WorldStore, s: Settlement, smith: PersonRow, day: number): void {
  const mine = new Set(designsAt(realm, s.id).map((d) => d.kind.id));
  for (const from of [...new Set(s.roads)].sort()) {
    const d = designsAt(realm, from).find((x) => x.since < day && !mine.has(x.kind.id) && x.kind.minLevel <= skillOf(smith));
    if (!d || diceFor(realm, "arms-copy", s.id, from, d.kind.id, day)() >= COPY()) continue;
    learnDesign(realm, s.id, d.kind.id, day);
    tally(realm, "arms_copied");
    recordLifeEvent(realm, store, { kind: "weapon-copied", actor: smith.id, site: s.id, day, key: `${s.id}:${d.kind.id}`, details: `${smith.name} of ${s.name} has learned to make the ${d.kind.name}, as they do in ${realm.settlements[from]?.name ?? "the next place"}`, importance: 2 });
    return;
  }
}

/** The week's trouble here, if any: why a smith would try something new, and what they reach for. */
function troubleOf(realm: Realm, s: Settlement, day: number): { cause: string; bases: string[]; beast?: string } | null {
  const n = realm.news.filter((x) => x.at === s.id && x.day > day - 7 && x.day <= day && ["raid", "beast", "war"].includes(x.kind)).sort((a, b) => b.importance - a.importance || byId(a, b))[0];
  if (!n) return null;
  const pack = n.kind === "beast" ? [...packsNear(realm, s.id)].sort((a, b) => b.count - a.count || byId(a, b))[0] : undefined;
  return { cause: n.text.slice(0, 200), bases: n.kind === "beast" ? ["spear", "spear", "club"] : n.kind === "raid" ? ["sword", "spear", "club"] : ["spear", "sword", "hammer"], ...(pack ? { beast: pack.species.replace(/_/g, " ") } : {}) };
}

/** Townsfolk's types still made, and those of this season. */
function counts(day: number): { alive: number; season: number } {
  const theirs = madeWeapons().filter((w) => w.by.id !== "player");
  return { alive: theirs.length, season: theirs.filter((w) => yearNo(w.born) === yearNo(day) && seasonOf(w.born) === seasonOf(day)).length };
}

const pick = <T>(rng: Rng, list: readonly T[]): T => list[Math.floor(rng() * list.length)]!;

/** A name nobody uses yet: from the beast it is for, the place, or the smith. */
function nameFor(base: Base, s: Settlement, smith: PersonRow, beast: string | undefined, rng: Rng): string | null {
  const from = Math.floor(rng() * base.nouns.length);
  const nouns = base.nouns.map((_, i) => base.nouns[(from + i) % base.nouns.length]!);
  for (const lead of [...(beast ? [beast] : []), s.name, `${smith.name.split(" ")[0]}'s`]) {
    for (const noun of nouns) {
      const name = tidyName(`${lead} ${noun}`);
      if (!badName(name)) return name;
    }
  }
  return null;
}

function inventOne(realm: Realm, store: WorldStore, s: Settlement, smith: PersonRow, day: number): void {
  const level = skillOf(smith);
  if (level < LEAST_SKILL) return;
  const rng = diceFor(realm, "arms-invent", s.id, day);
  const trouble = troubleOf(realm, s, day);
  if (rng() >= INVENT() * (1 + level / 2) * (trouble ? 3 : 1)) return;
  const n = counts(day);
  if (n.alive >= MAX_MADE() || n.season >= PER_SEASON()) return;
  const bases = (trouble?.bases ?? BASES.map((b) => b.id)).map((id) => BASES.find((b) => b.id === id)!).filter((b) => b.level <= level);
  if (bases.length === 0) return;
  const base = pick(rng, bases);
  // What a townsfolk smith can lay hands on: silver only where there is money for it, and no wyverns.
  const rich = s.kind === "city" || s.kind === "capital";
  const material = pick(rng, MATERIALS.filter((m) => levelFor(base, m) <= level && base.level + m.level <= 5 && m.id !== "wyvern" && (m.id !== "silver" || rich)));
  const finish = rollDesign(level, rng);
  if (finish === null) return;
  const name = nameFor(base, s, smith, trouble?.beast, rng);
  if (!name) return;
  const cause = trouble?.cause ?? `${smith.name} had time at the forge, and an idea`;
  const kind = addWeapon({ base, material, name, finish, by: { id: smith.id, name: smith.name }, from: { kingdom: s.kingdom ?? null, place: s.id, placeName: s.name }, cause }, day);
  learnDesign(realm, s.id, kind.id, day);
  const tier = rollOutputTier(recipeOf(kind), level, rng);
  makeNotable(realm, store, { base: kind.name, tier, holder: smith.id, holderName: smith.name, day, site: s.id, maker: smith.id, makerName: smith.name, how: "made" });
  tally(realm, "arms_invented");
  recordLifeEvent(realm, store, { kind: "weapon-invented", actor: smith.id, site: s.id, day, key: kind.id, details: `${smith.name} of ${s.name} made a weapon of a new kind, the ${kind.name}`, importance: 4, why: cause });
  realmNews(realm, day, s.id, "new_kind", `${smith.name}, the smith at ${s.name}, has made a weapon nobody has seen before: the ${kind.name}, a ${base.label.toLowerCase()} of ${material.label.toLowerCase()}.`, 4, [smith.name, s.name], { why: cause });
}

/** One of those who live by arms buys an invented weapon, if their household has the coin. */
function sellOne(realm: Realm, store: WorldStore, s: Settlement, smith: PersonRow, rows: PersonRow[], day: number): void {
  const designs = designsAt(realm, s.id).filter((d) => d.since < day && d.kind.minLevel <= skillOf(smith));
  if (designs.length === 0) return;
  const rng = diceFor(realm, "arms-buy", s.id, day);
  if (rng() >= BUY()) return;
  const kind: MadeWeapon = pick(rng, designs).kind;
  const about = store.notables.list((r) => r.base === kind.name);
  const ready = about.filter((r) => r.holder === smith.id).sort(byId)[0];
  if (!ready && about.length >= PER_TYPE()) return;
  const till = purseOfRow(realm, smith);
  const tier = (ready?.tier ?? rollOutputTier(recipeOf(kind), skillOf(smith), rng)) as ItemTier;
  const price = itemValue(itemKey(kind.name, tier))!;
  const armed = new Set(store.notables.list((r) => r.holder !== null).map((r) => r.holder));
  const buyers = rows.filter((r) => FIGHTERS.has(r.job) && r.id !== smith.id && r.home !== smith.home && !armed.has(r.id) && (purseOfRow(realm, r)?.coin ?? 0) >= price).sort(byId);
  if (!till || buyers.length === 0) return;
  const buyer = pick(rng, buyers);
  purseOfRow(realm, buyer)!.coin -= price;
  till.coin += price;
  const item = ready ?? makeNotable(realm, store, { base: kind.name, tier, holder: smith.id, holderName: smith.name, day, site: s.id, maker: smith.id, makerName: smith.name, how: "made" });
  moveItem(store, item.id, buyer.id, "sold", day, { name: buyer.name, from: smith.name, site: s.id });
  tally(realm, "arms_sold");
  recordLifeEvent(realm, store, { kind: "weapon-bought", actor: buyer.id, target: smith.id, site: s.id, day, details: `${buyer.name} bought a ${kind.name} from ${smith.name}`, importance: 2 });
}
