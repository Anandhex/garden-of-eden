import { config } from "../config.js";
import type { AdminContext } from "./context.js";

/**
 * Townsfolk lives (N25) in numbers, for the admin page: births, deaths, marriages, comings of age and moves over the last year, read from
 * the events table (every life event is archived there by `recordLifeEvent`), and the living roster beside the place's population figure,
 * which N25 made a count of real people. Read-only.
 */
type Row = [string, string, string?];

const KINDS = ["birth", "death", "marriage", "coming-of-age", "migration", "refugees"] as const;
const WORDS: Record<(typeof KINDS)[number], string> = { birth: "births", death: "deaths", marriage: "marriages", "coming-of-age": "came of age", migration: "moves", refugees: "refugee groups" };

/** Life events by kind since `from` (exclusive), for one place or the whole realm. */
function counts(ctx: AdminContext, from: number, site?: string): Record<string, number> {
  const store = ctx.store;
  if (!store) return {};
  const marks = KINDS.map(() => "?").join(", ");
  const rows = (site
    ? store.sql(`SELECT kind, COUNT(*) AS n FROM events WHERE day > ? AND site = ? AND kind IN (${marks}) GROUP BY kind`).all(from, site, ...KINDS)
    : store.sql(`SELECT kind, COUNT(*) AS n FROM events WHERE day > ? AND kind IN (${marks}) GROUP BY kind`).all(from, ...KINDS)) as Array<{ kind: string; n: number }>;
  return Object.fromEntries(rows.map((r) => [r.kind, Number(r.n)]));
}

const line = (c: Record<string, number>): string => KINDS.map((k) => `${c[k] ?? 0} ${WORDS[k]}`).join(", ");

/** A place's lives: its roster against its population, and the last year's events. */
export function placeLifeRows(ctx: AdminContext, site: string): Row[] {
  const realm = ctx.world().realm;
  const store = ctx.store;
  if (!realm || !store) return [];
  const s = realm.settlements[site];
  if (!s) return [];
  const day = ctx.world().day;
  const living = store.people.livingCount(site);
  return [
    ["Living roster (N25)", `${living} people of the table; the population figure says ${s.population}${living !== s.population ? " (as of its last catch-up)" : ""}`],
    ["Last year (N25)", line(counts(ctx, day - config.daysPerYear, site))],
    ["Last season", line(counts(ctx, day - Math.max(1, Math.floor(config.daysPerYear / 4)), site))],
  ];
}

/** The realm's lives: the Society card's N25 section. */
export function realmLifeRows(ctx: AdminContext): Row[] {
  const realm = ctx.world().realm;
  const store = ctx.store;
  if (!realm || !store) return [];
  const day = ctx.world().day;
  const pop = Object.values(realm.settlements).reduce((a, s) => a + s.population, 0);
  return [
    ["Living people", `${Object.keys(realm.settlements).reduce((a, id) => a + store.people.livingCount(id), 0)} on the rosters; the places' population figures add to ${pop}; ${store.people.count()} ever lived`],
    ["Last year", line(counts(ctx, day - config.daysPerYear))],
    ["Last season", line(counts(ctx, day - Math.max(1, Math.floor(config.daysPerYear / 4))))],
    ["Since day 1", line(counts(ctx, 0))],
  ];
}
