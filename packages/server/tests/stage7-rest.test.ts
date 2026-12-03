import { beforeEach, describe, expect, it, vi } from "vitest";
import { playerWorldCardSections, playerWorldPlaceRows } from "../src/admin/playerWorld.js";
import { config } from "../src/config.js";
import { loadCreatureTemplates } from "../src/game/creatures.js";
import { WorldStore } from "../src/game/db.js";
import { familyOf, PLAYER } from "../src/game/family.js";
import { newsRef } from "../src/game/gossip/refs.js";
import { personFacts, seePlace, takeInKnown } from "../src/game/known/day.js";
import { learnOfPerson, hearOfPerson } from "../src/game/known/model.js";
import { legendLore } from "../src/game/legends/chronicle.js";
import { bardTours, fadeLegends, legendsFromStories, LEGENDS, raiseMonuments } from "../src/game/legends/day.js";
import { legendsOf, type Legend, type Song } from "../src/game/legends/model.js";
import { songsToWord, writeSongWords } from "../src/game/legends/words.js";
import { businessDay, childrenJoin, lifeAct, lifePlayerDay, type LifeHost } from "../src/game/life/day.js";
import { HIREABLE, lifeOf, type Business } from "../src/game/life/model.js";
import { playerClaim } from "../src/game/market/player.js";
import { playerLearns } from "../src/game/playerKnowledge.js";
import { partyName } from "../src/game/realm/diplomacy.js";
import { realmNews } from "../src/game/realm/log.js";
import { realmView } from "../src/game/realm/view.js";
import { firstImpression, gearImpression, townLearns } from "../src/game/reputation.js";
import { bountiesDay, countDeeds, otherSenders, setWalking, walkDay } from "../src/game/repute/abroad.js";
import { gateRefusal, reputePlayerDay, workViews } from "../src/game/repute/day.js";
import { reputeOf, type Seeker } from "../src/game/repute/model.js";
import { quoteCoach } from "../src/game/road/coach.js";
import { newWorld } from "../src/game/save.js";
import { registerTalker } from "../src/game/talkers.js";
import { Town } from "../src/game/town.js";
import type { NpcPersona, NpcState } from "../src/npc/types.js";
import type { PersonRow } from "../src/store/peopleStore.js";
import { materialisePeople } from "../src/store/materialise.js";
import { knownRealmView } from "../src/view/known/map.js";
import { playerPeople, playerPlaces } from "../src/view/known/pages.js";
import { FakeProvider, say } from "./helpers.js";

/**
 * Stage 7 finished (N65–N68): what the first cuts left. The player's map shows borders and wars as last heard and a place's prices as last
 * seen; people's families and allegiances as known. The player's farm and shop, raw stock and unsold goods, courting and marrying a
 * townsperson, handing property on by will or by the kingdom's law, and grown children working the family business. Seekers who walk the
 * roads, warnings, offers, debts and requests; factions' and crowns' views; bounties that travel as jobs and shut gates, coaches included;
 * gear in a first impression. Legends from N20's stories, monuments, fading, bards on the road, and songs worded by the model.
 */
vi.setConfig({ testTimeout: 600_000, hookTimeout: 600_000 });

beforeEach(() => {
  config.realm = true;
  config.realmSeed = undefined;
  config.director = false;
  config.planning = false;
  config.peopleLazy = "";
  config.firstHour = false;
  config.society.ownLife = true;
  config.society.repute = true;
  config.society.legends = true;
});

function game(seed: number) {
  const templates = loadCreatureTemplates();
  const store = new WorldStore(":memory:");
  const world = newWorld({}, templates, Math.random, seed);
  materialisePeople(world.realm!, store.people, world.day);
  const town = new Town({ personas: {}, creatureTemplates: templates, world, llm: new FakeProvider(), store, stories: false });
  return { town, world, store, realm: world.realm! };
}
const grown = (store: WorldStore, site: string, day: number) => (store.people.loadSite(site, "full") as PersonRow[]).filter((r) => r.death === null && !r.away && r.job !== "child" && day - r.born_day > 20 * 48).sort((a, b) => a.id.localeCompare(b.id));

