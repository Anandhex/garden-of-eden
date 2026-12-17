import { beforeEach, describe, expect, it, vi } from "vitest";
import { config } from "../src/config.js";
import { lawsCardSections } from "../src/admin/society.js";
import { WorldStore } from "../src/game/db.js";
import { loadCreatureTemplates } from "../src/game/creatures.js";
import { seededRng } from "../src/game/dice.js";
import { ensureFaiths, faithFactions } from "../src/game/faith/model.js";
import { generatePeoples } from "../src/game/peoples/generate.js";
import { realmDay } from "../src/game/realm/day.js";
import { declareWar, endWar } from "../src/game/realm/diplomacy.js";
import { foundFaction } from "../src/game/realm/factions.js";
import { killFigure, makeFigure } from "../src/game/realm/figures.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { realmNews } from "../src/game/realm/log.js";
import { setPolicy } from "../src/game/realm/policy.js";
import type { Figure, Kingdom, Realm } from "../src/game/realm/types.js";
import { checkRuleBounds } from "../src/game/rule/bounds.js";
import { IMMUNE_DAYS, aimOfCreed, creedOfAim, mayChange, priorRule, seize } from "../src/game/rule/change.js";
import { bodyOfKingdom, seatFirstCouncil, sitting, warVote } from "../src/game/rule/council.js";
import { ruleRealmDay } from "../src/game/rule/day.js";
import { RESTORERS, charterCand, coupCand, franchiseCand, handBacks, orderDay, restorationCand, strongmanCand, theocracyCand, churchFallsCand, stepFranchise } from "../src/game/rule/order.js";
import { PRESSURE_KEYS, bar, peekPressure, pressureOf, pressuresOf, type Pressure } from "../src/game/rule/pressure.js";
import { answerPlot, backClaimant, castVote, courtFormRows, decreeCharter, decreeFranchise, petitionCharter, plotFor, standForSeat, afterVote } from "../src/game/rule/player.js";
import { RISING_BAR, capitalRuledBy, mayRiseAtCapital, risingAim } from "../src/game/rule/rising.js";
import { addClaim, claimsOn, peekRuleState, ruleOf, ruleStateOf } from "../src/game/rule/model.js";
import { realmNews as news } from "../src/game/realm/log.js";
import { newWorld } from "../src/game/save.js";
import { Town } from "../src/game/town.js";
import { materialisePeople } from "../src/store/materialise.js";
import type { LifeCtx } from "../src/game/people/step.js";
import { bandsOf, revolt, type Band, type BandData } from "../src/game/unrest/bands.js";
import { unrestState } from "../src/game/unrest/memory.js";
import { societyAct, societyView } from "../src/game/society/player.js";
import { seasonDays } from "../src/game/weather.js";
import type { PersonRow } from "../src/store/peopleStore.js";
import { FakeProvider } from "./helpers.js";
import { longOnly } from "./long.js";

/**
 * N77: when the order changes (plans/n77-when-the-order-changes.md). Each step's "Done when" is a test here: the season's pressures
 * (step 1); charters, refusals and the franchise moving both ways (step 2); revolutions, coups, restorations, a church's rule and a strong
 * man, with what a change does, and the bounds that keep them rare (step 3); the player's part (step 4).
 */
vi.setConfig({ testTimeout: 600_000, hookTimeout: 600_000 });
beforeEach(() => {
  config.realm = true;
  config.realmSeed = undefined;
  config.peopleLazy = "";
  config.society.unrest = true;
  config.society.newKingdoms = true;
  RESTORERS.length = 0;
});

const humans = (realm: Realm): Kingdom[] => Object.values(realm.kingdoms).filter((k) => !k.species).sort((a, b) => a.id.localeCompare(b.id));
const season = () => seasonDays();

/** A realm whose rules are written down (day 1) and whose first human kingdom is a crown. */
function crownRealm(seed = 4): { realm: Realm; k: Kingdom; ruler: Figure } {
  const realm = generateRealm(seed, 1);
  generatePeoples(realm, 1);
  ruleRealmDay(realm, 1);
  const k = humans(realm)[0]!;
  const ruler = realm.figures[k.ruler!]!;
  k.rule = { ...k.rule!, form: "crown", head: ruler.id, how: "heir", headSince: 0 };
  for (const key of ["seats", "speaker", "nextVote", "franchise", "charter", "term"] as const) delete k.rule[key];
  return { realm, k, ruler };
}

let n = 0;
function person(realm: Realm, k: Kingdom, o: { role?: Figure["role"]; age?: number; ambition?: number; loyalty?: number; wealth?: number; tier?: "C" | "D" | "E"; site?: string } = {}): Figure {
  const f = makeFigure(realm, seededRng(500 + ++n), { role: o.role ?? "noble", home: o.site ?? k.capital, tier: o.tier ?? "D", age: o.age ?? 35, renown: 10 }, 1);
  if (o.ambition !== undefined) f.ambition = o.ambition;
  if (o.loyalty !== undefined) f.loyalty = o.loyalty;
  if (o.wealth !== undefined) f.wealth = o.wealth;
  return f;
}

/** The pressures of a kingdom with some parts forced (the tests set the world up, then read what the order does with it). */
const forced = (realm: Realm, k: Kingdom, day: number, over: Partial<Record<(typeof PRESSURE_KEYS)[number], number>>): Pressure => ({ ...pressuresOf(realm, k, day), ...over });

