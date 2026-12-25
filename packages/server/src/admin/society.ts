import { CALL_KIND, type CallData } from "../game/pleas/calls.js";
import { boardJobsCardSections } from "./boardjobs.js";
import { belongingShare } from "../game/society/belonging.js";
import { PLEA_KIND, type PleaData } from "../game/pleas/model.js";
import { pastsCardSections } from "./pasts.js";
import { holyDay, lawsAgainstFaith } from "../game/faith/life.js";
import type { AdminCard, AdminSection } from "@garden-of-eden/shared";
import { customsAt } from "../game/culture/day.js";
import { peekCrown } from "../game/faith/crown.js";
import { beliefOf, faithFactions, faithOfPlace, isGreatChurch, peekFaith, tenetById } from "../game/faith/model.js";
import { lawLines, type LawLine } from "../game/realm/laws.js";
import { standingTies } from "../game/realm/ties.js";
import { aimedWars, marriageBetween } from "../game/realm/crowns.js";
import { churchOf, churchPower, churchPowerParts, peekSample, pietyWords } from "../game/faith/power.js";
import { pietyOf } from "../game/faith/piety.js";
import { directorCardSections } from "./director.js";
import { wildsSections, wildTrackedRows } from "./wilds.js";
import { livenessPersonRows, livenessPlaceRows, livenessSections } from "./liveness.js";
import { lifecoursePersonRows, lifecoursePlaceRows, lifecourseSections } from "./lifecourse.js";
import { estatesPersonRows, estatesPlaceRows, estatesSections } from "./estates.js";
import { mindPersonRows, mindPlaceRows, mindSections } from "./mind.js";
import { devotionPlaceRows, devotionSections } from "./devotion.js";
import { justicePlaceRows, justiceSections } from "./justice.js";
import { statecraftPlaceRows, statecraftSections } from "./statecraft.js";
import { husbandryPlaceRows, husbandrySections } from "./husbandry.js";
import { needsPlaceRows, needsSections } from "./needs.js";
import { armsSections } from "./arms.js";
import { learningPlaceRows, learningSections } from "./learning.js";
import { commonsPlaceRows, commonsSections } from "./commons.js";
import { worksSections } from "./works.js";
import { buildSections } from "./build.js";
import { tradePlaceRows, tradeSections } from "./trade.js";
import type { DisputeData } from "../game/kin/disputes.js";
import type { FeudData } from "../game/kin/feuds.js";
import { crimes } from "../game/law/sentence.js";
import type { CaseData } from "../game/law/trial.js";
import { giftOf, peekMagic, schoolById } from "../game/magic/model.js";
import { bestRank, mageRank } from "../game/magic/guild.js";
import { peoplesOf } from "../game/peoples/generate.js";
import { LIVING_PEOPLES, policyOf } from "../game/realm/policy.js";
import { peoplesNotBeasts } from "../world/species.js";
import { titled } from "../game/realm/figures.js";
import { peekCourt } from "../game/secrets/court.js";
import type { SecretData } from "../game/secrets/model.js";
import { BROKEN_DAYS, denOf, guildAt } from "../game/thieves/guilds.js";
import { ENCHANT_WORDS, peekEnchanted } from "../game/magic/enchant.js";
import { LEY_BOOST, magicPlacesNear, magicPlacesOf } from "../game/magic/places.js";
import { surnameOf } from "../game/people/step.js";
import { peekArmies, rollOfTheFallen, type SoldierData } from "../game/war/armies.js";
import { campOfArmy } from "../game/war/campaign.js";
import { orderWords } from "../game/war/commands.js";
import type { PensionData } from "../game/war/pay.js";
import type { PrisonerData } from "../game/war/aftermath.js";
import type { PersonRow } from "../store/peopleStore.js";
import type { AdminContext } from "./context.js";
import { peekEcology } from "../game/ecology/model.js";
import { diseaseOf, peekEpidemics } from "../game/epidemic/model.js";
import { peekDisasters } from "../game/disaster/model.js";
import { FIND_WORDS, peekExplore } from "../game/explore/model.js";
import { distinctness } from "../game/kingdoms/culture.js";
import { BIRTH_WORDS, OFFER_DAYS, peekKingdoms } from "../game/kingdoms/model.js";
import { breakawayPush } from "../game/explore/day.js";
import { regionWords } from "../game/ecology/step.js";
import { unrestCardSections, unrestPersonRows, unrestPlaceRows } from "./unrest.js";
import { realmLifeRows } from "./lives.js";
import { trackedRows } from "./tracked.js";
import { careOf, careWords, FILTHY, SQUALID } from "../game/upkeep/model.js";
import { playerWorldCardSections, playerWorldPlaceRows } from "./playerWorld.js";
import { magicCardSections, magicPlaceRows } from "./magic.js";
import type { Kingdom } from "../game/realm/types.js";
import { sitting } from "../game/rule/council.js";
import { claimsOn, headOf, peekRuleState, ruleOf } from "../game/rule/model.js";
import { bar, peekPressure, PRESSURE_KEYS, PRESSURE_WORDS } from "../game/rule/pressure.js";
import { FORM_WORDS, franchiseWords, HOW_WORDS } from "../game/rule/words.js";

/**
 * Stages 4–5 on the admin page (N70): what a person is in society (kin disputes and feuds, secrets known and held, faith, gift, a
 * soldier's record, cases), what a place is (its den, its court, its faith and culture, residents of other peoples, its levy), and the
 * Society card (`society`): every open feud, case and plot, omens and readings, armies with their levies, and each war's roll of the
 * fallen by battle. Read-only: only peek helpers (nothing here may fill in a missing field).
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
const crimeWords = (c: string) => crimes()[c]?.words ?? c;
const famName = (fam: string) => surnameOf(fam.split(":").slice(1).join(":") || fam) || fam;

/** A person's place in society (the person card). */
export function personSocietySections(ctx: AdminContext, row: PersonRow): AdminSection[] {
  const store = ctx.store;
  const realm = ctx.world().realm;
  if (!store || !realm) return [{ title: "Society", unavailable: "no database" }];
  const rows: Row[] = [];
  const fam = `${row.site}:${surnameOf(row.name)}`;
  for (const f of store.records.list<FeudData>("feud", (x) => x.data.names.includes(fam))) {
    const other = f.data.names.find((n) => n !== fam) ?? "";
    rows.push(["Feud", `with the ${famName(other)} family over ${f.data.cause} (since day ${f.since}, ${f.data.flares} flare-ups)${f.ended !== null ? `, ended day ${f.ended}${f.data.settledBy ? ` by ${f.data.settledBy}` : ""}` : ""}`]);
  }
  for (const d of store.records.list<DisputeData>("dispute", (x) => x.data.claimants.includes(row.id) || x.data.of === row.id)) rows.push(["Dispute", `over ${d.data.ofName}'s ${d.data.part.replace(/^shop:/, "shop (")}${d.data.part.startsWith("shop:") ? ")" : ""}: ${d.data.claimants.map((c) => nameOf(ctx, c)).join(" against ")}; the law gives it to ${nameOf(ctx, d.data.lawful)} (${d.status})`]);
  for (const s of store.records.list<SecretData>("secret", (x) => x.data.about === row.id || (x.data.others ?? []).includes(row.id))) rows.push(["Hides", `${s.data.text} (weight ${s.data.weight}${s.data.exposed ? `, exposed day ${s.data.exposed.day}` : ""}; ${store.knowledge.holders(`s:${s.id}`).length} know)`]);
  const known = store.knowledge.rowsOf(row.id).filter((k) => k.ref.startsWith("s:"));
  for (const k of known.slice(0, 8)) {
    const s = store.records.get<SecretData>(k.ref.slice(2));
    if (s && s.data.about !== row.id) rows.push(["Knows", `${s.data.text} (${k.source === "saw" ? "saw it" : `from ${nameOf(ctx, k.source)}`})`, refOf(ctx, s.data.about)]);
  }
  const b = beliefOf(row);
  if (b) rows.push(["Faith", `${realm.factions[b.faith]?.name ?? b.faith}, devotion ${Math.round(b.devotion * 100)}%`]);
  const g = giftOf(row);
  if (g && g.gift > 0) rows.push(["Gift", `${["none", "faint", "real", "strong", "great"][g.gift] ?? g.gift}${g.role ? `, ${g.role === "hedge" ? (realm.settlements[row.site]?.species && realm.settlements[row.site]?.species !== "human" ? "their people's wise one" : "a hedge witch") : g.role === "guild" ? `a ${mageRank(Math.max(1, bestRank(g)))} of ${realm.factions[row.faction ?? ""]?.name ?? "a mages' guild"}` : `a ${g.role} mage`}` : ""}${Object.keys(g.schools).length ? `; ${Object.entries(g.schools).map(([sc, r]) => `${schoolById(sc)?.words ?? sc} ${r}`).join(", ")}` : ""}${g.shown === undefined ? " (never shown)" : ""}${g.hidden ? " (hidden)" : ""}${g.corruption ? `, corruption ${Math.round(g.corruption * 100)}%` : ""}`]);
  for (const s of store.records.list<SoldierData>("soldier", (x) => x.a === row.id)) rows.push(["Soldier", `${s.data.rank} of ${s.data.army.split(":").at(-1) ? (realm.kingdoms[s.data.army.split(":").at(-1)!]?.name ?? s.data.army) : s.data.army}'s army (${s.data.how}, day ${s.data.joined}), ${s.data.battles} battles: ${s.data.status}${s.data.wage ? `; wage ${s.data.wage} a day, ${s.data.paid ?? 0} sent home${s.data.owed ? `, ${s.data.owed} owed` : ""}` : ""}${s.data.loot ? `; ${s.data.loot} in loot` : ""}`]);
  for (const c of store.records.list<CaseData>("case", (x) => x.data.accused === row.id || x.data.accuser === row.id)) rows.push([c.data.accused === row.id ? "Accused" : "Accuser", `${crimeWords(c.data.crime)} at ${realm.settlements[c.site ?? ""]?.name ?? c.site} (day ${c.since}): ${c.status}${c.data.record ? `. ${c.data.record}` : ""}`]);
  for (const j of store.records.list<{ until: number; why: string }>("jail", (x) => x.a === row.id)) rows.push(["Jailed", `for ${j.data.why}, day ${j.since} to ${j.data.until} (${j.status})`]);
  rows.push(...unrestPersonRows(ctx, row));
  rows.push(...livenessPersonRows(ctx, row));
  rows.push(...lifecoursePersonRows(ctx, row));
  rows.push(...estatesPersonRows(ctx, row));
  rows.push(...mindPersonRows(ctx, row));
  return [{ title: "Society (N45–N59)", rows: rows.length > 0 ? rows : [["Nothing", "no feud, dispute, secret, faith, gift, soldiering, case, band or flight on record"]] }];
}