describe("N65: borders and wars as last heard, prices as last seen, families and allegiances as known", () => {
  it("a war shows on the player's map once word of it comes, and stays on until word of the peace; prices stay as seen; a person's family is on their page", () => {
    const { world, store, realm } = game(1);
    const p = world.player;
    const home = p.site!;
    const day = world.day;
    seePlace(realm, p, home, day);
    const seen = p.places![home]!.seen!;
    expect(seen.prices?.["bread loaf"]).toBeGreaterThan(0);
    // The stores run low: bread is dearer now, but the page shows the price as the player saw it, dated.
    const before = seen.prices!["bread loaf"]!;
    realm.settlements[home]!.food = 2;
    expect(playerPlaces(realm, p, day + 3).rows.find((r) => r.text.startsWith(realm.settlements[home]!.name))!.text).toContain(`bread loaf ${before}c`);
    seePlace(realm, p, home, day + 3);
    expect(p.places![home]!.seen!.prices!["bread loaf"]).toBeGreaterThan(before);
    // A war between two crowns, declared in the realm's words.
    const [ka, kb] = Object.values(realm.kingdoms).sort((a, b) => a.id.localeCompare(b.id));
    realm.wars.push({ id: "wtest", attackers: [`k:${ka!.id}`], defenders: [`k:${kb!.id}`], cause: "a test", start: day, score: 0, battles: [] });
    const decl = realmNews(realm, day, kb!.capital, "war", `War! ${partyName(realm, `k:${ka!.id}`)} has gone to war with ${partyName(realm, `k:${kb!.id}`)} (a test).`, 9, [partyName(realm, `k:${ka!.id}`), partyName(realm, `k:${kb!.id}`)]);
    // Not heard: not on their map.
    expect(knownRealmView(realmView(realm, { here: home }), p).wars.some((w) => w.id === "wtest")).toBe(false);
    playerLearns(p, newsRef(decl), "told", day + 1, { accuracy: 0.9 });
    takeInKnown({ realm, store, player: p }, day + 1);
    expect(p.warsHeard?.wtest).toBeDefined();
    // It ends, but word of the peace hasn't reached them: still on, as last heard.
    realm.wars.find((w) => w.id === "wtest")!.end = day + 2;
    realm.wars.find((w) => w.id === "wtest")!.outcome = "a truce";
    let war = knownRealmView(realmView(realm, { here: home }), p).wars.find((w) => w.id === "wtest")!;
    expect(war.end).toBeNull();
    const peace = realmNews(realm, day + 2, kb!.capital, "peace", `The war between ${partyName(realm, `k:${ka!.id}`)} and ${partyName(realm, `k:${kb!.id}`)} is over: a truce.`, 8, [partyName(realm, `k:${ka!.id}`), partyName(realm, `k:${kb!.id}`)]);
    playerLearns(p, newsRef(peace), "told", day + 4, { accuracy: 0.9 });
    takeInKnown({ realm, store, player: p }, day + 4);
    war = knownRealmView(realmView(realm, { here: home }), p).wars.find((w) => w.id === "wtest")!;
    expect(war.end).toBe(day + 4);
    // A heard-of place's crown is as told (or not known), never read from the truth.
    const view = knownRealmView(realmView(realm, { here: home }), p);
    for (const s of view.settlements.filter((x) => x.known === "heard")) {
      const told = p.places?.[s.id]?.told;
      expect(s.kingdom).toBe(told?.kingdom ?? null);
    }
    // A married townsperson: the player's page of them says so, and what they do.
    const rows = grown(store, home, day);
    const [a, b] = [rows[0]!, rows[1]!];
    store.people.update(a.id, { spouse: b.id });
    hearOfPerson(p, a.id, a.name, day, { site: home, how: "seen", sure: 1 }, true);
    learnOfPerson(p, a.id, personFacts({ realm, store, player: p }, a.id));
    const page = playerPeople(realm, p, day).rows.find((r) => r.text.includes(a.name))!.text;
    expect(page).toContain(`married to ${b.name}`);
    expect(page).toContain(a.job.replace(/_/g, " "));
  });
});

