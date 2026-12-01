import type { NpcPersona, NpcState, PlayerState } from "../../npc/types.js";
import type { WorldStore } from "../db.js";
import { outbreakAt } from "../epidemic/model.js";
import { aboutOf, whereOf } from "../follow/follow.js";
import { parseRef } from "../gossip/refs.js";
import { dominant, MOOD_WORDS } from "../mood/model.js";
import { FAMINE } from "../realm/economy.js";
import { titled } from "../realm/figures.js";
import type { Realm } from "../realm/types.js";
import { hearOfPerson, hearOfPlace, placeNews, placesOf, type PlaceSeen } from "./model.js";

/**
 * The player's knowledge of places and people kept up (N65 steps 3–5), in code, from what the player meets:
 *
 * - **On arrival and each day there,** a place's page is written from what they see: its head, crown, size, food and fortune, mood and
 *   dangers, dated. Its road neighbours are heard of (anyone at an inn can name the next towns).
 * - **Each piece of news learned** (`player.known`, N24/N33) puts the place it happened on the map as heard of (from whoever told it),
 *   goes on that place's page, and moves the last known whereabouts of the people it is about.
 * - **People met in person** (talkers who have met the player) are known, last seen where they were met.
 *
 * Nothing here reads where a person really is: a person's page is stale until news of them arrives.
 */
export interface KnownHost {
  realm: Realm;
  store?: WorldStore | undefined;
  player: PlayerState;
  /** Talkers here, with whether they have met the player. */
  talkers?: Array<{ persona: Pick<NpcPersona, "id" | "name">; state: Pick<NpcState, "metBefore"> }>;
}

const foodWords = (f: number) => (f < FAMINE ? "famine" : f < 35 ? "short" : f < 75 ? "enough" : "plenty");
const fortuneWords = (p: number) => (p >= 65 ? "thriving" : p >= 35 ? "getting by" : "poor");

/** What the player sees of a place, now. */
export function seeOf(realm: Realm, site: string, day: number): PlaceSeen | null {
  const s = realm.settlements[site];
  if (!s) return null;
  const head = s.leader ? realm.figures[s.leader] : undefined;
  const dangers: string[] = [];
  for (const pk of Object.values(realm.packs)) if (pk.near === site && pk.count > 0) dangers.push(`${pk.species.replace(/_/g, " ")}s about (${pk.count})`);
  for (const f of Object.values(realm.factions)) if (!f.dissolved && f.kind === "gang" && f.seat === site) dangers.push(`${f.name} keep a hideout near`);
  const ob = outbreakAt(realm, site);
  if (ob) dangers.push("sickness in the town");
  if (s.fallen) dangers.push(`fallen to ${s.fallen.to === "pack" ? "beasts" : "a gang"}`);
  const m = dominant(s.mood);
  return {
    day,
    head: head ? titled(head) : null,
    kingdom: s.kingdom ? (realm.kingdoms[s.kingdom]?.name ?? null) : null,
    population: s.population,
    food: foodWords(s.food),
    fortune: fortuneWords(s.prosperity),
    mood: m ? MOOD_WORDS[m] : null,
    dangers,
    prosperity: Math.round(s.prosperity),
    stores: Math.round(s.food),
    treasury: s.treasury,
  };
}

/** The player is at a place (arrived, or living a day there): its page is written from what they see, and its neighbours heard of. */
export function seePlace(realm: Realm, p: PlayerState, site: string, day: number): void {
  const s = realm.settlements[site];
  if (!s) return;
  const n = (placesOf(p)[site] ??= {});
  n.visited = day;
  const seen = seeOf(realm, site, day);
  if (seen) n.seen = seen;
  for (const r of s.roads) if (realm.settlements[r]) hearOfPlace(p, r, day, `folk in ${s.name}`);
}

/** Who told them, in words: a person by name, a place's travellers. */
function fromWords(h: KnownHost, from: string | undefined, how: string): string {
  if (how === "saw") return "seen";
  if (!from) return how === "news" ? "news" : "word of mouth";
  const row = h.store?.people.get(from);
  if (row) return row.name;
  const t = h.talkers?.find((x) => x.persona.id === from);
  if (t) return t.persona.name;
  const s = h.realm.settlements[from];
  if (s) return `travellers from ${s.name}`;
  return "word of mouth";
}

/** The place a ref happened at, as far as it says. */
function placeOfRef(h: KnownHost, ref: string): string | null {
  const r = parseRef(ref);
  if (!r) return null;
  if (r.kind === "n") return h.realm.news.find((x) => x.id === r.id)?.at ?? null;
  if (!h.store) return null;
  if (r.kind === "e") return h.store.eventById(r.id)?.site ?? null;
  if (r.kind === "d") {
    const row = h.store.people.get(r.id);
    return row?.site ?? null;
  }
  return null;
}

/** A person's name, as the world has it (the record or the figure): only for someone the news names. */
function nameOf(h: KnownHost, id: string): string | null {
  if (id === "player") return null;
  return h.store?.people.get(id)?.name ?? h.realm.figures[id]?.name ?? null;
}

/**
 * Take in the news learned since the last look: places heard of, their pages, and people's whereabouts. Cheap: only the refs learned on
 * or after the day of the last look.
 */
export function takeInKnown(h: KnownHost, day: number): number {
  const p = h.player;
  const since = p.knownSeen ?? 0;
  const known = p.known ?? {};
  let n = 0;
  for (const [ref, e] of Object.entries(known)) {
    if (e.day < since) continue;
    const site = placeOfRef(h, ref);
    const from = fromWords(h, e.from, e.how);
    if (site && h.realm.settlements[site]) {
      hearOfPlace(p, site, e.day, from);
      placeNews(p, site, ref);
    }
    if (h.store) {
      for (const who of aboutOf(h.realm, h.store, ref)) {
        const name = nameOf(h, who);
        if (!name) continue;
        const at = whereOf(h.realm, h.store, ref, who);
        hearOfPerson(p, who, name, e.day, at ? { site: at.site, how: from, sure: e.accuracy ?? 1, ...(at.dead ? { dead: true } : {}) } : undefined);
      }
    }
    n++;
  }
  p.knownSeen = day;
  return n;
}

/** People met here in person: known, last seen here today. */
export function meetPeople(h: KnownHost, site: string, day: number): void {
  for (const t of h.talkers ?? []) if (t.state.metBefore) hearOfPerson(h.player, t.persona.id, t.persona.name, day, { site, how: "seen", sure: 1 }, true);
}

/** The player's day for N65: the place they're in seen, news taken in, people met. Never writes anything but the player's own notes. */
export function knownPlayerDay(h: KnownHost, day: number): void {
  const p = h.player;
  const site = p.road ? null : (p.site ?? null);
  if (site) {
    seePlace(h.realm, p, site, day);
    meetPeople(h, site, day);
  }
  takeInKnown(h, day);
}
