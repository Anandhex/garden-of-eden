import { useCatalog } from "../../catalog/catalog.js";
import { emotionDef, traitDef, type EmotionDef, type TraitDef } from "../../catalog/kinds.js";
import type { PersonRow } from "../../store/peopleStore.js";
import type { WorldStore } from "../db.js";
import { diseaseOf, peekEpidemics } from "../epidemic/model.js";
import { diceFor, dueToday, grown, homeRows, livedIn } from "../liveness/common.js";
import { feel, giveTrait } from "../people/kinds.js";
import { dayLog } from "../realm/directorDay.js";
import { logPush, realmNews, tally } from "../realm/log.js";
import { plural } from "../realm/names.js";
import { packsNear } from "../realm/packIndex.js";
import type { Realm, Settlement } from "../realm/types.js";
import { propose, type InventKind } from "./gate.js";
import { blight } from "./creatures.js";
import { knob } from "../../catalog/tuning.js";

/**
 * The director invents (N95 step 4). Once a week for each place (on its own weekday, after it has been worked out to yesterday), the week's
 * news there is read against a book of **recipes**: a plague, beasts savaging the flocks, raiders, a fire, a flood, a fallen mine, a great
 * person's death, a war at the gates, a tournament. A recipe names the kind of feeling or trait such a week leaves (from what it was
 * about: *dread of the pox*, *hatred of wolves*, *mourning for Aldric the Bold*). If the world has no such kind yet, the director proposes
 * it through the gate (game/invent/gate.ts: a cause, shape, effects from the library, no clones, budgets); a new kind is news in the place
 * that made it and a line in the directors' log. Then, new or not, the place's grown folk take it on, some of them, by the dice: a feeling
 * felt (it fades by its kind), a trait carried. Those mark them in the game view (a feeling's gem over the head) and pull their choices.
 *
 * Everything is the code's and the dice's, so a seed gives the same kinds on the same days; the kinds are the world's own (its `defs`,
 * which the export, snapshots and hash carry). A place takes the same kind again only after REFELT_DAYS.
 */

/** Days before a place is given the same kind again. */
export const REFELT_DAYS = knob("invent.refelt_days", 28, [0, 112], "The director invents (N95 step 4). Once a week for each place (on its own weekday, after it has been worked out to yesterday), the week's news there is read against a book of **recipes**: a plague, beasts savaging the flocks, raiders, a...", { int: true });
/** News this important or more counts. */
export const NEWS_FLOOR = knob("invent.news_floor", 3, [0, 12], "News this important or more counts.", { int: true });

export interface Made {
  kind: InventKind;
  /** The kind's entry, without `from` (the day adds where it was made). */
  data: Omit<EmotionDef, "from"> | Omit<TraitDef, "from">;
  parent: string | null;
  /** Who of the place's grown folk take it on, and how strongly (a feeling's strength, a trait's value). */
  share: number;
  strength: [number, number];
  /** What the feeling is about, on each row ("the pox in Thornford"). */
  about: string;
  /** The news when it is first known: how the world hears of a new kind. */
  first: string;
}

export interface Recipe {
  id: string;
  /** Does this news item count for it? */
  counts: (n: Realm["news"][number]) => boolean;
  /** How many such items in the week. */
  min: number;
  make: (realm: Realm, s: Settlement, items: Realm["news"], day: number) => Made | null;
}

const slug = (text: string, max = 24): string =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, max)
    .replace(/_+$/g, "");

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const fit = (t: string, n: number) => (t.length <= n ? t : t.slice(0, n).replace(/\s+\S*$/, ""));

const fear = (id: string, name: string, how: string, colour: string, parts: Record<string, number>, about: string, fade = { base: 0.05, forgiveness: 0.2 }): Made["data"] => ({
  id,
  name: fit(name, 40),
  valence: -1,
  fade,
  mood: "afraid",
  moodFrom: 0.4,
  how: fit(how, 60),
  colour,
  parts,
  about: fit(about, 200),
});