describe("N66: a farm and a shop, stock, courting and marrying, handing on, children in the business", () => {
  it("a field lot's hands sell grain into the town's stores; a shop buys its wares at market; unsold goods wait on the shelf", () => {
    const { town, world, store, realm } = game(1);
    const p = world.player;
    const home = p.site!;
    p.money = 5000;
    expect(lifeAct(town, "buyland", {}).confirm).toMatch(/field lot/);
    expect(lifeAct(town, "buyland", { confirm: true }).ok).toBe(true);
    expect(lifeAct(town, "buyshop", { confirm: true }).ok).toBe(true);
    const [farm, shop] = lifeOf(p).others!;
    expect(farm!.kind).toBe("farm");
    expect(shop!.kind).toBe("shop");
    const hands = (store.people.loadSite(home, "full") as PersonRow[]).filter((r) => r.death === null && !r.away && HIREABLE.has(r.job) && r.shop === null && world.day - r.born_day > 18 * 48).sort((a, b) => a.id.localeCompare(b.id));
    expect(lifeAct(town, "hire", { npc: hands[0]!.id, bz: farm!.id }).ok).toBe(true);
    expect(lifeAct(town, "hire", { npc: hands[1]!.id, bz: shop!.id }).ok).toBe(true);
    // The same hand can't work two places.
    expect(lifeAct(town, "hire", { npc: hands[0]!.id, bz: shop!.id }).ok).toBe(false);
    const s = realm.settlements[home]!;
    s.food = 40;
    const food = s.food;
    for (let d = world.day + 1; d <= world.day + 5; d++) lifePlayerDay(town, d);
    expect(farm!.ledger.some((l) => l.sold > 0)).toBe(true);
    expect(s.food).toBeGreaterThan(food - 0.0001);
    expect(shop!.ledger.reduce((a, l) => a + (l.inputs ?? 0), 0)).toBeGreaterThan(0);
    // Too many hands for a small market: what isn't sold stays on the shelf, up to a few days' worth.
    const bz: Business = { id: "bzt", kind: "workshop" as const, site: home, holding: "x", trade: "smith", employees: hands.slice(2, 12).map((r) => ({ id: r.id, name: r.name, role: "labourer" as const, wage: 1, loyalty: 80, since: 0, owed: 0, stolen: 0 })), ledger: [], totals: { takings: 0, wages: 0, tax: 0, short: 0 }, since: world.day };
    for (let d = world.day + 1; d <= world.day + 6; d++) businessDay(realm, store, p, bz, d);
    const demand = Math.max(2, Math.ceil(s.population / 40));
    expect(bz.stock).toBeGreaterThan(0);
    expect(bz.stock).toBeLessThanOrEqual(demand * 3);
  });

  it("courts a townsperson until they'd say yes, and marries them; hands property on by the law to a grown child, who has come to work the workshop", () => {
    const { town, world, store, realm } = game(1);
    const p = world.player;
    const home = p.site!;
    const romance = config.content.romance;
    config.content.romance = true;
    try {
      const day = world.day;
      const row = grown(store, home, day).find((r) => !r.spouse)!;
      const persona = { id: row.id, name: row.name, romance: { open: true } } as unknown as NpcPersona;
      const state = { metBefore: true, triggerDay: {}, relationship: 0, fear: 0, respect: 0, affection: 30 } as unknown as NpcState;
      const host: LifeHost = { world, store, site: () => home, agents: { [row.id]: { persona, state } }, members: () => [] };
      expect(lifeAct(host, "wed", { npc: row.id }).ok).toBe(false);
      let tries = 0;
      while ((state.affection < 50 || state.relationship < 20) && tries < 20) {
        world.day = day + ++tries;
        expect(lifeAct(host, "court", { npc: row.id }).ok).toBe(true);
        expect(lifeAct(host, "court", { npc: row.id }).ok).toBe(false);
      }
      const r = lifeAct(host, "wed", { npc: row.id });
      expect(r.ok).toBe(true);
      expect(familyOf(world).marriages.some((m) => m.a === PLAYER && m.b === row.id)).toBe(true);
      // A grown child of the player's (born in play) who lives here.
      p.money = 5000;
      lifeAct(town, "buyworkshop", { trade: "smith", confirm: true });
      const kid = { id: "kid1", name: "Wren Ashdown", bornOnDay: day - 30 * 48, parents: [PLAYER, row.id], minor: false, skills: { smithing: 2 }, voice: { gender: "female" } } as unknown as NpcPersona;
      registerTalker(world, kid, home);
      expect(childrenJoin(town, world.day).join(" ")).toMatch(/Wren Ashdown, grown now, has come to work in the family workshop/);
      expect(lifeOf(p).business!.employees.some((e) => e.id === "kid1" && e.talker)).toBe(true);
      lifePlayerDay(town, world.day + 1);
      expect(lifeOf(p).business!.ledger.at(-1)!.made).toBeGreaterThan(0);
      // No will: the kingdom's law gives it to the eldest grown child.
      const g = lifeAct(town, "bequeath", {});
      expect(g.ok).toBe(true);
      expect(lifeOf(p).given![0]!).toMatchObject({ to: "kid1", by: "law" });
      expect(lifeOf(p).holdings).toHaveLength(0);
      expect(lifeOf(p).business).toBeUndefined();
      void realm;
    } finally {
      config.content.romance = romance;
    }
  });
});

