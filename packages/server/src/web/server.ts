import { moodLine } from "../game/mood/model.js";
import { FEED_SCOPES, playerFeed, type FeedScope } from "../game/realm/feed.js";
import { buildLookOf } from "../game/culture/look.js";
import { cultureAt } from "../game/culture/model.js";
import { startCandidates } from "../game/realm/start.js";
import { boardView, playerClaim, playerGiveUp, playerJoinParty } from "../game/market/player.js";
import { giveBack, itemsView } from "../game/items/player.js";
import { faithView, playerAttend, playerConfess, playerPray } from "../game/faith/player.js";
import { leisureView, playerContest, playerGamble, playerOrganise, playerRematch, playerRig } from "../game/leisure/player.js";
import { generateRealm } from "../game/realm/generate.js";
import { maxSkipHours, passUntil, summaryLines, type WakeCondition } from "../game/time/pass.js";
import { follow, unfollow } from "../game/follow/follow.js";
import { playerWrites } from "../game/follow/letters.js";
import { enter, groundIn, householdOf, interiorAt, lockedNow, makeWay, peopleInside, search, stepInside, take, takeable, type InsideCtx } from "../game/interior/inside.js";
import { doorstep, floorTiles, furnitureOn, ITILE, type InsideView, type TileKind } from "@garden-of-eden/shared";
import { doorOf, lookOf } from "../view/frame.js";
import { actOf } from "../view/act.js";
import { outsideDoor } from "../view/doors.js";
import { placeOne, standFor } from "../view/stands.js";
import type { Stage } from "@garden-of-eden/shared/view";
import { floraCountry } from "../view/flora.js";
import { castOf } from "../view/cast.js";
import { localeOf } from "../view/locale.js";
import { keptBy } from "../game/husbandry/mounts.js";
import { beastCard } from "../game/husbandry/view.js";
import { roadQualityAt } from "../view/roads.js";
import { homeTip, lampsDark } from "../game/supply/view.js";
import { peekNeeds } from "../game/supply/state.js";
import { marksToDraw } from "../game/marks/rules.js";
import { animalsNear, gameWarning, huntAnimal, huntReach, natureView, plantsSeen, roadSpecies, showToHerbalist, tameStray, useWildItem } from "../game/nature/wild.js";
import { loadSpecies } from "../game/nature/species.js";
import { wildNear } from "../game/road/wild.js";
import { forceGate, offerBribe, onDuty, playerMayEnter, refusal, sneakPast, type Post } from "../game/town/access.js";
import { districtAt } from "./districtLayout.js";
import { surrenderToJustice } from "../game/crime.js";
import { captiveAct, isCaptive, isHeld } from "../game/law/taken.js";
import { attendHours } from "../game/live/attend.js";
import { callerHere, callOffers } from "../game/live/callers.js";
import { liveOffers } from "../game/live/player.js";
import { eatTaboo, societyAct, societyView } from "../game/society/player.js";
import { knownView } from "../game/society/playerWorld.js";
import { knownRealmView } from "../view/known/map.js";
import { chartOf } from "../view/known/chart.js";
import { reportFind, unreported } from "../game/road/wildPlaces.js";
import { commutersNear, commuteWords } from "../game/road/commute.js";
import { fieldStagesIn } from "../game/farm/day.js";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { readFileSync, existsSync, statSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "../config.js";
import { absoluteHour, absoluteMinute, advanceMinutes, advanceTime, formatTime } from "../game/clock.js";
import { countItem } from "../game/crafting.js";
import {
  type Creature,
  creatureAmbush,
  creatureBeatsPlayer,
  type CreatureRound,
  creatureStats,
  creatureTurn,
  fightCreature,
  fleeCreature,
  isNotable,
  loadCreatureTemplates,
  passCreatureTime,
} from "../game/creatures.js";
import { passVillageNights } from "../game/underworld.js";
import { rankForLevel, xpToNextLevel } from "../game/levels.js";
import { SaveMismatchError, saveWorld, type SavedWorld } from "../game/save.js";
import { openWorld } from "../game/openWorld.js";
import { acquireSaveLock } from "../store/lock.js";
import {
  DEFAULT_SESSION_HOURS,
  feePerHour,
  hoursToNextLevel,
  MAX_SESSION_HOURS,
  parseSkill,
  quoteTraining,
  TRUST_FOR_TIER,
  teachableSkills,
  trustCap,
} from "../game/training.js";
import { allSpawnRules, denKey } from "../game/spawning.js";
import { rulesFor } from "../game/realm/spawnrules.js";
import { peekSite } from "../game/site.js";
import { describeObjective, findQuest, questProgress, recordCreatureDefeat } from "../game/quests.js";
import { makeProvider, providerLabel, unreachableMessage } from "../llm/index.js";
import { isSmith, notForSaleReason, npcPrice } from "../npc/actions.js";
import {
  armorValue,
  equip,
  equippedWeapon,
  gearLimit,
  isBroken,
  playerGearRank,
  playerSlots,
  repairCost,
  slotFor,
  SLOTS,
  slotsUsed,
  unequip,
} from "../game/gear.js";
import { ENCHANT_WORDS, enchantmentOf } from "../game/magic/enchant.js";
import { schoolById } from "../game/magic/model.js";
import { NpcAgent } from "../npc/NpcAgent.js";
import { npcSlots, statsOf } from "../npc/state.js";
import { ageOn, atPeak, growthStatus, isReady, xpToNextTier } from "../game/life.js";
import { teachCap } from "../game/training.js";
import { TITLES } from "../game/titles.js";
import { speciesOf } from "../world/species.js";
import { SKILLS, skillLevel, TIERS } from "../npc/skills.js";
import type { NpcPersona, TurnResult } from "../npc/types.js";
import { AREA_WALK_MINUTES, CREATURE_COLORS, distance, PLAYER_START, spriteColor, TALK_RANGE } from "./map.js";
import { bornAge, bornKids, describeFamily, familyOf, propose, spouseOf } from "../game/family.js";
import { romanceStageFor } from "../npc/relationship.js";
import { formatMoney } from "../game/money.js";
import { passVillage } from "../game/village.js";
import { type AreaId, areaOfPlace, currentPlan, describePlan, PLACE_NAMES, type PlaceId, workplaceOf } from "../game/schedule.js";
import { Scene, sceneTurn } from "../game/scene.js";
import { folkLife } from "../game/lifecourse/view.js";
import { folkPurse } from "../game/estates/view.js";
import { folkMind } from "../game/mind/view.js";
import { giftOf, peekMagic } from "../game/magic/model.js";
import { historyOf, keyOf } from "../game/items/notable.js";
import { ITEM_TIERS, type ItemTier, notableIdOf, weaponFor } from "../game/items.js";
import type { NotableRow } from "../store/notableStore.js";
import { describeNpcAppearance, describePlayerAppearance, isBloodied } from "../npc/appearance.js";
import { journalByNpc } from "../game/journal.js";
import { FAVOUR_KINDS, type FavourKind, loanDue } from "../game/favours.js";
import { quoteCommission, balanceDue } from "../game/commissions.js";
import { tradeRecipes } from "../game/crafting.js";
import { designRecipes, makingView, playerInvent } from "../game/arms/player.js";
import { forgeCtx, smithHere } from "../game/arms/forge.js";
import { todayInfo, describeToday } from "../game/events-calendar.js";
import { fearOf, friendshipOf, holdsGrudge, respectOf } from "../npc/relationship.js";
import { strongestEmotion } from "../npc/emotions.js";
import { OFFERED_SERVICES } from "../game/services.js";
import { Town } from "../game/town.js";
import { dressingOf, pavedOf } from "../game/town/dressing.js";
import { WorldStore } from "../game/db.js";
import { bindCatalog } from "../catalog/catalog.js";
import { emotionDef } from "../catalog/kinds.js";
import { feelingsOfRow, ROW_FELT } from "../game/people/kinds.js";
import { bindTuning, setTuning, type TuneRequest } from "../catalog/tuning.js";
import { adminDef } from "../game/invent/admin.js";
import type { AdminDefRequest } from "@garden-of-eden/shared";
import { pickEmbedder } from "../game/embeddings.js";
import { OllamaEmbedder } from "../llm/ollama.js";
import { forage, playerCraft } from "../game/gathering.js";
import { destinations } from "../game/realm/travel.js";
import { roadDataOf } from "../game/road/generateRoads.js";
import { heldSpot, partiesNear } from "../game/road/hold.js";
import { PLAYER_PACE } from "../game/road/walk.js";
import { shortestWay } from "@garden-of-eden/shared";
import { topUp } from "../game/road/needs.js";
import { eateryAt } from "../game/table/state.js";
import { foodAtHome } from "../game/table/larder.js";
import { fineSigns } from "../game/fine/view.js";
import { eaterySigns } from "../game/table/view.js";
import { bodyHours, bodySlow, bodyView, type BodyHours } from "../game/body/day.js";
import { areaWords, DEN_COLORS, exitTo, exitUnder, PLAIN_VILLAGE, siteMap, type SiteMap } from "./sites.js";
import { ongoing } from "../game/realm/diplomacy.js";
import { jumpsOf, realmView } from "../game/realm/view.js";
import { dungeonsInReach, GUILD_FEE, guildRank, inGuild, joinGuild, mouthOf, playerDelve } from "../game/realm/wilds.js";
import { lootBody } from "../game/loot.js";
import { sneak } from "../game/stealth.js";
import { playerMenuAct } from "../game/choice/player.js";
import { bountyOf, openCrimes, payFine, surrender } from "../game/crime.js";
import { describeStandings, describeFactionView, joinFaction } from "../game/factions.js";
import { describeReputation } from "../game/reputation.js";
import { raiseAttribute } from "../npc/growth.js";
import { ABILITIES, abilitiesFor, parseAbility } from "../game/abilities.js";
import { dismiss } from "../game/party.js";
import { describeStatuses } from "../game/status.js";
import { visibleHealth } from "../game/health.js";
import { describeArcs } from "../npc/arcs.js";
import type { Room, SeenPlace } from "../view/world.js";
import { CrowdSim, Ground, interiorWalkable, type CrowdCast, type CrowdDay, WANDER_MINUTES, DEFAULT_VOICE, MAX_SPEAK_CHARS, speakable, type GameEvent, type NewsItem, type NpcView, type Pos, type Snapshot, type StreamEvent } from "@garden-of-eden/shared";
import type { AppliedAction } from "../npc/types.js";
import { ActionQueue } from "./queue.js";
import { captureFrame, turnEvents } from "../game/turnEvents.js";
import { setUpVoice } from "../voice/tts.js";
import { parseTownsfolkId } from "../game/realm/townsfolk.js";
import { weatherOn, whereOf } from "../game/weather.js";
import { townEventsOn } from "../game/events-calendar.js";
import type { AdminContext } from "../admin/context.js";
import { timed } from "../metrics/timing.js";
import { adminAllowed, handleAdmin, refuseAdmin } from "./routes/admin.js";
import { isCalled } from "../npc/steerNotes.js";
import { createHash } from "node:crypto";
import { InputJournal, RecordingProvider, ReplayProvider, type InputEntry } from "../game/share/inputs.js";
import { encodeMbWorld, exportWorld } from "../store/exchange.js";
import { worldHash, worldHashParts } from "../game/hash.js";
import { raisedAt } from "../game/occasions/day.js";
import { stageOf as stageFor } from "../game/occasions/ground.js";
import { groundAt, landOf, walkableAt } from "../game/road/ground.js";
import { wayToward } from "../game/road/walk.js";
import { placedAt, placeNear, tileIn } from "../game/road/placed.js";
import type { ViewHost } from "../view/host.js";
import { attachViews } from "../view/socket.js";

const PORT = Number(process.env.PORT ?? 3000);
// The browser game, built by `npm run build` (packages/client). `npm run dev` serves it from Vite instead.
const WEB_DIR = fileURLToPath(new URL("../../../client/dist/", import.meta.url));

// ---- Game setup (same data and rules as the CLI) ----

/** Everyone who talks, by id: made by the game as the player meets them (game/talkers.ts), and kept by the town. Nothing is hand-written. */
let ids: string[] = [];
const personas: Record<string, NpcPersona> = {};
/** An NPC's own spot on the map (where they work), or null when their workplace is on another map (N15). */
const ownSpot = (id: string) => here().npcSpot(id, workplaceOf(personas[id]!));
/** An NPC's sprite colour, wherever they are. */
const npcColor = (id: string) => {
  const sim = parseTownsfolkId(id) ? crowd : null;
  const i = sim?.index.get(id);
  if (sim && i !== undefined) return sim.roster.people[i]!.color;
  return ownSpot(id)?.color ?? spriteColor(id);
};
/** The settlement the player is at (N14), or a plain village when there's no realm. */
const siteInfo = () => (world.realm?.settlements[town.site()] ?? PLAIN_VILLAGE);
/** The map the player is on (N14, N15): the village of the place they're at, or one of its localities. */
const here = (): SiteMap => siteMap(siteInfo(), town.area(), world.realm);
/** Who's about where the player is: the talkers of this place, and whoever travels with them. */
const local = (): string[] => (town.road.onRoad() ? town.road.travellersNear().filter((id) => agents[id]) : town.localIds());

// ---- The townsfolk (N16) ----

/** The simulation of the townsfolk of the village the player is in (the town keeps it, N37), as of the last time it was asked for. */
let crowd: CrowdSim | null = null;
/** The townsfolk of the village the player is in, or null (a locality, no realm). */
function crowdHere(): CrowdSim | null {
  crowd = town.crowdSim();
  return crowd;
}
/** Today's conditions, for where the townsfolk go. */
function crowdDay(): CrowdDay {
  const sim = world.realm && town.area() === "village" && !town.road.onRoad() ? town.crowdSim() : null;
  return withCast(town.site(), here, sim, town.crowdDay());
}
/**
 * The day with those of a place's people who have a part in its scenes (view/cast.ts), chosen once an hour. Only the game's own server sees
 * it: the town's hours (chatter, what the world remembers) follow `town.crowdDay()`, so the world runs the same with nobody watching.
 */
const castMemo = new Map<string, { key: string; sim: CrowdSim; json: string; cast: CrowdCast[]; live?: CrowdCast[]; both?: CrowdCast[] }>();
function withCast(site: string, map: () => SiteMap, sim: CrowdSim | null, today: CrowdDay): CrowdDay {
  const realm = world.realm;
  if (!realm || !sim) return today;
  const key = `${world.day}|${world.hour}`;
  let memo = castMemo.get(site);
  if (memo?.key !== key || memo.sim !== sim) {
    const locale = localeOf(realm, site, store);
    // The same day and the same doings: the same people, so nobody is called away halfway through.
    const json = `${world.day}|${today.weather}|${today.curfew ? 1 : 0}|${sim.roster.people.length}|${JSON.stringify(locale)}`;
    const cast = memo?.json === json && memo.sim === sim ? memo.cast : locale ? castOf({ realm, site, day: world.day, locale, stage: stageOf(site, map()), map: sim.map, people: sim.roster.people, today }) : [];
    // The place the player is in and one in view from the road are all that is ever asked for.
    if (castMemo.size > 4) castMemo.clear();
    castMemo.set(site, (memo = { key, sim, json, cast }));
  }
  if (memo.cast.length === 0) return today;
  if (!today.cast) return { ...today, cast: memo.cast };
  // Whoever has a part in something going on live (N108) is there, not at a scene of the day's.
  if (memo.live !== today.cast) {
    const live = new Set(today.cast.map((c) => c.id));
    memo.live = today.cast;
    memo.both = [...memo.cast.filter((c) => !live.has(c.id)), ...today.cast];
  }
  return { ...today, cast: memo.both! };
}
/** Where the scenes of a village are laid out (game/occasions/ground.ts). */
const stageOf = (site: string, map: SiteMap): Stage => stageFor(world.realm ?? null, site, map);
const minuteOfDay = () => world.hour * 60 + (world.minute ?? 0);
/** Where one of the townsfolk is now, or null if they're not of this village. */
function townsfolkAt(id: string) {
  const sim = crowdHere();
  const i = sim?.index.get(id);
  if (!sim || i === undefined) return null;
  return placeOne(sim, sim.roster.people[i]!, world.day, minuteOfDay(), crowdDay());
}
/** Where the townsfolk who were killed or knocked out lie (not saved: after a restart, outside their door). */
const fallen: Record<string, Pos> = {};
/** The NPC the player last spoke to, and when (game minute): they don't wander off mid-conversation. */
let lastTalk: { id: string; minute: number } | null = null;
const TALK_HOLD_MINUTES = 15;

const llm = makeProvider();
// The long-term store (SQLite): every event, summaries for recall by meaning, the director's log.
const store = new WorldStore(config.dbFile, await pickEmbedder(new OllamaEmbedder()));
// N95: the world's catalog (every kind of creature, people, crop...) is its database's `defs`, seeded from the starting pack.
bindCatalog(store.defs);
// N95 step 2: the knobs this world has set away from the code's defaults.
bindTuning(store.tuning);
const creatureTemplates = loadCreatureTemplates();
let world: SavedWorld;
let agents: Record<string, NpcAgent>;
let town: Town;
/** N23: a replay of a journal, as an observer (REPLAY_INPUTS), instead of a game. */
const replayEntries: InputEntry[] | null = config.replayInputs ? (JSON.parse(readFileSync(config.replayInputs, "utf8")) as InputEntry[]) : null;
const replayLlm = replayEntries ? new ReplayProvider(replayEntries) : null;
/** N23: everything from outside that changes the world, in order (off in a replay: it is the journal being played). */
const journal = new InputJournal(store, () => ({ day: world?.day ?? 0, hour: world?.hour ?? 0, minute: world?.minute ?? 0 }), config.journal && !replayEntries);
/** The day the journal last wrote the world's hash on. */
let checkedDay = -1;
/** NPCs who ran off and will be back, by the game hour they return. Not saved. */
const awayUntil: Record<string, number> = {};
/** The creature the player is fighting, if any. Not saved: a restart ends the fight. */
let engaged: string | null = null;
/** Creatures that won't jump the player again until this game minute (after an escape). Not saved. */
const calmUntil: Record<string, number> = {};
/** Game minutes a creature leaves you be after you get away from it. */
const CALM_MINUTES = 30;
let llmReady = false;
let llmError = "";
/** The tiles the player just walked off, newest first: companions walk in their footsteps. Not saved. */
const trail: Pos[] = [];
const TRAIL_KEPT = 4;
/** Every NPC tool call in the current request, for the attack events (T13). */
let turnActions: AppliedAction[] = [];
// NPC voices (T14): Piper if it's set up, else the browser speaks.
const voice = await setUpVoice(config.voice);

function startGame(fresh: boolean, start: { seed?: number; start?: string } = {}): void {
  // The world and its database come as a pair (N18): a new one starts from an empty database and every place's people are rolled into it.
  const opened = openWorld({ file: config.saveFile, deathsFile: config.deathsFile, templates: creatureTemplates, store, fresh, ...start });
  world = opened.world;
  if (opened.notice) console.log(opened.notice);
  // The session's journal starts from the world as it was loaded (N23): the same load is where a replay starts.
  if (journal.on) {
    journal.begin(encodeMbWorld(exportWorld(world, store, { journal: false })));
    checkedDay = world.day;
  }
  // A new world starts on its map's own start tile (the road in: maps are sized to their place since N26H), set once the town is up.
  const freshStart = !world.position;
  world.position ??= { ...PLAYER_START };
  crowd = null;
  lastTalk = null;
  heldAt = null;
  for (const key of Object.keys(fallen)) delete fallen[key];
  for (const key of Object.keys(awayUntil)) delete awayUntil[key];
  engaged = null;
  trail.length = 0;
  for (const key of Object.keys(calmUntil)) delete calmUntil[key];
  news.length = 0;
  town?.close();
  // People met in another world don't belong in this one: the town fills this from the world's own talkers.
  for (const id of Object.keys(personas)) delete personas[id];
  town = replayLlm
    ? new Town({ personas, creatureTemplates, world, llm: replayLlm, backgroundLlm: replayLlm, store, replay: true })
    : new Town({ personas, creatureTemplates, world, llm: new RecordingProvider(llm, journal), backgroundLlm: new RecordingProvider(makeProvider(), journal), store, journal });
  town.openLand = config.openLand;
  town.clearOfPlaces();
  agents = town.agents;
  ids = town.ids;
  // Today's plans, made off-screen in the background (never in the player's way).
  if (config.planning) town.queuePlans();
  for (const id of ids) {
    const state = agents[id]!.state;
    // A fresh server means nobody is mid-conversation: let fled NPCs come back.
    if (state.outcome === "fled" || state.outcome === "player fled") state.outcome = null;
    if (state.outcome !== "dead") state.conversationOver = false;
    if (world.deaths[id] && state.outcome !== "dead") state.outcome = "dead";
  }
  respawn();
  placeCreatures();
  // Maps grow with their places (N16): a position from an older, smaller map may be in a wall now.
  const pos = world.position!;
  if (freshStart || pos.x < 0 || pos.y < 0 || pos.x >= here().w || pos.y >= here().h || here().isSolid(pos.x, pos.y)) world.position = { ...here().start };
  persist();
}

// ---- Creatures on the map ----

/** Spawn rules (game/spawning.ts): groups that just came due turn up, and ended ones move on. Returns news lines. */
function respawn(): string[] {
  return town.respawn(engaged ? [engaged] : []);
}

/** The den key a creature roams: its own (another place's beasts and outlaws), its spawn rule's place, else its kind's. */
const denKeyOf = (c: Creature) => c.den ?? denKey(town.rules(), town.siteHere().spawns, c);

/** The den a creature roams on the map the player is on, or undefined if it's elsewhere (N15). */
function denOf(c: Creature) {
  return here().dens[denKeyOf(c)];
}

/** A creature by uid: where the player is. */
const creatureById = (uid: string): Creature | undefined => town.creaturesNow()[uid];

/**
 * Creatures that are on the map now: alive, not run off, and with their den on this
 * map: the place's own, with the beasts of its woods and the outlaws of its camp as the
 * realm has them (N15, game/realm/haunts.ts).
 */
function presentCreatures(): Creature[] {
  // On the road (N26F): the pack's beasts and the gang's people who came out of their territory, where they stand.
  if (town.road.onRoad()) return Object.values(town.roadCreatures).filter((c) => !c.outcome && c.pos && creatureTemplates[c.template]);
  return Object.values(town.creaturesHere()).filter((c) => !c.outcome && (following(c) || denOf(c)) && creatureTemplates[c.template]);
}

/** Creatures following the player (escorts): they don't go back to their den or wander. */
const following = (c: Creature) => town.escorted().has(c.uid);

function tileTaken(x: number, y: number, except?: Creature): boolean {
  if (here().isSolid(x, y)) return true;
  if (world.position && world.position.x === x && world.position.y === y) return true;
  if (local().some((id) => { const at = npcPos(id); return at !== null && at.x === x && at.y === y; })) return true;
  return presentCreatures().some((c) => c !== except && c.pos?.x === x && c.pos?.y === y);
}

/** Give every creature that lacks one (new, or back from running off) a free tile in its den. */
function placeCreatures(): void {
  for (const c of presentCreatures()) {
    if (following(c) && c.pos) continue;
    const den = denOf(c);
    if (!den) continue;
    const inDen = c.pos && c.pos.x >= den.x0 && c.pos.x <= den.x1 && c.pos.y >= den.y0 && c.pos.y <= den.y1;
    if (inDen && !tileTaken(c.pos!.x, c.pos!.y, c)) continue;
    const free: Array<{ x: number; y: number }> = [];
    for (let y = den.y0; y <= den.y1; y++) for (let x = den.x0; x <= den.x1; x++) if (!tileTaken(x, y, c)) free.push({ x, y });
    // Where a beast stands on screen: from the world's seed, so a replay (N23) puts it in the same place.
    if (free.length > 0) c.pos = free[Math.floor(town.rngFor("screen")() * free.length)]!;
  }
}

/** Creatures roam a step within their den (not the one fighting the player). The rolls are from the world's seed, so a replay (N23) walks them the same. */
function wander(): void {
  const rng = town.rngFor("screen");
  for (const c of presentCreatures()) {
    if (c.uid === engaged || !c.pos || following(c) || rng() < 0.4) continue;
    const den = denOf(c);
    if (!den) continue;
    const [dx, dy] = [[1, 0], [-1, 0], [0, 1], [0, -1]][Math.floor(rng() * 4)]!;
    const x = c.pos.x + dx!;
    const y = c.pos.y + dy!;
    if (x < den.x0 || x > den.x1 || y < den.y0 || y > den.y1 || tileTaken(x, y, c)) continue;
    c.pos = { x, y };
  }
}

function persist(): void {
  timed("persist", () => {
    for (const id of ids) world.npcStates[id] = agents[id]!.state;
    saveWorld(config.saveFile, world, store);
  });
}

async function checkLlm(): Promise<void> {
  // A replay's model is the journal; whether one was there is the journal's to say (each act carries it).
  if (replayEntries) return;
  try {
    await llm.warmUp();
    llmReady = true;
    llmError = "";
  } catch (err) {
    llmReady = false;
    llmError = unreachableMessage(err);
  }
}

// ---- Time ----

/** Write a death to the permanent record (once). Natural deaths happen while time passes, not only in fights. */
function recordDeath(id: string): void {
  town.recordDeath(id);
}

/**
 * Let `hours` pass for the whole village (N6): NPCs live their hours together (meals at
 * the inn, gossip), creatures age, hunt and roam, and at night bandits deal and raid.
 */
function passHours(hours: number, how: BodyHours = "awake"): string[] {
  return timed("passHours", () => passHoursNow(hours, how));
}

function passHoursNow(hours: number, how: BodyHours): string[] {
  const from = { day: world.day, hour: world.hour };
  const seen = world.realm && town.store && town.area() === "village" && !town.road.onRoad() ? { site: town.site(), cast: crowdDay().cast ?? [] } : null;
  // The village, creatures, the night's dealings and raids, spawns, then the consequences (game/town.ts).
  // What was said becomes memories (SQLite, recalled by meaning).
  for (const id of ids) town.summarise(id);
  const log = town.passHours(hours, { keep: engaged ? [engaged] : [] });
  // Whoever stood together at the scenes that have just ended was there (N115): they know each other better, and can say so.
  if (seen) attendHours({ realm: world.realm!, store: town.store! }, world, seen.site, from, hours, seen.cast);
  // The player's own hours: meals, a bed for the night, the cold (N113).
  log.push(...bodyHours(town, from, hours, how));
  placeCreatures();
  wander();
  for (const [id, until] of Object.entries(awayUntil)) {
    if (absoluteHour(world) >= until) {
      delete awayUntil[id];
      if (agents[id]!.state.outcome === "fled") agents[id]!.state.outcome = null;
      log.push(`${personas[id]!.name} is back.`);
    }
  }
  return log;
}

/** Walking moves the clock a minute at a time; each new hour the village gets an hour of life. */
function walkMinutes(minutes: number): string[] {
  const before = absoluteHour(world);
  advanceMinutes(world, minutes);
  const crossed = absoluteHour(world) - before;
  if (crossed <= 0) return town.firstHourTick();
  advanceMinutes(world, -crossed * 60); // passHours moves the clock itself
  return [...passHours(crossed), ...town.firstHourTick()];
}

/** A step in a village or a room takes what one on the road does, about nine seconds: they add up until a minute has gone by. */
function stepTime(): string[] {
  const clock = (world.player.stepClock ?? 0) + config.stepMinutes * bodySlow(world);
  const minutes = Math.floor(clock + 1e-9);
  world.player.stepClock = Math.max(0, clock - minutes);
  return walkMinutes(minutes);
}

/** Where an NPC is (N6), or null when they're not out on the map (asleep, at home, dead or run off). */
function npcPlace(id: string): PlaceId | null {
  if (awayUntil[id] !== undefined) return null;
  return town.placeOf(id);
}

/**
 * The tile an NPC stands on now: their spot at the place they're at, if that place is
 * on the map the player is on (N15). The dead lie where they fell (their own spot).
 */
/** Where the one the player is talking to stood when the talk began: they stay there while it lasts (wandering talkers and townsfolk alike). */
let heldAt: { id: string; pos: Pos } | null = null;

function npcPos(id: string): { x: number; y: number } | null {
  const talking = lastTalk?.id === id && absoluteMinute(world) - lastTalk.minute <= TALK_HOLD_MINUTES;
  const a = agents[id];
  if (!talking || !a || a.isDead || a.state.outcome === "unconscious" || a.state.inCombat || a.state.companion || town.road.onRoad()) {
    if (heldAt?.id === id) heldAt = null;
    return npcPosNow(id);
  }
  if (heldAt?.id === id) return heldAt.pos;
  const pos = npcPosNow(id);
  heldAt = pos ? { id, pos: { x: pos.x, y: pos.y } } : null;
  return pos;
}

/** Is a talker at work that needs something to work at? They stay by it. */
const atWork = (id: string): boolean => standFor(actOf(describePlan(currentPlan(agents[id]!.persona, agents[id]!.state, world)))) !== undefined;

function npcPosNow(id: string): { x: number; y: number } | null {
  // On the road (N26): a traveller is where their journey has them, and the dead lie where they fell.
  if (parseTownsfolkId(id) && town.road.onRoad()) return town.road.travellerPos(id);
  if (agents[id]!.state.dormant || !local().includes(id)) return null;
  // Called over by the admin or the master (game/steer.ts): they come and stand by the player until they have spoken.
  const called = calledSpot(id);
  if (called) return called;
  // The townsfolk (N16) are where the crowd's day has them; the fallen lie where they fell.
  if (parseTownsfolkId(id)) {
    const at = townsfolkAt(id);
    if (agents[id]!.isDead || agents[id]!.state.outcome === "unconscious") {
      if (!fallen[id] && at) fallen[id] = { x: at.x, y: at.y };
      return fallen[id] ?? null;
    }
    delete fallen[id];
    return at?.visible ? { x: at.x, y: at.y } : null;
  }
  if (agents[id]!.isDead || agents[id]!.state.outcome === "unconscious") return ownSpot(id);
  const place = npcPlace(id);
  if (!place || !here().places.includes(place)) return null;
  // A companion out with the player walks a step or two behind them (N8.2), in their footsteps.
  const comp = agents[id]!.state.companion && !agents[id]!.state.inCombat && place === world.player.place ? companionSpot(id) : null;
  if (comp) return comp;
  const base = here().spotAt(place, id) ?? (place === workplaceOf(personas[id]!) ? ownSpot(id) : null);
  if (!base) return null;
  // Nobody stands frozen to one tile all day (N16): a step or two about their spot, every few minutes;
  // but not while fighting (npcPos holds whoever the player is talking to where the talk began).
  // Nor while at work that has its place (view/stands.ts): the smith is at the anvil.
  if (agents[id]!.state.inCombat || agents[id]!.state.companion || atWork(id)) return base;
  const k = Math.floor(absoluteMinute(world) / WANDER_MINUTES);
  return here().wanderSpot(place, id, k, (x, y) => (world.position?.x === x && world.position?.y === y) || presentCreatures().some((c) => c.pos?.x === x && c.pos?.y === y)) ?? base;
}

/** Where a talker of a place seen from the road stands (N106): the spot `npcPosNow` gives once the player is inside. Only looks. */
function spotSeen(site: string, map: SiteMap, sim: CrowdSim | null, day: CrowdDay, id: string): Pos | null {
  const a = agents[id]!;
  const down = a.isDead || a.state.outcome === "unconscious";
  if (parseTownsfolkId(id)) {
    if (down && fallen[id]) return fallen[id];
    const i = sim?.index.get(id);
    const at = sim && i !== undefined ? placeOne(sim, sim.roster.people[i]!, world.day, minuteOfDay(), day) : null;
    return at && (down || at.visible) ? { x: at.x, y: at.y } : null;
  }
  const work = workplaceOf(personas[id]!);
  if (down) return map.npcSpot(id, work);
  const place = awayUntil[id] === undefined ? town.placeOf(id, site) : null;
  if (!place || !map.places.includes(place)) return null;
  const beasts = Object.values(peekSite(world, site)?.creatures ?? {}).filter((c) => !c.outcome);
  const k = Math.floor(absoluteMinute(world) / WANDER_MINUTES);
  const base = atWork(id) ? map.spotAt(place, id) ?? (place === work ? map.npcSpot(id, work) : null) : null;
  if (base) return base;
  return map.wanderSpot(place, id, k, (x, y) => beasts.some((c) => c.pos?.x === x && c.pos?.y === y)) ?? map.spotAt(place, id) ?? (place === work ? map.npcSpot(id, work) : null);
}

/** The talkers and creatures of a place seen from the road, as the snapshot gives those of the place the player is in (N106). */
function aboutSeen(site: string, map: SiteMap, sim: CrowdSim | null, day: CrowdDay): Pick<Snapshot, "npcs" | "creatures"> {
  const npcs = town.aboutAt(site).filter((id) => !agents[id]!.state.dormant && !agents[id]!.state.companion).map((id) => {
    const at = spotSeen(site, map, sim, day, id);
    const i = parseTownsfolkId(id) ? sim?.index.get(id) : undefined;
    const color = sim && i !== undefined ? sim.roster.people[i]!.color : (map.npcSpot(id, workplaceOf(personas[id]!))?.color ?? spriteColor(id));
    return { ...npcView(id), x: at?.x ?? -1, y: at?.y ?? -1, away: at === null, color };
  });
  return { npcs, creatures: creaturesSeen(site, map) };
}

/** The creatures on a place's map (its village's, its woods' or its camp's), seen from outside it. */
function creaturesSeen(site: string, map: SiteMap): Snapshot["creatures"] {
  const st = peekSite(world, site);
  const rules = st ? allSpawnRules(rulesFor(world.realm, site, store.beasts), st, world.day) : [];
  return Object.values(st?.creatures ?? {}).flatMap((c) => {
    const den = c.den ?? denKey(rules, st!.spawns, c);
    return !c.outcome && c.pos && map.dens[den] && creatureTemplates[c.template] && !following(c) ? [creatureView(c, den)] : [];
  });
}

/** A place's woods, camp or mine mouth seen from the land outside it (N117): its ground, and the beasts or outlaws there. */
function localitySeen(site: string, area: AreaId): SeenPlace | null {
  const m = landOf(world.realm!).placed.get(`${site}:${area}`)?.map;
  if (!m) return null;
  return {
    map: { id: m.id, name: m.name, w: m.w, h: m.h, tiles: m.tiles, buildings: m.buildings, talkRange: TALK_RANGE, exits: [], zones: m.zones },
    crowd: null,
    day: town.crowdDay(),
    npcs: [],
    creatures: creaturesSeen(site, m),
    host: { ...placeView(() => site), stage: () => null, marks: () => [] },
  };
}

/**
 * The wild animals in sight, in the player's own tiles: round them on the road, and over the edge of the village they are in (N116), at the
 * same places the road would show them. None in the streets of a settlement lying there (N106).
 */
function wildSeen(): Snapshot["creatures"] {
  const placed = town.road.onRoad() ? null : town.placedHere();
  if (!town.road.onRoad() && !placed) return [];
  const off = placed ? { x: placed.x0, y: placed.y0 } : { x: 0, y: 0 };
  const from = placed ? { x: world.position!.x + off.x, y: world.position!.y + off.y } : undefined;
  const wild = (uid: string, n: number, name: string, kind: string, look: string, x: number, y: number, aggressive: boolean): Snapshot["creatures"][number] =>
    ({ uid, name, kind, x, y, color: CREATURE_COLORS[look] ?? "#8a7a5f", hp: 1, maxHp: 1, rank: "G", age: 0, growth: "wild", titles: [], aggressive, engaged: false, ...(n > 1 ? { herd: n } : {}) });
  const species = loadSpecies().animals;
  const hunted = (kind: string, x: number, y: number) => {
    const reach = huntReach(kind);
    const warn = reach === null ? null : gameWarning(world.realm!, kind, { x, y }, world.day);
    return { ...(reach === null ? {} : { reach }), ...(warn ? { warn } : {}) };
  };
  return [
    // The road's wild animals (N26F): drawn where the shared formula puts them; hunting one makes it a creature.
    ...wildNear(town, 60, from).map((w) => wild(w.id, w.n, w.n > 1 ? `${w.n} ${w.kind === "deer" ? "deer" : `${w.kind}s`}` : w.kind, w.kind, w.kind, w.x, w.y, w.kind === "adder")).map((c) => ({ ...c, ...hunted(roadSpecies(c.kind), c.x, c.y) })),
    // Fauna off the road as well (N28): the species files' animals where the shared formula puts them.
    ...animalsNear(town, 60, from).map((g) => {
      const def = species[g.species]!;
      return { ...wild(g.id, g.n, g.n > 1 ? `${g.n} ${def.plural}` : def.name, g.species, def.creature ?? g.species, g.x, g.y, false), ...hunted(g.species, g.x, g.y) };
    }),
  ]
    .filter((w) => !config.openLand || !placedAt(landOf(world.realm!), w.x, w.y))
    .map((w) => ({ ...w, x: w.x - off.x, y: w.y - off.y }));
}

/** Tiles round the player in which plants are drawn (N125): past the edge of the widest view. */
const PLANTS_SEEN = 42;

/** The plants on the land in sight, in the player's own tiles, as the wild animals are. */
function plantsHere(): NonNullable<Snapshot["plants"]> {
  const placed = town.road.onRoad() ? null : town.placedHere();
  if (!town.road.onRoad() && !placed) return [];
  const off = placed ? { x: placed.x0, y: placed.y0 } : { x: 0, y: 0 };
  return plantsSeen(town, PLANTS_SEEN, placed ? { x: world.position!.x + off.x, y: world.position!.y + off.y } : undefined).map((p) => ({ ...p, x: p.x - off.x, y: p.y - off.y }));
}

/** A creature on the map, for the snapshot. */
function creatureView(c: Creature, den: string): Snapshot["creatures"][number] {
  const t = creatureTemplates[c.template]!;
  return {
    uid: c.uid,
    name: c.name,
    kind: t.id,
    x: c.pos!.x,
    y: c.pos!.y,
    color: CREATURE_COLORS[c.template] ?? DEN_COLORS[den] ?? "#8a8f96",
    hp: c.hp,
    maxHp: creatureStats(t, c).maxHp,
    rank: c.life.tier,
    age: ageOn(c.life, world.day),
    growth: growthStatus(c.life, speciesOf(t.species)),
    titles: c.life.titles.map((x) => TITLES[x.id].name),
    aggressive: t.aggressive,
    engaged: c.uid === engaged,
  };
}

/** Where someone called over to the player stands: on the player's trail, behind any companions. Null if they weren't called. */
function calledSpot(id: string): Pos | null {
  const a = agents[id]!;
  if (a.isDead || a.state.outcome === "unconscious" || a.state.inCombat || a.state.companion || !isCalled(a.state, world.day)) return null;
  const party = ids.filter((x) => agents[x]!.state.companion && !agents[x]!.isDead).length;
  const order = local().filter((x) => agents[x] && !agents[x]!.state.companion && isCalled(agents[x]!.state, world.day)).indexOf(id);
  const spot = trail[party + Math.max(0, order)];
  if (!spot || (spot.x === world.position?.x && spot.y === world.position?.y)) return null;
  return spot;
}

/** Where a companion stands: the nth tile of the player's trail, n by their order in the party. */
function companionSpot(id: string): Pos | null {
  const order = ids.filter((x) => agents[x]!.state.companion && !agents[x]!.isDead).indexOf(id);
  const spot = trail[order];
  if (!spot || (spot.x === world.position!.x && spot.y === world.position!.y)) return null;
  return spot;
}

/** A place's name where the player is, in the words of the place they are in. */
function placeName(place: PlaceId): string {
  if (!world.realm) return PLACE_NAMES[place];
  const area = areaOfPlace(place);
  return area === "village" ? siteMap(siteInfo(), "village", world.realm).placeWords(place).location : areaWords(world.realm, siteInfo(), area).location;
}

/** Why an NPC isn't on the map, for the player, or null if they are. */
function absence(id: string): string | null {
  const a = agents[id]!;
  if (a.isDead || a.state.outcome === "unconscious") return null;
  const folk = parseTownsfolkId(id);
  if (folk) {
    const name = personas[id]!.name;
    // Someone on a journey is on the road, or at an inn or a town they are visiting (N26 Part E).
    const trip = town.whereNow(id);
    if (trip && town.road.onRoad()) return town.road.travellerPos(id) ? null : `${name} has gone on their way.`;
    // Walking to work along the road (N26F).
    if (town.road.onRoad() && town.road.travellerPos(id)) return null;
    if (trip && trip.site !== town.site()) return `${name} is ${trip.site ? `in ${world.realm?.settlements[trip.site]?.name ?? "another place"}` : "on the road"}, away from home.`;
    const home = trip ? town.site() : (town.homeSiteOf(id) ?? folk.site);
    const place = world.realm?.settlements[home]?.name ?? "another place";
    if (home !== town.site()) return `${name} is in ${place}, not here.`;
    if (town.area() !== "village") return `${name} is back in ${place}.`;
    const at = townsfolkAt(id);
    if (!at) return `${name} isn't about.`;
    return at.visible ? null : `${name} is indoors (${at.doing}).`;
  }
  if (a.state.dormant) return `${personas[id]!.name} isn't here.`;
  if (!local().includes(id)) {
    const home = town.homeSiteOf(id) ?? town.figureOf(id)?.home;
    const where = home ? (world.realm?.settlements[home]?.name ?? "far away") : "far away";
    return `${personas[id]!.name} is in ${where}, not here.`;
  }
  if (awayUntil[id] !== undefined) return `${personas[id]!.name} has run off.`;
  if (npcPos(id)) return null;
  // Out at one of the localities, or back in the village (N15).
  const place = npcPlace(id);
  if (place && !here().places.includes(place)) return `${personas[id]!.name} is at ${placeName(place)}, not here.`;
  return `${personas[id]!.name} is ${describePlan(currentPlan(a.persona, a.state, world))}.`;
}

/** Scenes by place: who said what lately (game/scene.ts). Not saved. */
const scenes: Record<string, Scene> = {};
const sceneAt = (place: string) => (scenes[place] ??= new Scene(place));

/** NPCs at a place now, as agents. */
function presentAt(place: PlaceId | null): NpcAgent[] {
  return place ? local().filter((id) => npcPlace(id) === place).map((id) => agents[id]!) : [];
}

// ---- Views for the client ----

/** The enchantment in a piece, in words, for the player's own things (N51). */
function worked(key: string): { enchant?: string } {
  const e = world.realm && config.society.magic ? enchantmentOf(world.realm, key) : undefined;
  return e ? { enchant: `${ENCHANT_WORDS[e.kind]}: ${schoolById(e.school)?.words ?? e.school}, strength ${e.power}, by ${e.byName}` } : {};
}

function npcView(id: string): NpcView {
  const persona = personas[id]!;
  const agent = agents[id]!;
  const s = agent.state;
  const spot = npcPos(id);
  const dead = agent.isDead;
  const quests = [...(persona.quests ?? []), ...s.questBoard];
  const byTrust = Math.min(trustCap(s.relationship), teachCap(s, world.player));
  const plan = currentPlan(persona, s, world);
  const feeling = strongestEmotion(s);
  const wares = Object.entries(s.inventory)
    .filter(([, qty]) => qty > 0)
    .map(([item, qty]) => ({ item, qty, price: npcPrice(persona, item) ?? null, reason: notForSaleReason(persona, item) }));
  return {
    id,
    name: persona.name,
    role: persona.role,
    species: speciesOf(persona.species).name.replace(/^an? /, ""),
    age: ageOn(s.life, world.day),
    ageStage: s.life.stage,
    rank: s.life.tier,
    rankXp: Math.floor(s.life.xp),
    rankXpNext: xpToNextTier(s.life.tier),
    potential: s.life.potential,
    atPeak: atPeak(s.life, speciesOf(persona.species)),
    readyToBreakThrough: isReady(s.life, speciesOf(persona.species)),
    growth: growthStatus(s.life, speciesOf(persona.species)),
    titles: s.life.titles.map((t) => TITLES[t.id].name),
    deathCause: s.deathCause,
    gear: { weapon: s.equipment.weapon ?? null, armor: s.equipment.armor ?? null },
    stock: { used: slotsUsed(s.inventory), slots: npcSlots(persona, s), storage: persona.storage?.name ?? null },
    repairs: isSmith(persona),
    x: spot?.x ?? -1,
    y: spot?.y ?? -1,
    color: npcColor(id),
    place: dead ? null : plan.place,
    doing: dead ? "dead" : town.road.onRoad() && town.whereNow(id) ? "on the road" : describePlan(plan),
    absent: absence(id),
    look: describeNpcAppearance(persona, s, world),
    friendship: friendshipOf(s),
    fear: fearOf(s, world.player),
    respect: respectOf(s, world.player),
    affection: s.affection,
    knowsYouAs: s.knownName,
    grudge: holdsGrudge(s, world.day) ? s.grudge!.reason : null,
    feeling: feeling ? `${feeling.kind} (${feeling.about})` : null,
    needs: { ...s.needs },
    makes: tradeRecipes(persona).map((r) => r.output),
    commission: s.commission ? { item: s.commission.item, status: s.commission.status, late: s.commission.late === true, balance: balanceDue(s.commission) } : null,
    loan: loanDue(world.player, id)?.amount ?? null,
    kept: Object.keys(s.keptForPlayer).length > 0,
    services: (persona.services ?? []).filter((x) => OFFERED_SERVICES.includes(x.kind) && x.price !== undefined).map((x) => ({ kind: x.kind, price: x.price })),
    hp: s.hp,
    maxHp: statsOf(persona, s).maxHp,
    mood: s.mood,
    trust: s.relationship,
    dead,
    away: spot === null,
    inCombat: s.inCombat,
    busy: dead ? null : agent.busyWith(world),
    wares,
    teaches: dead
      ? []
      : teachableSkills(persona, world).map((t) => {
          const next = skillLevel(world.player.skills, t.skill) + 1;
          return {
            skill: t.skill,
            upTo: TIERS[t.upTo]!,
            feePerHour: feePerHour(persona, s, next),
            locked: next > byTrust ? `needs trust ${TRUST_FOR_TIER[next]}` : null,
          };
        }),
    pending: {
      quest: (() => {
        const q = s.pendingQuest ? findQuest(persona, s, s.pendingQuest) : undefined;
        return q ? { title: q.title, tier: q.tier, goal: describeObjective(q), qty: q.objective.qty, money: q.reward.money } : null;
      })(),
      training: s.pendingTraining,
      purchase: s.pendingPurchase,
      offer: s.pendingOffer,
      favour: s.pendingFavour,
      service: s.pendingService,
      amends: s.pendingAmends,
    },
    questCount: quests.length,
    // N7-N12
    unconscious: s.outcome === "unconscious",
    statuses: describeStatuses(s),
    health: visibleHealth(s),
    companion: s.companion ? { wage: s.companion.wage, loyalty: s.companion.loyalty, unpaidDays: s.companion.unpaidDays } : null,
    hire: persona.hire ? persona.hire.wage : null,
    factionView: describeFactionView(persona, world.player),
    arcs: describeArcs(persona, s),
    plan: s.plan && s.plan.day === world.day ? s.plan.intentions : null,
    revenge: s.goals.find((g) => g.kind === "revenge")?.plan ?? null,
    dilemma: (() => {
      const d = (persona.dilemmas ?? []).find((x) => x.id === s.pendingDilemma);
      return d ? { offer: d.offer, options: d.options.map((o) => ({ id: o.id, label: o.label })) } : null;
    })(),
    pendingHire: s.pendingHire,
    pendingCommission: s.pendingCommission,
    guard: persona.guard === true,
    voice: persona.voice ?? DEFAULT_VOICE,
    minor: persona.minor === true,
    // Family (N11.3): spouse, children, parents, talents, in words.
    family: describeFamily(persona, world),
    canPropose: !persona.minor && config.content.romance && persona.romance?.open === true && romanceStageFor(persona, s) >= 3 && !spouseOf(world, id, (x) => x === "player" || !agents[x]?.isDead) && !spouseOf(world, "player", (x) => x === "player" || !agents[x]?.isDead),
  };
}

/** Where the player is, and where the roads go from here (N14). */
function siteView(): Snapshot["site"] {
  const realm = world.realm;
  const s = realm?.settlements[town.site()];
  const map = here();
  const area = { id: map.area, name: map.name, exits: config.openLand && realm && (map.area === "village" || town.placedHere()) ? [] : map.exits.map((e) => e.label) };
  if (!realm || !s) return { id: town.site(), name: PLAIN_VILLAGE.name, kind: "village", kingdom: null, destinations: [], area };
  return { id: s.id, name: s.name, kind: s.kind, kingdom: s.kingdom ? (realm.kingdoms[s.kingdom]?.name ?? null) : null, destinations: destinationsOnRoad(realm, s.id), area, mood: moodLine(s, realm), moodLevels: s.mood ? { grief: s.mood.grief ?? 0, fear: s.mood.fear ?? 0, joy: s.mood.joy ?? 0 } : null };
}

/** The places the roads lead to, with the walk to each by the real road (N26): hours of walking, not the old straight-line days. */
function destinationsOnRoad(realm: NonNullable<typeof world.realm>, from: string) {
  const data = roadDataOf(realm);
  return destinations(realm, from).map((d) => {
    const w = shortestWay(data, from, d.id);
    return w ? { ...d, hours: Math.max(1, Math.round(w.tiles / PLAYER_PACE / 60)) } : d;
  });
}

// ---------- inside buildings (N32) ----------

/** Is this building a round tent outside? Then it is one round room inside. The inn, the hall, the temple and the market are built square everywhere. */
let tentMemo: { key: string; is: boolean } | null = null;
function isTent(building: number): boolean {
  const map = here();
  const b = map.buildings[building];
  if (!b || ["inn", "hall", "temple", "market"].includes(b.kind ?? "")) return false;
  const key = `${map.id}:${building}:${world.day}`;
  if (tentMemo?.key !== key) tentMemo = { key, is: lookOf(map.id, b, building, viewHost.locale?.() ?? null, viewHost.buildLook?.()?.style)?.form === "round" };
  return tentMemo.is;
}

/** What the interior functions need, from this server's world. */
function insideCtx(): InsideCtx | null {
  if (!world.realm || !town.store || town.area() !== "village") return null;
  return {
    realm: world.realm,
    store: town.store,
    player: world.player,
    day: world.day,
    hour: world.hour,
    minute: world.minute ?? 0,
    seed: world.realm.seed,
    map: here(),
    sim: crowdHere(),
    round: isTent,
    crowdDay: crowdDay(),
    personas,
    relationship: (id) => agents[id]?.state.relationship ?? 0,
    world,
  };
}

function insideView(): InsideView | null {
  const c = insideCtx();
  const ins = world.player.inside;
  if (!c || !ins) return null;
  const h = householdOf(c, ins.building);
  const int = interiorAt(c, ins.building);
  const b = c.map.buildings[ins.building];
  const floor = ins.floor ?? 0;
  // The house was laid out otherwise when they came in (another game's save, a table that has shut): they are by the door.
  if (floor >= int.floors || !(ins.x > 0 && ins.y > 0 && ins.x < int.w - 1 && ins.y < int.h - 1) || floorTiles(int, floor)[ins.y * int.w + ins.x] === ITILE.wall) {
    delete ins.floor;
    Object.assign(ins, doorstep(int));
    return insideView();
  }
  return {
    building: ins.building,
    floor,
    floors: int.floors,
    kind: b?.kind ?? "house",
    name: eateryAt(c.realm, c.map.site, ins.building)?.name || b?.name || (h.owner ? `${h.owner.name}'s house` : "a house"),
    owner: h.owner?.name ?? null,
    trespass: !!ins.trespass,
    people: besideThem(makeWay(peopleInside(c, ins.building, int).filter((x) => x.floor === floor).map((x) => ({ id: x.id, name: x.name, doing: x.doing, x: x.x, y: x.y })), ins, (x, y) => interiorWalkable(int, x, y, floor)), ins, (x, y) => interiorWalkable(int, x, y, floor)),
    rooms: int.rooms.filter((r) => (r.floor ?? 0) === floor).map((r) => ({ id: r.id, kind: r.kind, x: r.x, y: r.y, w: r.w, h: r.h })),
    ground: groundIn(h),
    ...(h.style ? { style: h.style } : {}),
    ...(h.trade ? { trade: h.trade } : {}),
    wealth: h.wealth,
    furniture: furnitureOn(int, floor).map((f) => ({ id: f.id, kind: f.kind, x: f.x, y: f.y, keeps: !!f.slot && (!f.slot.hidden || (ins.found ?? []).includes(f.slot.id)) })),
    takeable: takeable(c).map((t) => ({ slot: t.slot, item: t.item, words: t.words })),
  };
}

/** Whoever has turned to the player in the room (N119) stands by them till they are answered. */
function besideThem(people: InsideView["people"], at: { x: number; y: number }, floor: (x: number, y: number) => boolean): InsideView["people"] {
  const c = callerHere({ realm: world.realm!, store: town.store! }, world, town.site());
  if (c?.on !== "inside") return people;
  const spot = [[0, -1], [1, 0], [-1, 0], [0, 1]].map(([dx, dy]) => ({ x: at.x + dx!, y: at.y + dy! })).find((t) => floor(t.x, t.y) && !people.some((q) => q.x === t.x && q.y === t.y));
  return spot ? people.map((q) => (q.id === c.who ? { ...q, ...spot, doing: "waiting for your answer" } : q)) : people;
}

/** The interior as the snapshot's map: walls, the door, floor. */
function insideMap(v: InsideView): Snapshot["map"] {
  const c = insideCtx()!;
  const int = interiorAt(c, v.building);
  const tiles: TileKind[][] = [];
  const floor = floorTiles(int, v.floor);
  for (let y = 0; y < int.h; y++) tiles.push(Array.from({ length: int.w }, (_, x) => { const t = floor[y * int.w + x]; return t === ITILE.wall ? "wall" : t === ITILE.door ? "door" : t === ITILE.stairs ? "stairs" : "floor"; }));
  // Each floor is its own map (G7 Part B), so a view starts it over.
  return { id: `in:${town.site()}:${v.building}${v.floor ? `:${v.floor}` : ""}`, name: v.floor ? `${v.name}, upstairs` : v.name, w: int.w, h: int.h, tiles, buildings: [], talkRange: TALK_RANGE, exits: [], zones: [] };
}

/** Where the room the player is in lies on the land (N118): its floor where the building stands, its walls round it. */
function roomOf(placed: { map: SiteMap; x0: number; y0: number }): Room | null {
  const ins = world.player.inside!;
  const b = placed.map.buildings[ins.building];
  const key = `in-${ins.site}-${ins.building}`;
  if (!b) return null;
  const x0 = placed.x0 + b.x - 1;
  const y0 = placed.y0 + b.y - 1;
  return { x0, y0, x1: x0 + b.w + 1, y1: y0 + b.h + 1, key: `${key}-${ins.floor ?? 0}` };
}

/** The door of a building next to the player in a village, and whether it's locked to them (N32). */
function doorBeside(): { building: number; name: string; locked: boolean } | null {
  const c = insideCtx();
  const pos = world.position;
  if (!c || !pos) return null;
  const i = c.map.buildings.findIndex((b) => { const d = doorOf(c.map.tiles, b); return !!d && Math.abs(d.x - pos.x) + Math.abs(d.y - pos.y) === 1; });
  if (i < 0) return null;
  const h = householdOf(c, i);
  const anyone = peopleInside(c, i).length > 0;
  const welcome = h.members.some((r) => r.persona && (agents[r.persona]?.state.relationship ?? 0) >= 40);
  return { building: i, name: eateryAt(c.realm, c.map.site, i)?.name || c.map.buildings[i]!.name || (h.owner ? `${h.owner.name}'s house` : "the house"), locked: !welcome && lockedNow(h, world.hour, anyone) };
}

/** Step out of a building to the street before its door. */
function leaveBuilding(building: number): void {
  const b = here().buildings[building];
  delete world.player.inside;
  if (b) world.position = { ...(b.front ?? { x: b.x, y: b.y + b.h }) };
  crowd = null;
}

function snapshot(): Snapshot {
  // The chronicle's news, from background work, joins the feed.
  for (const text of town.takeNews()) pushNews({ t: "system", text });
  const p = world.player;
  const roadView = town.road.view();
  const insideNow = !roadView && p.inside && p.inside.site === town.site() && world.realm && town.store ? insideView() : null;
  return {
    llm: { ready: llmReady, error: llmError },
    map: roadView
      ? { id: "road", name: roadView.where, w: 1, h: 1, tiles: [["path"]], buildings: [], talkRange: TALK_RANGE, exits: [], zones: [] }
      : insideNow
        ? insideMap(insideNow)
        : { id: here().id, name: here().name, w: here().w, h: here().h, tiles: here().tiles, buildings: here().buildings, talkRange: TALK_RANGE, exits: here().exits.map((e) => ({ x: e.x, y: e.y, label: e.label })), zones: here().zones },
    crowd: (() => {
      if (insideNow) return null;
      const sim = crowdHere();
      if (!sim) return null;
      const told = town.toldLately();
      const marks = town.chatterMarks();
      const scenes = town.liveLines();
      return { map: sim.map.id, count: sim.roster.people.length, day: crowdDay(), ...(told.length > 0 ? { told } : {}), ...(marks.length > 0 ? { marks } : {}), ...(scenes.length > 0 ? { scenes } : {}) };
    })(),
    live: !world.realm || !town.store ? null : insideNow || roadView ? callOffers({ realm: world.realm, store: town.store }, world, town.site()) : liveOffers({ realm: world.realm, store: town.store }, world, town.site()),
    timeFlowSeconds: config.timeFlowSeconds,
    site: siteView(),
    time: { text: formatTime(world), day: world.day, hour: world.hour, minute: world.minute ?? 0, timeOfDay: world.timeOfDay, today: describeToday(world), ...todayInfo(world) },
    position: roadView && p.road ? { x: p.road.x, y: p.road.y } : insideNow ? { x: p.inside!.x, y: p.inside!.y } : world.position!,
    road: roadView,
    inside: insideNow,
    door: !roadView && !insideNow ? doorBeside() : null,
    incident: town.incident(),
    leisure: leisureView(town),
    faith: faithView(town),
    board: config.market ? boardView(town) : null,
    items: itemsView(town),
    making: makingView(p, { realm: world.realm ?? null, site: town.site(), smith: smithHere(town) }, p.place === "forge"),
    society: insideNow ? null : societyView(town, local().filter((id) => !agents[id]!.state.dormant)),
    known: knownView(town, local().filter((id) => !agents[id]!.state.dormant)),
    player: {
      follows: Object.entries(p.follows ?? {}).map(([id, f]) => ({ id, name: f.name, why: f.why, last: f.lastKnown ? `${f.lastKnown.dead ? "dead, heard" : `last known in ${world.realm?.settlements[f.lastKnown.site ?? ""]?.name ?? "parts unknown"}`} (day ${f.lastKnown.day}, ${f.lastKnown.how})` : "not heard of since", news: f.heard.map((h) => `day ${h.day}: ${h.text} (${h.from})`) })),
      letters: (p.letters ?? []).map((l) => ({ from: l.fromName, day: l.written, text: l.text })),
      nature: natureView(p, town.road.onRoad() ? null : town.site(), town.store ?? null),
      wilds: { known: Object.keys(p.map?.pois ?? {}).length, lost: !!p.map?.lost, finds: unreported(p).map((f) => ({ id: f.id, name: f.name, kind: f.kind })), maps: (p.map?.sheets ?? []).map((m) => `${m.of.charAt(0).toUpperCase()}${m.of.slice(1)}, ${m.who ? `drawn for you by ${m.by}` : "bought at an inn"} on day ${m.day}.`) },
      name: p.name,
      money: p.money,
      hp: p.hp,
      maxHp: p.maxHp,
      body: bodyView(world, !roadView && town.area() === "village" ? here() : undefined),
      ...(isBloodied(p, world) ? { bloodied: true } : {}),
      level: p.level,
      rank: rankForLevel(p.level),
      titles: (p.titles ?? []).map((t) => TITLES[t.id].name),
      xp: p.xp,
      xpNext: xpToNextLevel(p.level),
      gear: Object.fromEntries(
        SLOTS.map((slot) => {
          const key = p.equipment?.[slot];
          return [slot, key ? { item: key, broken: isBroken(key), repairCost: repairCost(key), ...worked(key) } : null];
        }),
      ),
      fightingWith: equippedWeapon(p).name,
      armorValue: armorValue(p),
      gearTier: playerGearRank(p.level),
      pack: { used: slotsUsed(p.inventory), slots: playerSlots(p) },
      items: Object.entries(p.inventory)
        .filter(([, qty]) => qty > 0)
        .map(([item, qty]) => ({
          item,
          qty,
          slot: slotFor(item),
          needs: slotFor(item) ? gearLimit(playerGearRank(p.level), item, "player") : null,
          repairCost: slotFor(item) ? repairCost(item) : 0,
          ...worked(item),
        })),
      attributes: p.attributes,
      inventory: p.inventory,
      skills: SKILLS.map((s) => {
        const level = skillLevel(p.skills, s);
        return { skill: s, level, tier: TIERS[level]!, progress: p.skillProgress[s] ?? 0, needed: level < 5 ? hoursToNextLevel(level) : 0 };
      }).filter((s) => s.level > 0 || s.progress > 0),
      quests: p.quests.active.map((q) => ({
        title: q.title,
        tier: q.tier,
        giver: q.giverName,
        // What to bring, or what to beat: "iron ore", "bandits".
        item: q.objective.type === "deliver" ? q.objective.item : describeObjective(q).replace(/^kill or drive off \d+ /, ""),
        qty: q.objective.qty,
        have: questProgress(p, q).have,
        money: q.reward.money,
      })),
      completed: p.quests.completed.length,
      journal: journalByNpc(p, Object.fromEntries(ids.map((id) => [id, personas[id]!.name]))),
      look: describePlayerAppearance(p, world),
      place: p.place ?? null,
      // N7-N12
      mp: p.mp ?? 0,
      maxMp: p.maxMp ?? 0,
      attributePoints: p.attributePoints ?? 0,
      abilities: abilitiesFor(p.skills).map((a) => ({ id: a.id, name: a.name, mp: a.mp, describe: a.describe })),
      statuses: describeStatuses(p),
      health: visibleHealth(p),
      reputation: { ...(p.reputation ?? { trust: 0, fear: 0, respect: 0, affection: 0 }), words: describeReputation(p.reputation) },
      bounty: bountyOf(p),
      crimes: openCrimes(p).map((c) => `${c.kind} (${c.victimName})`),
      factions: describeStandings(p),
      failed: (p.quests.failed ?? []).length,
      party: town.companions().map((a) => a.persona.name),
    },
    chronicle: { lore: (world.lore ?? []).slice(-8).map((l) => l.text), log: (world.directorLog ?? []).slice(-8) },
    family: familyLines(),
    realm: world.realm ? { day: world.realm.day, latest: world.realm.news.filter((n) => town.siteHere().newsSeen.includes(n.id)).at(-1)?.text ?? null, wars: ongoing(world.realm).length, feed: feedOf(world.realm) } : null,
    adventurer: {
      member: inGuild(p),
      fee: GUILD_FEE(),
      renown: p.renown ?? 0,
      rank: guildRank(p),
      dungeons: world.realm
        ? dungeonsInReach(world.realm, town.site()).map((d) => ({
            id: d.id,
            name: d.name,
            tier: d.tier,
            depth: d.depth,
            danger: Math.round(d.danger),
            cleared: d.clearedUntil !== undefined && world.day < d.clearedUntil,
            bounty: d.bounty,
            here: d.near === town.site() && town.area() === "mine",
            mouth: mouthOf(world.realm!, d),
          }))
        : [],
    },
    npcs: insideNow ? [] : local().filter((id) => !agents[id]!.state.dormant).map(npcView),
    creatures: (insideNow ? [] : presentCreatures())
      .filter((c) => c.pos)
      .map((c) => creatureView(c, denKeyOf(c)))
      // The road's wild animals (N26F): drawn where the shared formula puts them; hunting one makes it a creature.
      .concat(
        insideNow ? [] : wildSeen(),
      ),
    plants: insideNow ? [] : plantsHere(),
    engaged,
    fight: (() => {
      const left = secondsToAct();
      return left === null ? null : { secondsLeft: Math.round(left * 10) / 10, tick: config.combatTickSeconds };
    })(),
    news: news.slice(-20),
    queue: queue.length,
  };
}

/** The town's marriages, courtships, children on the way and children born in play, in words (N11.3). */
function familyLines(): string[] {
  const fam = familyOf(world);
  const name = (id: string) => (id === "player" ? "you" : (personas[id]?.name ?? id));
  const dead = (id: string) => id !== "player" && agents[id]?.isDead;
  return [
    ...fam.marriages.map((m) => `${name(m.a)} and ${name(m.b)} are married${dead(m.a) || dead(m.b) ? " (widowed)" : ""}.`),
    ...fam.courting.map((c) => `${name(c.a)} and ${name(c.b)} are walking out together.`),
    ...fam.expecting.map((e) => `${name(e.parents[0])} and ${name(e.parents[1])} are expecting a child (due day ${e.dueDay}).`),
    ...bornKids(world).map((p) => `${p.name}, ${bornAge(p, world.day)}, child of ${(p.parents ?? []).map(name).join(" and ")}${p.talents?.length ? `: a gift for ${p.talents.join(", ").replaceAll("_", "-")}` : ""}${agents[p.id]?.isDead ? " (dead)" : ""}.`),
  ];
}

// ---- Actions ----

type Emit = (event: StreamEvent) => void;

const rollOf = (message: string) => message.match(/\(rolled[^)]*\)/)?.[0] ?? "";

