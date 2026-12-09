import { beforeEach, describe, expect, it } from "vitest";
import { config } from "../src/config.js";
import { seededRng } from "../src/game/dice.js";
import { faithLawsSeason, lawsAgainstFaith, serviceDay } from "../src/game/faith/life.js";
import { ensureFaiths, faithFactions, beliefCell } from "../src/game/faith/model.js";
import { declareWar, endWar } from "../src/game/realm/diplomacy.js";
import { foundFaction, split } from "../src/game/realm/factions.js";
import { killFigure, makeFigure } from "../src/game/realm/figures.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { generatePeoples } from "../src/game/peoples/generate.js";
import { splinterName } from "../src/game/realm/names.js";
import { policyAt, setPolicy } from "../src/game/realm/policy.js";
import { successionDay } from "../src/game/realm/politics.js";
import type { Kingdom, Realm } from "../src/game/realm/types.js";
import { seasonDays } from "../src/game/weather.js";
import type { PersonRow } from "../src/store/peopleStore.js";

/**
 * N75 step 0: the crown bugs the 2026-12-09 review found (plans/review-2026-12-09-what-feels-unreal.md, A1–A7).
 */
beforeEach(() => {
  config.realm = true;
  config.realmSeed = undefined;
});

const humans = (realm: Realm): Kingdom[] => Object.values(realm.kingdoms).filter((k) => !k.species).sort((a, b) => a.id.localeCompare(b.id));