/** A place in society (the place card). */
export function placeSocietySections(ctx: AdminContext, site: string): AdminSection[] {
  const store = ctx.store;
  const realm = ctx.world().realm;
  if (!store || !realm) return [{ title: "Society", unavailable: "no database" }];
  const day = ctx.world().day;
  const rows: Row[] = [];
  const cu = customsAt(realm, site);
  if (cu.culture) rows.push(["Culture", `${cu.culture.name} (tongue ${cu.culture.tongue.id}): customs ${cu.customs.join(", ").replace(/_/g, " ")}; taboos ${cu.taboos.join(", ").replace(/_/g, " ")}`]);
  const f = faithOfPlace(realm, site);
  if (f) rows.push(["Faith", `${realm.factions[f]?.name ?? f}${peekFaith(realm)?.faiths[f] ? `, of ${peekFaith(realm)!.faiths[f]!.deity}` : ""}`]);
  const g = guildAt(realm, site);
  const den = denOf(store, site);
  if (den) rows.push(["Den", `${g?.name ?? den.data.guild}: ${Object.keys(den.data.ranks).length} members, stash ${den.data.stash}, coin ${den.data.coin}, heat ${Math.round(den.data.heat * 100)}%, ${den.data.thefts} thefts, ${den.data.fenced} fenced, ${den.data.arrests} arrests${den.ended !== null ? ` (gone, day ${den.ended})` : ""}${(den.data.found ?? []).includes("player") ? "; the player knows it" : ""}`]);
  const broken = (realm.society?.brokenDens as Record<string, number> | undefined)?.[site];
  if (broken !== undefined) rows.push(["Den broken (N47)", `by the player on day ${broken}; no guild here before day ${broken + BROKEN_DAYS()}`]);
  // N51 magical places: ley stones and cursed ruins near the place, and what they do to magic here.
  for (const m of magicPlacesNear(realm, site)) rows.push([m.kind === "ley" ? "Ley stones (N51)" : "Cursed ruin (N51)", `${m.id}: ${m.kind === "ley" ? `every school ${Math.round(LEY_BOOST() * 100)}% stronger near` : "necromancy, blood and illusion stronger, healing and growth weaker"}`]);
  for (const c of store.records.list<CaseData>("case", (x) => x.site === site).slice(-15).reverse()) rows.push(["Case", `${nameOf(ctx, c.data.accused)} for ${crimeWords(c.data.crime)}${c.data.false ? " (made up)" : ""}${(c.data as { planted?: boolean }).planted ? " (framed)" : ""}, day ${c.since}: ${c.status}`, refOf(ctx, c.data.accused)]);
  for (const j of store.records.open<{ until: number; why: string }>("jail", (x) => x.site === site && x.data.until > day)) rows.push(["In the cell", `${nameOf(ctx, j.a)} for ${j.data.why}, until day ${j.data.until}`, refOf(ctx, j.a)]);
  const residents = (peoplesOf(realm)?.residents ?? []).filter((x) => x.site === site);
  for (const r of residents.slice(0, 12)) rows.push(["Of another people", `${nameOf(ctx, r.id)}, ${r.species}${r.clever ? "" : " (doesn't talk)"}, since day ${r.day}`, refOf(ctx, r.id)]);
  for (const a of peekArmies(realm).filter((x) => (x.levy[site] ?? 0) > 0)) rows.push(["Levy", `${a.id}: owes ${a.levy[site]}, sent ${a.raised[site] ?? 0} (${a.status})`]);
  const land = peekEcology(realm)?.regions[site];
  if (land) {
    rows.push(["Land (N60)", regionWords(land)]);
    rows.push(["Taken this season", Object.entries(land.draws).map(([k, v]) => `${k} ${Math.round(v)}`).join(", ") || "nothing"]);
    if (land.hungryAttacks) rows.push(["Hungry packs", `${land.hungryAttacks} attacks with the deer short`]);
  }
  for (const o of (peekEpidemics(realm)?.outbreaks ?? []).filter((x) => x.site === site).slice(-6)) rows.push(["Outbreak (N61)", `${diseaseOf(o.disease).name} since day ${o.since}${o.ended !== undefined ? `, over day ${o.ended}` : ""}: ${Math.round((o.share ?? 0) * 1000) / 10}% sick now, peak ${Math.round((o.peak ?? 0) * 1000) / 10}%, ${Math.round(o.dead)} dead; came by ${o.via ?? "?"}${o.quarantine !== undefined ? `; gates shut day ${o.quarantine}` : ""}${o.blamed ? `; blamed ${realm.factions[o.blamed]?.name ?? o.blamed}` : ""}${o.nursed ? `; nursed by the player to day ${o.nursed.until}${o.nursed.herbs ? " with herbs" : ""}, ${Math.round(o.saved ?? 0)} lives saved` : ""}${o.playerCaught !== undefined ? `; the player caught it here day ${o.playerCaught}` : ""}`]);
  const sf = realm.settlements[site]?.founded;
  if (sf) rows.push(["Founded (N63)", `day ${sf.day} from ${realm.settlements[sf.from]?.name ?? sf.from}, ${sf.how}`]);
  const here = realm.settlements[site];
  const push = here ? breakawayPush(realm, here, realm.day) : null;
  if (push) rows.push(["Might break away (N63)", `${push.words.join("; ")} (weight ${push.weight.toFixed(1)} at each weighing)`]);
  const broke = (peekExplore(realm)?.breakaways ?? []).find((b) => b.site === site);
  if (broke) rows.push(["Broke away (N63)", `day ${broke.day} from ${realm.settlements[broke.from]?.name ?? broke.from}, led by ${nameOf(ctx, broke.head)}: ${broke.why}`, refOf(ctx, broke.head)]);
  const offer = peekKingdoms(realm)?.offers?.[site];
  if (offer) rows.push(["Crown offered (N64)", `to the player's band ${realm.factions[offer.faction]?.name ?? offer.faction}, day ${offer.day}${offer.declined !== undefined ? `; refused day ${offer.declined}` : ""}`]);
  for (const d of (peekDisasters(realm)?.list ?? []).filter((x) => x.site === site).slice(-6)) rows.push([`Disaster (N62): ${d.kind}`, `day ${d.day}, ${d.cause}${d.burned ? `: ${d.burned.length} buildings burned (${d.houses} homes)` : ""}${d.dead ? `, ${d.dead} dead` : ""}${d.arson ? `; arson by ${d.arson.by === "player" ? "the player" : d.arson.name}` : ""}${d.roads ? `; roads shut to day ${d.ended}: ${d.roads.join(", ")}` : ""}${d.trapped || d.trappedCount !== undefined ? `; trapped ${d.trapped?.length ?? "?"}, rescued ${d.rescued?.length ?? 0}, lost ${d.lost?.length ?? 0}` : ""}${d.moved && d.moved.length > 0 ? `; ${d.moved.reduce((n, m) => n + m.ids.length, 0)} burned out went to ${d.moved.map((m) => `${realm.settlements[m.to]?.name ?? m.to}${m.kin ? " (kin)" : ""}`).join(", ")}` : ""}${d.relief ? ("coin" in d.relief ? `; relief from ${realm.settlements[d.relief.from]?.name ?? d.relief.from}` : `; no help from ${realm.settlements[d.relief.from]?.name ?? d.relief.from}`) : ""}`]);
  const ore = peekEcology(realm)?.deposits[site];
  if (ore) rows.push(["Mine's ore", `${ore.ore} of ${ore.start} left${ore.prospecting !== undefined ? `; prospectors out since day ${ore.prospecting}` : ""}${ore.closed !== undefined ? `; worked out on day ${ore.closed}` : ""}${ore.movedOn ? `; miners moved on: ${ore.movedOn.elsewhere} to another mine, ${ore.movedOn.here} to other work` : ""}`]);
  rows.push(...unrestPlaceRows(ctx, site));
  rows.push(...magicPlaceRows(ctx, site));
  // Stage 7: songs sung here, a name from a legend, how it sees the player, what the player knows of it (N65–N68).
  rows.push(...playerWorldPlaceRows(ctx, site));
  rows.push(...livenessPlaceRows(ctx, site));
  rows.push(...tradePlaceRows(ctx, site));
  rows.push(...lifecoursePlaceRows(ctx, site));
  rows.push(...estatesPlaceRows(ctx, site));
  rows.push(...mindPlaceRows(ctx, site));
  rows.push(...devotionPlaceRows(ctx, site));
  rows.push(...justicePlaceRows(ctx, site));
  rows.push(...statecraftPlaceRows(ctx, site));
  rows.push(...husbandryPlaceRows(ctx, site));
  rows.push(...needsPlaceRows(ctx, site));
  rows.push(...learningPlaceRows(ctx, site));
  rows.push(...commonsPlaceRows(ctx, site));
  return [{ title: "Society (N45–N68)", rows: rows.length > 0 ? rows : [["Nothing", "no culture, faith, den, case, resident, levy, unrest or change to the land on record"]] }];
}

