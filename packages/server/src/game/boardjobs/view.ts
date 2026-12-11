import type { SocietyAction, SocietyRow } from "@garden-of-eden/shared";
import type { NpcPersona, NpcState, PlayerState } from "../../npc/types.js";
import type { WorldStore } from "../db.js";
import { formatMoney } from "../money.js";
import type { SavedWorld } from "../save.js";
import { playerFactionOf } from "../unrest/player.js";
import { expulsionOf } from "./expel.js";
import { BOARD, championDay, CHAMPION_JOB, CURE_JOB, cureHerb, ERRAND_JOB, FACTION_KINDS, PLEA_JOB, RESCUE_JOB } from "./model.js";
import { peekEpidemics } from "../epidemic/model.js";
import { peekDisasters } from "../disaster/model.js";
import { rescueWhat } from "./post.js";

/**
 * The society panel's rows for the board jobs here (boardjobs/): each cure, rescue or champion's job up, with "Take it"; the one the
 * player holds, with how to do it; and, for a leader of a faction, "Send your people" on a cull, cure or rescue. A view only: it changes
 * nothing.
 */

interface ViewHost {
  world: SavedWorld;
  store?: WorldStore | undefined;
  agents?: Record<string, { persona: NpcPersona; state: NpcState }>;
}

const act = (id: string, label: string, op: string, o: { args?: Record<string, string | number>; enabled?: boolean; why?: string; danger?: boolean } = {}): SocietyAction => ({
  id: `society:${id}`,
  label,
  op,
  enabled: o.enabled ?? true,
  ...(o.args ? { args: o.args } : {}),
  ...(o.why ? { why: o.why } : {}),
  ...(o.danger ? { danger: true } : {}),
});

export function boardJobRows(h: ViewHost, site: string, held: boolean): SocietyRow[] {
  const realm = h.world.realm;
  const store = h.store;
  if (!realm || !store) return [];
  const p: PlayerState = h.world.player;
  const day = h.world.day;
  const out = expulsionOf(p.grade, day);
  const band = playerFactionOf(realm, p);
  const rows: SocietyRow[] = [];
  const jobs = store.jobs.list((j) => j.site === site && (j.status === "open" || (j.status === "held" && j.holder === "player")) && (j.kind === CURE_JOB || j.kind === RESCUE_JOB || j.kind === CHAMPION_JOB || j.kind === ERRAND_JOB || j.kind === PLEA_JOB)).sort((a, b) => a.id.localeCompare(b.id));
  for (const j of jobs.slice(0, 6)) {
    const mine = j.holder === "player";
    const actions: SocietyAction[] = [];
    if (!mine) actions.push(act(`boardjob:${j.id}`, "Take the job", "boardjob", { args: { job: j.id }, enabled: !held && !out, why: out ? `The guild has put you out until day ${out.until}` : `Paid ${formatMoney(j.reward)} by the place when it's done` }));
    else if (j.kind === CURE_JOB) {
      const o = (peekEpidemics(realm)?.outbreaks ?? []).find((x) => x.id === j.target);
      const herb = o ? cureHerb(o.disease) : "kingsroot";
      const have = p.inventory[herb] ?? 0;
      actions.push(act(`cure:${j.id}`, `Hand over the ${herb}`, "cure", { enabled: !held && have >= BOARD.cureQty, why: have >= BOARD.cureQty ? "The sick are nursed with it for days" : `You have ${have} of the ${BOARD.cureQty} wanted` }));
    } else if (j.kind === RESCUE_JOB) {
      const d = (peekDisasters(realm)?.list ?? []).find((x) => x.id === j.target);
      const what = d ? rescueWhat(d, day) : null;
      if (what && what !== "collapse") actions.push(act(`rescue:${j.id}`, what === "flood" ? "Wade in and help" : "Clear the ash", "rescue", { enabled: !held, why: "A day's hard work; a strength check" }));
    } else if (j.kind === ERRAND_JOB) {
      actions.push(act(`errand:${j.id}`, j.target === "vermin" ? "Go after the rats" : j.target === "patrol" ? "Walk the roads" : "Carry the loads", "errand", { enabled: !held, why: j.target === "vermin" ? "Half a day's work; an agility check" : j.target === "patrol" ? "A day on the roads; an endurance check, and it can hurt" : "Half a day's work; a strength check" }));
    }
    else if (j.kind === PLEA_JOB) {
      actions.push(act(`plea:${j.id}`, /healer/i.test(j.title) ? "See to the sick" : "Keep the beasts off", "plea", { enabled: !held, why: "A day's work; the harder it is, the more strength it takes" }));
    }
    if (!mine && band && FACTION_KINDS.has(j.kind)) actions.push(act(`factionjob:${j.id}`, "Send your people", "factionjob", { args: { job: j.id }, enabled: !held, why: "Those loyal enough go; the pay is the band's" }));
    const how = mine ? (j.kind === CHAMPION_JOB ? ` (yours: be in the square on day ${championDay(j.id)}, and win)` : j.kind === RESCUE_JOB && j.target && (peekDisasters(realm)?.list ?? []).find((x) => x.id === j.target)?.kind === "collapse" ? " (yours: dig with them)" : " (yours)") : "";
    rows.push({ text: `On the board [${j.tier}]: ${j.title}, ${formatMoney(j.reward)}${how}.`, actions });
  }
  // A faction leader may also send their people on a cull here.
  if (band) {
    for (const j of store.jobs.list((x) => x.site === site && x.status === "open" && x.kind === "cull" && !x.ref).slice(0, 3)) rows.push({ text: `On the board: ${j.title}, ${formatMoney(j.reward)}.`, actions: [act(`factionjob:${j.id}`, "Send your people", "factionjob", { args: { job: j.id }, enabled: !held, why: "Those loyal enough go; the pay is the band's" })] });
  }
  if (out) rows.push({ text: `The adventurers' guild has put you out until day ${out.until} for ${out.crime.replace(/_/g, " ")}.` });
  return rows;
}
