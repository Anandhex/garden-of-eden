import { beforeEach, describe, expect, it, vi } from "vitest";
import { config } from "../src/config.js";
import { WorldStore } from "../src/game/db.js";
import { always, pickTestPlaces } from "./helpers.js";
import { magicRealmDay, magicSiteDay } from "../src/game/magic/day.js";
import { bestRank, foundMageGuilds, guildSiteDay, mageGuildAt } from "../src/game/magic/guild.js";
import { guildTrial, guildWork, hireMage, joinGuild } from "../src/game/magic/guildPlayer.js";
import { crownsHireMagesDay } from "../src/game/magic/hire.js";
import { checkSpells, giftCell, giftOf, hiredMagesFor, mageBonus, magicOf, rollGift, schoolOfPeople, spells } from "../src/game/magic/model.js";
import { learnSpell, magicOfPlayer, teacherAt } from "../src/game/magic/player.js";
import { epidemicsOf } from "../src/game/epidemic/model.js";
import type { LifeCtx } from "../src/game/people/step.js";
import { advanceWorld } from "../src/game/people/world.js";
import { withCrowd } from "../src/game/realm/crowd.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { fight, type Side } from "../src/game/realm/military.js";
import { setPolicy } from "../src/game/realm/policy.js";
import { peopleOf } from "../src/world/species.js";
import { seasonDays } from "../src/game/weather.js";
import type { PlayerState } from "../src/npc/types.js";
import type { PersonRow } from "../src/store/peopleStore.js";
import { materialisePeople } from "../src/store/materialise.js";

/**
 * N51, the rest of it: the other peoples' own magic (runes, elven songs, orc shamans, dragon magic), mages' guilds in the cities (founded
 * by one of the place's own gifted, testing and swearing the gifted, teaching their children, yearly trials) and mages for hire (a place
 * hires its healer for a sickness, a crown at war hires guild mages, the player joins a guild, sits its trial, takes its work and hires
 * a mage). Every mage is a real townsperson or figure: nobody is made up.
 */
vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 });

beforeEach(() => {
  config.peopleLazy = "";
  config.realm = true;
  config.realmSeed = undefined;
  config.society.magic = true;
});

function world(seed = 1, days = 2) {
  const realm = generateRealm(seed, 1);
  const store = new WorldStore(":memory:");
  materialisePeople(realm, store.people, 1);
  const { start, liege } = pickTestPlaces(realm);
  const live = new Set([start, liege]);
  const ctx: LifeCtx = { realm, store };
  advanceWorld(realm, store, days, { live });
  return { realm, store, live, ctx, start, liege };
}
type W = ReturnType<typeof world>;
const living = (w: W, site: string) => (w.store.people.loadSite(site, "full") as PersonRow[]).filter((r) => r.death === null && !r.away);
const grown = (w: W, site: string) => living(w, site).filter((r) => r.job !== "child" && !r.figure && !r.persona);
const player = (gift: number) => ({ name: "Wren", money: 1000, hp: 10, maxHp: 20, mp: 20, maxMp: 20, inventory: {}, society: { magic: { gift, schools: {} } } }) as unknown as PlayerState;

/** A city of people with its townsfolk as rows, made live, and a guild founded there (on a founding day). */
function cityWithGuild(w: W) {
  const city = Object.values(w.realm.settlements).find((s) => s.kind === "city" && (!s.species || s.species === "human") && w.store.people.loadSite(s.id).length > 0)!;
  w.live.add(city.id);
  setPolicy(w.realm, city.kingdom!, "magic:healing", "licensed", 2, "test");
  setPolicy(w.realm, city.kingdom!, "magic:elemental", "licensed", 2, "test");
  // One of its people has a strong gift (rolled, or given here so the test doesn't hang on the dice).
  const candidates = grown(w, city.id).filter((r) => !r.faction && r.cls !== "slave");
  w.store.people.update(candidates[0]!.id, { gift: giftCell({ gift: 3, schools: {} }) });
  const made = withCrowd(w.realm, w.store, w.live, 6, () => foundMageGuilds(w.realm, 6));
  const guild = made.find((f) => f.seat === city.id)!;
  return { city, guild };
}

