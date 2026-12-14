import { beforeEach, describe, expect, it, vi } from "vitest";
import { config } from "../src/config.js";
import { WorldStore } from "../src/game/db.js";
import { seedOutbreak } from "../src/game/epidemic/day.js";
import { peekEpidemics } from "../src/game/epidemic/model.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { pickStartSite } from "../src/game/realm/start.js";
import type { GuildTrade, Realm, RealmFaction } from "../src/game/realm/types.js";
import { LOOKOUT_SPRING } from "../src/game/realm/travel.js";
import { apprenticesDay } from "../src/game/roles/apprentices.js";
import { groundOf, groundsDay } from "../src/game/roles/grounds.js";
import { harvestDay, harvestHands } from "../src/game/roles/harvest.js";
import { hiredAs, payHires } from "../src/game/roles/hire.js";
import { lookoutsDay } from "../src/game/roles/lookouts.js";
import { postDay } from "../src/game/roles/posts.js";
import { roundsDay } from "../src/game/roles/rounds.js";
import { hallCap, roleFor } from "../src/game/roles/rosters.js";
import { CROWDS, DARK_LANES, isLookout, thievesDay } from "../src/game/roles/thieves.js";
import { postWords, tradesDay, tradesRows } from "../src/game/roles/trades.js";
import { beatOf, placeDistricts } from "../src/game/roles/watch.js";
import { LOOKOUT_COVER } from "../src/game/thieves/crime.js";
import { seasonOf } from "../src/game/weather.js";
import { materialisePeople } from "../src/store/materialise.js";
import type { PersonRow } from "../src/store/peopleStore.js";

/**
 * N73 step 6: the other trades. Smiths swear their apprentices with them, farmers take on harvest hands who reap with their household,
 * healers walk district rounds and nurse a sick place, hunters keep a pack's range and thin it, a den's thieves work named streets with
 * lookouts watching the watch, and gangs pay lookouts on the road. People are found by their job, never by name.
 */
vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 });

beforeEach(() => {
  config.peopleLazy = "";
  config.realm = true;
  config.realmSeed = undefined;
  config.director = false;
});

function world(seed = 1) {
  const realm = generateRealm(seed, 1);
  const store = new WorldStore(":memory:");
  materialisePeople(realm, store.people, 1);
  const start = pickStartSite(realm, realm.seed);
  return { realm, store, start };
}

const rowsAt = (store: WorldStore, site: string) => (store.people.loadSite(site, "full") as PersonRow[]).filter((r) => r.death === null);

/** A guild of a trade seated at a place, for the test. */
function guildHere(realm: Realm, site: string, trade: GuildTrade, kind: "guild" | "association" | "gang" = "guild"): RealmFaction {
  const proto = Object.values(realm.factions).find((f) => f.kind === "guild")!;
  const id = `f-test-${trade}-${kind}`;
  const f = { ...structuredClone(proto), id, name: `The Test ${trade}`, kind, trade: kind === "gang" ? undefined : trade, seat: site, branches: [], members: [], wealth: 1000, dissolved: undefined } as RealmFaction;
  realm.factions[id] = f;
  return f;
}

function swear(store: WorldStore, fac: RealmFaction, rows: PersonRow[]): PersonRow[] {
  for (const r of rows) {
    store.people.update(r.id, { faction: fac.id });
    r.faction = fac.id;
  }
  return rows;
}

describe("N73 step 6: apprentices", () => {
  it("an apprentice is sworn to the smiths with their master, and leaves when the master isn't of it", () => {
    const { realm, store, start } = world(1);
    const fac = guildHere(realm, start, "smiths");
    const rows = rowsAt(store, start);
    const smith = rows.find((r) => r.job === "smith") ?? rows.find((r) => r.job === "labourer")!;
    store.people.update(smith.id, { job: "smith", faction: fac.id });
    const lad = rows.find((r) => r.job === "labourer" && r.id !== smith.id && !r.faction)!;
    store.people.update(lad.id, { job: "apprentice", master_id: smith.id, master: smith.name });
    apprenticesDay(realm, store, start, rowsAt(store, start));
    expect(store.people.get(lad.id)!.faction).toBe(fac.id);
    expect(roleFor(fac, "apprentice")?.title).toBe("apprentice");
    store.people.update(smith.id, { faction: null });
    apprenticesDay(realm, store, start, rowsAt(store, start));
    expect(store.people.get(lad.id)!.faction).toBeNull();
  });
});

