import type { WorldStore } from "../db.js";
import type { Realm } from "../realm/types.js";
import type { FeudData } from "../kin/feuds.js";
import type { AffairData } from "../kin/affairs.js";
import { peekCourt } from "../secrets/court.js";
import { faithFactions, peekFaith } from "../faith/model.js";
import { bornPiety, pietyOf } from "../faith/piety.js";
import { powerEntry } from "../faith/power.js";
import { peekMagic } from "../magic/model.js";
import { peoplesOf } from "../peoples/generate.js";
import { peekArmies, type SoldierData } from "../war/armies.js";
import type { Mix } from "../culture/day.js";
import { cultureOfKingdom } from "../culture/model.js";
import { seasonDays } from "../weather.js";
import { PREDATORS, PREY, peekEcology } from "../ecology/model.js";
import { peekEpidemics } from "../epidemic/model.js";
import { peekDisasters } from "../disaster/model.js";
import { peekExplore } from "../explore/model.js";
import { standingTies } from "../realm/ties.js";
import { peekKingdoms, standing } from "../kingdoms/model.js";
import { config } from "../../config.js";
import type { PlayerState } from "../../npc/types.js";
import { peekLegends } from "../legends/model.js";
import { SEEK } from "../repute/day.js";
import { ECHO } from "../repute/model.js";
import { checkCrownBounds } from "../faith/crown.js";
import { checkRuleBounds } from "../rule/bounds.js";
import { knob } from "../../catalog/tuning.js";

/**
 * The balance bounds of Stages 4–7 (N45–N68), checked at the end of a long run (`npm run sim:years`): each names its phase. When one fails,
 * tune the answers (heads deciding, marriages ending feuds, laws, cures, relief), not hard caps (plans README section 22).
 */
export interface SocietyBound {
  name: string;
  phase: string;
  ok: boolean;
  detail: string;
}

/** Wars in a decade, the mean of realm-only seeds 1-5 before the ties (N78): seeds 1-5 gave 8, 4, 13, 7 and 20 (mean 10.4); with the ties 8, 4, 16, 7 and 20 (+6%). The check allows +20% and one war. */
const BASELINE_WARS = knob("society.baseline_wars", 10.4, [0, 41.6], "Wars in a decade, the mean of realm-only seeds 1-5 before the ties (N78): seeds 1-5 gave 8, 4, 13, 7 and 20 (mean 10.4); with the ties 8, 4, 16, 7 and 20 (+6%). The check allows +20% and one war.");
/** The world is a game of chance and one seed is one history: realm-only seeds ran from 4 to 20 wars a decade before the ties, so a single
 * seed is judged against the most war-torn of them (20), +20% and one war; the mean over the nightly's ten seeds is the number to watch. */
const BASELINE_WARS_MOST = knob("society.baseline_wars_most", 20, [0, 80], "The world is a game of chance and one seed is one history: realm-only seeds ran from 4 to 20 wars a decade before the ties, so a single seed is judged against the most war-torn of them (20), +20% and one war; the mean over the nightly's...", { int: true });

