import type { AdminSection } from "@garden-of-eden/shared";
import { config } from "../config.js";
import type { BandData } from "../game/unrest/bands.js";
import { unrestView, type UnrestState } from "../game/unrest/memory.js";
import type { PlayerFactionState } from "../game/unrest/player.js";
import { peekPlayerUnrest } from "../game/unrest/encounters.js";
import type { LiberationData, RunawayData } from "../game/unrest/runaways.js";
import type { PersonRow } from "../store/peopleStore.js";
import type { AdminContext } from "./context.js";

/**
 * Stage 5's unrest on the admin page (N56–N59), and the record kinds no card showed before (N47's smuggling runs, N55's prisoners of
 * war): bands sworn against an oppressor and how their risings went, each kingdom's unrest and what its crown did about it, runaways
 * and liberation groups, and the player's own faction. Read-only, like the rest of `admin/`: only reads of records and `realm.society`.
 */
type Row = [string, string, string?];

const refOf = (ctx: AdminContext, id: string | null | undefined): string | undefined => {
  if (!id) return undefined;
  if (id === "player") return "player";
  if (ctx.store?.people.get(id)) return `town:${id}`;
  if (ctx.world().realm?.figures[id]) return `figure:${id}`;
  return undefined;
};
const nameOf = (ctx: AdminContext, id: string | null | undefined): string => {
  if (!id) return "nobody";
  if (id === "player") return ctx.world().player.name;
  return ctx.store?.people.get(id)?.name ?? ctx.world().realm?.figures[id]?.name ?? id;
};
const placeName = (ctx: AdminContext, id: string | null | undefined): string => ctx.world().realm?.settlements[id ?? ""]?.name ?? id ?? "?";
const kingdomName = (ctx: AdminContext, id: string | null | undefined): string => ctx.world().realm?.kingdoms[id ?? ""]?.name ?? id ?? "?";

type SmuggleData = { guild: string; from: string; to: string; cargo: number; arrives: number; curfew: boolean };
type PrisonerData = { war: string; side: string; rank: string; ransom?: number };

/** A band in a line: whom it is sworn against, its size and leader, and what came of it. */
function bandWords(ctx: AdminContext, b: { since: number; status: string; ended: number | null; data: BandData & { endWhy?: string } }): string {
  const d = b.data;
  const r = d.revolt;
  return `against ${d.targetName} (${d.creed}${d.worded ? ", in its own words" : ""}), led by ${nameOf(ctx, d.leader)}, ${d.members.length} sworn since day ${b.since}${d.threats ? `, ${d.threats} threats` : ""}${d.ambushes?.length ? `, ${d.ambushes.length} ambushes (${d.ambushes.filter((a) => a.won).length} won, ${d.ambushes.reduce((n, a) => n + a.dead.length, 0)} dead)` : ""}${d.sabotage?.length ? `, ${d.sabotage.length} sabotage (${d.sabotage.at(-1)!.what})` : ""}${d.watched !== undefined ? `; lying low until day ${d.watched}` : ""}${r ? `; rose on day ${r.day}: ${r.outcome} (${r.strength.toFixed(1)} against ${r.force.toFixed(1)}), ${r.dead.length} dead, ${r.captured.length} taken${r.broke ? ", the place broke away" : ""}` : ""}${b.status !== "open" ? `; ${b.status}${b.ended !== null ? ` day ${b.ended}` : ""}${d.endWhy ? ` (${d.endWhy})` : ""}` : ""}`;
}

function runawayWords(ctx: AdminContext, r: { a: string | null; since: number; status: string; data: RunawayData }): string {
  const d = r.data;
  return `${nameOf(ctx, r.a)} ran from ${placeName(ctx, d.from)} on day ${r.since}${d.master ? `, from ${nameOf(ctx, d.master)}` : ""}${d.festival ? " (a festival night)" : ""}${d.bounty ? `; bounty ${d.bounty}` : ""}${d.refuge ? `; making for ${placeName(ctx, d.refuge)}` : ""}${(d as RunawayData & { helped?: number }).helped !== undefined ? "; helped in by the player" : ""}: ${d.end ? `${d.end.how} on day ${d.end.day} (${d.end.why})` : r.status}`;
}

