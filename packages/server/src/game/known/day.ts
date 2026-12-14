import type { NpcPersona, NpcState, PlayerState } from "../../npc/types.js";
import type { WorldStore } from "../db.js";
import { outbreakAt } from "../epidemic/model.js";
import { aboutOf, whereOf } from "../follow/follow.js";
import { parseRef } from "../gossip/refs.js";
import { dominant, MOOD_WORDS } from "../mood/model.js";
import { FAMINE } from "../realm/economy.js";
import { titled } from "../realm/figures.js";
import type { Realm } from "../realm/types.js";
import { atWar } from "../realm/economy.js";
import { priceFactor } from "../events-calendar.js";
import { ITEMS } from "../items.js";
import { faithOfPlace, peekFaith } from "../faith/model.js";
import { lawLines } from "../realm/laws.js";
import { ruleLine } from "../rule/words.js";
import { peekExplore } from "../explore/model.js";
import { hearOfBorder, hearOfDungeon, hearOfPerson, hearOfPlace, learnOfPerson, placeNews, placesOf, unheardNew, type PlaceSeen } from "./model.js";
import { packsNear } from "../realm/packIndex.js";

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
  talkers?: Array<{ persona: Pick<NpcPersona, "id" | "name"> & Partial<Pick<NpcPersona, "role">>; state: Pick<NpcState, "metBefore"> }>;
}

/** The staples whose price the player notes at a market (N65 decision 6: prices as last seen, dated). */
export const STAPLES = ["bread loaf", "ale", "iron sword", "leather armor"] as const;

/** What the staples cost at a place's market today (copper): the item's value and the day's price factors there (N30, N36, N13.5). */
export function pricesAt(realm: Realm, site: string, day: number): Record<string, number> {
  const s = realm.settlements[site];
  if (!s) return {};
  const world = { day, recentEvents: [] as string[], realm, player: { site }, atWar: atWar(realm, s) };
  const out: Record<string, number> = {};
  for (const name of STAPLES) {
    const def = ITEMS[name];
    if (def) out[name] = Math.max(1, Math.round(def.value * priceFactor(name, world as Parameters<typeof priceFactor>[1])));
  }
  return out;
}

const foodWords = (f: number) => (f < FAMINE() ? "famine" : f < 35 ? "short" : f < 75 ? "enough" : "plenty");
const fortuneWords = (p: number) => (p >= 65 ? "thriving" : p >= 35 ? "getting by" : "poor");

/** What the player sees of a place, now. */
export function seeOf(realm: Realm, site: string, day: number): PlaceSeen | null {
  const s = realm.settlements[site];
  if (!s) return null;
  const head = s.leader ? realm.figures[s.leader] : undefined;
  const dangers: string[] = [];
  for (const pk of packsNear(realm, site)) if (pk.count > 0) dangers.push(`${pk.species.replace(/_/g, " ")}s about (${pk.count})`);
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
    kingdomId: s.kingdom ?? null,
    atWar: atWar(realm, s),
    prices: pricesAt(realm, site, day),
    faith: faithWords(realm, site),
    prosperity: Math.round(s.prosperity),
    stores: Math.round(s.food),
    treasury: s.treasury,
  };
}

/** A place's faith in words, as its temple and folk show it: "the Lantern Church, of the Lantern", or null where it keeps none. */
function faithWords(realm: Realm, site: string): string | null {
  const f = faithOfPlace(realm, site);
  if (!f) return null;
  const deity = peekFaith(realm)?.faiths[f]?.deity;
  return `${realm.factions[f]?.name ?? f}${deity ? `, of ${deity}` : ""}`;
}

/** The player is at a place (arrived, or living a day there): its page is written from what they see, and its neighbours heard of. */
export function seePlace(realm: Realm, p: PlayerState, site: string, day: number): void {
  const s = realm.settlements[site];
  if (!s) return;
  const n = (placesOf(p)[site] ??= {});
  n.visited = day;
  const seen = seeOf(realm, site, day);
  if (seen) n.seen = seen;
  // The folk of a place know the dungeon mouths found near them.
  for (const d of Object.values(realm.dungeons)) if (d.near === site && d.found !== undefined) hearOfDungeon(p, site, d.id);
  // Its crown's laws are posted in it (N74 step 1): the player reads them as they stand today.
  const k = s.kingdom ? realm.kingdoms[s.kingdom] : undefined;
  if (k && !k.fallen) (p.laws ??= {})[k.id] = { day, site, laws: [["How it is ruled", ruleLine(realm, k)], ...lawLines(realm, k, day).map((l): [string, string] => [l.label, l.words])] };
  for (const r of s.roads) {
    const nb = realm.settlements[r];
    if (!nb) continue;
    // A place founded in play is named only once word of it has come (N63); a visitor on its road would see it themselves.
    if (unheardNew(p, r, !!nb.founded && nb.kind === "hamlet")) continue;
    hearOfPlace(p, r, day, `folk in ${s.name}`);
    // Folk here know whose the next towns are, and whether there's fighting there.
    hearOfBorder(p, r, day, { kingdom: nb.kingdom ?? null, war: atWar(realm, nb) });
  }
}

