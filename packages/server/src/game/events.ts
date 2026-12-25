import { z } from "zod";
import type { WorldSnapshot } from "../npc/types.js";
import { causesFor } from "./stories/cause.js";
import { knob } from "../catalog/tuning.js";

/**
 * The event log (N5, N12.1): everything meaningful that happens, written by code,
 * never parsed from the model's words. Memory (npc/memory.ts), emotions and the
 * journal are filled from the same hooks; gossip (game/gossip.ts), reputation
 * (game/reputation.ts) and the world director (director/) read the log.
 *
 * Each event knows who saw it (`witnesses`, set in code: awake and at the same
 * place) and who has heard of it since (`knownBy`, which grows through gossip).
 * Only those NPCs know it happened.
 */
export const EVENT_KINDS = [
  // The player and an NPC (N5)
  "bought",
  "sold",
  "insulted",
  "complimented",
  "threatened",
  "attacked",
  "arson",
  "fled",
  "lied-to",
  "lie-spotted",
  "lie-found-out",
  "quest-done",
  // The player stepped into a quarrel, a theft or a fire as it went on (N108).
  "stepped-in",
  "quest-failed",
  "gift",
  "secret-shared",
  "favour",
  "promise-kept",
  "promise-broken",
  "amends",
  "service",
  "commission",
  // The wider world (N7, N8, N12)
  "killed",
  "death",
  "subdued",
  "looted",
  "theft",
  "theft-caught",
  "crime",
  "fine-paid",
  "dilemma",
  "faction",
  "raid",
  "raid-repelled",
  "black-market",
  // Rough justice (N26J): a sentence carried out, and a bribe given and taken.
  "sentence",
  "bribe",
  // A household moved to the district its class puts it in (N26H).
  "moved",
  // Fallen places (N26I): carried off, set free, sold.
  "kidnapped",
  "freed",
  "sold",
  "npc-fight",
  "creature-fight",
  "trade",
  "injury",
  "illness",
  "succession",
  "hired",
  "companion-left",
  "message",
  "revenge",
  "rumour",
  "growth",
  // Families (N11.3)
  "courtship",
  "marriage",
  "expecting",
  "birth",
  "coming-of-age",
  // Townsfolk lives (N25)
  "migration",
  // Lives that change (N25b): what a life review changed, written to the person it changed (known to them alone)
  "changed-mind",
  "new-goal",
  "new-fear",
  "secret-made",
  "story-turn",
  // The open road (N26): a situation met on it, and what came of it later
  "road",
  // The wilds (N27): a place found off the road
  "discovered",
  // Interiors (N32): going into a home uninvited
  "trespass",
  // A household's stock got into a neighbour's crop (N26G): the wrong behind the quarrel, so revenge can point at it (N37).
  "stock-strayed",
  // Chatter with consequences (N37): a snub or a refusal, an insult or a humiliation, a threat, an apology
  "slight",
  "affront",
  "menace",
  "apology",
  // NPCs choose (N38): a deliberate confrontation, a recruit into someone's company
  "confrontation",
  "recruited",
  // Ambitions and careers (N40): an apprentice taken on, a rise in rank, a shop opened, a seat won (the losers' grudges point at it), land
  // bought, freedom won, a knighthood, an ambition reached or given up; and the menu's flattery and petitions to whoever decides a seat
  "apprenticed",
  "promoted",
  "opened-shop",
  "closed-shop",
  "seat-won",
  "bought-land",
  "freed",
  "knighted",
  "ambition-achieved",
  "ambition-changed",
  "flattery",
  "petition",
  // Offices and renown (N69), in a place's own day: a townsperson given a post, a keeper caught stealing, a name made (risen to a figure)
  "appointed",
  "caught-stealing",
  "made-a-name",
  // The first hour (N39): what the player chose in a new game's opening incident
  "incident",
  // Leisure and contests (N41): a cheat caught at a table, a heavy loss, a contest won, a fair, a tournament, a rematch asked for
  "cheat-caught",
  "gamble",
  "contest",
  "fair",
  "tournament",
  "challenge",
  // The shared quest market (N42): a job claimed from a board, done, failed
  "job-claimed",
  "job-done",
  "job-failed",
  "job-poached",
  // Put out of the adventurers' guild for a crime (N42 with N48, boardjobs/expel.ts)
  "expelled",
  // A nemesis (N44): a beaten foe let go, or who ran
  "spared",
  // Family feuds and inheritance (N45): an estate disputed and decided, a feud between families and its flare-ups, an affair, a marriage
  // ended or gone cold, a match made by the family
  "dispute",
  "feud",
  "affair",
  "separation",
  "arranged-match",
  // Secrets, spies and blackmail (N46): a secret told on purpose, a demand for silence, paid or refused, a witness silenced, a plot
  "exposure",
  "blackmail",
  "silenced",
  "plot",
  // The underworld (N47): goods fenced, a crackdown
  "fenced",
  "crackdown",
  // Law and trials (N48): a hearing and its verdict, a pardon, a jailbreak
  "trial",
  "accusation",
  "pardon",
  "jailbreak",
  // Belief (N50): a conversion, a sermon, persecution, a pilgrimage, an omen read
  "conversion",
  "sermon",
  "persecution",
  "pilgrimage",
  "omen",
  // Magic (N51): a gift shown, a spell cast, a witch hunted
  "gift-shown",
  "spell",
  "witch-hunt",
  // A guild head's choice for the day (N73): leading a job, recruiting, the books, a meeting
  "head-agenda",
  "guild-warned",
  "guild-expelled",
  // Mages' guilds and mages for hire (N51): the guild's testing, a member sworn, a trial passed, a mage hired
  "guild-testing",
  "joined-guild",
  "guild-trial",
  "mage-hired",
  // Rogue mages and cults (N51): a forbidden book read, a coven gathered, a rite seen
  "forbidden-book",
  "coven",
  "rite",
  "ambush",
  "sabotage",
  "manumission",
  "split",
  // The player and the underworld (N47): a den broken, or a fight in it lost
  "den-broken",
  "den-fight",
  // Shaping belief (N52): a rumour planted, someone framed, a song or sermon paid for
  "planted",
  "investigation",
  "framed",
  "commissioned",
  // Cultures (N53): a taboo broken, a custom kept
  "taboo",
  "custom",
  // Armies (N55): levied, a battle fought, remembered among the war dead
  "levied",
  "battle",
  "war-dead",
  // Soldiers' lives (N55 steps 3–5): a deed in battle, taken prisoner, deserted, shot for it, home from the war
  "deed",
  "captured",
  "deserted",
  "executed",
  "veteran",
  // Uprisings (N56–N59): a band formed, a rising, a concession or a crushing, a runaway and their hiding
  "band",
  "uprising",
  "concession",
  "repression",
  "runaway",
  // A changing world (N60–N64): the land changing, an outbreak, a disaster, a new settlement founded, a kingdom born
  "ecology",
  "outbreak",
  "disaster",
  "founded",
  "kingdom-born",
  // Asking for help (N81): a plea made, answered, or turned away
  "plea",
  "plea-answered",
  "plea-refused",
  // A lord's call to arms cried in a square, and one who answered it staying on as an adventurer (N81 step 4)
  "call-to-arms",
  // Stories (N20–N21): the player told that something they did led to something notable
  "callback-told",
  // A world that runs itself (N82–N90): a rivalry and its turns, a dream taken up, won or lost, a young person stirred by a song, a relic
  // found, a gang formed or fighting, a name put up as wanted, a feast kept, a hard season's loss, a founding party led out
  "rivalry",
  "dream",
  "dream-won",
  "dream-failed",
  "inspired",
  "relic-found",
  "gang",
  "gang-fight",
  "wanted",
  "feast",
  "hardship",
  "founding-party",
  // Everything is built by someone (N96): a site finished by its hands, forced labour called, a market charter granted, beacons lit
  "built",
  "corvee",
  "charter",
  "beacon",
  // The living economy (N94): a merchant's run sold well, a caravan taken on the road, a merchant gone broke, a bread riot, a theft from need
  "trade-run",
  "caravan-raided",
  "went-broke",
  "bread-riot",
  "need-theft",
  // A whole life (N93): mourning and what grief turned to, rites (funerals, namings, wedding feasts), a stillbirth, an orphan taken in or
  // left, a will read, a stepfamily, a lasting wound, a byname, an old master handing on, alms, a veteran's war tale, the elders' council,
  // levies home for the harvest
  "mourning",
  "funeral",
  "naming",
  "wedding-feast",
  "stillbirth",
  "fostered",
  "orphaned",
  "will-read",
  "stepfamily",
  "lasting-wound",
  "byname",
  "retired",
  "alms",
  "war-tale",
  "elders-council",
  "home-for-harvest",
  // Land, money and class (N97): land bought, enclosed, a family evicted, goods seized, a loan, bondage for debt, freedom bought, a rise or
  // fall in rank, a marriage payment made or left unpaid, goods hidden from the collector, a tax revolt, a poacher caught, a guild burial
  "enclosure",
  "evicted",
  "goods-seized",
  "loan",
  "debt-bondage",
  "bought-freedom",
  "rose-in-rank",
  "fell-in-rank",
  "dowry",
  "dowry-unpaid",
  "hid-goods",
  "tax-revolt",
  "poached",
  "guild-burial",
  // Inner life (N98): coping with strain, a habit taken or beaten, a mind turned, odd acts of the mad, friends made, sworn and broken, a
  // household moving for a reason, an oath sworn, kept or broken, faith found or lost or changed, a neighbours' quarrel, envy, forbidden
  // lovers meeting, eloping, disowned or given their way.
  "strain",
  "habit",
  "habit-beaten",
  "madness",
  "mad-act",
  "friendship",
  "friendship-broken",
  "moved-for-reason",
  "oath",
  "oath-kept",
  "oath-broken",
  "faith-changed",
  "quarrel",
  "envy",
  "secret-love",
  "elopement",
  "disowned",
  // Faith lived (N99): a holy dead venerated and made a saint, a cure at the shrine, relics stolen or faked; a religious house founded,
  // vows taken, a house plundered; a place's scapegoat and a lynching; a preacher risen and a revival's end; a deathbed gift, a pardon
  // bought, a fast broken; an offering at, or the desecration of, a holy place; a priest raised or stripped; a minority fleeing; an order
  // of knights founded or put down.
  "venerated",
  "canonised",
  "miracle",
  "relics-stolen",
  "fake-relics",
  "house-founded",
  "took-vows",
  "house-plundered",
  "scapegoat",
  "lynching",
  "preacher",
  "revival",
  "deathbed-gift",
  "indulgence",
  "fast-broken",
  "desecration",
  "clergy-rise",
  "defrocked",
  "minority-fled",
  "knight-order",
  // Crime and justice (N100): a shop made to pay or smashed for refusing, a shopkeeper who went to the watch; a prisoner fed or left
  // hungry; stolen goods on a far stall and known again; a watchman bought; a swindler's trick; a captive taken, ransomed, rescued or
  // lost; a crowd at the stocks or gallows; blood money paid; an informer and one unmasked; a black market; a strike and an outsider
  // fined; a judge's court; an outlaw and a pardon; a patrol on the road.
  "protection",
  "shop-smashed",
  "went-to-watch",
  "gaol-hunger",
  "stolen-seen",
  "watch-bought",
  "swindle",
  "captive-taken",
  "ransom-paid",
  "captive-rescued",
  "captive-lost",
  "pilloried",
  "blood-money",
  "informer",
  "informer-unmasked",
  "black-trade",
  "strike",
  "guild-fine",
  "assize",
  "outlawed",
  "outlaw-robbery",
  "outlaw-pardoned",
  "road-patrol",
  // Politics and war (N101): a ward sent to a foreign court, held as a hostage, come home; a plot at court, leaked, a plotter fled by
  // night, a plot's stroke; a crown law defied; an envoy sent, received, insulted or killed; a candidate's speech and a vote bought; a lords'
  // feud, a barn burned, a feud settled by the crown; the ruler's progress and a petition heard; a law cried after an event; a moot and its
  // reeve; a child known by their likeness, owned or denied; a sally, a breach, a siege's terms; a free company hired or plundering; fields
  // burned and refugees; a knight errant; prisoners home and a peace sealed by marriage, rebuilding; a scout's report; a chain gang.
  "ward-sent",
  "ward-hostage",
  "ward-home",
  "court-plot",
  "plot-leaked",
  "courtier-fled",
  "plot-struck",
  "custom-defied",
  "envoy-sent",
  "envoy-received",
  "envoy-insulted",
  "envoy-killed",
  "campaign-speech",
  "vote-bought",
  "lord-feud",
  "barn-burned",
  "feud-settled",
  "royal-progress",
  "petition-heard",
  "edict-cried",
  "moot",
  "reeve-chosen",
  "likeness-seen",
  "child-recognised",
  "child-denied",
  "siege-sally",
  "walls-breached",
  "siege-terms",
  "company-hired",
  "company-plunder",
  "fields-burned",
  "refugees",
  "knight-errant",
  "prisoners-exchanged",
  "peace-marriage",
  "rebuilt",
  "scouted",
  "chain-gang",
  // Land and animals (N102): a murrain, rats in the granary, blight or locusts; an ox dead, a foal, a horse sold, stolen or taken for the
  // war; forest cleared, a flood, fields gone back to the woods; the land forced; a beast grown wary or bold; a new vein, bad air in the
  // mine; wolves at the door, a bite; sledding, a full tavern; a fright in the night; trees planted, an orchard bearing, one burned.
  "murrain",
  "granary-rats",
  "crop-blight",
  "ox-died",
  "foal-born",
  "horse-sold",
  "horse-stolen",
  "horse-to-war",
  "forest-cleared",
  "flooded",
  "scrub-returned",
  "land-forced",
  "beast-wary",
  "beast-bold",
  "vein-found",
  "bad-air",
  "wolves-at-door",
  "beast-bite",
  "sledding",
  "tavern-rain",
  "night-scare",
  "planted",
  "orchard-bore",
  "orchard-burned",
  // Knowledge and the wider world (N103).
  "left-school",
  "book-copied",
  "book-bought",
  "books-burned",
  "new-way",
  "way-taken-up",
  "way-scorned",
  // Weapon types smiths invent (N130).
  "weapon-invented",
  "weapon-copied",
  "weapon-bought",
  "secret-caught",
  "secret-stolen",
  "ways-mocked",
  "remembrance",
  "patron-work",
  "healer-sought",
  "quack-harm",
  "craze",
  "tongue-learned",
  "childhood-friends",
  "childhood-enemies",
  "apprentice-beaten",
  "journeyman",
  "masterpiece",
  "masterpiece-failed",
  "letter-written",
  "letter-opened",
  "letter-read-aloud",
  "map-drawn",
  "notice-cried",
  "notice-read",
  "boat-sunk",
  "boat-robbed",
  // Neighbours, streets and daily life (N104).
  "quarter-turned",
  // Where people eat (N127).
  "eatery-opened",
  "eatery-shut",
  "fine-opened",
  "fine-shut",
  "ruin-retaken",
  "stones-carted",
  "ruin-searched",
  "byname-earned",
  "fashion-taken",
  "sumptuary-fined",
  "neighbours-greeted",
  "neighbours-jeered",
  "boundary-quarrel",
  "boundary-fight",
  "town-game",
  "refugees-welcomed",
  "refugees-turned-away",
  "embargo",
  "embargo-smuggled",
  "visit-kin",
  "street-show",
  "street-brawl",
  "child-lost",
  "servant-hired",
  "servant-stole",
  "servant-loyal",
  "master-cruel",
  "childhood-fever",
  "came-through",
  "lean-diet",
  // Everything needs something (N105).
  "home-fell",
  "home-rebuilt",
  "forge-cold",
  "beast-starved",
  "thing-broke",
  "fraud-caught",
  "woodworm",
] as const;
export type EventKind = (typeof EVENT_KINDS)[number];

