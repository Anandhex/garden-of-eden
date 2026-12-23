import { packsNear } from "../realm/packIndex.js";
import { realmNews } from "../realm/log.js";
import { seasonOf, weatherAtSite } from "../weather.js";
import { STOCK_KINDS } from "../wild/bands.js";
import { animalsAt } from "./animals.js";
import { loseCattle } from "./herd.js";
import { beastMind, beastName } from "./beasts.js";
import { coldDecade } from "./climate.js";
import { byIdOrder, type HuCtx } from "./ctx.js";
import { count, HU, huUnit, husbandryPart, note } from "./state.js";

/**
 * X9 hungry beasts at the door (N102). In a hard winter (snow lying this week, or any winter of a cold decade) hungry wolves or bears near a
 * place, or a band grown bold (X7), come to its edge by night: they take a dog (a household's own, by name: X2) or a head of the cattle and
 * a little of the stores, and now and then someone out in the dark is bitten (hurt, never killed: N22). A wary band (X7) keeps away. A named
 * beast goes first for those who killed its own. Shown: wolves at the edge of the village in the snow.
 */
export function winterWeek(c: HuCtx): void {
  const { realm, s, day, pl } = c;
  if (seasonOf(day) !== "winter") return;
  const snow = [1, 2, 3, 4, 5, 6, 7].filter((k) => weatherAtSite(realm, s.id, day - k) === "snow").length;
  if (snow < 2 && !coldDecade(husbandryPart(realm).climate.lean)) return;
  const beasts = [...packsNear(realm, s.id)]
    .filter((p) => p.count > 0 && (p.timid ?? 0) <= day && ((STOCK_KINDS.has(p.species) && (p.hunger ?? 0) >= 0.25) || pl.bold.includes(p.id)))
    .sort((a, b) => (b.hunger ?? 0) - (a.hunger ?? 0) || (a.id < b.id ? -1 : 1));
  const p = beasts.find((x) => pl.bold.includes(x.id)) ?? beasts[0];
  if (!p || huUnit(realm, "door", s.id, day) >= HU.door()) return;
  const name = beastName(realm, p);
  const dogs = animalsAt(realm, s.id).filter((a) => a.kind === "dog");
  let took: string;
  if (dogs.length > 0 && huUnit(realm, "door-dog", s.id, day) < 0.5) {
    const dog = dogs[Math.floor(huUnit(realm, "door-which", s.id, day) * dogs.length)]!;
    dog.died = day;
    dog.how = `taken by ${name}`;
    took = `the dog ${dog.name}`;
    const owner = c.households.find((h) => h.key === dog.hh);
    if (owner) c.evt("wolves-at-door", owner.head.id, `door:${s.id}:${day}`, `${name} came to the edge of ${s.name} in the snow and took ${owner.head.name}'s dog ${dog.name}`, 3, { why: "a hard winter" });
  } else {
    loseCattle(realm, s.id, 1, day, `taken by ${name}`);
    s.food = Math.max(0, s.food - 0.5);
    took = "a cow from the byre";
    const herder = c.adults.filter((r) => r.job === "herder" || r.job === "farmer").sort(byIdOrder)[0] ?? c.adults[0];
    if (herder) c.evt("wolves-at-door", herder.id, `door:${s.id}:${day}`, `${name} came to the edge of ${s.name} in the snow and dragged off a cow from the byre`, 3, { why: "a hard winter" });
  }
  pl.door = { n: Math.max(1, Math.min(6, p.count)), kind: p.species, took, day, pack: p.id };
  realmNews(realm, day, s.id, "beast", `Hungry ${p.species === "bear" ? "bears" : p.species === "wolf" ? "wolves" : "beasts"} came to the edge of ${s.name} in the snow and took ${took}.`, 2, [s.name]);
  count(realm, "beasts-at-door");
  note(realm, day, s.id, `${name} at the door: took ${took}`);
  // Someone out in the dark is bitten: those a named beast holds a grudge against first.
  if (huUnit(realm, "bite", s.id, day) < HU.bite()) {
    const grudge = new Set(beastMind(realm, p.id)?.grudge ?? []);
    const outside = c.adults.filter((r) => ["herder", "guard", "hunter", "farmer", "labourer"].includes(r.job)).sort(byIdOrder);
    const out = outside.length > 0 ? outside : c.adults.slice().sort(byIdOrder);
    const victim = c.adults.find((r) => grudge.has(r.id)) ?? out[Math.floor(huUnit(realm, "bite-who", s.id, day) * out.length)];
    if (victim) {
      c.evt("beast-bite", victim.id, `bite:${victim.id}:${day}`, `${victim.name} was bitten by ${name} out in the dark${grudge.has(victim.id) ? ", the beast that has hated them since they killed its own" : ""}, and lived`, 3, { why: grudge.has(victim.id) ? "an old grudge" : "a hard winter" });
      count(realm, "bites");
    }
  }
}
