import type { PersonRow } from "../../store/peopleStore.js";
import { config } from "../../config.js";
import type { Realm } from "../realm/types.js";
import { bishopOf } from "./clergy.js";
import { houseOf } from "./houses.js";
import { ordersOnRoads } from "./orders.js";
import { DEV, peekDevotion, saintsAt, saintsWeek } from "./state.js";

/**
 * Faith lived (N99) as it is seen. Read-only: only peeks at the realm.
 * - A place's `locale.devotion` (drawn by the client's iso/devotion.ts): a saint's shrine with candles (more for a richer shrine) and the
 *   crowd on the saint's day; the walled religious house outside the place with robed figures in its fields; the mob with torches and the
 *   mark daubed on a door after a hunt; a preacher's cart and its crowd; priests at the doors of the dying and a line at the confessional;
 *   fish stalls and shut butchers in a fast; ribbons and offerings at the holy place (or its ruin, desecrated); the bishop's palace and a
 *   priest stripped of his robes; the minority's quarter with its own temple; knights in an order's colours on the roads.
 * - A townsperson's talk lines (npc/depth/facts.ts): a monk's or nun's vows, a cleric's rank, a knight's order, a preacher's following.
 */
export interface LocaleDevotion {
  shrine?: { saint: string; candles: number; crowd: number; stolen?: boolean };
  house?: { kind: "monastery" | "convent"; name: string; robed: number };
  hunt?: { mark?: number; mob: boolean; as: string };
  preacher?: { name: string; crowd: number };
  deathbeds: number[];
  confession: number;
  pardons: number;
  fast?: boolean;
  fastBroken?: string;
  sacred?: { kind: "spring" | "stones" | "grove"; name: string; ribbons: number; banned?: boolean; desecrated?: boolean };
  bishop?: boolean;
  stripped?: string;
  quarter?: { homes: number[]; temple: boolean; treat: string };
  knights?: { n: number; colour: number; castle: boolean };
  dread?: boolean;
}

export function localeDevotion(realm: Realm | null | undefined, site: string | null | undefined, day: number): LocaleDevotion | null {
  if (!config.society.devotion || !realm || !site) return null;
  const d = peekDevotion(realm);
  if (!d) return null;
  const pl = d.places[site];
  // What shows of the place's week stays up for its seven days.
  const thisWeek = !!pl && day - pl.week < 7;
  const out: LocaleDevotion = { deathbeds: thisWeek ? pl!.deathbeds.slice(0, 3) : [], confession: thisWeek ? Math.min(8, pl!.confessed) : 0, pardons: thisWeek ? pl!.pardons : 0 };
  const saint = saintsAt(realm, site)[0];
  if (saint) out.shrine = { saint: saint.name, candles: Math.min(12, 2 + Math.floor(saint.offerings / 20)), crowd: saintsWeek(saint, day) ? Math.min(30, thisWeek ? (pl!.saintDay ?? 0) : 0) : 0 };
  const stolenFrom = Object.values(d.saints).some((x) => x.stolen?.from === site && day - x.stolen.day < 60);
  if (stolenFrom) out.shrine = { ...(out.shrine ?? { saint: "", candles: 0, crowd: 0 }), stolen: true };
  const h = d.houses[site];
  if (h) out.house = { kind: h.kind, name: h.name, robed: Math.min(8, h.members.length) };
  const hunt = d.hunts[site];
  if (hunt && day - hunt.day < DEV.markWeeks() * 7) out.hunt = { ...(hunt.home !== undefined && hunt.outcome !== "fled" ? { mark: hunt.home } : {}), mob: day - hunt.day < 7, as: hunt.as };
  const p = Object.values(d.preachers).find((x) => !x.fate && x.at === site);
  if (p) out.preacher = { name: p.name, crowd: p.crowd };
  if (thisWeek && pl!.fast) out.fast = true;
  if (thisWeek && pl!.fastBroken) out.fastBroken = pl!.fastBroken;
  const sp = d.sacred[site];
  if (sp) out.sacred = { kind: sp.kind, name: sp.name, ribbons: Math.min(10, Math.ceil(sp.offerings / 10)), ...(sp.church === "banned" ? { banned: true } : {}), ...(sp.desecrated !== undefined ? { desecrated: true } : {}) };
  if (bishopOf(d, site)) out.bishop = true;
  if (thisWeek && pl!.stripped) out.stripped = pl!.stripped;
  const m = d.minorities[site];
  if (m) out.quarter = { homes: m.homes.slice(0, 8), temple: m.temple, treat: m.treat };
  const o = ordersOnRoads(d, site, day)[0];
  if (o) out.knights = { n: Math.min(6, o.knights.length), colour: o.colour, castle: o.castle === site };
  if ((pl?.dread ?? 0) > day) out.dread = true;
  const any = out.shrine || out.house || out.hunt || out.preacher || out.deathbeds.length || out.confession || out.pardons || out.fast || out.sacred || out.bishop || out.stripped || out.quarter || out.knights || out.dread;
  return any ? out : null;
}

/** What a talking person knows of their own faith lived, as plain lines for their talk sheet. */
export function devotionTalkLines(realm: Realm | null | undefined, row: Pick<PersonRow, "id" | "name" | "site"> | null, day: number): string[] {
  if (!config.society.devotion || !realm || !row) return [];
  const d = peekDevotion(realm);
  if (!d) return [];
  const out: string[] = [];
  const h = houseOf(d, row.id);
  if (h) out.push(`You live under the rule of ${h.name}: prayer at the hours, and work in its fields and brewhouse.`);
  const cl = d.clergy[row.id];
  if (cl && !cl.stripped && cl.rank !== "priest") out.push(cl.rank === "bishop" ? "You are bishop here, and the palace is yours." : "You are a canon of the church here, and hope to rise.");
  if (cl?.stripped) out.push("They stripped you of your robes before the whole place. You will not forget it.");
  for (const o of Object.values(d.orders)) if (o.knights.includes(row.id)) out.push(o.master === row.id ? `You are master of ${o.name}.` : `You are sworn to ${o.name}, to guard the pilgrims and fight for the faith.`);
  const p = d.preachers[row.id];
  if (p && !p.fate) out.push(`You preach on the road, and ${p.followers.length} have followed you.`);
  for (const pr of Object.values(d.preachers)) if (!pr.fate && pr.followers.includes(row.id)) out.push(`You follow the preacher ${pr.name}.`);
  const saint = saintsAt(realm, row.site)[0];
  if (saint) out.push(saintsWeek(saint, day) ? `It is the week of ${saint.name}; pilgrims fill the place.` : `${saint.name}'s bones lie in our temple.`);
  const hunt = d.hunts[row.site];
  if (hunt && day - hunt.day < 60) out.push(hunt.target === row.id ? "They blamed you for the bad times. You know who started it." : `They blamed ${hunt.name} for ${hunt.why}, not long ago.`);
  return out;
}