export interface GameEvent {
  id: string;
  day: number;
  hour: number;
  kind: EventKind;
  /** Who did it: "player", an NPC id or a creature uid. */
  actor: string;
  /** Who it was done to. */
  target: string;
  /** A short description for logs: what was said, bought or promised. */
  details: string;
  /** 1-10. Low-importance events are pruned first. */
  importance: number;
  /** Where it happened, if known (a description, "the forge"). */
  where?: string;
  /** The place id (game/schedule.ts), for witnesses. */
  place?: string;
  /** NPC ids who saw it happen (set in code). */
  witnesses?: string[];
  /** NPC ids who know of it: the witnesses, then whoever heard through gossip. */
  knownBy?: string[];
  /** The reason behind it, when a choice made it happen: who was picked and why, what the NPC wanted (N17). */
  why?: string;
  /** Earlier events (ids, or realm refs) that led to this one (N20 fills it). */
  causedBy?: string[];
  /** The settlement it happened in and its kingdom (N24's scopes). */
  site?: string;
  kingdom?: string;
}

/** For loading saves: a malformed event is dropped, not trusted. */
export const EventSchema = z.object({
  id: z.string().min(1),
  day: z.number().int(),
  hour: z.number().int().min(0).max(23),
  kind: z.enum(EVENT_KINDS),
  actor: z.string(),
  target: z.string(),
  details: z.string(),
  importance: z.number().min(0).max(10),
  where: z.string().optional(),
  place: z.string().optional(),
  witnesses: z.array(z.string()).optional(),
  knownBy: z.array(z.string()).optional(),
  why: z.string().optional(),
  causedBy: z.array(z.string()).optional(),
  site: z.string().optional(),
  kingdom: z.string().optional(),
});

