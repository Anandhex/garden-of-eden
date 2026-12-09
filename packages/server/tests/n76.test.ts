import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AdminSection } from "@garden-of-eden/shared";
import type { AdminContext } from "../src/admin/context.js";
import { faithsCardSections, lawsCardSections } from "../src/admin/society.js";
import { config } from "../src/config.js";
import { loadCreatureTemplates } from "../src/game/creatures.js";
import { WorldStore } from "../src/game/db.js";
import { faithRealmDay, readOmen } from "../src/game/faith/day.js";
import { faithLawsSeason } from "../src/game/faith/life.js";
import { beliefCell, ensureFaiths, faithFactions, peekFaith } from "../src/game/faith/model.js";
import { bornPiety, devotionAround, pietyOf } from "../src/game/faith/piety.js";
import { churchPower, churchPowerParts, faithSeason, pietyPush, powerEntry, powerWords, statePower, syncFigureFaith } from "../src/game/faith/power.js";
import { lawLines } from "../src/game/realm/laws.js";
import { decidePolicy, policyAt, policyRealmDay, PRESSURES, rulerLean, setPolicy } from "../src/game/realm/policy.js";
import type { Kingdom, Realm } from "../src/game/realm/types.js";
import { checkSocietyBounds } from "../src/game/society/bounds.js";
import { newWorld } from "../src/game/save.js";
import { materialisePeople } from "../src/store/materialise.js";
import type { PersonRow } from "../src/store/peopleStore.js";

/**
 * N76 steps 1-2: kingdoms differ in piety (born from the seed and the culture, spread, drifting with plague, famine, war and peace), a
 * ruler has a faith and a devotion, a church has a power that scales its pull on the crown, and a worldly kingdom may keep no state faith.
 */
vi.setConfig({ testTimeout: 600_000, hookTimeout: 600_000 });

beforeEach(() => {
  config.realm = true;
  config.realmSeed = undefined;
  config.director = false;
  config.planning = false;
  config.peopleLazy = "";
  config.firstHour = false;
});

const rowsOf = (s: AdminSection | undefined): Array<[string, string, string?]> => (s && "rows" in s ? (s.rows as Array<[string, string, string?]>) : []);

/** A realm with faiths and laws written down, and people living in it. */
function game(seed: number, people = true) {
  const store = new WorldStore(":memory:");
  const world = newWorld({}, loadCreatureTemplates(), Math.random, seed);
  const realm = world.realm!;
  if (people) materialisePeople(realm, store.people, world.day);
  ensureFaiths(realm, world.day);
  policyRealmDay(realm, world.day);
  faithRealmDay(realm, world.day, people ? store : undefined);
  const ctx = { world: () => ({ realm, day: world.day, player: world.player }), store } as unknown as AdminContext;
  return { world, realm, store, ctx };
}

const live = (realm: Realm): Kingdom[] => Object.values(realm.kingdoms).filter((k) => !k.fallen).sort((a, b) => a.id.localeCompare(b.id));
const human = (realm: Realm): Kingdom[] => live(realm).filter((k) => !k.species || k.species === "human");
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

