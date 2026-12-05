import { config } from "../../config.js";
import type { LifeCtx, SiteStep } from "../people/step.js";
import { crimeSecrets, servantsLearn } from "./sources.js";
import { useDay } from "./use.js";
import { parseDeath } from "../people/death.js";
import { seasonDays } from "../weather.js";
import type { SecretData } from "./model.js";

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
 * every secret ever made stayed open, and a long run held one for every ten people. Deaths are judged as of the place's own day.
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
    if (!out && !gone) continue;
    store.records.end(sec.id, day, out ? "exposed" : "buried");
    n++;
  }
  return n;
}
