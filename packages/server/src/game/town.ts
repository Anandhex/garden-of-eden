import { crowdMapOf } from "./road/leaving.js";
import { withYards } from "./town/dressing.js";
import { lifeMemoryLine } from "./people/memories.js";
import { addMadeCreatures } from "./invent/creatures.js";
import { collectLetters, letterText, lettersOf, writeLetter } from "./follow/letters.js";
import { heardCallback, offerCallback, tellCallbacks } from "./stories/callbacks.js";
import { learnAt } from "./realm/feed.js";
import { overhear } from "./follow/follow.js";
import { drawFromLand, fisherHaul, herbalistHaul } from "./nature/wild.js";
import { GROUP_OF_SPECIES } from "./ecology/step.js";
import { config } from "../config.js";
import { record, timed } from "../metrics/timing.js";
import { BudgetedProvider, ModelLedger } from "../llm/budgeted.js";
import type { LLMProvider } from "../llm/provider.js";
import { NpcAgent } from "../npc/NpcAgent.js";
import type { NpcPersona, WorldSnapshot } from "../npc/types.js";
import { BackgroundWork, type BackgroundJob } from "../director/background.js";
import type { InputJournal, ModelReply } from "./share/inputs.js";
import { runChronicle } from "../director/chronicle.js";
import { runRegionChronicles } from "../director/regionChronicle.js";
import { lawsTouching } from "./realm/laws.js";
import { flavorBoard } from "../director/flavor.js";
import { needsPlan, planDay } from "../director/planning.js";
import { summariseConversation } from "../director/summary.js";
import { absoluteHour, advanceMinutes } from "./clock.js";
import { type Creature, type CreatureTemplate, isNotable, passCreatureTime } from "./creatures.js";
import { reportCrimes, isGuard } from "./crime.js";
import { type Rng, streamFor } from "./dice.js";
import type { Building } from "../web/map.js";
import { knowsEvent, onEvent } from "./events.js";
import type { WorldStore } from "./db.js";
import { absorbWitnessed } from "./gossip.js";
import { checkEscorts, recordCreatureDefeat } from "./quests.js";
import type { SavedWorld } from "./save.js";
import { allSpawnRules, ambushers, applySpawnRules, denKey, type SpawnRule } from "./spawning.js";
import { rulesFor } from "./realm/spawnrules.js";
import { deathRipple } from "./succession.js";
import { passVillageNights } from "./underworld.js";
import { passVillage, type VillageMember } from "./village.js";
import { choicesOf, chooseHour } from "./choice/talker.js";
import { explainChoice } from "./choice/words.js";
import { wordsOf } from "./live/words.js";
import { feelings } from "./chatter/rel.js";
import { lookAbout } from "./road/chart.js";
import { BESIDE, callCast, callLines } from "./live/callers.js";
import { lookOf, noticeCast, noticeLines, noticeTick } from "./live/notice.js";
import { liveCast } from "./live/stage.js";
import { alarmOf, warCast } from "./live/battle.js";
import { liveDue, liveTick, settleLive, type LiveEyes } from "./live/tick.js";
import { heldToday, liveState, peekLive, type LiveBattle } from "./live/model.js";
import { armiesAtField } from "./war/march.js";
import { intentsOn } from "./choice/intents.js";
import { protectedSet } from "./choice/protect.js";
import { companionsStrike, endangered, type Foe } from "./party.js";
import { statsOf, npcSkills } from "../npc/state.js";
import { livingLine } from "../npc/living.js";
import { streetTalk } from "./chatter/street.js";
import { skillLevel } from "../npc/skills.js";
import { creatureStats } from "./creatures.js";
import { registerNpcGenders, registerNpcNames } from "../world/names.js";
import { createNpcState } from "../npc/state.js";
import { familyNight, familyOf, type Kin } from "./family.js";
import { loadTemplates, writeChildWords, type NpcTemplate, type Where } from "../npc/templates.js";
import { setAsker, type AreaId, currentPlan, type PlaceId } from "./schedule.js";
import type { DirectorLogEntry } from "../director/validator.js";
import { addLore, learnLore, useWorldLore, worldLore, type Certainty } from "../npc/knowledge.js";
import { bindActiveSite, creaturesOf, siteIdOf, siteState, type SiteState } from "./site.js";
import { registerTalker, talkerIdsAt, talkerSite } from "./talkers.js";
import { steer } from "./steer.js";
import { masterDay, type MasterHost, type MasterResult } from "./master.js";
import { careerRole, talkerAmbition } from "./ambition/words.js";
import { rowOfTalker, talkerStanding } from "./office/words.js";
import { rankOf } from "./ambition/careers.js";

/** How near a place's edge the player comes before its notables and animals are about (N106): farther than any screen shows. */
const NEAR_PLACE = 60;
/** How near its edge what goes on in a place is seen from outside (N119). */
const IN_SIGHT = 30;

/** What of a place's lives the player sees happen where they are: births, deaths, weddings, and the turns of careers (N40). */
const LIFE_NEWS = new Set(["birth", "death", "marriage", "opened-shop", "seat-won", "promoted", "knighted", "freed", "bought-land", "apprenticed", "appointed", "caught-stealing", "made-a-name"]);
import { applyStory, deepen, factsFor, fallbackDepth } from "../npc/depth/index.js";
import { LifeReviews, shockFromEvent, shocksFromStep } from "./reviews.js";
import { writeStory } from "../npc/depth/story.js";
import { checkStory } from "../npc/depth/validate.js";
import { catchUp } from "./catchup.js";
import { areaWords, siteMap, type SiteMap } from "../web/sites.js";
import { advanceRealm } from "./realm/day.js";
import { liveSites } from "./people/live.js";
import { pinnedSites } from "./people/pins.js";
import { ensureLivePeople } from "../store/materialise.js";
import { lifeDay } from "./people/world.js";
import { describeKnown } from "./gossip/describe.js";
import { absorbKnowledge, shareLore } from "./gossip/talkers.js";
import { WATCHED_SHARE } from "./gossip/day.js";
import { spreadSite } from "./gossip/spread.js";
import { causeFromWords, deathWords, parseDeath } from "./people/death.js";
import { killPerson } from "./people/index.js";
import type { SiteStep } from "./people/step.js";
import { nameFaction } from "./realm/director.js";
import { applyArrivals, pruneArrivals } from "./realm/arrivals.js";
import { postNeedQuests } from "./realm/needs.js";
import { syncTalkers } from "./realm/sync.js";
import { tally } from "./realm/log.js";
import { deliverNews, realmNewsId, RETELL_IMPORTANCE, retellNews, shortName } from "./realm/news.js";
import { ensurePlaceLore, type Thing } from "./realm/lore.js";
import { atWar } from "./realm/economy.js";
import { breedCreatures, castCrowd, nameRisers, personaFor, readyToTalk } from "./realm/rise.js";
import { arrive, setOut, type Trip } from "./realm/travel.js";
import { RoadPlay } from "./road/play.js";
import { parseAway, type PersonRow } from "../store/peopleStore.js";
import { journeyOf, pruneJourneys } from "./road/journeys.js";
import { roadDataOf } from "./road/generateRoads.js";
import { visitorsAt, whereNow } from "./road/presence.js";
import { dueLater } from "./road/situations.js";
import { localityOf } from "./road/localities.js";
import { commitTrack, PLACE_REACH, standClear, startRoad, startRoadAt, wayToward } from "./road/walk.js";
import { placeNear, type PlacedMap } from "./road/placed.js";
import { landOf } from "./road/ground.js";
import { figureTalkerId, notablePersona, notablesOf } from "./realm/notables.js";
import { songsToWord, writeSongWords } from "./legends/words.js";
import { homeRoster, parseTownsfolkId, rosterFor, rosterFromStore, townsfolkPersona, townspersonOfRow } from "./realm/townsfolk.js";
import { CHAT_MINUTES, CrowdSim, type ChatterMark, type CrowdCast, type CrowdDay, type CrowdIntent, type LiveLines, type CrowdRoster, type Townsperson } from "@garden-of-eden/shared";
import { applyHour, planHour, type HourPlan } from "./chatter/hours.js";
import { HOSTILE } from "./chatter/types.js";
import { writeChatterLine } from "./chatter/words.js";
import { weatherOn } from "./weather.js";
import { crowdDayAt, townEventsOn } from "./events-calendar.js";
import { beastCreature, settleHaunts, stockHaunts } from "./realm/haunts.js";
import { afterFight } from "./realm/beasts.js";
import { territoriesNow } from "./road/territories.js";
import { payDuty } from "./road/watch.js";
import { captiveDay, isCaptive, maybeTake } from "./law/taken.js";
import { chooseSetback, dieAndReturn, leftForDead, mark, sell, slaveDay } from "./setback/setback.js";
import { borderCheck } from "./magic/player.js";
import { breachCheck } from "./epidemic/quarantine.js";
import { castDay } from "./epidemic/cast.js";
import { dayAmong } from "./culture/day.js";
import { societyArrive, societyPlayerDay } from "./society/player.js";
import { playerEpidemicDay } from "./epidemic/player.js";
import { playerWorldDay } from "./society/playerWorld.js";
import { helpersOf, pickFighters, stillThere } from "./realm/who.js";
import type { Who } from "./spawning.js";
import { killFigure, titled } from "./realm/figures.js";
import { realmNews } from "./realm/log.js";
import type { Figure, RealmNews } from "./realm/types.js";
import { ITEM_TIERS, ITEMS, itemKey } from "./items.js";
import { stockDesigns } from "./arms/talkers.js";
import { beginFirstHour, chooseIncident, firstHourTick, incidentView } from "./firsthour/run.js";
import { writeIncidentLine } from "./firsthour/words.js";
import { leisureOf } from "./leisure/events.js";
import { stageOf } from "./occasions/ground.js";
import { occasionsAt, withOccasions } from "./occasions/day.js";
import { askedOf } from "./occasions/talkers.js";
import { tableHere } from "./table/week.js";
import { fineHere } from "./fine/week.js";
import { tavernHour, tavernLines, tavernNight } from "./leisure/tavern.js";
import { writeBanter } from "./leisure/words.js";
import { mirrorQuest, syncJobs } from "./market/player.js";
import { afterPlayerKill, bardSong, deadFigures, notableSweep, recogniseHere } from "./items/player.js";
import { nemesisDay, survivedPlayer } from "./nemesis/day.js";
import { dayWords, nemesesOf } from "./nemesis/model.js";
import { writeTaunt } from "./nemesis/words.js";
import { bandsAt, creedFacts, setCreed } from "./unrest/bands.js";
import { writeCreed } from "./unrest/words.js";
import { asLiberationLeader } from "./unrest/leader.js";
import { playerUnrestDay } from "./unrest/encounters.js";
import type { AdminSteerRequest, AdminSteerResponse, SituationView } from "@garden-of-eden/shared";

const HEAD = new Set(["ruler", "lord", "mayor", "village head", "elder"]);

/**
 * The town as a whole: everything that happens around conversations, shared by the
 * CLI and the browser game so they follow the same rules. It owns the agents and
 * runs time passing (the village, creatures, night raids, spawns), and after each
 * turn the consequences that reach beyond one NPC: witnesses, crimes, deaths and
 * their ripple, escorts arriving, ambushes. It also feeds the world director (the
 * nightly chronicle) and the low-priority background work (plans, summaries,
 * quest flavour), and the long-term store (game/db.ts) when there is one.
 *
 * No place is special (N25a). Every settlement has the same state (`SiteState`) and the same
 * systems; the player's place runs hour by hour, and any other is caught up when they arrive.
 */
export interface TownOptions {
  /** People to register as talkers of the start town before anything else (tests bring hand-written files; the game passes none). */
  personas?: Record<string, NpcPersona>;
  creatureTemplates: Record<string, CreatureTemplate>;
  world: SavedWorld;
  llm: LLMProvider;
  /** A separate provider for background work, so cancelling it never cuts off a conversation. */
  backgroundLlm?: LLMProvider;
  store?: WorldStore;
  rng?: Rng;
  /** Agents, if the caller made them already (tests). */
  agents?: Record<string, NpcAgent>;
  /** The child template, for children born in play (default: src/data/templates/child.json). */
  childTemplate?: NpcTemplate;
  /**
   * Make a place's notables and the opening quest as it is activated (default true: that is how a world fills with people).
   * False is for tests of one NPC's mechanics, where the town is only the people it was given.
   */
  generate?: boolean;
  /**
   * Have the model write each new talker's story in the background (default: when there is a background model).
   * Code's words stand until it answers, and for any field that fails its checks.
   */
  stories?: boolean;
  /** The input journal (N23): background jobs that finish or are shed are written to it, with the model replies they had. */
  journal?: InputJournal;
  /** A replay (N23): background jobs wait for the journal to say when each finished. */
  replay?: boolean;
}

export class Town {
  /** Every talking person's file, by id: the registry (`world.talkers`) as one object. Grows when someone is born or met. */
  readonly personas: Record<string, NpcPersona>;
  /** Every talker's id. Grows when someone is born or met; callers should read it, not copy it. */
  readonly ids: string[];
  readonly agents: Record<string, NpcAgent>;
  readonly templates: Record<string, CreatureTemplate>;
  readonly world: SavedWorld;
  readonly background: BackgroundWork;
  /** Every model call made for this town, by kind and game day (N19). */
  readonly ledger: ModelLedger;
  readonly store?: WorldStore;
  private readonly llm: LLMProvider;
  private readonly bgLlm: LLMProvider;
  /** A fixed die for tests; without one, every system rolls from its own stream (rngFor). */
  private readonly fixedRng?: Rng;
  private unsubscribe: (() => void) | null = null;
  /** Deaths whose ripple has run (once each; deaths before this session already did theirs). */
  private rippled = new Set<string>();
  /** The chronicle runs one at a time. */
  private chronicling: Promise<unknown> | null = null;
  /** Lines from background work (the chronicle's news) for the player, until taken. */
  private news: string[] = [];
  private readonly childTemplate?: NpcTemplate;
  private readonly agentLlm: LLMProvider;
  private readonly stories: boolean;
  private readonly generate: boolean;
  /** Lives that change (N25b): everyone who talks is reviewed every few days and when something big hits them. */
  readonly reviews: LifeReviews;
  /** The open road (N26): walking between places, travellers, situations, camps. */
  readonly road: RoadPlay = new RoadPlay(this);
  private stopShocks: (() => void) | undefined;

  /**
   * Walking moves the clock a minute at a time; each new hour the place gets an hour of life. (The web server has
   * its own, which also moves the creatures on screen; this one is for callers with no screen.)
   */
  walkMinutes(minutes: number): string[] {
    const before = absoluteHour(this.world);
    advanceMinutes(this.world, minutes);
    const crossed = absoluteHour(this.world) - before;
    if (crossed <= 0) return this.firstHourTick();
    advanceMinutes(this.world, -crossed * 60); // passHours moves the clock itself
    return [...this.passHours(crossed), ...this.firstHourTick()];
  }

  /** What goes on live near the player (N108, game/live/): whatever has come due by this minute. */
  private liveMinute(): string[] {
    const realm = this.world.realm;
    const minute = this.world.hour * 60 + (this.world.minute ?? 0);
    if (!realm || !this.store) return [];
    const ctx = { realm, store: this.store };
    const out = liveDue(realm, this.world.day, minute, this.site()) ? liveTick(ctx, this.world.day, minute, this.eyes()) : [];
    // Whoever is near looks at a player with blood on them, or a blade in their hand (N123).
    const place = !this.world.player.road && !this.world.player.inside && lookOf(this.world) && heldToday(realm, this.site(), this.world.day) ? peekLive(realm)?.places[this.site()] : undefined;
    if (place && (place.notices?.next ?? 0) <= minute) {
      const eyes = this.eyes();
      if (eyes) out.push(...noticeTick(ctx, eyes, place, minute));
    }
    return out;
  }