/** Keep the valid events from a save. */
export function parseEvents(raw: unknown[] | undefined): GameEvent[] {
  return (raw ?? []).flatMap((e) => {
    const r = EventSchema.safeParse(e);
    return r.success ? [r.data as GameEvent] : [];
  });
}

/** Most events kept in a save. Past this, the least important (then oldest) go. (The database keeps them all: game/db.ts.) */
export const MAX_EVENTS = knob("events.max_events", 300, [0, 1200], "Most events kept in a save. Past this, the least important (then oldest) go. (The database keeps them all: game/db.ts.)", { int: true });

/** Listeners told of every new event (the long-term archive in game/db.ts). */
const listeners: Array<(e: GameEvent) => void> = [];
export function onEvent(listener: (e: GameEvent) => void): () => void {
  listeners.push(listener);
  return () => {
    const at = listeners.indexOf(listener);
    if (at >= 0) listeners.splice(at, 1);
  };
}

type EventWorld = Pick<WorldSnapshot, "day" | "hour" | "location"> & { events?: GameEvent[]; present?: string[]; player?: { place?: string }; nextEventSeq?: number };

/**
 * Add an event to the world's log and return it. Prunes the log past MAX_EVENTS.
 * Witnesses default to the NPCs present in the scene (world.present) plus the
 * target if it's an NPC: whoever was there saw it.
 */
