import type { InteractionKind } from "@garden-of-eden/shared";
import type { EventKind } from "../events.js";
import type { Activity, PlaceId } from "../schedule.js";

/**
 * N38: NPCs as living players. One action menu for talkers, townsfolk and (through the same `apply`) the player. Each hour (talkers in the
 * player's place) or day (townsfolk) a person scores every option they have from what they need, want, feel, owe and are like; the pick is
 * a weighted roll whose spread their temperament sets; what they pick is done through the normal systems and leaves an event whose reason
 * is the top parts of the score. Code chooses; the model only narrates.
 */
export type Grain = "hour" | "day";

/** One concrete thing a person could do. */
export interface Option {
  action: string;
  /** Another person's id. */
  target?: string;
  place?: PlaceId;
  item?: string;
}

/** A named part of a score: `["grudge vs Odo", 0.4]`. The parts are the reason. */
export type Part = [string, number];

export interface Scored {
  score: number;
  parts: Part[];
}

/** What a person feels about another one present, the four axes folded to what choosing needs. */
export interface Other {
  id: string;
  name: string;
  /** Where they are this hour (talkers); a townsperson's whole place counts as one. */
  place: PlaceId;
  /** Standing (CLASS_RANK for townsfolk; talkers by their file's class or tier). */
  rank: number;
  /** What they hold against them (open grievances summed, 0..1.5). */
  hate: number;
  trust: number;
  affection: number;
  fear: number;
  /** Nobody may do violence to them (isProtected). */
  protected: boolean;
  /** Has coin or goods worth taking. */
  carries: boolean;
  /** Not married, of an age, and not kin. */
  suitable: boolean;
  /** Belongs to the chooser's faction. */
  sameFaction: boolean;
  /** Keeps a stall or a bar: someone to buy a meal or a drink from. */
  sells: boolean;
  /** Sour enough with their lot to listen to a recruiter. */
  restless: boolean;
  /** Holds a seat (a guild's, the council's, the captaincy: N40), so is worth currying favour with. */
  holdsSeat?: boolean;
  /** What their household has laid by, in copper (N109); absent when it was never weighed. */
  purse?: number;
  /** Nothing in the house (N109). */
  needy?: boolean;
  /** What they hold against the chooser (0..1.5). */
  sore?: number;
}

/** What someone wants from their life (N40), as the menu reads it: the kind, how far up its ladder, who decides the next rung, who else wants it. */
export interface AmbitionCtx {
  kind: string;
  step: number;
  target: string | null;
  progress: number;
  /** People whose say decides the next rung (a guild's master and officers, the head of the place). */
  deciders: readonly string[];
  /** Others after the same thing. */
  rivals: readonly string[];
  /** An apprentice with no master to learn from here. */
  needsMaster?: boolean;
  /** How much they want it now, 0..1 (N40 follow-up): it scales what wanting adds to a score. */
  strength: number;
  /** How they are going about it (game/ambition/situations.ts `Route`). */
  route?: string;
  /** A short-term want that pushes it aside while it lasts: "get_by", "grieve", "keep_safe". */
  urgent?: string;
}

export interface Temperament {
  bravery: number;
  temper: number;
  honesty: number;
  sociability: number;
  forgiveness: number;
  greed: number;
  ambition: number;
}

/** What a revenge goal says (outlook.goal on a row, an avenge goal for a talker). */
export interface AvengeGoal {
  target: string;
  plan: "ambush" | "confront" | "rumour" | "refuse";
  strength: number;
  reason: string;
  cause?: string;
}