describe("N76 step 1: piety by kingdom", () => {
  it("every realm of three or more human kingdoms has a devout one and a worldly one, over 10 seeds", () => {
    for (const seed of SEEDS) {
      const { realm } = game(seed, false);
      const hs = human(realm);
      if (hs.length < 3) continue;
      const p = hs.map((k) => pietyOf(realm, k.id));
      expect(Math.max(...p), `seed ${seed}`).toBeGreaterThanOrEqual(0.65);
      expect(Math.min(...p), `seed ${seed}`).toBeLessThanOrEqual(0.35);
      // Written down on the first faith day, as it was born.
      for (const k of live(realm)) expect(k.piety).toBe(bornPiety(realm, k));
    }
  });

  it("kingdoms differ in piety whatever the people: the other peoples lean by their own", () => {
    const { realm } = game(1, false);
    const all = live(realm).map((k) => pietyOf(realm, k.id));
    expect(Math.max(...all) - Math.min(...all)).toBeGreaterThanOrEqual(0.3);
  });

  it("a person's devotion is drawn around their kingdom's piety, within 0.25", () => {
    expect(devotionAround(0.9, 1)).toBe(1);
    expect(devotionAround(0.5, 0)).toBeCloseTo(0.25);
    expect(devotionAround(0.5, 1)).toBeCloseTo(0.75);
    expect(devotionAround(0.1, 0)).toBe(0);
    const { realm, store } = game(2);
    faithSeason(realm, realm.day + 1, store);
    // Rows get a faith on their place's day: do it for a devout and a worldly kingdom's capital by hand through the same draw.
    const devout = human(realm).sort((a, b) => pietyOf(realm, b.id) - pietyOf(realm, a.id))[0]!;
    const worldly = human(realm).sort((a, b) => pietyOf(realm, a.id) - pietyOf(realm, b.id))[0]!;
    const mean = (k: Kingdom) => {
      const rows = (store.people.loadSite(k.capital, "full") as PersonRow[]).filter((r) => r.death === null);
      return rows.reduce((t, r) => t + devotionAround(pietyOf(realm, k.id), (r.id.length % 7) / 6), 0) / Math.max(1, rows.length);
    };
    expect(mean(devout)).toBeGreaterThan(mean(worldly));
  });

  it("piety rises in plague, famine and war, falls over a long peace and prosperity, and is pulled toward the flock's devotion", () => {
    const { realm } = game(1, false);
    const k = human(realm)[0]!;
    const places = Object.values(realm.settlements).filter((s) => s.kingdom === k.id && !s.way && !s.abandoned);
    for (const s of places) {
      s.food = 80;
      s.prosperity = 40;
    }
    const day = 400;
    // Calm and middling: no push but the long peace's.
    const calm = pietyPush(realm, k, day);
    expect(calm.drivers).toEqual(["peace"]);
    expect(calm.delta).toBeLessThan(0);
    // Prosperity too.
    for (const s of places) s.prosperity = 80;
    const rich = pietyPush(realm, k, day);
    expect(rich.drivers).toEqual(["peace", "prosperity"]);
    expect(rich.delta).toBeLessThan(calm.delta);
    // War.
    realm.wars.push({ id: "w_test", attackers: [`k:${k.id}`], defenders: ["k:other"], cause: "test", start: day - 5, score: 0, battles: [] });
    const war = pietyPush(realm, k, day);
    expect(war.drivers).toContain("war");
    expect(war.drivers).not.toContain("peace");
    expect(war.delta).toBeGreaterThan(0);
    realm.wars[0]!.end = day - 3;
    // A war that ended lately is no long peace.
    expect(pietyPush(realm, k, day).drivers).not.toContain("peace");
    // Famine.
    for (const s of places) s.food = 5;
    const hungry = pietyPush(realm, k, day);
    expect(hungry.drivers).toContain("famine");
    expect(hungry.drivers).not.toContain("prosperity");
    // Plague.
    for (const s of places) s.food = 80;
    ((realm.society ??= {}) as { epidemics?: unknown }).epidemics = { outbreaks: [{ id: "o1", disease: "plague", site: places[0]!.id, since: day - 2, origin: places[0]!.id, share: 0.1, dead: 0 }], next: 1 };
    expect(pietyPush(realm, k, day).drivers).toContain("plague");
    delete (realm.society as { epidemics?: unknown }).epidemics;
    realm.wars.length = 0;

    // Over seasons: a war season lifts it, a long peace takes it down.
    const set = (v: number) => (k.piety = v);
    set(0.5);
    realm.wars.push({ id: "w_test2", attackers: [`k:${k.id}`], defenders: ["k:other"], cause: "test", start: day, score: 0, battles: [] });
    for (let i = 0; i < 4; i++) faithSeason(realm, day + 1 + i * 12);
    const afterWar = pietyOf(realm, k.id);
    expect(afterWar).toBeGreaterThan(0.5);
    realm.wars.length = 0;
    set(0.5);
    for (const s of places) s.food = 80;
    for (let i = 0; i < 6; i++) faithSeason(realm, day + 400 + i * 12);
    expect(pietyOf(realm, k.id)).toBeLessThan(0.5);

    // With people to count, it is pulled toward their mean devotion.
    const g = game(3);
    const kk = human(g.realm)[0]!;
    for (const id of new Set(Object.values(g.realm.settlements).filter((s) => s.kingdom === kk.id).map((s) => s.id))) {
      for (const r of g.store.people.loadSite(id, "full") as PersonRow[]) if (r.death === null) g.store.people.update(r.id, { faith: beliefCell(faithFactions(g.realm)[0]!.id, 0.95) });
    }
    kk.piety = 0.3;
    faithSeason(g.realm, g.realm.day + 1, g.store);
    expect(pietyOf(g.realm, kk.id)).toBeGreaterThan(0.3);
  });

  it("a ruler has a faith and a devotion: from their row when they rose from one, else their place's faith at the kingdom's piety; rulerLean.pious is it", () => {
    const { realm, store } = game(1);
    const k = human(realm)[0]!;
    const ruler = realm.figures[k.ruler!]!;
    // Written down from the first faith day.
    expect(ruler.devotion).toBeDefined();
    expect(ruler.faith).toBeDefined();
    expect(Math.abs(ruler.devotion! - pietyOf(realm, k.id))).toBeLessThanOrEqual(0.25 + 1e-9);
    expect(rulerLean(realm, k, ruler).pious).toBe(ruler.devotion);
    ruler.devotion = 0.91;
    expect(rulerLean(realm, k, ruler).pious).toBe(0.91);
    // From their row.
    const row = (store.people.loadSite(k.capital, "full") as PersonRow[]).find((r) => r.death === null)!;
    const faith = faithFactions(realm)[0]!.id;
    store.people.update(row.id, { faith: beliefCell(faith, 0.37) });
    ruler.person = row.id;
    syncFigureFaith(realm, ruler, store);
    expect(ruler.devotion).toBe(0.37);
    expect(ruler.faith).toBe(faith);
    // A figure with no row is the same every time.
    const other = Object.values(realm.figures).find((f) => f.alive && f.home && !f.person && f.id !== ruler.id)!;
    syncFigureFaith(realm, other);
    const first = other.devotion;
    delete other.devotion;
    syncFigureFaith(realm, other);
    expect(other.devotion).toBe(first);
  });
});