/** What a news item tells of borders and wars (N65 decision 5): a war declared or ended, a place taken, a new crown. */
export function bordersFromNews(realm: Realm, p: PlayerState, newsId: string, day: number): void {
  const n = realm.news.find((x) => x.id === newsId);
  if (!n) return;
  const kingdomNamed = (name: string) => Object.values(realm.kingdoms).find((k) => k.name === name)?.id;
  const party = (ref: string) => (ref.startsWith("k:") ? (realm.kingdoms[ref.slice(2)]?.name ?? null) : (realm.settlements[ref.slice(2)]?.name ?? null));
  const heard = (p.warsHeard ??= {});
  if (n.kind === "war" && n.text.startsWith("War!")) {
    for (const w of realm.wars) {
      if (w.start !== n.day || !(n.names ?? []).includes(party(w.attackers[0] ?? "") ?? "")) continue;
      heard[w.id] ??= { day };
      for (const ref of [...w.attackers, ...w.defenders]) {
        const ids = ref.startsWith("k:") ? Object.values(realm.settlements).filter((x) => x.kingdom === ref.slice(2)).map((x) => x.id) : [ref.slice(2)];
        for (const id of ids) if (p.places?.[id]) hearOfBorder(p, id, day, { war: true });
      }
    }
    if (n.at) hearOfBorder(p, n.at, day, { war: true });
  } else if (n.kind === "peace") {
    for (const w of realm.wars) {
      if (w.end !== n.day || !(n.names ?? []).includes(party(w.attackers[0] ?? "") ?? "")) continue;
      const h = (heard[w.id] ??= { day });
      h.ended ??= day;
    }
    if (n.at) hearOfBorder(p, n.at, day, { war: false });
  } else if (n.at && (n.kind === "war" || n.kind === "siege" || n.kind === "politics")) {
    // "X has fallen to K", "X opened its gates to K", "X is a kingdom now: ... crown of K".
    const k = (n.names ?? []).map(kingdomNamed).find((id) => !!id);
    if (k) hearOfBorder(p, n.at, day, { kingdom: k });
  }
}

/** A news item that tells of a new place (a hamlet founded) or a dungeon mouth found puts it on the player's map (N63). */
function newPlaceFromNews(realm: Realm, p: PlayerState, newsId: string, day: number, from: string): void {
  const t = peekExplore(realm)?.told?.[newsId];
  if (!t) return;
  if (t.kind === "hamlet" && realm.settlements[t.id]) hearOfPlace(p, t.id, day, from);
  else if (t.kind === "dungeon") {
    const d = realm.dungeons[t.id];
    if (d && realm.settlements[d.near]) {
      hearOfPlace(p, d.near, day, from);
      hearOfDungeon(p, d.near, d.id);
    }
  }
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

/** What a person is, their family and whom they are sworn to, as the world has it now (learned with news of them, or on meeting them). */
export function personFacts(h: KnownHost, id: string): { what?: string; kin?: string[]; side?: string } {
  const row = h.store?.people.get(id);
  const realm = h.realm;
  if (row) {
    const name = (x: string | null) => (x ? (h.store!.people.get(x)?.name ?? null) : null);
    const kin = [row.spouse ? `married to ${name(row.spouse) ?? "someone"}` : null, row.mother || row.father ? `child of ${[name(row.mother), name(row.father)].filter(Boolean).join(" and ") || "folk long gone"}` : null].filter((x): x is string => !!x);
    const f = row.faction ? realm.factions[row.faction] : undefined;
    return { what: row.job.replace(/_/g, " "), kin, ...(f && !f.dissolved ? { side: f.name } : {}) };
  }
  const fig = realm.figures[id];
  if (fig) {
    const f = fig.faction ? realm.factions[fig.faction] : undefined;
    const k = fig.home ? realm.settlements[fig.home]?.kingdom : null;
    const side = f && !f.dissolved ? f.name : k ? realm.kingdoms[k]?.name : undefined;
    const parents = (fig.parents ?? []).map((x) => realm.figures[x]?.name).filter((x): x is string => !!x);
    const kin = parents.length > 0 ? [`child of ${parents.join(" and ")}`] : [];
    return { what: fig.role.replace(/_/g, " "), kin, ...(side ? { side } : {}) };
  }
  return {};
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
        learnOfPerson(p, who, personFacts(h, who));
      }
    }
    const r = parseRef(ref);
    if (r?.kind === "n") {
      bordersFromNews(h.realm, p, r.id, e.day);
      newPlaceFromNews(h.realm, p, r.id, e.day, from);
    }
    n++;
  }
  p.knownSeen = day;
  return n;
}

/** People met here in person: known, last seen here today. */
export function meetPeople(h: KnownHost, site: string, day: number): void {
  for (const t of h.talkers ?? []) {
    if (!t.state.metBefore) continue;
    hearOfPerson(h.player, t.persona.id, t.persona.name, day, { site, how: "seen", sure: 1 }, true);
    const facts = personFacts(h, t.persona.id);
    learnOfPerson(h.player, t.persona.id, { ...facts, ...(!facts.what && t.persona.role ? { what: t.persona.role } : {}) });
  }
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