/** The Society card: the realm's open feuds, cases and plots, omens and readings, armies and their levies, and each war's dead by battle. */
export function societyCard(ctx: AdminContext): AdminCard | null {
  const store = ctx.store;
  const realm = ctx.world().realm;
  if (!realm) return null;
  const day = ctx.world().day;
  const placeName = (id: string | null | undefined) => realm.settlements[id ?? ""]?.name ?? id ?? "?";
  const sections: AdminSection[] = [];
  if (store) {
    const feuds = store.records.open<FeudData>("feud");
    sections.push({ title: `Open feuds (${feuds.length})`, rows: feuds.slice(0, 40).map((f): Row => [placeName(f.site), `the ${famName(f.data.names[0])} against the ${famName(f.data.names[1])}, over ${f.data.cause}, since day ${f.since} (${f.data.flares} flare-ups)`, f.site ? `place:${f.site}` : undefined]) });
    const disputes = store.records.open<DisputeData>("dispute");
    sections.push({ title: `Open disputes (${disputes.length})`, rows: disputes.slice(0, 30).map((d): Row => [placeName(d.site), `${d.data.ofName}'s ${d.data.part}: ${d.data.claimants.map((c) => nameOf(ctx, c)).join(" against ")}`]) });
    const cases = store.records.open<CaseData>("case");
    sections.push({ title: `Open cases (${cases.length})`, rows: cases.slice(0, 40).map((c): Row => [placeName(c.site), `${nameOf(ctx, c.data.accused)} for ${crimeWords(c.data.crime)}${c.data.false ? " (made up)" : ""}${(c.data as { planted?: boolean }).planted ? " (framed)" : ""}, opened day ${c.since}${c.data.witnesses?.length ? `; witnesses ${c.data.witnesses.map((w) => nameOf(ctx, w)).join(", ")}` : ""}`, refOf(ctx, c.data.accused)]) });
    const recent = store.records.list<CaseData>("case", (c) => c.ended !== null && c.ended >= day - 12);
    sections.push({ title: `Verdicts lately (${recent.length})`, rows: recent.slice(-20).reverse().map((c): Row => [`Day ${c.ended}`, c.data.record ?? `${nameOf(ctx, c.data.accused)}: ${c.status}`, refOf(ctx, c.data.accused)]) });
    const secrets = store.records.open<SecretData>("secret", (s) => !s.data.exposed);
    const demands = store.records.open("demand");
    sections.push({ title: "Secrets and blackmail", rows: [["Kept", String(secrets.length)], ["Demands open", String(demands.length)], ...demands.slice(0, 10).map((d): Row => ["Demand", `${nameOf(ctx, d.a)} of ${nameOf(ctx, d.b)}: ${(d.data as { amount?: number }).amount ?? "?"} copper (${d.status})`, refOf(ctx, d.b)])] });
    const fabs = store.records.list<{ subjectName: string; claim: string; by: string; investigated?: { found?: string; hops: number } }>("fabrication");
    sections.push({ title: `Rumours planted (${fabs.length})`, rows: fabs.slice(-20).reverse().map((f): Row => [placeName(f.site), `that ${f.data.subjectName} ${f.data.claim}, by ${nameOf(ctx, f.data.by)} (${f.status}${f.data.investigated ? `; investigated, ${f.data.investigated.found ? `traced to ${nameOf(ctx, f.data.investigated.found)}` : "not traced"} in ${f.data.investigated.hops} hops` : ""}; ${store.knowledge.holders(`r:${f.id}`).length} have heard it)`]) });
  }
  const eco = peekEcology(realm);
  if (eco) {
    const regions = Object.values(eco.regions).sort((x, y) => x.stock.deer / Math.max(1, x.cap.deer) - y.stock.deer / Math.max(1, y.cap.deer));
    sections.push({
      title: `Nature (N60): ${regions.length} lands, emptiest first`,
      rows: [
        ...eco.series.slice(-8).map((p): Row => [`Day ${p.day}`, `deer ${p.deer}, small game ${p.small_game}, boar ${p.boar ?? 0}, wolves ${p.wolves}, bears ${p.bears}, foxes ${p.foxes ?? 0}, fish ${p.fish}, timber ${p.timber}, herbs ${p.herbs}`]),
        ...regions.slice(0, 25).map((r): Row => [placeName(r.site), regionWords(r), `place:${r.site}`]),
        ...Object.values(eco.wild ?? {}).sort((x, y) => (x.site < y.site ? -1 : 1)).slice(0, 15).map((r): Row => [`Wild land ${r.wild?.terrain ?? ""} (${r.site.slice(5)})`, `${regionWords(r)}${r.draws["player"] ? `; the player took ${Math.round(r.draws["player"])} this season` : ""}`]),
        ...Object.values(eco.regions).filter((r) => (r.draws["player"] ?? 0) > 0).slice(0, 10).map((r): Row => [`The player's draws, ${placeName(r.site)}`, `${Math.round(r.draws["player"]!)} taken this season`, `place:${r.site}`]),
        ...Object.values(eco.deposits).filter((d) => d.prospecting !== undefined).map((d): Row => [`Mine, ${placeName(d.site)}`, `${d.ore} of ${d.start} ore left${d.closed !== undefined ? ", worked out" : ", prospectors out"}`, `place:${d.site}`]),
      ],
    });
  }
  const epi = peekEpidemics(realm);
  if (epi && epi.outbreaks.length > 0) {
    sections.push({
      title: `Outbreaks (N61): ${epi.outbreaks.filter((o) => o.ended === undefined).length} open`,
      rows: [...epi.outbreaks].reverse().slice(0, 30).map((o): Row => [placeName(o.site), `${diseaseOf(o.disease).name}, day ${o.since}${o.ended !== undefined ? `–${o.ended}` : ", open"}: ${Math.round((o.share ?? 0) * 1000) / 10}% sick, peak ${Math.round((o.peak ?? 0) * 1000) / 10}%, ${Math.round(o.dead)} dead; by ${o.via ?? "?"}${o.quarantine !== undefined ? "; gates shut" : ""}${o.fled ? `; ${o.fled} of the well-off fled` : ""}`, `place:${o.site}`]),
    });
    // The talking cast who fell ill, the well-off who fled and the quarantine broken (N61).
    const cast = Object.entries(epi.cast ?? {});
    const st = realm.stats;
    sections.push({
      title: `Sickness among the cast, flight and quarantine (N61): ${cast.length} of the cast sick lately`,
      rows: [
        ["Totals", `${st.cast_ill ?? 0} of the cast fell ill; ${st.fled_sickness ?? 0} fled sick places; quarantine broken ${st.quarantine_broken ?? 0} times, seen ${st.quarantine_breaches_seen ?? 0}`] as Row,
        ...cast.slice(-20).reverse().map(([id, h]): Row => [nameOf(ctx, id), `${diseaseOf(h.disease).name}, day ${h.day}`, refOf(ctx, id)]),
      ],
    });
  }
  const dis = peekDisasters(realm);
  if (dis && dis.list.length > 0) {
    sections.push({
      title: `Disasters (N62): ${dis.list.length} kept`,
      rows: [...dis.list].reverse().filter((d) => d.kind !== "drought").slice(0, 25).map((d): Row => [placeName(d.site), `${d.kind}${d.arson ? " (arson)" : ""}, day ${d.day}: ${d.cause}${d.burned ? `; ${d.burned.length} burned` : ""}; ${d.dead} dead${d.roads ? `; ${d.roads.length} road${d.roads.length === 1 ? "" : "s"} shut to day ${d.ended}` : ""}${d.moved && d.moved.length > 0 ? `; ${d.moved.reduce((n, m) => n + m.ids.length, 0)} left` : ""}${d.relief ? ("coin" in d.relief ? "; relief sent" : "; no help") : ""}`, d.arson && d.arson.by !== "player" ? refOf(ctx, d.arson.by) ?? `place:${d.site}` : `place:${d.site}`]),
    });
  }
  const ex = peekExplore(realm);
  if (ex && Object.keys(ex.finds).length > 0) {
    sections.push({
      title: `Finds and new places (N63): ${Object.keys(ex.finds).length} found, ${Object.values(ex.finds).filter((f) => f.hamlet).length} settled`,
      rows: Object.values(ex.finds).reverse().slice(0, 25).map((f): Row => [placeName(f.near), `${FIND_WORDS[f.kind]}, day ${f.day}, by ${f.foundBy}${f.claimedBy ? `; claimed day ${f.claimed}` : ""}${f.road ? `; road ${f.road.done !== undefined ? `done day ${f.road.done}` : `begun day ${f.road.start}`}` : ""}${f.hamlet ? `; ${placeName(f.hamlet)} founded` : ""}${f.player ? " (the player's find)" : ""}`, `place:${f.hamlet ?? f.near}`]),
    });
  }
  if (ex && ex.expeditions.length > 0) {
    const st = realm.stats;
    sections.push({
      title: `Expeditions (N63): ${st.expeditions ?? 0} set out, ${ex.expeditions.filter((e) => !e.done).length} out now`,
      rows: [
        ["By who went", `hunters ${st.expeditions_hunters ?? 0}, adventurers ${st.expeditions_adventurers ?? 0}, venturers ${st.expeditions_venturers ?? 0}, prospectors ${st.expeditions_prospectors ?? 0}; ${st.finds ?? 0} finds`] as Row,
        ...[...ex.expeditions].reverse().slice(0, 20).map((e): Row => [placeName(e.site), `${e.why}${e.guild ? ` of ${realm.factions[e.guild]?.name ?? e.guild}` : ""}, day ${e.set}–${e.back}${e.by?.length ? `: ${e.by.map((id) => nameOf(ctx, id)).join(", ")}` : ""}${e.done ? (e.found ? `; found ${FIND_WORDS[ex.finds[e.found]?.kind ?? "ruin"]}` : "; found nothing") : "; out"}`, e.by?.[0] ? (refOf(ctx, e.by[0]) ?? `place:${e.site}`) : `place:${e.site}`]),
      ],
    });
  }
  if (store) {
    const b = belongingShare(realm, store, day);
    sections.push({
      title: `Who belongs to a trade body: ${Math.round(b.towns.share * 100)}% of working townsfolk, ${Math.round(b.villages.share * 100)}% in villages`,
      rows: [
        ["Towns, cities, capitals", `${b.towns.working} working grown, ${Math.round(b.towns.share * 100)}% sworn to a guild or association`] as Row,
        ["Villages and hamlets", `${b.villages.working} working grown, ${Math.round(b.villages.share * 100)}% sworn`] as Row,
        ["By trade, in towns", Object.entries(b.byJob).sort(([x], [y]) => x.localeCompare(y)).map(([j, v]) => `${j} ${Math.round(v * 100)}%`).join(", ")] as Row,
        ...Object.values(realm.factions).filter((f) => f.custom && f.dissolved === undefined).sort((x, y) => x.id.localeCompare(y.id)).map((f): Row => [f.name, `${f.trade} of ${realm.kingdoms[realm.settlements[f.seat ?? ""]?.kingdom ?? ""]?.name ?? "no kingdom"}: halls in ${[...new Set([f.seat, ...f.branches])].filter(Boolean).map((s) => placeName(s!)).join(", ")}; ${f.rows ?? 0} sworn townsfolk`, `place:${f.seat ?? ""}`]),
      ],
    });
  }
  if (store) {
    // N81: who asked whom for help, and where each plea stopped.
    const pleas = store.records.list<PleaData>(PLEA_KIND);
    if (pleas.length > 0) {
      const st = realm.stats;
      const open = pleas.filter((p) => p.ended === null);
      const by = (k: string) => pleas.filter((p) => p.status === k).length;
      sections.push({
        title: `Asking for help (N81): ${open.length} pleas open, ${by("done")} helped, ${by("lapsed")} lapsed, ${by("over")} passed by themselves`,
        rows: [
          ["Asked, by door", `guild ${st.pleas_asked_guild ?? 0}, priest ${st.pleas_asked_faith ?? 0}, head ${st.pleas_asked_head ?? 0}, over the head ${st.pleas_asked_liege ?? 0}; raided places ${st.pleas_raided ?? 0}`] as Row,
          ["Answered, by door", `guild ${st.pleas_answered_guild ?? 0}, priest ${st.pleas_answered_faith ?? 0}, head ${st.pleas_answered_head ?? 0}, lords and crown ${st.pleas_answered_liege ?? 0}; passed up ${st.pleas_passed_up ?? 0}, turned away ${st.pleas_refused ?? 0}; jobs posted ${st.pleas_jobs_posted ?? 0}, done ${st.pleas_jobs_done ?? 0}`] as Row,
          ["Seen and reported; calls to arms", `lairs reported ${st.pleas_reported_lair ?? 0}, dungeons ${st.pleas_reported_dungeon ?? 0}; calls ${st.calls_made ?? 0} (won ${st.calls_won ?? 0}, lost ${st.calls_lost ?? 0}, band gone ${st.calls_gone ?? 0}); ${st.call_fighters ?? 0} answered, ${st.call_fallen ?? 0} fell, ${st.call_stayed_adventurers ?? 0} stayed on as adventurers`] as Row,
          ...store.records
            .list<CallData>(CALL_KIND)
            .sort((x, y) => y.since - x.since || x.id.localeCompare(y.id))
            .slice(0, 10)
            .map((c): Row => [`Call to arms by ${c.data.lordName}`, `day ${c.since} against ${c.data.band}, cried in ${c.data.places.map(placeName).join(", ")}: ${c.data.raised.length} answered; ${c.ended === null ? `muster meets the band day ${c.data.fight}` : `${c.data.words}${c.data.fell?.length ? `, ${c.data.fell.length} fell` : ""}${c.data.stayed?.length ? `, ${c.data.stayed.length} stayed on as adventurers` : ""}`}`, refOf(ctx, c.data.lord) ?? `place:${c.site ?? ""}`]),
          ["The seriously ill", `${st.sick_fell ?? 0} fell ill; tended by a hall or priest ${st.sick_tended_by_hall ?? 0}; got well ${(st.sick_recovered ?? 0) + (st.sick_recovered_tended ?? 0)}; died ${st.sick_died_untended ?? 0} untended, ${st.sick_died_tended ?? 0} though tended`] as Row,
          ...[...pleas]
            .sort((x, y) => y.since - x.since || x.id.localeCompare(y.id))
            .slice(0, 25)
            .map((p): Row => [`${p.data.askerName} (${placeName(p.site ?? "")})`, `day ${p.since}: ${p.data.words}. ${p.data.chain.map((c) => `day ${c.day} ${c.whoName}: ${c.answer}${c.why ? ` (${c.why})` : ""}`).join("; ") || `asked ${p.data.door ?? "nobody yet"}`}; ${p.status}${p.data.end ? `: ${p.data.end}` : ""}`, refOf(ctx, p.a ?? "") ?? `place:${p.site ?? ""}`]),
        ],
      });
    }
  }
  if (ex?.breakaways?.length) sections.push({ title: `Hamlets broken away (N63): ${ex.breakaways.length}`, rows: ex.breakaways.map((b): Row => [placeName(b.site), `day ${b.day} from ${placeName(b.from)}, led by ${nameOf(ctx, b.head)}: ${b.why}${realm.settlements[b.site]?.kingdom ? `; now of ${realm.kingdoms[realm.settlements[b.site]!.kingdom!]?.name}` : ""}`, `place:${b.site}`]) });
  const nks = peekKingdoms(realm);
  if (nks && (nks.born.length > 0 || Object.keys(nks.waiting).length > 0 || Object.keys(nks.offers ?? {}).length > 0 || (nks.leagues?.length ?? 0) > 0 || (nks.unions?.length ?? 0) > 0)) {
    sections.push({
      title: `New kingdoms (N64): ${nks.born.length} born, ${nks.born.filter((b) => !b.ended).length} standing`,
      rows: [
        ...nks.born.map((b): Row => [realm.kingdoms[b.id]?.name ?? b.id, `day ${b.day} at ${placeName(b.seat)}, from ${b.from ? (realm.kingdoms[b.from]?.name ?? b.from) : "no crown"}, born of ${BIRTH_WORDS[b.how]}; ${b.answers.map((x) => `${realm.kingdoms[x.k]?.name ?? x.k} ${x.did ?? "deciding"}`).join(", ")}${b.ended ? `; ${b.ended.how} on day ${b.ended.day}` : ""}`, `place:${b.seat}`]),
        ...Object.entries(nks.waiting).map(([site, since]): Row => [placeName(site), `a free city since day ${since}: the realm is at its cap of kingdoms`, `place:${site}`]),
        ...Object.entries(nks.offers ?? {}).map(([site, o]): Row => [placeName(site), `crown offered to the player's band day ${o.day}${o.declined !== undefined ? `, refused day ${o.declined}` : day - o.day >= OFFER_DAYS() ? ", lapsed" : ", waiting"}`, `place:${site}`]),
        ...(nks.leagues ?? []).map((l): Row => [l.name, `since day ${l.since}: ${l.members.map((m) => placeName(m)).join(", ") || "no one left"}${l.ended ? `; ended day ${l.ended.day} (${l.ended.how === "kingdom" ? `became ${realm.kingdoms[l.ended.kingdom ?? ""]?.name ?? "a kingdom"}` : "dissolved"})` : ""}`, `place:${l.members[0] ?? ""}`]),
        ...Object.entries(nks.cultures ?? {}).map(([k, g]): Row => [`The ways of ${realm.kingdoms[k]?.name ?? k}`, `born day ${g.born}, ${g.grown} years grown, ${distinctness(realm, k)} things unlike the old crown's${g.changes.length > 0 ? `: ${g.changes.join("; ")}` : ""}`]),
        ...(nks.unions ?? []).map((u): Row => [`${realm.kingdoms[u.joined]?.name ?? u.joined} joined ${realm.kingdoms[u.kept]?.name ?? u.kept}`, `by the marriage ${u.marriage}, day ${u.day}`]),
        ...(nks.court ? [[`The player's court at war and peace`, `${nks.court.declared} wars declared, ${nks.court.peaces} peaces made`] as Row] : []),
        ...(nks.player ? [[`The player's kingdom`, `${realm.kingdoms[nks.player.k]?.name ?? nks.player.k}, crowned day ${nks.player.day}; steward ${nameOf(ctx, nks.player.steward)}; ${nks.player.decrees} decrees${realm.kingdoms[nks.player.k]?.fallen ? "; fallen" : ""}`, refOf(ctx, nks.player.steward)] as Row] : []),
      ],
    });
  }
  // The realm's other troubles as board jobs (boardjobs/): cures, rescues, champions, factions' jobs, and who the guild put out.
  sections.push(...boardJobsCardSections(ctx));
  sections.push(...pastsCardSections(ctx));
  // N71: how well each place is kept (its `care`), the most neglected first; squalor feeds N61's outbreaks.
  const kept = Object.values(realm.settlements).filter((x) => !x.abandoned).sort((a, b) => careOf(a) - careOf(b));
  sections.push({
    title: `Upkeep (N71): ${kept.filter((x) => careOf(x) < SQUALID()).length} squalid, ${kept.filter((x) => careOf(x) < FILTHY()).length} filthy`,
    rows: [
      ...kept.slice(0, 20).map((x): Row => [x.name, `${Math.round(careOf(x))}: ${careWords(careOf(x))}${x.careLow !== undefined ? `, filthy since day ${x.careLow}` : ""}`, `place:${x.id}`]),
      // The player's part (upkeep/player.ts): what they paid for each place's streets.
      ...Object.entries((ctx.world().player.society?.streets ?? {}) as Record<string, number>).map(([site, n]): Row => [`The player paid for ${placeName(site)}'s streets`, `${n} copper`, `place:${site}`]),
    ],
  });
  // N91: ditches, palisades and stone walls dug by need; places waiting to grow; land taken in.
  sections.push(...worksSections(ctx));
  // N96: building sites, works, charters, roads, bridges, inns.
  sections.push(...buildSections(ctx));
  sections.push(...tradeSections(ctx));
  sections.push(...unrestCardSections(ctx));
  // Stage 7 (N65–N68): legends, songs and eras; the player's life, name by place and seekers; what the player knows.
  sections.push(...playerWorldCardSections(ctx));
  const court = peekCourt(realm);
  sections.push({ title: "Plots at court", rows: (court?.plots ?? []).slice(-15).reverse().map((p): Row => [realm.kingdoms[p.k]?.name ?? p.k, `${nameOf(ctx, p.claimant)} against ${nameOf(ctx, p.target)} (strength ${p.strength.toFixed(1)}, ${p.conspirators.length} sworn, since day ${p.since})${p.end ? `: ${p.end.how} on day ${p.end.day} (${p.end.why})` : ""}`, refOf(ctx, p.claimant)]) });
  // N74 step 1: every kingdom's laws, and every faith.
  sections.push(...lawsCardSections(ctx), ...faithsCardSections(ctx), ...tiesCardSections(ctx));
  // N72: the director's budgets and pushes, and the quietest places.
  sections.push(...directorCardSections(ctx));
  const faith = peekFaith(realm);
  sections.push({ title: "Omens and readings", rows: [...(faith?.omens ?? []).slice(-10).reverse().map((o): Row => [`Day ${o.day}`, `${o.text}${o.at ? ` (${placeName(o.at)})` : ""}`]), ...(faith?.readings ?? []).slice(-10).reverse().map((r): Row => [`Reading, day ${r.day}`, `${nameOf(ctx, r.seer)} read it as ${r.means} (${realm.kingdoms[r.kingdom]?.name ?? r.kingdom})`, refOf(ctx, r.seer)])] });
  const mages = Object.entries(peekMagic(realm)?.mages ?? {});
  if (mages.length > 0) sections.push({ title: `Mages of the realm (${mages.length})`, rows: mages.slice(0, 20).map(([id, m]): Row => [nameOf(ctx, id), `${m.role}`, refOf(ctx, id)]) });
  // N51 guilds, mages hired, peoples' own magic.
  sections.push(...magicCardSections(ctx));
  // N51 magical things: every enchanted item, who made it and who holds it now.
  const ench = Object.entries(peekEnchanted(realm)).sort(([a], [b]) => a.localeCompare(b));
  if (ench.length > 0)
    sections.push({
      title: `Enchanted items (N51: ${ench.length})`,
      rows: ench.slice(0, 30).map(([id, e]): Row => {
        const r = store?.notables.get(id);
        return [r?.name ?? `${r?.base ?? "an item"} ${id}`, `${ENCHANT_WORDS[e.kind as keyof typeof ENCHANT_WORDS] ?? e.kind} with ${schoolById(e.school)?.words ?? e.school} (${e.power}) by ${e.byName}, day ${e.day}; held by ${r?.holder ? nameOf(ctx, r.holder) : "nobody"}`, r?.holder ? refOf(ctx, r.holder) : undefined];
      }),
    });
  // N51 magical places: ley stones and cursed ruins of the realm, by the place they lie near.
  const mp = magicPlacesOf(realm);
  if (mp.length > 0) sections.push({ title: `Magical places (N51): ${mp.filter((m) => m.kind === "ley").length} ley stones, ${mp.filter((m) => m.kind === "cursed").length} cursed ruins`, rows: mp.slice(0, 30).map((m): Row => [m.kind === "ley" ? "Ley stones" : "Cursed ruin", `${m.id}${m.near ? `, near ${placeName(m.near)}` : ""}`, m.near ? `place:${m.near}` : undefined]) });
  // N47: dens the player broke.
  const brokenAll = Object.entries((realm.society?.brokenDens ?? {}) as Record<string, number>);
  if (brokenAll.length > 0) sections.push({ title: `Dens broken by the player (N47: ${brokenAll.length})`, rows: brokenAll.map(([site, d]): Row => [placeName(site), `day ${d}`, `place:${site}`]) });
  for (const a of peekArmies(realm)) {
    const soldiers = store?.records.list<SoldierData>("soldier", (s) => s.data.army === a.id) ?? [];
    const by = (st: string) => soldiers.filter((s) => s.data.status === st).length;
    const how = (h: string) => soldiers.filter((s) => s.data.how === h).length;
    const c = campOfArmy(a);
    const camp: Row[] = c
      ? [["Camp", `${c.last ?? "in the field"}; at ${Math.round(c.pos.x)}, ${Math.round(c.pos.y)}${c.target ? `, bound for ${placeName(c.target)}` : ""}${c.arrived ? " (arrived)" : ` (${c.marchDays} days marching)`}`], ["Supply and heart", `${c.supply} days of food, morale ${Math.round(c.morale)}${c.siege ? `; besieging ${placeName(c.siege.site)} since day ${c.siege.since}` : ""}`]]
      : [];
    sections.push({
      title: `Army: ${a.id.split(":").slice(2).join(":")} in ${a.war} (${a.side}, ${a.status})`,
      rows: [
        ["Soldiers", `${soldiers.length}: ${by("serving")} serving, ${by("dead")} dead, ${by("missing")} missing, ${by("captured")} taken, ${by("deserted")} deserted, ${by("discharged")} home`],
        ["Raised", `${how("levy")} levied, ${how("volunteer")} volunteers, ${how("knight")} knights, ${how("mercenary")} sellswords`],
        // N55 (war/pay.ts): wages sent home, owed, and loot carried off; camp fever.
        ["Pay", `${soldiers.reduce((n, x) => n + (x.data.paid ?? 0), 0)} copper of wages sent home, ${soldiers.filter((x) => x.data.status === "serving").reduce((n, x) => n + (x.data.owed ?? 0), 0)} owed; ${soldiers.reduce((n, x) => n + (x.data.loot ?? 0), 0)} carried off in loot`],
        ...(c ? ([["Sickness in camp", `${Math.round((c.sick ?? 0) * 100)}%: ${soldiers.filter((x) => x.status === "dead" && store?.records.get<{ cause: string }>(`wardead:${x.a}`)?.data.cause === "camp_disease").length} dead of camp fever`]] as Row[]) : []),
        ...Object.entries(a.hire ?? {}).map(([site, n]): Row => [`Sellswords from ${placeName(site)}`, `contracted ${n}, came ${a.hired?.[site] ?? 0}`, `place:${site}`]),
        // N55 officers' commands (war/commands.ts): who commands, and the orders given.
        ...(a.officers ?? []).map((o, i): Row => [i === 0 ? `Commander: ${o.name}` : `Officer: ${o.name}`, `${o.rank}; bravery ${o.bravery}, ambition ${o.ambition}, greed ${o.greed}`, `person:${o.id}`]),
        ...(c?.orders ?? []).slice(-4).reverse().map((o): Row => [`Order, day ${o.day}`, `${orderWords(o.kind)} (${o.name}): ${o.why}`, `person:${o.by}`]),
        ...camp, ...Object.entries(a.levy).sort((x, y) => x[0].localeCompare(y[0])).map(([site, n]): Row => [placeName(site), `owes ${n}, sent ${a.raised[site] ?? 0}`, `place:${site}`])],
    });
  }
  if (store) {
    // N55 (war/pay.ts): pensions paid to the families of the war dead, and the memorials raised after the peace.
    const pensions = store.records.list<PensionData>("pension");
    const memorials = Object.values(realm.settlements).flatMap((x) => [...store.marks.of(x.id).values()].filter((m) => m.kind === "memorial"));
    sections.push({
      title: `War pensions and memorials (N55): ${pensions.filter((x) => x.status === "open").length} pensions paid, ${memorials.length} memorials`,
      rows: [
        ...pensions.slice(-12).reverse().map((x): Row => [nameOf(ctx, x.a), `for ${x.data.name} (${x.data.war}): ${x.data.paid} copper paid${x.status === "open" ? `, until day ${x.data.until}` : `; ${x.status}`}`, refOf(ctx, x.a)]),
        ...memorials.slice(-10).map((m): Row => [placeName(m.site), m.label ?? "a memorial", `place:${m.site}`]),
      ],
    });    // N55 (war/aftermath.ts, war/fever.ts): the graves dug at battlefields, prisoners bought back, and outbreaks begun in an army's camp.
    const graves = Object.values(realm.settlements).flatMap((x) => [...store.marks.of(x.id).values()].filter((m) => m.kind === "war_grave"));
    const ransomed = store.records.list<PrisonerData>("prisoner", (x) => x.status === "ransomed");
    const campOutbreaks = (peekEpidemics(realm)?.outbreaks ?? []).filter((o) => o.camp);
    sections.push({
      title: `War graves, ransoms and camp fever (N55): ${graves.length} graves, ${ransomed.length} ransomed, ${campOutbreaks.length} outbreaks from camps`,
      rows: [
        ...graves.slice(-10).map((m): Row => [placeName(m.site), m.label ?? "war graves", `place:${m.site}`]),
        ...ransomed.slice(-10).reverse().map((x): Row => [nameOf(ctx, x.a), `${x.data.rank} in ${x.data.war}, ransomed day ${x.ended} for ${x.data.ransom ?? 0} copper`, refOf(ctx, x.a)]),
        ...campOutbreaks.slice(-10).reverse().map((o): Row => [placeName(o.site), `${o.disease} from day ${o.since}: ${o.via ?? o.camp}${o.ended !== undefined ? `; over day ${o.ended}, ${Math.round(o.dead)} dead` : ""}`, `place:${o.site}`]),
      ],
    });
  }
  if (store) sections.push({ title: "Townsfolk lives (N25): births, deaths, marriages, moves", rows: realmLifeRows(ctx) });
  sections.push({ title: "Everyone tracked (section 21): who the world knows by id", rows: [...trackedRows(ctx), ...wildTrackedRows(ctx)] });
  sections.push(...wildsSections(ctx));
  sections.push(...livenessSections(ctx));
  sections.push(...lifecourseSections(ctx));
  sections.push(...estatesSections(ctx));
  sections.push(...mindSections(ctx));
  sections.push(...devotionSections(ctx));
  sections.push(...justiceSections(ctx));
  sections.push(...statecraftSections(ctx));
  sections.push(...husbandrySections(ctx));
  sections.push(...needsSections(ctx));
  sections.push(...learningSections(ctx));
  sections.push(...armsSections(ctx));
  sections.push(...commonsSections(ctx));
  if (store) {
    const causes = [...store.people.deathsByCause()].sort((x, y) => x[0].localeCompare(y[0]));
    const war = causes.filter(([k]) => k.startsWith("war:"));
    const rest = causes.filter(([k]) => !k.startsWith("war:"));
    sections.push({ title: "Deaths by cause", rows: [...war.map(([k, n]): Row => [`War: ${k.slice(4)}`, `${n}`]), ...rest.map(([k, n]): Row => [k, `${n}`])] });
  }
  if (store)
    for (const w of realm.wars.slice(-6)) {
      const roll = rollOfTheFallen(store, w.id);
      if (roll.length === 0) continue;
      const byBattle = new Map<string, typeof roll>();
      for (const d of roll) byBattle.set(d.data.battle || "the war", [...(byBattle.get(d.data.battle || "the war") ?? []), d]);
      sections.push({ title: `Roll of the fallen: ${w.id} (${roll.length})`, rows: [...byBattle].flatMap(([battle, dead]) => [[battle.startsWith("battle:") ? `Battle at ${placeName(battle.split(":")[2])}` : battle, `${dead.length} dead`] as Row, ...dead.slice(0, 12).map((d): Row => [`  ${d.data.name}`, `${d.data.rank} of ${placeName(d.data.home)}, ${d.status}`, refOf(ctx, d.a)])]) });
    }
  const peoples = peoplesOf(realm);
  if (peoples)
    sections.push({
      title: "Other peoples",
      rows: [...Object.entries(peoples.lairs).map(([id, l]): Row => [nameOf(ctx, id), `${l.kind} lair at ${Math.round(l.x)}, ${Math.round(l.y)}`]), ...Object.entries(peoples.burned).map(([d, at]): Row => [`${nameOf(ctx, d)} burned`, `last on day ${at}`]), ...peoples.asked.slice(-6).map((x): Row => [`Asked, day ${x.day}`, `${x.by} asked ${x.of}: ${x.ok ? "yes" : "no"}`]),
        // Dragons' tribute now, and the bargains struck at their lairs (peoples/bargain.ts).
        ...realm.treaties.filter((t) => t.kind === "tribute" && !t.broken && t.until >= ctx.world().day && t.b.startsWith("p:") && realm.figures[t.b.slice(2)]?.species === "dragon").map((t): Row => [`${placeName(t.a.slice(2))} pays ${nameOf(ctx, t.b.slice(2))}`, `${t.amount ?? 0} copper each tax day, until day ${t.until}`, `place:${t.a.slice(2)}`]),
        ["Dragon bargains", `${realm.stats.dragon_bargains ?? 0} struck`],
      ],
    });
  if (peoples) {
    // N54 Part E: every people's places and kingdoms, what each place chose last, the laws on each people, and the peoples' stances.
    const homes: Row[] = [];
    const named = (id: string | undefined, sp: string): void => {
      const s = id ? realm.settlements[id] : undefined;
      if (!s) return;
      const intent = peoples.intents?.[s.id];
      homes.push([`${sp.replace(/_/g, " ")}: ${s.name}`, `${s.kind}, ${s.population} people, ${s.terrain}${s.kingdom ? `, ${realm.kingdoms[s.kingdom]?.name ?? s.kingdom}` : ""}${s.nomadic ? ", wandering" : ""}${s.abandoned ? ", empty" : s.fallen ? ", fallen" : ""}${intent ? `; last season: ${intent.intent} (${intent.why})` : ""}`, `place:${s.id}`]);
    };
    named(peoples.warren, "goblin");
    named(peoples.herd, "centaur");
    for (const k of [peoples.orcs, peoples.dwarves]) if (k && realm.kingdoms[k]) named(realm.kingdoms[k]!.capital, realm.kingdoms[k]!.species ?? "");
    for (const [sp, ids] of Object.entries(peoples.placed?.settlements ?? {}).sort()) for (const id of ids) named(id, sp);
    for (const [sp, ids] of Object.entries(peoples.placed?.figures ?? {}).sort()) for (const id of ids) homes.push([`${sp.replace(/_/g, " ")}: ${nameOf(ctx, id)}`, `${realm.figures[id]?.alive ? "alive" : "dead"}, lair ${peoples.lairs[id]?.kind ?? "?"}`, refOf(ctx, id)]);
    sections.push({ title: `Homes of the peoples (${homes.length})`, rows: homes });
    const laws: Row[] = [];
    for (const k of Object.values(realm.kingdoms).filter((x) => !x.fallen).sort((a, b) => a.id.localeCompare(b.id))) {
      const set = LIVING_PEOPLES.map((sp) => [sp, policyOf(realm, k.id, `species:${sp}`)] as const).filter(([, v]) => v && v !== "limited");
      laws.push([k.name, set.length ? set.map(([sp, v]) => `${sp.replace(/_/g, " ")} ${String(v).replace(/_/g, " ")}`).join(", ") : "every people limited to the outer quarters"]);
    }
    sections.push({ title: "Laws on other peoples, by kingdom", rows: laws });
    const hatreds: Row[] = [];
    for (const a of peoplesNotBeasts()) for (const [b, v] of Object.entries(a.stances).sort()) if (Math.abs(v) >= 60) hatreds.push([`${a.id} of ${b}`, v > 0 ? `friends (${v})` : `old hatred (${v})`]);
    sections.push({ title: "Old hatreds and friendships", rows: hatreds });
  }
  const p = ctx.world().player;
  const ps = p.society ?? {};
  sections.push({
    title: "The player in society",
    rows: [
      ...(p.chapter ? ([["Chapter", `${p.chapter.kind} at ${placeName(p.chapter.site)} since day ${p.chapter.since}${p.chapter.until !== undefined ? `, until day ${p.chapter.until}` : ""}`]] as Row[]) : []),
      ...((store?.records.open<CaseData>("case", (c) => c.data.accused === "player") ?? []).map((c): Row => ["Case against them", `${crimeWords(c.data.crime)} at ${placeName(c.site)}, opened day ${c.since}`])),
      ...(ps.army ? ([["Soldier", `${ps.army.rank} of ${ps.army.army}`]] as Row[]) : []),
      ...Object.entries((ps.peoples ?? {}) as Record<string, number>).sort().map(([sp, v]): Row => [`Among the ${sp.replace(/_/g, " ")}s`, `${v > 0 ? "liked" : v < 0 ? "disliked" : "unknown"} (${v})`]),
      ...(ps.guild ? ([["Guild", `${realm.factions[ps.guild.id]?.name ?? ps.guild.id}, ${ps.guild.rank}`]] as Row[]) : []),
      ...(ps.magic ? ([["Magic", `gift ${ps.magic.gift}; ${Object.entries(ps.magic.schools ?? {}).map(([sc, r]) => `${sc} ${r}`).join(", ") || "nothing learned"}`]] as Row[]) : []),
      ...(ps.tongues ? ([["Tongues", Object.entries(ps.tongues as Record<string, number>).map(([c, v]) => `${c} ${Math.round(v * 100)}%`).join(", ")]] as Row[]) : []),
      ...((ps.setbacks ?? []) as Array<{ kind: string; day: number; site: string }>).slice(-5).map((s): Row => ["Setback", `${s.kind} at ${placeName(s.site)}, day ${s.day}`]),
    ],
  });
  void titled;
  return { ref: "society", kind: "society", name: "Society", subtitle: "Stages 4–7: feuds, cases, unrest, plots, omens, armies, the fallen, the changing land, legends and the player's life", alive: true, site: null, siteName: null, doing: `day ${day}`, sections };
}