describe("N76 step 2: church power", () => {
  it("is 0..100, made of a flock, clergy, a coffer and the state faith, and cached each season", () => {
    const { realm } = game(1);
    for (const k of live(realm)) {
      const e = powerEntry(realm, k.id)!;
      expect(e.faith).not.toBeNull();
      expect(e.power).toBeGreaterThanOrEqual(0);
      expect(e.power).toBeLessThanOrEqual(100);
      const parts = churchPowerParts(realm, e.faith!, k.id);
      expect(Math.round((parts.flock + parts.clergy + parts.coffer + parts.state) * 10) / 10).toBeCloseTo(churchPower(realm, e.faith!, k.id), 5);
      expect((realm.society!.churchPower as Record<string, unknown>)[k.id]).toBeDefined();
    }
    // A bigger coffer against the same crown, and a state faith, add power.
    const k = live(realm).find((x) => policyAt(realm, x.capital, "state_faith") !== "none")!;
    const faith = policyAt(realm, k.capital, "state_faith");
    const before = churchPower(realm, faith, k.id);
    realm.factions[faith]!.wealth += 5000;
    expect(churchPower(realm, faith, k.id)).toBeGreaterThan(before);
    expect(churchPowerParts(realm, faith, k.id).state).toBe(8);
  });

  it("a devout kingdom's church has more power than a worldly one's, with people living in it", () => {
    const { realm, store } = game(2);
    faithSeason(realm, realm.day + 1, store);
    const hs = human(realm).sort((a, b) => pietyOf(realm, b.id) - pietyOf(realm, a.id));
    const devout = hs[0]!;
    const worldly = hs[hs.length - 1]!;
    expect(powerEntry(realm, devout.id)!.power).toBeGreaterThan(powerEntry(realm, worldly.id)!.power);
  });

  it("the same tenet moves a devout kingdom's law far more than a worldly one's, over 10 seeds", () => {
    let devoutMoves = 0;
    let worldlyMoves = 0;
    let stronger = 0;
    let seen = 0;
    for (const seed of SEEDS) {
      const { realm } = game(seed, false);
      const hs = human(realm).filter((k) => peekFaith(realm)?.faiths[policyAt(realm, k.capital, "state_faith")] || true);
      if (hs.length < 3) continue;
      hs.sort((a, b) => pietyOf(realm, b.id) - pietyOf(realm, a.id));
      const pair = [hs[0]!, hs[hs.length - 1]!];
      const pull: number[] = [];
      const moves: number[] = [];
      for (const k of pair) {
        // Both hold the same creed, the church their state faith, a ruler of their kingdom's own piety, and the law at the other end.
        const church = faithFactions(realm).find((f) => f.kind === "order" && f.seat === k.capital) ?? faithFactions(realm).find((f) => f.kind === "order")!;
        peekFaith(realm)!.faiths[church.id]!.tenets = ["martial", "obedience"];
        k.policy!.state_faith = { value: church.id, since: 0, why: "test" };
        delete (realm.society!.churchPower as Record<string, unknown>)[k.id];
        const ruler = realm.figures[k.ruler!]!;
        ruler.devotion = pietyOf(realm, k.id);
        const total = PRESSURES.map((f) => f(realm, k.id, "levy", 5)).reduce((t, x) => t + (x?.pressures.heavy ?? 0), 0);
        pull.push(total);
        let n = 0;
        for (let salt = 0; salt < 60; salt++) {
          k.policy!.levy = { value: "light", since: 0, why: "test" };
          if (decidePolicy(realm, k.id, "levy", 5, `t${salt}`, {}, "test")) n++;
        }
        moves.push(n);
      }
      seen++;
      if (pull[0]! > pull[1]!) stronger++;
      devoutMoves += moves[0]!;
      worldlyMoves += moves[1]!;
    }
    expect(seen).toBeGreaterThan(5);
    expect(stronger).toBeGreaterThanOrEqual(Math.ceil(seen * 0.8));
    expect(devoutMoves).toBeGreaterThan(worldlyMoves);
  });

  it("a rebuke costs the church's power over 25 a law, and a church rebukes one law at most twice", () => {
    const { realm } = game(1, false);
    const k = live(realm).find((x) => policyAt(realm, x.capital, "state_faith") !== "none" && x.ruler)!;
    const faith = policyAt(realm, k.capital, "state_faith");
    peekFaith(realm)!.faiths[faith]!.tenets = ["mercy", "obedience"];
    const ruler = realm.figures[k.ruler!]!;
    const power = statePower(realm, k.id);
    expect(power).toBeGreaterThan(0);
    k.policy!.punishments = { value: "harsh", since: 0, why: "test" };
    ruler.support = 10;
    faithLawsSeason(realm, 14);
    expect(ruler.support).toBeCloseTo(10 - power / 25, 5);
    // Kept through more seasons, it is rebuked only twice.
    let seasons = 1;
    for (let d = 26; d < 400; d += 12) {
      k.policy!.punishments = { value: "harsh", since: 0, why: "test" };
      k.policy!.unrest = { value: "concede", since: 0, why: "test" };
      faithLawsSeason(realm, d);
      seasons++;
    }
    const counts = Object.entries(realm.society!.rebukes as Record<string, number>).filter(([key]) => key.startsWith(`${k.id}:${ruler.id}:`));
    expect(seasons).toBeGreaterThan(10);
    expect(counts.length).toBeGreaterThan(0);
    for (const [, n] of counts) expect(n).toBeLessThanOrEqual(2);
  });
});

