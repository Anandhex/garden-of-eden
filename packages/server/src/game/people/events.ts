import { hourOf } from "../hours.js";
import type { WorldStore } from "../db.js";
import { streamFor, unitFor } from "../dice.js";
import type { EventKind, GameEvent } from "../events.js";
import type { Realm } from "../realm/types.js";
import { causesFor } from "../stories/cause.js";

/**
 * Events of townsfolk lives (N25): births, deaths, marriages, moves. Written straight to the database's
 * event table (a day's step can make hundreds, which the save's short list of important events is not
 * for), with ids and hours that depend on nothing but who, what and when, so a day worked out later
 * writes exactly the rows it would have written on the day.
 */

/** The hour of the day something happened, in the part of the day such things happen in (hours.ts): drawn from a stream of its own, so asking never changes any outcome. */
export function hourFor(realm: Pick<Realm, "seed">, who: string, day: number, kind: string): number {
  return hourOf(kind, streamFor(realm.seed, "life-hour", who, day, kind)());
}

/** The minute within its hour, drawn for each one like the hour is, so that neither can be learned. */
const minuteIn = (realm: Pick<Realm, "seed">, who: string, day: number, kind: string): number => Math.floor(unitFor(realm.seed, "life-minute", kind, who, day) * 60);

/** The minute of the day a child came (N123): until then there is a labour, not a child. The event has the same hour. */
export const bornMinute = (realm: Pick<Realm, "seed">, child: string, day: number): number => hourFor(realm, child, day, "birth") * 60 + minuteIn(realm, child, day, "birth");

/** The death on someone's record, if it was on this day: its minute and what it was. */
export function deathOn(realm: Pick<Realm, "seed">, r: { id: string; death: string | null } | null | undefined, day: number): { minute: number; cause: string } | null {
  const d = r?.death ? (JSON.parse(r.death) as { day?: number; hour?: number; cause?: string }) : null;
  return r && d?.day === day ? { minute: (d.hour ?? 0) * 60 + minuteIn(realm, r.id, day, "death"), cause: d.cause ?? "" } : null;
}
/** Deaths that come to people lying down. */
export const IN_BED: ReadonlySet<string> = new Set(["old-age", "illness", "childbirth", "famine"]);

export interface LifeEventInput {
  kind: EventKind;
  /** Who did it or whom it happened to (a person id). */
  actor: string;
  /** The other person, or "". */
  target?: string;
  site: string;
  day: number;
  details: string;
  importance: number;
  /** Where the id is made from when `actor` alone isn't enough. */
  key?: string;
  /** The hour, when it is known (an exchange on the player's map); else drawn from a stream. */
  hour?: number;
  /** Who saw it. */
  witnesses?: string[];
  /** The earlier events (or refs) that led to it (N37: a revenge points at the insult). */
  causedBy?: string[];
  /** The reason, in words. */
  why?: string;
}

/** Make an event and write it. Returns it, with its hour, for the player's view of a place at full detail. */
export function recordLifeEvent(realm: Realm, store: Pick<WorldStore, "archiveEvent">, e: LifeEventInput): GameEvent {
  const hour = e.hour ?? hourFor(realm, e.key ?? e.actor, e.day, e.kind);
  const kingdom = realm.settlements[e.site]?.kingdom ?? undefined;
  const id = `l${e.day}-${hour}-${e.kind}-${e.key ?? e.actor}`;
  // Its causes: the ones given, then whatever scope it was recorded in (N20), never itself or anything later.
  const causedBy = causesFor(id, e.causedBy);
  const event: GameEvent = {
    id,
    day: e.day,
    hour,
    kind: e.kind,
    actor: e.actor,
    target: e.target ?? "",
    details: e.details,
    importance: Math.max(0, Math.min(10, e.importance)),
    witnesses: e.witnesses ?? [],
    knownBy: e.witnesses ?? [],
    ...(causedBy ? { causedBy } : {}),
    ...(e.why ? { why: e.why } : {}),
    site: e.site,
    ...(kingdom ? { kingdom } : {}),
  };
  store.archiveEvent(event);
  return event;
}