describe("N73 step 6: healers' rounds", () => {
  it("healers keep districts, the rough quarters first, and nurse a sick place", () => {
    const { realm, store, start } = world(1);
    const fac = guildHere(realm, start, "healers");
    const rows = rowsAt(store, start);
    const healers = swear(store, fac, rows.filter((r) => r.job === "priest" || r.job === "acolyte").slice(0, 3));
    if (healers.length === 0) {
      const r = rows.find((x) => x.job === "labourer")!;
      store.people.update(r.id, { job: "acolyte" });
      swear(store, fac, [{ ...r, job: "acolyte" }]);
    }
    roundsDay(realm, store, start, 3, rowsAt(store, start));
    const posted = rowsAt(store, start).filter((r) => r.faction === fac.id && beatOf(r));
    expect(posted.length).toBeGreaterThan(0);
    const ids = new Set(placeDistricts(realm, start).map((d) => d.id));
    for (const r of posted) {
      expect(ids.has(beatOf(r)!)).toBe(true);
      expect(postWords(realm, store, r)).toMatch(/^rounds in /);
    }
    const o = seedOutbreak(realm, start, "plague", 3, { via: "test" }, 5);
    expect(o).not.toBeNull();
    roundsDay(realm, store, start, 4, rowsAt(store, start));
    const now = peekEpidemics(realm)!.outbreaks.find((x) => x.id === o!.id)!;
    expect(now.nursed?.by).toBe(`f:${fac.id}`);
    expect(now.nursed!.until).toBeGreaterThanOrEqual(4);
  });
});

describe("N73 step 6: thieves' streets", () => {
  it("cutpurses work the crowds, footpads the dark lanes, lookouts where the thieves are", () => {
    const { realm, store, start } = world(1);
    const fac = guildHere(realm, start, "thieves");
    const rows = rowsAt(store, start);
    const crew = swear(store, fac, [...rows.filter((r) => r.job === "beggar").slice(0, 3), ...rows.filter((r) => r.job === "labourer").slice(0, 2), ...rows.filter((r) => r.job === "porter").slice(0, 1)]);
    const ranks: Record<string, "cutpurse" | "footpad"> = {};
    crew.forEach((r, i) => (ranks[r.id] = i % 2 === 0 ? "cutpurse" : "footpad"));
    store.records.put({ id: `den:${start}`, kind: "den", site: start, a: fac.id, b: null, since: 1, status: "open", ended: null, data: { guild: fac.id, stash: 0, coin: 0, ranks, heat: 0, thefts: 0, fenced: 0, arrests: 0 } });
    thievesDay(realm, store, start, 3, rowsAt(store, start));
    const kinds = new Map(placeDistricts(realm, start).map((d) => [d.id, d.kind]));
    const after = rowsAt(store, start).filter((r) => r.faction === fac.id);
    let placed = 0;
    for (const r of after) {
      const b = beatOf(r);
      if (!b) continue;
      placed++;
      if (isLookout(realm, r)) continue;
      const table = ranks[r.id] === "cutpurse" ? CROWDS : DARK_LANES;
      expect(table[kinds.get(b)!] ?? 0).toBeGreaterThan(0);
    }
    expect(placed).toBeGreaterThan(0);
    const look = after.find((r) => isLookout(realm, r));
    if (look) {
      const thieves = new Set(after.filter((r) => !isLookout(realm, r)).map((r) => beatOf(r)));
      expect(thieves.has(beatOf(look))).toBe(true);
      expect(postWords(realm, store, look)).toMatch(/watches the watch/);
    }
    expect(LOOKOUT_COVER()).toBeLessThan(1);
    // Off the guild, off the street.
    const one = after.find((r) => beatOf(r))!;
    store.people.update(one.id, { faction: null });
    tradesDay(realm, store, start, 4, rowsAt(store, start));
    expect(beatOf(store.people.get(one.id)!)).toBeNull();
  });
});

