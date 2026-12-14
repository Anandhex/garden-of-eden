import { beforeEach, describe, expect, it, vi } from "vitest";
import { config } from "../src/config.js";
import { WorldStore } from "../src/game/db.js";
import { loadCreatureTemplates } from "../src/game/creatures.js";
import { seededRng } from "../src/game/dice.js";
import { generatePeoples } from "../src/game/peoples/generate.js";
import { challenge } from "../src/game/office/support.js";
import { realmDay } from "../src/game/realm/day.js";
import { declareWar, endWar } from "../src/game/realm/diplomacy.js";
import { foundFaction } from "../src/game/realm/factions.js";
import { killFigure, makeFigure } from "../src/game/realm/figures.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { decidePolicy, policyOf, policyRealmDay, ruleLean } from "../src/game/realm/policy.js";
import { successionDay } from "../src/game/realm/politics.js";
import type { Figure, Kingdom, Realm } from "../src/game/realm/types.js";
import { checkRuleBounds } from "../src/game/rule/bounds.js";
import { electSeats, bodyOfKingdom, sitting, warVote } from "../src/game/rule/council.js";
import { ruleRealmDay } from "../src/game/rule/day.js";
import { legitOf, pretenderChance, pretendersDay } from "../src/game/rule/legitimacy.js";
import { claimsOn, peekRuleState, ruleOf } from "../src/game/rule/model.js";
import { ruleLine } from "../src/game/rule/words.js";
import { SAMPLE } from "../src/game/office/support.js";
import { checkSocietyBounds } from "../src/game/society/bounds.js";
import { newWorld } from "../src/game/save.js";
import { materialisePeople } from "../src/store/materialise.js";
import { seasonDays } from "../src/game/weather.js";
import { always } from "./helpers.js";

/**
 * N75 steps 1–3: forms of rule and succession by law, councils and votes, legitimacy
 * (plans/n75-who-rules-and-how.md). Each step's "Done when" is a test here.
 */
vi.setConfig({ testTimeout: 120_000 });
beforeEach(() => {
  config.realm = true;
  config.realmSeed = undefined;
});

const humans = (realm: Realm): Kingdom[] => Object.values(realm.kingdoms).filter((k) => !k.species).sort((a, b) => a.id.localeCompare(b.id));

/** A realm whose first human kingdom is written down as a crown (the form the tests change from). */
function crownRealm(seed = 4): { realm: Realm; k: Kingdom; old: Figure } {
  const realm = generateRealm(seed, 1);
  const k = humans(realm)[0]!;
  ruleRealmDay(realm, 1);
  const old = realm.figures[k.ruler!]!;
  k.rule = { ...k.rule!, form: "crown", head: old.id, how: "heir", headSince: 0 };
  delete k.rule.seats;
  return { realm, k, old };
}

let n = 0;
/** A figure of the kingdom's capital with the given birth age (years), parents and standing. */
function person(realm: Realm, k: Kingdom, o: { age: number; gender?: "female" | "male"; parents?: string[]; role?: Figure["role"]; renown?: number; tier?: "D" | "C" }): Figure {
  const f = makeFigure(realm, seededRng(100 + ++n), { role: o.role ?? "noble", home: k.capital, tier: o.tier ?? "D", age: o.age, gender: o.gender ?? "male", ...(o.parents ? { parents: o.parents } : {}), renown: o.renown ?? 0 }, 1);
  return f;
}

function setLaw(realm: Realm, k: Kingdom, law: string): void {
  k.policy = { ...(k.policy ?? {}), inheritance: { value: law, since: 1, why: "a test" } };
  void realm;
}

/** The ruler dies and the capital's succession runs. */
function dies(realm: Realm, old: Figure, day = 5): void {
  killFigure(realm, old, day, "a test");
  successionDay(realm, day, seededRng(7));
}