export function checkSocietyBounds(realm: Realm, store: WorldStore): SocietyBound[] {
  const day = realm.day;
  const year = 48;
  const out: SocietyBound[] = [];

  // ---- N45 ----
  const feuds = store.records.list<FeudData>("feud");
  const open = feuds.filter((f) => f.ended === null);
  const perPlace = new Map<string, number>();
  for (const f of open) perPlace.set(f.site ?? "", (perPlace.get(f.site ?? "") ?? 0) + 1);
  const most = Math.max(0, ...perPlace.values());
  const old = feuds.filter((f) => f.since < day - 20 * year);
  const lasting = old.filter((f) => f.ended === null);
  out.push({ name: "feuds-bounded", phase: "N45", ok: most <= 4 && (old.length === 0 || lasting.length / old.length <= 0.5), detail: `${open.length} open feuds, at most ${most} in a place; ${lasting.length} of ${old.length} begun a generation ago still open` });
  const disputes = store.records.list("dispute");
  const stuck = disputes.filter((d) => d.ended === null && d.since < day - 12);
  out.push({ name: "estates-pass", phase: "N45", ok: stuck.length === 0, detail: `${disputes.length} disputes, ${stuck.length} open longer than a season's part` });
  const affairs = store.records.list<AffairData>("secret", (s) => s.data.what === "affair");
  const years = Math.max(1, day / year);
  const ks = Math.max(1, Object.keys(realm.kingdoms).length);
  const living = Object.values(realm.settlements).reduce((a, s) => a + s.population, 0);
  const rate = affairs.length / years / Math.max(1, living);
  out.push({ name: "affairs-rare", phase: "N45", ok: rate < 0.02, detail: `${affairs.length} affairs in ${years.toFixed(1)} years among ~${living} people (${(rate * 1000).toFixed(2)} per thousand a year)` });

  // The commonest of some kinds, for a bound's detail: "120 cult, 40 affair".
  const topOf = (xs: string[]): string => {
    const m = new Map<string, number>();
    for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, n]) => `${n} ${k}`).join(", ");
  };
  // ---- N46 ----
  const secrets = store.records.list("secret");
  const openSecrets = secrets.filter((x) => x.ended === null);
  // A faith kept hidden under a hunt (faith/day.ts: one a devout household of another faith where the crown persecutes) is the state of the
  // living, not a pile: it closes when its keeper dies, cools or leaves the faith, or the hunt ends, so it is counted apart from the 5%
  // (2026-12-22, seed 6: 516 of 1,231 open secrets were hidden faiths, the rest 715 of a 1,179 line). Coven oaths still count.
  const hiddenFaith = (x: { id: string }) => x.id.startsWith("sec:cult:") && !x.id.includes(":coven:");
  const counted = openSecrets.filter((x) => !hiddenFaith(x));
  out.push({ name: "secrets-bounded", phase: "N46", ok: counted.length <= Math.max(50, living * 0.05), detail: `${counted.length} secrets kept among ~${living} people (${topOf(counted.map((x) => String((x.data as { what?: string }).what ?? "?")))}), and ${openSecrets.length - counted.length} faiths hidden from a hunt` });
  const demands = store.records.list("demand");
  out.push({ name: "blackmail-rare", phase: "N46", ok: demands.length / years <= Math.max(10, living * 0.004), detail: `${demands.length} demands in ${years.toFixed(1)} years` });
  const court = peekCourt(realm);
  const struck = (court?.plots ?? []).filter((p) => p.end?.how === "struck");
  // ---- N47 ----
  const dens = store.records.list<{ thefts: number; arrests: number; ranks: Record<string, string> }>("den");
  const thefts = dens.reduce((a, d) => a + d.data.thefts, 0);
  const seasons = Math.max(1, day / 12);
  const perK = (thefts / seasons / Math.max(1, living)) * 1000;
  out.push({ name: "crime-band", phase: "N47", ok: perK < 60, detail: `${thefts} thefts in ${seasons.toFixed(0)} seasons (${perK.toFixed(1)} per thousand people a season)` });
  const wiped = dens.filter((d) => d.data.arrests > 0 && Object.keys(d.data.ranks).length === 0);
  out.push({ name: "guilds-survive-crackdowns", phase: "N47", ok: dens.length === 0 || wiped.length < dens.length, detail: `${wiped.length} of ${dens.length} dens emptied by arrests` });
  // ---- N48 ----
  const cases = store.records.list<{ verdict?: string; parts?: Array<[string, number]> }>("case", (c) => c.ended !== null && !!c.data.parts);
  const strong = cases.filter((c) => (c.data.parts ?? []).filter(([, v]) => v > 0).reduce((a, [, v]) => a + v, 0) >= 3);
  const convicted = strong.filter((c) => c.data.verdict === "guilty");
  out.push({ name: "justice-not-random", phase: "N48", ok: strong.length < 5 || convicted.length / strong.length >= 0.6, detail: `${convicted.length} of ${strong.length} strong cases convicted` });
  const hanged = realm.stats.sentence_hanging ?? 0;
  out.push({ name: "executions-bounded", phase: "N48", ok: hanged / years / ks <= 6, detail: `${hanged} hangings in ${years.toFixed(1)} years (${hanged / years / ks > 6 ? topOf(store.recentEvents({ limit: 20000, minImportance: 6 }).filter((e) => e.kind === "sentence" && / was hanged for /.test(e.details)).map((e) => e.details.split(" was hanged for ")[1]!)) : ""})` });
  // ---- N50 ----
  const faith = peekFaith(realm);
  const facs = faithFactions(realm);
  // A faith is wiped out when an established one is gone. A splinter that never got its charter (dissolved with the charter still on it:
  // too few would pledge within the year) never was a faith of its own, and one folded into another of its creed lives on there.
  const faithsWiped = Object.keys(faith?.faiths ?? {}).filter((id) => {
    const f = realm.factions[id];
    return f?.dissolved !== undefined && f.dissolved <= day - year && !f.charter && !f.mergedInto;
  });
  out.push({ name: "faiths-persist", phase: "N50", ok: !faith || faithsWiped.length === 0, detail: `${facs.length} faiths living, ${Object.keys(faith?.faiths ?? {}).length} ever${faithsWiped.length ? `; wiped out: ${faithsWiped.map((id) => realm.factions[id]!.name).slice(0, 4).join(", ")}` : ""}` });
  // N74: tithes don't pile up without end in any faith's coffer.
  const richest = facs.slice().sort((a, b) => b.wealth - a.wealth)[0];
  const overLine = facs.filter((f) => f.wealth > Math.max(6000, (f.rows ?? 0) * 25));
  const tithesOk = overLine.length === 0;
  out.push({ name: "tithes-band", phase: "N74", ok: tithesOk, detail: `${realm.stats.tithes ?? 0} copper tithed in all; the richest faith holds ${richest ? `${richest.wealth} (${richest.name}, a flock of ${richest.rows ?? 0})` : "nothing"}${overLine.length ? `; over the line: ${overLine.slice(0, 3).map((f) => `${f.name} ${f.wealth} (${f.kind}, a flock of ${f.rows ?? 0})`).join(", ")}` : ""}` });
  // ---- N76 ----
  const liveKs = Object.values(realm.kingdoms).filter((k) => !k.fallen);
  const spread = (xs: number[]) => (xs.length < 2 ? 0 : Math.max(...xs) - Math.min(...xs));
  const startPiety = Object.values(realm.kingdoms).filter((k) => !k.founded).map((k) => bornPiety(realm, k));
  const endPiety = liveKs.map((k) => pietyOf(realm, k.id));
  // The end is judged only while four or more crowns stand: three survivors can be alike by chance (2026-12-17: a ten-year run where
  // three crowns fell left three of 0.76-0.81, from 0.76 apart at the start). The start is always judged.
  out.push({ name: "piety-varies", phase: "N76", ok: liveKs.length < 2 || (spread(startPiety) >= 0.3 && (liveKs.length < 4 || spread(endPiety) >= 0.3)), detail: `piety spans ${spread(startPiety).toFixed(2)} at the start and ${spread(endPiety).toFixed(2)} now across ${liveKs.length} kingdoms (${liveKs.map((k) => `${k.name} ${pietyOf(realm, k.id).toFixed(2)}`).slice(0, 8).join(", ")})` });
  const powers = liveKs.map((k) => powerEntry(realm, k.id)).filter((e): e is NonNullable<typeof e> => !!e && e.faith !== null);
  // 20 since 2026-12-17 (was 30): churches now give their surplus away each season (faith/life.ts, N74's tithes-band), so the coffer
  // part of their power (up to 10 of 100) no longer piles up in the rich ones; ten-year runs then spread 23-29 (flock and clergy
  // alone). A realm whose churches all stood alike would spread under 10.
  out.push({ name: "church-power-varies", phase: "N76", ok: powers.length < 2 || spread(powers.map((e) => e.power)) >= 20, detail: `church power spans ${spread(powers.map((e) => e.power)).toFixed(0)} across ${powers.length} kingdoms (${liveKs.map((k) => `${k.name} ${Math.round(powerEntry(realm, k.id)?.power ?? 0)}`).slice(0, 8).join(", ")})` });
  const rebukes = Object.entries((realm.society?.rebukes ?? {}) as Record<string, number>);
  const worst = rebukes.sort((a, b) => b[1] - a[1])[0];
  out.push({ name: "rebukes-answered", phase: "N76", ok: !worst || worst[1] <= 2, detail: `${realm.stats.faith_rebukes ?? 0} rebukes in all; the most one ruler heard on one law is ${worst?.[1] ?? 0}` });
  const omens = (realm.news ?? []).filter((n) => n.kind === "omen").length;
  out.push({ name: "omens-rare", phase: "N50", ok: (faith?.omens.length ?? 0) <= 24, detail: `${faith?.omens.length ?? 0} omens kept, ${omens} in the news` });
  const persecutions = store.records.list("case", (c) => (c.data as { crime?: string }).crime === "heresy").length;
  out.push({ name: "persecution-bounded", phase: "N50", ok: persecutions / years <= Math.max(20, living * 0.01), detail: `${persecutions} heresy cases in ${years.toFixed(1)} years` });
  // ---- N51 ----
  // The magic state keeps every mage ever made (divinations and enchanted things name them), the dead too: the cap is on the living.
  const mages = Object.entries(peekMagic(realm)?.mages ?? {}).filter(([id]) => realm.figures[id]?.alive).map(([, m]) => m);
  const battle = mages.filter((m) => m.role === "battle").length;
  const battleCap = Math.max(3, Object.keys(realm.settlements).length / 4);
  out.push({ name: "magic-not-dominant", phase: "N51", ok: battle <= battleCap, detail: `${mages.length} living mages of the realm, ${battle} of them battle mages (cap ${Math.floor(battleCap)}); a battle mage adds at most 15% to a side` });
  // Mages' guilds and hiring (2026-12-04): at most one guild a city or capital, and never more than two hired mages a crown a war.
  const mageGuilds = Object.values(realm.factions).filter((f) => f.trade === "mages" && f.dissolved === undefined);
  const cities = Object.values(realm.settlements).filter((s) => !s.abandoned && (s.kind === "city" || s.kind === "capital")).length;
  const hiredNow = (peekMagic(realm)?.hired ?? []).filter((h) => h.until >= day);
  const perWar = new Map<string, number>();
  for (const h of hiredNow) perWar.set(`${h.party}:${h.war}`, (perWar.get(`${h.party}:${h.war}`) ?? 0) + h.rows.length);
  out.push({ name: "mage-guilds-bounded", phase: "N51", ok: mageGuilds.length <= cities && [...perWar.values()].every((n) => n <= 2), detail: `${mageGuilds.length} mages' guilds for ${cities} cities and capitals (${mageGuilds.filter((g) => !g.charter).length} chartered); ${hiredNow.reduce((a, h) => a + h.rows.length, 0)} guild mages serving in wars, ${(peekMagic(realm)?.hired ?? []).length} hires on record` });
  // Rogue mages and covens (2026-12-05): a few a crown, never more.
  const st51 = peekMagic(realm);
  const roguesLive = Object.values(st51?.rogues ?? {}).filter((r) => !r.ended).length;
  const covensLive = (st51?.covens ?? []).filter((c) => !c.ended);
  const crowns = Math.max(1, Object.values(realm.kingdoms).filter((k) => !k.fallen).length);
  out.push({ name: "rogues-rare", phase: "N51", ok: roguesLive <= 2 * crowns + 2 && covensLive.length <= crowns && covensLive.every((c) => c.members.length <= 8), detail: `${roguesLive} rogue mages at large and ${covensLive.length} covens (${covensLive.reduce((a, c) => a + c.members.length, 0)} sworn) across ${crowns} crowns; ${(st51?.casts ?? []).length} recent casts chosen` });
  const hunts = store.records.list("case", (c) => (c.data as { crime?: string }).crime === "sorcery").length;
  out.push({ name: "witch-hunts-rare", phase: "N51", ok: hunts / years <= Math.max(6, living * 0.002), detail: `${hunts} sorcery cases in ${years.toFixed(1)} years (${topOf(store.records.list<{ accuser?: string }>("case", (c) => (c.data as { crime?: string }).crime === "sorcery").map((c) => (c.id.split(":").length > 3 ? "hunt" : "a school burned or a rogue")))})` });
  out.push({ name: "assassinations-rare", phase: "N46", ok: struck.length / ks / years <= 0.34, detail: `${struck.length} rulers murdered in ${years.toFixed(1)} years across ${ks} kingdoms` });

  // ---- N52 (bounds added by N70) ----
  const fabs = store.records.list<{ by: string; investigated?: { found?: string } }>("fabrication");
  const oldFabs = fabs.filter((f) => f.since < day - year);
  const stillSpreading = oldFabs.filter((f) => f.ended === null);
  out.push({ name: "rumours-die-out", phase: "N52", ok: oldFabs.length < 4 || stillSpreading.length / oldFabs.length <= 0.5, detail: `${stillSpreading.length} of ${oldFabs.length} rumours older than a year still spreading` });
  const mineLooked = fabs.filter((f) => f.data.by === "player" && f.data.investigated);
  const traced = mineLooked.filter((f) => f.data.investigated!.found === "player");
  out.push({ name: "player-rumours-traced", phase: "N52", ok: mineLooked.length < 5 || (traced.length / mineLooked.length >= 0.1 && traced.length / mineLooked.length <= 0.9), detail: `${traced.length} of ${mineLooked.length} of the player's investigated rumours traced back to them` });
  // ---- N53 ----
  const mixes = Object.values((realm.society?.cultureMix ?? {}) as Record<string, Mix>);
  const swamped = mixes.filter((m) => Object.values(m.mix).reduce((a, v) => a + v, 0) >= 1);
  const cultures = new Set(Object.values(realm.kingdoms).filter((k) => !k.fallen).map((k) => cultureOfKingdom(realm, k.id)?.template).filter(Boolean));
  out.push({ name: "cultures-distinct", phase: "N53", ok: cultures.size >= Math.min(2, ks) && (mixes.length === 0 || swamped.length / mixes.length <= 0.5), detail: `${cultures.size} kinds of culture among ${ks} kingdoms; ${swamped.length} of ${mixes.length} mixing places taken over by their neighbours' ways` });
  // ---- N54 ----
  const peoples = peoplesOf(realm);
  if (peoples) {
    // Every home of another people that's a place (B1 adds one per settled, hive or wandering people), and every crown of theirs.
    const homes = [peoples.warren, peoples.herd, ...Object.values(peoples.placed?.settlements ?? {}).flat()].filter((x): x is string => !!x).map((id) => realm.settlements[id]).filter((x) => !!x);
    const gone = homes.filter((x) => x!.abandoned || x!.population <= 0);
    const crowns = [peoples.orcs, peoples.dwarves, ...Object.values(peoples.placed?.kingdoms ?? {})].filter((x): x is string => !!x).map((id) => realm.kingdoms[id]).filter((x) => !!x);
    const fallen = crowns.filter((k) => k!.fallen);
    // How a crown came to an end, from the realm's news where it is still kept: "day 300: The Orc Dominion is no more: ...".
    const howFell = (name: string): string => {
      const n = realm.news.filter((x) => x.text.startsWith(`${name} is no more`) || (x.text.includes(name) && /is no more|has fallen|ended/.test(x.text))).at(-1);
      return n ? ` [day ${n.day}: ${n.text.slice(0, 140)}]` : "";
    };
    out.push({ name: "peoples-survive", phase: "N54", ok: gone.length === 0 && fallen.length < Math.max(1, crowns.length), detail: `${gone.length} of ${homes.length} homes of other peoples emptied${gone.length ? ` (${gone.slice(0, 3).map((x) => `${x!.name}, ${x!.species ?? "?"}: ${x!.population} people, ${x!.abandoned ? `given up ${JSON.stringify(x!.abandoned).slice(0, 80)}` : "none left"}${x!.fallen ? `, fallen to a ${x!.fallen.to}` : ""}`).join("; ")})` : ""}; ${fallen.length} of ${crowns.length} of their crowns fallen${fallen.length ? ` (${fallen.map((k) => `${k!.name}${howFell(k!.name)}`).join(", ")})` : ""}` });
    const burns = (realm.news ?? []).filter((n) => n.kind === "dragon" && /burned/.test(n.text));
    const bySeason = new Map<string, number>();
    // Per dragon (a large realm has up to three): at most one place burned a season by any one of them.
    for (const n of burns) {
      const key = `${Math.floor(n.day / seasonDays())}:${n.text.split(" the dragon")[0]}`;
      bySeason.set(key, (bySeason.get(key) ?? 0) + 1);
    }
    out.push({ name: "dragon-burns-rarely", phase: "N54", ok: Math.max(0, ...bySeason.values()) <= 1, detail: `${burns.length} places burned by a dragon in the news kept, at most ${Math.max(0, ...bySeason.values())} by one dragon in a season` });
  }
  // ---- N55 ----
  const over: string[] = [];
  for (const a of peekArmies(realm)) for (const [site, n] of Object.entries(a.raised)) {
    // Against the place's people when the levy was laid, where kept: a place that lost people since (fled the war, a plague) did not
    // send more than its share (seed 10: 8 sent from a place of 99 now).
    const pop = Math.max(realm.settlements[site]?.population ?? 0, a.levyPop?.[site] ?? 0);
    // The fighting-age are about three in ten; the heaviest levy takes one in ten of them, so a fifth of them is the ceiling.
    if (n > Math.max(1, Math.ceil(pop * 0.3 * 0.2))) over.push(`${site} (${n} of ${pop})`);
  }
  out.push({ name: "levies-bounded", phase: "N55", ok: over.length === 0, detail: over.length === 0 ? `${peekArmies(realm).length} armies, every levy under a fifth of the fighting-age` : `levies over a fifth of the fighting-age: ${over.slice(0, 5).join(", ")}` });
  const serving = store.records.list<SoldierData>("soldier", (s) => s.data.status === "serving");
  // Soldiers go home in their home place's own day (war/armies.ts). A place whose people are worked out only when something touches it
  // (one a journey reached, outside the live places) is as of its last day worked out: judged by that day, not the realm's, the war may
  // not have ended there yet. It sends them home when it is next caught up, the same as if it had run every day.
  const stale = serving.filter((s) => {
    const w = realm.wars.find((x) => x.id === s.data.war);
    const asOf = s.site ? Math.min(day, store.people.seq(s.site).stepped || day) : day;
    return !w || (w.end !== undefined && asOf - w.end > 2);
  });
  out.push({ name: "nobody-serves-an-ended-war", phase: "N55", ok: stale.length === 0, detail: `${serving.length} soldiers serving, ${stale.length} of them in a war that ended` });

  // ---- N56 ----
  const bands = store.records.list<{ grew: number }>("band");
  const risings = bands.filter((b) => b.status === "won" || b.status === "crushed");
  const perKingdomYear = risings.length / ks / years;
  const places = Object.values(realm.settlements).filter((x) => !x.way && !x.abandoned).length;
  const roseAt = new Set(risings.map((b) => b.site));
  out.push({ name: "revolts-not-constant", phase: "N56", ok: perKingdomYear <= 6 && (years < 4 || roseAt.size <= Math.max(3, places * 0.5)), detail: `${risings.length} risings in ${years.toFixed(1)} years (${perKingdomYear.toFixed(2)} a kingdom a year), in ${roseAt.size} of ${places} places` });
  // As of the place's own last day: a place nobody has lived in since (not on the player's way, no journey through it) has not yet
  // had the days in which its band would fade, and dissolves it when it is next caught up, as the soldiers above go home.
  const idle = bands.filter((b) => b.ended === null && Math.min(day, (b.site && store.people.seq(b.site).stepped) || day) - b.data.grew > year + 4);
  out.push({ name: "bands-dissolve", phase: "N56", ok: idle.length === 0, detail: `${bands.filter((b) => b.ended === null).length} bands sworn, ${idle.length} idle for more than a year` });
  // ---- N58 ----
  const curfews = Object.values(realm.kingdoms).filter((k) => !k.fallen && k.policy?.curfew?.value === "dusk" && day - k.policy.curfew.since > 2 * year);
  out.push({ name: "policies-swing", phase: "N58", ok: curfews.length === 0, detail: curfews.length === 0 ? "no kingdom under curfew for more than two years" : `under curfew for two years: ${curfews.map((k) => k.name).join(", ")}` });
  // ---- N59 ----
  const runs = store.records.list("runaway");
  const slaves = Object.values(realm.kingdoms).some((k) => k.laws.slavery);
  const escapesPerYear = runs.length / years;
  out.push({ name: "escapes-band", phase: "N59", ok: !slaves || escapesPerYear <= Math.max(10, living * 0.004), detail: `${runs.length} escapes in ${years.toFixed(1)} years; ${runs.filter((r) => r.status === "sheltered").length} sheltered, ${runs.filter((r) => r.status === "caught" || r.status === "returned").length} caught or returned` });
  // ---- N60 ----
  const eco = peekEcology(realm);
  if (eco) {
    // A stock near nothing needs a cause: people (or fights) took four fifths of the land's whole capacity of it or more, or (for a predator) its prey
    // went first or was held down by people's hunting (they took more than the land's whole capacity of it), and the pack starved.
    const bare: string[] = [];
    for (const r of Object.values(eco.regions)) {
      for (const g of [...PREY, ...PREDATORS]) {
        const low = r.low?.[g];
        if (!low || low.share > 0.01 || r.cap[g] < 1) continue;
        const preyGone = (PREDATORS as readonly string[]).includes(g) && PREY.some((p) => (r.low?.[p]?.share ?? 1) < 0.1 || (r.cap[p] >= 1 && (r.taken?.[p] ?? 0) >= r.cap[p]));
        // Most of it (four fifths) is cause enough: the wolves and foxes take the rest (2026-12-17: a town's hunters took 21.2 deer of a
        // land that holds 22.7 in two years, and the deer went).
        const caused = (r.taken?.[g] ?? 0) >= r.cap[g] * 0.8 || preyGone;
        if (!caused) bare.push(`${g} at ${r.site}`);
      }
    }
    out.push({ name: "no-extinction-without-cause", phase: "N60", ok: bare.length === 0, detail: bare.length === 0 ? `${Object.keys(eco.regions).length} regions; nothing gone without heavy draws` : `gone without cause: ${bare.slice(0, 6).join(", ")}` });
    const series = eco.series.slice(1);
    const span = (g: "deer" | "wolves") => {
      const xs = series.map((p) => p[g] ?? 0);
      return { min: Math.min(...xs), max: Math.max(...xs), first: xs[0] ?? 0 };
    };
    const deer = span("deer");
    const wolves = span("wolves");
    const moves = (x: { min: number; max: number }) => x.max > x.min * 1.05;
    const sane = (x: { max: number; first: number }) => x.max <= Math.max(1, x.first) * 3;
    out.push({ name: "cycles-exist", phase: "N60", ok: series.length < 8 || (moves(deer) && moves(wolves) && sane(deer) && sane(wolves)), detail: `deer ${deer.min}–${deer.max}, wolves ${wolves.min}–${wolves.max} over ${series.length} seasons` });
  }
  // ---- N61 ----
  const epi = peekEpidemics(realm);
  if (epi) {
    const stuck = epi.outbreaks.filter((o) => o.ended === undefined && day - o.since > 2 * year);
    out.push({ name: "outbreaks-burn-out", phase: "N61", ok: stuck.length === 0, detail: `${epi.outbreaks.length} outbreaks kept, ${epi.outbreaks.filter((o) => o.ended === undefined).length} open, ${stuck.length} open for more than two years${stuck.length ? ` (${stuck.slice(0, 3).map((o) => `${o.disease} at ${o.site} since day ${o.since}: E ${Math.round((o.E ?? 0) * 10) / 10}, I ${Math.round((o.I ?? 0) * 10) / 10} of ${realm.settlements[o.site]?.population ?? "?"}${realm.settlements[o.site]?.fallen ? ", fallen" : ""}`).join("; ")})` : ""}` });
    const dead = epi.outbreaks.reduce((a, o) => a + o.dead, 0);
    const perYear = dead / years / Math.max(1, living);
    out.push({ name: "plague-not-apocalypse", phase: "N61", ok: perYear <= 0.02, detail: `${Math.round(dead)} dead of outbreaks in ${years.toFixed(1)} years among ~${living} people (${(perYear * 100).toFixed(2)}% a year)` });
  }
  // ---- N62 ----
  const dis = peekDisasters(realm);
  if (dis) {
    const killed = realm.stats.disaster_dead ?? 0;
    const perYearDead = killed / years / Math.max(1, living);
    out.push({ name: "disasters-not-apocalypse", phase: "N62", ok: perYearDead <= 0.005, detail: `${killed} dead of fires, floods and mines in ${years.toFixed(1)} years (${(perYearDead * 100).toFixed(3)}% a year)` });
    const places = Object.values(realm.settlements).filter((s) => !s.abandoned && !s.way).length;
    const fires = realm.stats.fires ?? 0;
    out.push({ name: "fires-bounded", phase: "N62", ok: fires / years / Math.max(1, places) <= 0.3, detail: `${fires} fires in ${years.toFixed(1)} years over ${places} places` });
    const stuck = dis.list.filter((d) => d.kind === "collapse" && d.ended === undefined && day - d.day > 10);
    out.push({ name: "collapses-end", phase: "N62", ok: stuck.length === 0, detail: `${dis.list.filter((d) => d.kind === "collapse").length} collapses kept, ${stuck.length} with miners still down after ten days` });
  }
  // ---- N63 ----
  const ex = peekExplore(realm);
  if (ex) {
    const founded = Object.values(realm.settlements).filter((s) => s.founded);
    const first = Object.values(realm.settlements).filter((s) => !s.founded && !s.way).length;
    // The map grows, slowly: no more than a new place a year for every ten old ones.
    out.push({ name: "settling-slow", phase: "N63", ok: founded.length / years <= Math.max(1, first / 10), detail: `${founded.length} places founded in ${years.toFixed(1)} years (${first} first places)` });
    const empty = founded.filter((s) => s.abandoned).length;
    out.push({ name: "hamlets-take", phase: "N63", ok: founded.length < 3 || empty <= founded.length / 2, detail: `${empty} of ${founded.length} founded places given up` });
    const stuck = Object.values(ex.finds).filter((f) => f.road && f.road.done === undefined && day - f.road.start > f.road.days + 2);
    out.push({ name: "roads-finish", phase: "N63", ok: stuck.length === 0, detail: `${Object.values(ex.finds).filter((f) => f.road).length} roads built to finds, ${stuck.length} overdue` });
  }
  // ---- N64 ----
  // ---- N78 ----
  {
    const ks = Object.values(realm.kingdoms).filter((k) => !k.fallen);
    const atWar = (id: string) => realm.wars.some((w) => w.end === undefined && [...w.attackers, ...w.defenders].includes(`k:${id}`));
    let worst = { gap: 0, pair: "", at: 0, rest: 0 };
    let pairs = 0;
    let far = 0;
    for (const a of ks) for (const b of ks) {
      if (a === b || atWar(a.id) || atWar(b.id)) continue;
      pairs++;
      const rest = standingTies(realm, a.id, b.id, day).sum;
      const gap = Math.abs((a.opinion[b.id] ?? 0) - rest);
      if (gap > 30) far++;
      if (gap > worst.gap) worst = { gap, pair: `${a.name} of ${b.name}`, at: a.opinion[b.id] ?? 0, rest };
    }
    // A raid or a peace moves a pair far from its ties for a season or two while it drifts back, so a single pair off is news, not a
    // fault: the bound holds when most pairs (three in four) rest within 30 of their ties (the first cut asked it of every pair, and a
    // two-year run failed on one raid's grudge). Opinion drifts at most 0.2-0.3 a day, so the first opinions (rolled, not from the ties) and
    // a new kingdom's hate take a few years to settle: the bound is judged from four years on.
    const young = years < 4;
    out.push({ name: "ties-explain-opinion", phase: "N78", ok: young || far <= pairs / 4, detail: `${pairs} pairs outside war, ${far} more than 30 from their ties; the furthest is ${worst.pair || "none"} by ${Math.round(worst.gap)}${worst.pair ? ` (opinion ${Math.round(worst.at)}, ties ${Math.round(worst.rest)})` : ""}${young ? " (not judged under four years)" : ""}` });
    // Wars a crown fights to take back a town its runaways seized (N59) are risings put down, not wars between crowns.
    // Only wars between crowns: N78's ties are between crowns, and a crown crushing its rebels, a town breaking away or a crown
    // wanting a town back are risings put down (ten-year runs: seed 7 had 31 wars, 22 of them these). They are told in the detail.
    const retake = realm.stats.wars_retake ?? 0;
    const crownWar = (w: (typeof realm.wars)[number]) => [...w.attackers, ...w.defenders].every((p) => p.startsWith("k:"));
    const wars = realm.wars.filter(crownWar).length;
    const civil = realm.wars.length - wars;
    const perDecade = wars / Math.max(0.1, years / 10);
    out.push({ name: "wars-bounded", phase: "N78", ok: years < 5 || perDecade <= BASELINE_WARS_MOST() * 1.2 + 1, detail: `${wars} wars in ${years.toFixed(1)} years (${perDecade.toFixed(1)} a decade; seeds before the ties 4–20, mean ${BASELINE_WARS()}); ${civil} more against rebels and towns${retake ? ` (${retake} to take back towns runaways seized)` : ""}; by cause: ${warCauses(realm)}` });
    const succ = realm.wars.filter((w) => w.end === undefined && w.aim && w.aim.kind !== "border").length;
    out.push({ name: "succession-wars-rare", phase: "N78", ok: succ <= 1, detail: `${succ} wars of succession going now` });
  }
  const nk = peekKingdoms(realm);
  if (nk) {
    const now = standing(realm);
    out.push({ name: "kingdom-cap", phase: "N64", ok: now <= config.maxKingdoms, detail: `${now} kingdoms standing (cap ${config.maxKingdoms}); ${nk.born.length} born in play, ${Object.keys(nk.waiting).length} free cities waiting` });
    out.push({ name: "new-kingdoms-rare", phase: "N64", ok: nk.born.length <= Math.max(2, years / 3), detail: `${nk.born.length} kingdoms founded in ${years.toFixed(1)} years` });
    const old = nk.born.filter((b) => day - b.day >= 10 * year);
    out.push({ name: "kingdoms-survive-sometimes", phase: "N64", ok: old.length < 3 || old.some((b) => !b.ended || b.ended.day - b.day >= 10 * year), detail: `${old.length} founded a decade or more ago, ${old.filter((b) => !b.ended || b.ended.day - b.day >= 10 * year).length} lasted a decade` });
  }
  // ---- N68 ----
  const lg = peekLegends(realm);
  if (lg) {
    out.push({ name: "legends-rare", phase: "N68", ok: lg.legends.length / years <= 12 && lg.eras.length <= Math.ceil(years) + 1, detail: `${lg.legends.length} legends and ${lg.eras.length} eras in ${years.toFixed(1)} years` });
    const variants = lg.songs.filter((x) => x.variant > 0);
    const lost = variants.filter((x) => {
      const l = lg.legends.find((y) => y.id === x.legend);
      return !!l && x.facts.actor !== l.facts.actor && x.facts.place !== l.facts.place;
    });
    out.push({ name: "songs-drift-not-explode", phase: "N68", ok: lost.length <= variants.length / 2, detail: `${variants.length} drifted songs; ${lost.length} lost both who and where` });
  }
  // ---- N75 ----
  out.push(...checkRuleBounds(realm));
  // ---- N76 steps 3-5 ----
  out.push(...checkCrownBounds(realm));
  return out;
}

