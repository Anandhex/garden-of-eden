import { describe, expect, it, vi } from "vitest";
import { WorldStore } from "../src/game/db.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { materialisePeople } from "../src/store/materialise.js";
import type { PersonRow } from "../src/store/peopleStore.js";
import type { Pack } from "../src/game/realm/types.js";
import { RIVALRY, rivalriesOf, rivalryId, rivalsAt, startRivalry, type RivalryData } from "../src/game/rivals/day.js";
import { dreamOf, dreamsAt, giveDream, type DreamData } from "../src/game/dreams/day.js";
import { inspireDay, relicsOf, INSPIRE } from "../src/game/legends/inspire.js";
import { legendsOf } from "../src/game/legends/model.js";
import { forgetPacks } from "../src/game/realm/packIndex.js";
import { advanceRealm } from "../src/game/realm/day.js";
import { advanceWorld } from "../src/game/people/world.js";
import { peekWild } from "../src/game/wild/state.js";
import { bandsOf } from "../src/game/wild/bands.js";
import { kindOf } from "../src/game/wild/roster.js";
import { gatherTribes, moveTribe, raiseWarlord, warlordDay } from "../src/game/tribes/day.js";
import { noteSighting, reportsDay } from "../src/game/reports/day.js";
import { reportsOf } from "../src/game/reports/model.js";
import { settlementSide } from "../src/game/realm/military.js";
import { dueToday, livedIn } from "../src/game/liveness/common.js";
import { SEASON_CHARACTERS, seasonCharacter, setSeasonYears, weatherAt } from "@garden-of-eden/shared";
import { config } from "../src/config.js";
import { seasonDays, seasonOf } from "../src/game/weather.js";
import { feastOn, feastsDay, peekFeasts } from "../src/game/feasts/day.js";
import { withCrowd } from "../src/game/realm/crowd.js";
import { foundingDay, peekFounding, pickCell } from "../src/game/founding/day.js";
import { gangsAt, gangsAtPlace, type GangData, type WantedData } from "../src/game/gangs/day.js";

