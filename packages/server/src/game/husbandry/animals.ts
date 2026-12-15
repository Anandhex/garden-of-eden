import { config } from "../../config.js";
import { addGrievance } from "../chatter/grievance.js";
import { warOf } from "../realm/diplomacy.js";
import { realmNews } from "../realm/log.js";
import type { Realm } from "../realm/types.js";
import { byIdOrder, FARMING, type HuCtx } from "./ctx.js";
import { count, HU, huUnit, husbandryPart, nextId, note, peekHusbandry, type Animal, type AnimalKind } from "./state.js";

const NAMES: Record<AnimalKind, string[]> = {
  horse: ["Bay", "Ash", "Willow", "Thunder", "Blaze", "Star", "Dun", "Grey Meg", "Rowan", "Sorrel", "Hob", "Bramble"],
  ox: ["Old Brown", "Bright", "Patience", "Duke", "Turnip", "Bess", "Broad", "Stubborn", "Clover", "Ned"],
  dog: ["Grip", "Fly", "Nell", "Brack", "Tusker", "Wolf", "Patch", "Moss", "Shep", "Bran", "Scrap", "Ringer"],
  cat: ["Mouser", "Tib", "Smoke", "Ginger", "Puss", "Sooty", "Mog", "Tansy", "Whisker", "Grim"],
};

/** The living household beasts at a place (not away), by id. */
export const animalsAt = (realm: Realm, site: string): Animal[] =>
  Object.values(peekHusbandry(realm)?.animals ?? {})
    .filter((a) => a.site === site && a.died === undefined && a.away === undefined)
    .sort(byIdOrder);

const ageYears = (a: Animal, day: number): number => (day - a.born) / config.daysPerYear;

function newAnimal(c: HuCtx, kind: AnimalKind, hh: string, lot: number, born: number, salt: string): Animal {
  const id = nextId(c.realm, "an");
  const names = NAMES[kind];
  const a: Animal = { id, kind, name: names[Math.floor(huUnit(c.realm, "aname", id, salt) * names.length)]!, hh, site: c.s.id, lot, born, sex: huUnit(c.realm, "asex", id) < 0.5 ? "f" : "m" };
  husbandryPart(c.realm).animals[id] = a;
  return a;
}

/**
 * X2 domestic animals as tracked beings (N102). Households keep beasts with names and ids: an ox where the family bought one (N97 E23's
 * `ox`), a dog at a farm or a hunter's door, a cat by the granary, horses at the high-born and merchants' homes. An ox dies of age or
 * before its time, and that is a disaster for a family (the ox is gone from their purse, so their ploughing and income fall back); a
 * mare and a stallion breed foals; horses are sold between households (coin purse to purse), stolen (a grievance against the thief, if
 * one is known) and ridden off to war with a crown's levy. Dogs guard against hungry beasts and the night (X9, X11); cats keep rats down
 * (X1). Shown: an ox at the plough in the fields, dogs at the gate of their homes, cats on the step, horses in a paddock.
 */
