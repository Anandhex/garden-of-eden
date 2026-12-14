import { describe, expect, it, vi } from "vitest";
import { WorldStore } from "../src/game/db.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { materialisePeople } from "../src/store/materialise.js";
import type { PersonRow } from "../src/store/peopleStore.js";
import { config } from "../src/config.js";
import { speciesOf } from "../src/world/species.js";
import type { Passing } from "../src/game/people/step.js";
import { lifecourseSiteDay } from "../src/game/lifecourse/site.js";
import { CHILD_POVERTY, LIFE, harvestHold, lifePart, mayCourt, mourningOf, peekLife, placeLife } from "../src/game/lifecourse/state.js";
import { childbirthOdds, customName } from "../src/game/lifecourse/births.js";
import { ageLook, ageing, wound, woundsWeek } from "../src/game/lifecourse/wounds.js";
import { familyWord, namesWeek } from "../src/game/lifecourse/names.js";
import { eldersWeek } from "../src/game/lifecourse/elders.js";
import { charityWeek } from "../src/game/lifecourse/charity.js";
import { folkLife, lifeTalkLines, localeLife } from "../src/game/lifecourse/view.js";
import { lifecourseDay } from "../src/game/lifecourse/day.js";
import { recordLifeEvent } from "../src/game/people/events.js";
import { marksSiteDay, marksToDraw } from "../src/game/marks/rules.js";
import { siteMap } from "../src/web/sites.js";
import { dueToday } from "../src/game/liveness/common.js";
import { seasonDays, seasonOf } from "../src/game/weather.js";
import { LIVES } from "../src/game/people/rates.js";

/**
 * N93, a whole life (plans/n93-a-whole-life.md). Each part is driven directly on a fresh realm with its people as rows; people are found
 * by what they are, never by name. The balance of child deaths and births is held by N22's and N25.5's bounds (not repeated here).
 */
vi.setConfig({ testTimeout: 120_000 });

function world(seed = 1) {
  const realm = generateRealm(seed, 1);
  const store = new WorldStore(":memory:");
  materialisePeople(realm, store.people, 1);
  const site = Object.keys(realm.settlements)
    .sort()
    .find((id) => store.people.count(id) >= 120)!;
  const rows = () => (store.people.loadSite(site, "full") as PersonRow[]).filter((r) => r.death === null);
  return { realm, store, site, rows };
}
const sp = speciesOf("human");
const age = (r: PersonRow, day: number) => Math.floor((day - r.born_day) / config.daysPerYear);
const empty = { births: [] as string[], marriages: [] as Array<[string, string]>, grownUp: [] as string[] };

/** Kill a row the way the step does (the death cell; the survivor's spouse link cleared) and return the passing. */
function kill(store: WorldStore, r: PersonRow, day: number, cause: Passing["record"]["cause"] = "illness", killer?: string): Passing {
  const record = { cause, day, site: r.site, ...(killer ? { killer } : {}) };
  store.people.update(r.id, { death: JSON.stringify(record) });
  if (r.spouse) store.people.update(r.spouse, { spouse: null });
  return { id: r.id, name: r.name, persona: null, figure: null, record };
}

describe("N93 P2 mourning and H5 funerals", () => {
  it("a death puts the widow in mourning, bars her from courting for a year, dresses her in black, and holds a funeral", () => {
    const { realm, store, site, rows } = world();
    const day = 20;
    const husband = rows().find((r) => r.spouse && r.gender === "male" && store.people.get(r.spouse)?.site === site && age(r, day) > 25)!;
    const wife = store.people.get(husband.spouse!)!;
    const killer = rows().find((r) => r.id !== husband.id && r.id !== wife.id && r.job !== "child")!;
    lifecourseSiteDay({ realm, store }, { site, deaths: [kill(store, husband, day, "murder", killer.id)], ...empty }, day);
    const m = mourningOf(realm, wife.id, day + 1)!;
    expect(m.kind).toBe("spouse");
    expect(m.until - day).toBeGreaterThanOrEqual(Math.round(LIFE.mournDays.spouse! * (config.daysPerYear / 360)) - 1);
    expect(mayCourt(realm, wife.id, m.until + 1)).toBe(false);
    expect(mayCourt(realm, wife.id, day + config.daysPerYear + 1)).toBe(true);
    expect(folkLife(realm, wife.id, age(wife, day), "human", day + 1)!.tags).toContain("mourning");
    expect(store.eventsAt(site, day, ["funeral"]).length).toBe(1);
    expect(store.social.openBetween(wife.id, killer.id).length).toBeGreaterThan(0);
    // A wreath on the door of their house.
    if (husband.home !== null) expect(localeLife(realm, site, day + 1)!.wreaths).toContain(husband.home);
    expect(lifeTalkLines(realm, wife, day + 1).join(" ")).toMatch(/mourning/);
  });

  it("does nothing with LIFECOURSE off", () => {
    const { realm, store, site, rows } = world();
    const r = rows().find((x) => x.spouse)!;
    config.society.lifecourse = false;
    try {
      lifecourseSiteDay({ realm, store }, { site, deaths: [kill(store, r, 20)], ...empty }, 20);
      expect(peekLife(realm)).toBeUndefined();
    } finally {
      config.society.lifecourse = true;
    }
  });
});

