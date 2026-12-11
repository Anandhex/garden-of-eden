import type { SocietyRow } from "@garden-of-eden/shared";
import type { PlayerState } from "../../npc/types.js";
import type { WorldStore } from "../../game/db.js";
import { describeKnown } from "../../game/gossip/describe.js";
import { sureWords } from "../../game/known/model.js";
import { chronicleOf } from "../../game/legends/chronicle.js";
import { peekLegends } from "../../game/legends/model.js";
import type { Realm } from "../../game/realm/types.js";
import { axesWords } from "../../game/repute/model.js";
import { stories } from "../../game/stories/detect.js";
import { playerDays, playerFollowed, playerYearPast } from "./chronicle.js";

/**
 * The player's pages (N65 decision 1), built from what the player knows and nothing else: `player.known` (news with who told them and how
 * sure), `player.places` and `player.people` (game/known/), their deeds as the world remembers them, the songs they've heard and the
 * chronicle as they know it (N68), and how each place sees them as far as they can tell (N67). The truth is the admin view's: nothing here
 * imports admin code (a test checks), and a place's name is the only thing read straight from the realm.
 */
export type Page = { title: string; rows: SocietyRow[] };

const placeName = (realm: Realm, id: string | null | undefined) => (id ? (realm.settlements[id]?.name ?? "somewhere") : "somewhere");
const ago = (now: number, d: number) => (d >= now ? "today" : d === now - 1 ? "yesterday" : `day ${d}`);

/** Who told them, in words. */
function source(realm: Realm, store: WorldStore | undefined, how: string, from: string | undefined, names: (id: string) => string | undefined): string {
  if (how === "saw") return "you saw it";
  if (!from) return how === "news" ? "the news" : "word of mouth";
  const n = names(from) ?? store?.people.get(from)?.name;
  if (n) return `from ${n}`;
  if (realm.settlements[from]) return `from travellers out of ${realm.settlements[from]!.name}`;
  return "word of mouth";
}

/** The journal's news page: what they heard, newest first, with who told them and how sure. */
export function playerNews(realm: Realm, store: WorldStore | undefined, p: PlayerState, day: number, names: (id: string) => string | undefined = () => undefined, limit = 12): Page {
  const known = p.known ?? {};
  const refs = Object.keys(known).sort((a, b) => known[b]!.day - known[a]!.day || (a < b ? -1 : 1));
  const rows: SocietyRow[] = [];
  for (const ref of refs.slice(0, limit)) {
    const e = known[ref]!;
    const text = e.text ?? (store ? describeKnown({ realm, store }, ref, e.accuracy ?? 1, e.variant ?? 0) : null);
    if (!text) continue;
    rows.push({ text: `${text} (${ago(day, e.day)}, ${source(realm, store, e.how, e.from, names)}; ${sureWords(e.accuracy ?? 1)})` });
  }
  if (rows.length === 0) rows.push({ text: "Nothing yet. What you hear at inns, from travellers and in letters goes here, with who told you." });
  return { title: "News you've heard", rows };
}

/** Stories (N20) the player knows two or more links of. */
export function playerStories(store: WorldStore | undefined, p: PlayerState): Page | null {
  if (!store) return null;
  const known = p.known ?? {};
  const rows: SocietyRow[] = [];
  for (const s of stories(store, 50)) {
    const links = s.refs.filter((id) => known[`e:${id}`] || known[id]).length;
    if (links >= 2) rows.push({ text: `${s.title} (you know ${links} of ${s.refs.length} parts)` });
  }
  return rows.length > 0 ? { title: "Stories you know", rows: rows.slice(0, 8) } : null;
}

const DEED_WORDS: Record<string, string> = { killed: "killed someone", attacked: "attacked someone", "theft-caught": "were caught stealing", "quest-done": "did a job well", "raid-repelled": "drove off raiders", freed: "freed a captive", subdued: "beat someone in a fight", looted: "looted the dead", "promise-kept": "kept a promise", "promise-broken": "broke a promise", gift: "gave a gift", "fine-paid": "paid a fine" };