describe("N67: seekers on the road, other reasons, factions and crowns, bounties, gear, coaches", () => {
  it("a seeker walks the roads place by place, and meets the player in a town on their way", () => {
    const { world, realm } = game(1);
    const p = world.player;
    const home = p.site!;
    const far = Object.values(realm.settlements).filter((s) => !s.abandoned && !s.way && s.id !== home && !realm.settlements[home]!.roads.includes(s.id)).sort((a, b) => a.id.localeCompare(b.id))[0]!;
    const s: Seeker = { id: "sk1", who: "x", name: "Ada", why: "reward", from: far.id, deed: "d", to: home, due: 0, tries: 0, status: "travelling", day: world.day };
    setWalking(realm, s, far.id, home, world.day);
    expect(s.route!.length).toBeGreaterThanOrEqual(3);
    const mid = s.route![1]!;
    p.site = mid;
    let met: string | null = null;
    for (let d = world.day; d <= world.day + 30 && !met; d++) met = walkDay(realm, s, p, d);
    expect(met).toBe("met");
    expect(s.at).toBe(mid);
  });

  it("deeds against a gang's man sour the gang; a theft sets a bounty that goes on the boards of its crown and shuts their gates, coaches too", () => {
    const { town, world, store, realm } = game(1);
    const p = world.player;
    const home = p.site!;
    const gang = Object.values(realm.factions).find((f) => !f.dissolved && f.kind === "gang" && f.members.length > 1)!;
    townLearns(p, { actor: "player", kind: "killed", id: "k1", site: home, day: world.day, target: gang.members[0]! });
    countDeeds(realm, store, p);
    expect(reputeOf(p).factions![gang.id]!.trust).toBeLessThan(0);
    expect(reputeOf(p).factions![gang.id]!.fear).toBeGreaterThan(0);
    // Caught stealing in a town of a crown with other towns.
    const there = Object.values(realm.settlements).filter((s) => !s.abandoned && !s.way && s.kingdom && s.id !== home && Object.values(realm.settlements).filter((x) => x.kingdom === s.kingdom && !x.abandoned).length >= 3).sort((a, b) => a.id.localeCompare(b.id))[0]!;
    for (let i = 0; i < 6; i++) townLearns(p, { actor: "player", kind: "theft-caught", id: "theft1", site: there.id, day: world.day });
    const lines = bountiesDay(realm, store, p, world.day);
    expect(lines.join(" ")).toMatch(/price on your head/);
    const b = reputeOf(p).bounties![there.id]!;
    expect(store.jobs.job(b.jobs[0]!)!.kind).toBe("bounty");
    // Word of it reaches another town of the crown: the bounty goes up there, and its gate shuts.
    workViews(realm, p, world.day + 20);
    bountiesDay(realm, store, p, world.day + 20);
    const other = b.jobs.map((j) => j.split(":").at(-1)!).find((x) => x !== there.id);
    expect(other).toBeDefined();
    expect(realm.settlements[other!]!.kingdom).toBe(there.kingdom);
    expect(gateRefusal(realm, store, p, other!, world.day + 20)).toMatch(/price on your head/);
    // The player can't take the job on themselves.
    p.site = there.id;
    expect(playerClaim(town as never, b.jobs[0]!).ok).toBe(false);
    p.site = home;
    // A coach won't take them where they're turned away.
    const coachTown = Object.values(realm.settlements).find((x) => !x.abandoned && !x.way && (x.kind === "town" || x.kind === "city") && x.id !== there.id)!;
    p.site = coachTown.id;
    p.banished = { [there.id]: world.day + 100 };
    const q = quoteCoach(town, there.id, world.day * 1440 + 600);
    expect(q.ok).toBe(false);
    p.site = home;
  });

  it("a friendly place sends word of someone coming; a respected place with a pack at its door sends for help; a lender comes for a loan", () => {
    const { world, store, realm } = game(1);
    const p = world.player;
    const home = p.site!;
    const day = world.day;
    const friend = realm.settlements[home]!.roads.map((id) => realm.settlements[id]!).find((s) => !s.abandoned && grown(store, s.id, day).length > 0)!;
    const r = reputeOf(p);
    r.view[friend.id] = { trust: 30, fear: 0, respect: 30, affection: 30, day };
    r.seekers.push({ id: "skA", who: "fig-x", name: "Grim", why: "threaten", from: friend.id, deed: "d", to: home, due: day + 5, tries: 0, status: "travelling", day });
    const pk = Object.values(realm.packs).find((x) => x.near === friend.id) ?? Object.values(realm.packs)[0]!;
    pk.near = friend.id;
    pk.count = 5;
    const lender = { id: "lender1", name: "Old Tam" };
    p.commitments = [{ id: "c1", kind: "repay_loan", what: "to repay 50", amount: 50, due: (day - 1) * 1440, owner: "player", toWhom: lender.id, status: "open" }] as never;
    const senders = otherSenders(realm, store, p, day, (id) => (id === lender.id ? { name: lender.name, site: friend.id } : null));
    const whys = senders.map((x) => x.why);
    expect(whys).toContain("warn");
    expect(whys).toContain("request");
    expect(whys).toContain("collect");
    expect(senders.find((x) => x.why === "warn")!.about).toBe("skA");
    // Every one a real person.
    for (const x of senders.filter((y) => y.why !== "collect")) expect(store.people.get(x.who) ?? realm.figures[x.who]).toBeDefined();
  });

  it("fine arms earn a stranger's respect", () => {
    const { world } = game(1);
    const p = world.player;
    p.equipment = { weapon: "iron sword" } as never;
    const plain = gearImpression({ equipment: {} });
    expect(plain.respect).toBe(0);
    p.equipment = { weapon: "forge hammer" } as never;
    expect(gearImpression(p).respect).toBeGreaterThan(0);
    const st = { metBefore: false, triggerDay: {}, relationship: 0, fear: 0, respect: 0, affection: 0 } as unknown as NpcState;
    expect(firstImpression(st, p, world.day)).toBe(true);
    expect(st.respect).toBeGreaterThan(0);
  });

  it("the day's work runs end to end without throwing", () => {
    const { world, store, realm } = game(2);
    const p = world.player;
    for (let d = world.day + 1; d <= world.day + 10; d++) reputePlayerDay({ realm, store, player: p }, d);
    expect(reputeOf(p).trail.length).toBeGreaterThan(0);
  });
});

