import { z } from "zod";
import { structured } from "../../director/structured.js";
import type { LLMProvider } from "../../llm/provider.js";
import { inventedWords } from "../realm/director.js";
import type { Realm } from "../realm/types.js";
import { peekLegends, type Song } from "./model.js";

/**
 * A bard's words for a song or tale (N68 decision 2): the model writes a few lines from the song's facts, low priority (`song`), through
 * the invented-name check (every name must be one the facts give). The template ballad stands when it fails or is dropped.
 */
export const SongSchema = z.object({ words: z.string().min(30).max(400) });

export async function writeSongWords(llm: LLMProvider, about: { form: Song["form"]; title: string; facts: string; names: string[] }): Promise<string | null> {
  const system =
    about.form === "tale"
      ? "You are an innkeeper telling an old tale of a medieval fantasy realm, in two or three plain sentences. Reply as JSON: {\"words\": ...}. Keep to the facts given. Use only the names given."
      : "You are a bard singing a short ballad (four lines) of a medieval fantasy realm. Reply as JSON: {\"words\": ...}. Keep to the facts given. Use only the names given.";
  const out = await structured(llm, SongSchema, { kind: "song", system, prompt: `${about.title}: ${about.facts}`, maxTokens: 160, temperature: 0.9 });
  if (!out) return null;
  // A ballad's lines begin with a capital ("Sing of…", "Come all…"): a plain word starting a line or sentence is not a name.
  const check = out.words.replace(/(^|[.!?;\n]\s*)([A-Z][a-z]+)/g, (m, a: string, w: string) => (LINE_STARTS.has(w) ? `${a}${w.toLowerCase()}` : m));
  return inventedWords(check, about.names).length === 0 ? out.words.trim() : null;
}

const LINE_STARTS = new Set(["Sing", "Come", "Hear", "Listen", "Raise", "Now", "When", "Then", "There", "They", "The", "And", "But", "So", "Let", "Of", "In", "On", "At", "He", "She", "It", "His", "Her", "Their", "A", "An", "Who", "How", "Oh", "O", "All", "By", "For", "With", "Weep", "Remember", "Long", "Once", "No", "None", "Twelve", "Many", "Few"]);

/** The songs made today that still have the template's words, with what the model needs to word them. */
export function songsToWord(realm: Realm, day: number): Array<{ song: Song; title: string; facts: string; names: string[] }> {
  const st = peekLegends(realm);
  if (!st) return [];
  return st.songs
    .filter((s) => s.made === day && s.worded !== "model")
    .map((s) => {
      const l = st.legends.find((x) => x.id === s.legend);
      const f = s.facts;
      const names = [f.actor, f.target, f.placeName, s.byName].filter((x): x is string => !!x);
      return { song: s, title: l?.title ?? "an old story", facts: `${f.deed}${f.dead > 0 ? ` ${f.dead} died.` : ""}${f.outcome ? ` In the end ${f.outcome}.` : ""}${f.actor ? ` It was ${f.actor}.` : ""}${f.placeName ? ` At ${f.placeName}.` : ""}`, names };
    });
}
