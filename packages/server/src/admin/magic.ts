import type { AdminSection } from "@garden-of-eden/shared";
import { bestRank, mageGuildAt, mageRank, peekTrials } from "../game/magic/guild.js";
import { giftOf, peekMagic, schoolById, schools, spellById } from "../game/magic/model.js";
import { peekCovens, peekRogues } from "../game/magic/rogue.js";
import { outbreakAt } from "../game/epidemic/model.js";
import { memberCount } from "../game/office/members.js";
import { policyAt } from "../game/realm/policy.js";
import type { PersonRow } from "../store/peopleStore.js";
import type { AdminContext } from "./context.js";

/**
 * The rest of N51 on the admin page: mages' guilds (members, charter, coin, trials), mages hired (by crowns for their wars, by places to
 * tend their sick), the other peoples' own magic, rogue mages and their covens, and the spells townsfolk chose to cast (N38 `cast`).
 * Read-only, like the rest of `admin/`.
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

/** The Society card's N51 sections: guilds, trials, hires, peoples' magic. */
export function magicCardSections(ctx: AdminContext): AdminSection[] {
  const realm = ctx.world().realm;
  if (!realm) return [];
  const day = ctx.world().day;
  const out: AdminSection[] = [];
  const guilds = Object.values(realm.factions).filter((f) => f.trade === "mages").sort((a, b) => a.id.localeCompare(b.id));
  out.push({
    title: `Mages' guilds (N51: ${guilds.filter((g) => g.dissolved === undefined).length})`,
    rows:
      guilds.length > 0
        ? guilds.map((g): Row => {
            const rows = g.seat && ctx.store ? (ctx.store.people.loadSite(g.seat, "full") as PersonRow[]).filter((r) => r.death === null && r.faction === g.id) : [];
            const ranks = rows.reduce<Record<string, number>>((a, r) => ((a[mageRank(Math.max(1, bestRank(giftOf(r))))] = (a[mageRank(Math.max(1, bestRank(giftOf(r))))] ?? 0) + 1), a), {});
            const player = (ctx.world().player.society?.magic as { guild?: string } | undefined)?.guild === g.id;
            return [g.name, `${g.seat ? placeName(ctx, g.seat) : "nowhere"}${g.dissolved !== undefined ? `, gone day ${g.dissolved}` : ""}; ${memberCount(realm, g)} members (${Object.entries(ranks).map(([k, n]) => `${n} ${k}`).join(", ") || "no townsfolk yet"})${g.charter ? `, gathering its charter (${g.charter.need} needed by day ${g.charter.until})` : ""}; master ${nameOf(ctx, g.leader)}; coin ${g.wealth}${player ? "; the player is of it" : ""}`, g.seat ? `place:${g.seat}` : undefined];
          })
        : [["None yet", "a city or capital of people with a gifted figure or townsperson founds one (checked every 6 days)"]],
  });
  const trials = peekTrials(realm).slice(-15).reverse();
  out.push({ title: `Guild trials (N51: last ${trials.length})`, rows: trials.length > 0 ? trials.map((t): Row => [`Day ${t.day}`, `${t.name} ${t.passed ? "passed" : "failed"} ${realm.factions[t.guild]?.name ?? t.guild}'s trial in ${schoolById(t.school)?.words ?? t.school}${t.passed ? `: now a ${mageRank(t.rank)}` : ""}`, refOf(ctx, t.row)]) : [["None yet", "each member tries once a year for the next rank in their best school"]] });
  const hired = (peekMagic(realm)?.hired ?? []).slice(-15).reverse();
  out.push({ title: `Mages hired for war (N51: ${hired.filter((h) => h.until >= day).length} serving)`, rows: hired.length > 0 ? hired.map((h): Row => [realm.kingdoms[h.party.slice(2)]?.name ?? h.party, `${h.names.join(" and ")} of ${realm.factions[h.guild]?.name ?? h.guild}, ${h.wage} copper, day ${h.day} to ${h.until}${h.until < day ? " (done)" : ""}`, refOf(ctx, h.rows[0])]) : [["None yet", "a crown at war with a chartered guild in its land and the coin hires two a season"]] });
  const own = schools().filter((s) => s.people);
  const mages = Object.entries(peekMagic(realm)?.mages ?? {});
  out.push({
    title: "Peoples' own magic (N51)",
    rows: own.map((s): Row => {
      const who = mages.filter(([, m]) => (m.schools[s.id] ?? 0) > 0);
      return [s.words, `of the ${s.people}s; ${who.length} known mages of it${who.length > 0 ? ` (${who.slice(0, 4).map(([id, m]) => `${nameOf(ctx, id)}, ${m.role}`).join("; ")})` : ""}; taught by their wise ones, to friends of their people`, who[0] ? refOf(ctx, who[0][0]) : undefined];
    }),
  });
  const rogues = Object.entries(peekRogues(realm)).sort(([, a], [, b]) => b.since - a.since);
  out.push({
    title: `Rogue mages (N51: ${rogues.filter(([, r]) => !r.ended).length} at large)`,
    rows:
      rogues.length > 0
        ? rogues.slice(0, 15).map(([id, r]): Row => [r.name, `${schoolById(r.school)?.words ?? r.school} in ${placeName(ctx, r.site)}, since day ${r.since} (${r.how === "book" ? "a forbidden book" : "the art took them"})${r.known !== undefined ? `; known since day ${r.known}` : "; hidden"}${r.ended ? `; ${r.ended.how}, day ${r.ended.day}` : ""}`, refOf(ctx, id)])
        : [["None yet", "a gifted, none too honest townsperson where a thieves' guild sells books or a cursed ruin lies near may read one (a season's chance)"]],
  });
  const covens = peekCovens(realm).slice().reverse();
  out.push({
    title: `Covens (N51 cults: ${covens.filter((c) => !c.ended).length} gathered)`,
    rows:
      covens.length > 0
        ? covens.slice(0, 15).map((c): Row => [c.name, `${schoolById(c.school)?.words ?? c.school} in ${placeName(ctx, c.site)}, led by ${c.leaderName}; ${c.members.length} sworn; ${c.rites} rites since day ${c.founded}${c.found !== undefined ? `; seen at its rite day ${c.found}` : ""}${c.ended ? `; ${c.ended.how}, day ${c.ended.day}` : ""}`, refOf(ctx, c.leader)])
        : [["None yet", "a rogue who knows their art to rank 2 gathers the restless and faithless round it (one coven a crown)"]],
  });
  const casts = (peekMagic(realm)?.casts ?? []).slice().reverse();
  out.push({
    title: `Spells cast by choice (N38 cast: last ${casts.length})`,
    rows: casts.length > 0 ? casts.map((c): Row => [`Day ${c.day}`, `${c.name} cast ${spellById(c.spell)?.name ?? c.spell}${c.target ? ` on ${nameOf(ctx, c.target)}` : ""} in ${placeName(ctx, c.site)}${c.ok ? "" : " (it went wrong)"}${c.seen ? "; seen, and a sorcery case" : ""}`, refOf(ctx, c.who)]) : [["None yet", "a townsperson who knows a spell weighs tending the sick, cursing a rival or warding a door among their day's choices"]],
  });
  return out;
}

