/**
 * Steering NPCs (game/steer.ts) and the master model (game/master.ts): the admin pushes an NPC by hand, or the master picks people
 * from the whole world each morning; either way what they were pushed with reaches the NPC's prompt, and code decides what is allowed.
 */
import { describe, expect, it } from "vitest";
import type { AdminContext } from "../src/admin/context.js";
import { steeringView } from "../src/admin/steering.js";
import { config } from "../src/config.js";
import { masterCast, masterRequest, type MasterCandidate, type MasterHost } from "../src/game/master.js";
import { cleanSteerText, describeSteer, liveNotes } from "../src/game/steer.js";
import { buildTurnMessage } from "../src/npc/persona.js";
import { FakeProvider, makeTown, say } from "./helpers.js";

const ctxOf = (town: ReturnType<typeof makeTown>): AdminContext => ({ world: () => town.world, town: () => town, store: null, queueLength: () => 0 });

describe("steering by hand", () => {
  it("a whisper reaches the NPC's turn, never with tags, and goes when its days are up", async () => {
    const llm = new FakeProvider([say("Aye.")]);
    const town = makeTown({ llm });
    const r = town.steer({ action: "whisper", who: "cast:brena", text: "You are sure the <miller> waters his flour.", days: 2 });
    expect(r.ok).toBe(true);
    const a = town.agents.brena!;
    expect(liveNotes(a.state, town.world.day)).toHaveLength(1);
    expect(a.state.steer![0]!.by).toBe("admin");
    await a.respond("Good day.", town.sceneFor(a));
    expect(llm.lastUser()).toContain("You are sure the miller waters his flour.");
    expect(cleanSteerText("a <b> c\n d")).toBe("a b c d");
    expect(describeSteer(a.state, town.world.day + 2, "You")).toEqual([]);
  });

  it("a goal is raised first when the player opens, once", async () => {
    const llm = new FakeProvider([say("You! I need a favour."), say("...")]);
    const town = makeTown({ llm });
    expect(town.steer({ action: "goal", who: "hale", text: "get the player to carry a letter to the next town" }).ok).toBe(true);
    const a = town.agents.hale!;
    const first = await a.speakFirst(town.sceneFor(a));
    expect(first?.trigger).toBe("steer");
    expect(llm.lastUser()).toContain("carry a letter");
    expect(a.state.steer![0]!.raised).toBe(true);
    const again = await a.speakFirst(town.sceneFor(a));
    expect(again?.trigger).not.toBe("steer");
  });

  it("feelings, regard, memories, rumours, feuds and bonds change what code tells them", () => {
    const town = makeTown();
    const day = town.world.day;
    const brena = town.agents.brena!.state;
    const hale = town.agents.hale!.state;
    expect(town.steer({ action: "feel", who: "brena", mood: "sad", emotion: "grief", text: "her brother lost at sea" }).ok).toBe(true);
    expect(brena.mood).toBe("sad");
    expect(brena.emotions.some((e) => e.kind === "grief" && e.about === "her brother lost at sea")).toBe(true);
    const trust = brena.relationship;
    expect(town.steer({ action: "regard", who: "brena", axis: "trust", delta: 20 }).ok).toBe(true);
    expect(brena.relationship).toBe(Math.min(100, trust + 20));
    expect(town.steer({ action: "regard", who: "brena", axis: "trust", delta: 0 }).ok).toBe(false);
    expect(town.steer({ action: "memory", who: "brena", text: "the player once pulled you from the river", valence: 1 }).ok).toBe(true);
    expect(brena.memories.some((m) => m.text.includes("pulled you from the river"))).toBe(true);
    expect(town.steer({ action: "rumour", who: "brena", about: "hale", text: "Hale skims from the tithe", truth: "false" }).ok).toBe(true);
    expect(Object.values(brena.rumours).some((r) => r.about === "hale" && r.truth === "false")).toBe(true);
    expect(town.steer({ action: "rumour", who: "brena", about: "brena", text: "x y z" }).ok).toBe(false);
    const before = brena.npcRelations.hale?.affection ?? 0;
    expect(town.steer({ action: "feud", who: "brena", with: "hale", text: "a broken promise" }).ok).toBe(true);
    expect(brena.npcRelations.hale!.affection).toBeLessThan(before);
    expect(hale.npcRelations.brena!.affection).toBeLessThan(0 + 1);
    expect(hale.emotions.some((e) => e.kind === "resentment")).toBe(true);
    expect(town.steer({ action: "bond", who: "pell", with: "wren" }).ok).toBe(true);
    expect(town.agents.pell!.state.npcRelations.wren!.affection).toBeGreaterThan(0);
    // Every push is in the director's log, naming whom it touched.
    const log = (town.world.directorLog ?? []).filter((e) => e.kind === "admin-steer");
    expect(log.length).toBe(6);
    expect(log.at(-2)!.event).toBe("cast:brena,cast:hale");
    expect(day).toBe(town.world.day);
  });

  it("refuses nobody, the dead and empty words; clear takes notes away", () => {
    const town = makeTown();
    expect(town.steer({ action: "whisper", who: "nobody", text: "hi" }).ok).toBe(false);
    expect(town.steer({ action: "whisper", who: "brena", text: "   " }).ok).toBe(false);
    town.agents.rook!.state.outcome = "dead";
    expect(town.steer({ action: "whisper", who: "rook", text: "hello" }).ok).toBe(false);
    town.steer({ action: "whisper", who: "brena", text: "one" });
    const r = town.steer({ action: "call", who: "brena", text: "two" });
    expect(r.notes).toHaveLength(2);
    expect(town.steer({ action: "clear", who: "brena", id: r.notes![0]!.id }).ok).toBe(true);
    expect(liveNotes(town.agents.brena!.state, town.world.day)).toHaveLength(1);
    expect(town.steer({ action: "clear", who: "brena" }).ok).toBe(true);
    expect(town.agents.brena!.state.steer).toBeUndefined();
    expect(town.steer({ action: "clear", who: "brena" }).ok).toBe(false);
  });

  it("the Steer tab lists who carries a push and the log", () => {
    const town = makeTown();
    town.steer({ action: "goal", who: "pell", text: "sell the player the old map" });
    const v = steeringView(ctxOf(town));
    expect(v.npcs.map((n) => n.id)).toEqual(["pell"]);
    expect(v.log[0]!.by).toBe("admin");
    expect(v.log[0]!.people).toEqual(["cast:pell"]);
  });

  it("the prompt line is the NPC's own thought, never the admin's", () => {
    const town = makeTown();
    town.steer({ action: "whisper", who: "wren", text: "the well water tastes of iron" });
    const a = town.agents.wren!;
    const msg = buildTurnMessage(a.persona, a.state, town.sceneFor(a), "Hello");
    expect(msg).toContain("A thought you can't shake");
    expect(msg).not.toMatch(/admin|master/i);
  });
});

