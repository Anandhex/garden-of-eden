import { beforeEach, describe, expect, it, vi } from "vitest";
import { runYears } from "../src/balance/run.js";
import { config } from "../src/config.js";
import { WorldStore } from "../src/game/db.js";
import { liveSites } from "../src/game/people/live.js";
import { withCrowd } from "../src/game/realm/crowd.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { pickStartSite } from "../src/game/realm/start.js";
import { ownWay, OWN_WAY, rowSuits } from "../src/game/office/recruit.js";
import { customaryDay, hallOf, keepsHall } from "../src/game/roles/customary.js";
import { CUSTOM_TRADES, hallCap, roleFor } from "../src/game/roles/rosters.js";
import { belongingShare, expeditionsPerYear } from "../src/game/society/belonging.js";
import { materialisePeople } from "../src/store/materialise.js";
import { peekExplore } from "../src/game/explore/model.js";
import { longOnly } from "./long.js";

/**
 * The user's ask of 2026-12-10: few explorers went out to find new places, and most commoners belonged to no merchant company, guild,
 * adventurers' lodge or association. Measured before (seeds 1–3, two years, everyone living): 5% of working townsfolk sworn to a trade
 * body, 1–2% in villages; 7–16 expeditions a year in the whole realm. The game runs on chance, so these are ranges across seeds.
 */
vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 });

beforeEach(() => {
  config.peopleLazy = "";
  config.realm = true;
  config.realmSeed = undefined;
  config.director = false;
});

describe("trade bodies kept by custom", () => {
  it("every trade has a body to join: crafts and the labouring hands too, and halls sized to the town", () => {
    expect(rowSuits({ kind: "guild", trade: "crafts" }, { job: "baker", id: "x", cls: "artisan", traits: null } as never)).toBe(true);
    expect(rowSuits({ kind: "association", trade: "labourers" }, { job: "porter", id: "x", cls: "commoner", traits: null } as never)).toBe(true);
    expect(rowSuits({ kind: "guild", trade: "merchants" }, { job: "innkeeper", id: "x", cls: "merchant", traits: null } as never)).toBe(true);
    const realm = generateRealm(1, 1);
    const capital = Object.values(realm.settlements).find((s) => s.kind === "capital")!;
    const hand = roleFor({ kind: "association", trade: "labourers" }, "labourer")!;
    // A capital's fellowship holds hundreds of hands, not a dozen.
    expect(hallCap(realm, capital.id, hand)).toBeGreaterThan(capital.population * 0.5);
    // Adventurers keep a hall's worth (their size is the board's, another thread's).
    const adv = roleFor({ kind: "guild", trade: "adventurers" }, "adventurer")!;
    expect(hallCap(realm, capital.id, adv)).toBeLessThan(20);
    // About one in five goes their own way.
    const ids = Array.from({ length: 2000 }, (_, i) => `p${i}`);
    const own = ids.filter((id) => ownWay(1, id)).length / ids.length;
    expect(own).toBeGreaterThan(OWN_WAY() - 0.05);
    expect(own).toBeLessThan(OWN_WAY() + 0.05);
  });

  it("each kingdom gets one body for each trade, with a hall in every town, and every founder is a tracked townsperson", () => {
    const realm = generateRealm(2, 1);
    const store = new WorldStore(":memory:");
    materialisePeople(realm, store.people, 1);
    const live = liveSites(realm, pickStartSite(realm, realm.seed), "all");
    for (let d = 2; d <= 2 + 2 * config.daysPerYear; d++) withCrowd(realm, store, live, d, () => customaryDay(realm, d));
    const custom = Object.values(realm.factions).filter((f) => f.custom && f.dissolved === undefined);
    expect(custom.length).toBeGreaterThan(0);
    for (const k of Object.keys(realm.kingdoms)) {
      for (const trade of CUSTOM_TRADES) {
        const bodies = custom.filter((f) => f.trade === trade && realm.settlements[f.seat!]?.kingdom === k);
        expect(bodies.length, `${trade} in ${k}`).toBeLessThanOrEqual(1);
      }
    }
    for (const s of Object.values(realm.settlements)) {
      if (!s.kingdom) continue;
      for (const trade of CUSTOM_TRADES) if (keepsHall(s, trade)) expect(hallOf(realm, s.id, trade), `${trade} at ${s.id}`).toBeDefined();
    }
    // Every founder rose from a row: an id, a person behind it.
    for (const f of custom) {
      const founder = realm.figures[f.leader!]!;
      expect(founder.person).toBeTruthy();
      expect(store.people.get(founder.person!)?.figure).toBe(founder.id);
    }
  });

  longOnly(it).each([1, 2, 3])("seed %i: most working townsfolk are sworn to a trade body within a year, and expeditions go out regularly", (seed) => {
    // The smallest town lives (its people rows, day by day): a slice with a town in it.
    const town = Object.values(generateRealm(seed, 1).settlements).filter((s) => s.kind === "town").sort((a, b) => a.population - b.population || a.id.localeCompare(b.id))[0]!;
    const r = runYears({ seed, years: 1, live: town.id });
    const b = belongingShare(r.realm, r.store, r.realm.day, new Set([town.id]));
    // Before: 5% of townsfolk. A fifth keep out, and newly grown hands take a while to be asked.
    expect(b.towns.working).toBeGreaterThan(100);
    expect(b.towns.share).toBeGreaterThan(0.55);
    expect(b.towns.share).toBeLessThan(0.9);
    const ex = expeditionsPerYear(r.realm, 1);
    // Before: 7–16 a year in a realm of about a hundred places.
    expect(ex.all).toBeGreaterThan(25);
    expect(ex.all).toBeLessThan(120);
    expect(ex.hunters).toBeGreaterThan(5);
    expect(ex.adventurers).toBeGreaterThanOrEqual(2);
    // Named hunters and adventurers lead the trips: every one of them a tracked figure.
    for (const e of peekExplore(r.realm)?.expeditions ?? []) for (const id of e.by ?? []) expect(r.realm.figures[id]).toBeDefined();
  });
});