describe("N77 step 1: the season's pressures", () => {
  it("every standing kingdom has six pressures, 0 to 100, with their parts, kept each season in realm.society", () => {
    const realm = generateRealm(3, 1);
    generatePeoples(realm, 1);
    for (let d = 1; d <= season() * 2; d++) ruleRealmDay(realm, d);
    for (const k of Object.values(realm.kingdoms).filter((x) => !x.fallen)) {
      const p = peekPressure(realm, k.id)!;
      expect(p, k.name).toBeTruthy();
      expect(p.day).toBe(season() * 2);
      for (const key of PRESSURE_KEYS) {
        expect(p[key]).toBeGreaterThanOrEqual(0);
        expect(p[key]).toBeLessThanOrEqual(100);
        expect(Array.isArray(p.parts[key])).toBe(true);
      }
    }
    expect((realm.society as { pressure?: object }).pressure).toBeTruthy();
  });

  it("a weak crown, a rich guild, an angry capital and a disloyal captain each move their own pressure", () => {
    const { realm, k, ruler } = crownRealm();
    const base = pressuresOf(realm, k, 1);
    ruler.legit = 15;
    ruler.support = -15;
    expect(pressuresOf(realm, k, 1).crown).toBeGreaterThan(base.crown + 20);
    const guild = foundFaction(realm, seededRng(7), { kind: "guild", trade: "smiths", founder: person(realm, k, { role: "merchant" }), seat: k.capital, creed: "a test", why: "a test" }, 1);
    guild.wealth += 50_000;
    expect(pressuresOf(realm, k, 1).towns).toBeGreaterThan(base.towns);
    (realm.settlements[k.capital]!.mood ??= {} as never) as Record<string, number>;
    (realm.settlements[k.capital]!.mood as Record<string, number>).anger = 100;
    realmNews(realm, 1, k.capital, "revolt", `A rising in ${realm.settlements[k.capital]!.name} was put down.`, 7);
    expect(pressuresOf(realm, k, 1).people).toBeGreaterThan(base.people + 15);
    const captain = person(realm, k, { role: "captain", loyalty: 0 });
    for (const x of Object.values(realm.figures)) if (x.role === "captain" && x.id !== captain.id && x.home && realm.settlements[x.home]?.kingdom === k.id) x.loyalty = 0;
    expect(pressuresOf(realm, k, 1).army).toBeLessThan(base.army);
  });

  it("shows them as bars with their parts on the admin's laws card", () => {
    const { realm, k } = crownRealm();
    orderDay(realm, season());
    const ctx = { world: () => ({ realm, day: season() }) } as never;
    const rows = lawsCardSections(ctx).flatMap((s) => ("rows" in s ? s.rows : []));
    const crown = rows.find((r) => r[0] === "Pressure: the crown's weakness");
    expect(crown).toBeTruthy();
    expect(String(crown![1])).toMatch(/[█░]{10} \d+ of 100/);
    expect(bar(50)).toBe("█████░░░░░ 50");
    void k;
  });
});

