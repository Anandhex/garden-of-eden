import { beforeEach, describe, expect, it, vi } from "vitest";
import { config } from "../src/config.js";
import { WorldStore } from "../src/game/db.js";
import { chronicleOf, legendLore } from "../src/game/legends/chronicle.js";
import { legendsDay, LEGENDS } from "../src/game/legends/day.js";
import { legendsOf, peekLegends, songsAt } from "../src/game/legends/model.js";
import { hearSongs } from "../src/game/legends/player.js";
import { advanceRealm } from "../src/game/realm/day.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { realmLore } from "../src/game/realm/lore.js";
import { realmNews } from "../src/game/realm/log.js";
import type { Realm, Settlement } from "../src/game/realm/types.js";
import { checkSocietyBounds } from "../src/game/society/bounds.js";
import { newWorld } from "../src/game/save.js";
import { loadCreatureTemplates } from "../src/game/creatures.js";
import { materialisePeople } from "../src/store/materialise.js";

/**
 * N68: legends, songs and the realm's history. A revolt becomes a legend with its facts, a song made by a real innkeeper and sung at an inn
 * within a season, its details drift as it is taken up along the roads (the legend keeps the truth), it names an era in the chronicle, a
 * place takes a name from it, and the people of a place years later have the era in their lore.
 */
vi.setConfig({ testTimeout: 600_000, hookTimeout: 600_000 });

beforeEach(() => {
  config.realm = true;
  config.realmSeed = undefined;
  config.society.legends = true;
});

/** A town with an inn and roads, picked the same way every time. */
function innTown(realm: Realm): Settlement {
  return Object.values(realm.settlements)
    .filter((s) => !s.abandoned && !s.way && (s.buildings.inn ?? 0) > 0 && s.roads.length >= 2 && s.kind === "town")
    .sort((a, b) => a.id.localeCompare(b.id))[0]!;
}

/** A realm with people's rows (for the innkeepers), and a revolt at a town on day `day`. */
function revoltWorld(seed: number, day: number, dead = 0) {
  const store = new WorldStore(":memory:");
  const world = newWorld({}, loadCreatureTemplates(), Math.random, seed);
  const realm = world.realm!;
  materialisePeople(realm, store.people, world.day);
  // Nothing else for the legends to take up: the news before the revolt is old.
  legendsOf(realm).scanned = day;
  const s = innTown(realm);
  const liege = s.liege ? realm.settlements[s.liege]! : s;
  realmNews(realm, day, s.id, "revolt", `The common folk of ${s.name} rose against ${liege.name} and won: the town is free.${dead ? ` ${dead} died in the fighting.` : ""}`, 9, [s.name, liege.name]);
  return { store, world, realm, s, liege };
}

describe("N68 step 1: legends from the biggest news", () => {
  it("a revolt that succeeded becomes a legend with its facts; small news doesn't", () => {
    const { realm, store, s, liege } = revoltWorld(1, 10, 9);
    realmNews(realm, 10, s.id, "tax", `${s.name} paid its taxes.`, 2, [s.name]);
    legendsDay(realm, 10, { store });
    const st = peekLegends(realm)!;
    expect(st.legends).toHaveLength(1);
    const l = st.legends[0]!;
    expect(l.kind).toBe("revolt");
    expect(l.title).toBe(`the ${s.name} Revolt`);
    expect(l.facts.place).toBe(s.id);
    expect(l.facts.target).toBe(liege.name);
    expect(l.facts.dead).toBe(9);
    expect(l.facts.outcome).toBe("the people won");
    // Ids come from the legends' own counter: the realm's shared one is untouched.
    const next = realm.next;
    legendsDay(realm, 11, { store });
    expect(realm.next).toBe(next);
  });
});