  /** The place the player can see things happen in, and where they stand on its map. */
  private eyes(): LiveEyes | null {
    const p = this.world.player;
    const at = this.world.position;
    const home = this.site();
    if (p.road) {
      const held = Object.entries(p.road.held ?? {}).filter(([, h]) => !h.freed && Math.hypot(h.x - p.road!.x, h.y - p.road!.y) <= BESIDE);
      const seen = this.placeInSight() ?? { site: home, sim: null, today: this.plainDay() };
      return { ...seen, world: this.world, home, beside: { on: "road", ids: held.map(([id]) => id).sort() } };
    }
    const sim = this.crowdSim();
    const today = this.plainDay();
    if (p.inside && sim) {
      const { building } = p.inside;
      const there = sim.all(this.world.day, this.world.hour * 60 + (this.world.minute ?? 0), today);
      const ids = p.inside.trespass ? [] : sim.roster.people.filter((_, i) => there[i]!.inside === building && !/asleep|in bed|in labour/.test(there[i]!.doing)).map((x) => x.id);
      return { site: home, sim, today, world: this.world, home, beside: { on: "inside", ids: ids.slice(0, 40), building } };
    }
    return { site: home, sim, today, world: this.world, ...(sim && at ? { at } : {}) };
  }

  /** From the open land, the settlement whose edge the player is near enough to see over (N119): what goes on there is staged for them. */
  private placeInSight(): Pick<LiveEyes, "site" | "sim" | "today" | "at"> | null {
    const realm = this.world.realm;
    const at = this.world.player.road;
    if (!this.openLand || !realm || !at) return null;
    const off = (p: PlacedMap) => Math.max(p.x0 - at.x, at.x - p.x1, p.y0 - at.y, at.y - p.y1);
    const p = [...landOf(realm).placed.values()].filter((x) => x.area === "village" && off(x) <= IN_SIGHT).sort((a, b) => off(a) - off(b) || (a.id < b.id ? -1 : 1))[0];
    if (!p) return null;
    const sim = this.crowdSeen(p.site, p.map).sim;
    return sim ? { site: p.site, sim, today: crowdDayAt(this.world, p.site), at: { x: at.x - p.x0, y: at.y - p.y0 } } : null;
  }

  /** The first hour (N39): does the opening incident break now (the player at its stage, or minute five)? Lines to show. Also, each minute, whether anyone about recognises what the player carries (N43). */
  firstHourTick(): string[] {
    const out = [...this.liveMinute(), ...firstHourTick(this.world)];
    if (this.store && this.world.realm) {
      notableSweep(this);
      out.push(...recogniseHere(this));
    }
    return out;
  }

  /** The opening incident waiting for the player's choice, or null. */
  incident(): SituationView | null {
    return incidentView(this.world);
  }

  /** The player's choice in the opening incident: effects on the normal systems, and lines to show. */
  chooseIncident(choice: string): { ok: boolean; lines: string[] } {
    return chooseIncident(this, choice);
  }

  /**
   * The dice for one system (N18). A fixed die (tests) wins. Otherwise each system rolls from its
   * own stream of the world's seed, so a new roll in one never changes another's: `keys` pin the
   * stream (a day); with none, a counter per system in the save keeps repeated calls apart.
   */
  rngFor(system: string, ...keys: Array<string | number>): Rng {
    if (this.fixedRng) return this.fixedRng;
    if (keys.length > 0) return streamFor(this.world.seed, system, ...keys);
    const rolls = (this.world.rolls ??= {});
    rolls[system] = (rolls[system] ?? 0) + 1;
    return streamFor(this.world.seed, system, "n", rolls[system]!);
  }

  /**
   * The dice a talker rolls in conversation (checks, haggling, a blow in a fight they start): from the world's seed, a roll at a time,
   * so a replay (N23) rolls the same. A test's fixed dice win.
   */
  talkRng(): Rng {
    return () => (this.fixedRng ?? this.rngFor("talk"))();
  }

  /** The dice for something the player did (a fight round, a sneak, a craft): the same inputs on the same world roll the same. */
  actionRng(): Rng {
    return this.rngFor("action");
  }

  /** News from background work since last asked. */
  takeNews(): string[] {
    const out = this.news;
    this.news = [];
    return out;
  }

  constructor(o: TownOptions) {
    const world = o.world;
    this.generate = o.generate !== false;
    this.stories = o.stories ?? o.backgroundLlm !== undefined;
    // A saved world forwards "today in town" to the player's place; one built by hand gets the same.
    if (!Object.getOwnPropertyDescriptor(world, "recentEvents")?.get) bindActiveSite(world);
    // Hand-written files brought by the caller are the start town's people, once.
    for (const p of Object.values(o.personas ?? {})) if (!world.talkers?.[p.id]) registerTalker(world, p, world.startSite ?? siteIdOf(world));
    // Everyone who talks: one registry, whoever made them.
    this.personas = o.personas ?? {};
    for (const [id, t] of Object.entries(world.talkers ?? {})) this.personas[id] = t.persona;
    for (const id of Object.keys(this.personas)) if (!world.talkers?.[id]) delete this.personas[id];
    this.ids = Object.keys(this.personas);
    // Every model call goes through the budget (N19): one ledger, counted by kind and game day.
    this.ledger = new ModelLedger(() => world.day, o.store ? (c) => o.store!.logModelCall(c) : undefined);
    const llm = new BudgetedProvider(o.llm, this.ledger);
    this.agentLlm = llm;
    try {
      this.childTemplate = o.childTemplate ?? loadTemplates().child;
    } catch {
      this.childTemplate = undefined;
    }
    this.templates = o.creatureTemplates;
    this.world = world;
    this.llm = llm;
    this.bgLlm = o.backgroundLlm ? new BudgetedProvider(o.backgroundLlm, this.ledger) : llm;
    this.store = o.store;
    if (o.store) o.store.marks.corner = (site) => this.world.realm?.settlements[site]?.mapGrown;
    if (o.rng) this.fixedRng = o.rng;
    const journal = o.journal;
    this.background = new BackgroundWork(() => this.bgLlm.abort?.(), {
      avgMs: (k) => this.ledger.avgMs(k),
      onDrop: (j) => {
        this.ledger.recordDropped(j.kind);
        journal?.record("bg-drop", { key: j.key });
      },
      ...(journal ? { onDone: (j: BackgroundJob, replies: ModelReply[]) => journal.record("bg", { key: j.key, replies }) } : {}),
      held: o.replay ?? false,
    });
    registerNpcNames(Object.fromEntries(this.ids.map((id) => [id, this.personas[id]!.name])));
    registerNpcGenders(Object.fromEntries(this.ids.map((id) => [id, this.personas[id]!.voice?.gender])));
    this.agents = o.agents ?? {};
    for (const id of this.ids) this.agents[id] ??= new NpcAgent(this.personas[id]!, llm, this.talkRng(), world.npcStates[id]);
    this.reviews = new LifeReviews({
      world,
      store: o.store,
      personas: this.personas,
      agents: this.agents as never,
      background: this.background,
      bgLlm: this.bgLlm,
      site: () => this.site(),
      companionIds: () => this.companions().map((a) => a.persona.id),
      replaceNpc: (p) => this.replaceNpc(p),
      modelOn: () => config.review.model && config.director,
    });
    if (config.review.enabled) {
      const kingdomOf = (site: string) => world.realm?.settlements[site]?.kingdom ?? null;
      this.stopShocks = onEvent((e) => {
        // The listeners are global: only this world's own events (the one just recorded) count.
        if (world.events?.at(-1) !== e) return;
        const shock = shockFromEvent(e, kingdomOf);
        if (shock) this.reviews.shock(shock);
      });
    }
    for (const id of this.ids) {
      if (this.agents[id]!.isDead) this.rippled.add(id);
      if (world.deaths[id] && this.agents[id]!.state.outcome !== "dead") this.agents[id]!.state.outcome = "dead";
    }
    this.setUpRealm();
    if (o.store) {
      const store = o.store;
      this.unsubscribe = onEvent((e) => (world.events?.at(-1) === e ? store.archiveEvent(e) : undefined));
      for (const e of world.events ?? []) store.archiveEvent(e);
      // Everyone recalls by meaning.
      for (const id of this.ids) this.hookRecall(id);
    }
    // Where people eat in the place the player is in is settled before they look about (N127).
    if (world.realm && this.store) {
      tableHere(world.realm, this.store, this.site(), world.day);
      fineHere(world.realm, this.store, this.site(), world.day);
    }
  }

  private hookRecall(id: string): void {
    const store = this.store;
    if (store) this.agents[id]!.recall = async (line) => (await store.recall(id, line, 2)).map((r) => `on day ${r.day}, ${r.text}.`);
    // Where one of the player's choices led, if they know both ends (N21).
    if (store && config.stories) this.agents[id]!.callback = () => this.callbackFor(id);
    // Their post, their guild's standing and their name (N69).
    // N74: and the laws that touch them.
    this.agents[id]!.standing = () => {
      const realm = this.world.realm ?? null;
      // N80: and what they remember of their own life (their memory book).
      const row = store ? rowOfTalker(realm, store, id) : null;
      const lines = [talkerStanding(realm, store ?? undefined, id), realm ? lawsTouching(realm, row, this.world.day) : null, store ? lifeMemoryLine(store, row?.id ?? id, this.world.day) : null].filter(Boolean);
      return lines.length ? lines.join(" ") : null;
    };
    // What is going on in their life and their place (N93-N105), a little of it each turn.
    if (store) this.agents[id]!.living = (line, busy) => livingLine(this.world.realm, store, rowOfTalker(this.world.realm, store, id), this.world.day, line, busy);
    // What they want from their life (N40): their row's ambition, or one kept under their persona id.
    if (store && config.ambitions) {
      this.agents[id]!.ambition = () => {
        const agent = this.agents[id];
        if (!agent) return null;
        return talkerAmbition(this.world.realm ?? null, store, agent.persona, talkerSite(this.world, id) ?? this.site(), this.world.day);
      };
    }
  }

  /** Someone's name: a talker, a townsperson's row, a figure. */
  private nameOf(id: string): string {
    return this.personas[id]?.name ?? this.store?.people.get(id)?.name ?? this.world.realm?.figures[id]?.name ?? "someone";
  }

  /**
   * What talker `id` could tell the player of where one of their choices led (N21): only a callback whose both ends this talker knows
   * themselves (they saw it or were told: the event's own record, or their row's knowledge), never what only the player knows.
   */
  private callbackFor(id: string): { line: string; heard: (reply: string) => void } | null {
    const store = this.store;
    const realm = this.world.realm;
    if (!store || !realm) return null;
    const day = this.world.day;
    const knows = (eventId: string) => {
      const e = store.eventById(eventId);
      if (!e) return false;
      return e.actor === id || e.target === id || knowsEvent(e, id) || store.knowledge.has(id, `e:${eventId}`);
    };
    const nameOf = (x: string) => this.nameOf(x);
    const offer = offerCallback(store, knows, day, nameOf, (s) => realm.settlements[s]?.name);
    if (!offer) return null;
    return { line: offer.line, heard: (reply) => void heardCallback(realm, store, this.world.player, offer, reply, { id, name: this.nameOf(id) }, this.world.day, nameOf) };
  }