/** A law the kingdom was made with (written down on its first day), not one changed since. */
const bornLaw = (l: LawLine): boolean => !l.why || l.why.startsWith("the law of the land since") || l.why.startsWith("the faith of ") || l.why.includes("keeps no faith of its own");
const lawSince = (l: LawLine): string => (l.since === undefined || !l.why ? "" : bornLaw(l) ? " (since the kingdom began)" : ` (since day ${l.since}: ${l.why})`);

/** "Laws of the realm" (N74 step 1): every kingdom's laws in words, one section a kingdom, with since, until and why where written down. */
export function lawsCardSections(ctx: AdminContext): AdminSection[] {
  const realm = ctx.world().realm;
  if (!realm) return [];
  const day = ctx.world().day;
  // Free cities (N75): a council of one place, with its seats, speaker and next vote.
  const cities = Object.values(peekRuleState(realm)?.cities ?? {})
    .sort((a, b) => a.site.localeCompare(b.site))
    .map((c): AdminSection => ({
      title: `Council of ${realm.settlements[c.site]?.name ?? c.site} (a free city)`,
      rows: [
        ["Form of rule", `a council of one place: seats are voted each term by ${franchiseWords(c.franchise)}, and the council chooses a speaker`, `place:${c.site}`],
        ["Council", `${sitting(realm, c).map((f) => f.name).join(", ") || "not yet seated"}${c.speaker && realm.figures[c.speaker] ? `; speaker ${realm.figures[c.speaker]!.name}` : ""}`],
        ["Next vote", `day ${c.nextVote} (in ${Math.max(0, c.nextVote - day)} days)`],
      ],
    }));
  const kingdoms = Object.values(realm.kingdoms)
    .filter((k) => !k.fallen)
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((k): AdminSection => ({
      title: `Laws of ${k.name}`,
      rows: [...ruleRows(ctx, k, day), ...lawLines(realm, k, day).map((l): Row => [
        l.label,
        `${l.words}${lawSince(l)}${l.until !== undefined ? `; until day ${l.until}` : ""}${l.since !== undefined && day - l.since <= 12 && !bornLaw(l) ? " [new]" : ""}`,
        `place:${k.capital}`,
      ])],
    }));
  return [...kingdoms, ...cities];
}