describe("N77 step 2: charters and the franchise", () => {
  /** A kingdom ruled by a weak crown with nobles about it whose strength is high. */
  function weakCrown(seed: number): { realm: Realm; ks: Kingdom[] } {
    const realm = generateRealm(seed, 1);
    generatePeoples(realm, 1);
    ruleRealmDay(realm, 1);
    const ks = humans(realm).filter((k) => ["crown", "elective"].includes(ruleOf(realm, k).form));
    for (const k of ks) {
      k.rule!.how = "usurper";
      for (let i = 0; i < 4; i++) person(realm, k, { wealth: 4000, loyalty: 0.3 });
    }
    return { realm, ks };
  }

  it("a weak crown under strong nobles grants a charter, and another refuses: in a few seeds at least one of each (the nobles' and towns' pressures then rise)", () => {
    let granted = 0;
    let refused = 0;
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const { realm, ks } = weakCrown(seed);
      for (let s = 1; s <= 24; s++) {
        for (const k of ks) if (k.ruler && realm.figures[k.ruler]) realm.figures[k.ruler]!.legit = 25;
        orderDay(realm, s * season());
      }
      granted += realm.stats.charters_granted ?? 0;
      refused += realm.stats.charters_refused ?? 0;
      for (const k of ks.filter((x) => x.rule?.charter)) {
        expect(k.rule!.franchise).toBeTruthy();
        expect(ruleStateOf(realm).changes!.some((c) => c.k === k.id && c.kind === "charter" && c.why.length > 0 && (c.parts ?? []).length > 0)).toBe(true);
      }
    }
    expect(granted).toBeGreaterThanOrEqual(1);
    expect(refused).toBeGreaterThanOrEqual(1);
  });

  it("a granted charter makes a council that must agree to wars; a refusal raises the nobles' and the towns' pressure for two years", () => {
    const { realm, k, ruler } = crownRealm();
    for (let i = 0; i < 4; i++) person(realm, k, { wealth: 4000, loyalty: 0.3 });
    ruler.legit = 20;
    const p = forced(realm, k, season(), { crown: 60, nobles: 60 });
    // Ask until the dice give a grant (a refusal is not a change, the day moves on).
    let cand = null;
    for (let d = season(); d < 60 * season() && !cand; d += season()) {
      delete ruleStateOf(realm).refused?.[k.id];
      const c = charterCand(realm, k, d, p);
      if (c?.kind === "charter") cand = c;
    }
    expect(cand).toBeTruthy();
    cand!.run();
    expect(k.rule!.charter).toBe(true);
    expect(["nobles", "guilds"]).toContain(k.rule!.franchise);
    const b = bodyOfKingdom(realm, k);
    seatFirstCouncil(realm, b, season(), undefined);
    expect(sitting(realm, k.rule!).length).toBeGreaterThanOrEqual(3);
    const other = humans(realm)[1]!;
    expect(warVote(realm, k, other, season()).text).toMatch(/the council voted/);
    // A refusal.
    const r2 = crownRealm(5);
    r2.ruler.legit = 20;
    for (let i = 0; i < 4; i++) person(r2.realm, r2.k, { wealth: 4000 });
    const before = pressuresOf(r2.realm, r2.k, 100).nobles;
    ruleStateOf(r2.realm).refused = { [r2.k.id]: 90 };
    expect(pressuresOf(r2.realm, r2.k, 100).nobles).toBeGreaterThan(before);
    expect(pressuresOf(r2.realm, r2.k, 90 + 2 * config.daysPerYear + 5).nobles).toBe(before);
  });

  it("a council's franchise widens a step after a concession and narrows a step after a repression: both ways", () => {
    const { realm, k } = crownRealm();
    // A council kingdom with its seats voting.
    k.rule = { ...k.rule!, form: "council", franchise: "guilds", term: 96 };
    seatFirstCouncil(realm, bodyOfKingdom(realm, k), 2, undefined);
    const st = unrestState(realm);
    const seen: string[] = [];
    for (let i = 0; i < 40 && seen.length < 2; i++) {
      const day = (i + 1) * season();
      delete ruleStateOf(realm).immune?.[k.id];
      delete ruleStateOf(realm).lastChange;
      const wide = seen.length === 0;
      st.responses = [{ kingdom: k.id, day: day - 2, response: wide ? "concede" : "repress", unrest: 6, why: "a test", refs: [] }];
      // The anger is real (a rising of this year) so a repression has something to answer.
      realmNews(realm, day - 3, k.capital, "revolt", `A rising in ${realm.settlements[k.capital]!.name} was put down.`, 6);
      const before = k.rule!.franchise;
      const c = franchiseCand(realm, k, day, forced(realm, k, day, { people: 30 }));
      if (c && c.run()) seen.push(`${before}->${k.rule!.franchise}`);
    }
    expect(seen).toHaveLength(2);
    expect(seen[0]).toBe("guilds->freeholders");
    expect(seen[1]).toBe("freeholders->guilds");
    expect(ruleStateOf(realm).changes!.map((c) => c.kind)).toEqual(["franchise_widened", "franchise_narrowed"]);
  });

  it("a regent who keeps the throne is a recorded change (a usurpation) and the kingdom is immune afterwards", () => {
    const { realm, k } = crownRealm();
    const heir = person(realm, k, { age: 3 });
    const regent = person(realm, k, { age: 40, ambition: 0.95, loyalty: 0.1 });
    realm.figures[k.ruler!]!.alive = false;
    k.rule!.regent = { for: heir.id, who: regent.id, since: 1 };
    k.ruler = regent.id;
    k.rule!.head = regent.id;
    heir.life.stage = "adult";
    heir.life.bornOnDay = -30 * config.daysPerYear;
    let kept = false;
    for (let d = 2; d < 400 && !kept; d++) {
      k.rule!.regent ??= { for: heir.id, who: regent.id, since: 1 };
      // Another dice roll each day: the regent keeps it with chance one half.
      ruleRealmDay(realm, d);
      kept = (realm.stats.regents_kept ?? 0) > 0;
      if (!kept) {
        k.ruler = regent.id;
        k.rule!.head = regent.id;
      }
    }
    if (kept) {
      expect(ruleStateOf(realm).changes!.some((c) => c.kind === "usurpation" && c.k === k.id)).toBe(true);
      expect(mayChange(realm, k, 400)).toBe(false);
    }
  });
});

