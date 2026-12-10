import type { AdminSection } from "@garden-of-eden/shared";
import { expulsionOf } from "../game/boardjobs/expel.js";
import { BOARD_KINDS, CHAMPION_JOB, CURE_JOB, ERRAND_JOB, holderWords, jobResult, RESCUE_JOB } from "../game/boardjobs/model.js";
import type { GradeRecord } from "../game/market/grades.js";
import type { JobRow } from "../store/jobStore.js";
import type { AdminContext } from "./context.js";

/**
 * The board jobs for the realm's other troubles on the admin page (boardjobs/): cures, rescues and champions posted and who took them,
 * jobs a player faction took, and who the guild has put out for a crime. Read-only: lists the job rows and reads grades without making
 * records.
 */
type Row = [string, string, string?];

const KIND_WORDS: Record<string, string> = { [CURE_JOB]: "Cure", [RESCUE_JOB]: "Rescue", [CHAMPION_JOB]: "Champion", [ERRAND_JOB]: "Errand", cull: "Cull" };

const refOf = (ctx: AdminContext, id: string | null | undefined): string | undefined => {
  if (!id) return undefined;
  if (id === "player") return "player";
  if (ctx.store?.people.get(id)) return `town:${id}`;
  const realm = ctx.world().realm;
  if (realm?.figures[id]) return `figure:${id}`;
  const lead = ctx.store?.jobs.party(id)?.leader;
  return lead && realm?.figures[lead] ? `figure:${lead}` : undefined;
};

function jobWords(ctx: AdminContext, j: JobRow): string {
  const realm = ctx.world().realm!;
  const r = jobResult(j);
  const by = j.holder ? holderWords(realm, ctx.store!, j.holder).replace(/^you$/, "the player") : "";
  const past = (r.past as Array<{ status: string; how: string }> | undefined) ?? [];
  return `${j.title}: ${j.reward}c, posted day ${j.posted}; ${j.status}${by && j.status !== "open" ? ` (${by})` : ""}${r.how ? `, ${String(r.how)}` : ""}${past.length > 0 ? `; before: ${past.map((x) => `${x.status} (${x.how})`).join(", ")}` : ""}`;
}

/** The Society card's sections. */
export function boardJobsCardSections(ctx: AdminContext): AdminSection[] {
  const realm = ctx.world().realm;
  const store = ctx.store;
  if (!realm || !store) return [];
  const day = ctx.world().day;
  const out: AdminSection[] = [];
  const ours = store.jobs.list((j) => BOARD_KINDS.has(j.kind) || (j.holder?.startsWith("f:") ?? false)).sort((a, b) => b.posted - a.posted || a.id.localeCompare(b.id));
  const count = (k: string, st?: string) => ours.filter((j) => j.kind === k && (!st || j.status === st)).length;
  out.push({
    title: `Board jobs (N42 with N41, N57, N61, N62): ${ours.filter((j) => j.status === "open").length} open, ${ours.filter((j) => j.status === "held").length} held`,
    rows: [
      ["Cures", `${count(CURE_JOB)} posted, ${count(CURE_JOB, "done")} done`],
      ["Rescues", `${count(RESCUE_JOB)} posted, ${count(RESCUE_JOB, "done")} done`],
      ["Champions", `${count(CHAMPION_JOB)} posted, ${count(CHAMPION_JOB, "done")} won`],
      ["Errands (G/F/E)", `${count(ERRAND_JOB)} posted, ${count(ERRAND_JOB, "done")} done`],
      ["By factions", `${ours.filter((j) => j.holder?.startsWith("f:")).length} taken by a player's faction`],
      ...ours.slice(0, 30).map((j): Row => [`${KIND_WORDS[j.kind] ?? j.kind} [${j.tier}], ${realm.settlements[j.site]?.name ?? j.site}`, jobWords(ctx, j), refOf(ctx, j.holder) ?? `place:${j.site}`]),
    ],
  });
  // Put out of the guild (N42 with N48): figures and townsfolk by their grade records, and the player.
  const rows: Row[] = [];
  const p = ctx.world().player;
  const pe = expulsionOf(p.grade, day) ?? (p.grade as (GradeRecord & { expelled?: { day: number; until: number; crime: string; place: string } }) | undefined)?.expelled;
  if (pe) rows.push(["The player", `out from day ${pe.day} to ${pe.until} for ${pe.crime.replace(/_/g, " ")} at ${realm.settlements[pe.place]?.name ?? pe.place}${pe.until <= day ? " (back now)" : ""}`, "player"]);
  const grades = ((realm.market as { grades?: Record<string, GradeRecord> } | undefined)?.grades ?? {}) as Record<string, GradeRecord & { expelled?: { day: number; until: number; crime: string; place: string } }>;
  for (const [id, g] of Object.entries(grades).sort()) {
    if (!g.expelled) continue;
    rows.push([realm.figures[id]?.name ?? store.people.get(id)?.name ?? id, `out from day ${g.expelled.day} to ${g.expelled.until} for ${g.expelled.crime.replace(/_/g, " ")}${g.expelled.until <= day ? " (back now)" : ""}; grade ${g.g}`, refOf(ctx, id)]);
  }
  for (const e of store.eventsOfKinds(["expelled"], 0).slice(-20)) if (!rows.some((r) => r[2] === `town:${e.actor}`)) rows.push([store.people.get(e.actor)?.name ?? e.actor, `${e.details} (day ${e.day})`, refOf(ctx, e.actor)]);
  out.push({ title: `Put out of the guild (N42 with N48): ${rows.length}`, rows: rows.length > 0 ? rows : [["Nobody", "no member of the guild has been put out for a crime"]] });
  // Givers' trust lists and poached jobs (N42 rest).
  const m = realm.market as { trust?: Record<string, Record<string, number>>; poached?: Array<{ job: string; title: string; by: string; day: number }> } | undefined;
  const trows: Row[] = [];
  for (const [giver, t] of Object.entries(m?.trust ?? {}).sort()) {
    const name = realm.settlements[giver.replace(/^s:/, "")]?.name ?? ctx.store?.people.get(giver)?.name ?? giver;
    const marks = Object.entries(t).filter(([, v]) => v !== 0).sort(([a], [b]) => a.localeCompare(b));
    if (marks.length > 0) trows.push([name, marks.map(([w, v]) => `${realm.figures[w]?.name ?? (w === "player" ? "the player" : w)} ${v > 0 ? "+" : ""}${v}`).join(", ")]);
  }
  for (const x of (m?.poached ?? []).slice(-8)) trows.push(["Poached", `${x.by}'s party took "${x.title}" from the player (day ${x.day})`]);
  out.push({ title: `Givers' trust and poached jobs (N42 rest): ${trows.length}`, rows: trows.length > 0 ? trows : [["Nobody", "no giver has marked anyone, and no job has been poached"]] });
  return out;
}

/** The player card's line: put out of the guild, and until when. */
export function playerExpulsionRow(ctx: AdminContext): [string, string] | null {
  const p = ctx.world().player;
  const e = expulsionOf(p.grade, ctx.world().day);
  return e ? ["put out of the guild", `until day ${e.until}, for ${e.crime.replace(/_/g, " ")}`] : null;
}
