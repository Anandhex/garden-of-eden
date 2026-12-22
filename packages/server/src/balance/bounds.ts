import { HEAVY_PER_DAY, HEAVY_PER_KINGDOM, MAX_FACTIONS } from "../game/realm/director.js";
import type { Sample } from "./sample.js";

/**
 * Long-run bounds (N22 decision 1): data with code checks, each tagged with the phase that added it. A phase that adds a
 * system adds its bounds here in the same commit. Bands are checked after the warm-up year, so the generator's starting
 * state doesn't trip them. Each band's comment records what was measured when it was set, and when (plans README §22):
 * bounds are a net against regressions, not a design target. When one fails, tune the answers (relief, lords, bounties,
 * hunters, patrols), not a hard cap.
 */
export interface BoundCtx {
  daysPerYear: number;
  seed: number;
}

export interface LongBound {
  id: string;
  phase: string;
  describe: string;
  check(series: Sample[], ctx: BoundCtx): { ok: boolean; detail: string };
}

export interface BoundResult {
  id: string;
  phase: string;
  ok: boolean;
  detail: string;
}

/** The samples after the warm-up year. */
const afterYear = (series: Sample[], ctx: BoundCtx) => {
  const first = series[0]?.day ?? 1;
  const late = series.filter((s) => s.day - first >= ctx.daysPerYear);
  return late.length > 0 ? late : series.slice(-1);
};

/** The director's cap, with the fifth over it that splits are seen to reach before it thins them. */
const FACTION_CEILING = Math.ceil(MAX_FACTIONS * 1.2);

const DIRECTOR_YEAR = 0.4;
const DIRECTOR_SEASON = 0.12;

const pct = (n: number) => `${Math.round(n * 100)}%`;

