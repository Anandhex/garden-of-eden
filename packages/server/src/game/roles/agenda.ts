import { config } from "../../config.js";
import { adjustRel } from "../chatter/rel.js";
import type { WorldStore } from "../db.js";
import { unitFor } from "../dice.js";
import { PARTY_KINDS } from "../boardjobs/model.js";
import { expelledNow } from "../boardjobs/expel.js";
import { figurePower } from "../realm/figures.js";
import { travelDays } from "../realm/generate.js";
import { tally } from "../realm/log.js";
import type { Figure, Realm, RealmFaction } from "../realm/types.js";
import { recordLifeEvent } from "../people/events.js";
import { gradeIndex, gradeRecord, marketOf } from "../market/grades.js";
import { minMembers, memberCount } from "../office/members.js";
import { post } from "../market/jobs.js";
import { guildHands } from "./adventurers.js";
import { knob } from "../../catalog/tuning.js";

/**
 * Every head has an agenda (N73 step 5). Each day the head of a guild or an association picks one thing to do, scored in code from the
 * faction's state (N38 style, the parts kept on `fac.agenda` and in the event):
 * - **lead**: an adventurers' or hunters' head takes the hardest job near their hall that their people leave on the board, with the
 *   guild's best free hands (a party of their own, which the market's claims then send);
 * - **recruit**: go after members themselves (`fac.drive`: the faction's drive asks more often for three days);
 * - **books**: raise dues when the coffer runs low, ease them when it is full;
 * - **meet**: see another head in the hall's place (a guild master or the place's head) and come away on better terms (both remember;
 *   two guilds' stances warm).
 * The choice is an event of importance 3, for the master and the chronicles to give words to.
 */
export type AgendaKind = "lead" | "recruit" | "books" | "meet";

const LEAD_TRADES = new Set(["adventurers", "hunters"]);
const PARTY_JOBS = (kind: string) => kind === "cull" || kind === "delve" || PARTY_KINDS.has(kind);
const LOW = knob("roles.low", 200, [0, 800], "LOW in game/roles/agenda.ts", { int: true });
const FULL = knob("roles.full", 2000, [0, 8000], "FULL in game/roles/agenda.ts", { int: true });

interface Option {
  kind: AgendaKind;
  parts: Array<[string, number]>;
  act: () => { text: string; with?: string } | null;
}

const sum = (parts: Array<[string, number]>) => parts.reduce((t, [, v]) => t + v, 0);

/** Free hands of a guild at its seat: alive, home, not in a party, not put out. */
function freeHands(realm: Realm, store: WorldStore, f: RealmFaction, seat: string, head: Figure, day: number): Figure[] {
  const inParty = new Set(store.jobs.partyList((p) => p.disbanded === null).flatMap((p) => JSON.parse(p.members) as string[]));
  return guildHands(realm, f)
    .filter((x): x is Figure => !!x && x.id !== head.id && x.home === seat && !x.away && !inParty.has(x.id) && !expelledNow(realm, x.id, day))
    .sort((a, b) => figurePower(b) - figurePower(a) || a.id.localeCompare(b.id));
}

/**
 * A contract that comes out of a meeting (N73 step 7): an adventurers' or hunters' guild meeting the place's lord is paid by the place to
 * deal with the worst pack or dungeon within a day's reach of the hall, as a job on the hall's board (a fifth more than the market's own
 * posting, from the treasury, and only if nobody has a job up for it). Returns the words of it, or null.
 */