export function recordEvent(
  world: EventWorld,
  event: Omit<GameEvent, "id" | "day" | "hour" | "where"> & { where?: string },
): GameEvent {
  const witnesses = event.witnesses ?? defaultWitnesses(world, event);
  // The sequence is in the save, so the same run gives the same ids (N18).
  const id = `e${world.day}-${world.hour}-${(world.nextEventSeq = (world.nextEventSeq ?? 0) + 1)}`;
  // Its causes: the ones given, then the scope's (N20), never itself or anything later.
  const causedBy = causesFor(id, event.causedBy);
  const full: GameEvent = {
    id,
    day: world.day,
    hour: world.hour,
    where: event.where ?? world.location,
    ...event,
    ...(causedBy ? { causedBy } : {}),
    ...(event.place ?? world.player?.place ? { place: event.place ?? world.player!.place } : {}),
    witnesses,
    knownBy: [...new Set([...(event.knownBy ?? []), ...witnesses])],
  };
  const log = (world.events ??= []);
  log.push(full);
  if (log.length > MAX_EVENTS()) {
    // Drop the least important event, oldest first among equals.
    let drop = 0;
    for (let i = 1; i < log.length; i++) if (log[i]!.importance < log[drop]!.importance) drop = i;
    log.splice(drop, 1);
  }
  for (const l of listeners) l(full);
  return full;
}