/**
 * The form of rule at the top of a kingdom's laws (N75 decision 8): how it is ruled, the head of state and how they came to it, their house
 * and legitimacy, a regent, the council's seats and next vote, and the claims on the throne. Read from what is written down (or the born form).
 */
function ruleRows(ctx: AdminContext, k: Kingdom, day: number): Row[] {
  const realm = ctx.world().realm!;
  const rule = ruleOf(realm, k);
  const head = headOf(realm, k);
  const rows: Row[] = [["Form of rule", `${FORM_WORDS[rule.form]}${rule.franchise ? `; voted by ${franchiseWords(rule.franchise)}` : ""}${rule.charter ? "; bound by a charter" : ""}${k.rule ? "" : " (its born form; not yet written down)"}`, `place:${k.capital}`]];
  rows.push(["Head of state", head ? `${titled(head)}${head.alive ? "" : " (dead)"}${rule.how ? `: ${HOW_WORDS[rule.how] ?? rule.how}` : ""}${rule.headSince !== undefined ? `, since day ${rule.headSince}` : ""}` : "no one on the throne", ...(head ? [`figure:${head.id}`] : [])] as Row);
  if (head?.house) rows.push(["House", `the house of ${head.house}`]);
  if (head?.legit !== undefined) rows.push(["Legitimacy", `${head.legit} of 100${head.legit < 50 ? " (pretenders may rise)" : ""}${head.legit < 30 ? " (the court's nobles think less of them)" : ""}`]);
  if (rule.regent) rows.push(["Regent", `${nameOf(ctx, rule.regent.who)}, for the child ${nameOf(ctx, rule.regent.for)}, since day ${rule.regent.since}`]);
  if (rule.form === "council" || rule.charter) {
    const seated = sitting(realm, rule);
    rows.push(["Council", seated.length > 0 ? `${seated.length} seats: ${seated.map((f) => f.name).join(", ")}${rule.speaker && realm.figures[rule.speaker] ? `; speaker ${realm.figures[rule.speaker]!.name}` : ""}` : "not yet seated"]);
    if (rule.nextVote !== undefined) rows.push(["Next vote", `day ${rule.nextVote} (in ${Math.max(0, rule.nextVote - day)} days), every ${Math.round((rule.term ?? 96) / 48)} years`]);
  }
  // N77: the six pressures on how it is ruled, each a bar with its parts, and the changes it has had.
  const pr = peekPressure(realm, k.id);
  if (pr) for (const key of PRESSURE_KEYS) rows.push([`Pressure: ${PRESSURE_WORDS[key]}`, `${bar(pr[key])} of 100${pr.parts[key].length > 0 ? ` (${pr.parts[key].map(([w, n]) => `${w} ${n > 0 ? "+" : ""}${n}`).join(", ")})` : ""}, as of day ${pr.day}`]);
  const changes = (peekRuleState(realm)?.changes ?? []).filter((c) => c.k === k.id).slice(-3);
  for (const c of changes) rows.push(["Changed", `day ${c.day}, ${c.kind.replace(/_/g, " ")}: ${c.from} to ${c.to}; ${c.why}${c.parts ? ` [${c.parts.map(([w, n]) => `${w} ${n}`).join(", ")}]` : ""}`]);
  const claims = claimsOn(realm, k.id).slice(0, 5);
  if (claims.length > 0) rows.push(["Claims on the throne", claims.map((c) => `${nameOf(ctx, c.who)} (${c.strength}: ${c.why})`).join("; ")]);
  return rows;
}