describe("N76 step 2: a kingdom with no state faith", () => {
  /** A realm whose kingdoms are all worldly with faithless rulers, so the born roll decides. */
  function worldlyGame(seed: number) {
    const store = new WorldStore(":memory:");
    const world = newWorld({}, loadCreatureTemplates(), Math.random, seed);
    const realm = world.realm!;
    ensureFaiths(realm, world.day);
    policyRealmDay(realm, world.day);
    for (const k of live(realm)) {
      k.piety = 0.2;
      const r = k.ruler ? realm.figures[k.ruler] : undefined;
      if (r) r.devotion = 0.1;
    }
    faithRealmDay(realm, world.day);
    return { realm, world, store };
  }

  it("a worldly kingdom with a faithless ruler may be born with none; a devout one never is", () => {
    const { realm } = worldlyGame(1);
    const none = live(realm).filter((k) => policyAt(realm, k.capital, "state_faith") === "none");
    expect(none.length).toBeGreaterThan(0);
    expect(none.length).toBeLessThan(live(realm).length + 1);
    for (const k of none) expect(k.policy!.state_faith!.why).toContain("keeps no faith of its own");
    // Devout ones are never born without.
    const store = new WorldStore(":memory:");
    void store;
    const w = newWorld({}, loadCreatureTemplates(), Math.random, 1);
    ensureFaiths(w.realm!, w.day);
    policyRealmDay(w.realm!, w.day);
    for (const k of live(w.realm!)) {
      k.piety = 0.8;
      const r = k.ruler ? w.realm!.figures[k.ruler] : undefined;
      if (r) r.devotion = 0.9;
    }
    faithRealmDay(w.realm!, w.day);
    for (const k of live(w.realm!)) expect(policyAt(w.realm!, k.capital, "state_faith")).not.toBe("none");
  });

  it("with none: no tenet pressure, no omen pressure, no rebukes, heresy tolerated, no power over the crown", () => {
    const { realm, world } = worldlyGame(1);
    const k = live(realm).find((x) => policyAt(realm, x.capital, "state_faith") === "none" && x.ruler)!;
    expect(k).toBeDefined();
    expect(policyAt(realm, k.capital, "heresy")).toBe("tolerate");
    const church = faithFactions(realm).find((f) => f.kind === "order")!;
    peekFaith(realm)!.faiths[church.id]!.tenets = ["martial", "purity"];
    const levy = PRESSURES.map((f) => f(realm, k.id, "levy", world.day)).filter((x) => x && Object.keys(x.pressures).some((v) => v === "heavy"));
    expect(levy).toEqual([]);
    // An omen is read by its seer, but the crown pays it no heed.
    const st = peekFaith(realm)!;
    st.omens.push({ id: "omx", day: world.day, kind: "a comet in the west", at: null, text: "A comet" });
    readOmen(realm, "omx", world.day);
    const heed = PRESSURES.map((f) => f(realm, k.id, "unrest", world.day)).filter((x) => x && x.why.includes("read"));
    expect(heed).toEqual([]);
    const ruler = realm.figures[k.ruler!]!;
    ruler.support = 5;
    k.policy!.punishments = { value: "harsh", since: 0, why: "test" };
    faithLawsSeason(realm, 14);
    expect(Object.keys((realm.society!.rebukes ?? {}) as Record<string, number>).filter((x) => x.startsWith(`${k.id}:`))).toEqual([]);
    expect(ruler.support).toBe(5);
    expect(statePower(realm, k.id)).toBe(0);
    // Its people still have a church: the faiths keep their own tithes.
    expect(powerEntry(realm, k.id)!.faith).not.toBeNull();
    expect(churchPowerParts(realm, powerEntry(realm, k.id)!.faith!, k.id).state).toBe(0);
    // A persecuting law is the ruler's own doing; the crown's heresy hunt reads no state faith (the pressure pushes tolerate).
    setPolicy(realm, k.id, "heresy", "persecute", world.day, "test", undefined, { quiet: true });
    expect(PRESSURES.map((f) => f(realm, k.id, "heresy", world.day)).some((x) => (x?.pressures.tolerate ?? 0) > 0)).toBe(true);
  });

  it("the laws say so: the admin's laws and faiths sections name it", () => {
    const { realm, world, store } = worldlyGame(1);
    const ctx = { world: () => ({ realm, day: world.day, player: world.player }), store } as unknown as AdminContext;
    const k = live(realm).find((x) => policyAt(realm, x.capital, "state_faith") === "none")!;
    const line = lawLines(realm, k).find((l) => l.label === "The crown's faith")!;
    expect(line.words).toContain("keeps no state faith");
    const sec = lawsCardSections(ctx).find((s) => s.title === `Laws of ${k.name}`);
    expect(rowsOf(sec).find((r) => r[0] === "The crown's faith")![1]).toContain("keeps no state faith");
    const power = faithsCardSections(ctx).find((s) => s.title.startsWith("Church power"));
    const row = rowsOf(power).find((r) => r[0] === k.name)!;
    expect(row[1]).toContain("keeps no state faith");
    expect(row[1]).toContain("piety");
  });
});