  /**
   * Talkers from the crowd rise through the same ladder as everyone (N40): when their row's rank in their trade moves, their file's role
   * says so ("a journeyman smith of Harton" becomes "a master smith of Harton"), and they are told it in their system prompt from then on.
   */
  private syncCareerRoles(): void {
    const store = this.store;
    const realm = this.world.realm;
    if (!store || !realm || !config.ambitions) return;
    for (const id of [...this.ids].sort()) {
      const agent = this.agents[id];
      const row = store.people.get(id);
      if (!agent || agent.isDead || !row || row.death !== null) continue;
      const place = realm.settlements[row.site]?.name;
      if (!place || !/^an? [a-z' -]+ of /.test(agent.persona.role)) continue;
      const role = careerRole(row, rankOf(row, store.careers.openJobs(id)), place);
      if (role && role !== agent.persona.role) this.replaceNpc({ ...agent.persona, role });
    }
  }

  /** A new talker joins the registry and the town: a file, an agent, a state, a name. */
  private enrol(persona: NpcPersona, site: string, day = this.world.day): NpcAgent {
    const isNew = !this.world.talkers?.[persona.id];
    let writeIt = false;
    // A new talker gets their depth at once from code (N25a step 5): secrets, fears, loves, dilemmas and arcs from their real history.
    if (isNew && this.generate) {
      registerTalker(this.world, persona, site);
      const { persona: deep, sheet } = deepen({ realm: this.world.realm ?? null, people: this.store?.people ?? null, events: this.world.events ?? [], day, talkers: this.world.talkers ?? {} }, persona, this.world.seed);
      persona = deep;
      writeIt = this.stories && config.director;
      // Kin who already talk feel for them too.
      for (const r of sheet.family) {
        const kin = r.id ? this.agents[r.id] : undefined;
        const axes = persona.relationships?.[r.id ?? ""];
        if (kin && axes) kin.state.npcRelations[persona.id] ??= { trust: 0, fear: 0, respect: 0, affection: 0, ...axes };
      }
    }
    registerTalker(this.world, persona, site);
    this.personas[persona.id] = persona;
    if (!this.ids.includes(persona.id)) this.ids.push(persona.id);
    const state = this.world.npcStates[persona.id] ?? createNpcState(persona, {}, day);
    this.world.npcStates[persona.id] = state;
    this.agents[persona.id] = new NpcAgent(persona, this.agentLlm, this.talkRng(), state);
    registerNpcNames({ [persona.id]: persona.name });
    registerNpcGenders({ [persona.id]: persona.voice?.gender });
    this.hookRecall(persona.id);
    if (writeIt) {
      this.storyTries.set(persona.id, 1);
      this.queueStory(persona.id);
    }
    return this.agents[persona.id]!;
  }

  /** Stories asked for more than once this session, so one the model never gives isn't asked for for ever. */
  private storyTries = new Map<string, number>();

  /**
   * A story that was shed from a long queue (a new town's notables are many, and the model takes about a minute each) is asked for
   * again, a few a day, the player's place first. Code's words stand meanwhile.
   */
  private queueMissingStories(max = 3): void {
    if (!this.stories || !config.director) return;
    const here = this.site();
    const missing = Object.entries(this.world.talkers ?? {})
      .filter(([id, t]) => !t.written && this.agents[id] && !this.agents[id]!.isDead && (this.storyTries.get(id) ?? 0) < 3)
      .sort((a, b) => Number(b[1].site === here) - Number(a[1].site === here) || a[0].localeCompare(b[0]))
      .slice(0, max);
    for (const [id] of missing) {
      this.storyTries.set(id, (this.storyTries.get(id) ?? 0) + 1);
      this.queueStory(id);
    }
  }

  /** In the background: the model writes a new talker's story and depth from their facts; code checks it field by field (npc/depth). */
  private queueStory(id: string): void {
    this.background.add({
      key: `persona-story:${id}`,
      kind: "persona-story",
      run: async () => {
        const p = this.personas[id];
        const agent = this.agents[id];
        if (!p || !agent || agent.isDead || this.world.talkers?.[id]?.written) return;
        const ctx = { realm: this.world.realm ?? null, people: this.store?.people ?? null, events: this.world.events ?? [], day: this.world.day, talkers: this.world.talkers ?? {} };
        const sheet = factsFor(ctx, p);
        const story = await writeStory(this.bgLlm, sheet, p);
        // The talker may have gone, or been written, while the model thought.
        if (!story || !this.personas[id] || this.world.talkers?.[id]?.written) return;
        const rng = streamFor(this.world.seed, "depth-story", id);
        const { depth, accepted, rejected } = checkStory(story, sheet, p, fallbackDepth(sheet, p, this.world.day, rng), this.world.day, rng);
        const next = applyStory(this.personas[id]!, depth, accepted, agent.state);
        this.replaceNpc(next);
        const t = this.world.talkers?.[id];
        if (t) t.written = { day: this.world.day, fields: accepted, rejected };
      },
    });
  }

  /** A new NPC joins the town (a child is born on `day`): an agent, a state, a name. They belong to the place they were born in (or the player's). */
  addNpc(persona: NpcPersona, day = this.world.day, site = this.world.talkers?.[persona.id]?.site ?? this.site()): NpcAgent {
    return this.enrol(persona, site, day);
  }

  /** An NPC's file changed (a child grew up, the model wrote their story): a new agent on the same state. */
  replaceNpc(persona: NpcPersona): NpcAgent {
    const state = this.agents[persona.id]?.state ?? this.world.npcStates[persona.id];
    registerTalker(this.world, persona, talkerSite(this.world, persona.id) ?? this.site());
    this.personas[persona.id] = persona;
    this.agents[persona.id] = new NpcAgent(persona, this.agentLlm, this.talkRng(), state);
    this.world.npcStates[persona.id] = this.agents[persona.id]!.state;
    this.hookRecall(persona.id);
    return this.agents[persona.id]!;
  }

  /**
   * The family rules for each midnight passed (game/family.ts): courtships, weddings,
   * children on the way, births (new agents) and growing up (new files). Returns lines.
   */
  familyNights(fromDay: number): string[] {
    const log: string[] = [];
    familyOf(this.world);
    this.world.lore ??= [];
    const site = this.site();
    const place = { site, name: this.world.realm?.settlements[site]?.name ?? "the village" };
    for (let d = fromDay + 1; d <= this.world.day; d++) {
      const night = familyNight(this.kin(), { ...this.world, day: d }, this.rngFor("family", d), this.childTemplate, place);
      for (const p of night.born) this.addNpc(p, d, site);
      for (const p of night.changed) {
        this.replaceNpc(p);
        if (p.minor && this.childTemplate && !p.speechStyle.startsWith("A baby")) this.writeChildWords(p.id);
      }
      log.push(...night.log);
    }
    return log;
  }

  /** The cast with who of them is married among the townsfolk they came from: nobody weds twice. */
  private kin(): Kin[] {
    const store = this.store;
    return this.members().map((m) => {
      const spouse = store && rowOfTalker(this.world.realm, store, m.id)?.spouse;
      return spouse && store.people.get(spouse)?.death === null ? { ...m, wed: true } : m;
    });
  }

  // ---- Where the player is (N14, N25a) ----

  /** The realm settlement the player is in. Nothing else is special. */
  site(): string {
    return siteIdOf(this.world);
  }

  /** Where around the settlement the player is (N15): its village, or one of its localities. */
  area(): AreaId {
    return this.world.player.area ?? "village";
  }

  /** The state of the place the player is in (its creatures, spawn rules, news, raid day). */
  siteHere(): SiteState {
    return siteState(this.world, this.site());
  }

  /** The creatures where the player is: the beasts, outlaws and crowd of the place's maps. */
  creaturesHere(): Record<string, Creature> {
    return creaturesOf(this.world, this.site());
  }

  /** Bring the beasts and outlaws of the place the player is at in line with the realm (game/realm/haunts.ts). */
  stockHaunts(): void {
    const realm = this.world.realm;
    if (!realm) return;
    // N95 step 5: kinds of creature the world made since are met too.
    addMadeCreatures(this.templates);
    stockHaunts(realm, this.creaturesHere(), this.site(), this.templates, this.world.day, this.rngFor("haunts", this.site(), this.world.day), (f) => !!f.talks && !!this.personas[f.talks], this.store?.beasts);
  }

  /** After a fight: the dead go back to the realm (a pack one fewer, a bounty share, a named death). Returns lines. */
  settleHaunts(): string[] {
    const realm = this.world.realm;
    if (!realm) return [];
    // Who of the realm fell here (N43): what they carried is the player's to take, and a renowned foe gives the player's weapon a deed.
    const dead = deadFigures(this.creaturesHere());
    // Who was beaten and got away (N44): a meeting remembered, a grudge, and maybe a nemesis in the making.
    if (config.nemesis) for (const c of Object.values(this.creaturesHere())) {
      const t = this.templates[c.template];
      if (c.outcome !== "fled" || c.packId || !t || !(c.figure || c.den === "camp" || c.person) || c.hp >= creatureStats(t, c).maxHp) continue;
      survivedPlayer(this, { ...(c.figure ? { figure: c.figure } : {}), ...(c.person ? { person: c.person } : {}), name: c.name, gang: c.figure ? (realm.figures[c.figure]?.faction ?? null) : null, outcome: "spared", companions: this.companions().length, site: this.site(), day: this.world.day });
    }
    this.settlePeople();
    const lines = settleHaunts(realm, this.creaturesHere(), this.site(), this.world.player, this.world.day, this.store?.beasts, this.templates);
    return [...lines, ...afterPlayerKill(this, dead)];
  }

  /** People on the map as creatures (raiders, ambushers, lookouts) who fell: their rows and figures die too (N26F step 0b). */
  private settlePeople(): void {
    const realm = this.world.realm;
    if (!realm) return;
    for (const c of Object.values(this.creaturesHere())) {
      if (c.outcome !== "dead") continue;
      const byPlayer = !c.deathCause || c.deathCause === this.world.player.name;
      if (c.person && this.store) killPerson(realm, this.store, c.person, { cause: byPlayer ? "murder" : causeFromWords(c.deathCause ?? "killed"), day: this.world.day, hour: this.world.hour, ...(byPlayer ? { killer: "player" } : {}), note: c.deathCause ?? "killed" });
      const f = c.figure ? realm.figures[c.figure] : undefined;
      if (f?.alive && !c.packId) killFigure(realm, f, this.world.day, `killed by ${c.deathCause ?? this.world.player.name}`);
    }
  }

  // ---- The road's creatures (N26F step 2): not saved; who is out is rebuilt from the territories as the player walks. ----

  /** Hostiles and hunted wildlife on the road near the player, by uid. */
  readonly roadCreatures: Record<string, Creature> = {};
  /** Which territory each road creature came out of. */
  readonly roadTerritoryOf = new Map<string, string>();
  /** Road creatures whose death has been taken off the land's stock (N60), so a second settling doesn't count it again. */
  private readonly roadDrawn = new Set<string>();
  /** Territories whose people the player has already been told they see. */
  readonly roadSighted = new Set<string>();
  /** Bands of the wild that have noticed the player and come on (N125), by territory id. */
  readonly roadRoused = new Set<string>();
  /** Road creatures holding back (a gang waiting on its toll). */
  readonly roadHeld = new Set<string>();
  /** The game hour hostiles were last rolled for. */
  roadHourRolled = "";
  /** The road creature the player is fighting (the server sets it). */
  roadEngaged: string | null = null;

  /** The creatures where the player is: the road's, or the place's. */
  creaturesNow(): Record<string, Creature> {
    return this.world.player.road ? this.roadCreatures : this.creaturesHere();
  }

  /** A road creature goes back to the wild (or its body is left behind). */
  dropRoadCreature(uid: string): void {
    delete this.roadCreatures[uid];
    this.roadTerritoryOf.delete(uid);
    this.roadHeld.delete(uid);
    if (this.roadEngaged === uid) this.roadEngaged = null;
  }

  /** After a fight on the road: the dead and the hurt go back to the realm, as on a place's map. */
  settleRoad(): string[] {
    const realm = this.world.realm;
    if (!realm) return [];
    const lines: string[] = [];
    // Wild beasts the player killed (not a pack's: those come off the stock through the pack's log) are taken from the land (N60).
    for (const c of Object.values(this.roadCreatures)) {
      const g = c.outcome === "dead" && !this.roadTerritoryOf.has(c.uid) ? GROUP_OF_SPECIES[c.template] : undefined;
      if (g && !this.roadDrawn.has(c.uid)) {
        this.roadDrawn.add(c.uid);
        drawFromLand(this, g, 1);
      }
    }
    const byNear = new Map<string, Record<string, Creature>>();
    for (const c of Object.values(this.roadCreatures)) {
      const tid = this.roadTerritoryOf.get(c.uid);
      const near = tid ? (territoriesNow(realm).find((t) => t.id === tid)?.near ?? this.site()) : this.site();
      const m = byNear.get(near) ?? {};
      m[c.uid] = c;
      byNear.set(near, m);
    }
    for (const [near, group] of byNear) {
      const ids = Object.keys(group);
      lines.push(...settleHaunts(realm, group, near, this.world.player, this.world.day, this.store?.beasts, this.templates));
      // settleHaunts removes the dead and the fled from its map: they're gone from the road too.
      for (const uid of ids) if (!group[uid]) this.dropRoadCreature(uid);
    }
    return lines;
  }

  /** A pack's beast named by a spawn rule, as a creature from its row. */
  private beastFor(t: CreatureTemplate, w: Who, uid: string): Creature | null {
    const realm = this.world.realm;
    const row = w.beast ? this.store?.beasts.get(w.beast) : null;
    if (!realm || !row || row.died !== null) return null;
    return beastCreature(realm, t, row, uid, this.world.day, this.rngFor("beast", uid));
  }

  /** A beast that beat the player won a fight: it's the same beast tomorrow, and it remembers. */
  beastWon(c: Creature): string[] {
    const realm = this.world.realm;
    if (!realm || !c.beast || !this.store) return [];
    return afterFight(realm, this.store.beasts, c.beast, { hpShare: 1, won: true, survived: true }, this.world.day);
  }

  /** Who comes with a talker to settle a score with the player: themselves, then kin, friends or a gang (N26F step 0b). */
  revengeParty(personaId: string): Who[] {
    const realm = this.world.realm;
    if (!realm || !this.store) return [];
    const persona = this.personas[personaId];
    const fig = Object.values(realm.figures).find((f) => f.talks === personaId);
    const row = this.store.people.get(personaId);
    const lead: Who | null = row && row.death === null ? { name: row.name, person: row.id, ...(row.figure ? { figure: row.figure } : {}) } : fig?.alive ? { name: fig.name, figure: fig.id } : null;
    if (!lead || !persona) return [];
    const helpers = row ? helpersOf(realm, this.store.people, this.store.social, row.id, 2, this.world.day) : [];
    return [lead, ...helpers];
  }

  /** Fighters of a place, as its people, for a raid that came from it. */
  private raidersFrom(from: string, n: number, seed: string, kind: "people" | "beasts" = "people"): Who[] {
    if (!this.store) return [];
    if (kind === "beasts") return this.store.beasts.living(from).filter((b) => b.figure !== this.world.realm?.packs[from]?.alpha).slice(0, n).map((b) => ({ name: b.species, beast: b.id }));
    return pickFighters(this.store.people, from, n, this.world.day, seed);
  }

  /** The place a talker lives in now: their row says (people move and are born), else the registry. */
  homeSiteOf(id: string): string | null {
    return this.store?.people.get(id)?.site ?? talkerSite(this.world, id) ?? parseTownsfolkId(id)?.site ?? null;
  }

  /** The figure a talker stands for. */
  figureOf(id: string): Figure | undefined {
    return Object.values(this.world.realm?.figures ?? {}).find((f) => f.talks === id);
  }

  /** Persona ids of the talkers who belong to a place. */
  talkersAt(site: string): string[] {
    return talkerIdsAt(this.world, site).filter((id) => this.agents[id]);
  }

  /**
   * Who's about where the player is: the talkers of this place (the townsfolk the player has spoken to only in
   * its village), and whoever travels with them.
   */
  localIds(): string[] {
    const here = this.aboutAt(this.site(), this.area() === "village");
    const companions = this.companions().map((a) => a.persona.id);
    return [...new Set([...here, ...companions])];
  }

  /** The talkers who are in a place now, whether or not the player is: its own who aren't away, and in its village the ones visiting. */
  aboutAt(site: string, village = true): string[] {
    return [...this.talkersAt(site).filter((id) => (village || !parseTownsfolkId(id)) && !this.whereNow(id)), ...(village ? this.visitingTalkers(site) : [])];
  }

  /** Everyone who lives in a place (N18): read from the database when the town has one, else rolled by the generator. */
  rosterAt(site: string, map: { id: string; buildings: Building[]; zones: Array<{ id: string }> }, day = this.world.day, opts: { readOnly?: boolean } = {}): CrowdRoster | null {
    const realm = this.world.realm;
    if (!realm) return null;
    // The admin view only looks: a place with no rows yet is shown as the generator would roll it, and nothing is written.
    if (this.store && !(opts.readOnly && this.store.people.count(site) === 0)) {
      const roster = rosterFromStore(this.store.people, realm, site, map, day, (day - 1) * 1440 + this.world.hour * 60 + (this.world.minute ?? 0));
      return roster && { ...roster, street: streetTalk(realm, this.store, site, day) };
    }
    return rosterFor(realm, site, map, day);
  }

  private whereIs(site: string): Where {
    const s = this.world.realm?.settlements[site];
    const kingdom = s?.kingdom ? this.world.realm?.kingdoms[s.kingdom]?.name : undefined;
    return { place: s?.name ?? "the village", kind: s?.kind ?? "village", ...(kingdom ? { kingdom } : {}) };
  }

  /**
   * One of the townsfolk becomes a talking NPC (N16): the player spoke to them. Their
   * file (realm/townsfolk.ts) is kept in the registry with everyone who talks, so
   * they remember the player next time. Returns their id, or null if no file could be made.
   */
  meetTownsperson(roster: CrowdRoster, p: Townsperson): string | null {
    if (this.personas[p.id] && this.agents[p.id]) return p.id;
    // A visitor's file is of their own place, not the one they are visiting.
    const own = this.store?.people.get(p.id);
    // The dying are past talking (N123).
    if (own && own.death !== null) return null;
    const home = own?.site;
    if (home && home !== roster.site && this.world.realm) roster = homeRoster(this.world.realm, home, this.world.day) ?? roster;
    let templates: Record<string, NpcTemplate>;
    try {
      templates = loadTemplates();
    } catch {
      return null;
    }
    const persona = townsfolkPersona(this.world.realm ?? null, roster, p, templates);
    if (!persona) return null;
    const agent = this.enrol(persona, roster.site);
    // What the player did for them, or against them, before the two ever spoke (N108).
    const felt = this.store?.social.rel(p.id, "player");
    if (felt) {
      const f = feelings(felt, this.world.day);
      agent.state.relationship = Math.round(f.trust);
      agent.state.affection = Math.round(f.affection);
      agent.state.respect = Math.round(f.respect);
      agent.state.fear = Math.round(Math.max(0, f.fear));
    }
    this.store?.people.update(p.id, { persona: persona.id });
    // They start with what they had heard (N33): the version they got, sure or not.
    this.syncTalker(persona.id);
    return persona.id;
  }

  /**
   * A talker who is a row of the table knows what their row knows, and what they know that is news goes back into the row (N33), so the
   * townsfolk they talk to can hear it from them. Called when they become a talker, when the player opens a conversation, and each
   * hour for the talkers of the place the player is in.
   */
  syncTalker(id: string): void {
    const realm = this.world.realm;
    const agent = this.agents[id];
    if (!realm || !this.store || !agent || !config.gossip || !parseTownsfolkId(id)) return;
    const ctx = { realm, store: this.store };
    absorbKnowledge(ctx, id, agent.state, this.world.day, { news: (n, certainty) => this.learnNews(agent.state, n, certainty) });
    shareLore(ctx, id, agent.state, this.world.day);
  }

  /** What was told in the place the player is in, hour by hour, for bubbles over people's heads: (hour, speaker, listener, what). Newest last. */
  readonly toldHere: Array<{ seq: number; day: number; hour: number; site: string; speaker: string; listener: string; ref: string; text: string }> = [];
  private toldSeq = 0;

  // ---- The crowd, and what passes between its people (N37) ----

  /** The simulation of the townsfolk of the village the player is in: one at a time, made again on a new map. */
  private crowd: CrowdSim | null = null;

  /** The townsfolk of the village the player is in, or null (a locality, the road, a world without a realm). */
  crowdSim(): CrowdSim | null {
    const realm = this.world.realm;
    const s = realm?.settlements[this.site()];
    if (!realm || !s || this.area() !== "village" || this.road.onRoad()) return null;
    const map = siteMap(s, "village", realm);
    const roster = this.rosterAt(this.site(), map, this.world.day);
    if (!roster) return null;
    const ground = withYards(crowdMapOf(map, this.placedHere(), landOf(realm).data), realm, this.site(), map);
    if (!this.crowd || this.crowd.map !== ground || this.crowd.roster.people !== roster.people) this.crowd = new CrowdSim(ground, roster);
    else this.crowd.roster = roster;
    return this.crowd;
  }

  /** The townsfolk of a settlement seen from the road (N106): the same people at the same hours, only looked at. */
  crowdSeen(site: string, map: SiteMap): { sim: CrowdSim | null; day: CrowdDay } {
    const roster = this.rosterAt(site, map, this.world.day, { readOnly: true });
    const day: CrowdDay = this.occasioned(site, crowdDayAt(this.world, site), map);
    const alarm = alarmOf(this.battleAt(site));
    if (alarm) day.alarm = alarm;
    if (!roster) return { sim: null, day };
    let c = this.seenCrowds.get(site);
    const land = this.world.realm ? landOf(this.world.realm) : null;
    const walked = crowdMapOf(map, land?.placed.get(site), land?.data ?? null);
    const ground = this.world.realm ? withYards(walked, this.world.realm, site, map) : walked;
    if (!c || c.map !== ground || c.roster.people !== roster.people) {
      // The few places round the player are all that is asked for.
      if (this.seenCrowds.size >= 8) this.seenCrowds.clear();
      this.seenCrowds.set(site, (c = new CrowdSim(ground, roster)));
    } else c.roster = roster;
    if (this.store && config.choice.mode === "all") {
      const key = `${site}|${this.world.day}|${this.world.hour}`;
      let seen = this.seenIntents.get(site);
      if (seen?.key !== key) this.seenIntents.set(site, (seen = { key, intents: this.intentsAt(site) }));
      if (seen.intents.length > 0) day.intents = seen.intents;
    }
    const cast = this.liveParts(site, c);
    if (cast) day.cast = cast;
    return { sim: c, day };
  }
  private readonly seenCrowds = new Map<string, CrowdSim>();
  private readonly seenIntents = new Map<string, { key: string; intents: CrowdIntent[] }>();

  /** Today's conditions, for where the townsfolk go, and those with a part in what goes on live (N108). */
  crowdDay(): CrowdDay {
    const day = this.plainDay();
    const cast = this.liveParts(this.site(), this.crowd);
    return cast ? { ...day, cast } : day;
  }

  /** A day with what is going on in the world made part of it (N122, game/occasions/): what people get ready for, gather at, clear up and mourn. */
  private occasioned(site: string, day: CrowdDay, map: SiteMap | null): CrowdDay {
    const realm = this.world.realm;
    if (!realm || !this.store) return day;
    return withOccasions(day, occasionsAt(realm, this.store, site, this.world.day), map ? stageOf(realm, site, map) : null);
  }

  private liveMemo: { key: string; cast: CrowdCast[] } | null = null;
  private liveParts(site: string, sim: CrowdSim | null): CrowdCast[] | null {
    const lv = peekLive(this.world.realm!);
    const place = lv?.day === this.world.day ? lv.places[site] : undefined;
    if (!sim || !this.store) return null;
    const war = this.warParts(site, sim, place?.battle);
    if (!place || (!place.fire && place.scenes.every((s) => !s.spot) && !place.calls?.now && !place.notices?.now)) return war;
    // Made again only when a scene moved on, so the crowd keeps what it worked out.
    const key = `${site}|${lv!.day}|${sim.roster.people.length}|${sim.map.w}|${place.scenes.map((s) => `${s.at}:${s.until ?? ""}:${s.watching?.length ?? 0}:${s.spot ? 1 : 0}`).join(",")}|${place.fire ? Object.keys(place.fire.lit).join(",") : ""}|${place.calls?.now ? `${place.calls.now.who}:${place.calls.now.told ? 1 : 0}` : ""}|${place.notices?.now ? `${place.notices.now.who}:${place.notices.now.from}` : ""}|${war ? this.warMemo?.key : ""}`;
    if (this.liveMemo?.key !== key) this.liveMemo = { key, cast: [...liveCast(place, sim), ...callCast(place, sim), ...noticeCast(place, sim), ...(war ?? [])].sort((a, b) => a.from - b.from) };
    return this.liveMemo.cast.length > 0 ? this.liveMemo.cast : null;
  }

  private warMemo: { key: string; cast: CrowdCast[] } | null = null;
  /** The armies camped at a place and the fight there today (N110). */
  private warParts(site: string, sim: CrowdSim, b: LiveBattle | undefined): CrowdCast[] | null {
    const realm = this.world.realm!;
    if (!b && armiesAtField(realm, site).length === 0) return null;
    const key = `${site}|${this.world.day}|${sim.map.w}|${this.store!.people.revOf(site)}|${sim.roster.people.length}|${b ? `${b.state}:${b.at}` : ""}`;
    if (this.warMemo?.key !== key) this.warMemo = { key, cast: warCast({ realm, store: this.store! }, site, this.world.day, sim, b) };
    return this.warMemo.cast.length > 0 ? this.warMemo.cast : null;
  }

  private battleAt(site: string): LiveBattle | undefined {
    const lv = peekLive(this.world.realm!);
    return lv?.day === this.world.day ? lv.places[site]?.battle : undefined;
  }

  private plainDay(): CrowdDay {
    const s = this.world.realm?.settlements[this.site()];
    const day: CrowdDay = this.occasioned(this.site(), crowdDayAt(this.world, this.site()), s ? siteMap(s, "village", this.world.realm!) : null);
    const alarm = this.world.realm ? alarmOf(this.battleAt(this.site())) : undefined;
    if (alarm) day.alarm = alarm;
    // Townsfolk who chose something other than their day's work (N38), once an hour.
    if (this.store && config.choice.mode === "all") {
      const key = `${this.site()}|${this.world.day}|${this.world.hour}`;
      if (this.intentMemo?.key !== key) this.intentMemo = { key, intents: this.intentsAt(this.site()) };
      if (this.intentMemo.intents.length > 0) day.intents = this.intentMemo.intents;
    }
    return day;
  }

  /** What a talker says when asked why they did their last few non-habit things, in their voice if the model has it (N38 `choice-reason`), else in plain words. */
  async sayWhy(id: string, n = 2): Promise<string[]> {
    const agent = this.agents[id];
    if (!agent) return [];
    const logs = choicesOf(agent.state).filter((l) => !l.habit).slice(-n);
    return Promise.all(logs.map((l) => explainChoice(l, agent.persona.name, config.director ? this.bgLlm : null)));
  }

  /** Where the day's choices take people. A place lived by the clock (N108) has them walk there when they make up their minds instead. */
  private intentsAt(site: string): CrowdIntent[] {
    const lv = peekLive(this.world.realm!);
    return lv?.day === this.world.day && lv.places[site] ? [] : intentsOn(this.store!, site, this.world.day);
  }

  private intentMemo: { key: string; intents: CrowdIntent[] } | null = null;

  /** The hours of the player's map worked out ahead (by place, day and hour): the marks to send and what is yet to happen when the hour has passed. */
  private readonly chatterMemo = new Map<string, HourPlan>();

  /** An hour of the crowd's exchanges, planned once. Nothing is changed until the hour has passed (`chatterHours`), so a world loaded elsewhere plans the same hour. */
  private chatterPlan(day: number, hour: number, sparse = false, simOf: CrowdSim | null = null): HourPlan | null {
    const realm = this.world.realm;
    const key = `${this.site()}|${day}|${hour}`;
    const had = this.chatterMemo.get(key);
    if (had) return had;
    if (!realm || !this.store || !config.chatter || this.store.people.count(this.site()) === 0) return null;
    const sim = simOf ?? this.crowdSim();
    if (!sim) return null;
    const plan = planHour({ realm, store: this.store }, this.site(), day, hour, sim, this.crowdDay(), { sparse });
    this.chatterMemo.set(key, plan);
    this.wordsForHour(sim, plan.marks, key);
    if (this.chatterMemo.size > 12) this.chatterMemo.delete(this.chatterMemo.keys().next().value!);
    return plan;
  }

  /**
   * The model may write the line for a couple of the hour's hostile exchanges, ahead of the minutes they happen in (the table's lines stand
   * if it is slow, busy or off). The mark is changed when the line arrives; the next snapshot carries it.
   */
  private wordsForHour(sim: CrowdSim, marks: ChatterMark[], key: string): void {
    if (!config.director || !this.world.realm) return;
    const place = this.world.realm.settlements[this.site()]?.name ?? "the village";
    marks
      .filter((m) => HOSTILE.has(m.kind) && m.kind !== "threaten")
      .slice(0, 2)
      .forEach((m, i) => {
        const doer = sim.roster.people[m.actor]!;
        const other = sim.roster.people[m.actor === m.a ? m.b : m.a]!;
        this.background.add({
          key: `chatter-line:${key}:${i}`,
          kind: "chatter-line",
          run: async () => {
            const line = await writeChatterLine(this.bgLlm, { kind: m.kind, actor: doer.name, actorClass: doer.cls, target: other.name, targetClass: other.cls, place });
            if (line) m.line = line;
          },
        });
      });
  }

  /** The hours that passed happen (each planned first if it was not, after the one before it), and the hour the player is now in is planned. */
  private chatterHours(start: { day: number; hour: number }, hours: number): void {
    const realm = this.world.realm;
    if (!config.chatter || !this.store || !realm) return;
    // The roster and the map do not change while the hours are worked through (the clock is already at the end), so the crowd is built once.
    const sim = hours > 1 ? this.crowdSim() : null;
    for (let i = 0; i < hours; i++) {
      const at = start.hour + i;
      const day = start.day + Math.floor(at / 24);
      if (day > this.world.day) break;
      // Planned afresh, not taken from the lookahead: how finely a long wait is sampled must not depend on what happened to be planned already.
      this.chatterMemo.delete(`${this.site()}|${day}|${at % 24}`);
      const plan = this.chatterPlan(day, at % 24, hours > 2, sim);
      if (plan) applyHour({ realm, store: this.store }, plan);
      this.chatterMemo.delete(`${this.site()}|${day}|${at % 24}`);
    }
    this.chatterPlan(this.world.day, this.world.hour);
  }

  /** What passes between the people the player can see, this hour: for the snapshot. */
  chatterMarks(): ChatterMark[] {
    const marks = this.chatterPlan(this.world.day, this.world.hour)?.marks ?? [];
    // Only the exchanges still to come (or just begun): the browser has no use for the hour's past.
    const now = Math.floor((this.world.day * 1440 + this.world.hour * 60 + (this.world.minute ?? 0)) / CHAT_MINUTES);
    return marks.filter((m) => m.k >= now - 1);
  }

  /** What the people in something going on here say to each other this minute (N108). */
  liveLines(): LiveLines[] {
    const lv = this.world.realm ? peekLive(this.world.realm) : undefined;
    const place = lv?.day === this.world.day ? lv.places[this.site()] : undefined;
    if (!place) return [];
    const now = this.world.hour * 60 + (this.world.minute ?? 0);
    return [...callLines(place, now), ...noticeLines(place, now), ...place.scenes.flatMap((s): LiveLines[] => {
      if (s.state !== "on" || !s.spot || !s.target || !s.deeds || s.until! <= now) return [];
      const w = wordsOf(s);
      // Each thing is said once; a quarrel goes on in the same vein, the rest talk on quietly.
      const k = Math.floor((now - s.at) / CHAT_MINUTES);
      const said = w.talk[w.hot ? Math.min(k, w.talk.length - 1) : k];
      return said ? [{ a: s.who, b: s.target, lines: [said[0], said[1]], hot: w.hot }] : [];
    })];
  }

  /** The last things said here, still fresh (within two hours), for the bubbles over people's heads. */
  toldLately(): Array<{ seq: number; who: string; text: string }> {
    const now = this.world.day * 24 + this.world.hour;
    const site = this.site();
    return this.toldHere.filter((t) => t.site === site && now - (t.day * 24 + t.hour) <= 2).slice(-4).map((t) => ({ seq: t.seq, who: t.speaker, text: t.text }));
  }

  /**
   * The place the player is in talks hour by hour (N33): the venues open each hour, each at its share of a day's talk, so the day's total
   * is what the daily spread would have been. Called after hours pass, for each of them.
   */
  private gossipHours(start: { day: number; hour: number }, hours: number): void {
    const realm = this.world.realm;
    if (!realm || !this.store || !config.gossip || this.store.people.count(this.site()) === 0) return;
    const site = this.site();
    const ctx = { realm, store: this.store };
    timed("gossip.hour", () => {
      for (let i = 0; i < hours; i++) {
        const at = start.hour + i;
        const day = start.day + Math.floor(at / 24);
        if (day > this.world.day) break;
        spreadSite(ctx, site, day, {
          hour: at % 24,
          share: 1 - WATCHED_SHARE(),
          onTold: (e) => {
            // What the speaker says is their version, wrong or not.
            const row = this.store!.knowledge.get(e.speaker, e.ref);
            const text = describeKnown(ctx, e.ref, row?.accuracy ?? 1, row?.variant ?? 0);
            if (text) this.toldHere.push({ seq: ++this.toldSeq, day, hour: at % 24, site, speaker: e.speaker, listener: e.listener, ref: e.ref, text });
          },
        });
      }
      if (this.toldHere.length > 60) this.toldHere.splice(0, this.toldHere.length - 60);
      for (const id of this.talkersAt(site)) if (parseTownsfolkId(id) && !this.agents[id]!.isDead) this.syncTalker(id);
    });
  }

  /** The buildings of a place's village map, and who keeps them, for its lore. */
  private thingsOf(site: string, folk: string[]): Thing[] {
    const realm = this.world.realm;
    const s = realm?.settlements[site];
    if (!realm || !s) return [];
    const keeper = (kind: "inn" | "smithy") => {
      const want = kind === "inn" ? (x: NpcPersona) => x.template === "innkeeper" || /inn/i.test(x.role) : (x: NpcPersona) => x.template === "smith" || (x.skills.smithing ?? 0) >= 3;
      const id = folk.find((i) => this.personas[i] && want(this.personas[i]!));
      return id ? this.personas[id]!.name : undefined;
    };
    const kinds: Record<string, Thing["kind"]> = { inn: "inn", smithy: "smithy", temple: "temple", hall: "hall", palace: "hall", market: "market" };
    const out: Thing[] = [];
    for (const b of siteMap(s, "village", realm).buildings) {
      const kind = kinds[b.kind ?? ""];
      if (!kind) continue;
      const k = kind === "inn" || kind === "smithy" ? keeper(kind) : undefined;
      out.push({ kind, name: b.name, ...(k ? { keeper: k } : {}) });
    }
    return out;
  }

  /** Make talking NPCs of a place's head and best-known people (once each), and its lore. Returns the new ones' ids. */
  meetNotables(site: string, announce = false): string[] {
    const realm = this.world.realm;
    if (!realm || !realm.settlements[site]) return [];
    let templates: Record<string, NpcTemplate>;
    try {
      templates = loadTemplates();
    } catch {
      return [];
    }
    // The place's lore first: its folk's files say what they know of it, and the schema checks that the lore is there.
    ensurePlaceLore(realm, this.world, site, this.talkersAt(site).map((id) => ({ state: this.agents[id]!.state })));
    const made: string[] = [];
    for (const f of this.generate ? notablesOf(realm, site) : []) {
      const id = figureTalkerId(f.id);
      if (this.personas[id]) {
        f.talks = id;
        continue;
      }
      const persona = notablePersona(realm, f, templates, this.world.day, id);
      if (!persona) continue;
      const agent = this.enrol(persona, site);
      agent.state.life = structuredClone(f.life) as typeof agent.state.life;
      f.talks = id;
      made.push(id);
    }
    const folk = this.talkersAt(site);
    ensurePlaceLore(realm, this.world, site, folk.map((id) => ({ state: this.agents[id]!.state })), this.thingsOf(site, folk));
    return announce ? made.map((id) => `${this.personas[id]!.name}, ${this.personas[id]!.role}, is about now.`) : made;
  }

  /** Strength of whoever travels with the player, for fights on the road. */
  companionPower(): number {
    return this.companions().reduce((a, c) => a + 6 + 4 * ITEM_TIERS.indexOf(c.state.life.tier), 0);
  }

  /**
   * Set out for a place (N14): the route and what happens on the road. The caller then
   * lets `hours` pass (the whole world lives them) and calls arriveAt().
   */
  setOutFor(to: string): Trip {
    const realm = this.world.realm;
    if (!realm) return { ok: false, lines: ["There's no wider realm in this world."], hours: 0 };
    if (this.ids.some((id) => this.agents[id]!.state.inCombat && !this.agents[id]!.isDead)) return { ok: false, lines: ["Not in the middle of a fight."], hours: 0 };
    return setOut(realm, this.world.player, to, this.world.day, this.rngFor("travel"), this.companionPower());
  }

  /**
   * Someone on the road is a person of the `people` table (N26 Part E): when the player speaks to one they become a talker like any
   * townsperson (the same file, kept in the registry under their home place), who remembers the player. What their journey carries,
   * they know. Returns their id, or null if they are nobody's or no file could be made.
   */
  meetPerson(id: string): string | null {
    if (this.personas[id] && this.agents[id]) return id;
    const realm = this.world.realm;
    const row = this.store?.people.get(id);
    if (!realm || !row || row.death !== null) return null;
    const roster = homeRoster(realm, row.site, this.world.day);
    if (!roster) return null;
    const got = this.meetTownsperson(roster, townspersonOfRow(row, realm, this.world.day, 0, 0));
    const agent = got ? this.agents[got] : undefined;
    const away = parseAway(row.away);
    const j = away ? journeyOf(realm, away.journey) : undefined;
    if (agent) for (const c of j?.carries ?? []) {
      const n = realm.news.find((x) => x.id === c.id);
      if (n) this.learnNews(agent.state, n);
    }
    return got;
  }

  /**
   * Told the way (N26 Part C): a traveller on a journey tells the player the roads they are walking, and a trader, porter
   * or courier at home the roads out of their own place. Those roads are then known for fast travel. Returns a line, or null
   * when they had nothing new to tell.
   */
  toldTheWay(id: string): string | null {
    const realm = this.world.realm;
    const row = this.store?.people.get(id);
    if (!realm || !row || row.death !== null) return null;
    const away = parseAway(row.away);
    const j = away ? journeyOf(realm, away.journey) : undefined;
    const roads = j
      ? j.roads.map((r) => r.id)
      : ["merchant", "courier", "porter", "sellsword"].includes(row.job)
        ? roadDataOf(realm).roads.filter((r) => !r.id.startsWith("spur:") && (r.a === row.site || r.b === row.site)).map((r) => r.id)
        : [];
    const known = (this.world.player.knownRoads ??= []);
    const fresh = roads.filter((r) => !known.includes(r));
    if (fresh.length === 0) return null;
    known.push(...fresh);
    const names = (r: string) => r.split("~").map((x) => realm.settlements[x]?.name ?? x).join(" to ");
    return `${row.name.split(" ")[0]} tells you the way: ${fresh.slice(0, 3).map(names).join("; ")}${fresh.length > 3 ? ", and more" : ""}. You could travel ${fresh.length === 1 ? "it" : "them"} quickly now.`;
  }

  /** Where someone on a journey is now: a place (a town they visit, an inn), or the open road; null for someone at home. */
  whereNow(id: string): { site: string | null; journey: string; state: string } | null {
    const realm = this.world.realm;
    return realm && this.store ? whereNow(this.store.people, realm, id, this.road.minute()) : null;
  }

  /** Talkers of other places who are visiting this one now (the crowd has them too). */
  visitingTalkers(site: string): string[] {
    const realm = this.world.realm;
    if (!realm || !this.store) return [];
    const minute = this.road.minute();
    if (this.visitMemo && this.visitMemo.site === site && this.visitMemo.minute === minute && this.visitMemo.rev === this.store.people.pending) return this.visitMemo.ids;
    const ids = visitorsAt(this.store.people, realm, site, minute).filter((v) => !v.home && this.agents[v.row.id]).map((v) => v.row.id);
    this.visitMemo = { site, minute, rev: this.store.people.pending, ids };
    return ids;
  }
  private visitMemo: { site: string; minute: number; rev: number; ids: string[] } | null = null;

  /** A line for the player's feed, from something that happened away from the screen. */
  tell(line: string): void {
    this.news.push(line);
  }

  /** A traveller learns a piece of realm news as the carrier of it: it becomes lore, and they know it for certain. */
  learnNews(state: NpcAgent["state"], n: RealmNews, certainty: Certainty = "certain"): void {
    const id = realmNewsId(n);
    useWorldLore(this.world);
    if (!worldLore().byId.has(id)) addLore(this.world, { id, kind: "news", name: shortName(n.text), aliases: [], keywords: ["news", "realm", "travellers"], text: n.text, event: true });
    learnLore(state, id, certainty);
  }

  /**
   * The player walks out onto the open road (N26), where the road toward `toward` leaves the place. `site` stays the place they left (their world's
   * "today" is that place's own state) until they arrive somewhere. Returns lines.
   */
  leaveByRoad(toward?: string): string[] {
    const realm = this.world.realm;
    const here = realm?.settlements[this.site()];
    if (!realm || !here) return ["There's no road out of here."];
    if (isCaptive(this.world.player)) return ["You're held here; you can't just walk out."];
    // Out of a woods, camp or mine entered from the road (N26F): back on the road where the track left it.
    const back = this.world.player.roadBack;
    const local = this.area() !== "village" ? this.placedHere() : null;
    if (local && this.world.position) {
      // Off the woods, camp or mine set down on the land (N117): out by its track, or over the edge nearest them.
      const at = { x: local.x0 + this.world.position.x, y: local.y0 + this.world.position.y };
      const out = local.ways[0]?.out ?? { x: at.x - local.x0 < local.x1 - at.x ? local.x0 - 1 : local.x1 + 1, y: at.y };
      delete this.world.player.area;
      delete this.world.player.roadBack;
      startRoadAt(this.world.player, here.id, out, toward);
      return ["You come back out onto the open land."];
    }
    if (back && this.world.player.area) {
      delete this.world.player.area;
      delete this.world.player.roadBack;
      this.world.player.road = { ...back, steps: 0, ...(toward ? { dest: toward } : {}) };
      return [`You come back out onto the road.`];
    }
    const p = this.placedHere();
    const way = p && wayToward(p, landOf(realm).footprints.get(here.id)!, toward);
    const state = way ? startRoadAt(this.world.player, here.id, way.out, toward) : startRoad(realm, this.world.player, here.id, toward);
    if (state) this.clearOfPlaces();
    if (!state) return [`There's no road out of ${here.name}.`];
    const dest = toward ? realm.settlements[toward] : undefined;
    return [dest ? `You leave ${here.name} on the road toward ${dest.name}.` : `You leave ${here.name} by the open road.`];
  }

  /**
   * One open world (N106): settlements stand on the road's land at their true size, and the player walks into and out of them anywhere
   * along their edge. The server turns it on (config.openLand); a town made by hand keeps the gates of the road map.
   */
  openLand = false;

  /** The map of the settlement the player is in, as it lies on the open land; or of its woods, camp or mine mouth (N117); null where there is none (the road). */
  placedHere(): PlacedMap | null {
    const realm = this.world.realm;
    const site = this.site();
    const s = realm?.settlements[site];
    if (!this.openLand || !realm || !s || this.world.player.road) return null;
    const land = landOf(realm);
    const f = land.footprints.get(site);
    if (!f) return null;
    const area = this.area();
    if (area !== "village") return localityOf(realm, land, site, area) ?? null;
    placeNear(realm, land, { x: (f.x0 + f.x1) >> 1, y: (f.y0 + f.y1) >> 1 }, 0);
    return land.placed.get(site) ?? null;
  }

  /** On the open land: the places near the player are set down, and they are never left standing on the road under a settlement's real map (after a coach, fast travel or an older save). */
  clearOfPlaces(): void {
    const realm = this.world.realm;
    if (!this.openLand || !realm) return;
    if (this.world.player.road) {
      standClear(realm, this.world.player);
      return this.comeNear();
    }
    const p = this.placedHere();
    const at = this.world.position;
    if (p && at) placeNear(realm, landOf(realm), { x: p.x0 + at.x, y: p.y0 + at.y }, PLACE_REACH);
  }

  /** The player looks about: the country in sight goes on their map, and the place they stand at is one they have been to (N126). */
  lookRound(): void {
    const realm = this.world.realm;
    if (!realm || this.world.player.inside) return;
    const road = this.world.player.road;
    const placed = road ? null : this.placedHere();
    const at = road ?? (placed && this.world.position ? { x: placed.x0 + this.world.position.x, y: placed.y0 + this.world.position.y } : null);
    if (at) lookAbout(realm, this.world.player, at, this.world.day, this.world.hour, placed ?? undefined);
  }

  /**
   * Coming up on a place from the road (N106): its notables and the animals of its village are there to be seen before the player is over
   * its edge, the same ones they will meet inside. Part of the player's step, never of looking (making them changes the world).
   */
  comeNear(): void {
    const realm = this.world.realm;
    const at = this.world.player.road;
    if (!this.openLand || !realm || !at) return;
    for (const p of landOf(realm).placed.values()) {
      if (Math.max(p.x0 - at.x, at.x - p.x1, p.y0 - at.y, at.y - p.y1) > NEAR_PLACE) continue;
      const key = `${this.world.day}|${this.world.hour}`;
      if (this.nearMemo.get(p.id) === key) continue;
      this.nearMemo.set(p.id, key);
      if (p.area === "village") {
        this.followGrowth(p.site);
        this.meetNotables(p.site);
      } else if (p.site !== this.site()) {
        // The beasts of its woods and the gang in its camp, seen before they are met (N117).
        addMadeCreatures(this.templates);
        stockHaunts(realm, siteState(this.world, p.site).creatures, p.site, this.templates, this.world.day, this.rngFor("haunts", p.site, this.world.day), (f) => !!f.talks && !!this.personas[f.talks], this.store?.beasts);
      } else this.stockHaunts();
      this.stockVillage(p.site, p.map);
    }
  }
  private cameInto = "";
  private nearMemo = new Map<string, string>();

  /**
   * A place that grew on its west or north side (N106, web/outgrow.ts) has new numbers for its tiles: its creatures, and the player in it,
   * stay on the ground they stood on.
   */
  followGrowth(site: string): void {
    const realm = this.world.realm;
    const s = realm?.settlements[site];
    if (!s?.mapFrozen) return;
    siteMap(s, "village", realm);
    const st = siteState(this.world, site);
    const now = { x: s.mapGrown?.x ?? 0, y: s.mapGrown?.y ?? 0 };
    const [dx, dy] = [now.x - (st.corner?.x ?? 0), now.y - (st.corner?.y ?? 0)];
    if (dx === 0 && dy === 0) return;
    st.corner = now;
    for (const c of Object.values(st.creatures)) if (c.pos) c.pos = { x: c.pos.x + dx, y: c.pos.y + dy };
    const at = this.world.position;
    if (at && site === this.site() && !this.world.player.road && this.area() === "village") this.world.position = { x: at.x + dx, y: at.y + dy };
  }

  /** The creatures its spawn rules put in a place's village (the horse in the paddock), each on a free tile of its den. Ambushes wait for the player to arrive. */
  private stockVillage(site: string, map: SiteMap): void {
    const realm = this.world.realm!;
    addMadeCreatures(this.templates);
    const st = siteState(this.world, site);
    const all = allSpawnRules(rulesFor(realm, site, this.store?.beasts), st, this.world.day);
    const rules = all.filter((r) => !r.ambush && map.dens[r.place ?? r.creature]);
    if (rules.length === 0 && map.area === "village") return;
    const { day, hour, player } = this.world;
    applySpawnRules(rules, this.templates, st.creatures, st.spawns, { day, hour, player, recentEvents: st.recentEvents }, this.rngFor("spawn", "near", site, day, hour), new Set(), stillThere(realm, this.store?.people, this.store?.beasts), (t, w, uid) => this.beastFor(t, w, uid));
    const rng = this.rngFor("screen", "near", site, day, hour);
    for (const c of Object.values(st.creatures)) {
      const den = map.dens[c.den ?? denKey(all, st.spawns, c)];
      if (c.outcome || c.pos || !den) continue;
      const free: Array<{ x: number; y: number }> = [];
      for (let y = den.y0; y <= den.y1; y++) for (let x = den.x0; x <= den.x1; x++) if (!map.isSolid(x, y) && !Object.values(st.creatures).some((o) => o.pos?.x === x && o.pos.y === y)) free.push({ x, y });
      if (free.length > 0) c.pos = free[Math.floor(rng() * free.length)]!;
    }
  }

  /** Over the edge of a settlement's map onto the open land at a global tile (N106): as leaving by the gate, without a word. */
  stepOut(at: { x: number; y: number }): void {
    delete this.world.player.area;
    delete this.world.player.roadBack;
    startRoadAt(this.world.player, this.site(), at);
  }

  /**
   * From the road into a place's woods, camp or mine (N26F decision 9): its own map, the same as ever, entered from where its
   * track leaves the road. The place it belongs to is where the player is now (its creatures, its haunts), and leaving puts
   * them back on the road at the same spot.
   */
  enterFromRoad(site: string, area: AreaId): string[] {
    const realm = this.world.realm;
    const s = realm?.settlements[site];
    const p = this.world.player;
    if (!realm || !s || !p.road) return ["There's nothing to go into here."];
    const from = this.site();
    if (from !== site) this.deactivate(from);
    commitTrack(realm, p);
    // On the open land it is walked out of over any edge (N117); else the way back is where its track leaves the road.
    const lies = this.openLand && landOf(realm).placed.has(`${site}:${area}`);
    if (lies) delete p.roadBack;
    else p.roadBack = { ...p.road, steps: 0 };
    delete p.road;
    arrive(p, s.id);
    p.area = area;
    const lines = this.activate(s.id);
    const words = areaWords(realm, { id: s.id, name: s.name } as never, area).location;
    if (!lies) return [`You leave the road for ${words}.`, ...lines];
    // Over the same edge and back within the hour is no arrival.
    const key = `${site}:${area}|${this.world.day}|${this.world.hour}`;
    const said = this.cameInto === key;
    this.cameInto = key;
    return [...(said ? [] : [`You come ${area === "woods" ? "into" : "to"} ${words}.`]), ...lines];
  }

  /** Beaten by a gang's people: the chooser decides whether they're taken (N26J step 3). Returns lines, and whether they were. */
  maybeTaken(gang: string): { taken: boolean; lines: string[] } {
    const realm = this.world.realm;
    if (!realm) return { taken: false, lines: [] };
    const p = this.world.player;
    const home = p.road?.from ?? this.site();
    const from = this.site();
    const r = maybeTake(realm, p, gang, home, this.world.day, this.actionRng());
    if (!r.taken) return r;
    commitTrack(realm, p);
    if (from !== p.site) this.deactivate(from);
    for (const uid of Object.keys(this.roadCreatures)) this.dropRoadCreature(uid);
    return { taken: true, lines: [...r.lines, ...this.activate(p.site!)] };
  }

  /**
   * A defeat that isn't a gang's taking (N49): the chooser picks the setback from who beat the player and where; the player may wake
   * elsewhere (sold to a market, back where they slept). Returns lines, and `robbed` when it's the old knockout (the caller carries it out).
   */
  setback(d: { by: "gang" | "slavers" | "guards" | "beasts" | "nemesis" | "nature"; holder?: string }, witnesses: string[] = []): { lines: string[]; robbed: boolean } {
    const realm = this.world.realm;
    if (!realm || !this.store) return { lines: [], robbed: true };
    const p = this.world.player;
    const site = this.site();
    const defeat = { ...d, site, day: this.world.day };
    const ctx = { realm, store: this.store };
    const kind = chooseSetback(realm, p, defeat, this.actionRng());
    const go = (to: string): string[] => {
      const from = this.site();
      commitTrack(realm, p);
      if (from !== to) this.deactivate(from);
      for (const uid of Object.keys(this.roadCreatures)) this.dropRoadCreature(uid);
      delete p.road;
      arrive(p, to);
      return this.activate(to);
    };
    if (kind === "sold") {
      const r = sell(ctx, p, defeat);
      if (r) return { lines: [...r.lines, ...go(r.chapter.site)], robbed: false };
    }
    if (kind === "left_for_dead") return { lines: leftForDead(ctx, p, defeat, this.actionRng()).lines, robbed: false };
    if (kind === "branded") {
      mark(p, "brand", this.world.day);
      return { lines: ["They hold you down and burn their mark into your shoulder before they leave you."], robbed: true };
    }
    if (kind === "death") {
      const r = dieAndReturn(ctx, p, defeat, witnesses);
      return { lines: [...r.lines, ...go(r.wakeAt)], robbed: false };
    }
    return { lines: [], robbed: true };
  }

  /**
   * The Jump page: the player stands at the gate of any place at once, from wherever they are. No road is walked, so no time passes, nothing
   * is met or paid, and no border or shut gate is crossed.
   */
  jumpTo(to: string): { ok: boolean; lines: string[] } {
    const s = this.world.realm?.settlements[to];
    if (!s || s.abandoned) return { ok: false, lines: ["There's no such place to jump to."] };
    delete this.world.player.inside;
    for (const uid of Object.keys(this.roadCreatures)) this.dropRoadCreature(uid);
    return { ok: true, lines: this.arriveAt(s.id, { jumped: true }) };
  }

  /** The player arrives: they're at the gate of the new place, and its people are about. Returns lines. */
  arriveAt(to: string, o: { jumped?: boolean } = {}): string[] {
    const realm = this.world.realm;
    const s = realm?.settlements[to];
    if (!realm || !s) return [];
    const from = this.site();
    // A border crossed (N51): what's forbidden on the other side, and a toll that searches the pack.
    const border = this.store && !o.jumped ? borderCheck({ realm, store: this.store }, this.world.player, this.world.player.road?.from ?? from, to, this.world.day) : [];
    if (border.length > 0) this.news.push(...border);
    // A shut gate crossed (N61): the gate watch may see.
    const breach = this.store && !o.jumped && config.society.epidemics ? breachCheck({ realm, store: this.store }, this.world.player, this.world.player.road?.from ?? from, to, this.world.day) : [];
    if (breach.length > 0) this.news.push(...breach);
    if (from !== to) this.deactivate(from);
    // Off the open road (N26): the stretch they walked is written down, and they are no longer on it.
    commitTrack(realm, this.world.player);
    delete this.world.player.road;
    arrive(this.world.player, s.id);
    this.world.player.place = "gate";
    const been = siteState(this.world, s.id).visited === true;
    // Home after a setback: the story goes ahead of them; or where they fell, their pack still lying there (N49, N70).
    const back = this.store ? societyArrive(this, s.id) : [];
    const lines = [...this.activate(s.id), ...back];
    const folk = this.localIds().filter((id) => !this.agents[id]!.state.companion && !parseTownsfolkId(id));
    if (been) return [`You're back in ${s.name}.`, ...lines];
    const head = s.leader ? realm.figures[s.leader] : undefined;
    return [
      `You reach ${s.name}, a ${s.kind}${s.kingdom ? ` of ${realm.kingdoms[s.kingdom]?.name}` : ""} of about ${s.population} people${head ? `, under ${titled(head)}` : ""}.`,
      ...(folk.length > 0 ? [`About the place: ${folk.map((id) => this.personas[id]!.name).join(", ")}.`] : []),
      ...lines,
    ];
  }

  // ---- Activating a place (N25a decision 3) ----

  /** The player leaves a place: it freezes where it is (its people, creatures and news wait for them). */
  private deactivate(site: string): void {
    siteState(this.world, site).lastActive = absoluteHour(this.world);
  }

  /**
   * A place becomes the player's. It is caught up on the days it was frozen: its people eat, sleep and heal,
   * its news arrives, what the realm sent it happens or leaves its mark, its creatures are stocked from what the
   * realm says is there, and its talkers are the ones met so far plus its notables. Returns lines.
   */
  private activate(site: string): string[] {
    const realm = this.world.realm;
    const log: string[] = [];
    if (!realm || !realm.settlements[site]) return log;
    this.followGrowth(site);
    const state = siteState(this.world, site);
    const away = state.lastActive !== undefined ? Math.floor((absoluteHour(this.world) - state.lastActive) / 24) : 0;
    this.meetNotables(site);
    const folk = this.talkersAt(site).filter((id) => !parseTownsfolkId(id)).map((id) => ({ id, persona: this.personas[id]!, state: this.agents[id]!.state }));
    if (away >= 1) catchUp(folk, away);
    syncTalkers(realm, folk, site, this.world.day);
    this.world.atWar = atWar(realm, realm.settlements[site]!);
    log.push(...applyArrivals(realm, this.world, site, folk, Object.keys(this.templates), (f, n, k, kind) => this.raidersFrom(f, n, k, kind)));
    // A place that was active when the world was saved (visited, never frozen) has had today's news at its night already: delivering
    // again on load would give it a second day's worth, and a loaded world would part from the one that went on.
    const wasActive = state.visited === true && state.lastActive === undefined;
    if (!wasActive) log.push(...deliverNews(realm, this.world, site, folk));
    // N24: arriving, the player learns everything that has reached this place (their feed reads only what they know).
    learnAt(realm, this.world.player, site, this.world.day);
    // Arriving (N34): letters waiting here, and what people here know of those the player follows.
    if (this.store) log.push(...collectLetters(realm, this.store, this.world.player, site, this.world.day), ...overhear(realm, this.store, this.world.player, site, this.world.day));
    this.stockHaunts();
    castCrowd(realm, this.creaturesHere(), this.world.day, site);
    // A new game's first day: the head of the place has work, even if nothing is pressing yet.
    if (this.generate && !state.visited && this.world.day <= 1) {
      log.push(...postNeedQuests(realm, this.world, site, folk, { opening: true }));
      // The first hour (N39): something already brewing in the start town breaks a few minutes in, where the player will see it.
      if (config.firstHour && this.store && site === this.world.startSite) {
        log.push(...beginFirstHour(this.world, this.store, site));
        const fh = this.world.firstHour;
        if (fh && config.director)
          this.background.add({
            key: `incident-line:${fh.incident}`,
            kind: "incident-line",
            run: async () => {
              const told = await writeIncidentLine(this.bgLlm, fh, realm.settlements[site]?.name ?? "the town");
              if (told && fh.state !== "done") fh.told = told;
            },
          });
      }
    } else log.push(...postNeedQuests(realm, this.world, site, folk));
    state.visited = true;
    state.lastActive = undefined;
    log.push(...this.syncJobs());
    // The people there think over the time away: one review each, however many cycles were missed.
    if (config.review.enabled && away >= 1) this.reviews.arrive(site);
    return log;
  }

  /** Realm deaths reach the talkers, and the player's killings reach the realm. Returns lines. */
  private syncTalkerDeaths(): string[] {
    const realm = this.world.realm;
    if (!realm) return [];
    const log: string[] = [];
    for (const id of this.ids) {
      const f = this.figureOf(id);
      const a = this.agents[id];
      // A talking townsperson and their row are one person (N25): whichever died first, both are dead.
      if (a && !f && this.store && parseTownsfolkId(id)) {
        const row = this.store.people.get(id);
        if (row && a.isDead && row.death === null) {
          const cause = a.state.deathCause ?? this.world.player.name;
          const byPlayer = cause === this.world.player.name;
          killPerson(realm, this.store, id, { cause: byPlayer ? "murder" : causeFromWords(cause), day: this.world.day, hour: this.world.hour, ...(byPlayer ? { killer: "player" } : {}), note: cause });
        } else if (row && row.death !== null && !a.isDead) {
          const rec = parseDeath(row.death);
          a.state.outcome = "dead";
          a.state.deathCause = rec ? (rec.cause === "old-age" ? "old age" : (rec.note ?? rec.cause)) : "unknown";
        }
        continue;
      }
      if (!f || !a) continue;
      if (!f.alive && !a.isDead) {
        a.state.outcome = "dead";
        a.state.deathCause = f.deathCause ?? "unknown";
      } else if (f.alive && a.isDead) {
        const cause = a.state.deathCause ?? this.world.player.name;
        const s = f.home ? realm.settlements[f.home] : undefined;
        killFigure(realm, f, this.world.day, `killed by ${cause}`);
        realmNews(realm, this.world.day, f.home, "death", `${titled(f)}${s ? ` of ${s.name}` : ""} was killed by ${cause}.`, HEAD.has(f.role) ? 8 : 5, [f.name, cause], { why: `killed by ${cause}` });
        log.push(`Word will spread that ${f.name} is dead.`);
      } else if (f.alive) {
        f.life = structuredClone(a.state.life) as Figure["life"];
      }
    }
    return log;
  }

  // ---- The wider realm (N13) ----

  /** The player's place at the start of a session: its people, lore and creatures, ready. */
  private setUpRealm(): void {
    const realm = this.world.realm;
    if (!realm) return;
    this.activate(this.site());
  }

  /**
   * Each midnight passed, for the realm (N13): the place's creatures breed and the
   * ones that rose get names; the realm lives its day; what it sends the place
   * happens on the map; news that has travelled far enough arrives; its needs
   * go on the boards; and anyone who rose far enough starts to talk. Returns lines.
   */
  realmNights(fromDay: number): string[] {
    const realm = this.world.realm;
    if (!realm) return [];
    const log: string[] = [];
    const site = this.site();
    for (let d = fromDay + 1; d <= this.world.day; d++) {
      log.push(...breedCreatures(this.templates, this.creaturesHere(), d, this.rngFor("breed", d)));
      log.push(...nameRisers(realm, this.templates, this.creaturesHere(), d, this.rngFor("risers", d), site, this.store));
      syncTalkers(realm, this.members(), site, d);
      const before = Object.keys(realm.factions);
      // Where the people are rows (N25) they live their own days after the realm's; elsewhere the realm counts heads.
      const live = this.store ? liveSites(realm, this.world.startSite) : new Set<string>();
      if (d === this.world.day && this.store && live.size > 0) this.holdDay(d, site, live);
      advanceRealm(realm, d, this.fixedRng, { live, ...(this.store ? { store: this.store } : {}) });
      if (this.store && live.size > 0) this.livesDay(d, live);
      // The road (N26): journeys, trips and news are part of everyone's day (people/world.ts); the ones that are done are dropped.
      pruneJourneys(realm, d * 1440);
      for (const line of dueLater(this, d)) this.tell(line);
      // Held captive (N26J): someone from home may come for them.
      log.push(...captiveDay(realm, this.world.player, d, this.rngFor("rescue", d)));
      // A day among a culture's people: a little more of their tongue (N53).
      if (config.society.cultures) dayAmong(realm, this.world.player, this.site());
      // A slave's day of work (N49); mending after being left for dead.
      if (this.store) log.push(...slaveDay({ realm, store: this.store }, this.world.player, d));
      // The player's own cases on court day, a cell's term served (N70).
      if (this.store) log.push(...societyPlayerDay(this, d));
      // Catching, suffering and carrying a sickness (N61).
      if (config.society.epidemics) {
        log.push(...playerEpidemicDay(realm, this.world.player, d));
        // The talking cast fall ill too (N61): the names of the sick come out in what they say.
        const cast = this.ids.filter((id) => !parseTownsfolkId(id) && this.agents[id]).map((id) => ({ id, name: this.personas[id]!.name, site: this.homeSiteOf(id), state: this.agents[id]!.state }));
        for (const line of castDay(realm, cast, d)) this.tell(line);
      }
      // The player in the world (N65–N68): what they know, their name abroad and who seeks them, their house and workshop, songs heard.
      log.push(...playerWorldDay(this, d));
      if (this.world.player.chapter?.kind === "recovering" && d - this.world.player.chapter.since >= 2) {
        delete this.world.player.chapter;
        log.push("You're on your feet again.");
      }
      // Herbalists and fishers who talk bring home the day's gathering or catch to sell (N28).
      this.landHauls(site, d);
      // Smiths who talk put the weapon types known here on their price list (N130).
      if (config.society.arms) for (const id of this.talkersAt(site)) stockDesigns(realm, site, this.agents[id]!.persona);
      // Following people (N34): friends write when something big happens to them; letters and news of them reach the player.
      log.push(...this.followDay(site, d));
      // A nemesis lives their day (N44): chosen, prepared, rising, striking, coming for the player.
      if (config.nemesis) {
        log.push(...nemesisDay(this, d));
        // The taunt in their own voice, when the model has time (N44: `taunt`); the template stands otherwise.
        for (const n of nemesesOf(realm).list.filter((x) => x.faced === d && config.director)) {
          const first = nemesesOf(realm).meetings[n.who]?.[0];
          if (first) this.background.add({ key: `taunt:${n.who}`, kind: "taunt", run: async () => { const line = await writeTaunt(this.bgLlm, { name: n.name, player: this.world.player.name, place: realm.settlements[first.site ?? ""]?.name ?? "the", when: dayWords(first.day), how: first.outcome === "spared" ? "you beat them and let them go" : "they ran from you" }); if (line) n.taunt = line; } });
        }
      }
      // Unrest where the player is (N56, N58): the watch stopping them under a crackdown, a band sounding them out.
      if (this.store && config.society.unrest && !this.world.player.road) {
        const uctx = { realm, store: this.store };
        log.push(...playerUnrestDay(uctx, this.world.player, site, d));
        // A band of this place gets its creed in its own words from the model, in the background (N56: the template stands if it fails).
        if (config.director)
          for (const b of bandsAt(uctx, site).filter((x) => !x.data.worded)) {
            const facts = creedFacts(uctx, b, d);
            this.background.add({ key: `band-creed:${b.id}`, kind: "band-creed", run: async () => { const line = await writeCreed(this.bgLlm, facts); if (line) setCreed(uctx, b.id, line); } });
          }
      }
      // A day's hire the player stood (N26F): the place pays.
      const pay = payDuty(realm, this.world.player, d);
      if (pay) log.push(pay);
      this.world.atWar = atWar(realm, realm.settlements[site]!);
      log.push(...applyArrivals(realm, this.world, site, this.members(), Object.keys(this.templates), (f, n, k, kind) => this.raidersFrom(f, n, k, kind)));
      const before2 = new Set(siteState(this.world, site).newsSeen);
      log.push(...deliverNews(realm, this.world, site, this.members()));
      // N24: news that reached the player's place today is theirs (on the road they hear it only from those they meet).
      if (!this.world.player.road) learnAt(realm, this.world.player, site, d);
      // Big news from away, retold by the model in the background (code's words stand if it fails).
      if (config.director) {
        for (const n of realm.news.filter((x) => siteState(this.world, site).newsSeen.includes(x.id) && !before2.has(x.id) && x.importance >= RETELL_IMPORTANCE && x.at !== site)) {
          this.background.add({ key: `retell:${n.id}`, kind: "retell", run: async () => void (await retellNews(this.bgLlm, realm, this.world, realmNewsId(n))) });
        }
      }
      log.push(...postNeedQuests(realm, this.world, site, this.members()));
      log.push(...this.promoteRisers(d));
      log.push(...this.meetNotables(site, true));
      pruneArrivals(realm, d);
      // New factions get their words from the model, in the background (code's names stand if it fails).
      if (config.director) for (const id of Object.keys(realm.factions).filter((x) => !before.includes(x))) this.background.add({ key: `faction-name:${id}`, kind: "faction-name", run: async () => void (await nameFaction(this.bgLlm, realm, id)) });
      // Songs made today get a bard's words from the model, in the background (N68: the template ballad stands if it fails).
      if (config.director && config.society.legends)
        for (const w of songsToWord(realm, d))
          this.background.add({
            key: `song:${w.song.id}`,
            kind: "song",
            run: async () => {
              const words = await writeSongWords(this.bgLlm, { form: w.song.form, title: w.title, facts: w.facts, names: w.names });
              if (words) {
                w.song.text = words;
                w.song.worded = "model";
              }
            },
          });
    }
    return log;
  }

  /** Today is lived by the clock, in every place there is (N121): one hour for the whole world, whoever is watching. */
  private holdDay(day: number, site: string, live: ReadonlySet<string>): void {
    const realm = this.world.realm!;
    const lv = liveState(realm);
    lv.day = day;
    lv.hold = [...new Set([site, ...live])].filter((id) => realm.settlements[id] && !realm.settlements[id]!.abandoned).sort();
    lv.places = {};
  }

  /** Lives the player would see happen here today, with the hour they happen (full detail: the place the player is in). */
  private lifeNews: Array<{ day: number; hour: number; site: string; text: string }> = [];

  /**
   * Everyone's day (N25), after the realm's: births, deaths, weddings and moves among the townsfolk of every live
   * place. The player's place is worked out first, with its events kept to show at their hour; a talking townsperson
   * who died is dead as a talking NPC too.
   */
  private livesDay(day: number, live: ReadonlySet<string>): void {
    const realm = this.world.realm!;
    const here = this.site();
    ensureLivePeople(realm, this.store!.people, live, day);
    const result = lifeDay({ realm, store: this.store!, player: this.world.player }, day, { live, watched: new Set([here]), pinned: pinnedSites(realm, this.store), player: { site: here, ...(this.world.player.known ? { known: this.world.player.known } : {}) } });
    for (const step of result.steps) {
      if (step.day !== day) continue;
      this.afterSiteStep(step, step.site === here);
    }
    // A choice of the player's that led somewhere they now know of goes in their journal (N21).
    if (config.stories) tellCallbacks(realm, this.store!, this.world.player, day, (id) => this.store!.people.get(id)?.name ?? realm.figures[id]?.name ?? this.personas[id]?.name ?? "someone");
    this.syncCareerRoles();
  }

  private afterSiteStep(step: SiteStep, watched: boolean): void {
    // What the day did to families and to the place: the talkers it touches hard enough are reviewed today (N25b).
    if (config.review.enabled && this.store && this.world.realm) {
      const realm = this.world.realm;
      for (const shock of shocksFromStep(step, this.store, (s) => realm.settlements[s]?.kingdom ?? null, realm.settlements[step.site]?.name ?? step.site)) this.reviews.shock(shock);
    }
    for (const p of step.deaths) {
      if (!p.persona) continue;
      const a = this.agents[p.persona];
      if (a && !a.isDead) {
        a.state.outcome = "dead";
        a.state.deathCause = p.record.cause === "old-age" ? "old age" : deathWords(p.record).replace(/^(of|in|to|on|by) /, "");
        this.rippled.add(p.persona);
        this.recordDeath(p.persona);
      }
    }
    if (!watched) return;
    for (const e of step.events) {
      if (LIFE_NEWS.has(e.kind)) this.lifeNews.push({ day: e.day, hour: e.hour, site: step.site, text: e.details });
    }
    if (this.lifeNews.length > 200) this.lifeNews.splice(0, this.lifeNews.length - 200);
  }

  /** The lives that have happened where the player is by now (their hour has come), once each. */
  takeLifeNews(): string[] {
    const now = this.world.day * 24 + this.world.hour;
    const here = this.site();
    const due = this.lifeNews.filter((n) => n.site === here && n.day * 24 + n.hour <= now);
    this.lifeNews = this.lifeNews.filter((n) => !due.includes(n)).filter((n) => n.day * 24 + n.hour > now - 24 * 3);
    return due.map((n) => `${n.text}.`);
  }

  /** People of the place who rose far enough become talking NPCs (N13.7), while there's room. */
  private promoteRisers(day: number): string[] {
    const realm = this.world.realm;
    if (!realm) return [];
    const site = this.site();
    // Everyone who has made enough of a name talks: there is no cap (the cast's limit of 14 is for births).
    const ready = readyToTalk(realm, this.creaturesHere(), site);
    if (ready.length === 0) return [];
    let templates: Record<string, NpcTemplate>;
    try {
      templates = loadTemplates();
    } catch {
      return [];
    }
    const log: string[] = [];
    for (const f of ready) {
      const home = f.home ?? site;
      const away = home !== site;
      const persona = personaFor(f, templates, day, this.rngFor("rise", f.id), this.ids, this.whereIs(home));
      if (!persona) continue;
      // A liberation leader (N59) talks from their own history: the run, the refuge, the raids.
      asLiberationLeader(realm, this.store ?? undefined, f, persona);
      // One who grew up as a townsperson (N25) keeps both links, and their parents are named in their file.
      const row = f.person && this.store ? this.store.people.get(f.person) : null;
      if (row && this.store) {
        const kin = [row.mother, row.father].filter((x): x is string => !!x).map((x) => this.store!.people.get(x)?.persona ?? x);
        if (kin.length > 0) persona.parents = kin;
        this.store.people.update(row.id, { persona: persona.id });
      }
      // Off the map as a creature; into the world as a person.
      const creatures = this.creaturesHere();
      for (const [uid, c] of Object.entries(creatures)) if (c.figure === f.id) delete creatures[uid];
      for (const out of Object.values(this.siteHere().spawns)) out.uids = out.uids.filter((uid) => creatures[uid]);
      const agent = this.enrol(persona, home, day);
      agent.state.life = structuredClone(f.life) as typeof agent.state.life;
      f.talks = persona.id;
      f.name = persona.name;
      addLore(this.world, { id: `people.${persona.id}`, kind: "person", name: persona.name, aliases: [persona.name.split(" ")[0]!], keywords: [], npc: persona.id, text: `${persona.name}, ${persona.role}. Folk know the name now: ${f.deeds.slice(-2).join("; ") || "they made a name for themselves"}.` });
      if (!away) for (const m of this.members()) if (m.id !== persona.id) learnLore(m.state, `people.${persona.id}`, "rumour");
      tally(realm, "promoted");
      log.push(away ? `Word reaches you that ${persona.name}, ${persona.role} of ${realm.settlements[home]?.name ?? "another place"}, has made a name.` : `${persona.name} (${persona.role}) has made enough of a name that folk stop to talk with them.`);
    }
    return log;
  }

  /** In the background: the model writes a child's words when they start talking (template words stand if it fails). */
  private writeChildWords(id: string): void {
    const t = this.childTemplate;
    if (!t) return;
    const parents = (this.personas[id]!.parents ?? []).map((p) => (p === "player" ? this.world.player.name : (this.personas[p]?.name ?? p))).join(" and ");
    const where = this.whereIs(talkerSite(this.world, id) ?? this.site());
    this.background.add({
      key: `child-words:${id}`,
      kind: "child-words",
      run: async () => {
        const p = this.personas[id];
        if (!p?.minor) return;
        const words = await writeChildWords(this.bgLlm, t, p, parents, where);
        if (!words || !this.personas[id]?.minor) return;
        const next = { ...this.personas[id]!, ...words, backstory: `${p.backstory.split(". ")[0]}. ${words.backstory}` };
        this.replaceNpc(next);
      },
    });
  }

  close(): void {
    this.stopShocks?.();
    this.unsubscribe?.();
  }

  /** The talkers of the player's place, and the companions who travel with them: the people who live the place's day hour by hour. */
  members(): VillageMember[] {
    const site = this.site();
    return this.ids
      .filter((id) => !parseTownsfolkId(id) && (talkerSite(this.world, id) === site || this.agents[id]!.state.companion))
      .map((id) => ({ id, persona: this.personas[id]!, state: this.agents[id]!.state }));
  }

  /** The talkers of one place, whether or not the player is there. */
  membersOf(site: string): VillageMember[] {
    return this.ids.filter((id) => !parseTownsfolkId(id) && talkerSite(this.world, id) === site).map((id) => ({ id, persona: this.personas[id]!, state: this.agents[id]!.state }));
  }

  /** Spawn rules in play here: the ones the realm makes for the place, plus those made during play (director quests, ambushes). */
  rules(): SpawnRule[] {
    return allSpawnRules(rulesFor(this.world.realm, this.site(), this.store?.beasts), this.siteHere(), this.world.day);
  }

  /** Creatures due now turn up, ended groups move on. `keep`: creatures in a fight. */
  respawn(keep: string[] = []): string[] {
    addMadeCreatures(this.templates);
    return applySpawnRules(this.rules(), this.templates, this.creaturesHere(), this.siteHere().spawns, this.world, this.rngFor("spawn"), new Set(keep), stillThere(this.world.realm, this.store?.people, this.store?.beasts), (t, w, uid) => this.beastFor(t, w, uid));
  }

  /** Where an NPC is now (null when they're not out: asleep, at home, dead, away). */
  placeOf(id: string, site = this.site()): PlaceId | null {
    const a = this.agents[id]!;
    if (a.isDead || a.state.dormant || a.state.outcome === "unconscious") return null;
    // Away from where they belong, a companion is wherever the player is; the rest of that place isn't here.
    if (talkerSite(this.world, id) !== site) return a.state.companion ? (this.world.player.place ?? "square") : null;
    const plan = currentPlan(a.persona, a.state, this.world);
    return plan.activity === "sleep" || plan.place === "home" ? null : plan.place;
  }

  /** NPCs at a place, awake and alive. */
  presentAt(place: PlaceId | null | undefined): NpcAgent[] {
    return place ? this.localIds().filter((id) => this.placeOf(id) === place).map((id) => this.agents[id]!) : [];
  }

  /** Companions travelling with the player now. */
  /**
   * Following people (N34), once a day: followed friends who care for the player write when their life turns (a marriage,
   * a child, a move); letters waiting here for the player are given to them; letters from the player reach their reader;
   * and the player overhears what anyone here knows of the people they follow.
   */
  followDay(site: string, day: number): string[] {
    const realm = this.world.realm;
    const store = this.store;
    const p = this.world.player;
    if (!realm || !store) return [];
    const lines: string[] = [];
    const letters = lettersOf(realm);
    for (const id of Object.keys(p.follows ?? {})) {
      const row = store.people.get(id);
      const talker = row?.persona ? this.agents[row.persona] : this.agents[id];
      if (!row || row.death !== null || !talker || talker.state.relationship < 40) continue;
      // A letter at most every few days from the same friend.
      if (letters.some((l) => l.from === id && day - l.written < 6)) continue;
      const big = store.eventsAbout(id, 12).filter((e) => e.day === day - 1 && ["marriage", "birth", "migration", "promoted", "opened-shop", "seat-won", "knighted", "freed"].includes(e.kind));
      if (big.length === 0) continue;
      const place = realm.settlements[row.site]?.name ?? "here";
      writeLetter(realm, { from: id, fromName: row.name, to: "player", toName: p.name, about: big.map((e) => `e:${e.id}`), text: letterText(row.name, p.name, big, place), written: day, fromSite: row.site, toSite: p.site ?? site });
    }
    // Letters from the player, read where they arrived.
    for (const l of letters) {
      if (l.from !== "player" || l.arrived === undefined || l.read !== undefined) continue;
      l.read = day;
      const row = store.people.get(l.to);
      const a = row?.persona ? this.agents[row.persona] : this.agents[l.to];
      if (a) a.state.relationship = Math.min(100, a.state.relationship + 3);
    }
    if (!p.road && p.site === site) {
      lines.push(...collectLetters(realm, store, p, site, day));
      lines.push(...overhear(realm, store, p, site, day));
    }
    return lines;
  }

  /** What a place's talking herbalists and fishers bring home on a day (N28), put in their stock with a price. */
  landHauls(site: string, day: number): void {
    const realm = this.world.realm;
    if (!realm || !this.store) return;
    for (const id of this.talkersAt(site)) {
      const row: PersonRow | null = this.store.people.get(id);
      const agent = this.agents[id];
      if (!row || !agent || (row.job !== "herbalist" && row.job !== "fisher")) continue;
      const haul: Record<string, number> = row.job === "herbalist" ? herbalistHaul(realm, site, id, day) : fisherHaul(realm, site, id, day);
      for (const [item, n] of Object.entries(haul)) {
        const k = itemKey(item);
        agent.state.inventory[k] = Math.min(10, (agent.state.inventory[k] ?? 0) + n);
        agent.persona.prices[item] ??= Math.round((ITEMS[item]?.value ?? 5) * 1.3);
      }
    }
  }

  companions(): NpcAgent[] {
    return this.ids.map((id) => this.agents[id]!).filter((a) => a.state.companion && !a.isDead);
  }

  /**
   * Let `hours` pass for everyone: the village, creatures, the night's dealings and
   * raids, spawns; then the consequences. If midnight passed, the director's chronicle
   * and the day's plans are queued. Returns lines worth telling the player.
   */
  passHours(hours: number, opts: { talkingTo?: string; keep?: string[] } = {}): string[] {
    const t0 = performance.now();
    try {
      return this.passHoursNow(hours, opts);
    } finally {
      // The budget is for one game hour (N19): a long wait counts as that many.
      if (hours > 0) record("passHour", (performance.now() - t0) / hours);
    }
  }

  private passHoursNow(hours: number, { talkingTo, keep = [] }: { talkingTo?: string; keep?: string[] }): string[] {
    // The running lore is this world's, not another Town's in the same process.
    useWorldLore(this.world);
    // Talking characters take part in what is on in their place too (N122).
    const { realm } = this.world;
    if (realm && this.store) setAsker(realm, (id, day, hour) => askedOf(realm, this.store!, id, day, hour));
    const start = { day: this.world.day, hour: this.world.hour };
    const site = this.site();
    if (realm && this.store) tableHere(realm, this.store, site, this.world.day);
    if (realm && this.store) fineHere(realm, this.store, site, this.world.day);
    const log = passVillage(this.members(), this.world, hours, this.rngFor("village"), { ...(talkingTo ? { talkingTo } : {}), ...this.talkersChoose(talkingTo), partyFor: (id) => this.revengeParty(id) });
    log.push(...passCreatureTime(this.templates, this.creaturesHere(), start, hours, this.rngFor("creatures")).filter(isNotable));
    log.push(...passVillageNights(this.templates, this.creaturesHere(), this.members(), this.world, start, hours, this.rngFor("nights")));
    if (this.world.realm) log.push(...castCrowd(this.world.realm, this.creaturesHere(), this.world.day, site));
    log.push(...this.respawn(keep));
    // What was still going on when the day ended has happened before the next one is worked out (N108).
    if (this.world.day > start.day && this.world.realm && this.store) settleLive({ realm: this.world.realm, store: this.store });
    if (this.world.day > start.day) log.push(...this.familyNights(start.day));
    if (this.world.day > start.day) log.push(...this.realmNights(start.day));
    this.gossipHours(start, hours);
    this.chatterHours(start, hours);
    log.push(...this.leisureHours(start, hours));
    log.push(...this.syncJobs());
    // The realm's packs and gangs grow and thin as the days pass: the beasts and outlaws on the map follow.
    this.stockHaunts();
    log.push(...this.takeLifeNews());
    log.push(...this.consequences());
    if (this.world.day > start.day) {
      this.newDay(start.day);
      this.followGrowth(this.site());
    }
    return log;
  }

  /** The shared quest market and the givers' boards brought together (N42): a giver's quests are jobs, and what NPC parties took is gone. */
  syncJobs(): string[] {
    const realm = this.world.realm;
    if (!config.market || !realm || !this.store) return [];
    // Every realm job on a giver's board is a job on the market.
    for (const id of this.talkersAt(this.site())) {
      const st = this.agents[id]?.state;
      for (const q of st?.questBoard ?? []) if (q.id.startsWith("rq_") && !this.store.jobs.job(`q:${id}:${q.id}`)) mirrorQuest(realm, this.store, this.site(), id, q, this.world.day);
    }
    return syncJobs(this);
  }

  /** A line of table talk at the player's game (N41), in the background at the lowest priority; told when it comes, if it does. */
  banter(about: Parameters<typeof writeBanter>[1]): void {
    this.background.add({
      key: `banter:${this.world.day}:${this.world.hour}`,
      kind: "banter",
      run: async () => {
        const line = await writeBanter(this.bgLlm, about);
        if (line) this.tell(line);
      },
    });
  }

  /**
   * The evening's tables at the inn of the place the player is in (N41): played when the evening hour passes while the player is there,
   * the same night the place's day would have played. The player sees it if they are at the inn, and hears of a brawl from anywhere.
   */
  private leisureHours(start: { day: number; hour: number }, hours: number): string[] {
    const realm = this.world.realm;
    if (!config.leisure || !realm || !this.store || this.road.onRoad() || this.world.player.area !== undefined) return [];
    const site = this.site();
    const done = leisureOf(realm).done;
    const out: string[] = [];
    const from = absoluteHour(start);
    for (let h = from + 1; h <= from + hours; h++) {
      const day = Math.floor(h / 24) + 1;
      if (h % 24 !== tavernHour(realm.seed, site, day) || done[`tavern:${site}:${day}`]) continue;
      done[`tavern:${site}:${day}`] = true;
      const night = this.store.social.transaction(() => tavernNight({ realm, store: this.store! }, site, day));
      out.push(...tavernLines(this.store, night, this.world.player.place === "inn"));
      // A bard sings of a famous item (N43; N68's songs later).
      const song = this.world.player.place === "inn" ? bardSong(realm, this.store, site) : null;
      if (song) out.push(song);
    }
    return out;
  }

  /**
   * Talkers choose what to do with the next hour (N38, game/choice/): `passVillage` calls this before each hour is lived.
   * Nothing when the setting is off or when this is not a world with a seed to roll from.
   */
  private talkersChoose(talkingTo?: string): { choose?: (at: { day: number; hour: number }) => void } {
    const c = config.choice;
    if (c.mode === "off") return {};
    return {
      choose: (at) => {
        const members = this.members();
        chooseHour({
          seed: this.world.seed,
          members,
          world: this.world,
          at,
          store: this.store,
          realm: this.world.realm ?? undefined,
          protect: protectedSet(this.world.player, members, talkingTo, this.store?.people),
          busy: new Set(talkingTo ? [talkingTo] : []),
          violence: c.violence,
          choosers: c.mode === "proto" ? new Set(c.proto) : undefined,
          only: c.only.length > 0 ? c.only : undefined,
        });
      },
    };
  }

  /**
   * After any turn: witnesses remember, guards learn of crimes, deaths are recorded
   * and ripple out, escorts arrive. Returns lines for the player.
   */
  consequences(): string[] {
    const log: string[] = this.syncTalkerDeaths();
    absorbWitnessed(this.members(), this.world);
    for (const id of this.ids) {
      const a = this.agents[id]!;
      if (!a.isDead || this.rippled.has(id)) continue;
      this.rippled.add(id);
      this.recordDeath(id);
      const cause = a.state.deathCause;
      const byPlayer = cause === this.world.player.name;
      // Murder in the dark still comes out: the town knows who was last seen fighting them.
      const home = talkerSite(this.world, id);
      const kin = home && home !== this.site() ? this.membersOf(home) : this.members();
      const ripple = deathRipple(kin, this.world, id, cause === "old age" ? null : byPlayer ? "player" : (cause ?? null), byPlayer);
      log.push(...ripple.log);
      if (ripple.successor) this.agents[ripple.successor]!.state.dormant = false;
    }
    // After deaths: a killing everyone now knows of reaches the guard too.
    const guards = this.members().filter((m) => isGuard(m.persona) && !this.agents[m.id]!.isDead).map((m) => m.id);
    log.push(...reportCrimes(this.world, this.personas, guards));
    log.push(...checkEscorts(this.world.player, (who) => this.isAlive(who)));
    return log;
  }

  /** For escort quests: a living creature of this kind (its uid), or the NPC id itself. */
  findEscortee = (who: string): string | null => {
    if (this.agents[who]) return who;
    return Object.values(this.creaturesHere()).find((c) => c.template === who && !c.outcome)?.uid ?? null;
  };

  /** Uids of creatures being escorted now (they follow the player, not their den). */
  escorted(): Set<string> {
    return new Set(this.world.player.quests.active.flatMap((q) => (q.objective.type === "escort" && q.escortee ? [q.escortee] : [])));
  }

  private isAlive(who: string): boolean {
    const c = this.creaturesHere()[who];
    if (c) return !c.outcome;
    const a = this.agents[who];
    return a ? !a.isDead : false;
  }

  /** Write a death to the permanent record, once (the world's `deaths`; people rows keep their own, N25). */
  recordDeath(id: string): void {
    if (this.world.deaths[id]) return;
    const a = this.agents[id]!;
    const killedBy = a.state.deathCause ?? this.world.player.name;
    this.world.deaths[id] = { npcId: id, name: a.persona.name, day: this.world.day, hour: this.world.hour, killedBy, cause: killedBy === this.world.player.name ? ("murder" as const) : causeFromWords(killedBy), site: this.homeSiteOf(id) ?? this.figureOf(id)?.home ?? this.site() };
  }

  /** The player arrives somewhere: anyone lying in wait jumps them. Returns the ambusher, if any. */
  ambushAt(place: PlaceId | undefined): Creature | null {
    if (!place) return null;
    const lying = ambushers(this.rules(), this.siteHere().spawns, this.creaturesHere());
    // Hired men wait on the roads; they'll catch the player out of doors.
    return ["gate", "square", "camp"].includes(place) ? (lying[0] ?? null) : null;
  }

  /** Companions strike the player's foe in a fight round. Returns lines. */
  companionsHit(target: { npc?: string; creature?: string }): string[] {
    const comps = this.companions().filter((c) => this.placeOf(c.persona.id) === this.world.player.place || this.world.player.place === undefined).map((a) => ({ persona: a.persona, state: a.state }));
    if (comps.length === 0) return [];
    let foe: Foe | null = null;
    if (target.npc) {
      const a = this.agents[target.npc]!;
      const st = statsOf(a.persona, a.state);
      foe = { name: a.persona.name, hp: () => a.state.hp, setHp: (h) => (a.state.hp = h), agility: st.attributes.agility, evasion: skillLevel(npcSkills(a.persona, a.state), "evasion"), holder: a.state, spare: true };
    } else if (target.creature) {
      const c = this.creaturesHere()[target.creature];
      const t = c && this.templates[c.template];
      if (c && t) {
        const st = creatureStats(t, c);
        foe = { name: c.name, hp: () => c.hp, setHp: (h) => (c.hp = h), agility: st.attributes.agility, evasion: skillLevel(t.skills, "evasion"), holder: c, spare: false };
      }
    }
    if (!foe) return [];
    const log = companionsStrike(comps, foe, this.rngFor("companions"));
    if (target.creature) {
      const c = this.creaturesHere()[target.creature];
      if (c && c.hp <= 0 && !c.outcome) {
        c.outcome = "dead";
        c.deathCause = this.world.player.name;
        log.push(`${c.name} falls.`, ...recordCreatureDefeat(this.world.player, c.template), ...this.settleHaunts());
      }
    }
    return log;
  }

  /** A fight went badly (the player was knocked out): companions who were there lose heart. */
  companionsEndangered(): string[] {
    return this.companions().flatMap((a) => endangered(a.persona, a.state, this.world));
  }

  // ---- The director and background work ----

  /** A new day began: queue the chronicle for the day that ended, today's plans, and quest write-ups. */
  private newDay(ended: number): void {
    if (config.review.enabled) this.reviews.newDay();
    this.queueMissingStories();
    if (config.director) this.chronicle(ended);
    if (config.director) this.regionChronicle(ended);
    if (config.master.on) this.queueMaster();
    if (config.planning) this.queuePlans();
    for (const m of this.members()) {
      const a = this.agents[m.id]!;
      if (a.isDead || a.state.dormant) continue;
      this.background.add({ key: `flavor:${m.id}`, kind: "quest-flavor", run: async () => void (await flavorBoard(this.bgLlm, a.persona, a.state.questBoard, [this.world.player.name])) });
    }
  }

  /** Run the nightly chronicle for `day` (in the background: it never holds up the player). */
  chronicle(day: number): Promise<unknown> {
    const sink = (e: DirectorLogEntry) => this.store?.logDirector(e);
    // The one before, taken now: read when the job runs, it could be this one (waiting on itself).
    const before = this.chronicling;
    const members = this.members();
    const run = async () => {
      await before;
      return runChronicle({ llm: this.bgLlm, world: this.world, personas: this.personas, states: Object.fromEntries(members.map((m) => [m.id, m.state])), creatures: this.templates, sink }, day);
    };
    const p = new Promise((resolve) =>
      this.background.add({
        key: `chronicle:${day}`,
        kind: "chronicle",
        // Shed from a long queue: the night goes unchronicled, and whoever waits on it (or the next night) isn't left waiting.
        fallback: () => resolve({ log: [], accepted: [], rejected: [] }),
        run: async () => {
          const result = await run();
          this.news.push(...result.log);
          resolve(result);
        },
      }),
    );
    this.chronicling = p;
    return p;
  }

  /** Each kingdom's chronicle for `day` (N72 step 4), in the background after the town's own; shed from a long queue (code's news stands). */
  regionChronicle(day: number): void {
    const realm = this.world.realm;
    if (!realm) return;
    const sink = (e: { kingdom: string; kind: string; ok: boolean; reason: string; proposal: string }) =>
      this.store?.logDirector({ day, kind: (["add_news", "add_lore"].includes(e.kind) ? e.kind : e.kind === "propose_trait_shift" ? "propose_trait_shift" : "propose_quest") as DirectorLogEntry["kind"], ok: e.ok, reason: `${realm.kingdoms[e.kingdom]?.name ?? e.kingdom}: ${e.reason}`, proposal: e.proposal });
    this.background.add({
      key: `region-chronicle:${day}`,
      kind: "region-chronicle",
      fallback: () => undefined,
      run: async () => {
        // Its news reaches the player as all realm news does: by the road, from where it happened.
        await runRegionChronicles({ llm: this.bgLlm, realm, store: this.store ?? null, sink }, day);
      },
    });
  }

  // ---- The admin's hand, and the master's (game/steer.ts, game/master.ts) ----

  /** What steering and the master read and change. */
  private steerHost(): MasterHost {
    return {
      world: this.world,
      agents: this.agents,
      store: this.store ?? null,
      meetPerson: (id) => this.meetPerson(id),
      around: () => (this.road.onRoad() ? this.companions().map((a) => a.persona.id) : this.localIds()),
      talkers: () => this.ids.filter((id) => this.agents[id]),
      siteOf: (id) => (id === "player" ? (this.road.onRoad() ? null : this.site()) : this.homeSiteOf(id)),
      knownNames: () => Object.values(this.personas).map((p) => p.name),
    };
  }

  /** One steering action from the admin (or `master`: the master's morning, queued now). */
  steer(req: AdminSteerRequest): AdminSteerResponse {
    if (req.action === "master") {
      if (!config.master.on) return { ok: false, message: "The master is off (MASTER=off)." };
      this.queueMaster(`now${this.world.day}-${absoluteHour(this.world)}`);
      return { ok: true, message: "The master is choosing whom to push (in the background: see the log in a moment)." };
    }
    return steer(this.steerHost(), req);
  }

  /** Last result of the master, for the admin view. */
  lastMaster: MasterResult | null = null;

  /** The master's morning, in the background (a `master` call). */
  queueMaster(tag = String(this.world.day)): void {
    this.background.add({
      key: `master:${tag}`,
      kind: "master",
      run: async () => {
        this.lastMaster = await masterDay(this.bgLlm, this.steerHost());
      },
    });
  }

  /** Each NPC whose plan is out of date gets one short planning call, in the background: the people of the player's place. */
  queuePlans(): void {
    for (const id of new Set([...this.members().map((m) => m.id), ...this.localIds()])) {
      const a = this.agents[id]!;
      // The townsfolk (N16) live by the crowd's day, not a planned one: no model call for them.
      if (parseTownsfolkId(id) || !needsPlan(a.state, this.world.day)) continue;
      this.background.add({ key: `plan:${id}`, kind: "plan", run: async () => void (needsPlan(a.state, this.world.day) && (await planDay(this.bgLlm, a.persona, a.state, this.world, Object.values(this.personas).map((p) => p.name)))) });
    }
  }

  /**
   * A conversation ended (the player left, or time passed): summarise what wasn't
   * summarised yet into memories, and keep them in the long-term store for recall.
   */
  summarise(id: string): void {
    if (!config.summaries) return;
    const a = this.agents[id]!;
    if (a.pendingTranscript < 4) return;
    const transcript = a.takeTranscript();
    const day = this.world.day;
    this.background.add({
      key: `summary:${id}:${day}:${absoluteHour(this.world)}`,
      kind: "summary",
      run: async () => {
        const out = await summariseConversation(this.bgLlm, a.persona, a.state, transcript, this.world.player.name, day);
        if (!out || !this.store) return;
        for (const f of out.facts) await this.store.addMemory(id, day, "summary", f.text, f.importance);
      },
    });
  }

  /** The player is about to act: background work makes way. Call resume() when the reply is done. */
  playerActs(): void {
    this.background.pause();
  }

  resume(): void {
    this.background.resume();
  }

  /** The world as one NPC sees it at the player's place: who else is here. */
  sceneFor(agent: NpcAgent): WorldSnapshot {
    this.world.present = this.presentAt(this.world.player.place).filter((x) => x !== agent).map((x) => x.persona.id);
    return this.world;
  }
}
