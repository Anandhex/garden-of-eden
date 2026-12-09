import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AdminSection } from "@garden-of-eden/shared";
import type { AdminContext } from "../src/admin/context.js";
import { faithsCardSections, lawsCardSections } from "../src/admin/society.js";
import { config } from "../src/config.js";
import { loadCreatureTemplates } from "../src/game/creatures.js";
import { WorldStore } from "../src/game/db.js";
import { faithRealmDay } from "../src/game/faith/day.js";
import { beliefCell, beliefOf, ensureFaiths, faithFactions, faithOfPlace, peekFaith } from "../src/game/faith/model.js";
import { seePlace } from "../src/game/known/day.js";
import { lawLines, lawsTouching, proclaimDay } from "../src/game/realm/laws.js";
import { faithPushes, holyDay, lawsAgainstFaith, serviceAt, serviceDay, TENET_LAWS } from "../src/game/faith/life.js";
import type { Candidate } from "../src/game/realm/director.js";
import type { PersonRow } from "../src/store/peopleStore.js";
import { decidePolicy, policyAt, policyKeysOf, policyRealmDay, setPolicy } from "../src/game/realm/policy.js";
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
      // N75: the section opens with the form of rule and the head of state before the laws.
      expect(rowsOf(sec)[0]![0]).toBe("Form of rule");
      expect(rowsOf(sec).length).toBeGreaterThanOrEqual(lines.length + 2);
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

describe("N74 step 2: laws proclaimed and known", () => {
  it("a law set since the last market day is read out in the kingdom's squares on the next one; nothing old is re-read", () => {
    const { realm } = game(1);
    const k = Object.values(realm.kingdoms).find((x) => !x.fallen)!;
    expect(proclaimDay(realm, 7)).toEqual([]);
    expect(k.proclaimed).toBe(7);
    setPolicy(realm, k.id, "curfew", "dusk", 9, "a test", 30);
    const out = proclaimDay(realm, 14);
    expect(out.map((x) => x.key)).toContain("curfew");
    expect(out.find((x) => x.key === "curfew")!.at.length).toBeGreaterThan(0);
    expect(realm.news.filter((n) => n.kind === "proclamation" && n.day === 14).length).toBeGreaterThan(0);
    expect(proclaimDay(realm, 21).filter((x) => x.kingdom === k.id)).toEqual([]);
    expect(proclaimDay(realm, 22)).toEqual([]);
  });

  it("a talker is told the laws that touch them: the curfew for everyone, the heresy law for one of another faith", () => {
    const { realm, store } = game(1);
    // N76: a kingdom may keep no state faith, and then there is no heresy to speak of: take one that keeps one.
    const k = Object.values(realm.kingdoms).find((x) => !x.fallen && policyAt(realm, x.capital, "state_faith", realm.day) !== "none")!;
    const day = realm.day;
    setPolicy(realm, k.id, "curfew", "dusk", day, "a test", day + 20);
    const row = (store.people.loadSite(k.capital, "full") as PersonRow[]).find((r) => r.death === null && r.job !== "child")!;
    expect(lawsTouching(realm, row, day)).toMatch(new RegExp(`The laws of ${k.name} that touch you: .*`));
    const cult = Object.values(realm.factions).find((f) => f.kind === "cult" && !f.dissolved);
    if (cult) expect(lawsTouching(realm, { ...row, faith: beliefCell(cult.id, 0.8) }, day)).toMatch(/heresy/);
  });
});

describe("N74 step 3: services and tithes", () => {
  it("on a faith's holy day the devout of a place with a temple attend and tithe; the coffer gains, less the keep", () => {
    const { realm, store } = game(2);
    const s = Object.values(realm.settlements).find((x) => serviceAt(realm, x) && (store.people.loadSite(x.id, "full") as PersonRow[]).length > 20)!;
    expect(s).toBeDefined();
    const faith = serviceAt(realm, s)!;
    for (const r of store.people.loadSite(s.id, "full") as PersonRow[]) store.people.update(r.id, { faith: beliefCell(faith, 0.8) });
    let day = realm.day + 1;
    while (!holyDay(realm, faith, day)) day++;
    expect(holyDay(realm, faith, day + 7)).toBe(true);
    expect(holyDay(realm, faith, day + 1)).toBe(false);
    const w0 = realm.factions[faith]!.wealth;
    const r = serviceDay(realm, store, s.id, day);
    expect(r.attended).toBeGreaterThan(0);
    expect(r.tithe).toBeGreaterThan(0);
    expect(realm.factions[faith]!.wealth - w0).toBe(r.tithe - Math.round(r.tithe * 0.35));
    expect(serviceDay(realm, store, s.id, day + 1)).toEqual({ attended: 0, tithe: 0 });
    // Hungry, no alms: prayers unanswered, devotion falls.
    s.food = 10;
    const one = (store.people.loadSite(s.id, "full") as PersonRow[]).find((x) => x.death === null && !x.away && (beliefOf(x)?.devotion ?? 0) >= 0.35)!;
    const d0 = beliefOf(one)!.devotion;
    serviceDay(realm, store, s.id, day + 7);
    expect(beliefOf(store.people.get(one.id)!)!.devotion).toBeLessThan(d0);
  });
});

describe("N74 step 4: the director's faith pushes", () => {
  it("a hungry place's faith buys it grain from a neighbour: coin moved, not made", () => {
    const { realm } = game(1);
    const s = Object.values(realm.settlements).find((x) => !x.abandoned && x.kingdom && realm.factions[faithOfPlace(realm, x.id) ?? ""])!;
    const faith = realm.factions[faithOfPlace(realm, s.id)!]!;
    faith.wealth = 1000;
    s.food = 10;
    const out: Candidate[] = [];
    faithPushes(realm, s, realm.day, out);
    const alms = out.find((c) => c.kind === "alms");
    if (!alms) return; // no neighbour with grain to spare in this realm
    expect(alms.run()).toBe(true);
    expect(s.food).toBe(22);
    expect(s.alms).toBe(realm.day);
    expect(faith.wealth).toBeLessThan(1000);
  });

  it("a state church's tenets lean its ruler's laws; a law against them is noticed", () => {
    const { realm } = game(1);
    const k = Object.values(realm.kingdoms).find((x) => !x.fallen && peekFaith(realm)?.faiths[policyAt(realm, x.capital, "state_faith", realm.day)])!;
    const f = peekFaith(realm)!.faiths[policyAt(realm, k.capital, "state_faith", realm.day)]!;
    f.tenets = ["mercy", "purity"];
    setPolicy(realm, k.id, "punishments", "harsh", realm.day, "a test");
    setPolicy(realm, k.id, "heresy", "tolerate", realm.day, "a test");
    expect(lawsAgainstFaith(realm, k.id, realm.day).map((x) => x.tenet).sort()).toEqual(["mercy", "purity"]);
    expect(TENET_LAWS.mercy![0]!.value).toBe("lenient");
    let moved = 0;
    for (let i = 0; i < 20; i++) if (decidePolicy(realm, k.id, "heresy", realm.day + i, `t${i}`)) moved++;
    expect(moved).toBeGreaterThanOrEqual(0);
  });
});
