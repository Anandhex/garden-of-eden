import type { PlayerState } from "../../npc/types.js";
import type { PersonRow } from "../../store/peopleStore.js";
import { streamFor, unitFor } from "../dice.js";
import { formatMoney } from "../money.js";
import { cullStrength } from "../market/day.js";
import { claim, complete, reopen } from "../market/jobs.js";
import { killPerson } from "../people/index.js";
import type { LifeCtx } from "../people/step.js";
import { lose } from "../realm/beasts.js";
import { transfer } from "../realm/ledger.js";
import { realmNews, tally } from "../realm/log.js";
import { note, playerFactionOf, type PlayerFactionState } from "../unrest/player.js";
import { CURE_JOB, FACTION_KINDS, RESCUE_JOB } from "./model.js";
import { cureDone, rescueDone, stillNeeded } from "./resolve.js";

/**
 * A player faction takes a board job (N57's "take a board job"): the player, leading a band, house or company, puts it on a cull, a
 * cure or a rescue on the board where they are. Each member weighs the order as for any other (loyalty, rank); those who go do it there
 * and then: a cull is a fight with the pack (fighting trades count for more), a cure is herbs found or bought (a trading house buys
 * them), a rescue is hands. Done, the place pays the faction's purse and those who went think better of the player; a cull gone wrong
 * may cost one of them their life. Delves are the guild's (its parties go down; a faction's people are townsfolk).
 */

const FIGHTING = new Set(["guard", "soldier", "hunter", "sellsword", "knight", "smith", "miner"]);
/** What one member adds: anyone a little, a fighting trade more. */
export const memberStrength = (r: Pick<PersonRow, "job">): number => (FIGHTING.has(r.job) ? 9 : 5);

/** Who goes when ordered (the same weighing as orders.ts): loyal enough, by their own lot. */
function whoGoes(ctx: LifeCtx, st: PlayerFactionState, jobId: string, day: number): PersonRow[] {
  return Object.keys(st.members)
    .sort()
    .map((id) => ctx.store.people.get(id))
    .filter((r): r is PersonRow => !!r && r.death === null && !r.away)
    .filter((r) => {
      const m = st.members[r.id]!;
      return unitFor(ctx.realm.seed, "pf-job", st.id, jobId, r.id, day) < (m.loyalty / 100) * (m.rank === "member" ? 1 : 1.2) + 0.2;
    });
}

export function orderBoardJob(ctx: LifeCtx, p: PlayerState, jobId: string, site: string, day: number): { ok: boolean; lines: string[]; went: string[] } {
  const { realm, store } = ctx;
  const st = playerFactionOf(realm, p);
  const fac = st ? realm.factions[st.id] : undefined;
  if (!st || !fac) return { ok: false, lines: ["You lead no band of your own."], went: [] };
  const j = store.jobs.job(jobId);
  if (!j || j.site !== site || !FACTION_KINDS.has(j.kind) || j.ref) return { ok: false, lines: ["That isn't a job on this board your people can take."], went: [] };
  if (j.status !== "open") return { ok: false, lines: ["Someone holds that job already."], went: [] };
  if (j.kind !== "cull" && !stillNeeded(realm, j, day)) return { ok: false, lines: ["There's nothing left to do for that one."], went: [] };
  const pack = j.kind === "cull" ? realm.packs[j.target ?? ""] : undefined;
  if (j.kind === "cull" && (!pack || pack.count < 2)) return { ok: false, lines: ["The beasts are gone already."], went: [] };
  const went = whoGoes(ctx, st, j.id, day);
  if (went.length === 0) return { ok: false, lines: ["Nobody comes."], went: [] };
  const holder = `f:${st.id}`;
  if (!claim(store, j.id, holder, day, { went: went.map((r) => r.id) })) return { ok: false, lines: ["Someone took it first."], went: [] };
  const rng = streamFor(realm.seed, "pf-board", st.id, j.id, day);
  const strength = went.reduce((a, r) => a + memberStrength(r), 0);
  let ok = false;
  let words = "";
  const fallen: string[] = [];
  if (j.kind === "cull") {
    ok = rng() < strength / (strength + cullStrength(realm, pack!));
    if (ok) {
      const n = Math.min(3, pack!.count - 1);
      lose(pack!, n, day, `culled by ${fac.name}`, `f:${st.id}`);
      words = `run down ${n} of the ${pack!.species}s`;
    } else if (rng() < 0.35) {
      const r = went[Math.floor(rng() * went.length)]!;
      if (killPerson(realm, store, r.id, { cause: "beast", day, note: `killed by the ${pack!.species}s, on ${fac.name}'s job` })) {
        fallen.push(r.name);
        delete st.members[r.id];
      }
    }
  } else if (j.kind === CURE_JOB) {
    ok = rng() < Math.min(0.95, 0.4 + 0.08 * went.length + (st.kind === "trading_house" ? 0.25 : 0));
    if (ok) ok = cureDone(realm, j, holder, fac.name, day);
    words = "brought the herbs for the sick";
  } else if (j.kind === RESCUE_JOB) {
    const r = rescueDone(realm, store, j, holder, fac.name, strength, day, rng);
    ok = r.ok;
    words = r.words;
  }
  const lines = [`${went.length} of ${fac.name} go: ${j.title.toLowerCase()}.`];
  if (ok) {
    const paid = j.giver?.startsWith("s:") ? transfer(realm, j.giver, holder, Math.min(j.reward, realm.settlements[j.giver.slice(2)]?.treasury ?? 0), `the job "${j.title}"`, undefined, day) : 0;
    complete(store, j.id, holder, day, `${fac.name} did it`);
    for (const r of went) if (st.members[r.id]) st.members[r.id]!.loyalty = Math.min(100, st.members[r.id]!.loyalty + 3);
    lines.push(`They ${words}. ${paid > 0 ? `${formatMoney(paid)} to ${fac.name}'s purse.` : "Nobody pays."}`);
    tally(realm, "board_jobs_by_factions");
    realmNews(realm, day, site, "faction", `${fac.name} took a job off the board at ${realm.settlements[site]?.name ?? "the place"} and saw to it: ${j.title.toLowerCase()}.`, 2, [fac.name]);
  } else {
    reopen(store, j.id, day, "failed", `${fac.name} failed${fallen.length > 0 ? `; ${fallen.join(" and ")} died` : ""}`, j.kind === "cull" ? (realm.packs[j.target ?? ""]?.count ?? 0) >= 2 : stillNeeded(realm, j, day));
    for (const m of Object.values(st.members)) m.loyalty = Math.max(0, m.loyalty - 2);
    lines.push(`It goes badly${fallen.length > 0 ? `: ${fallen.join(" and ")} did not come back` : ""}. The job is on the board again.`);
  }
  fac.rows = Object.keys(st.members).length;
  note(st, day, lines.join(" "));
  return { ok, lines, went: went.map((r) => r.id) };
}
