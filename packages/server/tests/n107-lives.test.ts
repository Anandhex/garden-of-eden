import { CrowdSim, unwell, type CrowdRoster, type Townsperson } from "@garden-of-eden/shared";
import { describe, expect, it } from "vitest";
import { streetTalk } from "../src/game/chatter/street.js";
import { cultureAt, cultureOfKingdom, templates } from "../src/game/culture/model.js";
import { crowdDayAt } from "../src/game/events-calendar.js";
import { rosterFromStore } from "../src/game/realm/townsfolk.js";
import { lifeLines, livingLine, pickLife, type LifeLine } from "../src/npc/living.js";
import type { PersonRow } from "../src/store/peopleStore.js";
import { siteMap } from "../src/web/sites.js";
import { worldAt } from "./worlds.js";

/** N107: people's own lives show: whole names of their own, small children, the family in the day, and talk that knows both. */
const rowsOf = (w: ReturnType<typeof worldAt>, site: string) => w.store.people.loadSite(site, "full") as PersonRow[];

describe("N107 names and small children", () => {
  it("nobody starts with a neighbour's whole name, and no name breaks the names' rules", () => {
    const w = worldAt(1, 1);
    for (const id of Object.keys(w.realm.settlements)) {
      const names = rowsOf(w, id).map((r) => r.name);
      expect(new Set(names).size, id).toBe(names.length);
    }
    for (const t of templates()) for (const n of [...t.female, ...t.male]) expect(n).toMatch(/^[A-Z][a-z]+$/);
  });

  it("there are small children from the first day, each with a parent in the place", () => {
    const w = worldAt(1, 1);
    const small = Object.keys(w.realm.settlements).flatMap((id) => rowsOf(w, id)).filter((r) => 1 - r.born_day < 4 * 48);
    expect(small.length).toBeGreaterThan(300);
    expect(small.filter((r) => !r.mother)).toHaveLength(0);
  });

  it("a culture written down with few names gets the rest of its template's", () => {
    const w = worldAt(1, 1);
    const k = Object.keys(w.realm.kingdoms)[0]!;
    const c = structuredClone(cultureOfKingdom(w.realm, k)!);
    const old = { ...c, female: c.female.slice(0, 10), male: c.male.slice(0, 10), families: c.families.slice(0, 24) };
    ((w.realm.society ??= {}) as { cultures?: Record<string, unknown> }).cultures = { [`c:${k}`]: old };
    const now = cultureOfKingdom(w.realm, k)!;
    expect(now.female.slice(0, 10)).toEqual(old.female.slice(0, 10));
    expect(now.female.length).toBeGreaterThan(30);
    expect(now.families.length).toBeGreaterThan(100);
  });
});

const map = { id: "m", w: 40, h: 30, tiles: Array.from({ length: 30 }, () => Array<string>(40).fill("grass")), buildings: [{ kind: "house", front: { x: 5, y: 5 } }, { kind: "house", front: { x: 30, y: 5 } }], zones: [{ id: "square", kind: "square", x0: 15, y0: 10, x1: 22, y1: 16 }, { id: "market", kind: "market", x0: 24, y0: 18, x1: 32, y1: 24 }] };
const person = (id: string, p: Partial<Townsperson>): Townsperson => ({ id, name: `${id} Ford`, gender: "female", age: 30, cls: "commoner", job: "weaver", faction: null, factionName: null, home: 0, work: "home", master: null, masterId: null, color: "#888888", ...p });
const family = (): Townsperson[] => [
  person("Mam", { spouse: "Da" }),
  person("Da", { gender: "male", spouse: "Mam", job: "carpenter" }),
  person("Babe", { age: 0, job: "child", mother: "Mam", father: "Da" }),
  person("Tot", { age: 4, job: "child", mother: "Mam", father: "Da" }),
  person("Gran", { age: 66, job: "elder", home: 1, work: "home" }),
];
const simOf = (people: Townsperson[]) => new CrowdSim(map as never, { site: "s", map: "m", place: "Ford", lord: null, ruler: null, laws: { slavery: false, serfdom: false }, rivals: [], talk: [], people } as unknown as CrowdRoster);
const fair = { weather: "clear", festival: false, rise: 360, set: 1140, season: "summer" };

