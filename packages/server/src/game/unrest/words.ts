import { z } from "zod";
import { structured } from "../../director/structured.js";
import type { LLMProvider } from "../../llm/provider.js";
import { knownNameWords, unknownNames } from "../../npc/knowledge.js";

/**
 * A band's creed in its own words (N56 step 2: "creed (model-written)"): the model's `band-creed` kind, given only the facts the template
 * creed is made from (whom the band is sworn against, who they wronged, the place, the wrongs counted). Kept only if it still names the
 * target and invents nobody; otherwise the template (bands.ts `creedFor`) stands.
 */
export const CreedSchema = z.object({ creed: z.string().min(12).max(140) });

export interface CreedFacts {
  /** The target's name as the band says it (a title for a lord). */
  target: string;
  /** Who was wronged: "the serfs", "the slaves", "the poor". */
  victims: string;
  place: string;
  /** The wrongs held against the target, in words ("a beating", "a curfew kept"), most first. */
  wrongs: string[];
  /** The leader's name: may appear, nobody else may. */
  leader: string;
}

export async function writeCreed(llm: LLMProvider, f: CreedFacts): Promise<string | null> {
  const system =
    "You write the oath a secret band of commoners swears against someone who wrongs them, in a medieval realm. Reply as JSON: {\"creed\": ...}. One short sentence, under twenty words, plain and angry, like a slogan chalked on a wall. Name the one they are sworn against exactly as given. Invent no names.";
  const prompt = `Sworn against: ${f.target}. Wronged: ${f.victims} of ${f.place}. What they hold against them: ${f.wrongs.slice(0, 3).join("; ") || "years of it"}.`;
  const out = await structured(llm, CreedSchema, { kind: "band-creed", system, prompt, maxTokens: 60, temperature: 0.9 });
  return out ? checkCreed(out.creed, f) : null;
}

/** The model's creed, cleaned, or null when it drops the target's name or names someone who isn't in the facts. */
export function checkCreed(raw: string, f: CreedFacts): string | null {
  const line = raw.trim().replace(/^["'“]|["'”]$/g, "").replace(/[.!]+$/, "");
  if (line.length < 12 || line.length > 140) return null;
  const key = f.target.split(" ").filter((w) => /^[A-Z]/.test(w) && !/^(Lord|Lady|Sir|Dame|King|Queen|Mayor|Elder|Master|Mistress|The)$/.test(w))[0] ?? f.target;
  if (!line.includes(key)) return null;
  return unknownNames(line, knownNameWords([], [f.target, f.place, f.leader])).length === 0 ? line : null;
}