describe("N68 steps 2–3: songs, sung and drifting", () => {
  it("the revolt becomes a song made by a real innkeeper and sung at an inn within a season, and drifts as it spreads while the legend keeps the truth", () => {
    const { realm, store, s } = revoltWorld(1, 10, 9);
    const season = Math.floor(config.daysPerYear / 4);
    let made = -1;
    for (let d = 10; d <= 10 + season; d++) {
      legendsDay(realm, d, { store });
      if (made < 0 && peekLegends(realm)!.songs.length > 0) made = d;
    }
    expect(made).toBeGreaterThanOrEqual(10);
    const st = peekLegends(realm)!;
    const song = st.songs[0]!;
    // Made by the innkeeper of an inn town at or next to the revolt, and sung at that inn.
    const bard = store.people.get(song.by)!;
    expect(bard.job).toBe("innkeeper");
    expect(bard.site).toBe(song.site);
    expect((realm.settlements[song.site]!.buildings.inn ?? 0) > 0).toBe(true);
    expect([s.id, ...s.roads]).toContain(song.site);
    expect(songsAt(realm, song.site).map((x) => x.id)).toContain(song.id);
    expect(song.text).toContain(s.name);
    const truth = JSON.stringify(st.legends[0]!.facts);
    // Two seasons on: taken up along the roads, some versions drifted; the legend's facts are as they were.
    for (let d = 11 + season; d <= 10 + 4 * season; d++) legendsDay(realm, d, { store });
    const places = new Set(st.songs.flatMap((x) => Object.keys(x.sung)));
    expect(places.size).toBeGreaterThan(2);
    const variants = st.songs.filter((x) => x.variant > 0);
    expect(variants.length).toBeGreaterThan(0);
    expect(variants.every((v) => JSON.stringify(v.facts) !== truth && !!v.drift)).toBe(true);
    expect(JSON.stringify(st.legends[0]!.facts)).toBe(truth);
    // Different places sing different versions.
    const versions = new Set([...places].map((p) => st.songs.find((x) => x.sung[p] !== undefined)!.id));
    expect(versions.size).toBeGreaterThan(1);
    // A player at an inn where it is sung hears it, in the version sung there, once.
    const p = { name: "Wren", songs: undefined } as unknown as Parameters<typeof hearSongs>[1];
    const at = [...places].find((x) => (realm.settlements[x]!.buildings.inn ?? 0) > 0)!;
    const lines = hearSongs(realm, p, at, 60);
    expect(lines.length).toBe(1);
    expect(Object.keys(p.songs!)).toHaveLength(1);
    expect(hearSongs(realm, p, at, 61)).toHaveLength(0);
  });
});

describe("N68 steps 4–6: eras, names, and the past in people's lore", () => {
  it("the revolt names an era in the chronicle, a place takes a name from it, and years later the people of a place have the era in their lore", () => {
    const { realm, store, s } = revoltWorld(2, 10, 12);
    for (let d = 10; d <= 10 + config.daysPerYear; d++) legendsDay(realm, d, { store });
    const st = peekLegends(realm)!;
    const l = st.legends[0]!;
    expect(l.weight).toBeGreaterThanOrEqual(LEGENDS.eraAt);
    expect(st.eras.map((e) => e.name)).toContain(`the ${s.name} Revolt`);
    const ch = chronicleOf(realm, "truth", undefined, config.daysPerYear);
    expect(ch.find((x) => x.legend === l.id)?.era).toBe(`the ${s.name} Revolt`);
    // Twelve dead at the town: a feature of it is named for the revolt.
    expect(st.names[`site:${s.id}`]?.name).toBe("the Rebels' Square");
    // The player's chronicle has only what they know: nothing yet; then the song they heard, with where.
    expect(chronicleOf(realm, "player", {}, config.daysPerYear)).toHaveLength(0);
    // Years later: the era is in the lore of any place, the song where it is still sung.
    realm.day += 3 * config.daysPerYear;
    const lore = realmLore(realm, realm.settlements[s.id]!);
    expect(lore.some((e) => e.id.startsWith("realm.era_") && e.text.includes(`the ${s.name} Revolt`))).toBe(true);
    const far = Object.values(realm.settlements).find((x) => !x.abandoned && x.id !== s.id && !s.roads.includes(x.id))!;
    expect(legendLore(realm, far.id).some((e) => e.text.includes(`the ${s.name} Revolt`))).toBe(true);
  });
});

describe("N68 bounds", () => {
  it("over a year of the realm legends stay rare and drifting songs keep who or where", () => {
    const realm = generateRealm(1, 1);
    for (let d = 2; d <= config.daysPerYear; d++) advanceRealm(realm, d);
    const st = peekLegends(realm)!;
    expect(st.legends.length).toBeGreaterThan(0);
    expect(st.legends.length).toBeLessThanOrEqual(12);
    const store = new WorldStore(":memory:");
    const b = checkSocietyBounds(realm, store).filter((x) => x.phase === "N68");
    expect(b.map((x) => x.name).sort()).toEqual(["legends-rare", "songs-drift-not-explode"]);
    for (const x of b) expect(x.ok, `${x.name}: ${x.detail}`).toBe(true);
  });
});