/** "Faiths" (N74 step 1): each faith with its kind, deity, tenets, holy site, the crowns that hold it, the places that keep it, its flock and head. */
export function faithsCardSections(ctx: AdminContext): AdminSection[] {
  const realm = ctx.world().realm;
  const st = realm ? peekFaith(realm) : undefined;
  if (!realm || !st) return [];
  const day = ctx.world().day;
  const live = Object.values(realm.settlements).filter((s) => !s.abandoned);
  const rows: Row[] = faithFactions(realm).map((f): Row => {
    const fa = st.faiths[f.id];
    const crowns = Object.values(realm.kingdoms).filter((k) => !k.fallen && policyOf(realm, k.id, "state_faith", day) === f.id).map((k) => k.name);
    const places = live.filter((s) => faithOfPlace(realm, s.id) === f.id).map((s) => s.name);
    const tenets = (fa?.tenets ?? []).map((t) => tenetById(t)?.words ?? t);
    const missions = st.missions.filter((m) => m.faith === f.id && !m.done).length;
    return [
      f.name,
      `${f.kind === "order" ? "a church" : "a cult"}${fa ? ` of ${fa.deity}` : ""}${tenets.length > 0 ? `; teaches ${tenets.map((t) => `"${t}"`).join(" and ")}` : ""}; holy site ${fa?.holy ? (realm.settlements[fa.holy]?.name ?? fa.holy) : "none"}; ${crowns.length > 0 ? `the crown's faith in ${crowns.join(", ")}` : "no crown's faith"}; kept in ${places.length > 0 ? `${places.length} place${places.length === 1 ? "" : "s"} (${places.slice(0, 6).join(", ")}${places.length > 6 ? ", …" : ""})` : "no place as its own"}; a flock of ${f.rows ?? 0}; head ${nameOf(ctx, f.leader)}; coffer ${f.wealth}; holy day ${holyDay(realm, f.id, ctx.world().day) ? "today" : `in ${[1, 2, 3, 4, 5, 6].find((d) => holyDay(realm, f.id, ctx.world().day + d)) ?? 7} days`}${missions > 0 ? `; ${missions} missionar${missions === 1 ? "y" : "ies"} on the road` : ""}`,
      f.seat ? `place:${f.seat}` : undefined,
    ];
  });
  // N74: what faith did lately (counts since the world began), and laws that go against a crown's faith.
  const tal = realm.stats;
  const doing: Row = ["Faith at work (N74)", `${tal.services ?? 0} services, ${tal.tithes ?? 0} copper in tithes, ${tal.alms ?? 0} alms, ${tal.missions ?? 0} missions, ${tal.blessings ?? 0} blessings, ${tal.denounced ?? 0} denunciations, ${tal.faith_rebukes ?? 0} rebukes of a ruler, ${tal.proclamations ?? 0} laws proclaimed`];
  const against: Row[] = Object.values(realm.kingdoms)
    .filter((k) => !k.fallen)
    .map((k) => [k, lawsAgainstFaith(realm, k.id, ctx.world().day)] as const)
    .filter(([, b]) => b.length > 0)
    .map(([k, b]): Row => [`${k.name}: laws against its faith`, b.map((x) => `${x.key} (${x.tenet})`).join(", ")]);
  // N76: each kingdom's piety and the power of its church, with the parts it is made of.
  const power: Row[] = Object.values(realm.kingdoms)
    .filter((k) => !k.fallen)
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((k): Row => {
      const piety = pietyOf(realm, k.id);
      const state = policyOf(realm, k.id, "state_faith", day);
      const church = churchOf(realm, k, day);
      const sample = peekSample(realm, k.id);
      const head = `piety ${piety.toFixed(2)} (${pietyWords(piety)})${sample && sample.drivers.length > 0 ? `, lately moved by ${sample.drivers.join(", ")}` : ""}`;
      if (!church) return [k.name, `${head}; no church there`, `place:${k.capital}`];
      const p = churchPowerParts(realm, church, k.id);
      const name = realm.factions[church]?.name ?? church;
      return [k.name, `${head}; ${state === "none" ? `keeps no state faith (its people's church: ${name})` : `state faith ${name}`}; church power ${Math.round(churchPower(realm, church, k.id))} of 100: flock ${p.flock}, clergy and temples ${p.clergy}, coffer ${p.coffer}, state faith ${p.state}`, `place:${k.capital}`];
    });
  // N76 steps 3-5: crownings and refusals, quarrels, great churches, holy wars and schisms.
  const cs = peekCrown(realm);
  const kname = (id: string) => realm.kingdoms[id]?.name ?? id;
  const fname = (id: string) => realm.factions[id]?.name ?? id;
  const churchRows: Row[] = [
    ...faithFactions(realm).filter((f) => isGreatChurch(realm, f.id)).map((f): Row => [`Great church: ${f.name}`, `seated at ${realm.settlements[f.seat ?? ""]?.name ?? "its holy city"} with a bishop at ${f.branches.filter((b) => b !== f.seat).map((b) => realm.settlements[b]?.name ?? b).join(", ") || "no other capital"}; for ${(st.faiths[f.id]?.great ?? []).map(kname).join(", ")}`, f.seat ? `place:${f.seat}` : undefined]),
    ...(cs?.crownings ?? []).slice(-8).reverse().map((c): Row => [`Crowning, day ${c.day}`, `${fname(c.faith)} ${c.verdict === "crowned" ? "crowned" : c.verdict === "refused" ? "refused" : c.verdict === "blessed" ? "only blessed" : "grumbled at"} ${nameOf(ctx, c.ruler)} (${kname(c.k)}): ${c.why}`, refOf(ctx, c.ruler)]),
    ...(cs?.quarrels ?? []).slice(-8).reverse().map((q): Row => [`${q.kind === "seizure" ? "Seizure" : "Ban"}, day ${q.since}`, `${fname(q.faith)} against ${nameOf(ctx, q.ruler)} of ${kname(q.k)}: ${q.why}${q.seized ? ` (${q.seized} copper)` : ""}; ${q.ended === undefined ? "still on" : `${q.how} on day ${q.ended}`}`, refOf(ctx, q.ruler)]),
    ...(cs?.holyWars ?? []).slice(-4).reverse().map((h): Row => {
      const w = realm.wars.find((x) => x.id === h.war);
      return [`Holy war, day ${h.day}`, `${fname(h.faith)} called ${kname(h.caller)} against ${kname(h.target)}${h.joined.length > 1 ? `, joined by ${h.joined.slice(1).map(kname).join(", ")}` : ""}${h.refused.length > 0 ? `, refused by ${h.refused.map(kname).join(", ")}` : ""}; ${w?.end === undefined ? "still fought" : (w.outcome ?? "over")}`];
    }),
    ...(cs?.schisms ?? []).slice(-4).reverse().map((s): Row => [`Schism, day ${s.day}`, `${nameOf(ctx, s.by)} split ${fname(s.from)}: ${fname(s.to)} drops "${tenetById(s.dropped)?.words ?? s.dropped}" for "${tenetById(s.took)?.words ?? s.took}"${s.adopted.length > 0 ? `; ${s.adopted.map(kname).join(", ")} took it as the state faith` : ""}`, refOf(ctx, s.by)]),
    ["Church and crown at work (N76)", `${tal.crownings ?? 0} crownings, ${tal.crown_refusals ?? 0} refusals, ${tal.excommunications ?? 0} bans (${tal.excomm_lifted ?? 0} lifted, ${tal.excomm_fell ?? 0} ended by a fall, ${tal.excomm_failed ?? 0} failed), ${tal.seizures ?? 0} seizures, ${tal.clergy_tax_coin ?? 0} copper of clergy tax, ${tal.mediations ?? 0} mediated peaces, ${tal.holy_wars ?? 0} holy wars, ${tal.priest_scandals ?? 0} priests' scandals, ${tal.schisms ?? 0} schisms`],
  ];
  return [{ title: `Faiths (N50: ${rows.length})`, rows: rows.length > 0 ? rows : [["None", "no faith in the realm yet"]] }, { title: "Faith at work (N74)", rows: [doing, ...against] }, { title: "Church power and piety by kingdom (N76)", rows: power }, { title: "Church and crown (N76 steps 3-5)", rows: churchRows }];
}

/** N78 step 1: every pair of standing kingdoms, how each feels about the other and the standing ties behind it, in words. */
export function tiesCardSections(ctx: AdminContext): AdminSection[] {
  const realm = ctx.world().realm;
  if (!realm) return [];
  const day = ctx.world().day;
  const ks = Object.values(realm.kingdoms).filter((k) => !k.fallen).sort((a, b) => a.id.localeCompare(b.id));
  const rows: Row[] = [];
  for (const [i, a] of ks.entries()) {
    for (const b of ks.slice(i + 1)) {
      const view = (x: typeof a, y: typeof a): string => {
        const t = standingTies(realm, x.id, y.id, day);
        const sign = (n: number) => (n > 0 ? `+${n}` : `${n}`);
        return `${x.name} of ${y.name}: ${sign(x.opinion[y.id] ?? 0)}, ties ${sign(t.sum)}${t.parts.length ? ` (${t.parts.map((p) => `${p.words} ${sign(p.n)}`).join(", ")})` : " (nothing between them)"}`;
      };
      const m = marriageBetween(realm, a.id, b.id);
      const spouses = m ? `a royal marriage: ${realm.figures[m.a]?.name} of ${realm.kingdoms[m.ka]?.name} and ${realm.figures[m.b]?.name} of ${realm.kingdoms[m.kb]?.name}, wed day ${m.day}` : "";
      const claims = [...claimsOn(realm, a.id).filter((c) => realm.figures[c.who]?.home && realm.settlements[realm.figures[c.who]!.home!]?.kingdom === b.id), ...claimsOn(realm, b.id).filter((c) => realm.figures[c.who]?.home && realm.settlements[realm.figures[c.who]!.home!]?.kingdom === a.id)].map((c) => `${realm.figures[c.who]!.name} claims the throne of ${realm.kingdoms[c.k]!.name} (${c.strength}: ${c.why})`);
      rows.push([`${a.name} and ${b.name}`, [`${view(a, b)}; ${view(b, a)}`, spouses, ...claims].filter(Boolean).join("; ")]);
    }
  }
  const aimed = aimedWars(realm).map(({ war, words }): Row => [`${war.end === undefined ? "War now" : "War ended"} (${war.id}, day ${war.start})`, `${words}; cause: ${war.cause}${war.outcome ? `; ${war.outcome}` : ""}`]);
  return [{ title: `Kingdoms and each other (N78): ${rows.length} pairs`, rows }, { title: `Wars with aims (N78): ${aimed.length}`, rows: aimed.length > 0 ? aimed : [["None", "no war has had an aim yet"]] }];
}