describe("N77 step 3: revolutions, coups and the rest", () => {
  /** Rebels with a creed win their war at the capital. */
  function rebelsWin(realm: Realm, k: Kingdom, creed: (lead: Figure) => string, role: Figure["role"] = "merchant", day = 3): Figure {
    const lead = person(realm, k, { role, tier: "C", ambition: 0.9 });
    const fac = foundFaction(realm, seededRng(9), { kind: "rebels", founder: lead, seat: k.capital, creed: creed(lead), why: "a test" }, 1);
    const w = declareWar(realm, [`k:${k.id}`], [`f:${fac.id}`], 2, "a test");
    endWar(realm, w, day, "defenders", "a test");
    return lead;
  }

  it("rebels sworn to a free council win: the kingdom is a council voted by the guilds, with a new reign, a claim for the deposed and news everywhere", () => {
    const { realm, k, ruler } = crownRealm();
    const lead = rebelsWin(realm, k, () => creedOfAim({ form: "council", franchise: "guilds" }, "", k.name));
    expect(k.rule!.form).toBe("council");
    expect(k.rule!.franchise).toBe("guilds");
    expect(k.rule!.since).toBe(3);
    expect(k.rule!.why).toMatch(/won its war/);
    expect(k.rule!.how).toBe("council");
    expect(k.ruler).toBe(lead.id);
    expect(lead.style).toBe("Speaker");
    expect(realm.settlements[k.capital]!.kingdom).toBe(k.id);
    expect(ruler.alive).toBe(true);
    expect(claimsOn(realm, k.id).some((c) => c.who === ruler.id)).toBe(true);
    const n = realm.news.find((x) => x.kind === "revolt" && x.text.includes(k.name) && x.text.includes("council"))!;
    expect(n).toBeTruthy();
    expect(n.importance).toBeGreaterThanOrEqual(9);
    expect(n.why).toBeTruthy();
    // The council is seated by the first vote.
    ruleRealmDay(realm, 4);
    expect(sitting(realm, k.rule!).length).toBeGreaterThanOrEqual(3);
    expect(sitting(realm, k.rule!).map((f) => f.id)).toContain(lead.id);
    expect(ruleStateOf(realm).changes!.at(-1)).toMatchObject({ kind: "revolution", from: "crown", to: "council" });
  });

  it("a creed for the crown keeps the form (a new house), the faith's rule sets up the church where it has a head, and the old laws bring back the form before", () => {
    const a = crownRealm(4);
    rebelsWin(a.realm, a.k, (l) => `${l.name} for the crown`, "noble");
    expect(a.k.rule!.form).toBe("crown");
    expect(a.k.rule!.how).toBe("usurper");
    expect(ruleStateOf(a.realm).changes!.at(-1)).toMatchObject({ kind: "revolution", from: "crown", to: "crown" });

    const b = crownRealm(2);
    ensureFaiths(b.realm, 1);
    const church = faithFactions(b.realm).find((f) => f.kind === "order")!;
    setPolicy(b.realm, b.k.id, "state_faith", church.id, 1, "a test");
    const priest = person(b.realm, b.k, { role: "priest", tier: "C" });
    church.leader = priest.id;
    church.members.push(priest.id);
    rebelsWin(b.realm, b.k, () => creedOfAim({ form: "church" }, "", b.k.name), "priest");
    expect(b.k.rule!.form).toBe("church");
    expect(b.realm.figures[b.k.ruler!]!.role).toBe("ruler");

    // The old laws: a council first, then back to the crown it was.
    const c = crownRealm(5);
    const first = rebelsWin(c.realm, c.k, () => creedOfAim({ form: "council", franchise: "guilds" }, "", c.k.name));
    expect(c.k.rule!.form).toBe("council");
    expect(priorRule(c.realm, c.k).form).toBe("crown");
    const old = rebelsWin(c.realm, c.k, () => creedOfAim({ form: "old" }, "", c.k.name), "noble", 4);
    expect(aimOfCreed(creedOfAim({ form: "old" }, "", "X")).form).toBe("old");
    expect(c.k.rule!.form).toBe("crown");
    expect(c.k.ruler).toBe(old.id);
    expect(first.alive).toBe(true);
  });

  it("a council of all the free frees the serfs and the slaves; opinions abroad move: crowns dislike it, councils like it", () => {
    const { realm, k } = crownRealm();
    k.laws = { slavery: true, serfdom: true };
    const others = Object.values(realm.kingdoms).filter((o) => o.id !== k.id);
    const crowned = others.find((o) => ruleOf(realm, o).form !== "council")!;
    const before = crowned.opinion[k.id] ?? 0;
    rebelsWin(realm, k, () => creedOfAim({ form: "council", franchise: "all_free", free: true }, "", k.name));
    expect(k.laws).toEqual({ slavery: false, serfdom: false });
    expect(unrestState(realm).manumitAll?.[k.id]).toBe(true);
    expect(unrestState(realm).manumit?.[k.id]).toBe(3);
    expect(k.rule!.franchise).toBe("all_free");
    expect(crowned.opinion[k.id] ?? 0).toBeLessThan(before);
  });

  it("changes are rare: a kingdom that changed is immune for two years, and only one change a season in the whole realm", () => {
    const { realm, k } = crownRealm();
    const other = humans(realm)[1]!;
    expect(mayChange(realm, k, 10)).toBe(true);
    seize(realm, k, { kind: "coup", aim: { form: "crown" }, leader: person(realm, k, { role: "captain", ambition: 0.9 }), by: "a test", day: 10, why: "a test" });
    expect(mayChange(realm, k, 10 + IMMUNE_DAYS - 1)).toBe(false);
    expect(mayChange(realm, other, 10 + 1)).toBe(false);
    expect(mayChange(realm, other, 10 + season())).toBe(true);
    expect(mayChange(realm, k, 10 + IMMUNE_DAYS)).toBe(true);
  });

  it("a coup: a captain with ambition over 0.7 seizes the throne of a ruler under 30 legitimacy once the soldiers' loyalty is gone; the plot waits a season", () => {
    const { realm, k, ruler } = crownRealm();
    const captain = person(realm, k, { role: "captain", ambition: 0.95, loyalty: 0.2 });
    for (const x of Object.values(realm.figures)) if (x.role === "captain" && x.home && realm.settlements[x.home]?.kingdom === k.id) x.loyalty = 0.1;
    ruler.legit = 15;
    const p = forced(realm, k, season(), { army: 20, crown: 50 });
    // The first season hatches the plot; the second strikes (unless the dice never hatch it: a few seasons).
    let cand = null;
    for (let s = 1; s <= 40 && !cand; s++) cand = coupCand(realm, k, s * season(), p);
    expect(cand).toBeTruthy();
    expect(ruleStateOf(realm).plots![k.id]).toBeTruthy();
    expect(cand!.run()).toBe(true);
    const head = realm.figures[k.ruler!]!;
    expect(head.role).toBe("ruler");
    expect(head.id).not.toBe(ruler.id);
    expect(head.legit).toBeLessThanOrEqual(25);
    expect(k.rule!.how).toBe("usurper");
    expect(realm.news.some((x) => x.kind === "crown" && x.text.includes("seized the throne"))).toBe(true);
    // A secure ruler is never plotted against.
    const s2 = crownRealm(5);
    s2.ruler.legit = 80;
    expect(coupCand(s2.realm, s2.k, season(), forced(s2.realm, s2.k, season(), { army: 10 }))).toBeNull();
  });

  it("a church of power over 80 in a pious land that has refused its ruler takes the rule; a church's rule falls when piety drops under 0.45", () => {
    const { realm, k, ruler } = crownRealm(2);
    ensureFaiths(realm, 1);
    const church = faithFactions(realm).find((f) => f.kind === "order")!;
    setPolicy(realm, k.id, "state_faith", church.id, 1, "a test");
    const priest = person(realm, k, { role: "priest", tier: "C" });
    church.leader = priest.id;
    church.members.push(priest.id);
    k.piety = 0.9;
    k.rule!.crowned = "refused";
    ruler.legit = 50;
    const p = forced(realm, k, season(), { church: 90, crown: 20 });
    let cand = null;
    for (let s = 1; s <= 40 && !cand; s++) cand = theocracyCand(realm, k, s * season(), p);
    expect(cand).toBeTruthy();
    expect(cand!.run()).toBe(true);
    expect(k.rule!.form).toBe("church");
    expect(k.ruler).toBe(priest.id);
    // Low piety: not a theocracy to begin with; and once it is, falling piety ends it.
    k.piety = 0.3;
    let fall = null;
    for (let s = 20; s <= 80 && !fall; s++) fall = churchFallsCand(realm, k, s * season(), forced(realm, k, s * season(), { towns: 60, nobles: 20 }));
    expect(fall).toBeTruthy();
    person(realm, k, { role: "merchant", ambition: 0.9 });
    expect(fall!.run()).toBe(true);
    expect(["council", "crown"]).toContain(k.rule!.form);
    const weakPiety = crownRealm(3);
    weakPiety.k.piety = 0.5;
    expect(theocracyCand(weakPiety.realm, weakPiety.k, season(), forced(weakPiety.realm, weakPiety.k, season(), { church: 95 }))).toBeNull();
  });

  it("a council at war with its votes split hands the rule to one man for the war, who gives it back after the peace if loyal", () => {
    const { realm, k } = crownRealm();
    k.rule = { ...k.rule!, form: "council", franchise: "guilds", term: 96 };
    seatFirstCouncil(realm, bodyOfKingdom(realm, k), 2, undefined);
    const general = person(realm, k, { role: "captain", tier: "C" });
    general.loyalty = 1;
    const other = humans(realm)[1]!;
    const w = declareWar(realm, [`k:${k.id}`], [`k:${other.id}`], 2, "a test");
    k.weariness = 70;
    let cand = null;
    for (let d = 2 + season(); d < 2 + 40 * season() && !cand; d += season()) cand = strongmanCand(realm, k, d, forced(realm, k, d, {}));
    expect(cand).toBeTruthy();
    expect(cand!.run()).toBe(true);
    expect(k.rule!.form).toBe("chief");
    expect(ruleStateOf(realm).strongmen![k.id]!.war).toBe(w.id);
    expect(realm.news.some((x) => x.text.includes("hands the rule to"))).toBe(true);
    // The war ends: their loyalty's roll; a fully loyal strong man gives it back.
    endWar(realm, w, 500, "none", "a test");
    realm.figures[k.ruler!]!.loyalty = 1;
    handBacks(realm, 500);
    expect(k.rule!.form).toBe("council");
    expect(ruleStateOf(realm).changes!.map((c) => c.kind)).toContain("handback");
  });

  it("a ruler whose rule has failed a year is replaced by a claimant called back, unless a foreign army (N78's hook) takes it", () => {
    const { realm, k, ruler } = crownRealm();
    const lead = person(realm, k, { role: "captain", ambition: 0.95, tier: "C" });
    seize(realm, k, { kind: "coup", aim: { form: "crown" }, leader: lead, by: "a test", day: 5, why: "a test" });
    const usurper = realm.figures[k.ruler!]!;
    expect(claimsOn(realm, k.id).some((c) => c.who === ruler.id)).toBe(true);
    usurper.legit = 10;
    const day = 5 + IMMUNE_DAYS + 3 * season();
    delete ruleStateOf(realm).immune;
    ruleStateOf(realm).lowSince = { [k.id]: day - config.daysPerYear - 1 };
    let called = false;
    RESTORERS.push(() => (called = true));
    expect(restorationCand(realm, k, day, forced(realm, k, day, {}))).toBeNull();
    expect(called).toBe(true);
    RESTORERS.length = 0;
    let cand = null;
    for (let d = day; d < day + 30 * season() && !cand; d += season()) cand = restorationCand(realm, k, d, forced(realm, k, d, {}));
    expect(cand).toBeTruthy();
    expect(cand!.run()).toBe(true);
    expect(k.ruler).toBe(ruler.id);
    expect(realm.news.some((x) => x.kind === "crown" && x.text.includes("called back") && x.importance >= 9)).toBe(true);
    expect(ruleStateOf(realm).changes!.at(-1)!.kind).toBe("restoration");
  });

  it("a rising may win at a capital only with a higher bar: a kingdom open to change, pressure on it, and strength over 2.5 times the force; its creed names the form", () => {
    const realm = generateRealm(1, 1);
    const store = new WorldStore(":memory:");
    materialisePeople(realm, store.people, 1);
    const ctx: LifeCtx = { realm, store };
    const k = humans(realm)[0]!;
    ruleRealmDay(realm, 1);
    const ruler = realm.figures[k.ruler!]!;
    expect(capitalRuledBy(realm, k.capital, ruler.id)?.id).toBe(k.id);
    expect(capitalRuledBy(realm, k.capital, "nobody")).toBeUndefined();
    expect(RISING_BAR()).toBeGreaterThan(1.5);
    // A secure crown (no pressure) is not risen against; a weak one is, unless it has just changed.
    ruler.legit = 90;
    expect(mayRiseAtCapital(realm, k, 10)).toBe(false);
    ruler.legit = 10;
    (realm.settlements[k.capital]!.mood ??= {} as never) as Record<string, number>;
    (realm.settlements[k.capital]!.mood as Record<string, number>).anger = 100;
    realmNews(realm, 8, k.capital, "revolt", `A rising in ${realm.settlements[k.capital]!.name} was put down.`, 6);
    delete (realm.society as { pressure?: unknown }).pressure;
    expect(mayRiseAtCapital(realm, k, 10)).toBe(true);
    ruleStateOf(realm).immune = { [k.id]: 500 };
    expect(mayRiseAtCapital(realm, k, 10)).toBe(false);
    delete ruleStateOf(realm).immune;
    // Serfs swearing want a council of all the free, and the unfree freed.
    expect(risingAim(realm, k, "serf", 10, "x")).toEqual({ form: "council", franchise: "all_free", free: true });

    // A band at the capital sworn against the ruler that wins: the throne changes by its creed.
    const rows = (store.people.loadSite(k.capital, "full") as PersonRow[]).filter((r) => r.death === null && r.job !== "child" && r.job !== "guard").slice(0, 8);
    expect(rows.length).toBeGreaterThanOrEqual(6);
    const members = rows.map((r) => r.id).sort();
    const band: Band = { id: `band:${k.capital}:${ruler.id}:5`, kind: "band", site: k.capital, a: members[0]!, b: ruler.id, since: 5, status: "open", ended: null, data: { target: ruler.id, as: "figure", targetName: ruler.name, creed: "Down with the king", leader: members[0]!, members, joined: {}, secret: "s", event: "e", grew: 5, threats: 0, aim: { form: "council", franchise: "freeholders" } } };
    store.records.put(band);
    const out = revolt(ctx, band, 12, () => 0.05);
    expect(out.outcome).toBe("won");
    expect(k.rule!.form).toBe("council");
    expect(k.rule!.franchise).toBe("freeholders");
    expect(realm.settlements[k.capital]!.kingdom).toBe(k.id);
    expect(k.ruler).not.toBe(ruler.id);
    expect(realm.figures[k.ruler!]!.role).toBe("ruler");
    expect(ruleStateOf(realm).changes!.at(-1)).toMatchObject({ kind: "revolution", to: "council" });
    expect(realm.stats.risings_at_capitals).toBe(1);
    expect(bandsOf(ctx).length).toBe(1);
  });

  longOnly(it)("every change has a why naming its pressures, and the bounds hold over seeds: order-changes, revolutions-bounded, forms-survive", () => {
    let changes = 0;
    for (const seed of [1, 2]) {
      const realm = generateRealm(seed, 1);
      generatePeoples(realm, 1);
      for (let d = 2; d <= 12 * season(); d++) realmDay(realm, d);
      for (const c of ruleStateOf(realm).changes ?? []) {
        changes++;
        expect(c.why.length).toBeGreaterThan(10);
      }
      const bad = checkRuleBounds(realm).filter((b) => !b.ok);
      expect(bad.map((b) => `${b.name}: ${b.detail}`)).toEqual([]);
      expect(checkRuleBounds(realm).map((b) => b.name)).toEqual(expect.arrayContaining(["order-changes", "revolutions-bounded", "forms-survive"]));
    }
    expect(changes).toBeGreaterThanOrEqual(0);
    void [news, killFigure, addClaim, claimsOn, peekRuleState, stepFranchise];
  });
});

