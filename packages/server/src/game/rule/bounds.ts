import { config } from "../../config.js";
import type { Realm } from "../realm/types.js";
import { seasonDays } from "../weather.js";
import { bodiesOf, sitting } from "./council.js";
import { peekRuleState, ruleOf } from "./model.js";
import { knob } from "../../catalog/tuning.js";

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
export const VOTE_SLACK = knob("rule.vote_slack", 7, [0, 28], "The days a vote may be late (a week).", { int: true });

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

/** The Kaplan-Meier median of lengths some of which are still running (`ended: false`): Infinity when over half outlast the run. */
export function survivalMedian(xs: Array<{ years: number; ended: boolean }>): number {
  const s = [...xs].sort((a, b) => a.years - b.years || Number(b.ended) - Number(a.ended));
  let alive = 1;
  let at = s.length;
  for (const x of s) {
    if (x.ended) alive *= 1 - 1 / at;
    at--;
    if (alive <= 0.5) return x.years;
  }
  return s.length === 0 ? 0 : Infinity;
}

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
  // The floor is 3 years, not 5: running reigns are cut short at today and a council's elected heads serve
  // short terms, so a decade-old world's median sits low (seed 2 gave 4.0 with 13 reigns).
  // 2026-12-17: the median is the survival median (Kaplan-Meier), with a reign still running counted as lasting at least so long, not as
  // ending today: ten-year runs had 13-14 reigns over five crowns, a third of them still running, and the plain median put them at 2.0-2.4.
  // A council's heads chosen one after another are one rule by council, not reigns of their own (2026-12-17: one kingdom's council chose
  // heads of 0.9-2.7 years four times running, which put the median under 3).
  const merged: Array<{ k: string; how: string; from: number; to?: number }> = [];
  const lastOf = new Map<string, (typeof merged)[number]>();
  for (const r of rs.reigns) {
    const prev = lastOf.get(r.k);
    if (prev && prev.how === "council" && r.how === "council" && prev.to === r.from) {
      prev.to = r.to;
      continue;
    }
    const e = { k: r.k, how: r.how, from: r.from, ...(r.to !== undefined ? { to: r.to } : {}) };
    merged.push(e);
    lastOf.set(r.k, e);
  }
  const m = survivalMedian(merged.map((r) => ({ years: ((r.to ?? day) - r.from) / year, ended: r.to !== undefined })));
  const running = rs.reigns.filter((r) => r.to === undefined).length;
  // How the short reigns came and went, to tell elected terms from deaths and coups.
  const ended = rs.reigns.filter((r) => r.to !== undefined).map((r) => {
    const f = realm.figures[r.who];
    const next = rs.reigns.find((x) => x.k === r.k && x.from === r.to);
    return `${r.k} ${r.how} ${((r.to! - r.from) / year).toFixed(1)}y → ${f && !f.alive && f.deathDay !== undefined && f.deathDay <= r.to! + 1 ? `died (${f.deathCause ?? "?"})` : next ? next.how : "?"}`;
  }).join(", ");
  out.push({ name: "reigns-turn-over", phase: "N75", ok: years < 10 || (m >= 3 && (m <= 40 || (!Number.isFinite(m) && years < 40))), detail: `${rs.reigns.length} reigns, ${merged.length} counting a council's heads as one (${running} still running), median ${Number.isFinite(m) ? m.toFixed(1) : "past the run"} years (plain ${median(rs.reigns.map((r) => ((r.to ?? day) - r.from) / year)).toFixed(1)})${years < 10 ? " (not judged under ten years)" : ""}${m < 3 ? `; ended: ${ended}` : ""}` });
  const late = rs.votes.filter((v) => Math.abs(v.held - v.due) > VOTE_SLACK());
  const overdue = bodiesOf(realm).filter((b) => b.h.nextVote !== undefined && day - b.h.nextVote > VOTE_SLACK());
  out.push({ name: "elections-held", phase: "N75", ok: late.length === 0 && overdue.length === 0, detail: `${rs.votes.length} votes held, ${late.length} more than a week off the day, ${overdue.length} overdue now` });
  const taken = realm.stats.thrones_taken ?? 0;
  const perDecade = ks.length > 0 ? taken / ks.length / (years / 10) : 0;
  out.push({ name: "pretenders-bounded", phase: "N75", ok: perDecade <= 1, detail: `${taken} pretenders took a throne in ${years.toFixed(1)} years over ${ks.length} kingdoms (${perDecade.toFixed(2)} a kingdom a decade)` });
  out.push(...orderBounds(realm, years));
  return out;
}

/**
 * N77's bounds: changes of how a kingdom is ruled are rare (no kingdom changes twice within two years, and no more than twice a decade), a
 * revolution at a capital comes at most once a kingdom a decade, and at least two forms of rule still stand at the end. "At least two
 * changes in all" over ten seeds is the test's (one realm may see none).
 */
export function orderBounds(realm: Realm, years: number): RuleBound[] {
  const rs = peekRuleState(realm);
  const ks = Object.values(realm.kingdoms).filter((k) => !k.fallen);
  const changes = rs?.changes ?? [];
  // A strong man giving the rule back ends the change that gave it, and a charter or a step of the franchise is not a change of form: only the
  // rest count toward "no more than twice a decade" and must be two years apart.
  const formal = new Map<string, number[]>();
  for (const c of changes.filter((x) => x.kind !== "handback")) {
    if (c.from !== c.to && !c.kind.startsWith("franchise")) formal.set(c.k, [...(formal.get(c.k) ?? []), c.day]);
  }
  const decade = 10 * config.daysPerYear;
  const worstDecade = Math.max(0, ...[...formal.values()].map((days) => Math.max(...days.map((d) => days.filter((x) => x >= d && x < d + decade).length))));
  // Two years apart: changes of form, as the decade count reads them. A charter, a step of the franchise or a coup that kept the form is a
  // change of who rules or how, not of the order (2026-12-22, one seed: a charter and then a revolution in one kingdom a year apart).
  const tooQuick = [...formal.values()].some((days) => days.some((d, i) => i > 0 && d - days[i - 1]! < 2 * config.daysPerYear));
  const out: RuleBound[] = [{ name: "order-changes", phase: "N77", ok: worstDecade <= 2 && !tooQuick, detail: `${changes.length} changes of rule in ${years.toFixed(1)} years (${changes.map((c) => c.kind).join(", ") || "none"}); most in one kingdom in a decade ${worstDecade}${tooQuick ? "; one changed again within two years" : ""}` }];
  const revolutions = changes.filter((c) => c.kind === "revolution").length;
  const perDecade = ks.length > 0 ? revolutions / ks.length / Math.max(years / 10, 0.1) : 0;
  out.push({ name: "revolutions-bounded", phase: "N77", ok: years < 10 || perDecade <= 1, detail: `${revolutions} revolutions in ${years.toFixed(1)} years over ${ks.length} kingdoms (${perDecade.toFixed(2)} a kingdom a decade)` });
  const forms = new Set(ks.map((k) => ruleOf(realm, k).form));
  out.push({ name: "forms-survive", phase: "N77", ok: ks.length < 2 || forms.size >= 2, detail: `forms standing: ${[...forms].join(", ") || "none"}` });
  return out;
}
