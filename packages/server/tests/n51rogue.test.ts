import { beforeEach, describe, expect, it, vi } from "vitest";
import { config } from "../src/config.js";
import { WorldStore } from "../src/game/db.js";
import { pickTestPlaces } from "./helpers.js";
import { choiceDay } from "../src/game/choice/day.js";
import { menuFor } from "../src/game/choice/registry.js";
import { castSpell } from "../src/game/choice/actions/magic.js";
import type { ChoiceCtx } from "../src/game/choice/types.js";
import { epidemicsOf, outbreakAt } from "../src/game/epidemic/model.js";
import { npcCast } from "../src/game/magic/cast.js";
import { checkSpells, giftCell, giftOf, peekMagic, spells } from "../src/game/magic/model.js";
import { readBook, magicOfPlayer } from "../src/game/magic/player.js";
import { bookToBeHad, covensOf, peekCovens, peekRogues, rogueSiteDay, roguesOf } from "../src/game/magic/rogue.js";
import { magicCardSections, magicPlaceRows } from "../src/admin/magic.js";
import type { AdminContext } from "../src/admin/context.js";
import { seededRng } from "../src/game/dice.js";
import type { LifeCtx } from "../src/game/people/step.js";
import { advanceWorld } from "../src/game/people/world.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { setPolicy } from "../src/game/realm/policy.js";
import { seasonDays } from "../src/game/weather.js";
import { societyAct, societyView, type SocietyHost } from "../src/game/society/player.js";
import type { PlayerState } from "../src/npc/types.js";
import type { PersonRow } from "../src/store/peopleStore.js";
import { materialisePeople } from "../src/store/materialise.js";
import { longOnly } from "./long.js";

/**
 * N51, the last of it: mages choose to cast through N38's menu (tend the sick, curse a rival, ward a door), rogue mages who work a
 * forbidden art from a book, the covens they gather and the rites that give them away, and the player reading a forbidden book to learn.
 */
vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 });