export function contractFrom(realm: Realm, store: WorldStore, f: RealmFaction, whom: Figure, place: Realm["settlements"][string] | undefined, day: number): string | null {
  if (!place || !LEAD_TRADES.has(f.trade ?? "") || place.treasury < 60 || whom.id !== place.leader) return null;
  const live = new Set(store.jobs.list((j) => j.status === "open" || j.status === "held").map((j) => j.target));
  const pack = Object.values(realm.packs)
    .filter((p) => p.count >= 2 && !live.has(p.id) && travelDays(realm, place.id, p.near) <= 1)
    .sort((a, b) => b.count / Math.max(1, b.cap) - a.count / Math.max(1, a.cap) || a.id.localeCompare(b.id))[0];
  if (!pack) return null;
  const near = realm.settlements[pack.near];
  const reward = Math.min(180, Math.floor(place.treasury * 0.06));
  if (!near || reward <= 0) return null;
  post(store, { id: `contract:${f.id}:${day}`, site: f.seat!, kind: "cull", giver: `s:${place.id}`, title: `Cull the ${pack.species.replace(/_/g, " ")}s near ${near.name} (contract agreed by ${whom.name} and ${f.name})`, target: pack.id, tier: pack.tier, reward, day });
  tally(realm, "meeting_contracts");
  return `${place.name} put up a cull of the ${pack.species.replace(/_/g, " ")}s near ${near.name}`;
}