/** The Society card's unrest sections. */
export function unrestCardSections(ctx: AdminContext): AdminSection[] {
  const realm = ctx.world().realm;
  const store = ctx.store;
  if (!realm) return [];
  const out: AdminSection[] = [];
  const day = ctx.world().day;
  // N58: every kingdom's unrest (the news of risings its capital has heard) and the laws its crown has in force.
  const view = unrestView(realm, day).sort((a, b) => b.unrest - a.unrest);
  const st = realm.society?.unrest as UnrestState | undefined;
  out.push({
    title: `Unrest by kingdom (N58): ${view.filter((k) => k.unrest >= 4).length} past the point a crown acts`,
    rows: [
      ...view.map((k): Row => [kingdomName(ctx, k.kingdom), `unrest ${k.unrest}${k.refs.length ? ` from ${k.refs.length} pieces of news` : ""}; ${[k.response && k.response !== "none" ? `answer: ${k.response}` : "", k.curfew === "dusk" ? "curfew from dusk" : "", k.crackdown && k.crackdown !== "none" ? `crackdown ${k.crackdown}` : "", k.tax_relief === "lowered" ? "taxes lowered" : ""].filter(Boolean).join(", ") || "no laws against unrest"}`, `place:${realm.kingdoms[k.kingdom]?.capital ?? ""}`]),
      ...(st?.responses ?? []).slice(-12).reverse().map((r): Row => [`Day ${r.day}: ${kingdomName(ctx, r.kingdom)}`, `${r.response} at unrest ${r.unrest} (${r.why})`]),
      ...Object.entries(st?.nobles ?? {}).map(([k, f]): Row => [`Nobles against ${kingdomName(ctx, k)}`, realm.factions[f]?.name ?? f]),
      // Freed serfs (unrest/freed.ts): the crown's grant, and each place's serfs freed by it.
      ...Object.entries(st?.manumit ?? {}).map(([k, d]): Row => [`${kingdomName(ctx, k)} freed serfs`, `granted day ${d}; ${Object.entries(st?.freed ?? {}).filter(([site]) => realm.settlements[site]?.kingdom === k).reduce((n, [, f]) => n + f.n, 0)} freed so far in ${Object.keys(st?.freed ?? {}).filter((site) => realm.settlements[site]?.kingdom === k).length} places`]),
      // The runaways clause in treaties (unrest/bounty.ts).
      ...realm.treaties.filter((t) => t.clauses?.includes("return_runaways")).map((t): Row => [`Treaty ${t.a.slice(2)}–${t.b.slice(2)}`, `${t.kind} with a clause to return runaways${t.broken ? `; broken by ${t.broken.by} day ${t.broken.day}` : ""}`]),
    ],
  });
  if (store) {
    // N56: bands sworn against an oppressor, open ones first, then the last that rose, were crushed or broke up.
    const bands = store.records.list<BandData & { endWhy?: string }>("band");
    const open = bands.filter((b) => b.status === "open");
    const done = bands.filter((b) => b.status !== "open").slice(-20).reverse();
    out.push({
      title: `Bands and risings (N56): ${open.length} sworn, ${bands.filter((b) => b.data.revolt).length} rose (${bands.filter((b) => b.data.revolt?.outcome === "won").length} won)`,
      rows: [...open, ...done].slice(0, 40).map((b): Row => [placeName(ctx, b.site), bandWords(ctx, b), `place:${b.site}`]),
    });
    // N59: runaways (the running first) and liberation groups with their raids.
    const runs = store.records.list<RunawayData>("runaway");
    const running = runs.filter((r) => r.status === "running");
    out.push({
      title: `Runaways (N59): ${running.length} running, ${runs.filter((r) => r.status === "sheltered").length} sheltered, ${runs.filter((r) => r.status === "caught" || r.status === "returned").length} brought back`,
      rows: [...running, ...runs.filter((r) => r.status !== "running").slice(-20).reverse()].slice(0, 30).map((r): Row => [placeName(ctx, r.data.from), runawayWords(ctx, r), refOf(ctx, r.a)]),
    });
    const libs = store.records.list<LiberationData>("liberation");
    if (libs.length > 0)
      out.push({
        title: `Liberation groups (N59): ${libs.filter((g) => g.status === "open").length} active`,
        rows: libs.flatMap((g): Row[] => [
          [realm.factions[g.data.faction]?.name ?? g.data.faction, `led by ${nameOf(ctx, g.data.leader)}${realm.figures[store.people.get(g.data.leader)?.figure ?? ""]?.talks ? " (talks)" : ""}, ${g.data.members.length} strong, against ${kingdomName(ctx, g.data.against)}; camp near ${placeName(ctx, g.data.camp.near)}; ${g.status}`, refOf(ctx, g.data.leader)],
          ...(g.data.held ? [[`  holds ${placeName(ctx, g.data.held.site)}`, `taken day ${g.data.held.day}, ${g.data.held.freed} freed; ${realm.settlements[g.data.held.site]?.kingdom === null ? "still free of the crown" : "the crown has it again"}`, `place:${g.data.held.site}`] as Row] : []),
          ...g.data.raids.slice(-5).reverse().map((r): Row => [`  raid, day ${r.day}`, `on ${placeName(ctx, r.at)}: ${r.won ? `won, ${r.freed.length} freed` : "beaten off"}`, `place:${r.at}`]),
        ]),
      });
    // N59 (unrest/bounty.ts): bounties on runaways posted on the boards.
    const bounties = store.jobs.list((j) => j.kind === "runaway");
    if (bounties.length > 0) out.push({ title: `Runaway bounties (N59): ${bounties.filter((j) => j.status === "open").length} on the boards`, rows: bounties.slice(-20).reverse().map((j): Row => [placeName(ctx, j.site), `${j.title}: ${j.reward} copper, ${j.status}${j.holder ? ` (held by ${nameOf(ctx, j.holder)})` : ""}`, refOf(ctx, j.target)]) });
    // N47: smuggling runs on the road now.
    const runsNow = store.records.open<SmuggleData>("smuggle");
    if (runsNow.length > 0 || store.records.list("smuggle").length > 0)
      out.push({
        title: `Smuggling runs (N47): ${runsNow.length} on the road`,
        rows: [...runsNow, ...store.records.list<SmuggleData>("smuggle", (x) => x.status !== "on the road").slice(-10).reverse()].slice(0, 25).map((r): Row => [`${placeName(ctx, r.data.from)} → ${placeName(ctx, r.data.to)}`, `${nameOf(ctx, r.a)} for ${realm.factions[r.data.guild]?.name ?? r.data.guild}, ${r.data.cargo} cargo, day ${r.since}${r.status === "on the road" ? `, due day ${r.data.arrives}` : `: ${r.status}`}${r.data.curfew ? " (under curfew)" : ""}`, refOf(ctx, r.a)]),
      });
    // N55: prisoners of war still held.
    const held = store.records.open<PrisonerData>("prisoner");
    if (held.length > 0) out.push({ title: `Prisoners of war (N55): ${held.length} held`, rows: held.slice(0, 30).map((p): Row => [nameOf(ctx, p.a), `${p.data.rank}, taken day ${p.since} at ${placeName(ctx, p.site)} in ${p.data.war} (${p.data.side})${p.data.ransom ? `, ransom ${p.data.ransom} copper` : ""}`, refOf(ctx, p.a)]) });
  }
  // N58: the watch stopping the player under a crackdown or curfew, and the bands that sounded them out (unrest/encounters.ts).
  const pu = peekPlayerUnrest(ctx.world().player);
  if ((pu.stopped?.length ?? 0) > 0 || Object.keys(pu.approached ?? {}).length > 0)
    out.push({
      title: `The watch and the bands meet the player (N58): ${pu.stopped?.length ?? 0} stops, ${Object.keys(pu.approached ?? {}).length} bands asked`,
      rows: [
        ...(pu.stopped ?? []).slice(-8).reverse().map((x): Row => [`Day ${x.day}: stopped in ${placeName(ctx, x.site)}`, `by ${nameOf(ctx, x.guard)} of the watch, fined ${x.fine} (${x.why})`, refOf(ctx, x.guard)]),
        ...Object.entries(pu.approached ?? {}).map(([b, a]): Row => [`Day ${a.day}: asked in ${placeName(ctx, a.site)}`, `${nameOf(ctx, a.by)} of ${b}`, refOf(ctx, a.by)]),
      ],
    });
  // N57: factions the player leads.
  const pf = Object.values((realm.society?.playerFactions ?? {}) as Record<string, PlayerFactionState>);
  if (pf.length > 0)
    out.push({
      title: `The player's factions (N57): ${pf.length}`,
      rows: pf.flatMap((f): Row[] => {
        const members = Object.entries(f.members);
        const loyalty = members.length ? Math.round(members.reduce((a, [, m]) => a + m.loyalty, 0) / members.length) : 0;
        return [
          [realm.factions[f.id]?.name ?? f.id, `${f.kind.replace(/_/g, " ")} seated at ${placeName(ctx, f.seat)}: ${members.length} members, loyalty ${loyalty} on average; ${f.victories} won, ${f.defeats} lost; stores ${f.stores}; purse ${realm.factions[f.id]?.wealth ?? 0}${f.served?.length ? `; fought in ${f.served.length} wars` : ""}${f.guard ? `; ${f.guard.by.length} on guard days ${f.guard.from}–${f.guard.until}${f.guard.fought?.length ? ` (${f.guard.fought.filter((x) => x.won).length} of ${f.guard.fought.length} fights won)` : ""}` : ""}${f.freed ? `; ${f.freed} slaves freed` : ""}${f.owed ? `; owes ${f.owed} in wages${f.unpaidSince !== undefined ? ` since day ${f.unpaidSince}` : ""}` : ""}${f.bounty ? `; ${f.bounty.amount} on its head from ${nameOf(ctx, f.bounty.by)}` : ""}${f.betrayed ? `; betrayed by ${nameOf(ctx, f.betrayed.by)} day ${f.betrayed.day} (${f.betrayed.why})` : ""}`, `place:${f.seat}`],
          ...members.slice(0, 12).map(([id, m]): Row => [`  ${nameOf(ctx, id)}`, `${m.rank}, loyalty ${Math.round(m.loyalty)}, wage ${m.wage}, since day ${m.joined}`, refOf(ctx, id)]),
          ...f.log.slice(-5).reverse().map((l): Row => [`  day ${l.day}`, l.text]),
        ];
      }),
    });
  return out;
}

