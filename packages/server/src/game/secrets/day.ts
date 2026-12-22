import { config } from "../../config.js";
import type { LifeCtx, SiteStep } from "../people/step.js";
import { crimeSecrets, servantsLearn } from "./sources.js";
import { useDay } from "./use.js";
import { parseDeath } from "../people/death.js";
import { seasonDays } from "../weather.js";
import { secretRef, type SecretData } from "./model.js";
import { beliefOf } from "../faith/model.js";
import { policyAt } from "../realm/policy.js";
import { peekCovens } from "../magic/rogue.js";

/** A place's secrets on a day (N46): hidden crimes become secrets, servants learn their masters', and demands and exposures follow. */
export function secretsSiteDay(ctx: LifeCtx, step: Pick<SiteStep, "site">, day: number): void {
  if (!config.society.secrets) return;
  crimeSecrets(ctx, step.site, day);
  if (day % 3 === 0) servantsLearn(ctx, step.site, day);
  useDay(ctx, step.site, day);
  if (day % seasonDays() === 0) fadeSecrets(ctx, step.site, day);
}

/**
 * Secrets that no longer hide anything are closed, once a season (N46's secrets-bounded): one out in the open for a season (everyone has
 * heard it; there's nothing left to sell or demand on it), and one whose people are all dead (it went to the grave with them). Before this
 * every secret ever made stayed open, and a long run held one for every ten people. Deaths are judged as of the place's own day. Also
 * one gone stale (`staleSecret`): an old petty crime, an affair long over, a cult its keeper has left.
 */
export function fadeSecrets(ctx: LifeCtx, site: string, day: number): number {
  const { store } = ctx;
  let n = 0;
  for (const sec of store.records.openAt<SecretData>("secret", site)) {
    const out = sec.data.exposed && day - sec.data.exposed.day >= seasonDays();
    const people = [sec.data.about, ...(sec.data.others ?? [])];
    const gone = people.every((id) => {
      if (id === "player") return false;
      const r = store.people.get(id);
      if (!r) return !ctx.realm.figures[id]?.alive;
      return r.death !== null && (parseDeath(r.death)?.day ?? 0) <= day;
    });
    const stale = !out && !gone && staleSecret(ctx, sec, day);
    if (!out && !gone && !stale) continue;
    store.records.end(sec.id, day, out ? "exposed" : stale ? "forgotten" : "buried");
    n++;
  }
  return n;
}

/** Years an unseen crime stays worth knowing, by its weight: a theft a year, a beating two, a killing for good (N46's secrets-bounded). */
const crimeYears = (weight: number): number => (weight <= 5 ? 1 : weight <= 8 ? 2 : Infinity);

/**
 * A kept secret nobody could use any more (2026-12-17: ten-year runs ended with 1,400-2,000 open secrets, crimes most, against N46's 5% of
 * the people, and blackmail on them past its bound): a petty crime long past (who would believe it, or care, after a year or two?), an
 * affair that ended over two years ago, a forbidden faith its keeper no longer holds. A killing, a true father or a plot never goes stale.
 */
function staleSecret(ctx: LifeCtx, sec: { id: string; since: number; data: SecretData & { ended?: unknown } }, day: number): boolean {
  const year = config.daysPerYear;
  const age = day - sec.since;
  switch (sec.data.what) {
    case "crime": {
      if (age > crimeYears(sec.data.weight) * year) return true;
      // Short of a killing, a crime that only its doer still knows of after a season, every witness dead or none ever, is lost.
      if (sec.data.weight >= 9 || age <= seasonDays()) return false;
      const own = new Set([sec.data.about, ...(sec.data.others ?? [])]);
      return !ctx.store.knowledge.holders(secretRef(sec.id)).some((k) => !own.has(k.who) && (k.who === "player" || ctx.store.people.get(k.who)?.death === null));
    }
    case "affair":
      // Over two years after it ended; or, still going, an open secret after three (half the street has guessed; nobody pays to hush it).
      return (!!sec.data.ended && age > 2 * year) || age > 3 * year;
    case "debt":
    case "bribe":
    case "gift":
      return age > 2 * year;
    case "cult": {
      // `sec:cult:<person>:<faith>` (faith/day.ts); a coven's oath is `sec:cult:<person>:coven:<rogue>:<day>` (magic/rogue.ts).
      const faith = sec.id.split(":")[3];
      // A coven's oath (its id `coven:<rogue>:<day>`) is nothing to hide once the coven has scattered or its keeper is no longer sworn
      // (2026-12-22, seed 6: 526 of 1,241 open secrets were faiths and oaths; an oath outlived its coven for good).
      if (faith === "coven") {
        const c = peekCovens(ctx.realm).find((x) => x.id === sec.id.split(":").slice(3).join(":"));
        return !c || !!c.ended || !c.members.includes(sec.data.about);
      }
      const f = faith ? ctx.realm.factions[faith] : undefined;
      if (!f) return false;
      if (f.dissolved !== undefined) return true;
      if (f.kind !== "cult" && f.kind !== "order") return false;
      const r = ctx.store.people.get(sec.data.about);
      if (!!r && beliefOf(r)?.faith !== faith) return true;
      // One whose faith has cooled goes along with the crown's church outwardly and keeps nothing worth hiding (as faith/day.ts gives no
      // secret to the lukewarm).
      if (!!r && age > seasonDays() && (beliefOf(r)?.devotion ?? 0) < 0.5) return true;
      // A faith no longer hunted where its keeper lives is kept openly, nothing to hide (2026-12-22, one seed: 521 of 1,343 open secrets
      // were faiths, past N46's line): a season after the hunt is called off, or where it is now the crown's own church.
      if (!r) return false;
      const site = String(r.site);
      return age > seasonDays() && (policyAt(ctx.realm, site, "heresy", day) !== "persecute" || policyAt(ctx.realm, site, "state_faith", day) === faith);
    }
    default:
      return false;
  }
}