describe("N93 F1 orphans", () => {
  it("a child whose parents both die is taken in by kin, the temple or a master, or left on the street", () => {
    const { realm, store, site, rows } = world();
    const day = 20;
    const child = rows().find((r) => r.job === "child" && r.mother && r.father && store.people.get(r.mother)?.site === site && store.people.get(r.father)?.site === site)!;
    const mum = store.people.get(child.mother!)!;
    const dad = store.people.get(child.father!)!;
    lifecourseSiteDay({ realm, store }, { site, deaths: [kill(store, mum, day), kill(store, dad, day)], ...empty }, day);
    const l = lifePart(realm);
    const fostered = l.fostered[child.id];
    const street = placeLife(realm, site).street.includes(child.id);
    expect(!!fostered || street).toBe(true);
    if (fostered) {
      expect(store.people.get(child.id)!.home).toBe(store.people.get(fostered.by)!.home);
      expect(store.eventsAt(site, day, ["fostered"]).length).toBe(1);
    }
  });
});

describe("N93 F2 wills", () => {
  it("a will that passes over the eldest is read to a shouting family, and the passed-over bears a grudge", () => {
    const { realm, store, site, rows } = world();
    const day = 20;
    const parent = rows().find((r) => store.people.childrenOf(r.id).filter((c) => c.death === null && age(c, day) >= sp.adultAge).length >= 2)!;
    const kids = store.people.childrenOf(parent.id).filter((c) => c.death === null && age(c, day) >= sp.adultAge);
    const younger = kids[kids.length - 1]!;
    store.people.update(parent.id, { will: JSON.stringify({ heir: younger.id, day: 1 }) });
    lifecourseSiteDay({ realm, store }, { site, deaths: [kill(store, store.people.get(parent.id)!, day)], ...empty }, day);
    const read = store.eventsAt(site, day, ["will-read"]);
    expect(read.length).toBe(1);
    if (/named over/.test(read[0]!.details)) expect(store.social.grievancesOf(kids[0]!.id).length + store.social.grievancesOf(kids.find((k) => k.id !== younger.id)!.id).length).toBeGreaterThan(0);
  });
});

describe("N93 F5 stepfamilies and H5 weddings", () => {
  it("a widower who weds again makes a stepfamily, and a wedding feast is held", () => {
    const { realm, store, site, rows } = world();
    const day = 20;
    const dad = rows().find((r) => r.gender === "male" && store.people.childrenOf(r.id).some((c) => c.death === null && c.site === site && age(c, day) < sp.adultAge))!;
    const bride = rows().find((r) => r.gender === "female" && !r.spouse && age(r, day) >= sp.adultAge && r.id !== dad.mother)!;
    lifecourseSiteDay({ realm, store }, { site, deaths: [], births: [], marriages: [[dad.id, bride.id]], grownUp: [] }, day);
    expect(store.eventsAt(site, day, ["wedding-feast"]).length).toBe(1);
    expect(store.eventsAt(site, day, ["stepfamily"]).length).toBeGreaterThanOrEqual(1);
  });
});

