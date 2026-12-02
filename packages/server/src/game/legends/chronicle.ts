import { config } from "../../config.js";
import type { LoreEntry } from "../../npc/knowledge.js";
import type { PlayerState } from "../../npc/types.js";
import type { Realm } from "../realm/types.js";
import { eraOn, peekLegends, songsAt, type Facts, type Legend } from "./model.js";

/**
 * The chronicle of the realm (N68 step 4) and what people say of the past (step 6).
 *
 * `chronicleOf(realm, "truth")` is every legend with its true facts, by year and era, for the admin. `chronicleOf(realm, "player", p)` is
 * only what the player knows: the songs they have heard (in the version they heard, and where), and the news behind a legend that has
 * reached them; nothing else.
 */
export interface ChronicleLine {
  day: number;
  year: number;
  era: string | null;
  legend: string;
  title: string;
  text: string;
  /** Where the player's version came from ("sung at Ashby, day 40"), for the player's chronicle. */
  source?: string;
}

const yearOf = (day: number, perYear: number) => Math.floor((day - 1) / perYear) + 1;

function factsWords(f: Facts): string {
  return `${f.deed}${f.dead > 0 && !/\d+ (died|dead)/.test(f.deed) ? ` ${f.dead} died.` : ""}${f.outcome ? ` In the end ${f.outcome}.` : ""}`;
}

export function chronicleOf(realm: Realm, view: "truth" | "player", p?: Pick<PlayerState, "songs" | "known">, perYear = 48): ChronicleLine[] {
  const st = peekLegends(realm);
  if (!st) return [];
  const out: ChronicleLine[] = [];
  const line = (l: Legend, text: string, source?: string): ChronicleLine => ({ day: l.day, year: yearOf(l.day, perYear), era: eraOn(realm, l.day)?.name ?? null, legend: l.id, title: l.title, text, ...(source ? { source } : {}) });
  for (const l of st.legends) {
    if (view === "truth") {
      out.push(line(l, factsWords(l.facts)));
      continue;
    }
    // The player's version: a song they heard (the one they heard first), else the news if it reached them.
    const heard = Object.entries(p?.songs ?? {})
      .map(([id, h]) => ({ s: st.songs.find((x) => x.id === id), h }))
      .filter((x) => x.s?.legend === l.id)
      .sort((a, b) => a.h.day - b.h.day)[0];
    if (heard?.s) {
      out.push(line(l, heard.s.text, `${heard.s.form === "tale" ? "told" : "sung"} at ${realm.settlements[heard.h.site]?.name ?? "an inn"}, day ${heard.h.day}`));
      continue;
    }
    const ref = l.refs.find((r) => p?.known?.[r]);
    if (ref) out.push(line(l, p!.known![ref]!.text ?? l.facts.deed, `heard day ${p!.known![ref]!.day}`));
  }
  return out.sort((a, b) => a.day - b.day || (a.legend < b.legend ? -1 : 1));
}

/**
 * What the people of a place know of the past, as lore (step 6): the songs sung there and the eras of the realm. Read by the talkers'
 * lore (realm/lore.ts `realmLore`), so a talker made years later can name an era when asked about the past.
 */
export function legendLore(realm: Realm, site: string): LoreEntry[] {
  const st = peekLegends(realm);
  const s = realm.settlements[site];
  if (!st || !s) return [];
  const out: LoreEntry[] = [];
  for (const song of songsAt(realm, site).slice(0, 4)) {
    const l = st.legends.find((x) => x.id === song.legend);
    if (!l || l.faded !== undefined) continue;
    out.push({ id: `realm.song_${song.id}`, kind: "history", name: l.title, aliases: [l.title.replace(/^the /, ""), ...(song.facts.actor ? [song.facts.actor] : [])], keywords: ["song", "songs", "ballad", "tale", "bard", "past", "history", "remember"], text: `Folk in ${s.name} ${song.form === "tale" ? "tell the tale" : "sing the song"} of ${l.title}: "${song.text}"` });
  }
  for (const e of st.eras) {
    out.push({ id: `realm.era_${e.id}`, kind: "history", name: e.name, aliases: [e.name.replace(/^the /, "")], keywords: ["era", "years", "past", "history", "old days", "time"], text: `Those years are called ${e.name}${e.end === undefined ? ", and they are not over" : ""}.` });
  }
  const mon = Object.entries(st.monuments ?? {}).find(([, m]) => m.site === site);
  const ml = mon ? st.legends.find((l) => l.id === mon[0]) : undefined;
  if (ml) out.push({ id: `realm.monument_${ml.id}`, kind: "history", name: `the monument to ${ml.title}`, aliases: ["monument", "the stone"], keywords: ["monument", "statue", "stone", "past", "history", "remember"], text: `In ${s.name}'s square stands a monument to ${ml.title}, raised in year ${Math.floor((mon![1].day - 1) / config.daysPerYear) + 1}.` });
  const named = st.names[`site:${site}`];
  if (named) out.push({ id: `realm.named_${site}`, kind: "history", name: named.name, aliases: [named.name.replace(/^the /, "")], keywords: ["named", "called", "quarter", "place"], text: `Part of ${s.name} is called ${named.name}, after ${st.legends.find((l) => l.id === named.legend)?.title ?? "what happened there"}.` });
  return out;
}