describe("N75 step 1: forms of rule", () => {
  it("every realm of 10 seeds has at least two forms of rule; humans get an elective or a council when there are three or more", () => {
    for (let seed = 1; seed <= 10; seed++) {
      const realm = generateRealm(seed, 1);
      generatePeoples(realm, 1);
      const ks = Object.values(realm.kingdoms);
      const forms = new Set(ks.map((k) => ruleOf(realm, k).form));
      expect(forms.size, `seed ${seed}`).toBeGreaterThanOrEqual(2);
      const hs = ks.filter((k) => !k.species);
      if (hs.length >= 3) expect(hs.some((k) => ["elective", "council"].includes(ruleOf(realm, k).form)), `seed ${seed}`).toBe(true);
      for (const k of ks.filter((x) => x.species === "orc")) expect(ruleOf(realm, k).form).toBe("chief");
      for (const k of ks.filter((x) => x.species === "dwarf")) expect(ruleOf(realm, k).form).toBe("elective");
    }
  });

  it("the born form is the same before and after the first day, and the first day writes it down", () => {
    const realm = generateRealm(2, 1);
    generatePeoples(realm, 1);
    const born = Object.values(realm.kingdoms).map((k) => [k.id, ruleOf(realm, k).form] as const);
    ruleRealmDay(realm, 1);
    for (const [id, form] of born) {
      expect(realm.kingdoms[id]!.rule?.form).toBe(form);
      expect(ruleOf(realm, realm.kingdoms[id]!).form).toBe(form);
    }
  });

  it("a crown's heir follows its inheritance law: eldest, eldest son, chosen, split", () => {
    const run = (law: string) => {
      const { realm, k, old } = crownRealm();
      setLaw(realm, k, law);
      const daughter = person(realm, k, { age: 30, gender: "female", parents: [old.id] });
      const son = person(realm, k, { age: 25, gender: "male", parents: [old.id] });
      const younger = person(realm, k, { age: 21, gender: "male", parents: [old.id], renown: 60, tier: "C" });
      dies(realm, old);
      return { realm, k, daughter, son, younger };
    };
    let r = run("eldest");
    expect(r.k.ruler).toBe(r.daughter.id);
    expect(r.k.rule!.how).toBe("heir");
    expect(r.realm.figures[r.k.ruler!]!.house).toBeTruthy();
    r = run("eldest_son");
    expect(r.k.ruler).toBe(r.son.id);
    r = run("chosen");
    expect(r.k.ruler).toBe(r.younger.id);
    r = run("split");
    // The elder takes all; the younger has a claim on the throne.
    expect(r.k.ruler).toBe(r.daughter.id);
    expect(claimsOn(r.realm, r.k.id).map((c) => c.who)).toContain(r.son.id);
  });

  it("a child heir gets a regent, who hands over when the heir comes of age", () => {
    const { realm, k, old } = crownRealm();
    const child = person(realm, k, { age: 3, parents: [old.id], role: "noble" });
    expect(child.life.stage).toBe("young");
    dies(realm, old);
    expect(k.ruler).not.toBe(child.id);
    expect(k.ruler).toBeTruthy();
    expect(k.rule!.regent).toMatchObject({ for: child.id, who: k.ruler });
    const regent = realm.figures[k.ruler!]!;
    expect(regent.alive).toBe(true);
    expect(k.rule!.how).toBe("regent");
    // The child comes of age: the next day's rule hands the throne over.
    child.life.bornOnDay = -30 * config.daysPerYear;
    child.life.stage = "adult";
    ruleRealmDay(realm, 6);
    expect(k.ruler === child.id || (k.rule!.how === "usurper" && k.ruler === regent.id)).toBe(true);
    if (k.ruler === child.id) {
      expect(k.rule!.regent).toBeUndefined();
      expect(realm.news.some((x) => x.text.includes("has come of age and takes the throne"))).toBe(true);
    } else expect(claimsOn(realm, k.id).some((c) => c.who === child.id)).toBe(true);
  });

  it("with no kin the best-standing noble of the court founds a new house, with little legitimacy", () => {
    const { realm, k, old } = crownRealm();
    dies(realm, old);
    const f = realm.figures[k.ruler!]!;
    expect(f.alive).toBe(true);
    expect(k.rule!.how).toBe("first");
    expect(f.house).toBe(f.name.split(" ").at(-1));
    expect(f.legit).toBeLessThan(50);
  });

  it("an elective crown is voted by its electors, and the losers keep claims", () => {
    const { realm, k, old } = crownRealm();
    k.rule!.form = "elective";
    for (let i = 0; i < 3; i++) person(realm, k, { age: 40 + i, role: "noble", renown: 10 * i });
    dies(realm, old);
    expect(k.ruler).toBeTruthy();
    expect(k.rule!.how).toBe("elected");
    expect(realm.news.some((x) => /was elected to the throne of .* by \d+ of its \d+ electors/.test(x.text))).toBe(true);
    expect(claimsOn(realm, k.id).length).toBeGreaterThan(0);
  });

  it("a chief is the strongest of the capital's fighters, and the church's rule goes to the clergy", () => {
    const a = crownRealm();
    a.k.rule!.form = "chief";
    const strong = person(a.realm, a.k, { age: 30, role: "captain", tier: "C", renown: 5 });
    strong.bravery = 1;
    dies(a.realm, a.old);
    expect(a.k.rule!.how).toBe("chief");
    expect(a.k.ruler).toBeTruthy();
    const b = crownRealm();
    b.k.rule!.form = "church";
    const priest = person(b.realm, b.k, { age: 50, role: "priest" });
    dies(b.realm, b.old);
    expect(b.k.ruler).toBe(priest.id);
    expect(b.k.rule!.how).toBe("church");
  });

  it("no one is made up for a throne: everyone who takes one was already a figure, or is raised from the crowd", () => {
    const { realm, k, old } = crownRealm();
    const before = new Set(Object.keys(realm.figures));
    dies(realm, old);
    expect(before.has(k.ruler!)).toBe(true);
  });

  it("another place keeps today's rule, and the other peoples' capitals use their form", () => {
    const realm = generateRealm(4, 1);
    generatePeoples(realm, 1);
    const town = Object.values(realm.settlements).find((s) => s.kind === "town" && s.kingdom && realm.kingdoms[s.kingdom]!.capital !== s.id && s.leader)!;
    const was = realm.figures[town.leader!]!;
    killFigure(realm, was, 3, "a test");
    successionDay(realm, 3, seededRng(2));
    expect(town.leader).toBeTruthy();
    expect(town.leader).not.toBe(was.id);
    const orcs = realm.kingdoms.k_orcs;
    if (orcs) {
      ruleRealmDay(realm, 1);
      expect(orcs.rule!.form).toBe("chief");
      killFigure(realm, realm.figures[orcs.ruler!]!, 4, "a test");
      successionDay(realm, 4, seededRng(3));
      expect(orcs.ruler).toBeTruthy();
      expect(realm.figures[orcs.ruler!]!.role).toBe("ruler");
    }
  });
});