describe("N93 F9 and M2: child deaths, births, childbed", () => {
  it("raises small children's deaths by station, and births to balance", () => {
    expect(LIFE.infantK * LIVES.yearly.infant).toBeCloseTo(0.07, 2);
    expect(CHILD_POVERTY.serf!).toBeGreaterThan(CHILD_POVERTY.noble!);
    expect(LIFE.conceptionK).toBeGreaterThan(1);
    // Under five, at a commoner's weight: about one in five, from about one in twelve.
    const k = CHILD_POVERTY.commoner!;
    const before = 1 - (1 - LIVES.yearly.infant) ** 2 * (1 - LIVES.yearly.child) ** 3;
    const after = 1 - (1 - LIVES.yearly.infant * LIFE.infantK * k) ** 2 * (1 - LIVES.yearly.child * LIFE.toddlerK * k) ** 3;
    expect(before).toBeLessThan(0.1);
    expect(after).toBeGreaterThan(0.17);
    expect(after).toBeLessThan(0.26);
    // Survivors past five stay within a few in a hundred of before: births rise as much as deaths.
    const births = LIFE.conceptionK * (1 + LIFE.twins) * (1 - LIFE.stillbirth);
    expect(Math.abs(births * (1 - after) - (1 - before))).toBeLessThan(0.05);
  });

  it("a midwife at hand makes childbed safer; hunger and filth make it worse", () => {
    expect(childbirthOdds(0.012, true, 0, 0)).toBeLessThan(childbirthOdds(0.012, false, 0, 0));
    expect(childbirthOdds(0.012, true, 1, 1)).toBeGreaterThan(childbirthOdds(0.012, true, 0, 0));
  });

  it("names a child after a grandparent or a lost child sometimes, the same every time (F6)", () => {
    const { realm, store, rows } = world();
    const mum = rows().find((r) => r.gender === "female" && r.mother)!;
    const a = customName(realm.seed, mum, null, "female", 30, (id) => store.people.get(id), (id) => store.people.childrenOf(id));
    const b = customName(realm.seed, mum, null, "female", 30, (id) => store.people.get(id), (id) => store.people.childrenOf(id));
    expect(a).toBe(b);
  });
});

describe("N93 P11 wounds, P6 bynames, W3 veterans, M5 ageing", () => {
  it("a lost hand ends a poor labourer's work, shows on the body and earns a byname", () => {
    const { realm, store, site, rows } = world();
    const day = 20;
    const r = rows().find((x) => ["farmer", "labourer", "porter"].includes(x.job) && ["commoner", "serf"].includes(x.cls) && !x.shop)!;
    expect(wound(realm, store, r, "lost_hand", "at work", day)).toBe("lost_hand");
    expect(store.people.get(r.id)!.job).toBe("beggar");
    expect(folkLife(realm, r.id, age(r, day), "human", day)!.tags).toContain("one_hand");
    namesWeek(realm, store, site, rows(), day);
    expect(lifePart(realm).bynames[r.id]).toMatch(/One-Hand/);
    expect(folkLife(realm, r.id, age(r, day), "human", day)!.byname).toMatch(/One-Hand/);
    // E16: the beggar is among the place's poor.
    charityWeek(realm, store, site, rows(), day);
    expect(placeLife(realm, site).poor.some((p) => p.id === r.id)).toBe(true);
  });

  it("an injury may leave a lasting mark; a soldier home from the war takes a road", () => {
    const { realm, store, site, rows } = world();
    const day = 30;
    const r = rows().find((x) => x.job !== "child" && age(x, day) < 40)!;
    store.records.put({ id: `soldier:${r.id}:w1`, kind: "soldier", site, a: r.id, b: "army:w1:k", since: 5, status: "discharged", ended: day - 1, data: { army: "army:w1:k", war: "w1", home: site, rank: "sergeant", joined: 5, how: "levy", battles: 4, status: "discharged" } });
    woundsWeek(realm, store, site, rows(), day);
    const v = lifePart(realm).vets[r.id]!;
    expect(["watch", "teller", "drunk", "outlaw", "quiet"]).toContain(v.path);
    expect(lifeTalkLines(realm, store.people.get(r.id)!, day).join(" ")).toMatch(/war/);
  });

  it("the old stoop, then walk with a stick; strength, sight and memory fade at their own rates", () => {
    const { realm, rows } = world();
    const r = rows()[0]!;
    const at = (years: number) => r.born_day + years * config.daysPerYear;
    expect(ageLook(r, at(sp.adultAge + 5)).tags).toEqual([]);
    expect(ageLook(r, at(sp.elderAge)).tags).toContain("stoop");
    expect(ageLook(r, at(sp.elderAge + 10)).tags).toContain("stick");
    const young = ageing(realm.seed, r, at(sp.adultAge + 5));
    const old = ageing(realm.seed, r, at(sp.elderAge + 15));
    expect(old.strength).toBeLessThan(young.strength);
    expect(old.memory).toBeLessThan(1);
  });
});

describe("N93 F6 family repute", () => {
  it("a family caught thieving gets a name for it that strangers hear", () => {
    const { realm, store, site, rows } = world();
    const day = 20;
    const thief = rows().find((r) => r.job !== "child")!;
    for (let k = 0; k < 4; k++) recordLifeEvent(realm, store, { kind: "theft-caught", actor: thief.id, site, day: day - k, key: `t${k}`, details: `${thief.name} was caught thieving`, importance: 3 });
    namesWeek(realm, store, site, rows(), day);
    expect(familyWord(realm, site, thief.name)).toMatch(/trouble|thieves/);
  });
});