describe("N75 step 0: crown bugs", () => {
  it("A1: a crown's breakaway rises in its own kingdom, not in another kingdom's capital", () => {
    const realm = generateRealm(4, 1);
    const [a, b] = humans(realm);
    const crown = realm.factions[a!.crown]!;
    const rebel = makeFigure(realm, seededRng(1), { role: "noble", home: b!.capital, tier: "D", age: 40 }, 1);
    crown.members.push(rebel.id);
    rebel.faction = crown.id;
    const out = split(realm, crown, rebel, 1, seededRng(2), "a test");
    expect(out.kind).toBe("rebels");
    expect(realm.settlements[out.seat!]!.kingdom).toBe(a!.id);
  });

  it("A2: rebels who win at their kingdom's capital take the throne; the capital stays in the kingdom", () => {
    const realm = generateRealm(4, 1);
    const k = humans(realm)[0]!;
    const old = realm.figures[k.ruler!]!;
    const lead = makeFigure(realm, seededRng(3), { role: "noble", home: k.capital, tier: "C", age: 40 }, 1);
    const fac = foundFaction(realm, seededRng(4), { kind: "rebels", founder: lead, seat: k.capital, creed: `${lead.name} for the crown`, why: "a test" }, 1);
    const w = declareWar(realm, [`k:${k.id}`], [`f:${fac.id}`], 2, "a test");
    endWar(realm, w, 3, "defenders", "a test");
    expect(realm.settlements[k.capital]!.kingdom).toBe(k.id);
    expect(k.ruler).toBe(lead.id);
    expect(realm.settlements[k.capital]!.leader).toBe(lead.id);
    expect(old.alive).toBe(true);
    expect(old.home).not.toBe(k.capital);
    expect(realm.news.some((n) => n.text.includes(`has taken the throne of ${k.name}`))).toBe(true);
  });

  it("A2: rebels who win away from the capital still break their place away", () => {
    const realm = generateRealm(4, 1);
    const k = humans(realm)[0]!;
    const town = Object.values(realm.settlements).find((s) => s.kingdom === k.id && s.id !== k.capital && s.kind === "town")!;
    const lead = makeFigure(realm, seededRng(5), { role: "noble", home: town.id, tier: "C", age: 40 }, 1);
    const fac = foundFaction(realm, seededRng(6), { kind: "rebels", founder: lead, seat: town.id, creed: `${lead.name} should rule ${town.name}`, why: "a test" }, 1);
    const w = declareWar(realm, [`k:${k.id}`], [`f:${fac.id}`], 2, "a test");
    endWar(realm, w, 3, "defenders", "a test");
    expect(town.kingdom).toBeNull();
    expect(k.ruler).not.toBe(lead.id);
  });

  it("A3: another people's kingdom gets a new ruler when its ruler dies", () => {
    const realm = generateRealm(4, 1);
    generatePeoples(realm, 1);
    const k = Object.values(realm.kingdoms).find((x) => x.species === "orc")!;
    expect(realm.settlements[k.capital]!.kind).not.toBe("capital");
    killFigure(realm, realm.figures[k.ruler!]!, 2, "old age");
    expect(k.ruler).toBeNull();
    successionDay(realm, 3, seededRng(7));
    expect(k.ruler).not.toBeNull();
    expect(realm.figures[k.ruler!]!.alive).toBe(true);
    expect(realm.settlements[k.capital]!.leader).toBe(k.ruler);
  });

  it("A4: a rebuked ruler weighs the law again, and the church stops rebuking a law kept through two rebukes", () => {
    const realm = generateRealm(2, 1);
    ensureFaiths(realm, 1);
    const k = humans(realm)[0]!;
    const church = faithFactions(realm).find((f) => f.kind === "order" && f.seat === k.capital)!;
    const st = (realm.society!.faith as { faiths: Record<string, { tenets: string[] }> }).faiths;
    st[church.id]!.tenets = ["mercy", "charity"];
    setPolicy(realm, k.id, "state_faith", church.id, 1, "a test");
    setPolicy(realm, k.id, "punishments", "harsh", 1, "a test");
    expect(lawsAgainstFaith(realm, k.id, 2).map((b) => b.key)).toEqual(["punishments"]);
    const season = seasonDays();
    let rebukes = 0;
    for (let s = 1; s <= 6; s++) {
      const day = s * season + 2;
      const before = realm.stats.faith_rebukes ?? 0;
      faithLawsSeason(realm, day);
      rebukes += (realm.stats.faith_rebukes ?? 0) - before;
      // Put the law back after any change, to see that the rebukes stop rather than the law.
      if (policyAt(realm, k.capital, "punishments", day) !== "harsh") setPolicy(realm, k.id, "punishments", "harsh", day, "a test");
    }
    expect(rebukes).toBe(2);
  });

  it("A5: tithes move from the place's coffer to the faith, never made", () => {
    const realm = generateRealm(2, 1);
    ensureFaiths(realm, 1);
    const k = humans(realm)[0]!;
    const s = realm.settlements[k.capital]!;
    (s.buildings as Record<string, number>).temple = 1;
    const church = faithFactions(realm).find((f) => f.kind === "order" && f.seat === k.capital)!;
    const rows = Array.from({ length: 40 }, (_, i) => ({ id: `p${i}`, site: s.id, death: null, away: null, captive: null, born_day: -40 * config.daysPerYear, job: "farmer", faith: beliefCell(church.id, 0.9) }) as unknown as PersonRow);
    const store = { people: { loadSite: () => rows, update: () => {} } };
    let day = 2;
    let r = { attended: 0, tithe: 0 };
    for (; day < 40 && r.attended === 0; day++) r = serviceDay(realm, store, s.id, day);
    expect(r.attended).toBeGreaterThan(0);
    // A place with nothing gives nothing.
    s.treasury = 0;
    const before = church.wealth;
    for (let d = day; d < day + 8; d++) serviceDay(realm, store, s.id, d);
    expect(church.wealth).toBe(before);
  });

  it("A6: a dissolved cult is not refounded to keep a quota", () => {
    const realm = generateRealm(2, 1);
    ensureFaiths(realm, 1);
    const cults = faithFactions(realm).filter((f) => f.kind === "cult");
    for (const c of cults) c.dissolved = 2;
    ensureFaiths(realm, 3 * seasonDays());
    expect(faithFactions(realm).filter((f) => f.kind === "cult")).toHaveLength(0);
  });

  it("A7: a splinter of a splinter takes the root's name", () => {
    const taken = new Set<string>();
    const n = splinterName(seededRng(1), "the Reformed New Adventurers' Guild of Kingswick", "Mott Holt", taken);
    expect(n).not.toMatch(/(Reformed|New|True|Free) (Reformed|New|True|Free) /);
    expect(n).toMatch(/Adventurers' Guild of Kingswick/);
  });
});