export const BOUNDS: LongBound[] = [
  {
    id: "no-kingdom-extinct",
    phase: "N22",
    describe: "every starting kingdom still holds a place at the end",
    check: (series) => {
      const first = series[0];
      const last = series.at(-1);
      if (!first || !last) return { ok: true, detail: "no samples" };
      // A crown folded into another by a royal marriage (N64) lives on in the union: it isn't wiped out.
      const gone = Object.keys(first.kingdoms).filter((k) => first.kingdoms[k]!.alive && !last.kingdoms[k]?.alive && !last.kingdoms[k]?.united);
      return { ok: gone.length === 0, detail: gone.length === 0 ? `${Object.keys(last.kingdoms).length} kingdoms all standing` : `fell: ${gone.join(", ")}` };
    },
  },
  {
    id: "kingdoms-within-cap",
    phase: "N22",
    describe: "no more than 12 kingdoms at any time",
    check: (series) => {
      const most = Math.max(0, ...series.map((s) => Object.keys(s.kingdoms).length));
      return { ok: most <= 12, detail: `at most ${most}` };
    },
  },
  {
    // Measured 2026-10-24 (seeds 1-3, slice, 2 years): the realm's people within -12%..+4% of the start.
    id: "population-band",
    phase: "N22",
    describe: "after year 1, total population stays within ±50% of the start",
    check: (series, ctx) => {
      const start = series[0]?.population ?? 0;
      const late = afterYear(series, ctx);
      const lo = Math.min(...late.map((s) => s.population));
      const hi = Math.max(...late.map((s) => s.population));
      const ok = start === 0 || (lo >= start * 0.5 && hi <= start * 1.5);
      return { ok, detail: `start ${start}, after year 1 ${lo}..${hi} (${pct(lo / Math.max(1, start) - 1)}..${pct(hi / Math.max(1, start) - 1)})` };
    },
  },
  {
    // Measured 2026-10-24 (seeds 1-3, slice, 5 years): mean food 74..98 after year 1, hunger at most 2 days running. Granaries
    // run nearly full under the old food formula; N26G's harvests should bring the mean down, and this band with it. Food tops out at 100, so the
    // ceiling only catches a world where nothing is ever eaten.
    id: "food-band",
    phase: "N22",
    describe: "mean food 30..99.5 after year 1, and no place below 15 for more than a year running",
    check: (series, ctx) => {
      const late = afterYear(series, ctx);
      const lo = Math.min(...late.map((s) => s.food.mean));
      const hi = Math.max(...late.map((s) => s.food.mean));
      const run = new Map<string, number>();
      let worst = 0;
      let who = "";
      for (const s of series) {
        for (const id of [...run.keys()]) if (!s.starving.includes(id)) run.delete(id);
        for (const id of s.starving) {
          const n = (run.get(id) ?? 0) + 1;
          run.set(id, n);
          if (n > worst) [worst, who] = [n, id];
        }
      }
      const ok = lo >= 30 && hi <= 99.5 && worst <= ctx.daysPerYear;
      return { ok, detail: `mean food ${lo.toFixed(0)}..${hi.toFixed(0)}; longest hunger ${worst} days${who ? ` (${who})` : ""}` };
    },
  },
  {
    id: "prosperity-band",
    phase: "N22",
    describe: "mean prosperity 25..85 after year 1",
    check: (series, ctx) => {
      const late = afterYear(series, ctx);
      const lo = Math.min(...late.map((s) => s.prosperity.mean));
      const hi = Math.max(...late.map((s) => s.prosperity.mean));
      return { ok: lo >= 25 && hi <= 85, detail: `mean prosperity ${lo.toFixed(0)}..${hi.toFixed(0)}` };
    },
  },
  {
    id: "war-not-permanent",
    phase: "N22",
    describe: "no war lasts more than 3 years, and every kingdom has a year of peace at a stretch",
    check: (series, ctx) => {
      const longest = Math.max(0, ...series.map((s) => s.longestWar));
      // The longest run of peace each kingdom had.
      const kings = Object.keys(series[0]?.kingdoms ?? {});
      const peace = kings.map((k) => {
        let run = 0;
        let best = 0;
        for (const s of series) {
          run = s.kingdoms[k]?.atWar ? 0 : run + 1;
          best = Math.max(best, run);
        }
        return { k, best };
      });
      const worst = peace.sort((a, b) => a.best - b.best)[0];
      const needPeace = series.length > 4 * ctx.daysPerYear; // a short run may not hold a whole year of peace
      const ok = longest <= 3 * ctx.daysPerYear && (!needPeace || !worst || worst.best >= ctx.daysPerYear);
      return { ok, detail: `longest war ${longest} days; least peace ${worst ? `${worst.best} days running (${worst.k})` : "n/a"}` };
    },
  },
  {
    // Measured 2026-10-24 (seeds 1-3, 5 years): 16..26 factions (splits can pass the director's cap of 24 for a while), guilds 62..70% (each trade's guild and its splits), gangs 17%.
    // N13's worry was outlaws and rebels multiplying, so the half-share rule is for them; guilds are held by the cap.
    id: "factions-band",
    phase: "N22",
    describe: `active factions between 3 and ${FACTION_CEILING} after year 1; no outlaw, rebel or cult kind above half`,
    check: (series, ctx) => {
      const late = afterYear(series, ctx);
      const lo = Math.min(...late.map((s) => s.factions));
      const hi = Math.max(...late.map((s) => s.factions));
      const wild = new Set(["gang", "rebels", "cult"]);
      const worst = Math.max(0, ...late.flatMap((s) => Object.entries(s.factionsByKind).filter(([k]) => wild.has(k)).map(([, n]) => n / Math.max(1, s.factions))));
      const peak = late.find((s) => s.factions === hi);
      // The sample where a wild kind was biggest, to tell gangs from rebels from cults and when.
      const share = (s: (typeof late)[number]) => Math.max(0, ...Object.entries(s.factionsByKind).filter(([k]) => wild.has(k)).map(([, n]) => n / Math.max(1, s.factions)));
      const worstAt = late.find((s) => share(s) === worst);
      const worstKinds = worstAt && worst > 0.5 ? `; at its worst (day ${worstAt.day}): ${Object.entries(worstAt.factionsByKind).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${n} ${k}`).join(", ")}` : "";
      const kinds = peak ? Object.entries(peak.factionsByKind).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${n} ${k}`).join(", ") : "";
      return { ok: lo >= 3 && hi <= FACTION_CEILING && worst <= 0.5, detail: `${lo}..${hi} factions (cap ${FACTION_CEILING}); the biggest kind is ${pct(worst)}${kinds ? `; at the most (day ${peak!.day}): ${kinds}` : ""}${worstKinds}` };
    },
  },
  {
    // Plans README section 24: coin is moved, never made. Rounding in old code may leave a copper or two; nothing more.
    id: "coin-conserved",
    phase: "N26F-J",
    describe: "the realm's coin changes only by what was minted less what was sunk",
    check: (series) => {
      const worst = series.reduce((w, s) => (Math.abs(s.coin.unaccounted) > Math.abs(w.coin.unaccounted) ? s : w), series[0]!);
      const tolerance = Math.max(10, (worst?.coin.total ?? 0) * 0.001);
      return { ok: !worst || Math.abs(worst.coin.unaccounted) <= tolerance, detail: worst ? `worst on day ${worst.day}: ${worst.coin.unaccounted} copper unaccounted of ${worst.coin.total}` : "no samples" };
    },
  },
  {
    // N26F decision 14 / N26I: packs grow, but never past three times their cap.
    id: "packs-band",
    phase: "N26F-J",
    describe: "no pack larger than three times its cap",
    check: (series) => {
      const worst = Math.max(0, ...series.map((s) => s.packs.worstOverCap));
      return { ok: worst <= 3, detail: `the largest pack was ${worst.toFixed(2)}× its cap` };
    },
  },
  {
    // N26I: no more than a tenth of places fallen at once.
    id: "fallen-band",
    phase: "N26F-J",
    describe: "no more than a tenth of places held by beasts or bandits at once",
    check: (series) => {
      const worst = series.reduce((w, s) => Math.max(w, s.fallen / Math.max(1, s.places + s.fallen)), 0);
      return { ok: worst <= 0.1, detail: `at worst ${pct(worst)} of places had fallen` };
    },
  },
  // ---- N71: upkeep and neglect. ----
  {
    id: "care-band",
    phase: "N71",
    describe: "after year 1, no more than a third of lived-in places are filthy at once",
    check: (series, ctx) => {
      const late = afterYear(series, ctx).filter((s) => s.care);
      const at = late.reduce<Sample | undefined>((w, s) => (!w || s.care!.filthy / Math.max(1, s.places) > w.care!.filthy / Math.max(1, w.places) ? s : w), undefined);
      const worst = at ? at.care!.filthy / Math.max(1, at.places) : 0;
      const mean = late.length > 0 ? late.reduce((a, s) => a + s.care!.mean, 0) / late.length : 0;
      const why = Object.entries(at?.care?.why ?? {}).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${n} ${k}`).join(", ");
      return { ok: worst <= 1 / 3, detail: `at worst ${pct(worst)} of places filthy${at ? ` (day ${at.day}: ${why})` : ""}; mean care ${Math.round(mean)}` };
    },
  },
  // ---- N105: everything needs something (first cut 2026-12-16, not yet measured over ten years: loose bands to be tightened). ----
  {
    id: "homes-kept",
    phase: "N105",
    describe: "after year 1, no more than a tenth of homes stand with a part fallen in, and homes are on the whole neither ruined nor new",
    check: (series, ctx) => {
      const late = afterYear(series, ctx).filter((s) => s.homes && s.homes.count > 0);
      if (late.length === 0) return { ok: true, detail: "no homes counted (SUPPLY=off or no store)" };
      const worst = late.reduce((w, s) => Math.max(w, s.homes!.fallen / s.homes!.count), 0);
      const lo = Math.min(...late.map((s) => s.homes!.mean));
      const hi = Math.max(...late.map((s) => s.homes!.mean));
      return { ok: worst <= 0.1 && lo >= 30 && hi <= 95, detail: `at worst ${pct(worst)} of homes fallen in; mean soundness ${lo}..${hi}` };
    },
  },
  // ---- N69: offices, treasuries and renown (measured 2026-11-02, seed 1, slice; see each band). ----
  {
    id: "offices-filled",
    phase: "N69",
    describe: "after year 1, under a tenth of posts stand empty for more than a season",
    check: (series, ctx) => {
      const late = afterYear(series, ctx).filter((s) => s.office);
      const worst = late.reduce((w, s) => Math.max(w, s.office!.emptyLong / Math.max(1, s.office!.posts)), 0);
      return { ok: worst < 0.1, detail: `at worst ${pct(worst)} of posts empty past a season` };
    },
  },
  {
    id: "treasury-bounded",
    phase: "N69",
    describe: "after year 1, fewer than a tenth of places (villages and up) have bare coffers for a whole year, and the richest treasury grows less than fourfold a year",
    check: (series, ctx) => {
      const late = afterYear(series, ctx).filter((s) => s.office);
      if (late.length === 0) return { ok: true, detail: "no samples" };
      // A place bare on a day of tax and wages is ordinary; bare a whole year running is a place nobody can run.
      const run = new Map<string, number>();
      let bare = 0;
      for (const s of late) {
        const today = new Set(s.office!.bare ?? []);
        for (const id of [...run.keys()]) if (!today.has(id)) run.delete(id);
        for (const id of today) run.set(id, (run.get(id) ?? 0) + 1);
        bare = Math.max(bare, [...run.values()].filter((n) => n >= ctx.daysPerYear).length / Math.max(1, s.office!.treasuries));
      }
      const years = Math.max(1, (late.at(-1)!.day - late[0]!.day) / ctx.daysPerYear);
      const growth = Math.pow(late.at(-1)!.office!.maxTreasury / Math.max(1, late[0]!.office!.maxTreasury), 1 / years);
      return { ok: bare < 0.1 && growth < 4, detail: `at worst ${pct(bare)} bare; the richest grew ${growth.toFixed(2)}× a year` };
    },
  },
  {
    id: "embezzlement-rare",
    phase: "N69",
    describe: "skimming in under a fifth of the coffers at once",
    check: (series) => {
      const worst = series.filter((s) => s.office).reduce((w, s) => Math.max(w, s.office!.skimming / Math.max(1, s.office!.coffers)), 0);
      return { ok: worst < 0.2, detail: `at worst ${pct(worst)} of keepers skimming` };
    },
  },
  {
    id: "guild-sizes",
    phase: "N69",
    describe: "no chartered guild under its minimum past a season; the median guild has 4 or more members (figures and townsfolk), and no chartered guild (a trade's customary body aside) holds a quarter of the people where it has halls",
    check: (series) => {
      const withOffice = series.filter((s) => s.office);
      const under = Math.max(0, ...withOffice.map((s) => s.office!.underMinLong));
      const last = withOffice.at(-1)?.office;
      const sizes = last?.guildSizes ?? [];
      const mid = sizes.length / 2;
      const median = sizes.length === 0 ? 0 : sizes.length % 2 === 1 ? sizes[Math.floor(mid)]! : (sizes[mid - 1]! + sizes[mid]!) / 2;
      const share = last?.guildShare ?? 0;
      // The plan's 4..15 was for figures alone; townsfolk members (every merchant of a city) make the big guilds big, and how big depends on
      // where they have halls: a league with seven halls in capitals has hundreds (measured 2026-11-02, seed 3, slice, 2 years: 83 and 299,
      // barely grown from year 1). So the ceiling is a share of the people where a guild stands, not a number: a quarter, since a village's
      // farmers' association rightly holds many of its farmers (seed 2, 2 years: 26 of Frostcross's 189, 14%), and a runaway would pass it.
      return { ok: under === 0 && (sizes.length === 0 || median >= 4) && share < 0.25, detail: `${under} under their minimum past a season; median guild ${median} (of ${sizes.length}); the largest holds ${pct(share)} of the people where it has halls` };
    },
  },
  {
    id: "renown-spread",
    phase: "N69",
    describe: "renown is not bunched at −100, 0 or 100; leaders' support has a spread",
    check: (series, ctx) => {
      const late = afterYear(series, ctx).filter((s) => s.office);
      const last = late.at(-1)?.office;
      if (!last) return { ok: true, detail: "no samples" };
      const edges = last.atEdges / Math.max(1, last.figures);
      const zero = last.atZero / Math.max(1, last.figures);
      return { ok: edges < 0.1 && zero < 0.3 && (last.leaders < 5 || last.supportSd > 0), detail: `${pct(edges)} at the ends, ${pct(zero)} at 0; support ${last.supportMean.toFixed(1)} ± ${last.supportSd.toFixed(1)}` };
    },
  },
  {
    id: "renown-centred",
    phase: "N69",
    describe: "mean renown within −10..+25 and under 15% of figures at −30 or below",
    check: (series, ctx) => {
      const late = afterYear(series, ctx).filter((s) => s.office);
      const last = late.at(-1)?.office;
      if (!last) return { ok: true, detail: "no samples" };
      const low = last.below30 / Math.max(1, last.figures);
      return { ok: last.renownMean >= -10 && last.renownMean <= 25 && low < 0.15, detail: `mean ${last.renownMean.toFixed(1)}, ${pct(low)} at −30 or below${last.renownShape ? ` (${last.renownShape})` : ""}` };
    },
  },
  {
    id: "epithets-rare",
    phase: "N69",
    describe: "under a third of leaders hold a repute epithet at once; in a run of five years or more both good and bad ones occur",
    check: (series, ctx) => {
      const late = afterYear(series, ctx).filter((s) => s.office);
      const worst = late.reduce((w, s) => Math.max(w, s.office!.withEpithet / Math.max(1, s.office!.leaders)), 0);
      const long = (series.at(-1)?.day ?? 0) - (series[0]?.day ?? 0) >= 5 * ctx.daysPerYear;
      const good = Math.max(0, ...late.map((s) => s.office!.good));
      const bad = Math.max(0, ...late.map((s) => s.office!.bad));
      return { ok: worst < 1 / 3 && (!long || (good > 0 && bad > 0)), detail: `at worst ${pct(worst)} of leaders; good ${good}, bad ${bad}` };
    },
  },
  {
    id: "splits-after-defeat",
    phase: "N69",
    describe: "under one split per faction per two years",
    check: (series, ctx) => {
      const first = series[0];
      const last = series.at(-1);
      if (!first || !last) return { ok: true, detail: "no samples" };
      const years = Math.max(1, (last.day - first.day) / ctx.daysPerYear);
      const facs = series.reduce((a, s) => a + s.factions, 0) / series.length;
      const rate = ((last.splits ?? 0) - (first.splits ?? 0)) / Math.max(1, facs) / (years / 2);
      return { ok: rate < 1, detail: `${rate.toFixed(2)} splits per faction per two years` };
    },
  },
  {
    // The plan asked for 80% of places pushed every season; that is out of reach (a push needs a candidate: a need, a danger, a quiet
    // place with means). Measured 2026-12-09 (seeds 1-3, 2 years, ~46 places, ~3 pushes a day): 64-74% of places pushed in the second
    // year, 17-48% in a season; over 10 years seeds 1-10 fell to 46-54% (places grow and fall). Set a net under that: 40% a year, 12% a season.
    id: "director-busy",
    phase: "N72",
    describe: "after the first season, over the last year at least 40% of lived places are pushed by the director, each season at least 12%, and heavy pushes stay under their caps",
    check: (series, ctx) => {
      const season = Math.max(1, Math.floor(ctx.daysPerYear / 4));
      const first = series[0]?.day ?? 1;
      const late = series.filter((s) => s.director && s.day - first >= season).slice(-ctx.daysPerYear);
      if (late.length < ctx.daysPerYear - 1) return { ok: true, detail: "run too short" };
      const heavy = Math.max(0, ...late.map((s) => s.director!.heavy));
      const heavyK = Math.max(0, ...late.map((s) => s.director!.heavyKingdom));
      const places = Math.max(1, late.at(-1)!.places);
      const year = new Set(late.flatMap((s) => s.director!.pushed)).size / places;
      const shares: number[] = [];
      for (let i = 0; i + season <= late.length; i += season) shares.push(new Set(late.slice(i, i + season).flatMap((s) => s.director!.pushed)).size / places);
      const worst = Math.min(...shares);
      return { ok: year >= DIRECTOR_YEAR && worst >= DIRECTOR_SEASON && heavy <= HEAVY_PER_DAY() && heavyK <= HEAVY_PER_KINGDOM(), detail: `${pct(year)} of places pushed in the last year, ${pct(worst)} in the quietest season; heavy at most ${heavy} a day, ${heavyK} in a kingdom` };
    },
  },
];

export function checkAll(series: Sample[], ctx: BoundCtx, only?: string): BoundResult[] {
  return BOUNDS.filter((b) => !only || b.id === only).map((b) => ({ id: b.id, phase: b.phase, ...b.check(series, ctx) }));
}