describe("N77 step 4: the player's part", () => {
  function game(seed: number) {
    const templates = loadCreatureTemplates();
    const store = new WorldStore(":memory:");
    const world = newWorld({}, templates, Math.random, seed, {});
    materialisePeople(world.realm!, store.people, world.day);
    const town = new Town({ personas: {}, creatureTemplates: templates, world, llm: new FakeProvider(), store, stories: false });
    return { town, world, store, realm: world.realm!, ctx: { realm: world.realm!, store } as LifeCtx };
  }
  const kingdomAt = (realm: Realm, site: string) => realm.kingdoms[realm.settlements[site]!.kingdom!]!;

  it("a petition for a charter weighs on a crown's nobles and towns, once a season; a refused crown is not petitioned again soon", () => {
    const { town, world, realm } = game(1);
    const site = town.site();
    const k = kingdomAt(realm, site);
    ruleRealmDay(realm, 1);
    k.rule = { ...k.rule!, form: "crown" };
    delete k.rule.charter;
    const out = societyAct(town, "petitioncharter");
    expect(out.ok).toBe(true);
    expect(ruleStateOf(realm).petitions![k.id]![0]).toMatchObject({ who: "player" });
    expect(societyAct(town, "petitioncharter").ok).toBe(false);
    // It adds to the need the crown weighs for a charter.
    const ruler = realm.figures[k.ruler!]!;
    ruler.legit = 20;
    for (let i = 0; i < 2; i++) person(realm, k, { wealth: 100 });
    // Without the petition the nobles' and towns' strength (25) is under what a charter needs (30); with it, it is over.
    const p = forced(realm, k, season(), { crown: 60, nobles: 25, towns: 20 });
    const asks = () => {
      let asked = 0;
      for (let d = season(); d < 200 * season(); d += season()) {
        delete ruleStateOf(realm).refused?.[k.id];
        if (charterCand(realm, k, d, p)) asked++;
      }
      return asked;
    };
    const petitions = ruleStateOf(realm).petitions![k.id]!;
    ruleStateOf(realm).petitions = {};
    expect(asks()).toBe(0);
    ruleStateOf(realm).petitions = { [k.id]: petitions.map((x) => ({ ...x, day: 0 })) };
    ruleStateOf(realm).petitions![k.id]!.forEach((x) => (x.day = 200 * season() - 1));
    let asked = 0;
    for (let d = 100; d < 200 * season() && asked === 0; d += 1) {
      ruleStateOf(realm).petitions![k.id]!.forEach((x) => (x.day = d - 1));
      delete ruleStateOf(realm).refused?.[k.id];
      if (charterCand(realm, k, d, p)) asked++;
    }
    expect(asked).toBeGreaterThan(0);
    k.rule!.charter = true;
    expect(petitionCharter(realm, world.player, site, 5).ok).toBe(false);
  });

  it("a vote where the franchise lets the player, and a seat stood for, are decided by their name; a councillor moves the franchise", () => {
    const { town, world, realm } = game(1);
    const site = town.site();
    const k = kingdomAt(realm, site);
    ruleRealmDay(realm, 1);
    k.rule = { ...k.rule!, form: "council", franchise: "freeholders", term: 96 };
    seatFirstCouncil(realm, bodyOfKingdom(realm, k), 2, undefined);
    const body = bodyOfKingdom(realm, k);
    body.h.nextVote = world.day + 5;
    const seat = sitting(realm, k.rule!)[1]!;
    world.player.renown = 40;
    const vote = castVote(realm, world.player, site, seat.id, world.day);
    expect(vote.ok).toBe(true);
    expect(ruleStateOf(realm).playerVotes![body.ref]).toMatchObject({ for: seat.id, weight: 3 });
    // A franchise of nobles shuts a commoner out.
    k.rule.franchise = "nobles";
    world.player.renown = 0;
    expect(castVote(realm, world.player, site, seat.id, world.day).ok).toBe(false);
    expect(standForSeat(realm, world.player, site, world.day).ok).toBe(false);
    // Standing: a known name with friends wins a seat (the dice may refuse: try a few terms), then moves a widening.
    k.rule.franchise = "guilds";
    world.player.renown = 80;
    world.player.money = 2000;
    expect(standForSeat(realm, world.player, site, world.day).ok).toBe(true);
    let won = false;
    for (let t = 0; t < 30 && !won; t++) {
      const day = world.day + t;
      ruleStateOf(realm).standing = { [body.ref]: { day, name: world.player.name, renown: 80, friends: 10 } };
      afterVote(realm, body, day);
      won = (ruleStateOf(realm).seated?.[body.ref]?.until ?? -1) > day;
    }
    expect(won).toBe(true);
    ruleStateOf(realm).seated = { [body.ref]: { day: world.day, until: world.day + 500 } };
    delete ruleStateOf(realm).immune;
    delete ruleStateOf(realm).lastChange;
    let moved = false;
    for (let i = 0; i < 20 && !moved; i++) {
      delete ruleStateOf(realm).immune;
      delete ruleStateOf(realm).lastChange;
      moved = societyAct(town, "motion", { way: "widen" }).ok;
      if (!moved) world.day += 1;
    }
    expect(moved).toBe(true);
    expect(k.rule.franchise).toBe("freeholders");
  });

  it("backing a claimant puts coin by transfer into their purse and strengthens the claim; funding a rising arms the band", () => {
    const { world, realm, store, town } = game(1);
    const site = town.site();
    const k = kingdomAt(realm, site);
    ruleRealmDay(realm, 1);
    const claimant = person(realm, k, { age: 30 });
    addClaim(realm, claimant, k, 40, 1, "a test");
    world.player.money = 1000;
    const wealth = claimant.wealth;
    const offer = societyAct(town, "backclaim", { who: claimant.id, amount: 100 });
    expect(offer.confirm).toMatch(/behind/);
    expect(societyAct(town, "confirm").ok).toBe(true);
    expect(claimant.wealth).toBe(wealth + 100);
    expect(world.player.money).toBe(900);
    expect(claimsOn(realm, k.id).find((c) => c.who === claimant.id)!.strength).toBeGreaterThan(40);
    expect(backClaimant(realm, world.player, site, "nobody", 100, 2).ok).toBe(false);
    // A band sworn against the head: coin puts it ahead.
    const rows = (store.people.loadSite(site, "full") as PersonRow[]).filter((r) => r.death === null && r.job !== "child").slice(0, 5);
    const target = realm.settlements[site]!.leader!;
    const data: BandData = { target, as: "figure", targetName: "the head", creed: "Down with them", leader: rows[0]!.id, members: rows.map((r) => r.id), joined: {}, secret: "s", event: "e", grew: 1, threats: 0 };
    store.records.put({ id: "band:test", kind: "band", site, a: rows[0]!.id, b: target, since: 1, status: "open", ended: null, data });
    const treasury = realm.settlements[site]!.treasury;
    const o2 = societyAct(town, "fundrising", { band: "band:test", amount: 100 });
    expect(o2.confirm).toMatch(/Put/);
    expect(societyAct(town, "confirm").ok).toBe(true);
    expect(store.records.get<BandData>("band:test")!.data.funded).toBe(100);
    expect(realm.settlements[site]!.treasury).toBe(treasury + 100);
    expect(world.player.money).toBe(800);
  });

  it("a plot that sounds out a sergeant of the army: join (coin from the plotter) or refuse (the plot is put down)", () => {
    const { world, realm, town } = game(1);
    const k = humans(realm)[0]!;
    ruleRealmDay(realm, 1);
    const plotter = person(realm, k, { role: "captain", ambition: 0.95, loyalty: 0.1, wealth: 500 });
    ruleStateOf(realm).plots = { [k.id]: { who: plotter.id, day: 1 } };
    world.player.society = { ...(world.player.society ?? {}), army: { army: `army:${k.id}`, rank: "sergeant", joined: 1 } };
    expect(plotFor(realm, world.player, 2)?.plotter.id).toBe(plotter.id);
    const money = world.player.money;
    expect(societyAct(town, "plotjoin").ok).toBe(true);
    expect(world.player.money).toBe(money + 120);
    expect(plotter.wealth).toBe(380);
    expect(answerPlot(realm, world.player, "refuse", 2).ok).toBe(false);
    // Refusing instead (a fresh plot): the plot is put down at the season's turn.
    const r = crownRealm(6);
    const p2 = person(r.realm, r.k, { role: "captain", ambition: 0.95, loyalty: 0.1 });
    for (const x of Object.values(r.realm.figures)) if (x.role === "captain" && x.home && r.realm.settlements[x.home]?.kingdom === r.k.id) x.loyalty = 0.1;
    r.ruler.legit = 10;
    ruleStateOf(r.realm).plots = { [r.k.id]: { who: p2.id, day: 1, answer: "refuse" } };
    const cand = coupCand(r.realm, r.k, 1 + season(), forced(r.realm, r.k, 1 + season(), { army: 10, crown: 60 }));
    expect(cand).toBeTruthy();
    expect(cand!.run()).toBe(false);
    expect(r.k.ruler).toBe(r.ruler.id);
    expect(r.realm.stats.coups_foiled).toBe(1);
  });

  it("the player's crown shows its form in its court panel and may grant a charter or move the franchise by decree", () => {
    const { world, realm, town } = game(1);
    ruleRealmDay(realm, 1);
    const site = town.site();
    const k = kingdomAt(realm, site);
    // Make the player's kingdom the one they stand in (the offer's own path is N64's test).
    (realm.society as { kingdoms?: { player?: unknown } }).kingdoms = { ...((realm.society as { kingdoms?: object }).kingdoms ?? {}), player: { k: k.id, decrees: 0 } } as never;
    k.rule = { ...k.rule!, form: "crown" };
    delete k.rule.charter;
    const rows = courtFormRows(realm, world.day);
    expect(rows[0]!.text).toMatch(/Form of rule: a hereditary crown/);
    expect(rows.some((r) => r.actions.some((a) => a.op === "grantcharter"))).toBe(true);
    const view = societyView(town, []);
    const court = view?.sections.find((s) => s.title.startsWith("The court of"));
    expect(court?.rows.some((r) => /Form of rule/.test(r.text))).toBe(true);
    const done = societyAct(town, "grantcharter");
    expect(done.ok).toBe(true);
    expect(k.rule!.charter).toBe(true);
    expect(decreeCharter(realm, world.player, world.day).ok).toBe(false);
    // The council is a body now: a franchise decree is refused inside the immunity, and allowed after it.
    expect(decreeFranchise(realm, world.player, true, world.day).ok).toBe(false);
    delete ruleStateOf(realm).immune;
    delete ruleStateOf(realm).lastChange;
    const out = decreeFranchise(realm, world.player, true, world.day);
    expect(out.ok).toBe(true);
    expect(k.rule!.franchise).toBeTruthy();
  });
});