describe("N73 step 6: hunters' grounds", () => {
  it("each hunter keeps a pack's range near the place and thins it, never to nothing", () => {
    const { realm, store, start } = world(1);
    const fac = guildHere(realm, start, "hunters");
    const rows = rowsAt(store, start);
    const hunters = swear(store, fac, rows.filter((r) => r.job === "hunter").slice(0, 2));
    if (hunters.length === 0) {
      const r = rows.find((x) => x.job === "labourer")!;
      store.people.update(r.id, { job: "hunter" });
      swear(store, fac, [{ ...r, job: "hunter" }]);
    }
    const pack = Object.values(realm.packs).find((p) => p.count > 3)!;
    pack.near = start;
    pack.bounty = 50;
    const before = pack.count;
    let killed = 0;
    for (let d = 2; d < 80; d++) killed += groundsDay(realm, store, start, d, rowsAt(store, start));
    const h = rowsAt(store, start).find((r) => r.faction === fac.id)!;
    expect(groundOf(realm, store, h)).toMatch(/ near /);
    expect(killed).toBeGreaterThan(0);
    expect(pack.count).toBeLessThan(before);
    expect(pack.count).toBeGreaterThanOrEqual(1);
  });
});

describe("N73 step 6: harvest hands", () => {
  it("in autumn a farmer takes on hands, paid by the association, who reap with the household", () => {
    const { realm, store, start } = world(1);
    const fac = guildHere(realm, start, "farmers", "association");
    const rows = rowsAt(store, start);
    const farmers = swear(store, fac, rows.filter((r) => r.job === "farmer").slice(0, hallCap(realm, start, roleFor(fac, "farmer")!)));
    expect(farmers.length).toBeGreaterThan(0);
    expect(harvestDay(realm, store, start, 1, rowsAt(store, start))).toEqual([]);
    let day = 1;
    while (seasonOf(day) !== "autumn") day++;
    const wealth = fac.wealth;
    const hands: PersonRow[] = [];
    for (let d = day; d < day + 5; d++) hands.push(...harvestDay(realm, store, start, d, rowsAt(store, start)));
    expect(hands.length).toBeGreaterThan(0);
    payHires(realm, store, day + 5);
    expect(fac.wealth).toBeLessThan(wealth);
    for (const h of hands) expect(h.faction).toBeNull();
    expect(hiredAs(store, hands[0]!.id, day + 4)).toMatch(/^harvest hand/);
    const employers = new Set(farmers.map((f) => f.id));
    expect(harvestHands(store, start, day + 4, employers).length).toBeGreaterThan(0);
    expect(tradesRows(realm, store, start, day + 4).some(([k]) => k === "Harvest hands")).toBe(true);
  });
});

describe("N73 step 6: gangs' lookouts", () => {
  it("a gang camped by a place pays lookouts for a week, and springs on the road more", () => {
    const { realm, store, start } = world(1);
    const g = guildHere(realm, start, "thieves", "gang");
    const chief = Object.values(realm.figures).find((f) => f.alive && !f.talks)!;
    g.members = [chief.id];
    g.leader = chief.id;
    let day = 2;
    while (!postDay(realm, start, `lookouts:${g.id}`, day)) day++;
    const taken = lookoutsDay(realm, store, start, day, rowsAt(store, start));
    expect(taken.length).toBeGreaterThan(0);
    expect(g.lookouts?.[start]).toBeGreaterThanOrEqual(day);
    expect(hiredAs(store, taken[0]!.id, day)).toMatch(/^lookout/);
    expect(LOOKOUT_SPRING()).toBeGreaterThan(0.3);
  });
});
