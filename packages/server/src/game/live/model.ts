import type { LiveNotice } from "./notice.js";
import type { Deed } from "../choice/types.js";
import type { Realm } from "../realm/types.js";

/**
 * What is going on in the world right now (N108; everywhere since N121). A day's choices, fires and battles are not settled at midnight but
 * held, and lived by the clock: someone makes up their mind at an hour of the day and it happens then, in every place alike, whoever is
 * watching. Where the player can see it, they walk to whoever it is about, stand with them for a while in front of whoever is near, and only
 * then has it happened. While they stand there the player can step in, and then it goes another way. Only days already gone by (a catch-up,
 * a long journey) are settled at once.
 *
 * Kept in the realm's `society.live`, so a save in the middle of a quarrel is a quarrel when it is loaded. Whatever is left when the day
 * ends is settled then (`settleLive`): a day never ends with something half done, and a world nobody plays never has anything here.
 */
export type SceneState = "waiting" | "coming" | "on";

export interface LiveScene {
  /** `<day>:<who>`. */
  id: string;
  who: string;
  /** Minute of the day: when they make up their mind (waiting), then when the two meet. */
  at: number;
  state: SceneState;
  /** When it is over and has happened. */
  until?: number;
  action?: string;
  target?: string;
  deeds?: Deed[];
  settled?: boolean;
  /** Their mind is made up, and they are waiting for dark (N122). */
  dark?: boolean;
  /** Where on the place's own map they stand: the one it is done to, the one who does it. */
  spot?: { x: number; y: number };
  from?: { x: number; y: number; minute: number };
  /** Townsfolk who stop to look, and where. */
  watching?: Array<{ id: string; x: number; y: number }>;
  /** The player has been told of it. */
  told?: boolean;
  /** What the player did about it. */
  stepped?: string;
}

export interface LiveFire {
  /** Minute of the day it breaks out. */
  at: number;
  start?: number;
  arson?: { by: string; name: string; against?: string };
  dry: number;
  /** Hours burned so far; -1 before it breaks out. */
  hour: number;
  /** Burning buildings: hours each has burned. */
  lit: Record<string, number>;
  done: number[];
  first?: number;
  line?: string[];
  /** The player's work on the bucket line this hour, as so many pairs of hands; and whom they got out. */
  helped: number;
  hands: number;
  saved: number;
  told?: boolean;
}

/** A battle fought here today (N110, live/battle.ts). */
export interface LiveBattle {
  war: string;
  /** Minute of the day the lines meet. */
  at: number;
  state: "waiting" | "forming" | "on" | "done";
  attackers: string[];
  defenders: string[];
  /** The place's own people who came out to hold it. */
  militia?: string[];
  /** What the player's part is worth to the attackers (below nought: to the defenders), the turns they stood in the line, whom they carried out. */
  push: number;
  side?: "attackers" | "defenders";
  stood: number;
  carried: number;
  fallen?: string[];
  won?: "attackers" | "defenders";
}

/** Someone who has come up to the player (N115, live/callers.ts). */
export interface LiveCaller {
  who: string;
  kind: string;
  line: string;
  ref?: string;
  /** Minutes of the day: when they set out, when they get there, how long they wait. */
  from: number;
  at: number;
  until: number;
  x: number;
  y: number;
  told?: boolean;
  /** Beside the player already (N119): on the road with them, or under the same roof (`building`). No walk over, and no spot on the map. */
  on?: "road" | "inside";
  building?: number;
}

export interface LivePlace {
  /** Who stopped to look at the player today (N123, live/notice.ts): how many, when the next may, who has already, and the one looking now. */
  notices?: { n: number; next: number; done: string[]; now?: LiveNotice };
  /** The day's callers: when next to look for one, how many there have been, who has had their say, and who is here now. */
  calls?: { next: number; n: number; done: string[]; now?: LiveCaller };
  scenes: LiveScene[];
  fights: number;
  fire?: LiveFire;
  battle?: LiveBattle;
}

export interface LiveState {
  /** The places held (every living one, N121), and the day they are held for: any other day is settled at once. */
  hold: string[];
  day: number;
  places: Record<string, LivePlace>;
  /** What people were at lately (N115, live/attend.ts), by id: the last scene they stood in. */
  been?: Record<string, { day: number; doing: string; with?: string }>;
}

export function peekLive(realm: Realm): LiveState | undefined {
  return realm.society?.live as LiveState | undefined;
}

export function liveState(realm: Realm): LiveState {
  realm.society ??= {};
  return (realm.society.live ??= { hold: [], day: 0, places: {} }) as LiveState;
}

export function livePlace(realm: Realm, site: string): LivePlace {
  return (liveState(realm).places[site] ??= { scenes: [], fights: 0 });
}

/** Is this place's day lived by the clock today? */
export function heldToday(realm: Realm, site: string, day: number): boolean {
  const lv = peekLive(realm);
  return !!lv && lv.day === day && lv.hold.includes(site);
}