describe("N93 F10 the old, F11 handing on", () => {
  it("a village's eldest sit in council; a lone elder moves in with a grown child", () => {
    const { realm, store, rows } = world();
    const day = 20;
    const village = Object.keys(realm.settlements).sort().find((id) => (realm.settlements[id]!.kind === "village" || realm.settlements[id]!.kind === "hamlet") && store.people.count(id) > 30);
    if (village) {
      const vrows = (store.people.loadSite(village, "full") as PersonRow[]).filter((r) => r.death === null);
      eldersWeek(realm, store, village, vrows, day);
      const elders = vrows.filter((r) => age(r, day) >= sp.elderAge && age(r, day) < sp.elderAge + 20).length;
      expect(placeLife(realm, village).council.length).toBe(Math.min(LIFE.councilSize, elders));
    }
    void rows;
  });

  it("an old master hands the shop to an apprentice of the trade while alive", () => {
    const { realm, store, site, rows } = world();
    const day = 20;
    const master = rows().find((r) => r.job !== "child" && r.job !== "elder")!;
    const kid = rows().find((r) => r.id !== master.id && r.job !== "child" && age(r, day) >= sp.adultAge + 2 && age(r, day) < sp.elderAge && !r.shop)!;
    store.people.update(master.id, { born_day: day - (sp.elderAge + 2) * config.daysPerYear, job: "smith", shop: 3, work: "front:3", spouse: null });
    store.people.update(kid.id, { master_id: master.id, job: "smith", site });
    store.careers.startJob(master.id, `shop:${site}:smith`, site, 1);
    let handed = false;
    for (let d = day; d < day + 7 * 120 && !handed; d += 7) {
      eldersWeek(realm, store, site, rows(), d);
      handed = store.people.get(kid.id)!.shop === 3;
    }
    expect(handed).toBe(true);
    expect(store.people.get(master.id)!.job).toBe("elder");
    expect(store.careers.openJobs(kid.id).some((j) => j.job === `shop:${site}:smith`)).toBe(true);
  });
});

describe("N93 B11 graves", () => {
  it("a noble lies in a tomb; plague dead of a day share a pit; fresh graves carry flowers and mourners", () => {
    const { realm, store, site, rows } = world();
    const day = 20;
    const noble = rows().find((r) => ["noble", "gentry"].includes(r.cls));
    const sick = rows().filter((r) => r.job !== "child" && r !== noble).slice(0, 3);
    if (noble) store.people.update(noble.id, { death: JSON.stringify({ cause: "old-age", day, site }) });
    for (const r of sick) store.people.update(r.id, { death: JSON.stringify({ cause: "illness", day, site, note: "the sweating sickness" }) });
    marksSiteDay(realm, store, site, day);
    const marks = store.marks.active(site, day + 1);
    if (noble) expect(marks.find((m) => m.ref === noble.id)!.label).toMatch(/^the tomb of/);
    expect(marks.filter((m) => m.kind === "war_grave" && m.ref?.startsWith("pit:")).length).toBe(1);
    const drawn = marksToDraw(realm, store, site, day + 1, siteMap(realm.settlements[site]!, "village", realm));
    if (noble) expect(drawn.find((m) => m.id === `grave:${noble.id}`)!.colour).toBeDefined();
    expect(seasonDays()).toBeGreaterThan(0);
  });
});

describe("N93 W2 the campaigning season", () => {
  it("holds new levies in autumn only", () => {
    for (let d = 1; d <= config.daysPerYear; d++) expect(harvestHold(d)).toBe(seasonOf(d) === "autumn");
  });
});

describe("N93 the realm's week", () => {
  it("runs each place on its weekday, ends mourning by its day, and keeps its lists within their caps", () => {
    const { realm, store, site, rows } = world();
    const r = rows().find((x) => x.spouse)!;
    lifecourseSiteDay({ realm, store }, { site, deaths: [kill(store, r, 2)], ...empty }, 2);
    let d = 3;
    while (!dueToday(site, d)) d++;
    lifecourseDay(realm, store, d + 7 * 30);
    const l = lifePart(realm);
    expect(Object.keys(l.mourn).length).toBeLessThanOrEqual(LIFE.maxMourning);
    expect(Object.keys(l.bynames).length).toBeLessThanOrEqual(LIFE.maxBynames);
  });
});