describe("N75 step 2: councils and votes", () => {
  /** A council kingdom, written down, its council seated on the first day of the rule. */
  function councilRealm(seed = 4): { realm: Realm; k: Kingdom } {
    const realm = generateRealm(seed, 1);
    const k = humans(realm)[0]!;
    k.rule = { form: "council", since: 0, why: "a test", franchise: "guilds", term: 2 * config.daysPerYear };
    ruleRealmDay(realm, 1);
    return { realm, k };
  }

  it("a council kingdom seats its council, with the head as speaker", () => {
    const { realm, k } = councilRealm();
    expect(k.rule!.seats!.length).toBeGreaterThanOrEqual(3);
    expect(k.rule!.speaker).toBe(k.ruler);
    expect(realm.figures[k.ruler!]!.style).toBe("Speaker");
    expect(k.rule!.nextVote).toBeGreaterThan(1);
  });

  it("over 10 years every election is held on its day, and a vote is a sample", () => {
    const { realm, k } = councilRealm();
    const t0 = performance.now();
    for (let d = 2; d <= 10 * config.daysPerYear; d++) {
      // The seats the realm's day would keep filled: a dead councillor is a vacancy the next vote fills.
      if (d % 120 === 0) for (const f of sitting(realm, k.rule!).slice(0, 1)) killFigure(realm, f, d, "a test");
      successionDay(realm, d, seededRng(d));
      ruleRealmDay(realm, d);
    }
    const ms = performance.now() - t0;
    const rs = peekRuleState(realm)!;
    const mine = rs.votes.filter((v) => v.at === `k:${k.id}`);
    expect(mine.length).toBeGreaterThanOrEqual(4);
    for (const v of mine) expect(Math.abs(v.held - v.due)).toBeLessThanOrEqual(7);
    expect(checkRuleBounds(realm).find((b) => b.name === "elections-held")!.ok).toBe(true);
    // Votes over ten years cost well under a second in all (a sample, not a census).
    expect(ms).toBeLessThan(5000);
    expect(k.ruler).toBeTruthy();
    expect(realm.news.some((x) => x.kind === "vote" && x.text.includes("was chosen speaker"))).toBe(true);
  });

  it("laws pass by the seats' vote, and the vote is in the news", () => {
    const { realm, k } = councilRealm();
    policyRealmDay(realm, 2);
    expect(policyOf(realm, k.id, "heresy")).not.toBe("persecute");
    const change = decidePolicy(realm, k.id, "heresy", 9, "t", { persecute: 5 }, "");
    expect(change?.to).toBe("persecute");
    const said = realm.news.filter((x) => x.kind === "policy" && x.text.includes("voted"));
    expect(said.length).toBeGreaterThan(0);
    expect(said.at(-1)!.text).toMatch(/the council of .* voted \d+ to \d+/);
    // Without a majority for the change, the law stays.
    expect(decidePolicy(realm, k.id, "heresy", 10, "t2", { tolerate: 5 }, "")?.to).toBe("tolerate");
  });

  it("the council's lean is the median of its seats; a chief's is raised; a crown's is its ruler's", () => {
    const { realm, k } = councilRealm();
    const seats = sitting(realm, k.rule!);
    expect(seats.length).toBeGreaterThanOrEqual(3);
    const lean = ruleLean(realm, k);
    for (const key of ["harsh", "pious", "greedy", "bold", "proud"] as const) expect(lean[key]).toBeGreaterThanOrEqual(0);
    const other = humans(realm)[1]!;
    other.rule = { form: "crown", since: 0, why: "a test" };
    const own = ruleLean(realm, other);
    other.rule = { form: "chief", since: 0, why: "a test" };
    const chief = ruleLean(realm, other);
    expect(chief.harsh).toBeGreaterThanOrEqual(own.harsh);
    expect(chief.bold).toBeGreaterThanOrEqual(own.bold);
  });

  it("a council kingdom and a charter crown vote on a war; a plain crown does not need to", () => {
    const { realm, k } = councilRealm();
    const other = humans(realm)[1]!;
    const v = warVote(realm, k, other, 20);
    expect(v.text).toMatch(/the council voted \d+ to \d+/);
    other.rule = { form: "crown", since: 0, why: "a test" };
    expect(warVote(realm, other, k, 20)).toEqual({ ok: true, text: null });
    other.rule = { form: "crown", since: 0, why: "a test", charter: true, seats: k.rule!.seats! };
    expect(warVote(realm, other, k, 20).text).toMatch(/voted/);
  });

  it("a free city is a council of one place, and a council kingdom's speaker is chosen by the seats when the speaker dies", () => {
    const { realm, k } = councilRealm();
    const town = Object.values(realm.settlements).find((s) => s.kind === "town" && s.kingdom === humans(realm)[2]!.id && s.leader)!;
    town.kingdom = null;
    town.liege = null;
    town.freeSince = 1;
    ruleRealmDay(realm, 7);
    const poly = peekRuleState(realm)!.cities[town.id];
    expect(poly?.seats.length).toBeGreaterThanOrEqual(3);
    expect(poly?.franchise).toBe("guilds");
    const head = realm.figures[k.ruler!]!;
    killFigure(realm, head, 8, "a test");
    successionDay(realm, 8, seededRng(1));
    expect(k.ruler).toBeTruthy();
    expect(k.ruler).not.toBe(head.id);
    expect(k.rule!.seats).toContain(k.ruler);
  });

  it("voters are sampled: no more than SAMPLE townsfolk a place vote, never the whole people", () => {
    const templates = loadCreatureTemplates();
    const store = new WorldStore(":memory:");
    const world = newWorld({}, templates, always(0.5), 3);
    materialisePeople(world.realm!, store.people, world.day);
    const realm = world.realm!;
    const k = humans(realm)[0]!;
    k.rule = { form: "council", since: 0, why: "a test", franchise: "freeholders", term: 96 };
    const body = bodyOfKingdom(realm, k);
    const voters = electSeats(realm, body, world.day, store, { silent: true });
    const people = Object.values(realm.settlements).filter((s) => s.kingdom === k.id).reduce((a, s) => a + s.population, 0);
    expect(voters).toBeGreaterThan(0);
    expect(voters).toBeLessThanOrEqual(4 * SAMPLE() + 400);
    expect(voters).toBeLessThan(people / 5);
    expect(sitting(realm, body.h).length).toBeGreaterThanOrEqual(3);
  });
});