/** A place's unrest rows (its Society section on the place card). */
export function unrestPlaceRows(ctx: AdminContext, site: string): Row[] {
  const realm = ctx.world().realm;
  const store = ctx.store;
  if (!realm || !store) return [];
  const rows: Row[] = [];
  const day = ctx.world().day;
  const k = realm.settlements[site]?.kingdom;
  if (k && config.society.unrest) {
    const v = unrestView(realm, day).find((x) => x.kingdom === k);
    if (v && (v.unrest > 0 || v.curfew === "dusk" || v.tax_relief === "lowered")) rows.push(["Unrest in the kingdom (N58)", `${v.unrest}${v.curfew === "dusk" ? "; curfew from dusk" : ""}${v.crackdown && v.crackdown !== "none" ? `; crackdown ${v.crackdown}` : ""}${v.tax_relief === "lowered" ? "; taxes lowered" : ""}`]);
  }
  for (const b of store.records.listAt<BandData & { endWhy?: string }>("band", site, (x) => x.status === "open" || day - (x.ended ?? x.since) < config.daysPerYear).slice(-6)) rows.push([`Band (N56)`, bandWords(ctx, b), refOf(ctx, b.data.leader)]);
  for (const r of store.records.list<RunawayData>("runaway", (x) => x.data.from === site || x.data.refuge === site).slice(-8).reverse()) rows.push([r.data.from === site ? "Ran from here (N59)" : "Ran here (N59)", runawayWords(ctx, r), refOf(ctx, r.a)]);
  for (const g of store.records.list<LiberationData>("liberation", (x) => x.status === "open" && (x.data.camp.near === site || x.data.raids.some((r) => r.at === site)))) rows.push(["Liberators (N59)", `${realm.factions[g.data.faction]?.name ?? g.data.faction}, ${g.data.members.length} strong${g.data.camp.near === site ? ", camped near here" : `, raided here ${g.data.raids.filter((r) => r.at === site).length} times`}`, refOf(ctx, g.data.leader)]);
  for (const r of store.records.open<SmuggleData>("smuggle", (x) => x.data.from === site || x.data.to === site)) rows.push(["Smuggling (N47)", `${nameOf(ctx, r.a)}, ${placeName(ctx, r.data.from)} to ${placeName(ctx, r.data.to)}, ${r.data.cargo} cargo, due day ${r.data.arrives}`, refOf(ctx, r.a)]);
  for (const p of store.records.openAt<PrisonerData>("prisoner", site).slice(0, 8)) rows.push(["Taken prisoner here (N55)", `${nameOf(ctx, p.a)}, ${p.data.rank} in ${p.data.war}, day ${p.since}`, refOf(ctx, p.a)]);
  return rows;
}