export function animalsWeek(c: HuCtx): void {
  const { realm, s, day } = c;
  const st = husbandryPart(realm);
  const here = Object.values(st.animals).filter((a) => a.site === s.id && (a.died === undefined || a.died > day - 7)).sort(byIdOrder);
  const homes = new Set(c.households.map((h) => h.key));
  // Beasts of households that are gone (moved, died out) are sold off out of the books.
  for (const a of here) if (a.died === undefined && !homes.has(a.hh)) {
    a.died = day;
    a.how = "sold when the family left";
  }
  const live = here.filter((a) => a.died === undefined);
  const alive = () => live.filter((a) => a.died === undefined);
  const have = (hh: string, kind: AnimalKind) => live.some((a) => a.died === undefined && a.hh === hh && a.kind === kind);
  const add = (kind: AnimalKind, hh: string, lot: number, born: number, salt: string): Animal => {
    const a = newAnimal(c, kind, hh, lot, born, salt);
    live.push(a);
    return a;
  };
  // ---- The beasts a household keeps: an ox bought (E23), a dog, a cat, horses for the well-off ----
  for (const h of c.households) {
    if (alive().length >= HU.maxAnimals() - 1) break;
    const p = c.purseOf(h.key);
    const farm = h.rows.some((r) => FARMING.has(r.job));
    if (p?.ox && !have(h.key, "ox")) add("ox", h.key, h.lot, day - Math.floor(huUnit(realm, "oxage", h.key) * 6 * config.daysPerYear), "ox");
    if ((farm || h.rows.some((r) => r.job === "hunter" || r.job === "guard")) && !have(h.key, "dog") && huUnit(realm, "dog", h.key) < 0.5) add("dog", h.key, h.lot, day - Math.floor(huUnit(realm, "dogage", h.key) * 5 * config.daysPerYear), "dog");
    if (!have(h.key, "cat") && huUnit(realm, "cat", h.key) < 0.3) add("cat", h.key, h.lot, day - Math.floor(huUnit(realm, "catage", h.key) * 5 * config.daysPerYear), "cat");
    const rich = ["royal", "noble", "gentry", "merchant"].includes(h.head.cls);
    if (rich && !have(h.key, "horse")) add("horse", h.key, h.lot, day - Math.floor(huUnit(realm, "horseage", h.key) * 8 * config.daysPerYear), "horse");
  }
  // ---- An ox dies: of age, or lamed or sick; the family's disaster ----
  for (const a of alive().filter((x) => x.kind === "ox")) {
    const old = ageYears(a, day) >= HU.oxYears();
    if (!old && huUnit(realm, "oxdie", a.id, day) >= HU.oxDeath()) continue;
    a.died = day;
    a.how = old ? "old age" : "lamed in the furrow";
  }
  for (const a of here.filter((x) => x.kind === "ox" && x.died !== undefined && x.died > day - 7 && x.died <= day && x.how !== "sold when the family left")) {
    const p = c.purseOf(a.hh);
    if (p) delete p.ox;
    const h = c.households.find((x) => x.key === a.hh);
    if (!h) continue;
    c.evt("ox-died", h.head.id, `ox:${a.id}`, `${h.head.name}'s ox ${a.name} died of ${a.how ?? "a sickness"}; without it the ploughing will be slow and hard`, 4, { why: a.how ?? "a sickness" });
    realmNews(realm, day, s.id, "farm", `${h.head.name} of ${s.name} has lost their ox ${a.name}, a hard blow to the family.`, 1, [h.head.name, s.name]);
    count(realm, "oxen-dead");
    note(realm, day, s.id, `${h.head.name}'s ox ${a.name} died (${a.how})`);
  }
  // ---- Horses: a foal, a sale, a theft, a horse ridden to war ----
  const horses = alive().filter((a) => a.kind === "horse" && a.away === undefined);
  const mare = horses.find((a) => a.sex === "f" && ageYears(a, day) >= 3 && ageYears(a, day) < 16);
  const stallion = horses.find((a) => a.sex === "m" && ageYears(a, day) >= 3);
  if (mare && stallion && alive().length < HU.maxAnimals() && huUnit(realm, "foal", s.id, day) < HU.foal()) {
    const f = add("horse", mare.hh, mare.lot, day, "foal");
    const h = c.households.find((x) => x.key === mare.hh);
    if (h) c.evt("foal-born", h.head.id, `foal:${f.id}`, `${h.head.name}'s mare ${mare.name} foaled; they call the foal ${f.name}`, 2);
    count(realm, "foals");
  }
  if (horses.length > 0 && huUnit(realm, "sale", s.id, day) < HU.horseSale()) {
    const horse = horses[Math.floor(huUnit(realm, "sale-which", s.id, day) * horses.length)]!;
    const buyer = c.households.find((h) => h.key !== horse.hh && (c.purseOf(h.key)?.coin ?? 0) >= HU.horsePrice() * 2 && !have(h.key, "horse"));
    const seller = c.households.find((h) => h.key === horse.hh);
    const bp = buyer ? c.purseOf(buyer.key) : undefined;
    const sp = c.purseOf(horse.hh);
    if (buyer && seller && bp && sp) {
      bp.coin -= HU.horsePrice();
      sp.coin += HU.horsePrice();
      horse.hh = buyer.key;
      horse.lot = buyer.lot;
      c.evt("horse-sold", seller.head.id, `sale:${horse.id}:${day}`, `${seller.head.name} sold the horse ${horse.name} to ${buyer.head.name} for ${HU.horsePrice()} copper`, 2, { target: buyer.head.id });
      count(realm, "horses-sold");
    }
  }
  const thieves = c.adults.filter((r) => r.job === "thief" || r.job === "outlaw").sort(byIdOrder);
  if (horses.length > 0 && huUnit(realm, "theft", s.id, day) < HU.horseTheft() * (thieves.length > 0 ? 3 : 1)) {
    const horse = horses[Math.floor(huUnit(realm, "theft-which", s.id, day) * horses.length)]!;
    const owner = c.households.find((h) => h.key === horse.hh);
    const thief = thieves.find((t) => t.home === null || `hh:${s.id}:${t.home}` !== horse.hh);
    horse.away = thief ? `stolen:${thief.id}` : "stolen";
    horse.died = day;
    horse.how = "stolen";
    if (owner) {
      c.evt("horse-stolen", owner.head.id, `stolen:${horse.id}`, `${owner.head.name}'s horse ${horse.name} was taken from its stall in the night`, 3, thief ? { target: thief.id, why: "a horse thief" } : { why: "a horse thief" });
      if (thief) addGrievance(c.store, { who: owner.head.id, against: thief.id, cause: `horse:${horse.id}`, weight: 0.3, day });
    }
    count(realm, "horses-stolen");
    note(realm, day, s.id, `the horse ${horse.name} was stolen`);
  }
  // Ridden off to war: when the crown is at war, one horse of the place goes with its levy (home at the peace).
  const war = s.kingdom ? warOf(realm, `k:${s.kingdom}`) : null;
  for (const a of Object.values(st.animals).filter((x) => x.site === s.id && x.died === undefined && x.away === "war").sort(byIdOrder)) if (!war) delete a.away;
  if (war && !Object.values(st.animals).some((x) => x.site === s.id && x.away === "war" && x.died === undefined)) {
    const horse = horses.find((a) => ageYears(a, day) >= 4 && ageYears(a, day) < 14);
    const owner = horse ? c.households.find((h) => h.key === horse.hh) : undefined;
    if (horse && owner) {
      horse.away = "war";
      c.evt("horse-to-war", owner.head.id, `war:${horse.id}:${war.war.id}`, `${owner.head.name}'s horse ${horse.name} was taken for the war`, 2, { why: "the levy" });
      count(realm, "horses-to-war");
    }
  }
  // Old dogs and cats die of age (quietly, and out of the books).
  for (const a of alive().filter((x) => (x.kind === "dog" || x.kind === "cat") && ageYears(x, day) > 13)) {
    a.died = day;
    a.how = "old age";
  }
}

/** The household's beasts (for a person's talk). */
export const beastsOf = (realm: Realm, hh: string): Animal[] => Object.values(peekHusbandry(realm)?.animals ?? {}).filter((a) => a.hh === hh && a.died === undefined).sort(byIdOrder);