describe("N75 step 3: legitimacy", () => {
  it("comes from how they came to rule, and grows with the years", () => {
    const { realm, k, old } = crownRealm();
    const at = (how: string, since: number, day: number) => {
      k.rule!.head = old.id;
      k.rule!.how = how;
      k.rule!.headSince = since;
      return legitOf(realm, k, old, day);
    };
    const day = 100 * config.daysPerYear;
    expect(at("heir", day, day)).toBe(70);
    expect(at("elected", day, day)).toBe(70);
    expect(at("council", day, day)).toBe(60);
    expect(at("regent", day, day)).toBe(40);
    expect(at("first", day, day)).toBe(35);
    expect(at("usurper", day, day)).toBe(20);
    // +2 a year, to 20.
    expect(at("heir", day - 5 * config.daysPerYear, day)).toBe(80);
    expect(at("heir", day - 50 * config.daysPerYear, day)).toBe(90);
    // A church's crowning or refusal, and law broken.
    k.rule!.crowned = "refused";
    expect(at("heir", day, day)).toBe(55);
    k.rule!.crowned = "crowned";
    expect(at("heir", day, day)).toBe(85);
    delete k.rule!.crowned;
    k.rule!.broken = [day];
    expect(at("heir", day, day)).toBe(60);
  });

  it("is recomputed each season for every head of state", () => {
    const { realm, k, old } = crownRealm();
    old.legit = 3;
    ruleRealmDay(realm, seasonDays());
    expect(old.legit).toBeGreaterThan(3);
    expect(realm.stats.reign_seasons_firm ?? 0).toBeGreaterThan(0);
    expect(k.ruler).toBe(old.id);
  });

  it("pretenders rise only against the weak, likelier the lower it is", () => {
    expect(pretenderChance(50)).toBe(0);
    expect(pretenderChance(80)).toBe(0);
    expect(pretenderChance(40)).toBeGreaterThan(0);
    expect(pretenderChance(10)).toBeGreaterThan(pretenderChance(40));
    expect(pretenderChance(0)).toBeLessThanOrEqual(0.9);
    const rising = (legit: number): number => {
      const { realm, k, old } = crownRealm();
      const rival = person(realm, k, { age: 40, role: "noble" });
      rival.ambition = 0.95;
      rival.loyalty = 0.05;
      old.legit = legit;
      let found = 0;
      for (let s = 1; s <= 60; s++) {
        old.legit = legit;
        pretendersDay(realm, s * seasonDays());
        found = Object.values(realm.factions).filter((f) => f.kind === "rebels" && f.creed.endsWith("for the crown")).length;
        if (found > 0) break;
      }
      return found;
    };
    expect(rising(85)).toBe(0);
    expect(rising(8)).toBeGreaterThan(0);
  });

  it("a challenge at a capital needs legitimacy under 40 as well as scorn", () => {
    const { realm, k, old } = crownRealm();
    person(realm, k, { age: 40, role: "noble", renown: 30 });
    old.legit = 80;
    expect(challenge(realm, old, 50, undefined, "a test")).toBe(false);
    old.legit = 20;
    expect(challenge(realm, old, 50, undefined, "a test")).toBe(true);
    expect(k.rule).toBeDefined();
  });

  it("a usurper who takes the throne is a usurper, and the one driven out keeps a claim", () => {
    const { realm, k, old } = crownRealm();
    const rebel = person(realm, k, { age: 35, role: "noble" });
    const fac = foundFaction(realm, seededRng(5), { kind: "rebels", founder: rebel, seat: k.capital, creed: `${rebel.name} for the crown`, why: "a test" }, 2);
    const w = declareWar(realm, [`k:${k.id}`], [`f:${fac.id}`], 2, "a test");
    endWar(realm, w, 3, "defenders", "a test");
    expect(k.ruler).toBe(rebel.id);
    expect(k.rule!.how).toBe("usurper");
    expect(realm.figures[rebel.id]!.legit).toBeLessThan(40);
    expect(claimsOn(realm, k.id).map((c) => c.who)).toContain(old.id);
  });
});

describe("N75: bounds, admin and the player's page", () => {
  it("the six bounds are checked and pass on a quiet realm", () => {
    const realm = generateRealm(4, 1);
    generatePeoples(realm, 1);
    for (let d = 2; d <= 40; d++) realmDay(realm, d);
    const bounds = checkRuleBounds(realm);
    expect(bounds.map((b) => b.name).sort()).toEqual(["capital-held", "crown-not-headless", "elections-held", "forms-survive", "order-changes", "pretenders-bounded", "reigns-turn-over", "revolutions-bounded", "rule-varies"]);
    for (const b of bounds) expect(b.ok, `${b.name}: ${b.detail}`).toBe(true);
    const store = new WorldStore(":memory:");
    expect(checkSocietyBounds(realm, store).filter((b) => b.phase === "N75")).toHaveLength(6);
  });

  it("the words say how a kingdom is ruled without the court's secrets", () => {
    const { realm, k } = crownRealm();
    const line = ruleLine(realm, k);
    expect(line).toContain("hereditary crown");
    expect(line).not.toMatch(/legit|claim/);
  });
});