/** The player's own deeds as the world remembers them: where, when, and how many there know. */
export function playerDeeds(realm: Realm, store: WorldStore | undefined, p: PlayerState): Page | null {
  const deeds = (p.repute?.deeds ?? []).slice(-10).reverse();
  if (deeds.length === 0) return null;
  return {
    title: "Your deeds",
    rows: deeds.map((d) => {
      const n = store ? store.knowledge.holders(`e:${d.id}`).length : 0;
      return { text: `Day ${d.day}, ${placeName(realm, d.site)}: you ${DEED_WORDS[d.kind] ?? d.kind.replace(/-/g, " ")}${n > 0 ? ` (${n} people know of it)` : ""}.` };
    }),
  };
}

/** Songs heard and the chronicle as the player knows it (N68). */
export function playerChronicle(realm: Realm, p: PlayerState, perYear: number): Page | null {
  const lines = chronicleOf(realm, "player", p, perYear);
  if (lines.length === 0) return null;
  let era: string | null = null;
  const rows: SocietyRow[] = [];
  for (const l of lines.slice(-12)) {
    if (l.era && l.era !== era) {
      era = l.era;
      rows.push({ text: `In ${l.era}:` });
    }
    rows.push({ text: `Year ${l.year}: ${l.text}${l.source ? ` (${l.source})` : ""}` });
  }
  return { title: "The chronicle, as you know it", rows };
}

/** People the player knows: met or heard of, last known whereabouts (stale until news of them arrives), followed people first. */
export function playerPeople(realm: Realm, p: PlayerState, day: number, feel: (id: string) => string | null = () => null, limit = 20): Page {
  const people = p.people ?? {};
  const followed = new Set(Object.keys(p.follows ?? {}));
  const ids = Object.keys(people).sort((a, b) => Number(followed.has(b)) - Number(followed.has(a)) || (people[b]!.last?.day ?? people[b]!.heard) - (people[a]!.last?.day ?? people[a]!.heard) || (a < b ? -1 : 1));
  const rows: SocietyRow[] = ids.slice(0, limit).map((id) => {
    const n = people[id]!;
    const at = n.last ? (n.last.dead ? `dead, as you heard ${ago(day, n.last.day)}` : `last known at ${placeName(realm, n.last.site)} (${ago(day, n.last.day)}, ${n.last.how === "seen" ? "you saw them" : n.last.how}; ${sureWords(n.last.sure)})`) : "you don't know where they are";
    const f = feel(id);
    const about = [n.what ? `${/^[aeiou]/i.test(n.what) ? "an" : "a"} ${n.what}` : null, n.side ? `of ${n.side}` : null].filter(Boolean).join(" ");
    const kin = n.kin?.length ? ` (${n.kin.join("; ")})` : "";
    return { text: `${followed.has(id) ? "★ " : ""}${n.name}${about ? `, ${about}` : ""}${kin}: ${at}${n.met !== undefined ? "" : "; you've only heard of them"}${f ? `; they seem ${f} of you` : ""}.` };
  });
  if (rows.length === 0) rows.push({ text: "Nobody yet. People you meet, and people the news names, go here." });
  return { title: "People you know", rows };
}

/** What word of a place's crown and wars said, when it is newer than what they saw there. */
function toldWords(realm: Realm, n: NonNullable<PlayerState["places"]>[string], day: number): string {
  const t = n.told;
  if (!t || (n.seen && n.seen.day >= t.day)) return "";
  const parts: string[] = [];
  if (t.kingdom !== undefined) parts.push(t.kingdom ? `it is ${realm.kingdoms[t.kingdom]?.name ?? "a crown's"}` : "it answers to no crown");
  if (t.war !== undefined) parts.push(t.war ? "there is war there" : "there is peace there");
  return parts.length > 0 ? ` Last you heard (${ago(day, t.day)}), ${parts.join(" and ")}.` : "";
}