/** Who saw it, when the caller doesn't say: the NPCs in the scene, and the NPC it was done to or by. */
function defaultWitnesses(world: EventWorld, event: Pick<GameEvent, "actor" | "target">): string[] {
  const npcIds = [event.actor, event.target].filter((x) => x !== "player" && !x.includes("-"));
  return [...new Set([...(world.present ?? []), ...npcIds])];
}

/** An NPC learns of an event (gossip). Returns true if it's news to them. */
export function learnEvent(event: GameEvent, npcId: string): boolean {
  const known = (event.knownBy ??= []);
  if (known.includes(npcId)) return false;
  known.push(npcId);
  return true;
}

/** Does this NPC know the event happened? */
export function knowsEvent(event: GameEvent, npcId: string): boolean {
  return (event.knownBy ?? event.witnesses ?? []).includes(npcId);
}

/** Events between the player and one NPC, newest last. */
export function eventsWith(world: { events?: GameEvent[] }, npcId: string): GameEvent[] {
  return (world.events ?? []).filter((e) => e.actor === npcId || e.target === npcId);
}

/** Events on one day, most important first. */
export function eventsOn(world: { events?: GameEvent[] }, day: number): GameEvent[] {
  return (world.events ?? []).filter((e) => e.day === day).sort((a, b) => b.importance - a.importance);
}