function npcInRange(id: string): string | null {
  if (agents[id]!.isDead) return `${personas[id]!.name} is dead.`;
  const away = absence(id);
  if (away) return away;
  if (!withinOfPlayer(id, TALK_RANGE)) return `You are too far from ${personas[id]!.name}.`;
  return null;
}

/**
 * Whether an NPC stands within `range` tiles of the player. Someone counted at a place but with no spot on the map
 * (away, dormant, out of sight) is not near: their position is null, never read through.
 */
function withinOfPlayer(id: string, range: number): boolean {
  const pos = npcPos(id);
  return !!pos && !!world.position && distance(world.position, pos) <= range;
}

/** The conversation happens where the NPC is: that place's description, and who else is there. */
function setScene(id: string): void {
  if (town.road.onRoad() && parseTownsfolkId(id)) {
    world.location = `the open road: ${personas[id]!.role}`;
    world.nearby = ["the road", "a milestone"];
    world.present = [];
    world.sceneLog = [];
    return;
  }
  const place = npcPlace(id) ?? "square";
  world.player.place = place;
  const words = here().placeWords(place);
  const own = place === workplaceOf(personas[id]!) ? ownSpot(id) : null;
  world.location = own?.location ?? words.location;
  world.nearby = own?.nearby ?? words.nearby;
  world.present = presentAt(place).filter((a) => a.persona.id !== id).map((a) => a.persona.id);
  world.sceneLog = sceneAt(place).linesFor(personas[id]!.name);
}