beforeEach(() => {
  config.peopleLazy = "";
  config.realm = true;
  config.realmSeed = undefined;
  config.society.magic = true;
  config.chatter = true;
  config.gossip = true;
  config.choice.mode = "all";
  config.choice.violence = false;
  config.choice.only = [];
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
const grown = (w: W, site: string) => living(w, site).filter((r) => r.job !== "child" && !r.figure && !r.persona && r.cls !== "slave" && !r.captive);
const spellEvents = (w: W, actor: string) => w.store.dumpTable("events").filter((e) => e.actor === actor && e.kind === "spell");
const sick = (w: W, site: string) => epidemicsOf(w.realm).outbreaks.push({ id: `ob-${site}`, disease: "the sweating sickness", site, since: 1, origin: site, share: 0.2, dead: 1 } as never);
const player = (gift: number) => ({ name: "Wren", money: 1000, hp: 20, maxHp: 20, mp: 20, maxMp: 20, inventory: {}, society: { magic: { gift, schools: {} } } }) as unknown as PlayerState;

describe("N38 cast: mages choose magic", () => {
  it("spells are good data, the new forbidden ones too", () => {
    expect(checkSpells({ spells: spells() })).toEqual([]);
    for (const id of ["grave_whisper", "wither", "blood_mark"]) expect(spells().some((s) => s.id === id)).toBe(true);
  });

  it("a hedge witch where a sickness is tends the sick with a spell (an event that says why), and the outbreak is nursed", () => {
    const w = world(1, 2);
    const kingdom = w.realm.settlements[w.start]!.kingdom!;
    setPolicy(w.realm, kingdom, "magic:healing", "licensed", 2, "test");
    const witch = grown(w, w.start)[0]!;
    w.store.people.update(witch.id, { gift: giftCell({ gift: 2, schools: { healing: 2 }, role: "hedge", shown: 1 }) });
    sick(w, w.start);
    config.choice.only = ["cast"];
    for (let day = 3; day <= 60 && spellEvents(w, witch.id).length === 0; day++) choiceDay(w.ctx, { site: w.start }, day);
    const ev = spellEvents(w, witch.id);
    expect(ev.length).toBeGreaterThan(0);
    expect(String(ev[0]!.details)).toMatch(/tended the sick/);
    expect(String(ev[0]!.why)).toMatch(/the sick need tending/);
    const log = peekMagic(w.realm)?.casts ?? [];
    expect(log.some((c) => c.who === witch.id)).toBe(true);
    if (log.find((c) => c.who === witch.id)!.ok) expect(outbreakAt(w.realm, w.start)?.nursed?.by).toBe(witch.id);
  });

  it("the full menu: a healer in a sick place sometimes casts, among everything else they could do", () => {
    const w = world(1, 2);
    setPolicy(w.realm, w.realm.settlements[w.start]!.kingdom!, "magic:healing", "licensed", 2, "test");
    const witch = grown(w, w.start)[0]!;
    w.store.people.update(witch.id, { gift: giftCell({ gift: 2, schools: { healing: 2 }, role: "hedge", shown: 1 }) });
    sick(w, w.start);
    for (let day = 3; day <= 120; day++) choiceDay(w.ctx, { site: w.start }, day);
    expect(spellEvents(w, witch.id).length).toBeGreaterThan(0);
  });

  it("only a rogue is offered an art that is a crime here; a curse is a hostile act, offered only where violence is", () => {
    const base = { who: "a", name: "Ada", kind: "townsperson", grain: "day", day: 10, hour: 12, site: "x", habit: { activity: "work", place: "square" }, workPlace: "square", eatPlace: "inn", rank: 2, traits: { bravery: 0.5, temper: 0.9, honesty: 0.1, sociability: 0.5, forgiveness: 0.5, greed: 0.5, ambition: 0.5 }, hunger: 0, fatigue: 0, mood: 0, money: 0, broke: false, stock: 0, festival: false, storm: false, absent: [], gatherings: [], recruiter: false, wantsToLeave: false, violence: true, last: {}, streak: null, fights: { place: 0, hour: 0 } } as unknown as ChoiceCtx;
    const rival = { id: "b", name: "Bo", place: "square", rank: 2, hate: 1.2, trust: 0, affection: 0, fear: 0, protected: false, carries: false, suitable: false, sameFaction: false, sells: false, restless: false } as const;
    const spells_ = [{ id: "blood_curse", name: "Blood curse", kind: "curse", school: "blood", crime: true }];
    const honest = { ...base, present: [rival], magic: { spells: spells_, corruption: 0, rogue: false, sickHere: false, hedge: false } } as ChoiceCtx;
    expect(castSpell.available(honest)).toEqual([]);
    const rogue = { ...honest, magic: { ...honest.magic!, rogue: true, corruption: 0.4 } } as ChoiceCtx;
    const offered = castSpell.available(rogue);
    expect(offered).toEqual([{ action: "cast", item: "blood_curse", target: "b", place: "square" }]);
    const s = castSpell.score(rogue, offered[0]!);
    expect(s.parts.map(([k]) => k)).toEqual(expect.arrayContaining(["grudge vs Bo", "the art has them", "if it's seen, it's sorcery"]));
    expect(castSpell.available({ ...rogue, violence: false } as ChoiceCtx)).toEqual([]);
    expect(menuFor(rogue).some((o) => o.action === "cast")).toBe(true);
  });

  it("a forbidden art cast where it's a crime, with people about, may be seen: a sorcery case, and corruption grows", () => {
    const w = world(1, 2);
    setPolicy(w.realm, w.realm.settlements[w.start]!.kingdom!, "magic:blood", "burned", 2, "test");
    const [mage, ...others] = grown(w, w.start);
    w.store.people.update(mage!.id, { gift: giftCell({ gift: 3, schools: { blood: 2 }, role: "rogue", hidden: true, corruption: 0.2 }) });
    let seen = false;
    for (let day = 3; day < 80 && !seen; day++) seen = npcCast(w.ctx, w.store.people.get(mage!.id)!, "blood_curse", day, others.slice(0, 3).map((r) => r.id), others[0]!.id).seen;
    expect(seen).toBe(true);
    expect(w.store.records.get(`case:sorcery:${mage!.id}`)?.data).toMatchObject({ crime: "sorcery", accused: mage!.id });
    const g = giftOf(w.store.people.get(mage!.id)!)!;
    expect(g.hidden).toBe(false);
    expect(g.corruption!).toBeGreaterThan(0.2);
  });
});

/** A place where a forbidden book can be had, with townsfolk. */
function bookPlace(w: W): string {
  const site = Object.values(w.realm.settlements)
    .filter((s) => !s.abandoned && w.store.people.loadSite(s.id).length > 20 && bookToBeHad(w.realm, s.id))
    .sort((a, b) => a.id.localeCompare(b.id))[0]!.id;
  w.live.add(site);
  return site;
}

describe("N51 rogue mages and cults", () => {
  it("a gifted, none too honest townsperson comes by a forbidden book, reads it, hides it, and it's a secret", () => {
    const w = world(1, 2);
    const site = bookPlace(w);
    // Give a few of them the gift (the dice would, in time) and see who among them takes to the book.
    for (const r of grown(w, site).slice(0, 12)) w.store.people.update(r.id, { gift: giftCell({ gift: 2, schools: {} }) });
    let day = 0;
    let read: string[] = [];
    for (day = seasonDays(); day < 40 * seasonDays() && read.length === 0; day += seasonDays()) read = rogueSiteDay(w.ctx, site, living(w, site), day).read;
    expect(read).toHaveLength(1);
    const g = giftOf(w.store.people.get(read[0]!)!)!;
    expect(g.role).toBe("rogue");
    expect(g.hidden).toBe(true);
    const school = Object.keys(g.schools).find((sc) => sc === "necromancy" || sc === "blood")!;
    expect(g.schools[school]).toBe(1);
    expect(peekRogues(w.realm)[read[0]!]).toMatchObject({ how: "book", site, school });
    expect(w.store.records.list("secret").some((s) => s.a === read[0] && /forbidden book/.test(String((s.data as { text: string }).text)))).toBe(true);
    expect(w.store.dumpTable("events").some((e) => e.kind === "forbidden-book" && e.actor === read[0])).toBe(true);
    // A year on, the book has taught them another rank.
    rogueSiteDay(w.ctx, site, living(w, site), day + 4 * seasonDays());
    expect(giftOf(w.store.people.get(read[0]!)!)!.schools[school]).toBe(2);
  });

  it("a rogue of rank 2 gathers a coven; its rite, where the art is burned, is seen, the rogue is denounced, and a dead rogue's coven scatters", () => {
    const w = world(1, 2);
    const site = w.start;
    const kingdom = w.realm.settlements[site]!.kingdom!;
    setPolicy(w.realm, kingdom, "magic:necromancy", "burned", 2, "test");
    const people = grown(w, site);
    const rogue = people[0]!;
    w.store.people.update(rogue.id, { gift: giftCell({ gift: 3, schools: { necromancy: 2 }, role: "rogue", hidden: true, book: 1 }) });
    roguesOf(w.realm)[rogue.id] = { name: rogue.name, site, school: "necromancy", since: 1, how: "book" };
    // Some of the place are sour with their lot (the coven's kind of follower).
    for (const r of people.slice(1, 6)) w.store.people.update(r.id, { outlook: JSON.stringify({ mood: -2 }) });
    let founded = false;
    let day = seasonDays();
    for (; day < 30 * seasonDays() && !founded; day += seasonDays()) founded = rogueSiteDay(w.ctx, site, living(w, site), day).founded.length > 0;
    expect(founded).toBe(true);
    const c = covensOf(w.realm)[0]!;
    expect(c).toMatchObject({ leader: rogue.id, school: "necromancy", site });
    expect(c.members.length).toBeGreaterThan(1);
    expect(c.members.length).toBeLessThanOrEqual(8);
    // Each sworn has a cult secret.
    for (const m of c.members.slice(1)) expect(w.store.records.list("secret").some((s) => s.a === m && (s.data as { what: string }).what === "cult")).toBe(true);
    // Seasons of rites until one is seen.
    for (; day < 60 * seasonDays() && c.found === undefined; day += seasonDays()) rogueSiteDay(w.ctx, site, living(w, site), day);
    expect(c.found).toBeDefined();
    expect(w.store.records.get(`case:sorcery:${rogue.id}`)?.data).toMatchObject({ crime: "sorcery", accused: rogue.id });
    expect(peekRogues(w.realm)[rogue.id]!.known).toBe(c.found);
    expect(w.store.dumpTable("events").some((e) => e.kind === "rite" && e.target === rogue.id)).toBe(true);
    // The rogue dies: the coven scatters and the rogue's entry ends.
    w.store.people.update(rogue.id, { death: "burned as a witch" });
    rogueSiteDay(w.ctx, site, living(w, site), day + seasonDays());
    expect(c.ended?.how).toMatch(/dead/);
    expect(peekRogues(w.realm)[rogue.id]!.ended).toBeDefined();
  });

  it("someone a forbidden art has taken over is a rogue, and a mages' guild has them out", () => {
    const w = world(1, 2);
    const r = grown(w, w.start)[0]!;
    w.store.people.update(r.id, { gift: giftCell({ gift: 2, schools: { healing: 2, necromancy: 1 }, corruption: 0.55, role: "hedge" }) });
    rogueSiteDay(w.ctx, w.start, living(w, w.start), seasonDays());
    expect(giftOf(w.store.people.get(r.id)!)!.role).toBe("rogue");
    expect(peekRogues(w.realm)[r.id]?.how).toBe("corruption");
  });

  longOnly(it)("a long run keeps rogues and covens few (the bound), and the admin page shows them", () => {
    const w = world(3, 2);
    advanceWorld(w.realm, w.store, 4 * seasonDays(), { live: w.live });
    const rogues = Object.values(peekRogues(w.realm)).filter((r) => !r.ended).length;
    const crowns = Object.values(w.realm.kingdoms).filter((k) => !k.fallen).length;
    expect(rogues).toBeLessThanOrEqual(2 * crowns + 2);
    expect(peekCovens(w.realm).filter((c) => !c.ended).length).toBeLessThanOrEqual(crowns);
    const ctx = { world: () => ({ realm: w.realm, day: w.realm.day, player: { name: "Wren" } }), store: w.store } as unknown as AdminContext;
    const titles = magicCardSections(ctx).map((s) => s.title);
    expect(titles.some((t) => /^Rogue mages/.test(t))).toBe(true);
    expect(titles.some((t) => /^Covens/.test(t))).toBe(true);
    expect(titles.some((t) => /^Spells cast by choice/.test(t))).toBe(true);
    // A place with a rogue and a coven shows them on its card.
    const r = grown(w, w.start)[0]!;
    roguesOf(w.realm)[r.id] = { name: r.name, site: w.start, school: "blood", since: 5, how: "book" };
    covensOf(w.realm).push({ id: "coven:t", name: "the Red Thread", site: w.start, leader: r.id, leaderName: r.name, school: "blood", members: [r.id], founded: 5, rites: 0 });
    const rows = magicPlaceRows(ctx, w.start).map(([k]) => k);
    expect(rows).toEqual(expect.arrayContaining(["Rogue mages (N51)", "Coven (N51)"]));
  });
});

describe("N51 learning from a forbidden book (the player)", () => {
  it("the gifted learn the art a rank a season and are marked by it; without the gift it's only a book", () => {
    const w = world(1, 2);
    const p = player(2);
    p.inventory["grimoire_necromancy"] = 1;
    const r = readBook(w.ctx, p, "grimoire_necromancy", w.start, 10, [], seededRng(5));
    expect(r.ok).toBe(true);
    expect(magicOfPlayer(w.realm.seed, p).schools.necromancy).toBe(1);
    expect(magicOfPlayer(w.realm.seed, p).corruption).toBeCloseTo(0.1);
    // Not again this season; next season, rank 2; never past the gift.
    expect(readBook(w.ctx, p, "grimoire_necromancy", w.start, 11, [], seededRng(5)).ok).toBe(false);
    expect(readBook(w.ctx, p, "grimoire_necromancy", w.start, 10 + seasonDays(), [], seededRng(5)).ok).toBe(true);
    expect(magicOfPlayer(w.realm.seed, p).schools.necromancy).toBe(2);
    readBook(w.ctx, p, "grimoire_necromancy", w.start, 10 + 2 * seasonDays(), [], seededRng(5));
    expect(magicOfPlayer(w.realm.seed, p).schools.necromancy).toBe(3);
    expect(readBook(w.ctx, p, "grimoire_necromancy", w.start, 10 + 3 * seasonDays(), [], seededRng(5)).lines[0]).toMatch(/nothing more/);
    const dull = player(0);
    dull.inventory["grimoire_necromancy"] = 1;
    const no = readBook(w.ctx, dull, "grimoire_necromancy", w.start, 10, [], seededRng(5));
    expect(no.ok).toBe(false);
    expect(no.lines[0]).toMatch(/mean nothing/);
    expect(dull.society!.magic).toMatchObject({ schools: {} });
  });

  it("read where the art is a crime with people looking, it's a sorcery case", () => {
    const w = world(1, 2);
    setPolicy(w.realm, w.realm.settlements[w.start]!.kingdom!, "magic:necromancy", "banned", 2, "test");
    const p = player(2);
    p.inventory["grimoire_necromancy"] = 1;
    const onlookers = grown(w, w.start).slice(0, 2).map((r) => r.id);
    const r = readBook(w.ctx, p, "grimoire_necromancy", w.start, 10, onlookers, seededRng(5));
    expect(r.caseId).toBeDefined();
    expect(w.store.records.get(r.caseId!)?.data).toMatchObject({ crime: "sorcery", accused: "player" });
  });

  it("the panel offers to read it, asks first, and reading teaches a spell the player can then cast", () => {
    const w = world(1, 2);
    const p = player(2);
    p.inventory["grimoire_necromancy"] = 1;
    const saved = { realm: w.realm, day: 10, hour: 20, player: { ...p, place: "square", road: null } } as never;
    const h: SocietyHost = { world: saved, store: w.store, agents: {}, site: () => w.start, presentAt: () => [], arriveAt: () => [], actionRng: () => seededRng(5) };
    const view = societyView(h, []);
    const acts = (view?.sections ?? []).flatMap((x) => x.rows).flatMap((x) => x.actions ?? []);
    expect(acts.some((a) => a.op === "readbook")).toBe(true);
    const ask = societyAct(h, "readbook", { book: "grimoire_necromancy" });
    expect(ask.confirm).toBeDefined();
    const done = societyAct(h, "readbook", { book: "grimoire_necromancy", confirm: true });
    expect(done.ok).toBe(true);
    const me = (h.world as { player: PlayerState }).player;
    expect((me.society!.magic as { schools: Record<string, number> }).schools.necromancy).toBe(1);
    const after = (societyView(h, [])?.sections ?? []).flatMap((x) => x.rows).flatMap((x) => x.actions ?? []);
    expect(after.some((a) => a.op === "cast" && (a.args as { spell?: string })?.spell === "grave_whisper")).toBe(true);
  });
});