/** The options a head has today. */
function optionsOf(realm: Realm, store: WorldStore, f: RealmFaction, head: Figure, day: number): Option[] {
  const seat = f.seat!;
  const out: Option[] = [];
  // Lead: the hardest job near the hall nobody has taken for two days.
  const inParty = store.jobs.partyList((p) => p.disbanded === null).some((p) => (JSON.parse(p.members) as string[]).includes(head.id));
  if (LEAD_TRADES.has(f.trade ?? "") && !head.away && !inParty) {
    const jobs = store.jobs.list((j) => j.status === "open" && PARTY_JOBS(j.kind) && j.posted <= day - 2 && travelDays(realm, seat, j.site) <= 2).sort((a, b) => gradeIndex(b.tier) - gradeIndex(a.tier) || a.id.localeCompare(b.id));
    const job = jobs[0];
    if (job) {
      const grade = gradeRecord(realm, head.id, { day }).g;
      out.push({
        kind: "lead",
        parts: [
          ["work left on the board", 0.25 + 0.05 * Math.min(4, jobs.length)],
          [`their grade ${grade} against ${job.tier}`, 0.12 * (gradeIndex(grade) - gradeIndex(job.tier))],
          ["their nerve", 0.2 * head.bravery],
        ],
        act: () => {
          const hands = freeHands(realm, store, f, seat, head, day).slice(0, 3);
          const id = `party${++marketOf(realm).next}`;
          const members = [head, ...hands];
          store.jobs.putParty({ id, leader: head.id, members: JSON.stringify(members.map((x) => x.id)), roles: JSON.stringify(Object.fromEntries(members.map((x) => [x.id, x.role === "hunter" ? "scout" : "fighter"]))), shares: "equal", formed: day, disbanded: null, record: JSON.stringify({ done: 0, failed: 0, deaths: 0, earned: 0 }) });
          return { text: `${head.name} gathered ${hands.length ? `${hands.length} of ${f.name}'s best` : "nobody but themselves"} to go after a job nobody took: ${job.title.toLowerCase()}` };
        },
      });
    }
  }
  // Recruit: under the minimum, chartering, or room on the rolls.
  const n = memberCount(realm, f);
  const min = minMembers(realm, f);
  out.push({
    kind: "recruit",
    parts: [
      ["short of members", n < min ? 0.6 : f.charter ? 0.5 : 0],
      ["a name to make", 0.15 * head.ambition],
      ["the rolls are full", n >= min * 3 ? -0.2 : 0],
    ],
    act: () => {
      f.drive = day + 3;
      return { text: `${head.name} went out to find members for ${f.name}` };
    },
  });
  // Books: a coffer running low or overflowing.
  const dues = f.dues ?? 0.05;
  out.push({
    kind: "books",
    parts: [
      ["the coffer", f.wealth < LOW() && dues < 0.1 ? 0.55 : f.wealth > FULL() && dues > 0.03 ? 0.35 : 0.05],
      ["a careful hand", 0.1 * (1 - head.greed)],
    ],
    act: () => {
      if (f.wealth < LOW() && dues < 0.1) {
        f.dues = Math.round((dues + 0.01) * 100) / 100;
        return { text: `${head.name} raised ${f.name}'s dues to ${Math.round(f.dues * 100)}%: the coffer was nearly bare` };
      }
      if (f.wealth > FULL() && dues > 0.03) {
        f.dues = Math.round((dues - 0.01) * 100) / 100;
        return { text: `${head.name} eased ${f.name}'s dues to ${Math.round(f.dues * 100)}%: the coffer was full` };
      }
      return { text: `${head.name} went over ${f.name}'s books` };
    },
  });
  // Meet: another guild's head in the same place, or the place's head.
  const others = Object.values(realm.factions)
    .filter((o) => o.id !== f.id && o.dissolved === undefined && o.leader && realm.figures[o.leader]?.alive && (o.seat === seat || o.branches.includes(seat)) && (o.kind === "guild" || o.kind === "association" || o.kind === "order"))
    .sort((a, b) => a.id.localeCompare(b.id));
  const place = realm.settlements[seat];
  const lord = place?.leader && realm.figures[place.leader]?.alive ? realm.figures[place.leader]! : undefined;
  const pick = others.length ? others[Math.floor(unitFor(realm.seed, "meet", f.id, day) * others.length)]! : undefined;
  const whom = pick ? realm.figures[pick.leader!]! : lord && lord.id !== head.id ? lord : undefined;
  if (whom) {
    out.push({
      kind: "meet",
      parts: [
        ["someone worth knowing", 0.2 + (pick ? 0.05 : 0.1)],
        ["ambition", 0.15 * head.ambition],
        ["cool terms", pick ? Math.max(0, -(f.stances[pick.id] ?? 0)) / 200 : 0],
      ],
      act: () => {
        const a = head.person ?? head.id;
        const b = whom.person ?? whom.id;
        // Feelings are kept only with chatter on (N37), like every other.
        if (config.chatter) {
          adjustRel(store, a, b, { trust: 3, respect: 2 }, day);
          adjustRel(store, b, a, { trust: 3, respect: 2 }, day);
        }
        if (pick) {
          f.stances[pick.id] = Math.min(100, (f.stances[pick.id] ?? 0) + 5);
          pick.stances[f.id] = Math.min(100, (pick.stances[f.id] ?? 0) + 5);
        }
        const deal = contractFrom(realm, store, f, whom, pick ? undefined : place, day);
        return { text: `${head.name} of ${f.name} met ${whom.name}${pick ? ` of ${pick.name}` : `, who holds ${place?.name ?? "the place"}`}, and they parted on good terms${deal ? `: ${deal}` : ""}`, with: whom.id };
      },
    });
  }
  return out;
}

/** Each head's choice for the day. Returns the agendas set. */
export function agendaDay(realm: Realm, store: WorldStore, day: number): Array<{ faction: string; kind: AgendaKind }> {
  const done: Array<{ faction: string; kind: AgendaKind }> = [];
  for (const f of Object.values(realm.factions).sort((a, b) => a.id.localeCompare(b.id))) {
    if (f.dissolved !== undefined || (f.kind !== "guild" && f.kind !== "association") || !f.seat || !f.leader) continue;
    const head = realm.figures[f.leader];
    if (!head?.alive || head.talks) continue;
    const opts = optionsOf(realm, store, f, head, day)
      .map((o) => ({ o, score: sum(o.parts) + 0.1 * unitFor(realm.seed, "agenda", f.id, o.kind, day) }))
      .sort((a, b) => b.score - a.score || a.o.kind.localeCompare(b.o.kind));
    const best = opts[0];
    if (!best) continue;
    const r = best.o.act();
    if (!r) continue;
    f.agenda = { day, kind: best.o.kind, text: r.text, parts: best.o.parts.map(([k, v]) => [k, Math.round(v * 100) / 100]), ...(r.with ? { with: r.with } : {}) };
    recordLifeEvent(realm, store, { kind: "head-agenda", actor: head.id, ...(r.with ? { target: r.with } : {}), site: f.seat, day, key: `agenda:${f.id}`, details: r.text, importance: 3, why: best.o.parts.filter(([, v]) => Math.abs(v) >= 0.05).map(([k]) => k).join(", ") });
    tally(realm, `agenda_${best.o.kind}`);
    done.push({ faction: f.id, kind: best.o.kind });
  }
  return done;
}