/** One NPC reply, streamed. Records everything the NPC did as events. */
async function npcSpeaks(id: string, emit: Emit, run: (agent: NpcAgent, onText: (delta: string) => void) => Promise<TurnResult>) {
  const agent = agents[id]!;
  // G2 timeout budget: if the model hasn't said a word in time, fill the wait with a short line.
  let spoke = false;
  const timer = config.fillerAfterMs > 0 && llmReady ? setTimeout(() => !spoke && emit({ t: "filler", npc: id, text: fillerLine(personas[id]!) }), config.fillerAfterMs) : null;
  try {
    const result = await run(agent, (delta) => {
      spoke = true;
      emit({ t: "text", npc: id, delta });
    });
    reportTurn(id, result, emit);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

const GENERIC_FILLERS = ["Hmm.", "Well...", "Let me think."];
const fillerLine = (p: NpcPersona) => {
  const lines = p.fillerLines ?? GENERIC_FILLERS;
  return lines[Math.floor(Math.random() * lines.length)]!; // real time, not simulation: a flavour line
};

/** What the NPC did in a turn (and any titles the player earned), as events. */
function reportTurn(id: string, result: TurnResult, emit: Emit): void {
  const name = personas[id]!.name;
  turnActions.push(...result.actions);
  for (const a of result.actions) {
    if (a.name === "attack_player" && a.ok) emit({ t: "note", kind: "combat", text: `${name} attacks. ${a.message.replace(/^You /, "").replace(/\(rolled[^)]*\)\s*/, "")}` });
    else emit({ t: "note", kind: a.ok ? "action" : "fail", text: `${a.name}: ${a.message}` });
  }
  for (const line of result.titles ?? []) emit({ t: "note", kind: "quest", text: line });
  for (const line of result.spoils ?? []) emit({ t: "note", kind: "action", text: line });
}

async function act(body: Record<string, unknown>, emit: Emit): Promise<void> {
  const action = String(body.action ?? "");
  const text = String(body.text ?? "").trim().slice(0, 500);
  const id = String(body.npc ?? "");

  if (action === "hunt" || action === "escape") return creatureAction(action, String(body.creature ?? ""), emit);
  if (action === "equip" || action === "unequip") {
    if (currentFight()) return void emit({ t: "system", text: "Not in the middle of a fight." });
    const p = world.player;
    const r =
      action === "equip"
        ? equip(p, playerGearRank(p.level), String(body.item ?? ""), "player")
        : unequip(p, SLOTS.find((x) => x === body.slot) ?? "weapon", playerSlots(p));
    return void emit({ t: "note", kind: r.ok ? "action" : "fail", text: r.message });
  }

  // ---- Growth, work, factions: no model call (N7-N12) ----
  if (action === "raise") return void emit({ t: "note", kind: "action", text: raiseAttribute(world.player, String(body.attribute ?? "")).message });
  if (action === "join") return void emit({ t: "note", kind: "action", text: joinFaction(world.player, String(body.faction ?? "")).message });
  // The wider realm (N13.6): the adventurers' guild and the dungeon by the mine.
  // Travel (N14): the road to another place. The world lives the hours it takes.
  if (action === "travel") {
    if (currentFight()) return void emit({ t: "system", text: "Not in the middle of a fight." });
    // The road is walked now (N26): this sets where the player is bound, and sees them out of the gate.
    const lines = town.road.setDestination(String(body.to ?? ""), leaveByRoad);
    for (const text of lines.lines) emit({ t: "note", kind: lines.ok ? "action" : "fail", text });
    engaged = null;
    return;
  }
  if (action === "joinguild") {
    if (!world.realm) return void emit({ t: "system", text: "There's no wider realm in this world." });
    const r = joinGuild(world.realm, world.player);
    return void emit({ t: "note", kind: r.ok ? "action" : "fail", text: r.message });
  }
  if (action === "delve") {
    if (!world.realm) return void emit({ t: "system", text: "There's no wider realm in this world." });
    if (currentFight()) return void emit({ t: "system", text: "Not in the middle of a fight." });
    const r = playerDelve(world.realm, world.player, String(body.dungeon ?? ""), world.day, town.actionRng());
    for (const text of r.lines) emit({ t: "note", kind: r.ok ? "combat" : "fail", text });
    if (r.ok) for (const line of passHours(r.hours)) emit({ t: "system", text: line });
    return;
  }
  if (action === "dismiss") {
    const a = agents[String(body.npc ?? "")] ?? town.companions()[0];
    return void emit({ t: "note", kind: "action", text: a ? dismiss(a.persona, a.state, world).message : "Nobody's with you." });
  }
  if (action === "forage" || action === "craft" || action === "invent") {
    if (currentFight()) return void emit({ t: "system", text: "Not in the middle of a fight." });
    const r = action === "invent" ? playerInvent(world.player, { base: String(body.base ?? ""), material: String(body.material ?? ""), name: String(body.name ?? "") }, forgeCtx(town)) : action === "craft" ? playerCraft(world.player, String(body.item ?? ""), town.actionRng(), world.day, designRecipes(world.realm ?? null, town.site())) : forage(world.player, town.actionRng(), world.day);
    emit({ t: "note", kind: r.ok ? "action" : "fail", text: r.message });
    for (const text of r.notes) emit({ t: "note", kind: "quest", text });
    if (r.ok && r.hours > 0) for (const line of passHours(r.hours)) emit({ t: "system", text: line });
    return;
  }
  if (action === "sneak") {
    const here = town.presentAt(world.player.place).filter((a) => !a.busyWith(world) && distance(world.position!, npcPos(a.persona.id) ?? { x: -99, y: -99 }) <= TALK_RANGE * 4);
    return void emit({ t: "note", kind: "roll", text: sneak(world, here.map((a) => ({ persona: a.persona, state: a.state })), town.actionRng()).message });
  }
  if (action === "loot") {
    const a = agents[String(body.npc ?? "")];
    if (!a || (!a.isDead && a.state.outcome !== "unconscious")) return void emit({ t: "system", text: "There's nobody lying still to rob." });
    const lying = npcPos(a.persona.id);
    if (!lying || distance(world.position!, lying) > TALK_RANGE) return void emit({ t: "system", text: `You are too far from ${a.persona.name}.` });
    const witnesses = town.presentAt(world.player.place).filter((x) => x !== a).map((x) => x.persona.id);
    emit({ t: "note", kind: "action", text: lootBody(a.persona, a.state, world, witnesses, body.item ? String(body.item) : undefined).message });
    for (const text of town.consequences()) emit({ t: "system", text });
    return;
  }

  // Items with a history (N43): giving one back to the family that claims it.
  if (action === "giveback") {
    const r = giveBack(town, String(body.item ?? ""), String(body.npc ?? ""));
    for (const text of r.lines) emit({ t: "note", kind: r.ok ? "action" : "fail", text });
    return;
  }

  // The shared quest market (N42): a board job claimed or given up, an NPC party joined.
  if (action === "claimjob" || action === "giveupjob" || action === "joinparty") {
    const r = action === "claimjob" ? playerClaim(town, String(body.job ?? "")) : action === "giveupjob" ? playerGiveUp(town, String(body.job ?? "")) : playerJoinParty(town, String(body.party ?? ""));
    for (const text of r.lines) emit({ t: "note", kind: r.ok ? "action" : "fail", text });
    for (const text of town.consequences()) emit({ t: "system", text });
    return;
  }

  // Faith (N74): pray, attend the service, confess.
  if (action === "pray" || action === "attend" || action === "confess") {
    const r = action === "pray" ? playerPray(town) : action === "attend" ? playerAttend(town) : playerConfess(town);
    for (const text of r.lines) emit({ t: "note", kind: r.ok ? "action" : "fail", text });
    for (const text of town.consequences()) emit({ t: "system", text });
    return;
  }

  // Games and contests (N41).
  if (["gamble", "contest", "organise", "rig", "rematch"].includes(action)) {
    const r =
      action === "gamble"
        ? playerGamble(town, { game: String(body.game ?? "dice"), stake: Number(body.stake ?? 0) || undefined, cheat: body.cheat === true })
        : action === "contest"
          ? playerContest(town, { game: String(body.game ?? ""), enter: body.enter !== false, ...(body.betOn ? { bet: { on: String(body.betOn), stake: Math.max(1, Number(body.stake ?? 10)) } } : {}) })
          : action === "organise"
            ? playerOrganise(town)
            : action === "rig"
              ? playerRig(town, { game: String(body.game ?? ""), who: String(body.who ?? "") })
              : playerRematch(town, String(body.npc ?? ""));
    for (const text of r.lines) emit({ t: "note", kind: r.ok ? "action" : "fail", text });
    for (const text of town.consequences()) emit({ t: "system", text });
    // A line of table talk at the player's game, when the model has time for it (N41: `banter`, the lowest priority).
    const mates = action === "gamble" && r.ok && config.director ? /with (.+) for /.exec(r.lines[0] ?? "")?.[1]?.split(" and ") : undefined;
    if (mates && mates.length > 0) town.banter({ game: String(body.game ?? "dice"), speaker: mates[0]!, others: [world.player.name, ...mates.slice(1)], how: r.lines.at(-1) ?? "the game goes on" });
    return;
  }

  // The first hour (N39): the player's choice in the opening incident.
  if (action === "incident") {
    const r = town.chooseIncident(String(body.choice ?? ""));
    for (const text of r.lines) emit({ t: "note", kind: r.ok ? "action" : "fail", text });
    for (const text of town.consequences()) emit({ t: "system", text });
    return;
  }

  // The open road (N26): what the player does there that isn't a step.
  if (action === "situation") {
    const r = town.road.choose(String(body.choice ?? ""));
    for (const text of r.lines) emit({ t: "note", kind: r.ok ? "action" : "fail", text });
    for (const text of town.consequences()) emit({ t: "system", text });
    return;
  }
  if (action === "camp" || (action === "wait" && town.road.onRoad())) {
    if (currentFight()) return void emit({ t: "system", text: "Not in the middle of a fight." });
    for (const text of town.road.camp(action === "wait" ? Math.max(1, Math.min(12, Math.floor(Number(body.hours ?? 1)))) : undefined)) emit({ t: "note", kind: "action", text });
    emit({ t: "system", text: `It's ${formatTime(world)}.` });
    return;
  }
  if (action === "fasttravel") {
    if (currentFight()) return void emit({ t: "system", text: "Not in the middle of a fight." });
    for (const text of town.road.fast()) emit({ t: "note", kind: "action", text });
    if (!town.road.onRoad()) {
      world.position = { ...here().start };
      placeCreatures();
    }
    emit({ t: "system", text: `It's ${formatTime(world)}.` });
    return;
  }
  if (action === "coach") {
    const r = town.road.coach(String(body.to ?? ""));
    for (const text of r.lines) emit({ t: "note", kind: r.ok ? "action" : "fail", text });
    if (r.ok) {
      world.position = { ...here().start };
      placeCreatures();
    }
    return;
  }
  if (action === "jump") {
    if (!config.jump) return void emit({ t: "system", text: "Jumping is turned off (the server runs with JUMP=off)." });
    if (currentFight()) return void emit({ t: "system", text: "Not in the middle of a fight." });
    if (world.player.chapter && world.player.chapter.kind !== "recovering") return void emit({ t: "system", text: heldWords() });
    const r = town.jumpTo(String(body.to ?? ""));
    for (const text of r.lines) emit({ t: "note", kind: r.ok ? "action" : "fail", text });
    if (r.ok) {
      trail.length = 0;
      crowd = null;
      engaged = null;
      world.position = { ...here().start };
      placeCreatures();
    }
    return;
  }
  if (action === "joinjourney" || action === "rob") {
    if (currentFight()) return void emit({ t: "system", text: "Not in the middle of a fight." });
    const journey = String(body.journey ?? "");
    const r = action === "rob" ? town.road.rob(journey) : town.road.travelWith(journey);
    for (const text of r.lines) emit({ t: "note", kind: r.ok ? "action" : "fail", text });
    if (r.ok && !town.road.onRoad()) {
      world.position = { ...here().start };
      placeCreatures();
    }
    return;
  }
  if (action === "captive") {
    // A way out of captivity (N26J step 3): escape, a bribe to the watch, ransom, a day's labour, or joining.
    if (!world.realm) return;
    const op = String(body.op ?? "") as Parameters<typeof captiveAct>[2];
    const friends = Object.values(agents)
      .filter((a) => !a.isDead && a.state.relationship >= 40 && a.state.money > 0)
      .map((a) => ({ name: personas[a.persona.id]?.name ?? a.persona.name, money: a.state.money, pay: (n: number) => void (a.state.money -= n) }));
    const r = captiveAct(world.realm, world.player, op, world.day, world.hour, town.actionRng(), friends);
    for (const text of r.lines) emit({ t: "note", kind: r.ok ? "action" : "fail", text });
    if (op === "labour" && r.ok) for (const line of passHours(10)) emit({ t: "system", text: line });
    return;
  }
  // Inside buildings (N32): pick a lock, search the furniture beside you, take what's in it, go out.
  if (action === "picklock" || action === "search" || action === "take" || action === "leave") {
    const c = insideCtx();
    if (!c) return void emit({ t: "system", text: "There's no door here." });
    let lines: string[] = [];
    if (action === "picklock") {
      const pos = world.position!;
      const i = here().buildings.findIndex((b) => { const d = doorOf(here().tiles, b); return !!d && Math.abs(d.x - pos.x) + Math.abs(d.y - pos.y) <= 1; });
      lines = i >= 0 ? enter(c, i, true).lines : ["There's no door here."];
    } else if (action === "search") lines = search(c);
    else if (action === "take") lines = take(c, String(body.slot ?? ""), String(body.item ?? ""));
    else if (world.player.inside) {
      leaveBuilding(world.player.inside.building);
      lines = ["You go out."];
    }
    for (const text of lines) emit({ t: "note", kind: "action", text });
    for (const line of walkMinutes(action === "picklock" || action === "search" ? 5 : 1)) emit({ t: "system", text: line });
    return;
  }
  // Following people (N34).
  if (action === "follow" || action === "unfollow") {
    const id = String(body.npc ?? "");
    const persona = personas[id];
    const row = town.store?.people.get(id);
    const name = persona?.name ?? row?.name ?? id;
    const text = action === "follow" ? follow(world.player, id, name, "chosen", world.day, { site: row?.site ?? town.site(), how: "you saw them there" }) : unfollow(world.player, id);
    return void emit({ t: "note", kind: "action", text });
  }
  if (action === "write") {
    if (!world.realm || town.road.onRoad()) return void emit({ t: "system", text: "Write from a town or village, where travellers set out." });
    return void emit({ t: "note", kind: "action", text: playerWrites(world.realm, roadDataOf(world.realm), world.player, town.site(), String(body.to ?? ""), String(body.text ?? ""), world.day) });
  }
  if (action === "reportfind") {
    // A find in the wilds told to the head of the place (N27).
    for (const text of reportFind(town, String(body.find ?? ""))) emit({ t: "note", kind: "action", text });
    return;
  }
  if (action === "gate") {
    // At a closed quarter's gate (N26H): a bribe, sneaking past, or forcing it.
    const op = String(body.op ?? "");
    const at = world.position!;
    const post = postsHere().sort((a, b) => distance(a, at) - distance(b, at))[0];
    const d = post ? here().districts.find((r) => r.district.id === post.district)?.district : undefined;
    if (!post || !d || distance(post, at) > 3 || !town.store || !world.realm) return void emit({ t: "system", text: "There's no gate here." });
    const rng = town.actionRng();
    const r = op === "bribe" ? offerBribe(world.realm, town.store, world.player, post, postsHere(), d, world.day, world.hour, rng) : op === "sneak" ? sneakPast(world.realm, town.store, world.player, post, postsHere(), d, world.day, world.hour, rng) : op === "force" ? forceGate(world.realm, town.store, world.player, post, postsHere(), d, world.day, world.hour, rng) : null;
    if (!r) return void emit({ t: "system", text: "Bribe, sneak or force." });
    for (const text of r.lines) emit({ t: "note", kind: r.ok ? "action" : "fail", text });
    if (r.hours > 0) for (const line of passHours(r.hours)) emit({ t: "system", text: line });
    return;
  }
  if (action === "roadplace") {
    for (const text of town.road.usePlace(String(body.place ?? ""), String(body.op ?? ""))) emit({ t: "note", kind: "action", text });
    // Into a place's woods, camp or mine from the road (N26F): on its map, at the edge the track comes in by.
    if (!town.road.onRoad() && world.player.roadBack) {
      const back = exitTo(here(), "realm");
      world.position = back ? { ...back.inward } : { ...here().start };
      world.player.place = here().placeAtTile(world.position) as PlaceId;
      trail.length = 0;
      crowd = null;
      town.stockHaunts();
      placeCreatures();
    }
    return;
  }
  if (action === "eat") {
    emit({ t: "note", kind: "action", text: town.road.eat(String(body.item ?? ""))[0]! });
    // Eating what's forbidden here, where people see it, is a taboo broken (N53, N70).
    for (const text of town.road.onRoad() ? [] : eatTaboo(town, String(body.item ?? ""))) emit({ t: "note", kind: "fail", text });
    return;
  }
  // Society (N70): secrets, the underworld, the law, magic, rumours, customs, the war, a slave's ways out. One action, many ops.
  if (action === "society") {
    if (currentFight()) return void emit({ t: "system", text: "Not in the middle of a fight." });
    const from = town.site();
    const r = societyAct(town, String(body.op ?? ""), body);
    for (const text of r.lines) emit({ t: "note", kind: r.ok ? "action" : "fail", text });
    // An escape lands the player in another place: stand them at its gate.
    if (town.site() !== from) {
      world.position = { ...here().start };
      placeCreatures();
    }
    // A day's work is spent where the work is (N120): they are seen there, and come out of the door at the end of it.
    const spot = r.ok && r.spot?.startsWith("front:") ? here().buildings[Number(r.spot.slice(6))]?.front : undefined;
    if (spot && !world.player.inside && town.area() === "village") world.position = { ...world.position, x: spot.x, y: spot.y };
    if (r.hours) for (const line of passHours(r.hours, r.how)) emit({ t: "system", text: line });
    if (r.minutes) for (const line of walkMinutes(r.minutes)) emit({ t: "system", text: line });
    for (const text of town.consequences()) emit({ t: "system", text });
    return;
  }
  // Something gathered (N28): brewed into a tea, or pressed to a wound.
  if (action === "brew" || action === "apply") {
    for (const text of useWildItem(town, String(body.item ?? ""), action === "brew" ? "brewed" : "applied")) emit({ t: "note", kind: "action", text });
    return;
  }
  if (action === "tame") {
    for (const text of tameStray(town)) emit({ t: "note", kind: "action", text });
    return;
  }
  if (action === "identify") {
    // Show what's been gathered to the place's herbalist (N28).
    const herb = town.store ? (town.store.people.loadSite(town.site(), "coarse") as Array<{ name: string; job: string }>).find((r) => r.job === "herbalist") : undefined;
    if (!herb) return void emit({ t: "system", text: "There's no herbalist here." });
    for (const text of showToHerbalist(world.player, herb.name)) emit({ t: "note", kind: "action", text });
    return;
  }
  if (action === "drink") return void emit({ t: "note", kind: "action", text: town.road.drinkHere()[0]! });
  if (action === "mount") {
    const op = String(body.op ?? "");
    if (op !== "buy" && op !== "sell" && op !== "feed" && op !== "treat") return void emit({ t: "system", text: "Buy, sell, feed or treat." });
    return void emit({ t: "note", kind: "action", text: town.road.mount(op, String(body.kind ?? body.item ?? ""))[0]! });
  }

  if (action === "wait") {
    const fighting = Object.values(agents).some((a) => a.state.inCombat) || (engaged !== null && creatureById(engaged) !== undefined && !creatureById(engaged)!.outcome);
    if (fighting) return void emit({ t: "system", text: "You can't wait around in the middle of a fight." });
    // Waiting goes through the time engine (N35): it stops early for danger, and says what you heard.
    const hours = Math.max(1, Math.min(24, Math.floor(Number(body.hours ?? 1))));
    const r = passUntil(town, { maxHours: hours, conditions: [], step: (h) => passHours(h, hours >= 3 ? "sleep" : "idle") });
    for (const line of r.log) emit({ t: "system", text: line });
    if (r.stoppedBy || r.heard.length > 0) for (const line of summaryLines(r)) emit({ t: "note", kind: "action", text: line });
    emit({ t: "system", text: `Time passes. It's now ${formatTime(world)}.` });
    return;
  }
  if (action === "waituntil") {
    // "Wake me when…" and skips (N35): until something happens to someone you follow, the season turns, the next day, a market or festival, new work.
    const fighting = Object.values(agents).some((a) => a.state.inCombat) || (engaged !== null && creatureById(engaged) !== undefined && !creatureById(engaged)!.outcome);
    if (fighting) return void emit({ t: "system", text: "You can't wait around in the middle of a fight." });
    if (town.road.onRoad()) return void emit({ t: "system", text: "Find a place to stay first: waiting long is done in a town, a village or an inn." });
    const until = String(body.until ?? "day");
    const who = String(body.who ?? "");
    if (until === "arrives" && !town.store?.people.get(who)) return void emit({ t: "system", text: "You've no way to know when they'd come." });
    // "time": until the next time the clock shows that hour (morning is six).
    const at = Math.max(0, Math.min(23, Math.floor(Number(body.hour ?? 6))));
    const nowHour = (world.day - 1) * 24 + world.hour;
    const conditions: WakeCondition[] = until === "followed" ? [{ kind: "followed" }] : until === "season" ? [{ kind: "season" }] : until === "job" ? [{ kind: "job" }] : until === "market" ? [{ kind: "market" }] : until === "festival" ? [{ kind: "festival" }] : until === "arrives" ? [{ kind: "arrives", who }] : until === "time" ? [{ kind: "time", at: nowHour + (((at - world.hour + 23) % 24) + 1) }] : [];
    const r = passUntil(town, { maxHours: until === "day" ? 24 : maxSkipHours(), conditions, step: (h) => passHours(h, "sleep") });
    for (const line of summaryLines(r)) emit({ t: "note", kind: "action", text: line });
    emit({ t: "system", text: `It's now ${formatTime(world)}.` });
    return;
  }

  // One of the townsfolk (N16): they become a talking NPC the first time the player speaks to them.
  if (!agents[id] && parseTownsfolkId(id)) {
    const sim = crowdHere();
    const i = sim?.index.get(id);
    if (sim && i !== undefined) town.meetTownsperson(sim.roster, sim.roster.people[i]!);
  }
  // Someone on the road (N26 Part E): a person of the table, they become a talking NPC the first time the player speaks to them.
  if (!agents[id] && town.road.onRoad() && parseTownsfolkId(id)) town.meetPerson(id);
  const agent = agents[id];
  if (!agent) return void emit({ t: "error", text: "Unknown character." });
  const name = personas[id]!.name;
  lastTalk = { id, minute: absoluteMinute(world) };

  if (action === "open") {
    const problem = npcInRange(id);
    if (problem) return void emit({ t: "system", text: problem });
    // A new conversation starts fresh unless a fight is still going.
    if (!agent.state.inCombat && agent.state.outcome !== "dead") {
      agent.state.conversationOver = false;
      agent.state.outcome = null;
    }
    setScene(id);
    // What they know of the wider world, now (N33): the townsfolk they talked to, the travellers who passed.
    town.syncTalker(id);
    // A traveller, a trader or a courier tells the way they know (N26 Part C).
    const way = town.toldTheWay(id);
    if (way) emit({ t: "note", kind: "action", text: way });
    emit({ t: "opened", npc: id });
    // They may speak first (N6.3): a job they gave you, a promise due, a greeting.
    if (!agent.state.inCombat && !agent.busyWith(world) && llmReady) {
      const first = await agent.speakFirst(world, (delta) => emit({ t: "text", npc: id, delta }));
      if (first) {
        sceneAt(npcPlace(id) ?? "square").record(personas[id]!.name, first.text);
        reportTurn(id, first, emit);
      }
    }
    return;
  }

  if (action === "look") {
    const problem = npcInRange(id);
    if (problem) return void emit({ t: "system", text: problem });
    return void emit({ t: "note", kind: "action", text: describeNpcAppearance(agent.persona, agent.state, world) });
  }

  const problem = npcInRange(id);
  if (problem) return void emit({ t: "system", text: problem });
  setScene(id);

  // A busy NPC can't be interacted with. Turning in quests and waiting are free.
  const busy = agent.busyWith(world);
  if (busy) return void emit({ t: "system", text: `${name} is busy ${busy}. Try waiting.` });
  if (agent.state.conversationOver) return void emit({ t: "ended", npc: id, text: `${name} has nothing more to say.` });

  const p = world.player;
  switch (action) {
    case "say": {
      if (!text) return;
      // A group scene (N6.5): others here may chime in, at most one a turn.
      const place = npcPlace(id);
      // Those close enough to chime in. The one spoken to always counts, whether or not the map has a spot for them.
      const here = presentAt(place).filter((a) => a.persona.id === id || withinOfPlayer(a.persona.id, TALK_RANGE * 3));
      if (here.length <= 1 || agent.state.inCombat) {
        await npcSpeaks(id, emit, (a, on) => a.respond(text, world, on));
        sceneAt(place ?? "square").record(p.name, text);
        break;
      }
      const turn = await sceneTurn(sceneAt(place!), here, agent, text, world, town.actionRng(), (who, delta) => emit({ t: "text", npc: who, delta }));
      reportTurn(id, turn.addressed.result, emit);
      if (turn.interjection) reportTurn(turn.interjection.id, turn.interjection.result, emit);
      if (turn.vouched) emit({ t: "note", kind: "action", text: `${turn.vouched} put in a good word for you.` });
      break;
    }
    case "introduce":
      await npcSpeaks(id, emit, (a, on) => a.introduceSelf(world, on));
      break;
    case "propose": {
      const r = propose(world, town.members(), id);
      emit({ t: "note", kind: r.ok ? "action" : "fail", text: r.message });
      // Only a real answer reaches the model: never a child's, nor with romance off (design rule 7).
      if (r.ok || (!agent.persona.minor && config.content.romance && agent.persona.romance?.open === true)) {
        const said = r.ok
          ? `${p.name} asked you to marry them, and you said yes. You are married now. Say how you feel.`
          : `${p.name} asked you to marry them. You're not ready for that; let them down in your own way.`;
        await npcSpeaks(id, emit, (a, on) => a.hear(said, world, on));
      }
      break;
    }
    case "lie":
      if (!text) return void emit({ t: "system", text: "Say what you claim." });
      await npcSpeaks(id, emit, (a, on) =>
        a.hearLie(text, world, on, (r) => emit({ t: "note", kind: "roll", text: r.ok ? `Lie ${r.believed ? "believed" : "spotted"} (${r.roll})` : r.message })),
      );
      break;
    case "give":
      await npcSpeaks(id, emit, async (a, on) => {
        const r = await a.receiveGift(String(body.what ?? text), world, on);
        emit({ t: "note", kind: r.gift.ok ? "action" : "fail", text: r.gift.message });
        return r;
      });
      break;
    case "ask": {
      const kind = String(body.favour ?? "") as FavourKind;
      if (!FAVOUR_KINDS.includes(kind)) return void emit({ t: "system", text: "Unknown favour." });
      await npcSpeaks(id, emit, async (a, on) => {
        const r = await a.askFavour(kind, world, body.item ? String(body.item) : undefined, on);
        emit({ t: "note", kind: r.favour.ok ? "action" : "fail", text: r.favour.ok ? `Offered: ${r.favour.message}` : r.favour.message });
        return r;
      });
      break;
    }
    case "repay":
      await npcSpeaks(id, emit, async (a, on) => {
        const r = await a.repay(world, on);
        emit({ t: "note", kind: r.repay.ok ? "action" : "fail", text: r.repay.message });
        return r;
      });
      break;
    case "retrieve": {
      const r = agent.retrieve(world);
      emit({ t: "note", kind: r.ok ? "action" : "fail", text: r.message });
      break;
    }
    case "commission": {
      const item = String(body.item ?? "");
      const quote = quoteCommission(agent.persona, agent.state, world, item);
      if (!quote.ok || !body.confirm) return void emit({ t: "quote", kind: "commission", ok: quote.ok, text: quote.message, item });
      await npcSpeaks(id, emit, async (a, on) => {
        const r = await a.commission(item, world, on);
        emit({ t: "note", kind: r.order.ok ? "action" : "fail", text: r.order.ok ? `Ordered: ${r.order.message}` : r.order.message });
        return r;
      });
      break;
    }
    case "collect":
      await npcSpeaks(id, emit, async (a, on) => {
        const r = await a.collect(world, on);
        emit({ t: "note", kind: r.collect.ok ? "action" : "fail", text: r.collect.message });
        return r;
      });
      break;
    case "persuade":
    case "intimidate": {
      const kind = action;
      await npcSpeaks(id, emit, (a, on) =>
        a.attempt(kind, text || (kind === "persuade" ? "Please, hear me out." : "You'd better listen."), world, on, (r) =>
          emit({ t: "note", kind: "roll", text: r.ok ? `${kind} ${r.success ? "succeeded" : "failed"} ${rollOf(r.message)}` : r.message }),
        ),
      );
      break;
    }
    case "insult":
    case "confront": {
      // The same actions NPCs choose from (N38), done by the player: the same exchange, the same event.
      const r = playerMenuAct(action, agent.persona, agent.state, world);
      emit({ t: "note", kind: r.ok ? "action" : "fail", text: r.message });
      break;
    }
    case "haggle":
      await npcSpeaks(id, emit, (a, on) =>
        a.haggle(text || "Can you do better on the price?", world, on, (r) =>
          emit({ t: "note", kind: "roll", text: r.ok ? `haggle ${r.success ? "succeeded" : "failed"} ${rollOf(r.message)}` : r.message }),
        ),
      );
      break;
    case "attack":
      await npcSpeaks(id, emit, (a, on) =>
        a.attackedByPlayer(world, on, (r) => emit({ t: "note", kind: "combat", text: `You ${r.damage > 0 ? `hit for ${r.damage}` : "miss"} ${rollOf(r.message)}` })),
      );
      for (const text of town.companionsHit({ npc: id })) emit({ t: "note", kind: "combat", text });
      break;
    case "flee":
      await npcSpeaks(id, emit, (a, on) =>
        a.playerFlees(world, on, (r) => emit({ t: "note", kind: "roll", text: r.ok ? `flee ${r.escaped ? "succeeded" : "failed"} ${rollOf(r.message)}` : r.message })),
      );
      break;
    case "steal": {
      const item = String(body.item ?? "");
      const witnesses = town.presentAt(npcPlace(id)).filter((a) => a !== agent && !a.busyWith(world)).map((a) => a.persona.id);
      await npcSpeaks(id, emit, async (a, on) => {
        const r = await a.steal(item, world, witnesses, on);
        emit({ t: "note", kind: r.theft.ok ? (r.theft.success ? "action" : "fail") : "fail", text: r.theft.message });
        return r;
      });
      break;
    }
    case "choose":
      await npcSpeaks(id, emit, async (a, on) => {
        const r = await a.chooseDilemma(String(body.option ?? ""), world, on);
        emit({ t: "note", kind: r.choice.ok ? "action" : "fail", text: `${r.choice.message}${r.choice.effects.length ? ` (${r.choice.effects.join("; ")})` : ""}` });
        return r;
      });
      break;
    case "subdue":
      await npcSpeaks(id, emit, (a, on) =>
        a.attackedByPlayer(world, on, (r) => emit({ t: "note", kind: "combat", text: `You ${r.damage > 0 ? `hit for ${r.damage}, pulling your blows` : "miss"} ${rollOf(r.message)}` }), { subdue: true }),
      );
      for (const text of town.companionsHit({ npc: id })) emit({ t: "note", kind: "combat", text });
      break;
    case "ability": {
      const ability = parseAbility(String(body.ability ?? ""));
      if (!ability) return void emit({ t: "system", text: "Unknown ability." });
      await npcSpeaks(id, emit, (a, on) => a.ability(ability, world, on, (r) => emit({ t: "note", kind: r.ok ? "combat" : "fail", text: `${ABILITIES[ability].name}: ${r.message.replace(/\(rolled[^)]*\)\s*/, "")}` })));
      for (const text of town.companionsHit({ npc: id })) emit({ t: "note", kind: "combat", text });
      break;
    }
    case "payfine":
    case "surrender": {
      if (!personas[id]!.guard) {
        const watch = local().map((x) => personas[x]!).find((x) => x.guard && !agents[x.id]!.isDead);
        return void emit({ t: "system", text: `${name} isn't the guard.${watch ? ` ${watch.name} keeps the gate.` : " Find the guard."}` });
      }
      if (action === "payfine") emit({ t: "note", kind: "action", text: payFine(p).message });
      else {
        // A head to judge them (N26J): the sentence is theirs; else the old hours in the cells.
        const r = world.realm?.settlements[town.site()] ? surrenderToJustice(world.realm, p, town.site(), world.day, town.actionRng()) : surrender(p);
        emit({ t: "note", kind: r.ok ? "action" : "fail", text: r.message });
        if (r.ok) for (const line of passHours(r.hours)) emit({ t: "system", text: line });
      }
      break;
    }
    case "turnin":
      await npcSpeaks(id, emit, async (a, on) => {
        const r = await a.turnIn(world, on);
        emit({
          t: "note",
          kind: r.turnIn.completed.length > 0 ? "quest" : "fail",
          text: r.turnIn.completed.length > 0 ? `Quest complete: ${r.turnIn.completed.map((q) => q.title).join(", ")}. You are level ${p.level}, ${formatMoney(p.money)}.${(r.turnIn.titles ?? []).map((l) => ` ${l}`).join("")}` : r.turnIn.message,
        });
        return r;
      });
      break;
    case "repair": {
      const which = String(body.which ?? "");
      await npcSpeaks(id, emit, (a, on) =>
        a.repair(which, world, on, (r) => emit({ t: "note", kind: r.ok ? "action" : "fail", text: r.ok ? `Repaired for ${formatMoney(r.cost)}.` : r.message })),
      );
      break;
    }
    case "train": {
      const skill = parseSkill(String(body.skill ?? ""));
      const hours = Math.max(1, Math.min(MAX_SESSION_HOURS(), Math.floor(Number(body.hours ?? DEFAULT_SESSION_HOURS))));
      if (!skill) return void emit({ t: "system", text: "Unknown skill." });
      const quote = quoteTraining(personas[id]!, agent.state, world, skill, hours);
      if (!quote.ok) return void emit({ t: "system", text: quote.message });
      await npcSpeaks(id, emit, (a, on) =>
        a.train(skill, hours, world, on, (r) =>
          emit({ t: "note", kind: r.ok ? "action" : "fail", text: r.ok ? `Trained ${r.hoursSpent}h${r.levelsGained ? ", level up!" : ""}. Now ${formatTime(world)}.${r.npcNote ? ` ${r.npcNote}` : ""}` : r.message }),
        ),
      );
      break;
    }
    case "accept":
    case "decline": {
      const yes = action === "accept";
      const kind = String(body.kind ?? "");
      if (kind === "quest")
        await npcSpeaks(id, emit, async (a, on) => {
          if (!yes) return a.declineQuest(world, on);
          const r = await a.acceptQuest(world, on, town.findEscortee);
          emit({ t: "note", kind: "quest", text: r.quest ? `Quest accepted: ${r.quest}` : "That job is no longer available." });
          // A defeat quest may bring its quarry out (spawn rules).
          for (const text of respawn()) emit({ t: "note", kind: "quest", text });
          placeCreatures();
          return r;
        });
      else if (kind === "training")
        await npcSpeaks(id, emit, (a, on) =>
          yes
            ? a.acceptTraining(world, on, (r) => emit({ t: "note", kind: r.ok ? "action" : "fail", text: r.ok ? `Trained ${r.hoursSpent}h${r.levelsGained ? ", level up!" : ""}. Now ${formatTime(world)}.` : r.message }))
            : a.declineTraining(world, on),
        );
      else if (kind === "purchase")
        await npcSpeaks(id, emit, async (a, on) => {
          if (!yes) return a.declinePurchase(world, on);
          const r = await a.acceptPurchase(world, on);
          emit({ t: "note", kind: r.sale.ok ? "action" : "fail", text: `${r.sale.message} You have ${formatMoney(p.money)}.` });
          return r;
        });
      else if (kind === "offer")
        await npcSpeaks(id, emit, async (a, on) => {
          if (!yes) return a.declineOffer(world, on);
          const r = await a.acceptOffer(world, on);
          emit({ t: "note", kind: r.sale.ok ? "action" : "fail", text: r.sale.message });
          return r;
        });
      else if (kind === "favour")
        await npcSpeaks(id, emit, async (a, on) => {
          if (!yes) return a.declineFavour(world, on);
          const r = await a.acceptFavour(world, on);
          emit({ t: "note", kind: r.favour.ok ? "action" : "fail", text: r.favour.message });
          return r;
        });
      else if (kind === "amends")
        await npcSpeaks(id, emit, async (a, on) => {
          if (!yes) return a.declineAmends(world, on);
          const r = await a.acceptAmends(world, on);
          emit({ t: "note", kind: r.amends.ok ? "action" : "fail", text: r.amends.message });
          return r;
        });
      else if (kind === "hire")
        await npcSpeaks(id, emit, async (a, on) => {
          if (!yes) return a.declineHire(world, on);
          const r = await a.acceptHire(world, on);
          emit({ t: "note", kind: r.hire.ok ? "action" : "fail", text: r.hire.message });
          return r;
        });
      else if (kind === "commission")
        await npcSpeaks(id, emit, async (a, on) => {
          if (!yes) return a.declineCommissionOffer(world, on);
          const r = await a.acceptCommissionOffer(world, on);
          emit({ t: "note", kind: r.order.ok ? "action" : "fail", text: r.order.ok ? `Ordered: ${r.order.message}` : r.order.message });
          return r;
        });
      else if (kind === "service") {
        let sleep = 0;
        await npcSpeaks(id, emit, async (a, on) => {
          if (!yes) return a.declineService(world, on);
          const r = await a.acceptService(world, on);
          emit({ t: "note", kind: r.service.ok ? "action" : "fail", text: r.service.message });
          sleep = r.service.sleepHours ?? 0;
          return r;
        });
        // A room for the night: the village lives on while you sleep.
        if (sleep > 0) {
          // Where they last slept is where they wake if they die (N49, plans README §5a).
          (world.player.society ??= {}).slept = town.site();
          for (const line of passHours(sleep, "bed")) emit({ t: "system", text: line });
          // A bed (N26): the road's weariness is gone.
          topUp(world.player, absoluteMinute(world), 95);
          if (world.player.roadNeeds) world.player.roadNeeds.rest = 100;
          emit({ t: "ended", npc: id, text: `You wake at ${formatTime(world)}, rested (${p.hp}/${p.maxHp} HP).` });
        }
      }
      break;
    }
    default:
      return void emit({ t: "error", text: `Unknown action "${action}".` });
  }

  afterTurn(id, emit);
}

/** Deaths, knockouts and runaways: the consequences that outlive one reply. */
function afterTurn(id: string, emit: Emit): void {
  const agent = agents[id]!;
  const name = personas[id]!.name;
  const s = agent.state;
  // What reaches beyond this conversation: witnesses, crimes, deaths and their ripple, escorts (game/town.ts).
  for (const text of [...town.consequences(), ...town.takeNews()]) emit({ t: "system", text });

  if (agent.isDead) {
    recordDeath(id);
    const text =
      s.deathCause === "old age"
        ? `${name} is gone, taken by old age. They won't be coming back.`
        : `${name} falls and doesn't get up. They're dead, and they won't be coming back.`;
    emit({ t: "ended", npc: id, text });
  } else if (s.outcome === "unconscious") {
    emit({ t: "ended", npc: id, text: `${name} drops, out cold. They'll come round in a few hours.` });
  } else if (s.outcome === "knocked out") {
    for (const text of town.companionsEndangered()) emit({ t: "system", text });
    // Same as the CLI: you come round hours later, healed, and the fight is over.
    for (const line of passHours(config.knockoutRecoveryHours)) emit({ t: "system", text: line });
    world.player.hp = world.player.maxHp;
    s.inCombat = false;
    s.outcome = null;
    s.conversationOver = false;
    emit({ t: "ended", npc: id, text: `You were knocked out. You wake after ${config.knockoutRecoveryHours} hours of rest. It is now ${formatTime(world)}.` });
  } else if (s.outcome === "player fled") {
    s.outcome = null;
    s.conversationOver = false;
    emit({ t: "ended", npc: id, text: `You get away from ${name}.` });
  } else if (s.outcome === "fled") {
    awayUntil[id] = absoluteHour(world) + 2;
    emit({ t: "ended", npc: id, text: `${name} runs off into the village.` });
  } else if (s.conversationOver) {
    emit({ t: "ended", npc: id, text: `${name} goes back to work.` });
  }
}

function move(dx: number, dy: number): { ok: boolean; log: string[]; reason?: string } {
  const pos = world.position!;
  const nx = pos.x + Math.sign(dx);
  const ny = pos.y + Math.sign(dy);
  if (Math.abs(dx) + Math.abs(dy) !== 1) return { ok: false, log: [], reason: "One step at a time." };
  if (Object.values(agents).some((a) => a.state.inCombat && !a.isDead)) return { ok: false, log: [], reason: "You can't walk away from a fight. Flee or fight on." };
  const foe = engaged ? creatureById(engaged) : undefined;
  if (foe && !foe.outcome) {
    return { ok: false, log: [], reason: `You're fighting ${foe.name}. Fight (F) or run (R).` };
  }
  engaged = null;
  if (town.road.onRoad()) return roadMove(dx, dy);
  // Inside a building (N32): steps on its floor; the door leads back out.
  if (world.player.inside) {
    const c = insideCtx();
    if (!c) {
      delete world.player.inside;
      return { ok: false, log: [] };
    }
    const building = world.player.inside.building;
    const r = stepInside(c, Math.sign(dx), Math.sign(dy));
    if (!r.ok) return { ok: false, log: r.lines };
    if (r.out) leaveBuilding(building);
    return { ok: true, log: [...r.lines, ...stepTime()] };
  }
  // Over the edge of the place (N106): the land goes on, and the player with it.
  town.clearOfPlaces();
  const placed = town.placedHere();
  if (placed && (nx < 0 || ny < 0 || nx >= here().w || ny >= here().h)) {
    if (isHeld(world.player)) return { ok: false, log: ["They're watching. You can't just walk out."], reason: heldWords() };
    const out = { x: placed.x0 + nx, y: placed.y0 + ny };
    if (!walkableAt(landOf(world.realm!), out.x, out.y)) return { ok: false, log: [] };
    trail.length = 0;
    crowd = null;
    town.stepOut(out);
    return { ok: true, log: stepTime() };
  }
  // Onto a building's door: in, if the door opens (N32).
  if (here().tiles[ny]?.[nx] === "door" && town.area() === "village") {
    const c = insideCtx();
    const i = here().buildings.findIndex((b) => nx >= b.x && nx < b.x + b.w && ny >= b.y && ny < b.y + b.h);
    if (c && i >= 0) {
      const r = enter(c, i);
      if (!r.ok) return { ok: false, log: r.lines, reason: r.lines[0] ?? "" };
      return { ok: true, log: [...r.lines, ...stepTime()] };
    }
  }
  if (placed ? !walkableAt(landOf(world.realm!), placed.x0 + nx, placed.y0 + ny) : here().isSolid(nx, ny)) return { ok: false, log: [] };
  // Into a closed quarter (N26H): the gate's guard lets the player through, or says why not.
  const into = districtAt(here().districts, nx, ny);
  if (into && into.id !== districtAt(here().districts, pos.x, pos.y)?.id && !!town.store) {
    const v = playerMayEnter(world.player, into, world.day, world.hour);
    if (!v.ok) {
      const post = postsHere().find((x) => x.x === nx && x.y === ny) ?? postsHere().find((x) => x.district === into.id);
      const guard = post && town.store ? onDuty(town.store, post, postsHere(), world.day, world.hour) : null;
      const line = refusal(guard, into, v);
      return { ok: false, log: [line], reason: line };
    }
  }
  // Companions step aside (they're walking behind you), and so does anyone right outside a door; anyone else is in the way.
  const door = outsideDoor(here().tiles, nx, ny);
  if (!door && local().some((id) => { const at = npcPos(id); return !agents[id]!.state.companion && at !== null && at.x === nx && at.y === ny; })) return { ok: false, log: [] };
  if (!door && presentCreatures().some((c) => c.pos?.x === nx && c.pos?.y === ny)) return { ok: false, log: [] };
  const from = { x: pos.x, y: pos.y };
  trail.unshift(from);
  trail.length = Math.min(trail.length, TRAIL_KEPT);
  pos.x = nx;
  pos.y = ny;
  // Off the edge of the map: on to the next area (N15).
  const under = exitUnder(here(), pos);
  const exit = placed && (under?.to === "realm" || placed.area !== "village") ? undefined : under;
  if (exit && isHeld(world.player)) {
    pos.x = from.x;
    pos.y = from.y;
    return { ok: false, log: ["They're watching. You can't just walk out."], reason: heldWords() };
  }
  if (exit?.to === "realm") return { ok: true, log: leaveByRoad() };
  if (exit) return { ok: true, log: enterArea(exit.to as AreaId) };
  world.player.place = here().placeAtTile(pos) as PlaceId;
  // Whoever the player is escorting walks a step behind them (N9 escort quests).
  for (const q of world.player.quests.active) {
    const c = q.objective.type === "escort" && q.escortee ? town.creaturesHere()[q.escortee] : undefined;
    if (c && !c.outcome) c.pos = from;
  }
  const log = stepTime();
  // Wolves and bandits jump anyone who comes close.
  const lurker = presentCreatures().find(
    (c) =>
      creatureTemplates[c.template]!.aggressive &&
      c.pos &&
      distance(pos, c.pos) <= TALK_RANGE &&
      (calmUntil[c.uid] ?? -1) <= absoluteMinute(world),
  );
  if (lurker) {
    engaged = lurker.uid;
    log.push(...afterCreatureRound(lurker, creatureAmbush(creatureTemplates[lurker.template]!, lurker, world, town.actionRng())));
  }
  return { ok: true, log };
}

const heldWords = () => (world.player.chapter?.kind === "slave" ? "You're a slave here." : world.player.chapter?.kind === "prisoner" ? "You're in a cell." : "You're held captive.");

/** The posts of the place the player is in (N26H): the gates in the walls round its closed quarters. */
function postsHere(): Post[] {
  return here().gates.map((g) => ({ id: `post:${town.site()}:${g.x},${g.y}`, site: town.site(), district: g.district, x: g.x, y: g.y }));
}

/** One step on the open road (N26): the world lives the game minutes it takes, and a gate ahead is a place reached. */
function roadMove(dx: number, dy: number): { ok: boolean; log: string[]; reason?: string } {
  town.roadEngaged = engaged;
  const r = town.road.step(dx, dy, walkMinutes);
  if (r.entered) {
    trail.length = 0;
    world.position = { ...(r.at ?? here().start) };
    if (r.at) world.player.place = here().placeAtTile(r.at) as PlaceId;
    placeCreatures();
    return { ok: r.ok, log: r.log, ...(r.reason ? { reason: r.reason } : {}) };
  }
  town.comeNear();
  const log = [...r.log];
  // Whatever came out of the trees and reached the player jumps them (N26F), unless it's waiting on a toll.
  const at = world.player.road;
  const lurker = at
    ? presentCreatures().find((c) => creatureTemplates[c.template]!.aggressive && !town.roadHeld.has(c.uid) && distance(at, c.pos!) <= TALK_RANGE && (calmUntil[c.uid] ?? -1) <= absoluteMinute(world))
    : undefined;
  if (lurker) {
    engaged = lurker.uid;
    town.roadEngaged = engaged;
    log.push(...afterCreatureRound(lurker, creatureAmbush(creatureTemplates[lurker.template]!, lurker, world, town.actionRng())));
  }
  return { ok: r.ok, log, ...(r.reason ? { reason: r.reason } : {}) };
}

/** The player goes out onto the open road (N26), toward where they were bound if they said. */
function leaveByRoad(toward?: string): string[] {
  trail.length = 0;
  crowd = null;
  return town.leaveByRoad(toward);
}

/**
 * The player walks from one area of the place to the next (N15): from the village up
 * the road, out to the camp or the mine, into the woods, and back. They come in at
 * the edge they came from; the walk takes a while, and the world lives it.
 */
function enterArea(to: AreaId): string[] {
  const from = town.area();
  if (to === "village") delete world.player.area;
  else world.player.area = to;
  const map = here();
  const back = exitTo(map, from);
  world.position = back ? { ...back.inward } : { ...map.start };
  world.player.place = map.placeAtTile(world.position);
  trail.length = 0;
  // Whoever is being escorted comes along, a step behind.
  for (const c of Object.values(town.creaturesHere())) if (following(c)) delete c.pos;
  const log = [to === "village" ? `You walk back into ${map.name}.` : `You walk out to ${map.name.replace(/^The /, "the ")}.`];
  log.push(...walkMinutes(AREA_WALK_MINUTES));
  town.stockHaunts();
  placeCreatures();
  return log;
}

/** What a creature fight round means for the game: end the fight, or knock the player out. Returns lines for the player. */
function afterCreatureRound(c: Creature, round: CreatureRound): string[] {
  const log = [...round.log];
  // Killing or routing it counts towards defeat quests for its kind.
  if (round.over === "creature dead" || round.over === "creature fled") log.push(...recordCreatureDefeat(world.player, c.template));
  if (round.over === "player fled") calmUntil[c.uid] = absoluteMinute(world) + CALM_MINUTES;
  if (round.over && round.over !== "player down") engaged = null;
  // The dead and the fled go back to the realm (N15); on the road, to their pack or gang (N26F).
  if (round.over) log.push(...(town.road.onRoad() ? town.settleRoad() : town.settleHaunts()));
  if (round.over === "player down") {
    engaged = null;
    log.push(...town.beastWon(c));
    // Beaten by a gang's people: robbed and left, or taken (N26J step 3).
    const gang = c.figure ? world.realm?.figures[c.figure]?.faction : undefined;
    if (gang && world.realm?.factions[gang]?.kind === "gang") {
      const t = town.maybeTaken(gang);
      if (t.taken) {
        log.push(...t.lines);
        trail.length = 0;
        crowd = null;
        world.position = { ...here().start };
        placeCreatures();
        return log;
      }
    }
    // Setbacks instead of game over (N49): who beat the player decides what happens.
    const beaten = town.setback({ by: gang && world.realm?.factions[gang]?.kind === "gang" ? "gang" : c.figure ? "nemesis" : "beasts", ...(gang ? { holder: gang } : {}) }, local());
    log.push(...beaten.lines);
    if (!beaten.robbed) {
      trail.length = 0;
      crowd = null;
      world.position = { ...here().start };
      placeCreatures();
      return log;
    }
    const defeat = creatureBeatsPlayer(creatureTemplates[c.template]!, c, world);
    log.push(defeat.message);
    if (defeat.hoursOut > 0) log.push(...passHours(defeat.hoursOut));
  }
  return log;
}

/** The player attacks a creature next to them, or tries to get away from one. No model involved. */
function creatureAction(action: "hunt" | "escape", uid: string, emit: Emit): void {
  // One seen from inside a village (N116) is hunted from the land outside it.
  if (action === "hunt" && /^[an]:/.test(uid) && !creatureById(uid) && !town.road.onRoad()) return void emit({ t: "system", text: "It's out past the last houses. Walk out after it." });
  // A wild animal, of the road's (N26F) or the species files' (N28): a hunt from where the player stands. One that turns and fights is a
  // creature from here on, and comes on by itself.
  if (action === "hunt" && /^[an]:/.test(uid) && !creatureById(uid)) {
    for (const text of huntAnimal(town, uid).lines) emit({ t: "note", kind: "combat", text });
    return;
  }
  const c = creatureById(uid);
  const t = c && creatureTemplates[c.template];
  if (!c || !t || c.outcome || !c.pos) return void emit({ t: "system", text: "There's nothing there to fight." });
  if (distance(world.player.road ?? world.position!, c.pos) > TALK_RANGE) return void emit({ t: "system", text: `You are too far from ${c.name}.` });
  if (action === "escape" && engaged !== uid) return void emit({ t: "system", text: `You're not fighting ${c.name}.` });
  engaged = uid;
  const round = action === "hunt" ? fightCreature(t, c, world, town.actionRng()) : fleeCreature(t, c, world, town.actionRng());
  const lines = afterCreatureRound(c, round);
  if (action === "hunt" && !round.over) {
    lines.push(...town.companionsHit({ creature: uid }));
    if (c.outcome) engaged = null;
  }
  lines.push(...walkMinutes(config.turnMinutes.fight));
  // Notes land once in the side feed when no conversation is open.
  for (const text of lines) emit({ t: "note", kind: "combat", text });
}

// ---- The combat clock ----

/**
 * In a fight the player has config.combatTickSeconds to act. If they don't, the
 * turn is a no-op for them and the opponent strikes (in code, no model). What
 * happens goes into `news`, which the client polls during fights.
 */
let lastPlayerAction = Date.now(); // real time, not simulation: the combat clock
let newsId = 0;
const news: NewsItem[] = [];
const NEWS_KEPT = 50;

function pushNews(event: StreamEvent & { npc?: string }): void {
  news.push({ ...event, id: ++newsId } as NewsItem);
  if (news.length > NEWS_KEPT) news.shift();
}

/** Who the player is fighting: an NPC id, a creature uid, or null. */
function currentFight(): { npc: string } | { creature: string } | null {
  const npc = local().find((id) => agents[id]!.state.inCombat && !agents[id]!.isDead);
  if (npc) return { npc };
  const foe = engaged ? creatureById(engaged) : undefined;
  if (engaged && foe && !foe.outcome) return { creature: engaged };
  return null;
}

/** Seconds the player has left to act in the current fight, or null when there's no clock. */
function secondsToAct(): number | null {
  if (config.combatTickSeconds <= 0 || !currentFight()) return null;
  return Math.max(0, config.combatTickSeconds - (Date.now() - lastPlayerAction) / 1000);
}

/** The player didn't act in time: their turn passes and the opponent strikes. */
function combatTick(): void {
  if (replayEntries) return;
  const fight = currentFight();
  if (!fight || queue.busy || queue.length > 0 || config.combatTickSeconds <= 0) return;
  if (Date.now() - lastPlayerAction < config.combatTickSeconds * 1000) return;
  lastPlayerAction = Date.now();
  // Real time entered the world: journaled (N23), so a replay strikes at the same point.
  journal.record("combat", null);
  combatTurn(fight);
  journalCheck();
}

/** The opponent strikes while the player hesitates (a combat tick, or its replay). */
function combatTurn(fight: NonNullable<ReturnType<typeof currentFight>>): void {
  const before = captureFrame(world, agents);
  turnActions = [];
  if ("npc" in fight) {
    pushNews({ t: "note", kind: "combat", npc: fight.npc, text: "You hesitate." });
    const emit: Emit = (event) => pushNews({ npc: fight.npc, ...event });
    reportTurn(fight.npc, agents[fight.npc]!.playerHesitates(world), emit);
    afterTurn(fight.npc, emit);
    for (const event of turnEvents(before, captureFrame(world, agents), { npc: fight.npc, actions: turnActions })) pushNews({ t: "event", event });
  } else {
    const c = creatureById(fight.creature)!;
    const lines = afterCreatureRound(c, creatureTurn(creatureTemplates[c.template]!, c, world, town.actionRng()));
    lines.push(...walkMinutes(config.turnMinutes.fight));
    for (const text of lines) pushNews({ t: "note", kind: "combat", text });
  }
  persist();
  for (const fn of newsListeners) fn();
}

setInterval(combatTick, 250);

// ---- HTTP ----

/** One thing at a time: a model reply must finish before the next action starts. Later ones wait in line (G1). */
const queue = new ActionQueue(config.maxQueuedRequests);

// ---- The admin view (N17): read-only, and the clock ----

/** Paused from the admin view: the game's clock stops running on its own (time doesn't flow for the view). Not saved. */
let adminPaused = false;
const adminCtx: AdminContext = {
  world: () => world,
  town: () => town,
  store,
  queueLength: () => queue.length,
  journal: (o) => journalStatus(o),
  time: {
    paused: () => adminPaused,
    setPaused: (paused) => void (adminPaused = paused),
    // The same code and the same queue as the player waiting (act "wait").
    advance: (hours) => {
      if (replayEntries) return Promise.reject(new Error("This is a replay: its clock is the journal's."));
      return advanceNow(hours);
    },
  },
  // N95 step 2: a knob set from the Tuning tab, through the queue, journaled (a replay sets it at the same moment), saved.
  tune: (req) => {
    if (replayEntries) return Promise.resolve({ ok: false, message: "This is a replay: its knobs are the journal's." });
    return queue.run(() => {
      journal.record("tune", req);
      const r = setTuning(req, world.day, "admin");
      if (r.ok) persist();
      return r;
    });
  },
  // N95 step 4: a feeling or trait made, changed, retired or undone from the Catalog tab: through the queue, journaled, saved.
  def: (req) => {
    if (replayEntries) return Promise.resolve({ ok: false, message: "This is a replay: its catalog is the journal's." });
    return queue.run(() => {
      journal.record("def", req);
      const r = adminDef(req, world.day);
      if (r.ok) persist();
      return r;
    });
  },
  // Steering an NPC (game/steer.ts) or the master now: through the queue, journaled, saved.
  steer: (req) => {
    if (replayEntries) return Promise.resolve({ ok: false, message: "This is a replay: nothing can be steered." });
    return queue.run(() => {
      journal.record("steer", req);
      const r = town.steer(req);
      if (r.ok) persist();
      return r;
    });
  },
};

// ---- What the player does, for the view socket (G5) ----

/** What the player does (G5): only the view socket calls these now; each goes through the queue. */

/** One step, through the queue. */
function runMove(dx: number, dy: number) {
  return queue.run(() => {
    lastPlayerAction = Date.now();
    journal.record("step", { dx, dy });
    const before = captureFrame(world, agents);
    const r = move(dx, dy);
    if (r.ok) town.lookRound();
    if (r.ok) persist();
    journalCheck();
    const events: GameEvent[] = turnEvents(before, captureFrame(world, agents));
    return { ...r, events, state: snapshot() };
  });
}

/** A minute passes while the player stands about (N16), or null when it can't (a fight, paused, time waits). */
function runTick() {
  if (queue.busy || queue.length > 0) return Promise.resolve(null);
  return queue.run(() => {
    const fighting = Object.values(agents).some((a) => a.state.inCombat && !a.isDead) || (engaged !== null && !!creatureById(engaged) && !creatureById(engaged)!.outcome);
    if (fighting || config.timeFlowSeconds === 0 || adminPaused) return null;
    journal.record("tick", null);
    return tickNow();
  });
}

/** The minute itself (a tick, or its replay). */
function tickNow() {
  {
    const before = captureFrame(world, agents);
    const hour = absoluteHour(world);
    const log = walkMinutes(1);
    if (!town.road.onRoad()) wander();
    if (absoluteHour(world) !== hour || (world.minute ?? 0) % 10 === 0) persist();
    journalCheck();
    return { log, events: turnEvents(before, captureFrame(world, agents)), state: snapshot() };
  }
}

/** The admin clock's hours (N17), through the queue like the player's wait. */
function advanceNow(hours: number): Promise<string[]> {
  return queue.run(() => {
    journal.record("advance", { hours });
    const log = passHours(hours);
    persist();
    journalCheck();
    return log;
  });
}

function runNew(opts: { seed?: number; start?: string } = {}): Promise<void> {
  return queue.run(() => startGame(true, opts));
}

/** The towns a new game could begin in (N39): a seed rolled now, and the best startable towns of its realm. */
/** `--start=<town>` (or `--start <town>`) on the command line: the town a `--new` game begins in (N39). */
function startArg(): string | null {
  const i = process.argv.findIndex((a) => a === "--start" || a.startsWith("--start="));
  if (i < 0) return null;
  const a = process.argv[i]!;
  return a.includes("=") ? a.slice(a.indexOf("=") + 1) : (process.argv[i + 1] ?? null);
}

function startChoices(): { seed: number; choices: Array<{ id: string; name: string; line: string }> } | null {
  if (!config.realm) return null;
  const seed = config.realmSeed ?? Math.floor(Math.random() * 1_000_000_000);
  return { seed, choices: startCandidates(generateRealm(seed, 1)).map((c) => ({ id: c.id, name: c.name, line: c.line })) };
}

/** An action, streamed through `emit`, ending with `done` and the new state. Through the queue. */
async function runAct(body: Record<string, unknown>, emit: Emit): Promise<void> {
  if (queue.length >= config.maxQueuedRequests) return void emit({ t: "error", text: "Too much going on at once. Try again in a moment." });
  await queue.run(
    async () => {
      town.playerActs(); // background work (plans, summaries, the chronicle) makes way
      lastPlayerAction = Date.now(); // acting (or a reply streaming) uses up the turn's clock
      // What the player did, and whether the model was there to answer (N23): a replay acts the same way.
      journal.record("act", { body, llm: llmReady });
      const before = captureFrame(world, agents);
      turnActions = [];
      try {
        // Waiting, opening a chat and fighting creatures need no model.
        const offline = ["travel", "wait", "open", "hunt", "escape", "equip", "unequip", "look", "retrieve", "raise", "join", "dismiss", "forage", "craft", "invent", "sneak", "loot", "payfine", "surrender", "joinguild", "delve", "situation", "camp", "fasttravel", "coach", "jump", "joinjourney", "rob", "roadplace", "eat", "drink", "mount", "insult", "confront", "reportfind", "brew", "apply", "tame", "identify", "picklock", "search", "take", "leave", "follow", "unfollow", "write", "waituntil", "incident", "gamble", "contest", "organise", "rig", "rematch", "claimjob", "giveupjob", "joinparty", "giveback", "society", "pray", "attend", "confess"].includes(String(body.action));
        if (!llmReady && !offline) await checkLlm();
        if (!llmReady && !offline) emit({ t: "error", text: llmError });
        else await act(body, emit);
        town.clearOfPlaces();
        town.lookRound();
        persist();
      } catch (err) {
        emit({ t: "error", text: (err as Error).message });
      } finally {
        // What happened, for the screen to animate (T13).
        const npc = typeof body.npc === "string" && agents[body.npc] ? body.npc : undefined;
        for (const event of turnEvents(before, captureFrame(world, agents), { npc, playerAction: String(body.action ?? ""), actions: turnActions })) emit({ t: "event", event });
        journalCheck();
        town.resume();
        lastPlayerAction = Date.now(); // the clock for the next turn starts once the reply is done
        emit({ t: "done", state: snapshot() });
      }
    },
    (position) => emit({ t: "queued", position }),
  );
}

/** N24: the player's feed in its three scopes, only what they know (game/realm/feed.ts). */
function feedOf(realm: NonNullable<typeof world.realm>): NonNullable<NonNullable<Snapshot["realm"]>["feed"]> {
  const follow = Object.values(world.player.follows ?? {}).map((f) => f.name);
  const pick = (scope: FeedScope) => playerFeed(realm, world.player, town.site(), scope, { follow, limit: 12 }).map((x) => ({ day: x.day, learned: x.learned, text: x.text, importance: x.importance }));
  return { here: pick("here"), kingdom: pick("kingdom"), everywhere: pick("everywhere") };
}

/** The view layer's way into the game (G5): the socket's sessions see the game only through this. */
const newsListeners: Array<() => void> = [];
// ---- The input journal and its replay (N23) ----

/** After an input: once a day has turned over, the world's hash goes in the journal, for a replay to check itself against. */
function journalCheck(): void {
  if (!journal.on || world.day === checkedDay) return;
  checkedDay = world.day;
  journal.record("check", { day: world.day, hash: worldHash(world, store), parts: worldHashParts(world, store) });
}

export interface ReplayStatus {
  mode: "recording" | "replay" | "off";
  /** Entries in the journal (recording), or to play (replay). */
  entries: number;
  applied: number;
  checks: number;
  done: boolean;
  diverged: string | null;
  hash: string;
  day: number;
}

const replayState = { applied: 0, checks: 0, done: false, diverged: null as string | null };

/** Where the journal or its replay stands, with the world's hash now. */
function journalStatus(o: { hash?: boolean } = {}): ReplayStatus {
  return {
    mode: replayEntries ? "replay" : journal.on ? "recording" : "off",
    entries: replayEntries ? replayEntries.length : journal.length,
    applied: replayState.applied,
    checks: replayState.checks,
    done: replayEntries ? replayState.done : false,
    diverged: replayState.diverged,
    // Reading every table: only when asked (the journal route), not on every poll of the Stories card.
    hash: o.hash === false ? "" : worldHash(world, store),
    day: world.day,
  };
}

/**
 * Play the journal (N23 step 4): each entry through the same code it went through when it was played, in its order; the model's
 * replies from the journal; background jobs run (or shed) where the journal says they finished; the world's hash checked at every
 * `check`. Stops at the first divergence.
 */
async function playJournal(entries: InputEntry[]): Promise<void> {
  const quiet: Emit = () => {};
  for (const e of entries) {
    const p = e.payload as Record<string, unknown> | null;
    switch (e.kind) {
      case "step":
        await queue.run(() => {
          if (move(Number(p!.dx), Number(p!.dy)).ok) town.lookRound();
          persist();
        });
        break;
      case "tick":
        await queue.run(() => tickNow());
        break;
      case "act":
        llmReady = !!p!.llm;
        await runAct(p!.body as Record<string, unknown>, quiet);
        break;
      case "combat": {
        const fight = currentFight();
        if (!fight) replayState.diverged ??= `replay diverged at seq ${e.seq}: a combat turn, but there is no fight`;
        else await queue.run(() => combatTurn(fight));
        break;
      }
      case "advance":
        await queue.run(() => {
          passHours(Number(p!.hours));
          persist();
        });
        break;
      case "steer":
        await queue.run(() => {
          town.steer(p as never);
          persist();
        });
        break;
      case "tune":
        await queue.run(() => {
          setTuning(p as unknown as TuneRequest, world.day, "admin");
          persist();
        });
        break;
      case "def":
        await queue.run(() => {
          adminDef(p as unknown as AdminDefRequest, world.day);
          persist();
        });
        break;
      case "bg":
        if (!(await town.background.runNow(String(p!.key), (p!.replies ?? []) as never))) replayState.diverged ??= `replay diverged at seq ${e.seq}: background job ${String(p!.key)} finished in the journal, but it was never queued`;
        persist();
        break;
      case "bg-drop":
        if (!town.background.dropNow(String(p!.key))) replayState.diverged ??= `replay diverged at seq ${e.seq}: background job ${String(p!.key)} was shed in the journal, but it was never queued`;
        break;
      case "check": {
        const got = worldHash(world, store);
        if (got !== String(p!.hash)) {
          // Which parts: each field of the save and each table.
          const want = (p!.parts ?? {}) as Record<string, string>;
          const have = worldHashParts(world, store);
          const off = [...new Set([...Object.keys(want), ...Object.keys(have)])].filter((k) => want[k] !== have[k]).sort();
          replayState.diverged ??= `replay diverged at seq ${e.seq}: the world's hash on day ${String(p!.day)} differs${off.length ? ` (in ${off.join(", ")})` : ""}`;
        }
        else replayState.checks++;
        break;
      }
      case "model":
        break;
    }
    if (replayLlm!.diverged) replayState.diverged ??= `${replayLlm!.diverged} (at seq ${e.seq})`;
    if (replayState.diverged) break;
    replayState.applied++;
  }
  replayState.done = true;
  console.log(replayState.diverged ? `Replay stopped: ${replayState.diverged}` : `Replay done: ${replayState.applied} entries, ${replayState.checks} checks matched.`);
}

/** A replay is watched, not played: the player's inputs are refused. */
const OBSERVER = "This is a replay: you can watch, not play.";

/** The view's questions about a settlement: the one the player is in, or one seen from the road (N106). */
const placeView = (site: () => string) => ({
  buildLook: () => (world.realm ? buildLookOf(world.realm, site()) : null),
  weatherBefore: () => weatherOn(world.day - 1, whereOf(world)),
  cultureStyle: () => (world.realm ? cultureAt(world.realm, site())?.template ?? null : null),
  horsesOf: (owner, n, use) => (world.realm ? keptBy(world.realm, "horse", owner, n, world.realm.day, use, (who) => store?.people.get(who)) : []),
  beast: (id) => beastCard(world.realm, id, world.realm?.day ?? 0, (who) => store?.people.get(who)),
  locale: () => {
    const l = localeOf(world.realm, site(), store);
    // What is being put up or taken down there (N122): only the view's, so the day's cast is not chosen again as it goes up.
    return l && world.realm && store ? { ...l, raised: raisedAt(world.realm, store, site(), world.day, world.hour * 60 + (world.minute ?? 0)) } : l;
  },
  larderOf: (home) => foodAtHome(world.realm, site(), home, world.day),
  tableSigns: () => new Map([...fineSigns(world.realm, site()), ...eaterySigns(world.realm, site())]),
  needsHere: () => {
    const realm = world.realm;
    const at = site();
    if (!realm || !config.society.supply) return null;
    const pl = peekNeeds(realm)?.places[at];
    return { noOil: lampsDark(realm, at), forgeCold: !!pl && !pl.forge, homeTip: (lot) => homeTip(realm, at, lot) };
  },
  townSpecies: () => world.realm?.settlements[site()]?.species ?? null,
  lifeOf: (id, years, name) => {
    const life = folkLife(world.realm, id, years, world.realm?.settlements[site()]?.species ?? "human", world.realm?.day ?? 0, site(), name);
    // A child on the way shows in the second half of the time.
    const row = town.store?.people.get(id);
    const due = row?.expecting ? (JSON.parse(row.expecting) as { due?: number }).due : undefined;
    if (due === undefined || due - (world.realm?.day ?? 0) > config.family.pregnancyDays / 2) return life;
    return { ...life, tags: [...(life?.tags ?? []), "with_child"], words: [...(life?.words ?? []), "with child"] };
  },
  purseOf: (id, home) => folkPurse(world.realm, id, site(), home),
}) satisfies Partial<ViewHost>;

const viewHost: ViewHost = {
  snapshot,
  act: (body, emit) => (replayEntries ? Promise.resolve(emit({ t: "error", text: OBSERVER })) : runAct(body, emit)),
  move: (dx, dy) => (replayEntries ? Promise.resolve({ ok: false, log: [], reason: OBSERVER, events: [], state: snapshot() }) : runMove(dx, dy)),
  tick: () => (replayEntries ? Promise.resolve(null) : runTick()),
  newGame: (opts) => (replayEntries ? Promise.reject(new Error(OBSERVER)) : runNew(opts)),
  startChoices,
  crowd: crowdHere,
  land: () => (world.realm ? landOf(world.realm) : null),
  roadData: () => (world.realm ? roadDataOf(world.realm) : null),

  ...placeView(() => town.site()),
  marks: () => (world.realm && !town.road.onRoad() && world.player.area === undefined ? marksToDraw(world.realm, town.store ?? null, town.site(), world.day, here()) : []),
  outdoors: () => {
    const realm = world.realm;
    const road = world.player.road;
    const placed = realm && !road ? town.placedHere() : null;
    if (!realm || !config.openLand || (!road && !placed)) return null;
    const land = landOf(realm);
    const off = placed ? { x: placed.x0, y: placed.y0 } : { x: 0, y: 0 };
    const p = road ?? world.position!;
    const at = { x: p.x + off.x, y: p.y + off.y };
    placeNear(realm, land, at, 80, false);
    const room = placed && world.player.inside?.site === placed.id ? roomOf(placed) : null;
    // Indoors the room's own tiles are what the snapshot counts in (N118).
    if (room) return { land, off: { x: room.x0, y: room.y0 }, at: { x: room.x0 + world.player.inside!.x, y: room.y0 + world.player.inside!.y }, here: placed, room };
    return { land, off, at, here: placed };
  },
  seen: (id) => {
    const realm = world.realm;
    const [site, area] = id.split(":") as [string, AreaId?];
    if (realm && area) return localitySeen(site, area);
    const s = realm?.settlements[site];
    if (!realm || !s?.mapFrozen) return null;
    const m = siteMap(s, "village", realm);
    const c = town.crowdSeen(site, m);
    const day = withCast(site, () => m, c.sim, c.day);
    return {
      map: { id: m.id, name: m.name, w: m.w, h: m.h, tiles: m.tiles, buildings: m.buildings, talkRange: TALK_RANGE, exits: [], zones: m.zones },
      crowd: c.sim,
      day,
      ...aboutSeen(site, m, c.sim, day),
      host: { ...placeView(() => site), stage: () => stageOf(site, m), dressing: (now) => dressingOf(realm, site, m, now), paved: () => pavedOf(realm, site, m), marks: () => marksToDraw(realm, town.store ?? null, site, world.day, m) },
    };
  },
  pavedLand: (x, y) => {
    const p = world.realm ? placedAt(landOf(world.realm), x, y) : undefined;
    return !!p && p.area === "village" && pavedOf(world.realm!, p.site, p.map).has((y - p.y0) * p.map.w + x - p.x0);
  },
  covered: (x, y) => config.openLand && !!world.realm && !!placedAt(landOf(world.realm), x, y),
  wayOut: (to) => {
    const placed = town.placedHere();
    if (!placed || !world.realm || currentFight() || isHeld(world.player)) return null;
    // Asked without leaving: the same checks as setting out, with nobody moved.
    let dest: string | undefined;
    if (!town.road.setDestination(to, (id) => ((dest = id), [])).ok) return null;
    const way = wayToward(placed, landOf(world.realm).footprints.get(placed.site)!, dest);
    return way ? { x: way.at.x - placed.x0, y: way.at.y - placed.y0 } : null;
  },
  fieldStages: (x0, y0, w, h, crops) => (world.realm && town.store ? fieldStagesIn(world.realm, town.store, x0, y0, w, h, world.day, crops) : new Map()),
  country: (at) => (world.realm ? floraCountry(world.realm, at) : null),
  commuters: (radius, from) => {
    const minute = minuteOfDay();
    // Whoever is called to a part in a scene in their town (view/cast.ts) is drawn there.
    const staged = (site: string, id: string) => castMemo.get(site)?.cast.some((k) => k.id === id && k.from <= minute && minute < k.to) ?? false;
    return commutersNear(town, radius, from)
      .filter((c) => !staged(c.from, c.person))
      .map((c) => ({ id: c.person, x: c.x, y: c.y, name: c.name, role: c.job, kind: "work", purpose: commuteWords(c), from: world.realm?.settlements[c.from]?.name ?? c.from, to: c.to, journey: "", gender: c.gender, cls: c.cls, ...(c.hold ? { hold: c.hold } : {}), ...(c.facing ? { facing: c.facing } : {}), ...(c.job === "carter" ? { cart: "cart" } : {}) }));
  },
  journeysNear: (radius, from) => {
    const realm = world.realm;
    const road = from ?? world.player.road;
    if (!realm || !road) return [];
    return partiesNear(town, radius + 10, from);
  },
  heldSpot: (id) => heldSpot(world.player.road, id),
  stage: () => (world.realm && !town.road.onRoad() && town.area() === "village" ? stageOf(town.site(), here()) : null),
  paved: () => (world.realm && !town.road.onRoad() && town.area() === "village" ? pavedOf(world.realm, town.site(), here()) : null),
  dressing: (now) => (world.realm && !town.road.onRoad() && town.area() === "village" ? dressingOf(world.realm, town.site(), here(), now) : null),
  roadQuality: (x, y) => (world.realm ? roadQualityAt(world.realm, x, y) : null),
  speciesOf: (id) => {
    const site = parseTownsfolkId(id)?.site;
    return (site && world.realm?.settlements[site]?.species) || null;
  },
  // N95: the strongest felt feeling, for its mark over the head: a talker's lasting emotions, or a townsperson's row.
  feelingOf: (id) => {
    const a = agents[id];
    if (a) {
      const e = strongestEmotion(a.state);
      const d = e ? emotionDef(e.kind) : undefined;
      return d ? { kind: d.id, colour: d.colour } : null;
    }
    const row = town.store?.people.get(id);
    const f = row ? feelingsOfRow(row, world.day)[0] : undefined;
    const d = f && f.now >= ROW_FELT() ? emotionDef(f.k) : undefined;
    return d ? { kind: d.id, colour: d.colour } : null;
  },
  mindOf: (id, name, hour) => folkMind(world.realm, id, name, hour),
  mageAt: (id) => {
    const figure = world.realm ? peekMagic(world.realm)?.mages[id] : undefined;
    if (figure) return figure.role !== "rogue";
    const row = town.store?.people.get(id);
    const g = row ? giftOf(row) : null;
    return !!g?.role && g.role !== "rogue" && !g.hidden;
  },
  schoolAt: (id) => {
    const row = town.store?.people.get(id);
    const known = (world.realm ? peekMagic(world.realm)?.mages[id]?.schools : undefined) ?? (row ? giftOf(row)?.schools : undefined) ?? {};
    const best = Object.entries(known).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0];
    return best ? { school: best[0], power: Math.max(1, Math.min(3, Math.round(best[1]))) } : null;
  },
  ownArms: () => {
    const realm = world.realm;
    const magic = (key: string) => {
      const e = realm ? enchantmentOf(realm, key) : undefined;
      return e ? { school: e.school, power: e.power } : {};
    };
    // The best piece each person holds, by its tier; read when first asked for.
    let best: Map<string, NotableRow> | undefined;
    const bestOf = (id: string): NotableRow | undefined => {
      if (!best) {
        best = new Map();
        for (const r of town.store?.notables.list((x) => !!x.holder && !!weaponFor(x.base)) ?? []) {
          const had = best.get(r.holder!);
          if (!had || ITEM_TIERS.indexOf(r.tier as ItemTier) > ITEM_TIERS.indexOf(had.tier as ItemTier)) best.set(r.holder!, r);
        }
      }
      return best.get(id);
    };
    // A stolen piece is not named: seeing it does not tell a stranger whose it was (notable.ts `recognise`).
    const named = (r: NotableRow | undefined) => (r && !historyOf(r).some((e) => e.kind === "stolen") ? r.name : null);
    return (id) => {
      const key = id === "player" ? world.player.equipment?.weapon : agents[id]?.state.equipment.weapon;
      if (key) {
        const n = notableIdOf(key);
        return { item: key, name: n ? named(town.store?.notables.get(n)) : null, ...magic(key) };
      }
      const r = bestOf(id);
      return r ? { item: keyOf(r), name: named(r), ...magic(r.id) } : null;
    };
  },
  placeName: (id) => world.realm?.settlements[id]?.name ?? id,
  realm: () => {
    if (!world.realm) return null;
    const v = realmView(world.realm, { here: town.site(), heard: (id) => town.siteHere().newsSeen.includes(id), sworn: store.people.swornByFaction() });
    // The player's map shows only what they know of (N65); KNOWN_MAP=off shows the whole realm.
    return config.society.knownMap ? knownRealmView(v, world.player) : v;
  },
  jumps: () => (config.jump && world.realm ? jumpsOf(world.realm) : null),
  chart: () => {
    const realm = world.realm;
    if (!realm) return null;
    const placed = world.player.road ? null : town.placedHere();
    const f = landOf(realm).footprints.get(town.site());
    const pos = world.position;
    const at = world.player.road ?? (placed && pos && !world.player.inside ? { x: placed.x0 + pos.x, y: placed.y0 + pos.y } : placed ? { x: (placed.x0 + placed.x1) >> 1, y: (placed.y0 + placed.y1) >> 1 } : f ? { x: (f.x0 + f.x1) >> 1, y: (f.y0 + f.y1) >> 1 } : null);
    return at ? chartOf(realm, world.player, { x: Math.round(at.x), y: Math.round(at.y) }, world.day, world.hour) : null;
  },
  quoteTraining: (id, skillName, hours) => {
    const skill = parseSkill(skillName);
    if (!personas[id] || !skill) return { ok: false, message: "Unknown NPC or skill.", hours: 0, money: world.player.money };
    const quote = quoteTraining(personas[id]!, agents[id]!.state, world, skill, Math.max(1, Math.min(MAX_SESSION_HOURS(), hours || DEFAULT_SESSION_HOURS)));
    return { ok: quote.ok, message: quote.message, hours: quote.hours, money: world.player.money };
  },
  quoteCoach: (to) => {
    const q = town.road.coachQuote(to);
    return { ok: q.ok, message: q.message, price: q.price ?? 0 };
  },
  checkLlm,
  paused: () => adminPaused,
  busy: () => queue.busy || queue.length > 0,
  timeFlowSeconds: config.timeFlowSeconds,
  saveFile: config.saveFile,
  worldHash: () => createHash("sha1").update(JSON.stringify(world)).digest("hex"),
  onNews: (fn) => void newsListeners.push(fn),
};

function readBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 20_000) reject(new Error("Body too large."));
    });
    req.on("end", () => {
      try {
        resolve(raw ? (JSON.parse(raw) as Record<string, unknown>) : {});
      } catch {
        reject(new Error("Invalid JSON."));
      }
    });
  });
}