describe("N68: legends from stories, monuments, fading, bards on the road, model words", () => {
  function legendAt(site: string, kind: Legend["kind"], weight: number, day: number, name: string): Legend {
    return { id: `lgt${weight}`, kind, title: `the ${name} test`, facts: { actor: "Bran", deed: "Bran fell.", target: null, place: site, placeName: name, dead: 12, outcome: null }, refs: [], people: [], day, last: day, base: weight, weight };
  }

  it("a closed, well-told story becomes a legend; a great legend gets a monument from its crown", () => {
    const { world, store, realm } = game(1);
    const home = world.player.site!;
    const rows = grown(store, home, world.day);
    const story = { id: "st9-1", refs: ["e1", "e2", "e3"], sink: "e3", score: 40, people: [rows[0]!.id, rows[1]!.id], places: [home], deaths: 1, title: `The quarrel between ${rows[0]!.name} and ${rows[1]!.name}: an insult, a fight, a death.`, summary: "It began with an insult. It has come to a death.", worded: "template", firstDay: 2, lastDay: 9, open: false };
    store.sql("INSERT INTO stories (id, sink, score, data, first_day, last_day, open) VALUES (?, ?, ?, ?, ?, ?, ?)").run(story.id, story.sink, story.score, JSON.stringify(story), 2, 9, 0);
    const st = legendsOf(realm);
    const made = legendsFromStories(realm, st, store);
    expect(made).toHaveLength(1);
    expect(made[0]!.story).toBe("st9-1");
    expect(made[0]!.title).toBe(`the quarrel between ${rows[0]!.name} and ${rows[1]!.name}`);
    expect(legendsFromStories(realm, st, store)).toHaveLength(0);
    // A great legend at a crowned place: its crown's seat pays for a stone.
    const s = Object.values(realm.settlements).find((x) => !x.abandoned && !x.way && x.kingdom)!;
    const seat = realm.settlements[realm.kingdoms[s.kingdom!]!.capital]!;
    seat.treasury = Math.max(seat.treasury, 2000);
    const before = seat.treasury;
    st.legends.push(legendAt(s.id, "hero", LEGENDS.monumentAt + 5, world.day, s.name));
    expect(raiseMonuments(realm, st, world.day + 1, store)).toHaveLength(1);
    expect(seat.treasury).toBeLessThan(before);
    expect([...store.marks.of(s.id).keys()].some((id) => id.startsWith("monument:"))).toBe(true);
    expect(legendLore(realm, s.id).some((l) => l.id.startsWith("realm.monument_"))).toBe(true);
  });

  it("an unsung legend fades from lore; a bard takes a place's songs to the next inn town", () => {
    const { world, store, realm } = game(1);
    const st = legendsOf(realm);
    const inn = Object.values(realm.settlements).filter((s) => !s.abandoned && !s.way && (s.buildings.inn ?? 0) > 0 && grown(store, s.id, world.day).some((r) => r.job === "innkeeper")).sort((a, b) => a.id.localeCompare(b.id))[0]!;
    const l = legendAt(inn.id, "deed", LEGENDS.at, 1, inn.name);
    st.legends.push(l);
    const y = config.daysPerYear;
    expect(fadeLegends(st, 3 * y)).toBe(1);
    expect(l.faded).toBe(3 * y);
    // A sung legend, at a place with an innkeeper: the bard walks it to a town two roads off at most.
    const l2 = { ...legendAt(inn.id, "war", 12, 10, inn.name), id: "lg2" };
    st.legends.push(l2);
    const song: Song = { id: "sg1", legend: "lg2", form: "song", by: "x", byName: "X", site: inn.id, made: 10, variant: 0, facts: l2.facts, text: "Come hear…", sung: { [inn.id]: 10 } };
    st.songs.push(song);
    const tourDay = Math.ceil(20 / LEGENDS.tourEvery) * LEGENDS.tourEvery;
    const who = bardTours(realm, st, tourDay, store);
    expect(who).toHaveLength(1);
    expect(Object.keys(song.sung).length).toBe(2);
    expect(store.people.get(who[0]!)!.job).toBe("innkeeper");
    expect(st.tours![0]!.from).toBe(inn.id);
    // One a fortnight: not again the next day.
    expect(bardTours(realm, st, tourDay + 1, store)).toHaveLength(0);
    expect(legendLore(realm, inn.id).some((x) => x.id === "realm.song_sg1")).toBe(true);
  });

  it("the model words a song from its facts; a song naming someone not in the facts keeps the template", async () => {
    const { world, realm } = game(1);
    const st = legendsOf(realm);
    const s = Object.values(realm.settlements)[0]!;
    st.legends.push(legendAt(s.id, "war", 12, world.day, s.name));
    st.songs.push({ id: "sgw", legend: st.legends.at(-1)!.id, form: "song", by: "x", byName: "Tam", site: s.id, made: world.day, variant: 0, facts: st.legends.at(-1)!.facts, text: "template", sung: { [s.id]: world.day } });
    const todo = songsToWord(realm, world.day);
    expect(todo.map((x) => x.song.id)).toContain("sgw");
    const w = todo.find((x) => x.song.id === "sgw")!;
    const good = await writeSongWords(new FakeProvider([say(JSON.stringify({ words: `Sing of Bran who fell at ${s.name}, and the twelve who lay beside.` }))]), { form: "song", title: w.title, facts: w.facts, names: w.names });
    expect(good).toMatch(/Bran/);
    const bad = await writeSongWords(new FakeProvider([say(JSON.stringify({ words: "Sing of Mordrake the Unseen, who fell at Glimmerhold long ago." }))]), { form: "song", title: w.title, facts: w.facts, names: w.names });
    expect(bad).toBeNull();
  });
});

