import type { PersonRow } from "../../store/peopleStore.js";
import { adjustRel } from "../chatter/rel.js";
import type { WorldStore } from "../db.js";
import { formatMoney } from "../money.js";
import { transfer } from "../realm/ledger.js";
import { tally } from "../realm/log.js";
import type { Realm } from "../realm/types.js";
import type { SavedWorld } from "../save.js";
import { seasonDays } from "../weather.js";
import { holyDay, serviceAt } from "./life.js";
import { faithOf, peekFaith } from "./model.js";
import { knob } from "../../catalog/tuning.js";

/**
 * What the player does in a faith (N74, the player's side of the N38 faith actions): `pray` at the place's temple or shrine (any day, once
 * a day), `attend` its service on a holy day (and give a copper to the keep), `confess` to its priest (once a season). The player is
 * outside the realm's books: coin given crosses their edge and is moved to the faith's coffer, never made. Each act deepens their standing
 * with the faith (`FaithState.player`, kept with the faith's state, so it is saved with the realm) and with the priest.
 */
export interface FaithHost {
  world: SavedWorld;
  store?: WorldStore | undefined;
  site(): string;
}

/** The player's standing with each faith: devotion 0..1 and the last day of each act. */
export interface PlayerFaith {
  devotion: Record<string, number>;
  prayed: number;
  attended: number;
  confessed: number;
}

type Done = { ok: boolean; lines: string[] };
const no = (t: string): Done => ({ ok: false, lines: [t] });

const GIFT = knob("faith.gift", 1, [0, 5], "GIFT in game/faith/player.ts", { int: true });

const standing = (realm: Realm): PlayerFaith => {
  const f = faithOf(realm);
  return (f.player ??= { devotion: {}, prayed: -99, attended: -99, confessed: -999 });
};

/** The place's priest: a clergy row (priest first) who is about. */
function priestOf(store: WorldStore, site: string): PersonRow | undefined {
  const clergy = (store.people.loadSite(site, "full") as PersonRow[]).filter((r) => r.cls === "clergy" && r.death === null && !r.away && !r.captive);
  return clergy.find((r) => r.job === "priest") ?? clergy[0];
}

function deepen(realm: Realm, faith: string, by: number): void {
  const st = standing(realm);
  st.devotion[faith] = Math.min(1, Math.round(((st.devotion[faith] ?? 0) + by) * 100) / 100);
}

const here = (h: FaithHost) => {
  const realm = h.world.realm;
  const store = h.store;
  if (!realm || !store) return null;
  const site = h.site();
  const s = realm.settlements[site];
  const faith = s ? serviceAt(realm, s) : null;
  return s && faith && realm.factions[faith] ? { realm, store, site, s, faith, day: h.world.day } : null;
};

export function playerPray(h: FaithHost): Done {
  const at = here(h);
  if (!at) return no("There is no temple or shrine here to pray in.");
  const st = standing(at.realm);
  if (st.prayed === at.day) return no("You have prayed here today already.");
  st.prayed = at.day;
  deepen(at.realm, at.faith, 0.01);
  tally(at.realm, "player_prayers");
  return { ok: true, lines: [`You kneel in the ${at.realm.factions[at.faith]!.name} temple of ${at.s.name} and pray. It is quiet, and you leave a little steadier.`] };
}

export function playerAttend(h: FaithHost): Done {
  const at = here(h);
  if (!at) return no("There is no temple here with a service to attend.");
  if (!holyDay(at.realm, at.faith, at.day)) return no("There is no service today; the holy day is not yet.");
  if (h.world.hour < 8 || h.world.hour > 11) return no("The service is kept in the morning.");
  const st = standing(at.realm);
  if (st.attended === at.day) return no("You have attended today's service already.");
  st.attended = at.day;
  const p = h.world.player;
  const given = p.money >= GIFT() ? transfer(at.realm, "player", `f:${at.faith}`, GIFT(), `a copper at ${at.s.name}'s service`, p, at.day) : 0;
  deepen(at.realm, at.faith, 0.03);
  const priest = priestOf(at.store, at.site);
  if (priest) adjustRel(at.store, priest.id, "player", { trust: 2, affection: 2 }, at.day);
  tally(at.realm, "player_services");
  return { ok: true, lines: [`You stand with the devout of ${at.s.name} through the service${priest ? `, ${priest.name} leading it` : ""}${given > 0 ? `, and leave ${formatMoney(given)} for the keep` : ""}.`] };
}

export function playerConfess(h: FaithHost): Done {
  const at = here(h);
  if (!at) return no("There is no temple here with a priest to hear you.");
  const st = standing(at.realm);
  if (at.day - st.confessed < seasonDays()) return no("You have confessed this season already; the priest has heard enough from you for now.");
  const priest = priestOf(at.store, at.site);
  if (!priest) return no("There is no priest about to hear you.");
  st.confessed = at.day;
  const p = h.world.player;
  const rep = (p.reputation ??= { trust: 0, fear: 0, respect: 0, affection: 0 });
  // A weight off: the fear the town has of them eases a little, and the priest holds them dearer (and keeps it to themselves).
  rep.fear = Math.max(0, rep.fear - 3);
  adjustRel(at.store, priest.id, "player", { trust: 6, affection: 3 }, at.day);
  deepen(at.realm, at.faith, 0.05);
  tally(at.realm, "player_confessions");
  return { ok: true, lines: [`You tell ${priest.name} what weighs on you. They hear it out and ask nothing of you but to do better.`] };
}

/** What the player can do about faith here, for the buttons. Null where there is no temple. */
export function faithView(h: FaithHost): { faith: string; priest: string | null; holyToday: boolean; devotion: number; prayed: boolean; attended: boolean; confessed: boolean } | null {
  const at = here(h);
  if (!at) return null;
  const st = peekFaith(at.realm)?.player;
  const priest = priestOf(at.store, at.site);
  return {
    faith: at.realm.factions[at.faith]!.name,
    priest: priest?.name ?? null,
    holyToday: holyDay(at.realm, at.faith, at.day),
    devotion: st?.devotion[at.faith] ?? 0,
    prayed: st?.prayed === at.day,
    attended: st?.attended === at.day,
    confessed: !!st && at.day - st.confessed < seasonDays(),
  };
}