describe("N51 peoples' own magic", () => {
  it("runes, elven songs, shamans and dragon magic are schools of their peoples, with spells, and the peoples know them", () => {
    expect(checkSpells({ spells: spells() })).toEqual([]);
    for (const [sp, sc] of [["dwarf", "runes"], ["elf", "elven"], ["orc", "shamanic"], ["dragon", "draconic"]] as const) {
      expect(schoolOfPeople(sp)?.id).toBe(sc);
      expect(peopleOf(sp)?.magic).toBe(sc);
      expect(spells().some((s) => s.school === sc)).toBe(true);
    }
    expect(schoolOfPeople("human")).toBeUndefined();
  });

  it("a dwarf hold's wise one knows runes and teaches them only to a friend of the dwarves", () => {
    const w = world(1, 2);
    materialisePeople(w.realm, w.store.people, w.realm.day);
    const hold = Object.values(w.realm.settlements).find((s) => s.species === "dwarf")!;
    const rows = grown(w, hold.id);
    expect(rows.length).toBeGreaterThan(0);
    w.store.people.update(rows[0]!.id, { gift: giftCell({ gift: 2, schools: {} }) });
    magicSiteDay(w.ctx, { site: hold.id }, 4);
    const wise = living(w, hold.id).find((r) => giftOf(r)?.role === "hedge")!;
    expect(wise.species).toBe("dwarf");
    expect(giftOf(wise)!.schools.runes).toBe(2);
    expect(teacherAt(w.ctx, hold.id)?.id).toBe(wise.id);
    const p = player(2);
    expect(learnSpell(w.ctx, p, hold.id, "rune_of_warding", 4)[0]).toMatch(/don't yet trust/);
    (p.society as Record<string, unknown>).peoples = { dwarf: 15 };
    expect(learnSpell(w.ctx, p, hold.id, "rune_of_warding", 4)[0]).toMatch(/teaches you Rune of warding/);
    expect(magicOfPlayer(w.realm.seed, p).schools.runes).toBe(1);
  });

  it("dragons are mages of their own magic, worth a battle mage under the cap", () => {
    const w = world(1, 2);
    magicRealmDay(w.realm, seasonDays() * 2);
    const dragons = Object.values(w.realm.figures).filter((f) => f.alive && f.species === "dragon");
    expect(dragons.length).toBeGreaterThan(0);
    for (const d of dragons) expect(magicOf(w.realm).mages[d.id]?.schools.draconic).toBe(4);
    expect(mageBonus(w.realm, [dragons[0]!])).toBeCloseTo(1.08);
  });
});

describe("N51 mages' guilds", () => {
  it("a city's guild is founded by one of its own gifted, swears its gifted townsfolk, teaches its gifted children and holds trials", () => {
    const w = world(1, 2);
    const { city, guild } = cityWithGuild(w);
    expect(guild).toBeDefined();
    expect(guild.trade).toBe("mages");
    expect(mageGuildAt(w.realm, city.id)?.id).toBe(guild.id);
    // The founder is real: a figure born with the gift, or a townsperson raised for it.
    const founder = w.realm.figures[guild.leader!]!;
    expect(founder).toBeDefined();
    if (founder.id.startsWith("fig-b-")) expect(giftOf(w.store.people.get(founder.id.slice(6))!)!.gift).toBeGreaterThanOrEqual(2);
    else expect(rollGift(w.realm.seed, founder.id)).toBeGreaterThanOrEqual(2);
    expect(magicOf(w.realm).mages[founder.id]?.role).toBe("guild");

    // The gifted (shown) join; the guild's members are its townsfolk by id.
    for (const r of grown(w, city.id).filter((x) => !x.faction && x.cls !== "slave").slice(1, 7)) w.store.people.update(r.id, { gift: giftCell({ gift: 3, schools: {}, shown: 1 }) });
    const joined: string[] = [];
    for (const d of [9, 12, 15]) joined.push(...guildSiteDay(w.ctx, city.id, living(w, city.id), d).joined);
    expect(joined.length).toBeGreaterThanOrEqual(4);
    for (const id of joined) {
      const r = w.store.people.get(id)!;
      expect(r.faction).toBe(guild.id);
      expect(giftOf(r)!.role).toBe("guild");
      expect(bestRank(giftOf(r))).toBeGreaterThanOrEqual(1);
    }

    // A gifted child of the city goes to the guild as an apprentice.
    const child = living(w, city.id).find((r) => r.job === "child")!;
    w.store.people.update(child.id, { gift: giftCell({ gift: 2, schools: {}, shown: 5 }) });
    magicSiteDay(w.ctx, { site: city.id }, 16);
    const teacher = w.store.people.get(giftOf(w.store.people.get(child.id)!)!.teacher!)!;
    expect(giftOf(teacher)!.role).toBe("guild");
    expect(w.store.recentEvents({ limit: 2000 }).some((e) => e.kind === "apprenticed" && e.actor === child.id && e.details.includes(guild.name))).toBe(true);

    // A year of trials: every member tries once; those who pass rise a rank.
    const before = Object.fromEntries(joined.map((id) => [id, bestRank(giftOf(w.store.people.get(id)!))]));
    const trials = [];
    for (let d = 17; d < 17 + config.daysPerYear; d++) trials.push(...guildSiteDay(w.ctx, city.id, living(w, city.id), d).trials);
    for (const id of joined) expect(trials.filter((t) => t.row === id).length).toBeLessThanOrEqual(1);
    expect(trials.length).toBeGreaterThan(0);
    for (const t of trials.filter((x) => x.passed && before[x.row] !== undefined)) expect(bestRank(giftOf(w.store.people.get(t.row)!))).toBe(before[t.row]! + 1);
  });
});

describe("N51 mages for hire", () => {
  it("a village with a sickness hires its hedge witch to tend the sick", () => {
    const w = world(1, 2);
    setPolicy(w.realm, w.realm.settlements[w.start]!.kingdom!, "magic:healing", "licensed", 2, "test");
    const witch = grown(w, w.start)[0]!;
    w.store.people.update(witch.id, { gift: giftCell({ gift: 2, schools: { healing: 2 }, role: "hedge", shown: 1 }) });
    epidemicsOf(w.realm).outbreaks.push({ id: "ob-test", disease: "the sweating sickness", site: w.start, since: 3, origin: w.start, share: 0.2, dead: 1 });
    magicSiteDay(w.ctx, { site: w.start }, 4);
    const o = epidemicsOf(w.realm).outbreaks.find((x) => x.id === "ob-test")!;
    expect(o.nursed?.by).toBe(witch.id);
    expect(w.store.recentEvents({ limit: 2000 }).some((e) => e.kind === "mage-hired" && e.actor === witch.id)).toBe(true);
    // Not again while tending, and a rest after.
    magicSiteDay(w.ctx, { site: w.start }, 5);
    expect(o.nursed!.until).toBe(4 + 2);
  });

  it("a crown at war hires two of its guild's members, real townsfolk, and they turn an even battle (within the cap)", () => {
    const w = world(1, 2);
    const { city, guild } = cityWithGuild(w);
    for (const r of grown(w, city.id).filter((x) => !x.faction && x.cls !== "slave").slice(1, 7)) w.store.people.update(r.id, { gift: giftCell({ gift: 2, schools: { fire: 2 }, shown: 1 }) });
    for (const d of [9, 12, 15]) guildSiteDay(w.ctx, city.id, living(w, city.id), d);
    delete guild.charter;
    const k = w.realm.kingdoms[city.kingdom!]!;
    const foe = Object.values(w.realm.kingdoms).find((x) => x.id !== k.id && !x.fallen)!;
    w.realm.settlements[k.capital]!.treasury = 5000;
    w.realm.wars.push({ id: "war-test", attackers: [`k:${k.id}`], defenders: [`k:${foe.id}`], cause: "a test", start: 1, score: 0, battles: [] });
    const day = 12 + 5;
    const made = withCrowd(w.realm, w.store, w.live, day, () => crownsHireMagesDay(w.realm, day));
    expect(made.length).toBe(1);
    const h = made[0]!;
    expect(h.rows.length).toBe(2);
    for (const id of h.rows) expect(w.store.people.get(id)!.faction).toBe(guild.id);
    expect(hiredMagesFor(w.realm, `k:${k.id}`, day)).toBe(2);
    expect(w.realm.factions[guild.id]!.wealth).toBeGreaterThanOrEqual(h.wage);
    // Not hired twice for the same season.
    expect(withCrowd(w.realm, w.store, w.live, day, () => crownsHireMagesDay(w.realm, day)).length).toBe(0);
    // Two hired mages are worth the full cap (+15%), no more: an even fight they're in goes their way on this roll.
    expect(mageBonus(w.realm, [], 2)).toBeCloseTo(1.15);
    expect(mageBonus(w.realm, [], 5)).toBeCloseTo(1.15);
    const side = (name: string, hiredMages = 0): Side => ({ name, strength: 100, fighters: [], men: 40, home: null, species: "human", rank: "F", hiredMages });
    expect(fight(w.realm, side("A"), side("B"), day, always(0.52), "a test").attackerWon).toBe(false);
    expect(fight(w.realm, side("A", hiredMagesFor(w.realm, `k:${k.id}`, day)), side("B"), day, always(0.52), "a test").attackerWon).toBe(true);
  });

  it("the player joins the guild, is taught by it, sits its trial, takes its work, and hires a mage to cure a fever", () => {
    const w = world(1, 2);
    const { city, guild } = cityWithGuild(w);
    const p = player(2);
    for (const r of grown(w, city.id).filter((x) => !x.faction && x.cls !== "slave").slice(1, 4)) w.store.people.update(r.id, { gift: giftCell({ gift: 3, schools: { fire: 3 }, shown: 1 }) });
    guildSiteDay(w.ctx, city.id, living(w, city.id), 9);
    const t = teacherAt(w.ctx, city.id)!;
    expect(giftOf(t)!.role).toBe("guild");
    const [school] = Object.entries(giftOf(t)!.schools).sort(([, a], [, b]) => b - a)[0]!;
    const sp = spells().find((s) => s.school === school && s.rank === 1)!;
    expect(learnSpell(w.ctx, p, city.id, sp.id, 7)[0]).toMatch(/teaches only its own/);
    expect(joinGuild(w.ctx, p, city.id, 7)[0]).toMatch(/put your name/);
    expect(learnSpell(w.ctx, p, city.id, sp.id, 7)[0]).toMatch(/teaches you/);
    const r = guildTrial(w.ctx, p, city.id, school, 8, always(0));
    expect(r.lines[0]).toMatch(/adept/);
    expect(magicOfPlayer(w.realm.seed, p).schools[school]).toBe(2);
    expect(guildTrial(w.ctx, p, city.id, school, 9, always(0)).lines[0]).toMatch(/One trial a season/);
    const money = p.money;
    expect(guildWork(w.ctx, p, city.id, 9).ok).toBe(true);
    expect(p.money).toBeGreaterThan(money);
    expect(guildWork(w.ctx, p, city.id, 9).ok).toBe(false);
    void guild;
    // A village's hedge witch, hired to drive out a fever.
    setPolicy(w.realm, w.realm.settlements[w.start]!.kingdom!, "magic:healing", "licensed", 2, "test");
    const witch = grown(w, w.start)[0]!;
    w.store.people.update(witch.id, { gift: giftCell({ gift: 2, schools: { healing: 2 }, role: "hedge", shown: 1 }) });
    p.illness = { id: "fever", day: 1, daysLeft: 3 } as never;
    const before = p.money;
    const h = hireMage(w.ctx, p, w.start, "cure_fever", 10, always(0.9));
    expect(h.ok).toBe(true);
    expect(p.illness).toBeNull();
    expect(p.money).toBe(before - 30);
  });
});