/** The book of recipes, in order (the budgets go to the first that applies). */
export const RECIPES: readonly Recipe[] = [
  {
    id: "sickness",
    counts: (n) => n.kind === "sickness" && n.text.includes(" is in "),
    min: 1,
    make: (realm, s, items, day) => {
      const o = (peekEpidemics(realm)?.outbreaks ?? []).filter((x) => x.site === s.id && (x.ended === undefined || day - x.ended <= 7)).sort((a, b) => b.dead - a.dead)[0];
      if (!o) return null;
      const d = diseaseOf(o.disease);
      const bare = d.name.replace(/^the /, "");
      return {
        kind: "emotion",
        data: fear(`dread_of_${slug(d.id)}`, `dread of ${bare}`, `You dread ${d.name}`, "#7a8c3c", { buy: -0.2, gossip: -0.1, travel: -0.15, rest: 0.1 }, `Born of ${d.name} in ${s.name} on day ${day}: people keep from markets and strangers.`),
        parent: `disease:${d.id}`,
        share: 0.5,
        strength: [0.4, 0.8],
        about: `${d.name} in ${s.name}`,
        first: `${cap(d.name)} has left more than graves in ${s.name}: people speak of a new dread, "${`dread of ${bare}`}", and keep from markets and strangers.`,
      };
    },
  },
  {
    id: "beasts",
    counts: (n) => n.kind === "beast" && n.text.includes("savaged"),
    min: 1,
    make: (realm, s, _items, day) => {
      const p = [...packsNear(realm, s.id)].sort((a, b) => b.count - a.count || (a.id < b.id ? -1 : 1))[0];
      if (!p) return null;
      const many = plural(p.species);
      return {
        kind: "trait",
        data: { id: `hates_${slug(p.species, 30)}`, name: fit(`hatred of ${many}`, 40), core: false, low: fit(`untroubled by ${many}`, 40), high: fit(`hates ${many}`, 40), about: fit(`Born in ${s.name} on day ${day}, after ${many} savaged its flocks: they would rather hunt them than walk the roads.`, 200), parts: { travel: -0.1, recruit: 0.15, confront: 0.1 } },
        parent: `creature:${p.species}`,
        share: 0.3,
        strength: [0.5, 0.9],
        about: `the ${many} near ${s.name}`,
        first: `The ${many} have savaged ${s.name} once too often: there are folk there now who hate them as others hate a thief, and say so.`,
      };
    },
  },
  {
    id: "raid",
    counts: (n) => n.kind === "raid",
    min: 1,
    make: (_realm, s, _items, day) => ({
      kind: "emotion",
      data: fear("dread_of_raiders", "dread of raiders", "You dread the raiders' return", "#8a4a3a", { travel: -0.2, recruit: 0.15, rest: 0.05 }, `Born in ${s.name} on day ${day}, after raiders came: people stay near home and look for strong friends.`, { base: 0.06, forgiveness: 0.25 }),
      parent: null,
      share: 0.5,
      strength: [0.4, 0.8],
      about: `the raid on ${s.name}`,
      first: `Since the raid, ${s.name} has a dread it gives a name to: "dread of raiders". Its people stay close to home.`,
    }),
  },
  {
    id: "fire",
    counts: (n) => n.kind === "disaster" && n.text.startsWith("Fire in"),
    min: 1,
    make: (_realm, s, _items, day) => ({
      kind: "emotion",
      data: fear("fear_of_fire", "fear of fire", "You fear fire", "#c8642a", { burn: -0.4, work: -0.05 }, `Born in ${s.name} on day ${day}, after a fire: people mind their hearths, and nobody would set a blaze.`),
      parent: null,
      share: 0.5,
      strength: [0.4, 0.8],
      about: `the fire in ${s.name}`,
      first: `After the fire, ${s.name} has a fear with a name: "fear of fire". Hearths are banked early and nobody laughs at a spark.`,
    }),
  },
  {
    id: "flood",
    counts: (n) => n.kind === "disaster" && n.text.startsWith("Flood at"),
    min: 1,
    make: (_realm, s, _items, day) => ({
      kind: "emotion",
      data: fear("fear_of_the_water", "fear of the water", "You fear the water", "#3a6a9a", { travel: -0.15, rest: 0.05 }, `Born in ${s.name} on day ${day}, after the flood: people keep off the fords.`),
      parent: null,
      share: 0.5,
      strength: [0.4, 0.8],
      about: `the flood at ${s.name}`,
      first: `The flood is gone from ${s.name} but not the fear: people speak of "fear of the water" and keep off the fords.`,
    }),
  },
  {
    id: "mine",
    counts: (n) => n.kind === "disaster" && n.text.includes("has fallen in"),
    min: 1,
    make: (_realm, s, _items, day) => ({
      kind: "emotion",
      data: fear("fear_of_the_deep", "fear of the deep", "You fear the deep places", "#5a4a3a", { work: -0.15 }, `Born in ${s.name} on day ${day}, after the mine fell in: miners go down slow, if at all.`),
      parent: null,
      share: 0.4,
      strength: [0.4, 0.8],
      about: `the fallen mine at ${s.name}`,
      first: `Since the mine fell in, ${s.name}'s miners have a fear with a name: "fear of the deep".`,
    }),
  },
  {
    id: "mourning",
    counts: (n) => n.kind === "death" && n.importance >= 6 && (n.people?.length ?? 0) > 0,
    min: 1,
    make: (realm, s, items, day) => {
      const n = items.find((x) => x.kind === "death" && x.importance >= 6 && x.people?.some((p) => realm.figures[p]?.home === s.id));
      const f = n?.people?.map((p) => realm.figures[p]).find((x) => x && x.home === s.id);
      if (!f) return null;
      return {
        kind: "emotion",
        data: { id: `mourning_${slug(f.name, 28)}`, name: fit(`mourning for ${f.name}`, 40), valence: -1, fade: { base: 0.05, forgiveness: 0.3 }, mood: "sad", moodFrom: 0.3, how: fit(`You mourn ${f.name}`, 60), colour: "#4a4a6a", parts: { dance: -0.3, play: -0.2, compete: -0.15 }, about: fit(`Born in ${s.name} on day ${day}, when ${f.name} died: nobody dances while it lasts.`, 200) },
        parent: `person:${f.id}`,
        share: 0.6,
        strength: [0.5, 0.9],
        about: `the death of ${f.name}`,
        first: `${s.name} mourns ${f.name}: there is no dancing in its square, and people speak of "mourning for ${f.name}" as of a season.`,
      };
    },
  },
  {
    id: "war",
    counts: (n) => n.kind === "war" && n.importance >= 5,
    min: 1,
    make: (_realm, s, _items, day) => ({
      kind: "emotion",
      data: { id: "war_weariness", name: "war-weariness", valence: -1, fade: { base: 0.04, forgiveness: 0.15 }, mood: "sad", moodFrom: 0.4, how: "You are weary of the war", colour: "#6a5a4a", parts: { recruit: -0.2, dance: -0.1, compete: -0.1 }, about: `Born in ${s.name} on day ${day}, with an army at its gates: nobody takes up a spear who can help it.` },
      parent: null,
      share: 0.4,
      strength: [0.4, 0.7],
      about: `the war at ${s.name}`,
      first: `${s.name} has seen enough of armies: people speak of "war-weariness", and no one takes up a spear who can help it.`,
    }),
  },
  {
    id: "tourney",
    counts: (n) => n.kind === "tournament",
    min: 1,
    make: (_realm, s, _items, day) => ({
      kind: "emotion",
      data: { id: "tourney_fever", name: "tourney fever", valence: 1, fade: { base: 0.15, forgiveness: 0 }, mood: "happy", moodFrom: 0.5, how: "You've caught tourney fever", colour: "#e0b040", parts: { compete: 0.25, play: 0.1, dance: 0.1 }, about: `Born in ${s.name} on day ${day}, at a tournament: everyone wants a contest.` },
      parent: null,
      share: 0.4,
      strength: [0.4, 0.8],
      about: `the tournament at ${s.name}`,
      first: `The lists at ${s.name} left the whole place with "tourney fever": every lad wants a contest.`,
    }),
  },
];