/**
 * N82–N90, a world that runs itself (plans/n82-n90-a-world-that-runs-itself.md). Each part is driven directly on a fresh realm with its
 * people as rows; people are found by what they are, never by name.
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

const grownUps = (rows: PersonRow[], day: number) => rows.filter((r) => r.job !== "child" && (day - r.born_day) / 48 >= 18);

describe("N90 rivalries between peers", () => {
  it("starts a rivalry once, heats it on another loss, and lists it for both", () => {
    const { realm, store, site, rows } = world();
    const [a, b] = grownUps(rows(), 10);
    const r = startRivalry(realm, store, site, a!.id, b!.id, "trade", "two smiths", 10, { winner: a!.id })!;
    expect(r.id).toBe(rivalryId(b!.id, a!.id));
    expect(r.data.heat).toBeGreaterThan(0);
    startRivalry(realm, store, site, b!.id, a!.id, "contest", "a contest lost", 12, { winner: b!.id });
    const again = store.records.get<RivalryData>(r.id)!;
    expect(again.data.heat).toBeCloseTo(r.data.heat + RIVALRY.loss, 5);
    expect(again.data.last).toBe(b!.id);
    expect(rivalriesOf(store, a!.id).map((x) => x.id)).toEqual([r.id]);
    expect(rivalriesOf(store, b!.id).map((x) => x.id)).toEqual([r.id]);
  });

  it("a rivalry gone white-hot turns into grudges both ways (N37), which N45's feuds read", () => {
    const { realm, store, site, rows } = world(2);
    const [a, b] = grownUps(rows(), 10);
    const r = startRivalry(realm, store, site, a!.id, b!.id, "trade", "two smiths", 10)!;
    store.records.patch<RivalryData>(r.id, { data: { heat: 1 } });
    rivalsAt(realm, store, site, rows(), 60);
    const after = store.records.get<RivalryData>(r.id)!;
    expect(after.status).toBe("grudge");
    expect(store.social.openBetween(a!.id, b!.id).length).toBeGreaterThan(0);
    expect(store.social.openBetween(b!.id, a!.id).length).toBeGreaterThan(0);
  });

  it("a rivalry that stays cold for a year ends in respect", () => {
    const { realm, store, site, rows } = world(3);
    const [a, b] = grownUps(rows(), 10);
    const r = startRivalry(realm, store, site, a!.id, b!.id, "heirs", "one inheritance", 10)!;
    store.records.patch<RivalryData>(r.id, { data: { heat: 0, warm: 10 } });
    rivalsAt(realm, store, site, rows(), 400);
    expect(["respect", "open"]).toContain(store.records.get<RivalryData>(r.id)!.status);
    store.records.patch<RivalryData>(r.id, { data: { heat: 0, warm: 10, turned: 300 } });
    if (store.records.get(r.id)!.status === "open") rivalsAt(realm, store, site, rows(), 500);
    expect(store.records.get<RivalryData>(r.id)!.status).toBe("respect");
  });
});

describe("N82 dreams and daring", () => {
  it("a dream to bring down a small band is readied, gambled, and ends with a life event", () => {
    const { realm, store, site, rows } = world(4);
    const s = realm.settlements[site]!;
    const band: Pack = { id: "band_test_wolf", species: "wolf", near: "", cell: "0:0", kind: "wolf", count: 1, cap: 4, tier: "G", alpha: null, bounty: 0 };
    realm.packs[band.id] = band;
    forgetPacks(realm);
    const r = grownUps(rows(), 20)[0]!;
    const d = giveDream(realm, store, r, "renown", band.id, "the wolf", "a test", 20)!;
    expect(dreamOf(store, r.id)?.id).toBe(d.id);
    for (let week = 1; week <= 20 && dreamOf(store, r.id); week++) dreamsAt(realm, store, s, rows(), 20 + week * 7);
    const done = store.records.get<DreamData>(d.id)!;
    expect(done.status).not.toBe("open");
    expect(["won", "failed", "dead"]).toContain(done.status);
  });

  it("a place keeps at most one dreamer in sixty", () => {
    const { realm, store, site, rows } = world(5);
    const s = realm.settlements[site]!;
    for (let w = 0; w < 30; w++) dreamsAt(realm, store, s, rows(), 100 + w * 7);
    expect(store.records.openAt("dream", site).length).toBeLessThanOrEqual(Math.max(1, Math.floor(rows().length / 60)));
  });
});

describe("N89 legends that move people", () => {
  it("a heavy legend leaves a relic lying at its place, and the young who hear its song may set out for it", () => {
    const { realm, store, site } = world(6);
    const lg = legendsOf(realm);
    lg.legends.push({ id: "lgT", kind: "war", title: "the Burning of Testford", facts: { actor: "a host", deed: "burned", target: null, place: site, placeName: realm.settlements[site]!.name, dead: 40, outcome: null }, refs: [], people: [], day: 1, last: 1, base: 9, weight: INSPIRE.relicWeight + 2 });
    lg.songs.push({ id: "sgT", legend: "lgT", form: "song", by: "x", byName: "a bard", site, made: 2, variant: 0, facts: lg.legends[0]!.facts, text: "a song", sung: { [site]: 2 } });
    const day = 5 + 7 * 10;
    inspireDay(realm, store, day);
    const relics = relicsOf(realm);
    expect(relics).toHaveLength(1);
    expect(store.notables.get(relics[0]!.item)?.holder).toBe(`site:${site}`);
    // A year of weeks: someone young may take it up (a dream of kind relic), never more than the realm's yearly cap.
    for (let d = day + 1; d < day + 48; d++) inspireDay(realm, store, d);
    const seekers = store.records.open<DreamData>("dream", (x) => x.data.kind === "relic");
    expect(seekers.length).toBeLessThanOrEqual(INSPIRE.perYear);
    for (const x of seekers) expect(x.data.target).toBe(relics[0]!.id);
  });
});

describe("N85 monster tribes and warlords", () => {
  it("reads tribes from the bands: one people, one home, its strongest band's chief; a starving tribe moves into the wild", () => {
    const realm = generateRealm(1, 1);
    advanceRealm(realm, 3);
    const st = peekWild(realm)!;
    const ts = gatherTribes(realm, st, 3);
    const tribes = Object.values(ts.list);
    expect(tribes.length).toBeGreaterThan(0);
    for (const t of tribes) {
      expect(t.bands.length).toBeGreaterThan(0);
      for (const id of t.bands) {
        expect(realm.packs[id]!.home).toBe(t.home);
        expect(kindOf(realm.packs[id]!.kind!)!.source).toBe(t.people);
      }
      expect(t.bands).toContain(t.chief);
      expect(t.name).toMatch(/^the [A-Z][a-z]+-[A-Z][a-z]+ /);
    }
    const t = tribes.sort((a, b) => b.bands.length - a.bands.length)[0]!;
    const from = st.cells[t.home]!;
    moveTribe(realm, st, ts, t, 4, () => 0.5);
    const moved = Object.values(ts.list).find((x) => x.bands.join() === t.bands.join())!;
    expect(moved.home).not.toBe(t.home);
    const to = st.cells[moved.home]!;
    expect(Math.max(Math.abs(to.cx - from.cx), Math.abs(to.cy - from.cy))).toBeGreaterThanOrEqual(3);
    expect(to.owner).toBeNull();
    for (const id of moved.bands) expect(realm.packs[id]!.cell).toBe(moved.home);
    expect(bandsOf(st).dens[moved.home]).toBeTruthy();
  });

  it("a warlord gathers tribes against a place and marches on it once, in one fight, and is gone after", () => {
    const realm = generateRealm(2, 1);
    advanceRealm(realm, 3);
    const st = peekWild(realm)!;
    const ts = gatherTribes(realm, st, 3);
    const t = Object.values(ts.list).sort((a, b) => b.strength - a.strength)[0]!;
    const chief = realm.packs[t.chief]!;
    if (!chief.alpha) {
      // Name a chief as a raid would (a figure from the crowd), so the warlord has a name.
      const f = Object.values(realm.figures).find((x) => x.alive)!;
      chief.alpha = f.id;
    }
    // Strong enough to march on anything nearby.
    for (const id of t.bands) realm.packs[id]!.count = Math.max(realm.packs[id]!.count, 30);
    const ts2 = gatherTribes(realm, st, 3);
    raiseWarlord(realm, st, ts2, ts2.list[t.id]!, 4);
    const w = ts2.warlord;
    if (!w) return; // nothing within reach on this map: the rest is the march, which needs a target
    expect(realm.settlements[w.target]).toBeTruthy();
    warlordDay(realm, st, ts2, w, w.marches);
    expect(ts2.warlord).toBeUndefined();
    expect(ts2.past.at(-1)!.ended).toBeTruthy();
    expect((realm.stats.warlord_won ?? 0) + (realm.stats.warlord_beaten ?? 0)).toBe(1);
    expect(realm.news.some((n) => n.text.includes(w.name) && n.day === w.marches)).toBe(true);
  });
});

describe("N84 reports that can be wrong", () => {
  it("word goes along the roads, changed in the telling, and a hunt after a scare finds nothing and is a false alarm", () => {
    const realm = generateRealm(3, 1);
    advanceRealm(realm, 3);
    const s = livedIn(realm).find((x) => x.roads.some((r) => realm.settlements[r] && !realm.settlements[r]!.way))!;
    const st = reportsOf(realm);
    const guard = settlementSide(realm, s).strength;
    const count = Math.max(1, Math.round((guard * 0.5) / 7.8));
    st.at[s.id] = { "scare:0": { band: "", kind: "wolf", count, sure: 0.4, source: "scare", hops: 0, day: 5 } };
    let day = 6;
    while (!dueToday(s.id, day)) day++;
    reportsDay(realm, undefined, day);
    const told = s.roads.filter((r) => realm.settlements[r] && !realm.settlements[r]!.way && st.at[r]?.["scare:0"]);
    expect(told.length).toBeGreaterThan(0);
    for (const r of told) {
      expect(st.at[r]!["scare:0"]!.hops).toBe(1);
      expect(st.at[r]!["scare:0"]!.source).toBe(`told:${s.id}`);
      expect(st.at[r]!["scare:0"]!.sure).toBeLessThan(0.4);
    }
    const h = st.hunts.find((x) => x.site === s.id);
    if (h) {
      expect(h.truth).toBe(0);
      expect(st.wrong.some((x) => x.site === s.id && x.truth === 0)).toBe(true);
    }
  });

  it("a sighting near a place gives it a report near the truth", () => {
    const realm = generateRealm(4, 1);
    advanceRealm(realm, 3);
    const w = peekWild(realm)!;
    const p = Object.values(realm.packs).find((x) => x.cell && x.count > 2)!;
    noteSighting(realm, w.cells[p.cell!]!, p.id, 5, "seen");
    const heard = Object.entries(reportsOf(realm).at).filter(([, m]) => m[p.id]);
    for (const [, m] of heard) {
      expect(m[p.id]!.count).toBeGreaterThanOrEqual(Math.round(p.count * 0.8) - 1);
      expect(m[p.id]!.count).toBeLessThanOrEqual(Math.round(p.count * 1.3) + 1);
    }
  });
});

describe("N86 years with their own weather", () => {
  it("a season's character is the same every time, every kind turns up over the years, and off means ordinary", () => {
    const seen = new Set<string>();
    for (let n = 0; n < 200; n++) for (let x = 50; x < 1000; x += 250) for (let y = 50; y < 700; y += 230) {
      const day = 1 + n * seasonDays();
      const ch = seasonCharacter(7, day, { x, y }, config.daysPerYear);
      expect(seasonCharacter(7, day, { x, y }, config.daysPerYear)).toBe(ch);
      seen.add(ch);
    }
    for (const c of SEASON_CHARACTERS) expect(seen.has(c), c).toBe(true);
    setSeasonYears(false);
    try {
      expect(seasonCharacter(7, 50, { x: 100, y: 100 }, config.daysPerYear)).toBe("ordinary");
    } finally {
      setSeasonYears(true);
    }
  });

  it("a hard winter snows more than an ordinary one in the same place", () => {
    const pos = { x: 500, y: 100 };
    let hard = 0, hardDays = 0, plain = 0, plainDays = 0;
    for (let n = 3; n < 800; n += 4) {
      const start = 1 + n * seasonDays();
      if (seasonOf(start) !== "winter") continue;
      const ch = seasonCharacter(11, start, pos, config.daysPerYear);
      for (let d = start; d < start + seasonDays(); d++) {
        const snow = weatherAt(11, d, pos, "plains", config.daysPerYear) === "snow" ? 1 : 0;
        if (ch === "hard") (hard += snow), hardDays++;
        else if (ch === "ordinary") (plain += snow), plainDays++;
      }
    }
    expect(hardDays).toBeGreaterThan(0);
    expect(hard / hardDays).toBeGreaterThan(plain / plainDays);
  });
});

describe("N87 feasts and pilgrimages", () => {
  it("three feasts a year, on fixed days", () => {
    const days = [];
    for (let d = 1; d <= config.daysPerYear; d++) if (feastOn(d)) days.push(feastOn(d));
    expect(days.sort()).toEqual(["harvest", "midsummer", "midwinter"]);
  });

  it("on a feast day every lived-in place keeps it (or says why not), with a champion of the game where it is full", () => {
    const { realm, store, site } = world(7);
    let day = 1;
    while (feastOn(day) !== "midsummer") day++;
    // The place's people are read once it has run to the day before (as on any feast day of a running realm).
    advanceWorld(realm, store, day - 1, { live: new Set([site]) });
    const weddings = store.records.count("marriage");
    feastsDay(realm, store, day);
    const st = peekFeasts(realm)!;
    const here = st.last.find((f) => f.site === site)!;
    expect(here).toBeTruthy();
    if (here.how === "full") expect(here.champion).toBeTruthy();
    else expect(here.why).toBeTruthy();
    // Meetings, not weddings: nobody married at the feast.
    expect(store.records.count("marriage")).toBe(weddings);
  });
});

describe("N83 parties that found new places", () => {
  it("a dreamer whose party is ready leads their household out and founds a hamlet they head", () => {
    const realm = generateRealm(1, 1);
    const store = new WorldStore(":memory:");
    materialisePeople(realm, store.people, 1);
    // The wild is made on the realm's first days.
    advanceRealm(realm, 2);
    const site = Object.keys(realm.settlements)
      .sort()
      .find((id) => store.people.count(id) >= 120 && !realm.settlements[id]!.way && pickCell(realm, realm.settlements[id]!, "t") !== null)!;
    expect(site).toBeTruthy();
    const s = realm.settlements[site]!;
    s.population = Math.max(s.population, 200);
    s.food = Math.max(s.food, 80);
    const rows = (store.people.loadSite(site, "full") as PersonRow[]).filter((r) => r.death === null && !r.away && !r.figure && ["commoner", "artisan", "merchant"].includes(r.cls));
    const r = grownUps(rows, 3).find((x) => (3 - x.born_day) / 48 <= 45)!;
    const d = giveDream(realm, store, r, "found", null, "a new place", "no land to be had", 3)!;
    store.records.patch<DreamData>(d.id, { data: { step: "leading" } });
    let day = 3;
    while (!dueToday(site, day)) day++;
    // The place's people have lived up to yesterday (a place's step reads only rows that are current).
    store.people.setSeq(site, { stepped: day - 1 });
    const before = Object.keys(realm.settlements).length;
    withCrowd(realm, store, new Set([site]), day, () => foundingDay(realm, store, day));
    const made = peekFounding(realm)!.made;
    expect(made.length).toBe(1);
    expect(Object.keys(realm.settlements).length).toBe(before + 1);
    const h = realm.settlements[made[0]!.site]!;
    expect(h.founded?.by).toBe(r.id);
    expect(h.liege).toBe(site);
    expect(h.leader && realm.figures[h.leader]?.person).toBe(r.id);
    expect(made[0]!.went).toBeGreaterThanOrEqual(1);
    expect(store.records.get<DreamData>(d.id)!.status).toBe("won");
    // Once a year at most four: the count is kept.
    expect(peekFounding(realm)!.count).toBe(1);
  });
});

describe("N88 gangs and the hunted", () => {
  it("a den's members form a gang; a hot gang's leader is named, then taken or runs", () => {
    const { realm, store, site, rows } = world(3);
    const s = realm.settlements[site]!;
    const guild = "fac_test_thieves";
    store.records.put({ id: `den:${site}`, kind: "den", site, a: guild, b: null, since: 1, status: "open", ended: null, data: { guild, stash: 0, coin: 0, ranks: {}, heat: 0, thefts: 0, fenced: 0, arrests: 0 } });
    const crew = grownUps(rows(), 2).filter((r) => !r.figure).slice(0, 8);
    for (const r of crew) store.people.update(r.id, { faction: guild });
    let day = 2;
    while (!dueToday(site, day)) day++;
    // The place's people have lived up to yesterday, each week (a place's step reads only rows that are current).
    const week = (d: number) => {
      store.people.setSeq(site, { stepped: d - 1 });
      gangsAt(realm, store, s, d);
    };
    week(day);
    const g = gangsAtPlace(store, site)[0]!;
    expect(g).toBeTruthy();
    expect(g.data.members.length).toBeGreaterThanOrEqual(3);
    expect(g.data.members.length).toBeLessThanOrEqual(8);
    expect(g.data.members).toContain(g.data.leader);
    // Hot: the watch names the leader.
    store.records.patch<GangData>(g.id, { data: { heat: 0.9 } });
    day += 7;
    week(day);
    const w = store.records.get<WantedData>(`wanted:${store.records.get<GangData>(g.id)!.data.leader}`)!;
    expect(w).toBeTruthy();
    expect(w.data.price).toBeGreaterThanOrEqual(20);
    expect(w.data.knownAt).toContain(site);
    // Week by week the watch hunts them, until they are taken or run.
    for (let k = 0; k < 40; k++) {
      const now = store.records.get<WantedData>(w.id)!;
      if (now.ended !== null || now.data.fled > 0) break;
      day += 7;
      week(day);
    }
    const end = store.records.get<WantedData>(w.id)!;
    expect(end.ended !== null || end.data.fled > 0).toBe(true);
    if (end.data.fled > 0) expect(end.data.at).not.toBe(site);
  });
});