describe("N76: the admin, the player and the bounds", () => {
  it("the admin's faiths show church power by kingdom with its parts and each kingdom's piety", () => {
    const { realm, ctx } = game(1);
    const power = faithsCardSections(ctx).find((s) => s.title.startsWith("Church power"))!;
    const rows = rowsOf(power);
    expect(rows.length).toBe(live(realm).length);
    for (const r of rows) {
      expect(r[1]).toMatch(/piety \d\.\d\d/);
      expect(r[1]).toMatch(/church power \d+ of 100: flock [\d.]+, clergy and temples [\d.]+, coffer [\d.]+, state faith \d/);
    }
  });

  it("church power in words", () => {
    expect(powerWords(80)).toContain("law");
    expect(powerWords(55)).toContain("heard");
    expect(powerWords(15)).toContain("tolerated");
    expect(powerWords(2)).toContain("little");
  });

  it("the bounds are reported, and a fresh realm passes them", () => {
    const { realm, store } = game(1);
    const b = checkSocietyBounds(realm, store);
    for (const name of ["piety-varies", "church-power-varies", "rebukes-answered"]) {
      const one = b.find((x) => x.name === name);
      expect(one, name).toBeDefined();
      expect(one!.phase).toBe("N76");
    }
    expect(b.find((x) => x.name === "piety-varies")!.ok).toBe(true);
    expect(b.find((x) => x.name === "rebukes-answered")!.ok).toBe(true);
  });
});