export interface InventDayOptions {
  store?: WorldStore;
}

/** The week's news at each place due today, by place. */
function weekNews(realm: Realm, day: number): Map<string, Realm["news"]> {
  const out = new Map<string, Realm["news"]>();
  for (const n of realm.news) {
    if (!n.at || n.day <= day - 7 || n.day > day || n.importance < NEWS_FLOOR()) continue;
    if (!dueToday(n.at, day)) continue;
    (out.get(n.at) ?? out.set(n.at, []).get(n.at)!).push(n);
  }
  return out;
}

export function inventDay(realm: Realm, day: number, opts: InventDayOptions = {}): void {
  const store = opts.store;
  if (!store) return;
  // This world's own catalog, even where one process runs several worlds (tests): what it reads and makes is its own.
  useCatalog(store.defs);
  const news = weekNews(realm, day);
  for (const s of livedIn(realm)) {
    if (!dueToday(s.id, day)) continue;
    const items = news.get(s.id) ?? [];
    for (const r of RECIPES) {
      const mine = items.filter(r.counts);
      if (mine.length < r.min) continue;
      const m = r.make(realm, s, mine, day);
      if (!m) continue;
      const key = `feel:${m.data.id}:${s.id}`;
      if ((realm.cooldowns[key] ?? 0) > day) continue;
      if (!known(m) && !invent(realm, s, m, mine, day)) continue;
      spread(realm, store, s, m, day);
      realm.cooldowns[key] = day + REFELT_DAYS();
    }
    // New kinds of creature (step 5): a pack by a deep, evil dungeon may change.
    blight(realm, store, s, day);
  }
}