/** A place card's N51 rows: its mages' guild, the healer it hired, its wise one's own magic. */
export function magicPlaceRows(ctx: AdminContext, site: string): Row[] {
  const realm = ctx.world().realm;
  const store = ctx.store;
  if (!realm || !store) return [];
  const rows: Row[] = [];
  const g = mageGuildAt(realm, site);
  if (g) {
    const members = (store.people.loadSite(site, "full") as PersonRow[]).filter((r) => r.death === null && r.faction === g.id);
    rows.push(["Mages' guild (N51)", `${g.name}${g.seat === site ? " (its hall)" : ""}: ${members.length} townsfolk sworn${members.length > 0 ? ` (${members.slice(0, 5).map((r) => `${r.name}, ${mageRank(Math.max(1, bestRank(giftOf(r))))}`).join("; ")})` : ""}`, g.seat ? `place:${g.seat}` : undefined]);
  }
  const o = outbreakAt(realm, site);
  if (o?.nursed && o.nursed.by !== "player") rows.push(["Healer hired (N51)", `${nameOf(ctx, o.nursed.by)} tends the sick until day ${o.nursed.until}`, refOf(ctx, o.nursed.by)]);
  const wise = (store.people.loadSite(site, "full") as PersonRow[]).find((r) => r.death === null && giftOf(r)?.role === "hedge");
  const s = realm.settlements[site];
  if (wise && s?.species && s.species !== "human") {
    const own = Object.keys(giftOf(wise)!.schools).map((sc) => schoolById(sc)).find((sc) => sc?.people);
    if (own) rows.push(["Wise one (N51)", `${wise.name} knows ${own.words} (the law here: ${policyAt(realm, site, `magic:${own.policy}`, ctx.world().day)})`, refOf(ctx, wise.id)]);
  }
  const rogue = Object.entries(peekRogues(realm)).filter(([, r]) => r.site === site && !r.ended);
  if (rogue.length > 0) rows.push(["Rogue mages (N51)", rogue.map(([, r]) => `${r.name}, ${schoolById(r.school)?.words ?? r.school}${r.known !== undefined ? " (known)" : " (hidden)"}`).join("; "), refOf(ctx, rogue[0]![0])]);
  const coven = peekCovens(realm).find((c) => c.site === site && !c.ended);
  if (coven) rows.push(["Coven (N51)", `${coven.name}: ${coven.members.length} sworn to ${coven.leaderName}'s ${schoolById(coven.school)?.words ?? coven.school}${coven.found !== undefined ? ", found out" : ", in secret"}`, refOf(ctx, coven.leader)]);
  return rows;
}
