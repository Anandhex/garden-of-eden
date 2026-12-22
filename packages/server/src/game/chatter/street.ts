import type { StreetTalk } from "@garden-of-eden/shared";
import { commonsTalkLines } from "../commons/view.js";
import type { WorldStore } from "../db.js";
import { devotionTalkLines } from "../devotion/view.js";
import { estatesTalkLines } from "../estates/view.js";
import { husbandryTalkLines } from "../husbandry/view.js";
import { justiceTalkLines } from "../justice/view.js";
import { learningTalkLines } from "../learning/view.js";
import type { GameEvent } from "../events.js";
import type { Realm } from "../realm/types.js";
import { statecraftTalkLines } from "../statecraft/view.js";
import { priceFactorAt } from "../trade/model.js";

/**
 * What the street has to talk about: the words over the townsfolk's heads come from what is true of the place this week, not from a list
 * of stock remarks. Two kinds: what happened to people here these last days, as anyone saw or heard it (a birth, a wedding, a death, a
 * thief caught, a quarrel), and what the systems say of the place itself (the siege, the murrain, the strike, the reeve, the price of
 * bread). Worked out once a day for a place; the crowd (shared crowd.ts `chatLines`) picks from it by who is speaking.
 */

/** Public things only: nothing here was done in the dark. */
const PUBLIC = ["birth", "death", "marriage", "theft-caught", "sentence", "npc-fight", "quarrel", "built", "apprenticed", "promoted", "conversion", "appointed", "contest", "stillbirth", "affront"] as const;
const DAYS = 7;
const MOST = 24;
/** Of a kind at most this many, so a town of thousands has more to say than who was born. */
const PER_KIND = 5;

const said = new WeakMap<Realm, { key: number; lines: Record<string, string[]> }>();

/** What anyone of a place would say of it today: the systems' lines for someone with no house, no trade and no guild of their own. */
export function placeLines(realm: Realm, site: string, day: number): string[] {
  const had = said.get(realm);
  const key = day;
  if (had?.key === key && had.lines[site]) return had.lines[site];
  // Said by anyone of the place: a plain townsperson with no house, no trade and no guild has only the place's lines.
  const anyone = { id: "", name: "", site, home: null, job: "labourer", cls: "commoner", faction: null, master: null, gender: "male", spouse: null, traits: null };
  const lines = [
    ...statecraftTalkLines(realm, anyone, day),
    ...justiceTalkLines(realm, anyone, day),
    ...commonsTalkLines(realm, anyone, day),
    ...husbandryTalkLines(realm, anyone, day),
    ...estatesTalkLines(realm, anyone, day),
    ...learningTalkLines(realm, anyone, day),
    ...devotionTalkLines(realm, anyone, day),
  ];
  said.set(realm, { key, lines: { ...(had?.key === key ? had.lines : {}), [site]: lines } });
  return lines;
}

const memo = new WeakMap<WorldStore, Map<string, StreetTalk>>();

/** Whose news it is: those in it, and the parents of the dead and the newborn (a killer's name is on a death too: it isn't theirs). */
function whose(store: WorldStore, e: Pick<GameEvent, "kind" | "actor" | "target">): string[] {
  const ids = e.kind === "death" ? [e.actor] : [e.actor, e.target];
  const child = e.kind === "death" ? e.actor : e.kind === "birth" ? e.target : null;
  const row = child ? store.people.get(child) : null;
  return [...new Set([...ids, row?.mother, row?.father].filter((x): x is string => !!x))];
}

export function streetTalk(realm: Realm, store: WorldStore, site: string, day: number): StreetTalk {
  let per = memo.get(store);
  if (!per) memo.set(store, (per = new Map()));
  const key = `${site}|${day}`;
  const had = per.get(key);
  if (had) return had;
  const heard: StreetTalk["heard"] = [];
  const kinds = new Map<string, number>();
  for (let d = day - 1; d > day - 1 - DAYS && d > 0 && heard.length < MOST; d--) {
    const rows = [...store.eventsAt(site, d, PUBLIC)].sort((a, b) => b.importance - a.importance || (a.id < b.id ? -1 : 1));
    for (const e of rows) {
      const n = kinds.get(e.kind) ?? 0;
      if (n >= PER_KIND || heard.length >= MOST) continue;
      kinds.set(e.kind, n + 1);
      heard.push({ kind: e.kind, about: whose(store, e), text: e.details.replace(/\.$/, "").slice(0, 110) });
    }
  }
  const place = placeLines(realm, site, day).filter((t) => t.length <= 130 && !/^You\b/.test(t));
  const s = realm.settlements[site];
  const lord = s?.leader ? realm.figures[s.leader] : undefined;
  const ratio = s ? priceFactorAt(realm, site, "bread") : 1;
  const out: StreetTalk = { heard, place, bread: ratio >= 1.25 ? "dear" : ratio <= 0.8 ? "cheap" : "fair", ...(lord ? { lordIs: lord.gender === "female" ? "she" : "he" } : {}) };
  if (per.size > 60) per.delete(per.keys().next().value!);
  per.set(key, out);
  return out;
}