/** N65–N67's bounds, on the player (a long run with a scripted player, or a test's). */
export function checkPlayerWorldBounds(realm: Realm, p: PlayerState): SocietyBound[] {
  const out: SocietyBound[] = [];
  const r = p.repute;
  if (r) {
    // No more than a few people setting out to find the player in any week (not a queue at the door).
    const byWeek = new Map<number, number>();
    for (const s of r.seekers) byWeek.set(Math.floor(s.day / 7), (byWeek.get(Math.floor(s.day / 7)) ?? 0) + 1);
    const most = Math.max(0, ...byWeek.values());
    out.push({ name: "visitors-bounded", phase: "N67", ok: most <= SEEK.perWeek, detail: `${r.seekers.length} seekers; at most ${most} in a week (cap ${SEEK.perWeek})` });
    // Word of a deed is never stronger away than where it was done: a place with no deeds of its own sees at most half of every place's own view.
    const cap = Object.values(r.at).reduce((a, x) => a + Math.abs(x.trust) + Math.abs(x.fear), 0) * ECHO() + 0.5;
    const worst = Object.entries(r.view).find(([site, v]) => !r.at[site] && Math.abs(v.trust) + Math.abs(v.fear) > cap);
    out.push({ name: "reputation-local", phase: "N67", ok: !worst, detail: worst ? `${realm.settlements[worst[0]]?.name} thinks more of the player's deeds than where they were done` : `${Object.keys(r.view).length} places with word of the player; none stronger than where the deeds were done` });
  }
  const bz = p.life?.business;
  if (bz && bz.ledger.length >= 14) {
    const takings = bz.ledger.reduce((a, l) => a + l.takings, 0);
    const costs = bz.ledger.reduce((a, l) => a + l.wages + l.tax, 0);
    const wellRun = bz.employees.length > 0 && bz.employees.every((e) => e.owed === 0);
    out.push({ name: "business-viable", phase: "N66", ok: !wellRun || takings > costs, detail: `${bz.ledger.length} days: takings ${takings}, wages and tax ${costs}${wellRun ? "" : " (not well run: no hands, or wages owed)"}` });
  }
  return out;
}

