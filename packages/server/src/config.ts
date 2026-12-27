import { WALK_PACE } from "@garden-of-eden/shared";
// How many in-game days make a year: four 12-day seasons (decided 2026-10-23; the year was 12 days before). Everything runs on this one clock.
const DAYS_PER_YEAR = Math.max(1, Number(process.env.DAYS_PER_YEAR ?? 48));

export const config = {
  /**
   * Which model the NPCs speak through (src/llm/index.ts). "ollama" (default): a local model. "hermes": a running Hermes Agent
   * gateway (its OpenAI-compatible API server), set to run Claude Haiku. "anthropic": Claude straight from the Anthropic API.
   */
  llmProvider: (["ollama", "hermes", "anthropic"].includes(process.env.LLM_PROVIDER ?? "") ? process.env.LLM_PROVIDER : "ollama") as
    | "ollama"
    | "hermes"
    | "anthropic",
  hermes: {
    // Hermes Agent's API server: the game's own `npc` profile (every Hermes tool off), served by `hermes gateway`. "/v1" on the end is optional.
    url: (process.env.HERMES_URL ?? "http://127.0.0.1:8642/p/npc/v1").replace(/\/+$/, "").replace(/\/v1$/, ""),
    // API_SERVER_KEY from that profile's .env (~/.hermes/profiles/npc/.env). Never commit it.
    key: process.env.HERMES_API_KEY ?? "",
    // Hermes runs this provider and model for every game request, whatever its profile's default is (the npc profile's is Sonnet).
    // HERMES_PROVIDER="" leaves the model to the profile, and HERMES_MODEL is then only a name (e.g. npc-dialogue).
    provider: process.env.HERMES_PROVIDER ?? "anthropic",
    model: process.env.HERMES_MODEL ?? "claude-haiku-5-5",
    // Hermes runs its own tools and doesn't hand the game's back, so the game's tools are described in the prompt and the
    // model answers with <tool_call> tags (HERMES_TOOLS=prompt). HERMES_TOOLS=native sends them as OpenAI `tools` instead.
    tools: (process.env.HERMES_TOOLS === "native" ? "native" : "prompt") as "native" | "prompt",
  },
  anthropic: {
    apiKey: process.env.ANTHROPIC_API_KEY ?? "",
    model: process.env.ANTHROPIC_MODEL ?? "claude-haiku-5-5",
    baseUrl: (process.env.ANTHROPIC_BASE_URL ?? "https://api.anthropic.com").replace(/\/+$/, ""),
  },
  ollamaHost: process.env.OLLAMA_HOST ?? "http://localhost:11434",
  // Tested on an 8 GB M2: fast (~1-3 s) and the most reliable small model at tool calls.
  model: process.env.NPC_MODEL ?? "qwen3:4b-instruct",
  // Ollama's default context is small; anything beyond it is silently dropped.
  numCtx: 4096,
  temperature: 0.7,
  // Keeps NPC replies short.
  maxReplyTokens: 150,
  // Keep the model loaded between turns so replies start fast.
  keepAlive: "30m",
  // Where permanent game records (like deaths) are saved.
  deathsFile: process.env.DEATHS_FILE ?? "saves/deaths.json",
  saveFile: process.env.SAVE_FILE ?? "saves/world.json",
  // /persuade and /intimidate: failures allowed per kind per in-game day, and how much each raises the next target.
  maxSocialFailuresPerDay: 3,
  socialFailurePenalty: 2,
  // What happens when the player drops to 0 HP: "knockout" (wake up later, robbed) or "permadeath" (the save is over).
  playerDefeat: (process.env.PLAYER_DEFEAT === "permadeath" ? "permadeath" : "knockout") as "knockout" | "permadeath",
  knockoutRecoveryHours: 8,
  /** Share of max HP the player wakes with after a knockout. */
  knockoutHpShare: 0.25,
  /** Share of the player's money the winner takes. */
  knockoutMoneyShare: 0.25,
  // How many in-game days make a year. NPCs and creatures age (and can die of old age) on this calendar, and every
  // rule stated over a year or a season reads it: write `config.daysPerYear` (or weather.ts `perDay`/`dailyChance`), never a literal.
  daysPerYear: DAYS_PER_YEAR,
  /**
   * The most kingdoms standing at once, other peoples' (N54) included (N64): a free place that qualifies past it stays a free city.
   * 12, the overview's open decision (the stage file said 6, which the three human and three other peoples' kingdoms already fill).
   * MAX_KINGDOMS overrides.
   */
  maxKingdoms: Number(process.env.MAX_KINGDOMS ?? 12),
  // In a fight, real seconds the player has to act. If they don't, their turn is lost and the opponent strikes. 0 turns it off.
  combatTickSeconds: Math.max(0, Number(process.env.COMBAT_TICK_SECONDS ?? 6)),
  // N16: while the player stands about (no talk, no fight), a game minute passes every this many real seconds, so the townsfolk keep moving. 0 turns it off (TIME_FLOW_SECONDS=0).
  timeFlowSeconds: Math.max(0, Number(process.env.TIME_FLOW_SECONDS ?? 2)),
  // In-game minutes each kind of turn takes. /wait and training still move whole hours.
  turnMinutes: { talk: 2, trade: 5, fight: 1 },
  // Safety valve: max model round-trips (speech + tool calls) per player line.
  maxStepsPerTurn: 4,
  // Prompt tokens to stay under (system prompt + tools + history). Leaves room in numCtx for the reply.
  contextTokenBudget: 3000,
  llmRetries: 1,
  // Content limits (design rule 7), enforced in code before any feature that touches them.
  content: {
    // Romance is opt-in for the player (ROMANCE=on) and per NPC (romance.open), and never with a minor.
    romance: process.env.ROMANCE === "on",
    // Whether NPCs marked `minor` can be attacked at all.
    minorsCanBeAttacked: false,
    // NPCs court, marry and have children among themselves (game/family.ts). Never a minor; the player only with ROMANCE=on.
    npcMarriage: process.env.NPC_MARRIAGE !== "off",
  },
  // Families (N11.3, game/family.ts). Ages and days follow config.daysPerYear.
  family: {
    // Nights of growing closer before a courting pair marries (a few weeks, whatever the length of the year).
    courtshipNights: 6,
    // Most years between two NPCs who court.
    maxAgeGap: 15,
    // Courting starts this many years after their species is grown (18 for humans): nobody courts the day they come of age.
    courtingAfterAdult: 2,
    // Chance over a year that a married couple with room for a child starts expecting one (rolled each night as a day's part).
    conceptionYearly: 0.86,
    // Days from expecting to birth: three quarters of a year.
    pregnancyDays: Math.max(1, Number(process.env.PREGNANCY_DAYS ?? Math.round(DAYS_PER_YEAR * 0.75))),
    // Days after a birth before the next child can be expected: a year.
    restDays: DAYS_PER_YEAR,
    maxChildrenPerCouple: 3,
    // No births once this many NPCs are alive in the town (8 GB: every NPC is a prompt).
    maxPopulation: 14,
    // Age a child starts talking and running errands (younger ones stay at home).
    talkAge: 5,
  },
  // Townsfolk lives (N25, game/people/): every stored person ages, marries, has children, moves and dies by code.
  // PEOPLE_LIVE says where: "all" (every settlement), "slice" (the start town and its nearest neighbour; the rest of the realm
  // keeps its population as a number), "off", or a comma-separated list of settlement ids. Needs the database.
  peopleLive: process.env.PEOPLE_LIVE ?? "all",
  /** Townsfolk pass what they know on to each other (N33). GOSSIP=off turns it off. */
  gossip: (process.env.GOSSIP ?? "on") !== "off",
  /** Townsfolk who meet greet, snub, insult and quarrel, and a wronged person may seek revenge (N37). CHATTER=off turns it off. */
  chatter: (process.env.CHATTER ?? "on") !== "off",
  /** The drama manager (N20): a quiet spell near the player hurries a thread already in motion (a grudge near revenge). Off until N38; DRAMA=on turns it on. */
  drama: process.env.DRAMA === "on",
  /** Stories found in the cause links, and how alive each day was (N20). STORIES=off turns both off. */
  stories: (process.env.STORIES ?? "on") !== "off",
  /** A snapshot of the world (realm and tables, gzipped, with its hash) at the start of day 1 and every this-many days, for replay (N23). 0: none. SNAPSHOT_EVERY=5 turns it on. */
  snapshotEvery: Number(process.env.SNAPSHOT_EVERY ?? 0),
  /** N23: journal everything from outside that changes the world (the player's inputs, the model's replies), so a played world replays. */
  journal: (process.env.JOURNAL ?? "on") !== "off",
  /** N23: replay this journal (a JSON list of entries, written by `npm run world:replay`) on the save as an observer, instead of playing. */
  replayInputs: process.env.REPLAY_INPUTS ?? null,
  /** Everyone grown wants something from their life, and careers move: apprentices rise, shops open, seats are fought over (N40). AMBITIONS=off turns it off. */
  ambitions: (process.env.AMBITIONS ?? "on") !== "off",
  /** People play at the inn, hold contests, fairs and tournaments (N41, game/leisure/). LEISURE=off turns it off. */
  leisure: (process.env.LEISURE ?? "on") !== "off",
  /** Jobs on a shared market that NPC parties take too, and adventurer grades for everyone (N42, game/market/). MARKET=off turns it off. */
  market: (process.env.MARKET ?? "on") !== "off",
  /** Someone the player beat and let go may become their nemesis, learn their ways and come back (N44, game/nemesis/). NEMESIS=off turns it off. */
  nemesis: (process.env.NEMESIS ?? "on") !== "off",
  /**
   * Stages 4–6 (N45–N64): society, power and a changing world. Each system has its own switch (env `<NAME>=off`): FEUDS (estates, disputes,
   * feuds, affairs: N45), SECRETS (N46), UNDERWORLD (N47), TRIALS (N48), BELIEF (N50), MAGIC (N51), CULTURES (N53), PEOPLES (N54), ARMIES
   * (N55), UNREST (N56–N58), RUNAWAYS (N59), ECOLOGY (N60), EPIDEMICS (N61), DISASTERS (N62), EXPLORATION (N63), NEW_KINGDOMS (N64).
   * N56–N62 have first cuts; N63–N64's switches are read by nothing yet, as marked below.
   */
  society: {
    feuds: (process.env.FEUDS ?? "on") !== "off",
    secrets: (process.env.SECRETS ?? "on") !== "off",
    underworld: (process.env.UNDERWORLD ?? "on") !== "off",
    trials: (process.env.TRIALS ?? "on") !== "off",
    belief: (process.env.BELIEF ?? "on") !== "off",
    magic: (process.env.MAGIC ?? "on") !== "off",
    cultures: (process.env.CULTURES ?? "on") !== "off",
    peoples: (process.env.PEOPLES ?? "on") !== "off",
    armies: (process.env.ARMIES ?? "on") !== "off",
    unrest: (process.env.UNREST ?? "on") !== "off",
    runaways: (process.env.RUNAWAYS ?? "on") !== "off",
    // Game, predators, woods and mines (N60, game/ecology/).
    ecology: (process.env.ECOLOGY ?? "on") !== "off",
    // The full and tracked wild (N79, game/wild/): land cells, herds, waters, bands of every kind, deposits, stands and patches. WILD=off.
    wild: (process.env.WILD ?? "on") !== "off",
    // Outbreaks started, counted, carried, answered (N61, game/epidemic/).
    epidemics: (process.env.EPIDEMICS ?? "on") !== "off",
    // Fires, floods, droughts, mine collapses (N62, game/disaster/).
    disasters: (process.env.DISASTERS ?? "on") !== "off",
    // Expeditions, finds, roads and new hamlets (N63, game/explore/).
    exploration: (process.env.EXPLORATION ?? "on") !== "off",
    // Free places that hold out become kingdoms, are recognised or fought, fall or merge back (N64, game/kingdoms/).
    newKingdoms: (process.env.NEW_KINGDOMS ?? "on") !== "off",
    /** Upkeep and neglect (N71, game/upkeep/): places kept by their heads and people, or let go to filth and robbery. UPKEEP=off. */
    upkeep: (process.env.UPKEEP ?? "on") !== "off",
    /** Places that build their defences and grow (N91, game/works/): ditches, palisades, stone walls, growth and land. WORKS=off. */
    works: (process.env.WORKS ?? "on") !== "off",
    /** Everything is built by someone (N96, game/works/): buildings as sites with named hands, many builders, houses, wells and mills, charters, castles, civic votes, forced labour, beacons, drill. PROJECTS=off. */
    projects: (process.env.PROJECTS ?? "on") !== "off",
    /** Roads that wear and are mended, bridges washed out and rebuilt, inns living on traffic, tolls (N96 R1, R2, R4, E18). ROAD_WEAR=off. */
    roadWear: (process.env.ROAD_WEAR ?? "on") !== "off",
    // Stage 7 (N65–N68): the player in the world.
    /** The player's map shows only places they have been to or heard of (N65, game/known/). KNOWN_MAP=off shows the whole realm again. */
    knownMap: (process.env.KNOWN_MAP ?? "on") !== "off",
    /** A home, a business and a household of the player's own (N66, game/life/). OWN_LIFE=off. */
    ownLife: (process.env.OWN_LIFE ?? "on") !== "off",
    /** Reputation by place, gates that turn the player away, people who come looking for them (N67, game/repute/). REPUTE=off. */
    repute: (process.env.REPUTE ?? "on") !== "off",
    /** Legends, songs that drift as they spread, eras and the chronicle (N68, game/legends/). LEGENDS=off. */
    legends: (process.env.LEGENDS ?? "on") !== "off",
    // A world that runs itself (N82–N90, plans/n82-n90-a-world-that-runs-itself.md).
    /** Dreams and daring (N82, game/dreams/). DREAMS=off. */
    dreams: (process.env.DREAMS ?? "on") !== "off",
    /** Parties that found new places (N83, game/founding/). FOUNDING=off. */
    founding: (process.env.FOUNDING ?? "on") !== "off",
    /** Reports of the wild that can be wrong, and places acting on them (N84, game/reports/). REPORTS=off. */
    reports: (process.env.REPORTS ?? "on") !== "off",
    /** Monster tribes, their moves and splits, and warlords (N85, game/tribes/). TRIBES=off. */
    tribes: (process.env.TRIBES ?? "on") !== "off",
    /** Years with their own weather: hard winters, wet harvests, storm years (N86, game/seasons/). SEASON_YEARS=off. */
    seasonYears: (process.env.SEASON_YEARS ?? "on") !== "off",
    /** Feasts of the year and pilgrimages (N87, game/feasts/). FEASTS=off. */
    feasts: (process.env.FEASTS ?? "on") !== "off",
    /** Gangs, manhunts and the hunted fleeing (N88, game/gangs/). GANGS=off. */
    gangs: (process.env.GANGS ?? "on") !== "off",
    /** Legends that stir the young and leave relics (N89, game/legends/inspire.ts). INSPIRE=off. */
    inspire: (process.env.INSPIRE ?? "on") !== "off",
    /** Rivalries between peers (N90, game/rivals/). RIVALS=off. */
    rivals: (process.env.RIVALS ?? "on") !== "off",
    /** The director makes new kinds of feeling and trait from what happens (N95 step 4, game/invent/). INVENT=off. */
    invent: (process.env.INVENT ?? "on") !== "off",
    /** Townsfolk smiths invent weapon types, copy each other's and sell them (N130, game/arms/). ARMS=off (the player can still invent). */
    arms: (process.env.ARMS ?? "on") !== "off",
    /** Asking for help up the chain of authority (N81, game/pleas/): troubles, doors, answers, petitions. PLEAS=off. */
    pleas: (process.env.PLEAS ?? "on") !== "off",
    // Reading the world (N92, game/chronicle/): admin tools that only read, and the few small records they need kept.
    /** The daily chronicle kept for good, places sampled for their history, the year's review per kingdom (N92 A1, A3, A10). CHRONICLE=off. */
    chronicle: (process.env.CHRONICLE ?? "on") !== "off",
    /** Heartbeats of each system, for the stuck alarms and the bounds card (N92 A5, A11). HEARTBEATS=off. */
    heartbeats: (process.env.HEARTBEATS ?? "on") !== "off",
    /** The living economy (N94, game/trade/): prices from supply and demand, loads on the roads, merchants, mills, wages, riots. TRADE=off. */
    trade: (process.env.TRADE ?? "on") !== "off",
    /** A whole life (N93, game/lifecourse/): mourning, wounds, bynames, orphans, wills, the old, the poor, graves, rites, period child deaths. LIFECOURSE=off. */
    lifecourse: (process.env.LIFECOURSE ?? "on") !== "off",
    /** The campaigning season (N93 W2): levies home for the harvest, none raised again till spring. CAMPAIGN_SEASON=off. */
    campaignSeason: (process.env.CAMPAIGN_SEASON ?? "on") !== "off",
    /** Land, money and class (N97, game/estates/): rent, taxes felt, loans, dowries, class, crown debt, coin, census, charters, hunting. ESTATES=off. */
    estates: (process.env.ESTATES ?? "on") !== "off",
    /** Inner life (N98, game/mind/): strain, habits, madness, friends, moving for a reason, oaths, faith that moves, quarrels, envy, elopements, circles, family gifts. MIND=off. */
    mind: (process.env.MIND ?? "on") !== "off",
    /** Faith lived (N99, game/devotion/): saints and relics, religious houses, scapegoats, preachers, the afterlife, fasts, sacred places, clergy careers, minorities, orders of knights. DEVOTION=off. */
    devotion: (process.env.DEVOTION ?? "on") !== "off",
    /** Crime and justice (N100, game/justice/): rackets, gaols, stolen goods, a bought watch, swindlers, kidnap, public punishment, blood money, informers, black markets, strikes, travelling courts, outlaws, road safety. JUSTICE=off. */
    justice: (process.env.JUSTICE ?? "on") !== "off",
    /** Politics and war (N101, game/statecraft/): wards, court plots, custom against crown law, envoys, campaigns, lords' feuds, the ruler's progress, laws from events, moots, children of affairs, sieges that take time, free companies, war's footprint, knights errant, after the war, deserters and scouts, prisoners at work. STATECRAFT=off. */
    statecraft: (process.env.STATECRAFT ?? "on") !== "off",
    /** Land and animals (N102, game/husbandry/): animal plagues and pests, household beasts, clearing and regrowth, fallow, the decade's climate, beasts that learn, mines found and worked out, hungry beasts in winter, weather in daily life, the dangerous night, orchards. HUSBANDRY=off. */
    husbandry: (process.env.HUSBANDRY ?? "on") !== "off",
    /** Knowledge and the wider world (N103, game/learning/): reading and schools, books and libraries, know-how that spreads, guild secrets, customs that drift, days of remembrance, patrons, healers, crazes, unlucky days, tongues, childhood, apprentices and masterpieces, boats, letters, what places know of the world, criers and notices. LEARNING=off. */
    learning: (process.env.LEARNING ?? "on") !== "off",
    /** Neighbours, streets and daily life (N104, game/commons/): quarters that change, ruins retaken, a place's character, fashion, neighbours' standing, boundary quarrels, town games, refugees at the gate, embargoes, visits, street life, servants, immunity and diet. COMMONS=off. */
    commons: (process.env.COMMONS ?? "on") !== "off",
    /** Everything needs something (N105, game/supply/): homes built of counted stuff that wears, is mended by craftsmen and falls in; firewood, charcoal, lamp oil and tallow, hay; cold hearths, dark lanes, cold forges and hungry beasts. SUPPLY=off. */
    supply: (process.env.SUPPLY ?? "on") !== "off",
    /** The player's own body and purse in town (N113): meals, a bed, warmth, a lantern. */
    body: (process.env.BODY ?? "on") !== "off",
    /** What each household has laid by, and townsfolk's own hunger, thirst, tiredness and cold (N128, game/table/larder.ts). LARDER=off. */
    larder: (process.env.LARDER ?? "on") !== "off",
    /** Where people eat and drink (N127, game/table/): alehouses, cookshops, taverns and eating houses kept by households, more of them where a place loves its food. TABLE=off. */
    table: (process.env.TABLE ?? "on") !== "off",
    /** Fine shops (N135, game/fine/): jewellers, booksellers, perfumers and the rest, kept by households in the good streets of towns and cities. FINE=off. */
    fine: (process.env.FINE ?? "on") !== "off",
  },
  /** A new game opens with an incident that is already brewing in the start town (N39, game/firsthour/). FIRST_HOUR=off starts quiet. */
  firstHour: (process.env.FIRST_HOUR ?? "on") !== "off",
  // NPCs as living players (N38, game/choice/): who scores an action menu and picks by a weighted roll. CHOICE: "off", "proto" (the talkers
  // named in CHOICE_PROTO), "talkers" (every talker, an hour at a time), "all" (and the townsfolk, a day at a time). Violent actions (steal,
  // attack, and the hired-men way of revenge) are offered only with CHOICE_VIOLENCE=on.
  /**
   * Long-run balance (N22, src/balance/): break switches that turn one stabiliser off, only to prove the bounds catch a broken
   * world (tests and `BALANCE_BREAK=no-famine-relief,no-war-fatigue npm run sim:years`). Players never set these.
   */
  /** Fields outside the villages (N26G): plots worked by their households, food from the harvest. FIELDS=off keeps the old food formula. */
  fields: (process.env.FIELDS ?? "on") !== "off",
  /** One open world (N106): villages stand on the road's land at their true size, walked into and out of anywhere along their edge. OPEN_LAND=off keeps a map for each. */
  openLand: (process.env.OPEN_LAND ?? "on") !== "off",
  /** The menu's Jump page: stand in any place of the realm at once, to look at it. It costs nothing and no time passes. JUMP=off takes it away. */
  jump: (process.env.JUMP ?? "on") !== "off",
  /** What each capital, city and some towns of a new world are known for (N135, game/realm/callings.ts): fortress, academy, mages and the rest. CALLINGS=off. */
  callings: (process.env.CALLINGS ?? "on") !== "off",
  /** Newly made worlds get deserts, snow, high mountains and more (N131, game/realm/lands.ts). Off: only the six old lands. A saved world keeps its own either way. */
  lands: (process.env.LANDS ?? "on") !== "off",
  /**
   * Game minutes a step of the player's passes, in a village, a room or on the road: a seventh (about nine seconds), the pace of everyone
   * on the road (N111), so a day's walk is a day's walk for the player too. One press of a direction key in open country is a stride of
   * seven tiles, a whole minute.
   */
  stepMinutes: Math.max(0.05, Number(process.env.ROAD_STEP_MINUTES ?? 1 / WALK_PACE)),
  // Quick walking (N26 Part C2, decided 2026-10-23): while nothing is in view on the road, the walk and the clock run this
  // many times faster in real time (a step passes the same game time); back to 1 as soon as anything comes into view.
  quietFactor: Math.max(1, Number(process.env.QUIET_FACTOR ?? 4)),
  balance: {
    break: new Set((process.env.BALANCE_BREAK ?? "").split(",").map((x) => x.trim()).filter(Boolean)),
  },
  choice: {
    mode: (process.env.CHOICE ?? "all") as "off" | "proto" | "talkers" | "all",
    proto: (process.env.CHOICE_PROTO ?? "").split(",").map((s) => s.trim()).filter(Boolean),
    violence: process.env.CHOICE_VIOLENCE === "on",
    /** Only these actions exist ("habit": only what the schedule has them doing; for tests and the rollout). */
    only: (process.env.CHOICE_ONLY ?? "").split(",").map((s) => s.trim()).filter(Boolean),
  },
  // Lives that change (N25b, npc/review/): every person is reviewed every `everyDays` days (spread by a seeded offset), and the same
  // day when a big event hits their life (an impact of `shockImpact` or more). Talkers are reviewed by the model, `batch` to a call
  // (code checks every proposal); everyone else, and any talker the model can't serve, by code's rules. REVIEWS=off: no model
  // reviews (code's rules still run). Needs the director on, like the nightly chronicle.
  review: {
    // Whether anyone is reviewed at all (code's rules or the model's). Tests of other things turn it off.
    enabled: process.env.REVIEWS !== "none",
    everyDays: Math.max(1, Number(process.env.REVIEW_EVERY_DAYS ?? 3)),
    shockImpact: Number(process.env.SHOCK_IMPACT ?? 5),
    batch: Math.max(1, Math.min(4, Number(process.env.REVIEW_BATCH ?? 3))),
    model: process.env.REVIEWS !== "off",
    // Limits on one review (clipped, not rejected): changes, a move on one axis, and the shock review's larger move.
    maxChanges: 6,
    maxDelta: 10,
    shockMaxDelta: 20,
    // Longest a backstory may grow to by the story lines reviews add.
    maxBackstory: 900,
  },
  // Embedding model for recall by meaning (game/db.ts). Optional: without it a hashed bag-of-words stands in.
  embedModel: process.env.EMBED_MODEL ?? "nomic-embed-text",
  // Long-term store (SQLite): the full event log, conversation summaries, director log, embeddings.
  dbFile: process.env.DB_FILE ?? "saves/world.db",
  // The world director (N12): a nightly chronicle, director quests and character drift. "off" to skip the model calls.
  director: process.env.DIRECTOR !== "off",
  // Most director proposals accepted per night.
  directorMaxPerNight: 3,
  // The wider realm (N13): kingdoms, towns and villages living on their own, a day at a time, in code. "off" for a world of one village.
  realm: process.env.REALM !== "off",
  // Seed for a new world's realm (the same seed gives the same realm). Unset: rolled from the new world's dice.
  realmSeed: process.env.REALM_SEED ? Number(process.env.REALM_SEED) : undefined,
  // The admin view (N17, /admin) shows the truth and moves the clock, so it answers only to this machine. ADMIN=on lifts that check.
  admin: process.env.ADMIN === "on",
  // The master (game/master.ts): once a game day the model picks a few NPCs anywhere in the world and pushes them (a goal, a whisper, a
  // feud, a rumour, a call to the player). MASTER=off to stop it; MASTER_PUSHES is the most pushes a day.
  master: { on: process.env.MASTER !== "off", pushes: Math.max(0, Math.min(5, Number(process.env.MASTER_PUSHES ?? 2) || 0)) },
  // Off-screen planning (one short call per NPC per day) and conversation summaries.
  planning: process.env.PLANNING !== "off",
  summaries: process.env.SUMMARIES !== "off",
  // G2 timeout budget: with no first word from the model after this many ms, the NPC says a filler line ("Hmm.") and the game keeps waiting.
  fillerAfterMs: Math.max(0, Number(process.env.FILLER_AFTER_MS ?? 3000)),
  // G1 request queue: actions wait their turn (one model call at a time on 8 GB); past this many waiting, new ones are turned away.
  maxQueuedRequests: 8,
  // T14 NPC voices. With PIPER_URL (a running `python -m piper.http_server`'s endpoint, e.g. http://127.0.0.1:5000/synthesize) or PIPER_BIN (the piper program), the server
  // speaks with Piper; otherwise the browser's own speech is used. PIPER_VOICES is where the .onnx voice models live.
  voice: {
    piperUrl: process.env.PIPER_URL ?? "",
    piperBin: process.env.PIPER_BIN ?? "",
    piperVoices: process.env.PIPER_VOICES ?? "voices",
    // Spoken sentences kept in memory, so a repeated line (greetings, fillers) costs nothing.
    cacheEntries: 200,
    timeoutMs: 15_000,
  },
  // The player's name when they haven't chosen one. NPCs who don't know it hear this instead of a real name.
  defaultPlayerName: "Traveler",
};
