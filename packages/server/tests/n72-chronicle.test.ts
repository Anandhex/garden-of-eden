import { beforeEach, describe, expect, it } from "vitest";
import { config } from "../src/config.js";
import { WorldStore } from "../src/game/db.js";
import { seededRng } from "../src/game/dice.js";
import { directorDay } from "../src/game/realm/director.js";
import { dayLog, pushedToday } from "../src/game/realm/directorDay.js";
import { generateRealm } from "../src/game/realm/generate.js";
import { realmNews } from "../src/game/realm/log.js";
import type { Realm } from "../src/game/realm/types.js";
import { acceptsPerNight, eventsPerNight } from "../src/director/chronicle.js";
import { regionNews, runRegionChronicles, strangeNames } from "../src/director/regionChronicle.js";
import { FakeProvider } from "./helpers.js";

/**
 * N72 steps 4–5: every kingdom gets one chronicle call a night over its own news, through validators that refuse invented names and
 * places that aren't its own; the town's chronicle grows with its talkers; the director, the master and the chronicles share one day's log.
 */
beforeEach(() => {
  config.director = false;
  config.realm = true;
});

const placeIn = (r: Realm, k: string) => Object.values(r.settlements).filter((s) => s.kingdom === k && !s.abandoned).sort((a, b) => a.id.localeCompare(b.id))[0]!;
const tools = (...calls: Array<[string, Record<string, unknown>]>) => ({ text: "", toolCalls: calls.map(([name, args]) => ({ name, arguments: args })) });

describe("N72 step 4: a chronicle for every kingdom", () => {
  it("each kingdom with news gets one region-chronicle call a night; one without makes none; a night runs once", async () => {
    const r = generateRealm(1, 1);
    r.news = [];
    const ks = Object.keys(r.kingdoms).filter((k) => !r.kingdoms[k]!.fallen).sort();
    for (const k of ks.slice(0, -1)) realmNews(r, 5, placeIn(r, k).id, "raid", `Bandits raided ${placeIn(r, k).name}.`, 5, [placeIn(r, k).name]);
    const llm = new FakeProvider();
    const out = await runRegionChronicles({ llm, realm: r }, 5);
    expect(out.calls).toBe(ks.length - 1);
    expect(llm.requests.every((q) => q.kind === "region-chronicle")).toBe(true);
    expect(llm.requests[0]!.messages[0]!.content).toMatch(/Bandits raided/);
    expect((await runRegionChronicles({ llm, realm: r }, 5)).calls).toBe(0);
  });

  it("accepts news in a named place of the kingdom; refuses invented names, other kingdoms' places and unknown people", async () => {
    const r = generateRealm(2, 1);
    r.news = [];
    const k = Object.keys(r.kingdoms).sort()[0]!;
    const s = placeIn(r, k);
    const other = Object.values(r.settlements).find((x) => x.kingdom && x.kingdom !== k)!;
    realmNews(r, 7, s.id, "raid", `Wolves took sheep at ${s.name}.`, 5, [s.name]);
    const llm = new FakeProvider([
      tools(
        ["add_news", { place: s.name, text: `The folk of ${s.name} bar their doors at night.` }],
        ["add_news", { place: s.name, text: `The witch Zorbaxa cursed ${s.name}.` }],
        ["add_lore", { place: other.name, text: `A dark year for ${other.name}.` }],
        ["propose_trait_shift", { who: "Nobody Atall", trait: "bravery", delta: 1 }],
      ),
    ]);
    const before = r.news.length;
    const out = await runRegionChronicles({ llm, realm: r }, 7);
    expect(out.accepted.map((a) => a.kind)).toEqual(["add_news"]);
    expect(out.rejected.map((x) => x.reason).join(" | ")).toMatch(/invented names: Zorbaxa.*no place called.*nobody called/);
    expect(r.news.length).toBe(before + 1);
    expect(r.news.at(-1)).toMatchObject({ at: s.id, kind: "chronicle" });
    expect(dayLog(r, 7).chronicled.length).toBe(4);
    expect(strangeNames("Wolves came. Then Ada fled to Brennock.", ["Brennock"])).toEqual(["Ada"]);
  });

  it("a proposed job goes on a place's board only against a pack or dungeon that is really near it", async () => {
    const r = generateRealm(1, 1);
    r.news = [];
    const pack = Object.values(r.packs).find((p) => p.count >= 2 && r.settlements[p.near]?.kingdom && r.settlements[p.near]!.treasury > 50)!;
    const s = r.settlements[pack.near]!;
    realmNews(r, 9, s.id, "beasts", `Beasts were seen near ${s.name}.`, 4, [s.name]);
    const store = new WorldStore(":memory:");
    const llm = new FakeProvider([tools(["propose_job", { place: s.name, about: `${pack.species}s`, reward: 100 }], ["propose_job", { place: s.name, about: "dragons", reward: 100 }])]);
    const out = await runRegionChronicles({ llm, realm: r, store }, 9);
    expect(out.accepted.map((a) => a.kind)).toEqual(["propose_job"]);
    const job = store.jobs.list((j) => j.target === pack.id)[0]!;
    expect(job).toMatchObject({ site: s.id, kind: "cull", giver: `s:${s.id}` });
    expect(job.reward).toBeLessThanOrEqual(Math.min(100, s.treasury * 0.08));
    expect(regionNews(r, s.kingdom!, 9).length).toBe(1);
  });

  it("the town's chronicle takes more events and keeps more as its talkers grow", () => {
    expect(eventsPerNight(0)).toBe(4);
    expect(eventsPerNight(16)).toBe(6);
    expect(eventsPerNight(400)).toBe(12);
    expect(acceptsPerNight(0)).toBe(Math.max(config.directorMaxPerNight, 3));
    expect(acceptsPerNight(400)).toBe(9);
  });
});

describe("N72 step 5: one day's log", () => {
  it("the director's morning opens the day's log with its pushes; the master sees them as done", () => {
    const r = generateRealm(2, 1);
    const done = directorDay(r, 3, seededRng(3));
    expect(r.directorDay?.day).toBe(3);
    expect(r.directorDay!.pushes.length).toBe(done.length);
    const pushed = pushedToday(r, 3);
    for (const p of done.filter((x) => x.ok)) expect(pushed.has(p.target)).toBe(true);
    expect(pushedToday(r, 4).size).toBe(0);
    directorDay(r, 4, seededRng(4));
    expect(r.directorDay!.day).toBe(4);
  });
});
