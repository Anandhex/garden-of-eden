import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AdminSection } from "@garden-of-eden/shared";
import type { AdminContext } from "../src/admin/context.js";
import { faithsCardSections, lawsCardSections } from "../src/admin/society.js";
import { config } from "../src/config.js";
import { loadCreatureTemplates } from "../src/game/creatures.js";
import { WorldStore } from "../src/game/db.js";
import { faithRealmDay } from "../src/game/faith/day.js";
import { ensureFaiths, faithFactions, faithOfPlace, peekFaith } from "../src/game/faith/model.js";
import { seePlace } from "../src/game/known/day.js";
import { lawLines } from "../src/game/realm/laws.js";
import { policyKeysOf, policyRealmDay, setPolicy } from "../src/game/realm/policy.js";
import { newWorld } from "../src/game/save.js";
import { materialisePeople } from "../src/store/materialise.js";
import { playerJournal, playerLaws, playerPlaces } from "../src/view/known/pages.js";

/**
 * N74 step 1: every kingdom's laws and every faith are listed. The admin's "Laws of the realm" covers every key of `policyKeysOf` for every
 * kingdom, and "Faiths" every faith with its deity, teaching and holy site. The player reads a kingdom's laws posted in its places, and sees a
 * place's faith; what they read stays as read until they see the place again.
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

/** A section's rows (a section may be "unavailable" instead). */
const rowsOf = (s: AdminSection | undefined): Array<[string, string, string?]> => (s && "rows" in s ? (s.rows as Array<[string, string, string?]>) : []);

function game(seed: number) {
  const store = new WorldStore(":memory:");
  const world = newWorld({}, loadCreatureTemplates(), Math.random, seed);
  const realm = world.realm!;
  materialisePeople(realm, store.people, world.day);
  ensureFaiths(realm, world.day);
  policyRealmDay(realm, world.day);
  faithRealmDay(realm, world.day);
  const ctx = { world: () => ({ realm, day: world.day, player: world.player }), store } as unknown as AdminContext;
  return { world, realm, store, ctx };
}

describe("N74 step 1: the laws of the realm", () => {
  it("every kingdom's laws cover every key it has, in words", () => {
    const { realm, ctx } = game(1);
    const kingdoms = Object.values(realm.kingdoms).filter((k) => !k.fallen);
    const sections = lawsCardSections(ctx);
    expect(sections.length).toBe(kingdoms.length);
    for (const k of kingdoms) {
      const lines = lawLines(realm, k);
      expect(new Set(lines.flatMap((l) => l.keys))).toEqual(new Set(policyKeysOf(realm, k)));
      for (const l of lines) expect(l.words.length, `${k.name} ${l.label}`).toBeGreaterThan(3);
      const sec = sections.find((s) => s.title === `Laws of ${k.name}`)!;
      expect(rowsOf(sec).length).toBe(lines.length);
    }
  });

  it("a changed law shows with its why and is marked new", () => {
    const { realm, ctx, world } = game(1);
    const k = Object.values(realm.kingdoms).find((x) => !x.fallen)!;
    setPolicy(realm, k.id, "curfew", "dusk", world.day + 1, "a riot in the capital", world.day + 10, { quiet: true });
    world.day += 1;
    const row = rowsOf(lawsCardSections(ctx).find((s) => s.title === `Laws of ${k.name}`)).find((r) => r[0] === "Curfew")!;
    expect(row[1]).toContain("a curfew from dusk");
    expect(row[1]).toContain("a riot in the capital");
    expect(row[1]).toContain(`until day ${world.day + 9}`);
    expect(row[1]).toContain("[new]");
  });
});

describe("N74 step 1: the faiths", () => {
  it("lists every faith with its deity, teaching, holy site and crowns", () => {
    const { realm, ctx } = game(1);
    const faiths = faithFactions(realm);
    expect(faiths.length).toBeGreaterThan(0);
    const rows = rowsOf(faithsCardSections(ctx)[0]);
    expect(rows.length).toBe(faiths.length);
    const st = peekFaith(realm)!;
    for (const f of faiths) {
      const row = rows.find((r) => r[0] === f.name)!;
      expect(row[1]).toContain(st.faiths[f.id]!.deity);
      expect(row[1]).toContain("teaches");
      expect(row[1]).toContain("holy site");
    }
    // Each kingdom's church is some crown's faith.
    expect(rows.some((r) => r[1].includes("the crown's faith in"))).toBe(true);
  });
});

describe("N74 step 1: what the player reads", () => {
  it("reads the crown's laws posted in a place and sees its faith; the page keeps what was read", () => {
    const { world, realm } = game(1);
    const p = world.player;
    const home = p.site!;
    const k = realm.settlements[home]!.kingdom!;
    expect(playerLaws(realm, p, world.day)).toBeNull();
    seePlace(realm, p, home, world.day);
    const page = playerLaws(realm, p, world.day)!;
    expect(page.title).toBe("Laws you know");
    expect(page.rows[0]!.text).toContain(realm.kingdoms[k]!.name);
    expect(page.rows.some((r) => r.text.startsWith("Inheritance:"))).toBe(true);
    expect(playerJournal(realm, undefined, p, world.day, 48).some((x) => x.title === "Laws you know")).toBe(true);
    // The place's faith, as seen.
    if (faithOfPlace(realm, home)) expect(playerPlaces(realm, p, world.day).rows.find((r) => r.text.startsWith(`${realm.settlements[home]!.name} (as you saw it`))!.text).toContain("its faith");
    // A law changed after they read it: their page still shows what they read.
    const before = page.rows.find((r) => r.text.startsWith("Curfew:"))!.text;
    setPolicy(realm, k, "curfew", "dusk", world.day, "unrest", world.day + 10, { quiet: true });
    expect(playerLaws(realm, p, world.day)!.rows.find((r) => r.text.startsWith("Curfew:"))!.text).toBe(before);
    seePlace(realm, p, home, world.day);
    expect(playerLaws(realm, p, world.day)!.rows.find((r) => r.text.startsWith("Curfew:"))!.text).toContain("dusk");
  });
});
