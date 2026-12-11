import type { AdminSection } from "@garden-of-eden/shared";
import type { PersonRow } from "../store/peopleStore.js";
import type { AdminContext } from "./context.js";
import { config } from "../config.js";
import { MIND, peekMind, strongestHabit } from "../game/mind/state.js";
import { mindTalkLines } from "../game/mind/view.js";

/**
 * Inner life (N98) on the admin page: the Society card's section (counts, strain across the realm, habits, the mad, friends, oaths, lovers,
 * the eloped and the last happenings), a person's rows (a strain bar, their habits and lines) and a place's rows (circles, the quarrel).
 */
type Row = [string, string, string?];

const counts = (m: Record<string, number>): string =>
  Object.entries(m)
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
    .map(([k, n]) => `${k} ${n}`)
    .join(", ") || "none";

const bar = (x: number): string => `${"#".repeat(Math.round(x * 10))}${".".repeat(10 - Math.round(x * 10))} ${Math.round(x * 100)}%`;

export function mindSections(ctx: AdminContext): AdminSection[] {
  const realm = ctx.world().realm;
  const title = "Inner life (N98)";
  if (!realm) return [{ title, unavailable: "no realm" }];
  if (!config.society.mind) return [{ title, unavailable: "MIND=off" }];
  const m = peekMind(realm);
  if (!m) return [{ title, unavailable: "no week of the mind has run yet" }];
  const place = (id: string) => realm.settlements[id]?.name ?? id;
  const name = (id: string) => ctx.store?.people.get(id)?.name ?? id;
  const people = Object.entries(m.people);
  const strained = people.filter(([, i]) => i.s >= MIND.cope);
  const avg = people.length ? people.reduce((a, [, i]) => a + i.s, 0) / people.length : 0;
  const habits: Record<string, number> = {};
  for (const [, i] of people) {
    const h = strongestHabit(i);
    if (h) habits[h.kind] = (habits[h.kind] ?? 0) + 1;
  }
  const mad = people.filter(([, i]) => i.mad);
  const rows: Row[] = [
    ["Counts", counts(m.counts)],
    ["Strain (P1)", `${people.length} weighed, average ${bar(avg)}, ${strained.length} past coping`],
    ["Habits (P3)", counts(habits)],
    ["The mad (P4)", mad.map(([id, i]) => `${name(id)} (${i.mad!.kind}${i.mad!.seen ? `, ${i.mad!.seen}` : ""})`).slice(0, 10).join(", ") || "none"],
    ["Friends (P5)", `${Object.keys(m.friends).length} pairs, ${Object.values(m.friends).filter((f) => f.sworn).length} sworn`],
    ["Oaths (P9)", counts(Object.values(m.oaths).reduce<Record<string, number>>((a, o) => ((a[o.kind] = (a[o.kind] ?? 0) + 1), a), {}))],
    ["Forbidden lovers (D3)", Object.values(m.lovers).slice(0, 8).map((l) => `${l.names[0]} and ${l.names[1]} (${l.why})`).join("; ") || "none"],
    ["Eloped (D3)", m.eloped.slice(-6).map((e) => `${e.names[0]} and ${e.names[1]}, ${place(e.from)} to ${place(e.to)}`).join("; ") || "none"],
    ...strained.slice(0, 8).map(([id, i]): Row => [name(id), `strain ${bar(i.s)}${i.why ? ` from ${i.why}` : ""}${i.cope ? `, copes by ${i.cope}` : ""}`, `town:${id}`]),
    ...m.last.slice(-12).reverse().map((x): Row => [`day ${x.day}, ${place(x.site)}`, x.text]),
  ];
  return [{ title: `${title}: ${strained.length} strained, ${Object.keys(m.friends).length} friendships`, rows }];
}

export function mindPersonRows(ctx: AdminContext, row: PersonRow): Row[] {
  const realm = ctx.world().realm;
  const m = peekMind(realm);
  if (!realm || !m) return [];
  const i = m.people[row.id];
  const out: Row[] = [];
  if (i) out.push(["Strain (N98)", `${bar(i.s)}${i.why ? `, from ${i.why}` : ""}${i.cope ? `; copes by ${i.cope}` : ""}`]);
  if (i?.habits) out.push(["Habits (N98)", Object.entries(i.habits).map(([k, v]) => `${k} ${Math.round(v! * 100)}%`).join(", ")]);
  for (const t of mindTalkLines(realm, row, realm.day)) out.push(["Inner life (N98)", t]);
  return out;
}

export function mindPlaceRows(ctx: AdminContext, site: string): Row[] {
  const realm = ctx.world().realm;
  const pl = peekMind(realm)?.places[site];
  if (!pl) return [];
  const name = (id: string) => ctx.store?.people.get(id)?.name ?? id;
  const out: Row[] = pl.circles.map((c): Row => [`Circle: ${c.kind} (N98)`, c.ids.map(name).join(", ")]);
  if (pl.quarrel) out.push(["Quarrel this week (N98)", `houses ${pl.quarrel.homes.join(" and ")} over ${pl.quarrel.what}`]);
  if (pl.madSeen) out.push(["The mad (N98)", `the place meets them with ${pl.madSeen}`]);
  return out;
}
