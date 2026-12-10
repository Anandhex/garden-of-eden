import type { AdminSection } from "@garden-of-eden/shared";
import type { PersonRow } from "../store/peopleStore.js";
import type { AdminContext } from "./context.js";
import { dreamCounts, dreamOf, DREAM_WORDS, type DreamData } from "../game/dreams/day.js";
import { peekInspire } from "../game/legends/inspire.js";
import { rivalriesOf, rivalryCounts, type RivalryData } from "../game/rivals/day.js";

/**
 * A world that runs itself (N82–N90) on the admin page: the Society card's sections, a person's rows and a place's rows. Read-only: only
 * peek helpers (nothing here may fill in a missing part of the realm).
 */
type Row = [string, string, string?];

const refOf = (ctx: AdminContext, id: string | null | undefined): string | undefined => {
  if (!id) return undefined;
  if (ctx.store?.people.get(id)) return `town:${id}`;
  if (ctx.world().realm?.figures[id]) return `figure:${id}`;
  return undefined;
};
const nameOf = (ctx: AdminContext, id: string | null | undefined): string => {
  if (!id) return "nobody";
  if (id.startsWith("f:")) return ctx.world().realm?.factions[id.slice(2)]?.name ?? id;
  return ctx.store?.people.get(id)?.name ?? ctx.world().realm?.figures[id]?.name ?? id;
};
const counts = (m: Record<string, number>): string =>
  Object.entries(m)
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
    .map(([k, n]) => `${k} ${n}`)
    .join(", ") || "none";

/** The Society card's sections, one per phase. */
export function livenessSections(ctx: AdminContext): AdminSection[] {
  const store = ctx.store;
  const realm = ctx.world().realm;
  if (!store || !realm) return [{ title: "A world that runs itself (N82–N90)", unavailable: "no realm or no database" }];
  const place = (id: string | null | undefined) => (id ? (realm.settlements[id]?.name ?? id) : "?");
  const out: AdminSection[] = [];

  // N90 rivalries
  const rc = rivalryCounts(store);
  const hot = store.records.open<RivalryData>("rivalry").sort((a, b) => b.data.heat - a.data.heat || (a.id < b.id ? -1 : 1));
  out.push({
    title: `Rivalries (N90): ${hot.length} open`,
    rows: [
      ["Open by kind", counts(rc.open)],
      ["Ended", counts(rc.ended)],
      ...hot.slice(0, 25).map((r): Row => [`${nameOf(ctx, r.a)} and ${nameOf(ctx, r.b)}`, `${place(r.site)}, ${r.data.kind}, heat ${Math.round(r.data.heat * 100)}%: ${r.data.why}${r.data.acts.length ? `; last: ${r.data.acts.at(-1)!.what} (day ${r.data.acts.at(-1)!.day})` : ""}`, refOf(ctx, r.a)]),
    ],
  });

  // N82 dreams
  const dc = dreamCounts(store);
  const dreams = store.records.list<DreamData>("dream");
  const open = dreams.filter((d) => d.status === "open");
  const ended = dreams.filter((d) => d.status !== "open").sort((a, b) => (b.ended ?? 0) - (a.ended ?? 0));
  out.push({
    title: `Dreams and daring (N82): ${open.length} dreaming`,
    rows: [
      ["Dreaming (kind, step)", counts(dc.open)],
      ["Come to an end", counts(dc.ended)],
      ...open.slice(0, 20).map((d): Row => [nameOf(ctx, d.a), `${place(d.site)}: ${d.data.kind === "found" ? DREAM_WORDS.found : `${DREAM_WORDS[d.data.kind]} ${d.data.targetName}`} (${d.data.why}); ${d.data.step}, week ${d.data.weeks}${d.data.companions.length ? `, with ${d.data.companions.map((c) => nameOf(ctx, c)).join(" and ")}` : ""}`, refOf(ctx, d.a)]),
      ...ended.slice(0, 15).map((d): Row => [nameOf(ctx, d.a), `${d.status} day ${d.ended}: ${(d.data as DreamData & { outcome?: string }).outcome ?? d.data.why}`, refOf(ctx, d.a)]),
    ],
  });

  // N89 legends that move people
  const ins = peekInspire(realm);
  if (!ins) out.push({ title: "Legends that move people (N89)", unavailable: "no legend has stirred anyone yet (LEGENDS=off or INSPIRE=off, or no songs sung)" });
  else
    out.push({
      title: `Legends that move people (N89): ${ins.relics.length} relics, ${ins.relics.filter((r) => r.found).length} found, ${Object.values(ins.inspired).reduce((a, n) => a + n, 0)} stirred`,
      rows: [
        ...ins.relics.slice(-20).map((r): Row => [r.name, `lying at ${r.placeName} since ${r.lostHow}${r.found ? `; found by ${r.found.name} on day ${r.found.day}` : `; sought by ${store.records.open<DreamData>("dream", (d) => d.data.kind === "relic" && d.data.target === r.id).length}`}`, `place:${r.site}`]),
        ...ins.last.slice(-15).reverse().map((x): Row => [x.name, `day ${x.day} at ${place(x.site)}: heard ${x.song}, means to ${x.dream}`, refOf(ctx, x.who)]),
      ],
    });
  return out;
}

/** A person's rows: their rivalries and their dream. */
export function livenessPersonRows(ctx: AdminContext, row: PersonRow): Row[] {
  const store = ctx.store;
  if (!store) return [];
  const rows: Row[] = [];
  for (const r of rivalriesOf(store, row.id)) {
    const other = r.a === row.id ? r.b : r.a;
    rows.push(["Rival (N90)", `${nameOf(ctx, other)}: ${r.data.why}; heat ${Math.round(r.data.heat * 100)}%${r.data.acts.length ? `; last: ${r.data.acts.at(-1)!.what}` : ""}`, refOf(ctx, other)]);
  }
  const d = dreamOf(store, row.id);
  if (d) rows.push(["Dream (N82)", `${d.data.kind === "found" ? DREAM_WORDS.found : `${DREAM_WORDS[d.data.kind]} ${d.data.targetName}`} (${d.data.why}); ${d.data.step}, since day ${d.since}`]);
  return rows;
}

/** A place's rows: how many rivalries and dreams it holds. */
export function livenessPlaceRows(ctx: AdminContext, site: string): Row[] {
  const store = ctx.store;
  if (!store) return [];
  const rows: Row[] = [];
  const rv = store.records.openAt<RivalryData>("rivalry", site);
  if (rv.length) rows.push(["Rivalries (N90)", rv.map((r) => `${nameOf(ctx, r.a)} and ${nameOf(ctx, r.b)} (${Math.round(r.data.heat * 100)}%)`).join("; ")]);
  const dr = store.records.openAt<DreamData>("dream", site);
  if (dr.length) rows.push(["Dreamers (N82)", dr.map((d) => `${nameOf(ctx, d.a)} (${d.data.kind})`).join(", ")]);
  return rows;
}
