import { peekEstates } from "../estates/state.js";
import { realmNews } from "../realm/log.js";
import type { Realm, Settlement } from "../realm/types.js";
import { peekTrade } from "../trade/model.js";
import { ageOf } from "../liveness/common.js";
import { byIdOrder, neighbours, type CoCtx } from "./ctx.js";
import { clamp, COM, coUnit, count, note, standingOf, type Quarrel } from "./state.js";

const SMALL = new Set(["hamlet", "village"]);
const OVER: Record<Quarrel, string> = { pasture: "the pasture between them", woods: "the woods on the boundary", stream: "the stream", mill: "the water the upstream mill holds back" };

/**
 * V2 boundary and water quarrels (N104). Two neighbouring villages fall out over the pasture between them, the woods on the boundary or the
 * stream; where the neighbour has a mill (and lies upstream, by the place's dice), it is over the water the mill holds back. Fences put up
 * round a lord's enclosed commons (N97 E12) and a bitter standing (V1) make it likelier. A lord over both judges it (one side keeps the
 * land); else the young men go out with staves (bruises, never a death). The winner's herds have the grass (stores), the loser's go short,
 * and the standing sours (V1). Shown: boundary stones, and men with staves facing each other at the border.
 */
export function boundariesWeek(c: CoCtx): void {
  const { realm, s, day, pl } = c;
  if (!SMALL.has(s.kind)) return;
  const ns = neighbours(realm, s).filter((n) => SMALL.has(n.kind) || waterMill(realm, n.id));
  if (ns.length === 0) return;
  const fences = peekEstates(realm)?.places[s.id]?.enclosed ?? 0;
  const n = ns[Math.floor(coUnit(realm, "quarrel-who", s.id, day) * ns.length)]!;
  const bitter = Math.max(0, -standingOf(realm, s.id, n.id));
  if (coUnit(realm, "quarrel", s.id, day) >= COM.quarrel() * (1 + bitter * 2 + Math.min(2, fences) * 0.5)) return;
  const upstream = waterMill(realm, n.id) && coUnit(realm, "upstream", [s.id, n.id].sort().join("|")) < 0.5;
  const over: Quarrel = upstream ? "mill" : (["pasture", "woods", "stream"] as const)[Math.floor(coUnit(realm, "quarrel-over", s.id, day) * 3)]!;
  const judge = sameLord(s, n) && coUnit(realm, "judged", s.id, day) < COM.judged();
  const won = coUnit(realm, "quarrel-won", s.id, day) < 0.5 + (s.prosperity - n.prosperity) / 200;
  const young = c.adults.filter((r) => r.gender === "male" && ageOf(r, day) < 35).sort((a, b) => coUnit(realm, "staff", a.id, day) - coUnit(realm, "staff", b.id, day) || byIdOrder(a, b));
  const hurt = judge ? 0 : Math.min(young.length, coUnit(realm, "quarrel-hurt", s.id, day) < 0.5 ? 1 : coUnit(realm, "quarrel-hurt2", s.id, day) < 0.3 ? 2 : 0);
  pl.quarrel = { with: n.id, over, day, how: judge ? "judged" : "fought", won, hurt };
  s.food = clamp(s.food + (won ? 0.5 : over === "mill" ? -1.5 : -0.5), 0, 100);
  pl.nudge[n.id] = (pl.nudge[n.id] ?? 0) + (judge ? -0.04 : -0.12);
  count(realm, judge ? "quarrels-judged" : "boundary-fights");
  note(realm, day, s.id, `${judge ? "a quarrel" : "a fight"} with ${n.name} over ${OVER[over]} (${won ? "won" : "lost"})`);
  const lead = young[0] ?? c.adults.slice().sort(byIdOrder)[0];
  if (!lead) return;
  if (judge) c.evt("boundary-quarrel", lead.id, `quarrel:${s.id}:${day}`, `${s.name} and ${n.name} took their quarrel over ${OVER[over]} to the lord, who found for ${won ? s.name : n.name}`, 1);
  else {
    c.evt("boundary-fight", lead.id, `bfight:${s.id}:${day}`, `The young men of ${s.name} met those of ${n.name} with staves over ${OVER[over]}${hurt > 0 ? `; ${hurt} came home with broken heads` : ""}`, 2, { witnesses: young.slice(1, 4).map((r) => r.id), why: `the quarrel over ${OVER[over]}` });
    if (hurt >= 2) realmNews(realm, day, s.id, "feud", `${s.name} and ${n.name} came to blows over ${OVER[over]}.`, 2, [s.name, n.name]);
  }
}

const sameLord = (a: Settlement, b: Settlement): boolean => (!!a.liege && a.liege === b.liege) || (!!a.kingdom && a.kingdom === b.kingdom) || a.liege === b.id || b.liege === a.id;

/** A water mill at a place (N94 E17). */
const waterMill = (realm: Realm, site: string): boolean => peekTrade(realm)?.mills?.[site]?.kind === "water";