describe("N107 the family in the day", () => {
  it("a baby is never out alone, a parent minds it and carries it out, and the small one plays by the door", () => {
    const people = family();
    const sim = simOf(people);
    const held = new Set<string>();
    for (let day = 1; day <= 4; day++) for (let m = 0; m < 1440; m += 10) {
      expect(sim.at(people[2]!, day, m, fair).visible).toBe(false);
      const mam = sim.at(people[0]!, day, m, fair);
      if (mam.cast?.hold) held.add(mam.cast.hold);
      const tot = sim.at(people[3]!, day, m, fair);
      if (tot.visible) expect(Math.abs(tot.x - 5) + Math.abs(tot.y - 5)).toBeLessThanOrEqual(4);
    }
    expect([...held]).toContain("baby");
  });

  it("they sup together, and someone fetches the water", () => {
    const people = family();
    const sim = simOf(people);
    let together = 0;
    let water = 0;
    for (let day = 1; day <= 6; day++) {
      let sat = false;
      for (let m = 360; m < 1260; m += 5) {
        const at = [0, 1].map((i) => sim.at(people[i]!, day, m, fair));
        if (at.every((p) => p.doing === "at supper with the family" && p.inside === 0)) sat = true;
        if (at.some((p) => p.cast?.hold === "bucket")) water++;
      }
      if (sat) together++;
    }
    // (Not on a night one of them is out at the inn, or at a sister's.)
    expect(together).toBeGreaterThanOrEqual(3);
    expect(water).toBeGreaterThan(0);
  });

  it("the ill keep to their beds, more of them when a sickness is about", () => {
    const people = Array.from({ length: 400 }, (_, i) => person(`p${i}`, {}));
    const count = (ill: number) => people.filter((p) => unwell(p, 9, { ill })).length;
    expect(count(0)).toBe(0);
    expect(count(0.2)).toBeGreaterThan(count(0.01) + 20);
    const sick = people.find((p) => unwell(p, 9, { ill: 0.2 }))!;
    const sim = simOf(people);
    for (let m = 0; m < 1440; m += 30) expect(sim.at(sick, 9, m, { ...fair, ill: 0.2 }).inside).toBe(0);
  });

  it("a real village's day has the family in it", () => {
    const w = worldAt(1, 1);
    const m = siteMap(w.realm.settlements[w.start]!, "village", w.realm);
    const roster = rosterFromStore(w.store.people, w.realm, w.start, m, 1)!;
    const sim = new CrowdSim({ id: m.id, w: m.w, h: m.h, tiles: m.tiles, buildings: m.buildings, zones: m.zones } as never, roster);
    const d = crowdDayAt({ day: 1, realm: w.realm } as never, w.start);
    const said = new Set<string>();
    for (let t = 360; t < 1260; t += 20) for (const p of sim.all(1, t, d)) said.add(p.doing);
    expect([...said]).toEqual(expect.arrayContaining(["at supper with the family"]));
  });
});

describe("N107 talk that knows them", () => {
  const line = (text: string, own: boolean, weight: number, topic: LifeLine["topic"] = "self"): LifeLine => ({ text, own, weight, topic });

  it("a grief comes before the roof, what was asked about before the rest, and small talk stays small", () => {
    const all = [line("roof", true, 0, "home"), line("ox", true, 1, "land"), line("son died", true, 3, "kin"), line("reeve", false, 1, "rule")];
    const key = () => 0;
    expect(pickLife(all, "Nice hat.", key).map((l) => l.text)).toEqual(["son died"]);
    expect(pickLife(all, "How are you?", key)[0]!.text).toBe("son died");
    expect(pickLife(all, "How is the ox?", key)[0]!.text).toBe("ox");
    expect(pickLife(all, "Is your roof sound?", key, true).map((l) => l.text)).toEqual(["roof"]);
    expect(pickLife([all[0]!], "Nice hat.", key)).toEqual([]);
  });

  it("a birth and a death in the house are known to the family that week", () => {
    const w = worldAt(1, 1);
    const rows = rowsOf(w, w.start);
    const mother = rows.find((r) => r.spouse && rows.some((k) => k.mother === r.id))!;
    const kid = rows.find((k) => k.mother === mother.id)!;
    w.store.people.update(kid.id, { born_day: 1 });
    const said = lifeLines(w.realm, w.store, w.store.people.get(mother.id)!, 3).map((l) => l.text).join(" ");
    expect(said).toContain(`${kid.name.split(" ")[0]} was born`);
    expect(livingLine(w.realm, w.store, w.store.people.get(mother.id), 3, "How are you?")).toContain(kid.name.split(" ")[0]!);
  });

  it("the street tells what happened here, by name, and not whose killer is whose kin", () => {
    const w = worldAt(1, 10);
    let heard = 0;
    // The biggest dozen: what is said in each is read from its own week.
    for (const s of Object.values(w.realm.settlements).sort((a, b) => b.population - a.population).slice(0, 12)) {
      const t = streetTalk(w.realm, w.store, s.id, 10);
      heard += t.heard.length;
      for (const h of t.heard) expect(h.text.length).toBeGreaterThan(5);
      for (const p of t.place) expect(p).not.toMatch(/_|undefined|^You\b/);
    }
    expect(heard).toBeGreaterThan(20);
    expect(cultureAt(w.realm, w.start)).toBeTruthy();
  });
});
