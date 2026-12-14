import { packsNear } from "../game/realm/packIndex.js";
import { z } from "zod";
import { CallDropped } from "../llm/budgeted.js";
import type { LLMProvider, ToolDef } from "../llm/provider.js";
import type { WorldStore } from "../game/db.js";
import { post } from "../game/market/jobs.js";
import { residents } from "../game/realm/figures.js";
import { realmNews, tally } from "../game/realm/log.js";
import type { Figure, Realm, RealmNews, Settlement } from "../game/realm/types.js";
import { dayLog } from "../game/realm/directorDay.js";
import { knob } from "../catalog/tuning.js";

/**
 * The chronicle per kingdom (N72 step 4). Once a night, one cheap call for each kingdom (`region-chronicle`, §19), over that kingdom's
 * realm news of the day (the top few by importance, with their causes). Its tools are aimed at places: `add_news` (heard in a named
 * place first and carried on by travellers like all realm news, N33), `add_lore` (an entry for the kingdom's history, kept as news of
 * kind "history"), `propose_job` (a cull or a delve on a named place's board, against a pack or dungeon that is really near it) and
 * `propose_trait_shift` (a named figure of the kingdom grows a little braver, greedier...). Code chose what it sees; the model only
 * words and proposes; the validators here decide. Each kingdom gets at most `PER_KINGDOM` accepted a night.
 */
export const PER_KINGDOM = knob("director.per_kingdom", 3, [0, 12], "The chronicle per kingdom (N72 step 4). Once a night, one cheap call for each kingdom (`region-chronicle`, §19), over that kingdom's realm news of the day (the top few by importance, with their causes). Its tools are aimed at places:...", { int: true });
/** News of the day a kingdom's call reads. */
export const NEWS_READ = knob("director.news_read", 8, [0, 32], "News of the day a kingdom's call reads.", { int: true });
/** News below this isn't worth a call. */
export const LEAST = knob("director.least", 3, [0, 12], "News below this isn't worth a call.", { int: true });
const TRAITS = ["bravery", "greed", "ambition", "loyalty"] as const;
const SHIFT = 0.03;

export const RegionNewsArgs = z.object({ place: z.string().min(2).max(60), text: z.string().min(8).max(200) });
export const RegionLoreArgs = z.object({ place: z.string().min(2).max(60), text: z.string().min(8).max(240) });
export const RegionJobArgs = z.object({ place: z.string().min(2).max(60), about: z.string().min(2).max(60), reward: z.number().min(1).max(1000) });
export const RegionTraitArgs = z.object({ who: z.string().min(2).max(60), trait: z.enum(TRAITS), delta: z.number().int().min(-1).max(1), reason: z.string().max(160).optional() });

const tool = (name: string, description: string, schema: z.ZodType): ToolDef => ({ name, description, parameters: z.toJSONSchema(schema) as Record<string, unknown> });

const SYSTEM = `You are the chronicler of one kingdom in a medieval realm. You are told what happened in it today.
Use the tools to record what matters, or do nothing:
- add_news: one sentence of news, heard first in the place you name.
- add_lore: a short line for the kingdom's history, if it will be remembered.
- propose_job: work a place now wants done, about a beast pack or a dungeon listed near it.
- propose_trait_shift: someone named changed a little (bravery, greed, ambition or loyalty; delta 1 or -1).
Rules: only name people, places, packs and dungeons you are given. Never invent names. Keep every text short and plain.`;

export interface RegionContext {
  llm: LLMProvider;
  realm: Realm;
  store?: Pick<WorldStore, "jobs"> | null;
  /** Each decision, for the director log (database). */
  sink?: (e: { kingdom: string; kind: string; ok: boolean; reason: string; proposal: string }) => void;
}

export interface RegionResult {
  calls: number;
  accepted: Array<{ kingdom: string; kind: string; text: string }>;
  rejected: Array<{ kingdom: string; kind: string; reason: string }>;
}

/** A kingdom's places (not abandoned). */
const placesOf = (realm: Realm, k: string): Settlement[] => Object.values(realm.settlements).filter((s) => s.kingdom === k && !s.abandoned).sort((a, b) => a.id.localeCompare(b.id));

/** The day's news in a kingdom worth a chronicle, most important first. */
export function regionNews(realm: Realm, k: string, day: number): RealmNews[] {
  const here = new Set(placesOf(realm, k).map((s) => s.id));
  return realm.news
    .filter((n) => n.day === day && n.at !== null && here.has(n.at) && n.importance >= LEAST() && n.kind !== "chronicle" && n.kind !== "history")
    .sort((a, b) => b.importance - a.importance || a.id.localeCompare(b.id))
    .slice(0, NEWS_READ());
}