/** The realm's wars by what started them, for wars-bounded's detail: "12 a casus belli, 6 an old hatred, 4 against rebels". */
function warCauses(realm: Realm): string {
  const kinds: Array<[RegExp, string]> = [
    [/^holy war/, "holy war"],
    [/an old hatred/, "old hatred"],
    [/had long planned it/, "long planned"],
    [/^to strike first/, "pre-emptive"],
    [/ covets /, "covets a seat"],
    [/ means to take back /, "take back a seat"],
    [/ has had enough of /, "had enough"],
    [/ moves to crush /, "crush rebels"],
    [/ broke away$/, "breakaway"],
    [/ wants .* back$/, "want a town back"],
    [/was taken by runaways/, "runaways"],
    [/has called its banners/, "the player"],
  ];
  const m = new Map<string, number>();
  for (const w of realm.wars) {
    const kind = kinds.find(([re]) => re.test(w.cause))?.[1] ?? (w.aim ? `casus belli: ${w.aim.kind}` : "casus belli");
    m.set(kind, (m.get(kind) ?? 0) + 1);
  }
  const byKind = [...m.entries()].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${n} ${k}`).join(", ") || "none";
  // The crown longest at war, and its wars in order (war-not-permanent names only the crown and its longest peace).
  const days = new Map<string, number>();
  for (const w of realm.wars) for (const p of [...w.attackers, ...w.defenders]) if (p.startsWith("k:")) days.set(p, (days.get(p) ?? 0) + ((w.end ?? realm.day) - w.start));
  const most = [...days.entries()].sort((a, b) => b[1] - a[1])[0];
  if (!most) return byKind;
  const its = realm.wars.filter((w) => [...w.attackers, ...w.defenders].includes(most[0])).sort((a, b) => a.start - b.start);
  const kind = (w: (typeof realm.wars)[number]) => kinds.find(([re]) => re.test(w.cause))?.[1] ?? (w.aim ? `casus belli: ${w.aim.kind}` : "casus belli");
  return `${byKind}; ${most[0].slice(2)} longest at war (${most[1]} days): ${its.slice(-14).map((w) => `${w.start}-${w.end ?? "now"} ${kind(w)}${w.attackers.includes(most[0]) ? "" : " (def)"}`).join(", ")}`;
}
