/**
 * What the view layer (G5) needs from the game server: the game's state as a snapshot, and the calls that change
 * it (act, move, tick), each through the server's one queue. server.ts builds this; nothing in
 * view/ reaches into the game any other way, and nothing in view/ changes the game except through these calls.
 */
import type { Jump } from "../game/realm/view.js";
import type { CrowdDay, CrowdSim, GameEvent, Journey, RealmView, RoadData, Snapshot, StreamEvent } from "@garden-of-eden/shared";
import type { Chart } from "@garden-of-eden/shared/view";
import type { landOf } from "../game/road/ground.js";
import type { Outdoors, SeenPlace } from "./world.js";

export type Land = ReturnType<typeof landOf>;

export interface ViewHost {
  /** The game as the client sees it (the same as GET /api/state). */
  snapshot(): Snapshot;
  /** An action (`{ action, npc, ...args }`), streamed; ends with `done` carrying the new snapshot. Through the queue. */
  act(body: Record<string, unknown>, emit: (ev: StreamEvent) => void): Promise<void>;
  /** One step. Through the queue. */
  move(dx: number, dy: number): Promise<{ ok: boolean; log: string[]; reason?: string; events: GameEvent[]; state: Snapshot }>;
  /** A game minute passes while the player stands about, or null when it can't now (a fight, paused, busy). */
  tick(): Promise<{ log: string[]; events: GameEvent[]; state: Snapshot } | null>;
  /** Start a new game (overwrites the save), with the seed and start town chosen on the new-game screen (N39). Through the queue. */
  newGame(opts?: { seed?: number; start?: string }): Promise<void>;
  /** The towns a new game could begin in (N39): a fresh seed and a few of its startable towns, each with a line. */
  startChoices?(): { seed: number; choices: Array<{ id: string; name: string; line: string }> } | null;
  /** The townsfolk of the map the player is on, or null. */
  crowd(): CrowdSim | null;
  /** The land between places (N26), or null in a world without a realm. */
  land(): Land | null;
  roadData(): RoadData | null;
  /** The fields in a rectangle of the road world (N26G): each plot tile's stage (0..7 growing, 10+ a mark), keyed "x,y"; `crops` is filled with what is sown on it. */
  fieldStages?(x0: number, y0: number, w: number, h: number, crops?: Map<string, string>): Map<string, number>;
  /** The country at a tile of the land, or round a settlement, as plants feel it (N129); null: not known, and no plants are sent. */
  country?(at: { x: number; y: number } | string): import("./flora.js").FloraCountry | null;
  /** The marks on the place the player is in (N31): burned houses, scaffolding, graves, banners, empty stalls. */
  marks?(): import("@garden-of-eden/shared/view").Mark[];
  /** The stage (N31-N105's scenes): the free ground for each scene laid out in the place the player is in, or null off its village map. */
  stage?(): import("@garden-of-eden/shared/view").Stage | null;
  /** What stands about in that place today (N133), or null off its village map. */
  /** Tiles (y * w + x) of the place's streets laid with stone (N135). */
  paved?(): ReadonlySet<number> | null;
  /** The same for a tile of the open land: is it a paved street of the place that lies there? */
  pavedLand?(x: number, y: number): boolean;
  dressing?(now: { season: string; snow: boolean }): import("@garden-of-eden/shared/view").PackedDressing | null;
  /** How good the road is at a tile of the road world (0 overgrown .. 3 paved), and whether the crossing there is down or being built. */
  roadQuality?(x: number, y: number): { quality: number; crossing?: "broken" | "building" } | null;
  /** The people someone is of (human, elf, dwarf, halfling, orc), by where they are from; null: not known. */
  speciesOf?(id: string): string | null;
  /** The journeys within `radius` tiles of the player on the road now. */
  journeysNear(radius: number, from?: { x: number; y: number }): Journey[];
  /** Where a traveller who stopped for the player stands (road/hold.ts), else null. */
  heldSpot?(id: string): { x: number; y: number } | null;
  /** One open world (N106): where the player is on the land, or null where a map stands alone (no realm, OPEN_LAND=off). */
  outdoors?(): Outdoors | null;
  /** A settlement near the player as seen from outside it, or null when it has no map yet. */
  seen?(site: string): SeenPlace | null;
  /** Is a tile of the land under a settlement's real map? */
  covered?(x: number, y: number): boolean;
  /** From inside a settlement: the tile (its own) where the road toward `to` leaves it, or null when the player can't set out for there. */
  wayOut?(to: string): { x: number; y: number } | null;
  /** People walking to work along the road near the player (N26F decision 12): miners, hunters, the ore cart, the watch. */
  commuters?(radius: number, from?: { x: number; y: number }): Array<{ id: string; x: number; y: number; name: string; role: string; kind: string; purpose: string; from: string; to: string; journey: string; gender?: string; cls?: string; hold?: string; cart?: string; facing?: "n" | "e" | "s" | "w" }>;
  /** How the place the player is in is built (G10): its style id (shared styles.ts) and its culture's colours. */
  buildLook?(): { style?: string; colours?: string[] } | null;
  /** The culture template id (highland, river, coastal...) of the place the player is in, for how its buildings are built; null when there is none. */
  cultureStyle?(): string | null;
  /** Yesterday's weather where the player is, for ground still wet from it (N123). */
  weatherBefore?(): string;
  /** Days of food in a home (N128). */
  larderOf?(home: number): number | undefined;
  /** The signs of the homes that keep a table (N127), by building. */
  tableSigns?(): ReadonlyMap<number, string>;
  /** Everything needs something (N105) where the player is: the lamps out for want of oil, the forge cold, and a home's wear for its tip. */
  needsHere?(): { noOil: boolean; forgeCold: boolean; homeTip(lot: number): string | null } | null;
  /** One of a place's beasts the player picked out (N102's herd and household beasts): its name, what is known of it, and its owner. */
  beast?(id: string): { title: string; body: string; owner?: { id: string; name: string } } | null;
  /** The horses someone rides or drives (husbandry/mounts.ts): theirs, `n` of them. */
  horsesOf?(owner: string, n: number, use: string): Array<{ id: string; tip: string }>;
  /** The locale of the place the player is in (G8 locality): culture, land, wealth 0..1 and size; null when there is none. */
  locale?(): import("./locale.js").Locale | null;
  /** The talking people (human, elf, dwarf, halfling, orc) of the place the player is in, for the bodies of its townsfolk; null: human. */
  townSpecies?(): string | null;
  /** A whole life (N93): how a townsperson of the place looks and is called (mourning, wounds, age, a byname), or null for nothing to show. */
  lifeOf?(id: string, years: number, name: string): import("../game/lifecourse/view.js").FolkLife | null;
  /** Land, money and class (N97): a townsperson's household purse and debts (hover words) and a skimming official's fine coat (a tag). */
  purseOf?(id: string, home: number): { words: string[]; tags: string[] } | null;
  /** Inner life (N98): a townsperson's strain, habits, madness, friend and family likeness at this hour, or null when it is off. */
  mindOf?(id: string, name: string, hour: number): import("../game/mind/view.js").FolkMind | null;
  /** N95: the strongest felt feeling of a talker or a townsperson (by id), for its mark over the head; null when none is felt. */
  feelingOf?(id: string): { kind: string; colour: string } | null;
  /** Is this person a mage who shows it (N51)? A rogue or one who hides the gift is not said to be. */
  mageAt?(id: string): boolean;
  /** The school a mage is best at and how far they are in it (1..3), for the light in their staff. */
  schoolAt?(id: string): { school: string; power: number } | null;
  /** Looks up someone's own weapon or tool: what a talker or the player has in hand, or the best notable piece (N43) a person holds, with its enchantment. */
  ownArms?(): (id: string) => import("./act.js").OwnArm | null;
  /** A settlement's name by id. */
  placeName(id: string): string;
  realm(): RealmView | null;
  /** Every place the Jump page can put the player in, or null when it is off. */
  jumps?(): Jump[] | null;
  /** The player's own map of the country round them (N126), or null without a realm. */
  chart?(): Chart | null;
  quoteTraining(npc: string, skill: string, hours: number): { ok: boolean; message: string; hours: number; money: number };
  quoteCoach(to: string): { ok: boolean; message: string; price: number };
  /** Try to reach the model again (it may have started after the server). */
  checkLlm(): Promise<void>;
  /** The admin view has stopped the clock (N17). */
  paused(): boolean;
  /** Something is running or waiting in the queue. */
  busy(): boolean;
  /** Real seconds per game minute while the player stands about (0: time waits). */
  timeFlowSeconds: number;
  saveFile: string;
  /** A hash of the saved world, for VIEW_CHECK=1 (the view must never change it). */
  worldHash(): string;
  /** Called when the combat clock (or other background work) adds news. */
  onNews(fn: () => void): void;
}

export type { CrowdDay };