/** Capitalised words that aren't the first of a sentence and aren't names the model was given. */
export function strangeNames(text: string, allowed: readonly string[]): string[] {
  const ok = new Set(allowed.flatMap((n) => n.split(/[\s']+/)).map((w) => w.toLowerCase()));
  const out: string[] = [];
  for (const sentence of text.split(/[.!?;:]\s+/)) {
    const words = sentence.trim().split(/\s+/).slice(1);
    for (const w of words) {
      const bare = w.replace(/[^A-Za-z'-]/g, "");
      if (/^[A-Z][a-z]/.test(bare) && !ok.has(bare.toLowerCase()) && !ok.has(bare.replace(/'s$/, "").toLowerCase())) out.push(bare);
    }
  }
  return [...new Set(out)];
}

interface Scope {
  k: string;
  places: Settlement[];
  people: Figure[];
  names: string[];
}

function scopeOf(realm: Realm, k: string, news: RealmNews[]): Scope {
  const places = placesOf(realm, k);
  const atNews = new Set(news.map((n) => n.at!));
  const people = [
    ...news.flatMap((n) => n.people ?? []).map((id) => realm.figures[id]),
    ...places.filter((s) => atNews.has(s.id)).flatMap((s) => residents(realm, s.id).slice(0, 4)),
  ].filter((f, i, xs): f is Figure => !!f && f.alive && xs.findIndex((x) => x?.id === f.id) === i);
  const near = places.filter((s) => atNews.has(s.id));
  const beasts = Object.values(realm.packs).filter((p) => near.some((s) => s.id === p.near));
  const dungeons = Object.values(realm.dungeons).filter((d) => near.some((s) => s.id === d.near));
  const names = [realm.kingdoms[k]?.name ?? "", ...places.map((s) => s.name), ...people.map((f) => f.name), ...news.flatMap((n) => n.names ?? []), ...dungeons.map((d) => d.name), ...beasts.map((p) => p.species), ...Object.values(realm.factions).filter((f) => !f.dissolved && near.some((s) => f.seat === s.id)).map((f) => f.name)].filter(Boolean);
  return { k, places, people, names };
}

const byName = <T extends { name: string }>(xs: readonly T[], name: string): T | undefined => xs.find((x) => x.name.toLowerCase() === name.trim().toLowerCase());

/** The prompt for one kingdom. */
export function regionPrompt(realm: Realm, sc: Scope, news: RealmNews[]): string {
  const near = new Set(news.map((n) => n.at!));
  const sites = sc.places.filter((s) => near.has(s.id));
  const lines = news.map((n) => `- ${realm.settlements[n.at!]?.name}: ${n.text}${n.why ? ` (because ${n.why})` : ""}`);
  const nearby = sites.map((s) => {
    const packs = packsNear(realm, s.id).filter((p) => p.count >= 2).map((p) => `${p.count} ${p.species}s`);
    const ds = Object.values(realm.dungeons).filter((d) => d.near === s.id).map((d) => d.name);
    return `- ${s.name} (${s.kind}): ${[...packs, ...ds].join(", ") || "nothing dangerous near"}`;
  });
  return [
    `The kingdom of ${realm.kingdoms[sc.k]?.name}, day ${realm.day}. Today:`,
    ...lines,
    `Places and what lurks near them:`,
    ...nearby,
    `People: ${sc.people.map((f) => `${f.name} (${f.role})`).join(", ") || "none named"}.`,
    "Record what matters with the tools.",
  ].join("\n");
}

/** One kingdom's call and its decisions. */
async function oneKingdom(ctx: RegionContext, k: string, day: number, out: RegionResult): Promise<"dropped" | void> {
  const { realm } = ctx;
  const news = regionNews(realm, k, day);
  if (news.length === 0) return;
  const sc = scopeOf(realm, k, news);
  const tools = [
    tool("add_news", "One sentence of news, heard first in `place` (a place name given).", RegionNewsArgs),
    tool("add_lore", "A line for the kingdom's history, about `place`.", RegionLoreArgs),
    tool("propose_job", "Work `place` wants done about `about`: a beast kind or a dungeon listed near it. `reward` in copper.", RegionJobArgs),
    tool("propose_trait_shift", "Someone named (`who`) changed a little: trait bravery, greed, ambition or loyalty; delta 1 or -1.", RegionTraitArgs),
  ];
  let calls: Array<{ name: string; arguments: Record<string, unknown> }> = [];
  out.calls++;
  try {
    calls = (await ctx.llm.chat({ kind: "region-chronicle", system: SYSTEM, messages: [{ role: "user", content: regionPrompt(realm, sc, news) }], tools, maxTokens: 400 })).toolCalls;
  } catch (err) {
    if (err instanceof CallDropped) return "dropped";
    return;
  }
  let accepted = 0;
  const shifted = new Set<string>();
  for (const call of calls.slice(0, 5)) {
    if (accepted >= PER_KINGDOM()) break;
    const decide = (ok: boolean, reason: string, text = "") => {
      ctx.sink?.({ kingdom: k, kind: call.name, ok, reason, proposal: JSON.stringify(call.arguments) });
      dayLog(realm, day).chronicled.push({ kingdom: k, kind: call.name, ok, why: ok ? text : reason });
      if (ok) {
        accepted++;
        out.accepted.push({ kingdom: k, kind: call.name, text });
        tally(realm, `region_${call.name}`);
      } else out.rejected.push({ kingdom: k, kind: call.name, reason });
    };
    if (call.name === "add_news" || call.name === "add_lore") {
      const a = (call.name === "add_news" ? RegionNewsArgs : RegionLoreArgs).safeParse(call.arguments);
      if (!a.success) {
        decide(false, "bad arguments");
        continue;
      }
      const s = byName(sc.places, a.data.place);
      if (!s) {
        decide(false, `no place called "${a.data.place}" in the kingdom`);
        continue;
      }
      const bad = strangeNames(a.data.text, sc.names);
      if (bad.length > 0) {
        decide(false, `invented names: ${bad.join(", ")}`);
        continue;
      }
      const text = a.data.text.trim().replace(/([^.!?])$/, "$1.");
      realmNews(realm, day, s.id, call.name === "add_news" ? "chronicle" : "history", text, call.name === "add_news" ? 3 : 5, [s.name], { why: "the kingdom's chronicle" });
      decide(true, "accepted", text);
    } else if (call.name === "propose_job") {
      const a = RegionJobArgs.safeParse(call.arguments);
      if (!a.success) {
        decide(false, "bad arguments");
        continue;
      }
      const s = byName(sc.places, a.data.place);
      if (!s || !ctx.store) {
        decide(false, s ? "no job boards kept" : `no place called "${a.data.place}" in the kingdom`);
        continue;
      }
      const about = a.data.about.trim().toLowerCase().replace(/s$/, "");
      const pack = packsNear(realm, s.id).find((p) => p.count >= 2 && p.species.toLowerCase() === about);
      const dungeon = Object.values(realm.dungeons).find((d) => d.near === s.id && d.name.toLowerCase().replace(/s$/, "") === about);
      if (!pack && !dungeon) {
        decide(false, `nothing called "${a.data.about}" near ${s.name}`);
        continue;
      }
      const target = pack?.id ?? dungeon!.id;
      if (ctx.store.jobs.list((j) => (j.status === "open" || j.status === "held") && j.target === target).length > 0) {
        decide(false, "there is already a job for it");
        continue;
      }
      const reward = Math.floor(Math.min(a.data.reward, pack ? 150 : 300, s.treasury * 0.08));
      if (reward <= 0) {
        decide(false, `${s.name} can't pay for it`);
        continue;
      }
      const title = pack ? `Cull the ${pack.species === "wolf" ? "wolves" : `${pack.species}s`} near ${s.name}` : `Clear out ${dungeon!.name}`;
      post(ctx.store, { id: `${pack ? "cull" : "delve"}:${target}:${day}:c`, site: s.id, kind: pack ? "cull" : "delve", giver: `s:${s.id}`, title, target, tier: pack ? pack.tier : dungeon!.tier, reward, day });
      decide(true, "accepted", title);
    } else if (call.name === "propose_trait_shift") {
      const a = RegionTraitArgs.safeParse(call.arguments);
      if (!a.success || a.data.delta === 0) {
        decide(false, "bad arguments");
        continue;
      }
      const f = byName(sc.people, a.data.who);
      if (!f || shifted.has(f.id)) {
        decide(false, f ? "already changed tonight" : `nobody called "${a.data.who}" in today's news`);
        continue;
      }
      shifted.add(f.id);
      const t = a.data.trait;
      f[t] = Math.round(Math.max(0, Math.min(1, f[t] + a.data.delta * SHIFT)) * 1000) / 1000;
      decide(true, "accepted", `${f.name}: ${t} ${a.data.delta > 0 ? "+" : "-"}`);
    } else decide(false, `unknown tool "${call.name}"`);
  }
}

/** Every kingdom's chronicle for `day` (normally the day that ended). Kingdoms with no news worth it make no call. */
export async function runRegionChronicles(ctx: RegionContext, day: number): Promise<RegionResult> {
  const out: RegionResult = { calls: 0, accepted: [], rejected: [] };
  const realm = ctx.realm;
  if ((realm.regionChronicleDay ?? 0) >= day) return out;
  realm.regionChronicleDay = day;
  for (const k of Object.keys(realm.kingdoms).sort()) {
    if (realm.kingdoms[k]!.fallen) continue;
    if ((await oneKingdom(ctx, k, day, out)) === "dropped") break;
  }
  return out;
}