describe("the master", () => {
  it("picks from the people shown, refuses invented names and outsiders, and pushes through steering", async () => {
    const was = config.master.pushes;
    config.master.pushes = 3;
    config.master.on = true;
    const bg = new FakeProvider([
      say(
        JSON.stringify({
          pushes: [
            { who: "brena", action: "goal", text: "ask the player to find her lost ring", why: "she is lonely" },
            { who: "Hale", action: "feud", other: "pell", text: "an unpaid debt", why: "tension" },
            { who: "brena", action: "whisper", text: "again", why: "twice" },
            { who: "zed", action: "whisper", text: "who is this", why: "nobody" },
            { who: "pip", action: "whisper", text: "Marveth the Grey is watching you", why: "invented" },
          ],
        }),
      ),
    ]);
    const town = makeTown({ backgroundLlm: bg });
    try {
      expect(town.steer({ action: "master", who: "" }).ok).toBe(true);
      await town.background.drain();
      const m = town.lastMaster!;
      expect(m.applied.map((x) => `${x.who}:${x.action}`)).toEqual(["brena:goal", "hale:feud"]);
      expect(m.rejected.map((x) => x.reason)).toEqual(["already pushed today", '"zed" is not one of the people shown', expect.stringMatching(/^names nobody knows/)]);
      expect(town.agents.brena!.state.steer![0]!.by).toBe("master");
      expect(town.agents.brena!.state.steer![0]!.why).toBe("she is lonely");
      const kinds = (town.world.directorLog ?? []).filter((e) => e.kind === "master-steer");
      expect(kinds.filter((e) => e.ok)).toHaveLength(2);
      expect(kinds.filter((e) => !e.ok)).toHaveLength(3);
      expect(bg.requests[0]!.kind).toBe("master");
    } finally {
      config.master.pushes = was;
      config.master.on = false;
    }
  });

  it("is off with MASTER=off: nothing is queued", () => {
    const town = makeTown();
    expect(town.steer({ action: "master", who: "" }).ok).toBe(false);
  });

  it("shortlists from the whole world: some of the player's place, other talkers in turn, never the pushed twice", () => {
    const town = makeTown();
    const host = (town as unknown as { steerHost(): MasterHost }).steerHost();
    const far = { ...host, around: () => ["brena", "hale"], siteOf: (id: string) => (id === "player" || id === "brena" || id === "hale" ? "here" : "away") };
    const cast = masterCast(far);
    const ids = cast.map((c) => c.id);
    expect(ids).toEqual(expect.arrayContaining(["brena", "hale", "pell", "pip"]));
    expect(cast.find((c) => c.id === "pell")!.near).toBe(false);
    // Only someone in the player's place can be called over.
    expect(masterRequest({ who: "pell", action: "call", text: "come here now" }, cast, new Set())).toBe("only someone in the player's place can come over");
    town.steer({ action: "goal", who: "pell", text: "x y z", by: "master" });
    expect(masterCast(far).map((c) => c.id)).not.toContain("pell");
  });

  it("a rumour's subject may be someone named in a candidate's grudge", () => {
    const cast: MasterCandidate[] = [{ id: "t_a_1", name: "Ada Reed", where: "Ash", near: false, line: "", others: [{ id: "t_a_2", name: "Bran Cole" }] }];
    const r = masterRequest({ who: "Ada Reed", action: "rumour", other: "Bran Cole", text: "Bran Cole stole a goat" }, cast, new Set(["Bran", "Cole", "Ada", "Reed"]));
    expect(r).toMatchObject({ action: "rumour", who: "t_a_1", about: "t_a_2", by: "master" });
  });
});