describe("Stage 7 on the admin page", () => {
  it("shows bounties, factions' views, the farm and shop, monuments and what the player last heard of a place", () => {
    const { town, world, store, realm } = game(1);
    const p = world.player;
    const home = p.site!;
    p.money = 5000;
    lifeAct(town, "buyland", { confirm: true });
    const there = realm.settlements[home]!.roads[0]!;
    for (let i = 0; i < 6; i++) townLearns(p, { actor: "player", kind: "theft-caught", id: "theft1", site: there, day: world.day });
    const gang = Object.values(realm.factions).find((f) => !f.dissolved && f.kind === "gang" && f.members.length > 0)!;
    townLearns(p, { actor: "player", kind: "killed", id: "k1", site: home, day: world.day, target: gang.members[0]! });
    reputePlayerDay({ realm, store, player: p }, world.day);
    seePlace(realm, p, home, world.day);
    const ctx = { world: () => world, store } as never;
    const titles = playerWorldCardSections(ctx).map((x) => x.title).join(" | ");
    expect(titles).toMatch(/The player's life \(N66\)/);
    expect(titles).toMatch(/Bounties on the player \(N67\)/);
    expect(titles).toMatch(/factions and crowns \(N67\)/);
    const rows = playerWorldPlaceRows(ctx, home).map((r) => r[0]);
    expect(rows).toContain("Prices the player saw (N65)");
  });
});