const known = (m: Made): boolean => (m.kind === "emotion" ? emotionDef(m.data.id) : traitDef(m.data.id)) !== undefined;

/** Propose a new kind through the gate; on yes, the world hears of it. */
function invent(realm: Realm, s: Settlement, m: Made, items: Realm["news"], day: number): boolean {
  const cause = fit(items[0]!.text, 200);
  const v = propose({ kind: m.kind, data: { ...m.data, from: { kingdom: s.kingdom ?? null, place: s.id } }, origin: m.parent?.startsWith("person:") || m.parent?.startsWith("creature:") ? "derived" : "director", parent: m.parent, cause }, day, "director", `made in ${s.name} from what happened there`, { budget: true });
  const action = m.kind === "emotion" ? "new_emotion" : "new_trait";
  if (!v.ok) {
    tally(realm, "invent_refused");
    return false;
  }
  tally(realm, `invent_${m.kind}`);
  realmNews(realm, day, s.id, "new_kind", m.first, 4, [s.name], { why: cause });
  logPush(realm, { day, kind: action, target: m.data.id, reason: cause, ok: true });
  dayLog(realm, day).pushes.push({ kind: action, target: m.data.id, place: s.id, kingdom: s.kingdom ?? null, why: cause, ok: true });
  return true;
}

/** Some of the place's grown folk take the kind on, by the dice. */
function spread(realm: Realm, store: WorldStore, s: Settlement, m: Made, day: number): void {
  const rows = homeRows(realm, store, s.id, day).filter((r: PersonRow) => grown(r, day));
  const rng = diceFor(realm, "invent", m.data.id, s.id, day);
  const [lo, hi] = m.strength;
  let n = 0;
  for (const r of rows) {
    if (rng() >= m.share) continue;
    const amount = Math.round((lo + rng() * (hi - lo)) * 1000) / 1000;
    const ok = m.kind === "emotion" ? feel(store.people, r.id, m.data.id, amount, m.about, day) : giveTrait(store.people, r.id, m.data.id, amount);
    if (ok) n++;
  }
  if (n > 0) tally(realm, `invent_given`, n);
}