/** Places the player has been to or heard of, with what they saw (dated) and how the place seems to see them. */
export function playerPlaces(realm: Realm, p: PlayerState, day: number, limit = 20): Page {
  const places = p.places ?? {};
  const ids = Object.keys(places).sort((a, b) => (places[b]!.visited ?? places[b]!.heard?.day ?? 0) - (places[a]!.visited ?? places[a]!.heard?.day ?? 0) || (a < b ? -1 : 1));
  const rows: SocietyRow[] = [];
  for (const id of ids.slice(0, limit)) {
    const n = places[id]!;
    const name = placeName(realm, id);
    if (n.seen) {
      const s = n.seen;
      const how = axesWords(p.repute?.view[id]);
      const prices = s.prices && Object.keys(s.prices).length > 0 ? ` Prices then: ${Object.entries(s.prices).map(([k, v]) => `${k} ${v}c`).join(", ")}.` : "";
      rows.push({ text: `${name} (as you saw it ${ago(day, s.day)}): ${s.kingdom ? `of ${s.kingdom}` : "free of any crown"}${s.atWar ? ", at war" : ""}, about ${s.population} people under ${s.head ?? "no one"}; food ${s.food}, ${s.fortune}${s.mood ? `, folk ${s.mood}` : ""}${s.faith ? `; its faith ${s.faith}` : ""}${s.dangers.length > 0 ? `. Dangers: ${s.dangers.join(", ")}` : ""}.${prices}${toldWords(realm, n, day)}${how ? ` They seem to think you ${how}.` : ""}` });
    } else if (n.heard) rows.push({ text: `${name}: heard of ${ago(day, n.heard.day)} (${n.heard.from}); you've never been.${toldWords(realm, n, day)}${n.news?.length ? ` You've heard ${n.news.length} piece${n.news.length === 1 ? "" : "s"} of news from there.` : ""}` });
  }
  if (rows.length === 0) rows.push({ text: "Nowhere yet." });
  return { title: "Places you know", rows };
}

/** The laws of each kingdom as the player read them posted in its places (N74 step 1), with where and when: never the laws as they stand now. */
export function playerLaws(realm: Realm, p: PlayerState, day: number): Page | null {
  const read = Object.entries(p.laws ?? {}).sort((a, b) => b[1].day - a[1].day || (a[0] < b[0] ? -1 : 1));
  if (read.length === 0) return null;
  const rows: SocietyRow[] = [];
  for (const [k, l] of read) {
    rows.push({ text: `${realm.kingdoms[k]?.name ?? "A kingdom"}, as posted in ${placeName(realm, l.site)} ${ago(day, l.day)}:` });
    for (const [label, words] of l.laws) rows.push({ text: `${label}: ${words}.` });
  }
  return { title: "Laws you know", rows };
}

/** How the places the player has been see them, as far as they can tell (N67 decision 6: perceived, never the numbers). */
export function playerName(realm: Realm, p: PlayerState): Page | null {
  const view = p.repute?.view ?? {};
  const rows: SocietyRow[] = [];
  for (const id of Object.keys(p.places ?? {}).filter((x) => p.places![x]!.visited !== undefined)) {
    const w = axesWords(view[id]);
    if (w) rows.push({ text: `In ${placeName(realm, id)} they seem to think you ${w}.` });
  }
  const seekers = (p.repute?.seekers ?? []).filter((s) => s.status === "gave_up" || s.status === "found").slice(-4);
  for (const s of seekers) rows.push({ text: s.status === "found" ? `${s.name} came looking for you (day ${s.ended}).` : `${s.name} came looking for you, and gave up (day ${s.ended}).` });
  return rows.length > 0 ? { title: "Your name abroad", rows } : null;
}

/** The whole journal: news, stories, deeds, songs and chronicle, people, places. */
export function playerJournal(realm: Realm, store: WorldStore | undefined, p: PlayerState, day: number, perYear: number, names: (id: string) => string | undefined = () => undefined, feel?: (id: string) => string | null): Page[] {
  const out: Page[] = [playerNews(realm, store, p, day, names)];
  // Reading the world (N92): the year past in their kingdom (A10), the chronicle of days as they know it (A1), the people they follow (A8).
  const past = playerYearPast(realm, store, p, day, perYear);
  if (past) out.push(past);
  const days = playerDays(realm, store, p, day);
  if (days) out.push(days);
  const followed = playerFollowed(realm, p, day);
  if (followed) out.push(followed);
  const st = playerStories(store, p);
  if (st) out.push(st);
  const deeds = playerDeeds(realm, store, p);
  if (deeds) out.push(deeds);
  if (peekLegends(realm)) {
    const ch = playerChronicle(realm, p, perYear);
    if (ch) out.push(ch);
  }
  out.push(playerPeople(realm, p, day, feel), playerPlaces(realm, p, day));
  const laws = playerLaws(realm, p, day);
  if (laws) out.push(laws);
  return out;
}