/** A person's unrest rows (their Society section on the person card). */
export function unrestPersonRows(ctx: AdminContext, row: PersonRow): Row[] {
  const store = ctx.store;
  const realm = ctx.world().realm;
  if (!store || !realm) return [];
  const rows: Row[] = [];
  for (const b of store.records.listAt<BandData & { endWhy?: string }>("band", row.site, (x) => x.data.members.includes(row.id) || x.data.target === row.id)) {
    const j = b.data.joined[row.id];
    rows.push([b.data.target === row.id ? "A band against them (N56)" : b.data.leader === row.id ? "Leads a band (N56)" : "Sworn to a band (N56)", `${bandWords(ctx, b)}${j ? `; joined day ${j.day} via ${j.via} (${j.parts.map(([k, v]) => `${k} ${v.toFixed(2)}`).join(", ")})` : ""}`]);
  }
  for (const r of store.records.list<RunawayData>("runaway", (x) => x.a === row.id || x.data.master === row.id)) rows.push([r.a === row.id ? "Ran (N59)" : "A slave of theirs ran (N59)", `${runawayWords(ctx, r)}; why: ${r.data.parts.map(([k, v]) => `${k} ${v.toFixed(2)}`).join(", ")}`, r.a === row.id ? undefined : refOf(ctx, r.a)]);
  for (const g of store.records.list<LiberationData>("liberation", (x) => x.data.members.includes(row.id))) rows.push([g.data.leader === row.id ? "Leads liberators (N59)" : "Rides with liberators (N59)", `${realm.factions[g.data.faction]?.name ?? g.data.faction}, against ${kingdomName(ctx, g.data.against)} (${g.status})`]);
  for (const p of store.records.list<PrisonerData>("prisoner", (x) => x.a === row.id)) rows.push(["Prisoner of war (N55)", `${p.data.rank} in ${p.data.war}, taken day ${p.since} at ${placeName(ctx, p.site)}: ${p.status}`]);
  for (const s of store.records.list<SmuggleData>("smuggle", (x) => x.a === row.id).slice(-3)) rows.push(["Smuggled (N47)", `${placeName(ctx, s.data.from)} to ${placeName(ctx, s.data.to)}, day ${s.since}: ${s.status}`]);
  return rows;
}