export interface ChoiceCtx {
  who: string;
  name: string;
  kind: "talker" | "townsperson";
  grain: Grain;
  day: number;
  hour: number;
  site: string;
  /** Where they would be this hour by their schedule. */
  habit: { activity: Activity; place: PlaceId; why?: string };
  /** Where they work, and where they eat out. */
  workPlace: PlaceId;
  eatPlace: PlaceId;
  rank: number;
  traits: Temperament;
  /** 0 (fine) .. 1 (starving / dead on their feet). */
  hunger: number;
  fatigue: number;
  /** -3 (miserable) .. 3 (content). */
  mood: number;
  money: number;
  broke: boolean;
  /** In debt already (N109): nobody lends twice. */
  owes?: boolean;
  /** Goods they could sell. */
  stock: number;
  festival: boolean;
  storm: boolean;
  /** The others who are about this hour (or this day: in their place), awake and out. */
  present: Other[];
  /** People they hold something against who are not about (a rumour can be told of them). */
  absent: Other[];
  /** Places other people are gathered, most first, for gossip and buying. */
  gatherings: Array<{ place: PlaceId; count: number }>;
  goal?: AvengeGoal;
  /** Where the faction they belong to is looking for people. */
  recruiter: boolean;
  /** How badly their faction needs members (N69: chartering, or under its minimum: 0.3), 0 otherwise. */
  recruitNeed?: number;
  /** Fires can be set at all (config.society.disasters): offered to townsfolk only, with the violence setting. */
  fires?: boolean;
  /** Wants to leave (a `move` goal on their outlook). */
  wantsToLeave: boolean;
  /** N95: what the open kinds they carry (traits beyond the core ones, felt feelings) add to actions: game/people/kinds.ts. */
  pulls?: Array<{ label: string; amount: number; parts: Record<string, number> }>;
  /** N80: a life goal (a talker's review) that wants coin: save it, or pay a debt. */
  goalWork?: { kind: string; strength: number };
  /** Violent actions allowed at all (config.choice.violence). */
  violence: boolean;
  /** When each action was last chosen (absolute hour for the hour grain, day for the day grain), for cooldowns. */
  last: Record<string, number>;
  /** The last non-habit action and how many times in a row. */
  streak: { action: string; n: number } | null;
  /** Violent deeds already done in this place this hour/day (caps). */
  fights: { place: number; hour: number };
  /** Only these actions exist (tests, the proto rollout). */
  only?: readonly string[];
  /** Their ambition (N40), if they have one. */
  ambition?: AmbitionCtx;
  /** Their faith's tenets and how devout they are (N50): small parts on the actions the tenets speak to. */
  faith?: { tenets: string[]; devotion: number };
  /** A mage's art as the menu reads it (N51, the `cast` action): the spells they know, which are a crime here, how far a forbidden art has them. */
  magic?: MagicCtx;
  /** Secrets they know about others (N46): what each is, about whom, how bad, and whether they already have a demand on it. */
  secrets?: KnownSecret[];
}

/** A mage's spells as choosing reads them (N51 decision 7: mages act through N38). */
export interface MagicCtx {
  spells: Array<{ id: string; name: string; kind: string; school: string; crime: boolean }>;
  corruption: number;
  /** A rogue: works a forbidden art in secret (game/magic/rogue.ts). */
  rogue: boolean;
  /** A sickness is in the place (N61): someone with healing could tend it. */
  sickHere: boolean;
  /** Their place's hedge witch (or wise one): the place looks to them. */
  hedge: boolean;
}

/** A secret someone knows about another (N46), as choosing reads it. */
export interface KnownSecret {
  id: string;
  about: string;
  aboutName: string;
  what: string;
  text: string;
  /** 1..10: what it would cost the one it's about to have it out. */
  weight: number;
  /** They already demand something on it. */
  demanding: boolean;
  /** The day they came to know it. */
  learned?: number;
  /**
   * Someone (they or another) has had a demand on it, open or ended: the one it's about is being squeezed over it already, and is not
   * squeezed twice for one secret. Without this, a crime the whole street knew of was a demand from each of them, and the silencing
   * that answers some demands a killing each (N22's blackmail-rare: 44 demands on one theft).
   */
  claimed?: boolean;
}