function json(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".json": "application/json",
  ".wav": "audio/wav",
  ".woff2": "font/woff2",
  ".map": "application/json",
  ".ico": "image/x-icon",
};

function serveStatic(url: string, res: ServerResponse): void {
  const path = url === "/" ? "/index.html" : decodeURIComponent(url);
  const file = normalize(join(WEB_DIR, path));
  if (!existsSync(join(WEB_DIR, "index.html"))) {
    res.writeHead(503, { "content-type": "text/plain; charset=utf-8" }).end("The browser game isn't built yet. Run `npm run web` (builds it, then starts the server) or `npm run dev`.");
    return;
  }
  if (!file.startsWith(WEB_DIR) || !existsSync(file) || !statSync(file).isFile()) {
    res.writeHead(404).end("Not found");
    return;
  }
  res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream", "cache-control": "no-store" });
  res.end(readFileSync(file));
}

const server = createServer(async (req, res) => {
  const url = (req.url ?? "/").split("?")[0]!;
  try {
    // The game as a whole, read-only: for tests and debugging (the view socket is how a client plays, G5).
    if (req.method === "GET" && url === "/api/state") return json(res, 200, snapshot());
    // N24: the player's feed, only what they know: ?scope=here|kingdom|everywhere (default everywhere), &minor=1 to drop the floor.
    if (req.method === "GET" && url === "/api/feed") {
      const q = new URL(req.url ?? "/", "http://x").searchParams;
      const scope = (FEED_SCOPES as readonly string[]).includes(q.get("scope") ?? "") ? (q.get("scope") as FeedScope) : "everywhere";
      const follow = Object.values(world.player.follows ?? {}).map((f) => f.name);
      return json(res, 200, { scope, items: world.realm ? playerFeed(world.realm, world.player, town.site(), scope, { follow, minor: q.get("minor") === "1" }) : [] });
    }

    // The admin page and its data (N17): this machine only; nothing under /api/admin changes the game except the clock.
    if (req.method === "GET" && (url === "/admin" || url === "/admin/" || url === "/admin.html")) return adminAllowed(req) ? serveStatic("/admin.html", res) : void refuseAdmin(res);
    if (await handleAdmin(req, res, adminCtx)) return;

    // NPC voices (T14), beside the socket: audio is a blob, not a message (G5 decision 10).
    if (req.method === "GET" && url === "/api/voice") return json(res, 200, voice.info);
    if (req.method === "POST" && url === "/api/speak") {
      // Speech runs beside the action queue: Piper is its own process, and a line already said can't change the game.
      const body = await readBody(req);
      const persona = personas[String(body.npc ?? "")];
      const text = speakable(String(body.text ?? "")).slice(0, MAX_SPEAK_CHARS);
      if (!voice.tts) return json(res, 404, { error: voice.info.note });
      if (!persona || !text) return json(res, 400, { error: "Unknown NPC or nothing to say." });
      const audio = await voice.tts.synthesize(text, persona.voice ?? DEFAULT_VOICE);
      res.writeHead(200, { "content-type": "audio/wav", "content-length": audio.length, "cache-control": "no-store" });
      return void res.end(audio);
    }

    if (req.method === "GET") return serveStatic(url, res);
    res.writeHead(405).end();
  } catch (err) {
    if (!res.headersSent) json(res, 500, { error: (err as Error).message });
    else res.end();
  }
});

// One writer at a time: the save file and the database go together (N18).
acquireSaveLock(config.saveFile);
try {
  startGame(process.argv.includes("--new") && !replayEntries, startArg() ? { start: startArg()! } : {});
} catch (err) {
  if (!(err instanceof SaveMismatchError)) throw err;
  console.error(err.message);
  process.exit(1);
}
attachViews(server, viewHost);
server.listen(PORT, "127.0.0.1", () => {
  console.log(`The game is open at http://localhost:${PORT}`);
});
if (replayEntries) {
  console.log(`Replaying ${replayEntries.length} journal entries as an observer.`);
  void playJournal(replayEntries);
}
console.log(`Voices: ${voice.info.note}`);
console.log(`Loading ${providerLabel()}...`);
await checkLlm();
console.log(llmReady ? "Model ready." : `Warning: ${llmError}\nThe map works, but NPCs can't talk until the model can be reached.`);
