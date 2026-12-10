import type { AdminSection } from "@garden-of-eden/shared";
import type { AdminContext } from "./context.js";
import type { Settlement } from "../game/realm/types.js";
import { coverage, defencesLine, WORK_WORDS } from "../game/works/model.js";
import { threatOf } from "../game/works/threat.js";

/**
 * Works (N91) on the admin page: on the Society card, every place at work on its defences (the job, its crew, how far along), the places
 * most afraid, those waiting to grow and the land taken in; on a place's card, its defences, fear, job, crew and log. Read-only.
 */
type Row = [string, string, string?];

/** The job under way in words, with its crew's names where they are rows. */
function jobLine(ctx: AdminContext, s: Settlement): string | null {
  const j = s.works?.job;
  if (!j) return null;
  const names = ctx.store ? j.crew.map((id) => ctx.store!.people.get(id)?.name ?? id) : [];
  return `${WORK_WORDS[j.kind]} the place ${j.why} since day ${j.start}: ${Math.round(j.done)}/${Math.round(j.need)} man-days, ${j.crew.length > 0 ? `${j.crew.length} hands (${names.slice(0, 6).join(", ")}${names.length > 6 ? "…" : ""})` : `${j.count} hands`}${j.cost > 0 ? `, ${j.cost} copper` : ""}`;
}

export function worksSections(ctx: AdminContext): AdminSection[] {
  const realm = ctx.world().realm;
  if (!realm) return [];
  const places = Object.values(realm.settlements).filter((s) => !s.abandoned).sort((a, b) => (a.id < b.id ? -1 : 1));
  const working = places.filter((s) => s.works?.job);
  const afraid = places.filter((s) => (s.works?.fear ?? 0) >= 0.3).sort((a, b) => b.works!.fear - a.works!.fear);
  const ditches = places.filter((s) => s.works?.ditch !== undefined).length;
  const palisades = places.filter((s) => s.works?.palisade !== undefined).length;
  const stone = places.filter((s) => (s.buildings.walls ?? 0) > 0).length;
  const waiting = places.filter((s) => s.works?.waiting);
  const land = places.filter((s) => (s.works?.land?.length ?? 0) > 0);
  return [
    {
      title: `Works (N91): ${working.length} at work, ${ditches} ditches, ${palisades} palisades, ${stone} walled in stone`,
      rows: [
        ...working.map((s): Row => [s.name, jobLine(ctx, s) ?? "", `place:${s.id}`]),
        ...afraid.slice(0, 12).map((s): Row => [`${s.name} is afraid`, `fear ${s.works!.fear.toFixed(2)}; ${defencesLine(s) ?? "no defences"}`, `place:${s.id}`]),
        ...waiting.map((s): Row => [`${s.name} waits to grow`, `it lacks ${s.works!.waiting}`, `place:${s.id}`]),
        ...land.map((s): Row => [`${s.name}'s land taken in`, `${s.works!.land!.length} cells: ${s.works!.land!.join(", ")}`, `place:${s.id}`]),
      ],
    },
  ];
}

/** A place's own rows: its defences, fear, the job and its log. */
export function worksPlaceRows(ctx: AdminContext, s: Settlement): Row[] {
  const realm = ctx.world().realm;
  if (!realm) return [];
  const w = s.works;
  const t = threatOf(realm, s, ctx.world().day);
  const rows: Row[] = [["Defences (N91)", `${defencesLine(s) ?? "none"}${w?.ring ? `; built round ${w.ring} people (covers ${Math.round(coverage(s) * 100)}%)` : ""}`]];
  rows.push(["Fear (N91)", `${(w?.fear ?? 0).toFixed(2)}${t.why ? `, today ${t.level.toFixed(2)} from ${t.why}` : ""}${w?.raids?.length ? `; raided on days ${w.raids.join(", ")}` : ""}`]);
  const job = jobLine(ctx, s);
  if (job) rows.push(["At work (N91)", job]);
  if (w?.waiting) rows.push(["Waiting to grow (N91)", `lacks ${w.waiting}`]);
  if (w?.land?.length) rows.push(["Land taken in (N91)", w.land.join(", ")]);
  for (const l of [...(w?.log ?? [])].reverse()) rows.push([`Works, day ${l.day}`, l.text]);
  return rows;
}