/** What a chosen action did to the world, through the host. */
export interface Deed {
  kind: EventKind;
  /** A kind of exchange from N37: its table sets the feelings, the grievance and the event (this deed's own numbers add to them). */
  interaction?: InteractionKind;
  actor: string;
  target?: string;
  details: string;
  importance: number;
  /** The score parts that made them do it. */
  why: Part[];
  /** The grievance or need behind it (event ids or refs). */
  causedBy?: string[];
  /** How the target now sees the actor, and the actor the target. */
  onTarget?: Partial<Record<"trust" | "affection" | "respect" | "fear", number>>;
  onActor?: Partial<Record<"trust" | "affection" | "respect" | "fear", number>>;
  /** The grievance this leaves the target against the actor. */
  grievance?: number;
  /** The share of the actor's own open grievances against the target that this settles (revenge, an apology). */
  settles?: number;
  /** Who else saw it. */
  witnesses?: string[];
  /** Coin that changes hands, to the actor (negative: loses it). */
  coin?: number;
  /** The coin is lent, to be paid back (N109). */
  loan?: boolean;
  /** The share of the target's open grievances against the actor this takes away (peace made). */
  eases?: number;
  /** The target is hurt: hit points lost by a talker (a knock-out never kills), or left unsaid for a townsperson. */
  harm?: number;
  /** Tell others (rumours): the lie told, who hears it. */
  rumour?: { text: string; hearers: string[] };
  /** A new member of the actor's faction. */
  recruit?: boolean;
  /** They mean to leave the place (a move goal on a townsperson's outlook). */
  leave?: boolean;
  /** The target is knocked senseless for a while (talkers): never killed. */
  knockOut?: boolean;
  /** A spell worked (N51 `cast`): the host casts it (cost, risk, corruption, a crime seen), and a misfire spoils the deed. */
  cast?: { spell: string };
  /** The target is the one who comes off worse (a fight): the actor takes the harm instead. */
  lost?: boolean;
  /** A fire set on purpose (N62 `burn`): the host lights the target's home through the disaster module and the deed is an arson event. */
  burn?: true;
}

/** How a chosen action reaches the world. A talker's host writes to the world and the talkers' states; a townsperson's to the database. */
export interface ChoiceHost {
  seed: number;
  /** Do a deed: events, feelings, grievances, goods. Returns the event's id. */
  deed(d: Deed): string | undefined;
  /** Settle a revenge goal: it has been acted on. */
  finishGoal(who: string): void;
  /** Roll for the deed from the actor's stream (a chance that must not change other rolls). */
  roll(key: string): number;
}

export interface ActionDef {
  id: string;
  grain: Grain | "both";
  who: "talker" | "townsfolk" | "both";
  violent?: true;
  /** Cooldown between two picks by the same person, in hours (hour grain) or days (day grain). */
  cooldown?: number;
  /** The schedule activities this action stands for: the habit bonus goes to it. */
  habit?: readonly Activity[];
  available(ctx: ChoiceCtx): Option[];
  score(ctx: ChoiceCtx, o: Option): Scored;
  /** Do it. Returns the plan the person follows this hour (talkers) instead of the schedule's, if it changes. */
  apply(ctx: ChoiceCtx, o: Option, why: Part[], host: ChoiceHost): Applied | void;
}

export interface Applied {
  plan?: { activity: Activity; place: PlaceId; why: string };
  /** What the crowd shows a townsperson doing today (day grain): where they go and to whom. */
  intent?: { kind: string; target?: string; place?: PlaceId };
  /** Sell this hour instead of making things. */
  sell?: boolean;
  /** A purchase to make at the place (food, drink). */
  buy?: boolean;
}

/** One scored option, as logged. */
export type Ranked = Option & Scored;

export interface ChoiceLog {
  who: string;
  name: string;
  day: number;
  hour: number;
  grain: Grain;
  options: Ranked[];
  picked: number;
  T: number;
  roll: number;
  habit: boolean;
}
