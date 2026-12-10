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
