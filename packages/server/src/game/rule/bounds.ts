import { config } from "../../config.js";
import type { Realm } from "../realm/types.js";
import { seasonDays } from "../weather.js";
import { bodiesOf, sitting } from "./council.js";
import { peekRuleState, ruleOf } from "./model.js";

/**
 * N75's bounds, on the realm as it stands (`npm run sim:years` runs them through the society bounds): each names what it keeps the sim from.
 * `capital-held` and `crown-not-headless` read the longest stretch the watch (`watchDay`, each day) saw a capital outside its kingdom or a
 * kingdom with no head, so a gap that closed before the end of the run still counts.
 */
export interface RuleBound {
  name: string;
  phase: string;
  ok: boolean;
  detail: string;
}

/** The days a vote may be late (a week). */
export const VOTE_SLACK = 7;

/** Each day: how long a standing kingdom's capital has been outside it, and how long it has had no head (the longest of each is kept). */
export function watchDay(realm: Realm, day: number): void {
  const rs = peekRuleState(realm);
  if (!rs) return;
  const watch = (rs.watch ??= { since: {}, worst: { capital: 0, headless: 0 } });
  for (const k of Object.values(realm.kingdoms)) {
    for (const [kind, bad] of [["capital", !k.fallen && realm.settlements[k.capital]?.kingdom !== k.id], ["headless", !k.fallen && !k.ruler && sitting(realm, k.rule ?? {}).length === 0]] as const) {
      const key = `${kind}:${k.id}`;
      if (bad) {
        watch.since[key] ??= day;
        watch.worst[kind] = Math.max(watch.worst[kind], day - watch.since[key]!);
      } else delete watch.since[key];
    }
  }
}

const median = (xs: number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length === 0 ? 0 : s.length % 2 === 1 ? s[(s.length - 1) / 2]! : (s[s.length / 2 - 1]! + s[s.length / 2]!) / 2;
};

export function checkRuleBounds(realm: Realm): RuleBound[] {
  const rs = peekRuleState(realm);
  const day = realm.day;
  const year = config.daysPerYear;
  const years = Math.max(day / year, 1 / year);
  const season = seasonDays();
  const ks = Object.values(realm.kingdoms).filter((k) => !k.fallen);
  const out: RuleBound[] = [];
  if (!rs) return [{ name: "rule-varies", phase: "N75", ok: true, detail: "no kingdom's rule is written down yet" }];
  const worst = rs.watch?.worst ?? { capital: 0, headless: 0 };
  out.push({ name: "capital-held", phase: "N75", ok: worst.capital <= season, detail: `longest a standing kingdom's capital stood outside it: ${worst.capital} days (limit ${season})` });
  out.push({ name: "crown-not-headless", phase: "N75", ok: worst.headless <= season, detail: `longest a standing kingdom had no ruler, regent or council: ${worst.headless} days (limit ${season})` });
  const forms = new Map<string, number>();
  for (const k of ks) forms.set(ruleOf(realm, k).form, (forms.get(ruleOf(realm, k).form) ?? 0) + 1);
  out.push({ name: "rule-varies", phase: "N75", ok: ks.length < 2 || forms.size >= 2, detail: `forms of rule: ${[...forms].map(([f, n]) => `${f} ${n}`).join(", ") || "none"}` });
  // Reigns: judged from a decade on (a younger world has too few of them); counting the reigns still running.
  const lengths = rs.reigns.map((r) => ((r.to ?? day) - r.from) / year);
  const m = median(lengths);
  out.push({ name: "reigns-turn-over", phase: "N75", ok: years < 10 || (m >= 5 && m <= 40), detail: `${rs.reigns.length} reigns, median ${m.toFixed(1)} years${years < 10 ? " (not judged under ten years)" : ""}` });
  const late = rs.votes.filter((v) => Math.abs(v.held - v.due) > VOTE_SLACK);
  const overdue = bodiesOf(realm).filter((b) => b.h.nextVote !== undefined && day - b.h.nextVote > VOTE_SLACK);
  out.push({ name: "elections-held", phase: "N75", ok: late.length === 0 && overdue.length === 0, detail: `${rs.votes.length} votes held, ${late.length} more than a week off the day, ${overdue.length} overdue now` });
  const taken = realm.stats.thrones_taken ?? 0;
  const perDecade = ks.length > 0 ? taken / ks.length / (years / 10) : 0;
  out.push({ name: "pretenders-bounded", phase: "N75", ok: perDecade <= 1, detail: `${taken} pretenders took a throne in ${years.toFixed(1)} years over ${ks.length} kingdoms (${perDecade.toFixed(2)} a kingdom a decade)` });
  return out;
}
