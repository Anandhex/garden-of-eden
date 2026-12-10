import type { AdminContext } from "./context.js";
import { peekArmies } from "../game/war/armies.js";
import { peekDisasters } from "../game/disaster/model.js";
import { inTheWilds } from "../game/realm/abandon.js";
import type { UnrestState } from "../game/unrest/memory.js";

/**
 * Everyone is someone (plans README section 21, user rule 2026-12-01): the Society card's count of who the world tracks, by id. Townsfolk
 * rows, figures (and how many of them are a townsperson's or a beast's row), pack beasts by row against the packs' counts, gangs by
 * named member, soldiers by row, fire bucket lines and nobles' guards by row, and those raised from a place's people by the realm's
 * day (realm/crowd.ts). The last rows are the ones that must stay at nought where people are rows: figures who stepped out of a crowd
 * with no row behind them, posts held by a nameless one. Read-only.
 */
type Row = [string, string, string?];

export function trackedRows(ctx: AdminContext): Row[] {
  const realm = ctx.world().realm;
  const store = ctx.store;
  if (!realm) return [];
  const figs = Object.values(realm.figures).filter((f) => f.alive);
  const people = figs.filter((f) => f.role !== "beast");
  const withRow = people.filter((f) => f.person).length;
  const beastsNamed = figs.filter((f) => f.role === "beast");
  const beastRows = beastsNamed.filter((f) => f.rose?.startsWith("beast:")).length;
  const rows: Row[] = [];
  if (store) {
    const living = Object.keys(realm.settlements).reduce((a, id) => a + store.people.livingCount(id), 0);
    const away = store.people.awayRows().filter((r) => r.death === null).length;
    rows.push(["Townsfolk", `${living} living people, each a row with an id; ${away} of them away on the road`]);
  }
  rows.push(["Figures", `${people.length} living people of note: ${withRow} of them a townsperson's row too, ${people.length - withRow} the realm's own (rulers, outlaws, those from before the rows)`]);
  const packs = Object.values(realm.packs);
  const packCount = packs.reduce((a, p) => a + p.count, 0);
  const packRows = store ? packs.reduce((a, p) => a + store.beasts.livingCount(p.id), 0) : 0;
  rows.push(["Pack beasts", store ? `${packRows} beasts by row in ${packs.length} packs (the packs count ${packCount}); ${beastsNamed.length} known by name, ${beastRows} of them a beast's row` : `${packCount} in ${packs.length} packs (no database: counted)`]);
  const gangs = Object.values(realm.factions).filter((g) => g.kind === "gang" && g.dissolved === undefined);
  const gangMen = gangs.reduce((a, g) => a + g.members.filter((m) => realm.figures[m]?.alive).length, 0);
  rows.push(["Gangs", `${gangs.length} gangs, ${gangMen} members, every one by name; nameless men: 0`]);
  const armies = peekArmies(realm).filter((a) => a.status !== "disbanded");
  if (store) {
    const soldiers = store.records.open("soldier").length;
    rows.push(["Soldiers (N55)", `${soldiers} serving in ${armies.length} armies, every one a townsperson's row`]);
  }
  if (store) {
    const fires = (peekDisasters(realm)?.list ?? []).filter((d) => d.kind === "fire");
    const fought = fires.reduce((a, d) => a + (d.fought?.length ?? 0), 0);
    rows.push(["Fire bucket lines (N62)", `${fought} townsfolk by id fought ${fires.filter((d) => d.fought).length} of ${fires.length} fires on record (the rest were in places whose people are a count)`]);
    const left = fires.reduce((n, d) => n + (d.moved ?? []).reduce((k, m) => k + m.ids.length, 0), 0);
    rows.push(["Burned-out households (N62)", `${left} townsfolk by id left a burned place for kin or a near place (${fires.filter((d) => d.moved?.length).length} fires)`]);
    const guards = Object.values((realm.society?.unrest as UnrestState | undefined)?.privateGuards ?? {}).flat();
    const alive = guards.filter((g) => store.people.get(g.person)?.death === null).length;
    rows.push(["Nobles' private guards (N58)", `${alive} living, ${guards.length} hired in all, every one a townsperson's row`]);
  }
  if (store) {
    // People in places given up (realm/abandon.ts): squatters who would not leave, and those not yet gone.
    const wild = inTheWilds(realm, (site) => (store.people.count(site) > 0 ? store.people.livingCount(site) : 0));
    const total = wild.reduce((a, w) => a + w.people, 0);
    const squat = wild.reduce((a, w) => a + Math.min(w.people, w.squatters), 0);
    rows.push(["In the wilds (places given up)", total === 0 ? "nobody: everyone from a place given up has gone to another" : `${total} people in ${wild.length} places given up (${squat} of them squatters who would not leave): ${wild.slice(0, 12).map((w) => `${w.name} ${w.people}`).join(", ")}${wild.length > 12 ? `, and ${wild.length - 12} more` : ""}`]);
  }
  rows.push(["Raised from a place's people", `${realm.stats.crowd_risen ?? 0} townsfolk stepped forward as figures for the realm's needs (heroes of a fight, followers, founders, heirs, captains, priests)`]);
  // Places whose people are rows: a figure that came into the record there after the first day with no row behind it was made up.
  const rowsAt = (site: string | null) => !!store && !!site && store.people.count(site) > 0;
  const madeUp = people.filter((f) => f.since > 1 && !f.person && f.rose === "crowd" && rowsAt(f.home)).length;
  const crowdPosts = Object.values(realm.offices ?? {}).filter((o) => o.holder === "crowd" && o.inst.startsWith("s:") && rowsAt(o.inst.slice(2))).length;
  rows.push(["Made up (must be 0 where people are rows)", store ? `${madeUp} figures from a crowd with no row behind them; ${crowdPosts} posts held by a nameless one` : "no database: places' people are a count"]);
  return rows;
}
