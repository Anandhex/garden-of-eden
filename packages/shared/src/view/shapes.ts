/**
 * Regional building shapes (G10): how a place's buildings stand in 3D, from who lives there and where. styles.ts
 * gives a building its materials (slate, tiles, logs, whitewash...); this gives it its shape. The server sends a
 * place's `locale` with each frame (its culture's template, its land, how well it lives and how big it is); this works
 * out, for each building, the roof's form and pitch, the walls' height, the eaves, a footing or stilts. A building
 * the server sent unstyled (no `~style` on its template) also gets its materials here, swapped among the plain
 * templates' own tiles and tinted, so an older server still shows regional towns. Pure and the same for every
 * adapter; drawing only, never the game's.
 *
 * Three things decide a style, in this order:
 *  1. the culture: highland stone and slate, river half-timber and thatch, coastal whitewash and terracotta, forest
 *     logs and steep mossy shakes, steppe felt yurts and mud-brick, imperial stucco and red-tiled hipped roofs;
 *  2. the land: stilts in the marsh, stone footings on the hills, deep eaves under the trees, salt-whitened walls on
 *     the coast;
 *  3. wealth and size: thatch and low walls in a poor hamlet, a storey more and better walls in a rich town or city,
 *     and the halls and temples always the grandest building in the place.
 * Each building then varies a little by a stable hash of its id, so a street is never a row of copies.
 */
import { z } from "zod";
import { isGreat } from "../town/callings.js";

const Kept = z.array(z.object({ id: z.string(), tip: z.string() })).optional();

export const LocaleSchema = z.object({
  /** The culture's template id (highland, river, coastal, forest, steppe, imperial); an unknown one is styled by its land. */
  culture: z.string(),
  /** The place's land: valley, hills, forest, plains, coast or marsh. */
  terrain: z.string(),
  /** 0..1: how well the place lives (its prosperity). */
  wealth: z.number().min(0).max(1),
  /** hamlet, village, town, city or capital. */
  size: z.string(),
  /** 0..1: how well its streets are kept (N71): swept at 1, under a half dirty, heaped with refuse near 0. */
  care: z.number().min(0).max(1).optional(),
  /** The culture's colours (its dress), for trim. */
  colours: z.array(z.string()).optional(),
  /**
   * The place's defences (N91): its ditch and palisade by condition (0..100, absent: none), its stone walls' level, how far they reach
   * round the place now (1: all of it; less once it has outgrown them), and the work under way with how far along it is (0..1).
   */
  defences: z
    .object({
      ditch: z.number().optional(),
      palisade: z.number().optional(),
      stone: z.number().int(),
      cover: z.number(),
      work: z.object({ kind: z.string(), share: z.number() }).optional(),
    })
    .optional(),
  /**
   * Asking for help (N81), for the view to draw: people waiting on an answer here (a knot of them at the head's door), the seriously ill
   * (a lit window, a healer's visit), a job of theirs on the board, and a call to arms cried here (a banner in the square, the muster
   * gathering, then gone to meet the band until `fight`).
   */
  help: z
    .object({
      asking: z.number().int(),
      sick: z.number().int(),
      jobs: z.number().int(),
      call: z.object({ against: z.string(), fighters: z.number().int(), fight: z.number().int(), lord: z.string() }).optional(),
    })
    .optional(),
  /**
   * The place's market (N94): each good's price in copper and against its usual (1), its mill (water or wind, the lord's or not), how
   * stacked the stalls are (0..1), carts coming in and going out (a wrecked one after a raid), the shop fronts boarded up (building
   * indexes), a hand's wage a day, and a bread riot, a panic at the market, hoarding or more watchmen about.
   */
  trade: z
    .object({
      prices: z.array(z.object({ good: z.string(), price: z.number(), factor: z.number() })),
      mill: z.object({ kind: z.enum(["water", "wind"]), lord: z.boolean() }).optional(),
      stalls: z.number(),
      carts: z.array(z.object({ dir: z.enum(["in", "out"]), good: z.string(), units: z.number(), guards: z.number(), kind: z.string(), wrecked: z.boolean().optional() })),
      boarded: z.array(z.number()),
      wage: z.number(),
      riot: z.boolean().optional(),
      panic: z.boolean().optional(),
      hoard: z.boolean().optional(),
      watch: z.boolean().optional(),
    })
    .optional(),
  /**
   * A world that runs itself (N82–N90), for the view to draw: today's feast (bunting, and a maypole, sheaves or a bonfire by its kind),
   * this season's character here, gangs working the place (daubed marks) and wanted names posted (a notice board), a panic at reports of
   * a band, rivals and dreamers living here, the founder of a hamlet a party founded, a warlord's host bound here, a relic lying here,
   * and pilgrims away from here on the road.
   */
  life: z
    .object({
      feast: z.object({ kind: z.string(), how: z.string(), champion: z.string().optional() }).optional(),
      year: z.string().optional(),
      gangs: z.number().int().optional(),
      wanted: z.number().int().optional(),
      panic: z.boolean().optional(),
      rivals: z.number().int().optional(),
      dreamers: z.number().int().optional(),
      founder: z.string().optional(),
      warlord: z.string().optional(),
      relic: z.string().optional(),
      pilgrims: z.number().int().optional(),
    })
    .optional(),
  /**
   * What the place has built and is building (N96): its building sites (what, who for, how far along 0..1, the scaffolding stage 0..3, its
   * hands, why it is stopped), the works that stand (well, drain, bath, cistern, mill, tower, butts, manor, keep, hall, bell), a fouled
   * well, its houses' ruins, shacks outside the gate and fallen houses, its market (charter, market day today, a fair), the bell ringing,
   * a beacon lit, its militia's drill (0..1) and practice today, its inn's trade (0..1, closed), and its roads (the other end, quality
   * 0 overgrown..3 paved, traffic, toll, and the crossing: bridge, broken, building, ford or ferry).
   */
  built: z
    .object({
      sites: z.array(z.object({ kind: z.string(), label: z.string(), by: z.string(), share: z.number(), stage: z.number().int(), hands: z.number().int(), stopped: z.string().optional() })),
      works: z.array(z.string()),
      fouled: z.boolean().optional(),
      houses: z.object({ ruins: z.number().int(), shacks: z.number().int(), fallen: z.number().int() }).optional(),
      market: z.object({ charter: z.boolean(), today: z.boolean(), fair: z.boolean() }).optional(),
      bell: z.boolean().optional(),
      beacon: z.boolean().optional(),
      drill: z.number().optional(),
      practice: z.boolean().optional(),
      inn: z.object({ busy: z.number(), shut: z.boolean() }).optional(),
      roads: z.array(z.object({ to: z.string(), quality: z.number().int(), use: z.number(), toll: z.number().optional(), crossing: z.string().optional() })),
    })
    .optional(),
  /**
   * A whole life (N93): houses (building ids) with a wreath on the door (a death in mourning) or a newborn shown, the benches old masters
   * sit on by their old work, the soup line at the almshouse (how many wait), the elders' council under the village tree (how many sit), and
   * ragged street children about the market (how many).
   */
  lifecourse: z
    .object({
      wreaths: z.array(z.number().int()),
      newborn: z.array(z.number().int()),
      benches: z.array(z.number().int()),
      almshouse: z.object({ queue: z.number().int() }).optional(),
      council: z.number().int().optional(),
      street: z.number().int().optional(),
    })
    .optional(),
  /**
   * Land, money and class (N97): houses (building ids) the rent collector and the tax collector with two guards call at (farmed: the taxes
   * sold to a farmer), houses bailiffs carry goods out of, houses of families put out on the road, plots of commons enclosed (hedges at the
   * edge), the moneylender's house, a counting house (fallen: a ruined bank), a census clerk, poachers' snares and a hunting party, family
   * signs over shop doors, a guild funeral, a scandal cried in the square, the royal arms over a chartered good's house, a tax revolt.
   */
  estates: z
    .object({
      rent: z.array(z.number().int()),
      tax: z.array(z.number().int()),
      farmed: z.boolean().optional(),
      bailiff: z.array(z.number().int()),
      evicted: z.array(z.number().int()),
      enclosed: z.number().int(),
      lender: z.number().int().optional(),
      counting: z.object({ fallen: z.boolean() }).optional(),
      clerk: z.boolean().optional(),
      snares: z.number().int(),
      hunt: z.boolean().optional(),
      signs: z.array(z.number().int()),
      funeral: z.boolean().optional(),
      scandal: z.boolean().optional(),
      charter: z.string().optional(),
      revolt: z.boolean().optional(),
    })
    .optional(),
  /**
   * Inner life (N98): circles of regulars (D5: the inn's table, the well, the old men's bench, the youths' corner; how many and their first
   * names), this week's quarrel between two neighbours' houses and what about (D1), houses shut by a family that moved away (P7), an oath
   * sworn in public at the temple or hall (P9), the mad about (P4) and how the place takes them (fear, pity, worship), lovers meeting at
   * night (D3), and drunks about after dark (P3).
   */
  mind: z
    .object({
      circles: z.array(z.object({ kind: z.string(), faces: z.number().int(), names: z.array(z.string()) })),
      quarrel: z.object({ homes: z.array(z.number().int()), what: z.string() }).optional(),
      shut: z.array(z.number().int()),
      oath: z.string().optional(),
      mad: z.number().int(),
      madSeen: z.string().optional(),
      trysts: z.number().int(),
      drunks: z.number().int(),
    })
    .optional(),
  /**
   * Faith lived (N99): a saint's shrine with candles and the saint's-day crowd (or the empty niche of stolen relics, H1); the walled
   * religious house outside the place with robed figures (H2); the mob with torches and the mark daubed on a door (H3); a preacher's cart
   * and crowd (H4); priests at the doors of the dying, a line at the confessional, pardons sold (H6); fish stalls busy and butchers shut in a
   * fast, and a fast broken (H7); ribbons at the holy spring, grove or stones, banned or desecrated (H8); the bishop's palace and a priest
   * stripped of the robes (H9); a minority's quarter with its own temple (H10); knights in an order's colours on the roads (H11).
   */
  devotion: z
    .object({
      shrine: z.object({ saint: z.string(), candles: z.number().int(), crowd: z.number().int(), stolen: z.boolean().optional() }).optional(),
      house: z.object({ kind: z.enum(["monastery", "convent"]), name: z.string(), robed: z.number().int() }).optional(),
      hunt: z.object({ mark: z.number().int().optional(), mob: z.boolean(), as: z.string() }).optional(),
      preacher: z.object({ name: z.string(), crowd: z.number().int() }).optional(),
      deathbeds: z.array(z.number().int()),
      confession: z.number().int(),
      pardons: z.number().int(),
      fast: z.boolean().optional(),
      fastBroken: z.string().optional(),
      sacred: z.object({ kind: z.enum(["spring", "stones", "grove"]), name: z.string(), ribbons: z.number().int(), banned: z.boolean().optional(), desecrated: z.boolean().optional() }).optional(),
      bishop: z.boolean().optional(),
      stripped: z.string().optional(),
      quarter: z.object({ homes: z.array(z.number().int()), temple: z.boolean(), treat: z.string() }).optional(),
      knights: z.object({ n: z.number().int(), colour: z.number().int(), castle: z.boolean() }).optional(),
      dread: z.boolean().optional(),
    })
    .optional(),
  /**
   * Crime and justice (N100): thugs at the shops' doors (lots) and smashed windows, a shop gutted (C2); the gaol with a light per prisoner
   * and families at the grate (homes), one gone hungry or broken out (C3); a stolen heirloom on a stall (C4); a watchman pocketing coin
   * (C5); a swindler's painted cart and crowd (C6); ransom notes at families' doors (homes) and captives at the band's camp (C7); the
   * punished in the stocks, at the whipping post or the gallows, jeered or pitied, and the gallows on the hill (C8); blood money handed
   * over (C9); an informer whispering in an alley (C10); trading at the back doors at night (lots, C11); shut workshops (lots) and a guild's
   * banners, outsiders fined (E11); the judge's procession and court (G3); the outlaws' camp and wanted notices (G8); a patrol, a gibbet
   * and an empty road (R7).
   */
  justice: z
    .object({
      thugs: z.array(z.number().int()),
      smashed: z.array(z.number().int()),
      gutted: z.boolean().optional(),
      gaol: z.object({ prisoners: z.number().int(), grate: z.array(z.number().int()), hungry: z.number().int(), escaped: z.boolean().optional(), waiting: z.number().int() }).optional(),
      stall: z.object({ item: z.string(), from: z.string() }).optional(),
      watch: z.object({ pocketing: z.boolean(), crooked: z.boolean() }).optional(),
      swindler: z.object({ kind: z.string(), paint: z.number().int(), crowd: z.number().int() }).optional(),
      notes: z.array(z.number().int()),
      captives: z.number().int(),
      punished: z.object({ kind: z.string(), jeers: z.boolean() }).optional(),
      gallows: z.boolean().optional(),
      blood: z.object({ amount: z.number().int() }).optional(),
      informer: z.object({ side: z.string(), unmasked: z.boolean().optional() }).optional(),
      black: z.object({ goods: z.array(z.string()), lots: z.array(z.number().int()) }).optional(),
      strike: z.object({ lots: z.array(z.number().int()), colour: z.number().int(), name: z.string() }).optional(),
      fined: z.number().int(),
      court: z.object({ judge: z.string(), crowd: z.number().int(), arriving: z.boolean() }).optional(),
      outlaws: z.object({ n: z.number().int(), hero: z.boolean(), wanted: z.array(z.object({ name: z.string(), price: z.number().int() })) }).optional(),
      road: z.object({ danger: z.number(), patrol: z.boolean(), gibbet: z.boolean(), empty: z.boolean() }).optional(),
    })
    .optional(),
  /**
   * Politics and war (N101): a young ward in home colours at a foreign court, a hostage (G5); whispers in the hall, a courtier fled by night
   * or a sudden death (G6); elders who will not have the crown's law (G7); envoys riding with banners, a reception in the hall (G10); a
   * candidate's speech and households in colours (lots, G11); burned barns (lots) and retainers riding (G12); the royal procession and its
   * court (G13); the crier with a new law (G14); villagers under the moot tree (G15); a child with their true father's hair (F4); the siege
   * camp with engines, smoke, mines and a breach, the starving within (W1); a free company's banner and camp, barred gates (W4); burned
   * fields and a refugee column (W5); a knight and squire, tents at a tourney (W6); rebuilding, prisoners home, the memorial stone, mixed
   * loyalties (W8); deserters on a back road (W10); a chained gang under guard (W11).
   */
  statecraft: z
    .object({
      wards: z.array(z.object({ name: z.string(), colour: z.number().int(), hostage: z.boolean() })).optional(),
      whispers: z.object({ fled: z.boolean(), death: z.boolean() }).optional(),
      custom: z.object({ crown: z.number(), defied: z.boolean() }).optional(),
      envoys: z.object({ riding: z.array(z.object({ colour: z.number().int(), out: z.boolean() })), received: z.object({ colour: z.number().int() }).optional() }).optional(),
      speech: z.object({ colour: z.number().int(), crowd: z.number().int(), name: z.string() }).optional(),
      colours: z.array(z.object({ lot: z.number().int(), colour: z.number().int() })),
      burned: z.array(z.number().int()),
      retainers: z.object({ colour: z.number().int() }).optional(),
      procession: z.object({ colour: z.number().int(), court: z.boolean(), ruler: z.string() }).optional(),
      cried: z.object({ words: z.string() }).optional(),
      moot: z.object({ crowd: z.number().int() }).optional(),
      likeness: z.object({ hair: z.number().int(), owned: z.boolean() }).optional(),
      siege: z.object({ mines: z.number(), breach: z.boolean(), weeks: z.number().int(), starving: z.boolean(), sallied: z.boolean() }).optional(),
      /** An army camped outside the place (N110), and the ground of a battle fought here in the last days. */
      camp: z.object({ name: z.string(), colour: z.number().int(), men: z.number().int() }).optional(),
      fought: z.number().int().optional(),
      company: z.object({ name: z.string(), colour: z.number().int(), men: z.number().int(), plunder: z.boolean() }).optional(),
      barred: z.boolean().optional(),
      scorched: z.boolean().optional(),
      refugees: z.number().int().optional(),
      knights: z.number().int().optional(),
      tourney: z.boolean().optional(),
      rebuild: z.boolean().optional(),
      returned: z.number().int().optional(),
      memorial: z.boolean().optional(),
      mixed: z.boolean().optional(),
      deserters: z.number().int().optional(),
      gang: z.number().int().optional(),
    })
    .optional(),
  /**
   * The beasts that stand about with whoever brought them, by the scene each is drawn in: a horse a cart (`trade.carts` without the wrecks),
   * the horses at the rail by the road, the letter rider's, the inn's, the judge's, the lord's hounds, the wolves at the edge. Each has
   * an id of its own, picked with `select` "beast".
   */
  mounts: z.object({ carts: Kept, riders: Kept, letter: Kept, inn: Kept, court: Kept, hunt: Kept, wolves: Kept }).optional(),
  /**
   * Land and animals (N102): dead cattle and a carcass fire for a murrain, rats at the granary, a blighted crop (X1); oxen at the plough (home
   * lots), horses in a paddock, dogs at their gates and cats on the step (lots, X2); stumps and new fields at the forest edge, scrub on
   * abandoned fields, a flood (X3); fallow strips with sheep (X4); snow lying longer in a cold decade (X6); tracks circling the traps, a bold
   * band (X7); the mine head busy, failing or abandoned, a boom's tents, bad air (X8); wolves at the edge in the snow (X9); crowds at the
   * tavern in rain, at the river in heat, sledding in snow (X10); gates closing at dusk and the night's danger (X11); young trees growing
   * into an orchard, vines, a hedge, or burned (home lots, X12).
   */
  husbandry: z
    .object({
      pest: z.object({ kind: z.string(), dead: z.number().int(), burning: z.boolean() }).optional(),
      cattle: z.number().int(),
      /** The beasts drawn, each a tracked one: its id (picked with `select` "beast"), its home's lot, its hover text, a cow's coat (0..3), dead ones until they are burned. */
      beasts: z.array(z.object({ id: z.string(), kind: z.enum(["cow", "sheep", "ox", "horse", "dog", "cat"]), lot: z.number().int(), tip: z.string(), coat: z.number().int().optional(), young: z.boolean().optional(), dead: z.boolean().optional() })),
      oxen: z.array(z.number().int()),
      horses: z.number().int(),
      dogs: z.array(z.number().int()),
      cats: z.array(z.number().int()),
      stumps: z.boolean().optional(),
      newFields: z.number().int(),
      scrub: z.number(),
      flooded: z.boolean().optional(),
      fallow: z.object({ share: z.number(), strips: z.number().int(), forced: z.boolean() }).optional(),
      snow: z.boolean().optional(),
      climate: z.enum(["cold", "warm"]).optional(),
      wary: z.number().int().optional(),
      bold: z.boolean().optional(),
      mine: z.object({ state: z.enum(["working", "failing", "out"]), boom: z.boolean(), badAir: z.boolean() }).optional(),
      door: z.object({ n: z.number().int(), kind: z.string() }).optional(),
      crowds: z.object({ tavern: z.number().int(), river: z.number().int(), sled: z.number().int() }).optional(),
      night: z.object({ gates: z.boolean(), danger: z.number() }).optional(),
      plantings: z.array(z.object({ kind: z.enum(["orchard", "vineyard", "hedge"]), lot: z.number().int(), grown: z.number(), burned: z.boolean() })),
    })
    .optional(),
  /**
   * Knowledge and the wider world (N103): the schoolroom with children at benches and a reader reading a notice aloud (K1); the library's
   * chained books and copyists (K2); new ways in a field or shop (K3); a locked workshop and an apprentice slipping out (K4); the place's
   * dress colour (K5); candles at the memorial (K6); a patron's statue, painted wall or bard (K7); a healer's sign, queue and herb beds
   * (K8); the craze at the fair (K9); folk who stay home on the black day (K10); an interpreter beside a foreign trader (K11); children at
   * play and chores (F8); apprentices at the bench and a masterpiece (E8); boats, a quay and a ferry (R5); a rider and a letter read aloud
   * (R6); the mapmaker's stall (R8); the crier and the notice board (R9).
   */
  learning: z
    .object({
      school: z.object({ kind: z.enum(["church", "guild", "house"]), pupils: z.number().int() }).optional(),
      readers: z.number(),
      reading: z.boolean().optional(),
      library: z.object({ books: z.number().int(), copyists: z.number().int(), burned: z.boolean() }).optional(),
      ways: z.array(z.string()),
      newWay: z.object({ way: z.string(), scorned: z.boolean() }).optional(),
      locked: z.boolean().optional(),
      slipped: z.object({ caught: z.boolean() }).optional(),
      dress: z.string().optional(),
      drift: z.number(),
      remembering: z.boolean().optional(),
      works: z.array(z.object({ kind: z.enum(["statue", "wall", "song", "book"]), byName: z.string() })),
      healer: z.object({ method: z.enum(["herbs", "prayer", "surgery", "quackery"]), skill: z.number(), queue: z.number().int() }).optional(),
      craze: z.object({ name: z.string(), kind: z.string() }).optional(),
      black: z.object({ stayed: z.number().int() }).optional(),
      interpreter: z.object({ n: z.number().int(), lacking: z.boolean() }).optional(),
      kids: z.object({ play: z.number().int(), water: z.number().int(), geese: z.number().int(), school: z.number().int(), apprenticed: z.number().int() }).optional(),
      bench: z.number().int(),
      masterpiece: z.object({ passed: z.boolean() }).optional(),
      boats: z.object({ fishing: z.number().int(), trade: z.number().int(), ferry: z.boolean(), quay: z.boolean(), sunk: z.boolean(), laid: z.number().int().optional(), idle: z.number().int().optional() }).optional(),
      rider: z.boolean().optional(),
      readAloud: z.boolean().optional(),
      mapmaker: z.object({ places: z.number().int() }).optional(),
      notices: z.number().int(),
      crier: z.boolean().optional(),
    })
    .optional(),
  /**
   * Neighbours, streets and daily life (N104): streets turned rich, poor, foreign or to a trade (B4); the ruin along the road and stones
   * carted (B8); the sign of what the place is known for (B9); the fashion on the rich and the commons (E15); a farmer paying with a sack
   * (E20); friendly or bitter neighbours (V1); boundary stones and staves (V2); a ball chased between villages (V3); the gate and a refugee
   * camp (V4); goods piling at the border and the ban notice (V5); guests with bundles (D4); jugglers, hawkers, a procession, a brawl, a
   * lost child (D6); servants at a rich house (D7); pockmarked survivors and a child with fever (M3); what is on the tables (M4).
   */
  commons: z
    .object({
      quarters: z.array(z.object({ district: z.string(), kind: z.enum(["rich", "poor", "foreign", "trade"]), homes: z.array(z.number().int()), trade: z.string().optional() })),
      ruin: z.object({ name: z.string(), state: z.enum(["empty", "squatters", "beasts", "bandits", "settlers"]), stones: z.number().int(), banner: z.string().optional() }).optional(),
      carted: z.boolean().optional(),
      known: z.object({ by: z.string(), kind: z.string() }).optional(),
      fashion: z.object({ colour: z.string(), cut: z.string(), commons: z.boolean() }).optional(),
      inKind: z.boolean().optional(),
      neighbour: z.object({ name: z.string(), standing: z.number() }).optional(),
      fair: z.object({ friendly: z.boolean() }).optional(),
      quarrel: z.object({ over: z.enum(["pasture", "woods", "stream", "mill"]), how: z.enum(["judged", "fought"]), hurt: z.number().int() }).optional(),
      game: z.object({ kind: z.enum(["football", "tug"]), won: z.boolean() }).optional(),
      gate: z.object({ open: z.boolean(), why: z.string() }),
      camp: z.number().int().optional(),
      took: z.number().int().optional(),
      pile: z.object({ good: z.string(), units: z.number(), by: z.string() }).optional(),
      smuggled: z.boolean().optional(),
      guests: z.number().int(),
      street: z.object({ performers: z.number().int(), hawkers: z.number().int(), procession: z.boolean(), cry: z.string().optional() }).optional(),
      brawl: z.boolean().optional(),
      lost: z.boolean().optional(),
      servants: z.number().int(),
      cruel: z.number().int(),
      stole: z.boolean().optional(),
      scarred: z.number().int(),
      fevers: z.number().int(),
      diet: z.object({ poor: z.string(), rich: z.string(), tavern: z.string(), lean: z.number(), fast: z.boolean() }).optional(),
    })
    .optional(),
  /**
   * Where people eat and drink besides the inns (N127): homes that keep a table, by what they are, and shut when there is nothing to cook;
   * how the place loves its food (0 like anywhere, 1 fond of it, 2 famous for it) and the dish it is known for.
   */
  table: z
    .object({
      love: z.number().int(),
      dish: z.string(),
      houses: z.array(z.object({ lot: z.number().int(), kind: z.enum(["alehouse", "cookshop", "tavern", "eating_house", "coffee_house"]), shut: z.boolean().optional() })),
    })
    .optional(),
  /**
   * Everything needs something (N105): woodpiles by the doors (home lots, 0..3), hay ricks in the fields (0..4), homes worn, failing or fallen
   * in by part (0 sound .. 3 fallen) with what the roof is (thatch, shingle, slate, tile) and a ladder where a mend is under way; the street
   * lamps out for want of oil, cold hearths in winter, a cold forge, hungry beasts; the pier's deck and piles (planks gone, down), carts
   * worn or with a wheel off, and the share of households in rags. Fourth cut: hides on frames and tan pits, washing on the line, the ash
   * heap, the share barefoot, tarred and wormy homes, mice by the stores, masters' gilt signs and shops shut for fraud (by building).
   */
  needs: z
    .object({
      woodpiles: z.array(z.object({ lot: z.number().int(), size: z.number().int() })),
      hay: z.number().int(),
      dark: z.boolean().optional(),
      cold: z.boolean().optional(),
      forgeCold: z.boolean().optional(),
      hungry: z.boolean().optional(),
      homes: z.array(z.object({ lot: z.number().int(), frame: z.number().int(), walls: z.number().int(), roof: z.number().int(), roofOf: z.string(), mending: z.boolean().optional() })),
      pier: z.object({ deck: z.number().int(), piles: z.number().int(), down: z.boolean().optional() }).optional(),
      carts: z.array(z.object({ band: z.number().int(), broken: z.boolean().optional() })).optional(),
      ragged: z.number().int().optional(),
      tannery: z.object({ frames: z.number().int(), pits: z.number().int() }).optional(),
      washing: z.array(z.number().int()).optional(),
      ash: z.boolean().optional(),
      barefoot: z.number().int().optional(),
      tarred: z.array(z.number().int()).optional(),
      worm: z.array(z.number().int()).optional(),
      mice: z.number().int().optional(),
      masters: z.array(z.number().int()).optional(),
      shut: z.array(z.number().int()).optional(),
    })
    .optional(),
  /**
   * What is put up for an occasion and taken down after it (N122), as far as its crew have got: stalls for the market, trestles and bunting
   * for a feast, a fair's tents, a tournament's lists, a platform, a barricade, wedding tables. On a scene's ground (`spot`) or before a
   * building; `up` is how much of it stands (0.25 to 1). Sent, though empty, wherever the server knows; without it things stand on their day.
   */
  raised: z.array(z.object({ kind: z.enum(["stalls", "feast", "tents", "lists", "platform", "barricade", "trestles"]), what: z.string().optional(), spot: z.string().optional(), building: z.number().int().optional(), up: z.number() })).optional(),
});
export type Locale = z.infer<typeof LocaleSchema>;

export type WallMaterial = "plank" | "plaster" | "stone";
export type RoofMaterial = "thatch" | "shingle";
/** gable: two slopes and gable ends; hip: four slopes; flat: a flat roof behind a parapet; round: a yurt's drum and cone. */
export type RoofForm = "gable" | "hip" | "flat" | "round";

export interface BuildShape {
  /** Whether this shape recolours the building (true only when styles.ts didn't already give it its materials). */
  materials: boolean;
  /** The style's name (the culture template it came from, or the land's fallback). */
  id: string;
  /** Walls rebuilt in this material (null: the template's own). */
  walls: WallMaterial | null;
  /** The ground floor in another material than the storey above (imperial stone under stucco), or null for the same. */
  base: WallMaterial | null;
  /** Roof re-laid in this material (null: the template's own). */
  roof: RoofMaterial | null;
  form: RoofForm;
  /** The roof's rise over half the building's depth. */
  pitch: number;
  /** The walls' height (tiles; a person is 1¼). */
  wallH: number;
  /** How far the eaves reach past the walls. */
  overhang: number;
  /** The walls' tint, multiplied into their art, and a gain over 1 for whitewash. */
  wallTint: string;
  wallGain: number;
  /** A shingle roof's colour (slate, terracotta, moss...) and a thatch roof's (weathered or fresh straw). */
  shingleTint: string;
  thatchTint: string;
  /** A stone footing showing above the ground (tiles), and its colour. */
  plinth: number;
  plinthTint: string;
  /** The floor raised on posts this high (the marsh), 0 for none. */
  stilts: number;
  /** An accent colour: a yurt's band, the parapet's coping. */
  trim: string;
}

type Base = Omit<BuildShape, "id" | "materials">;

/** Each culture's way of building, before the land and its wealth change it. */
const CULTURES: Record<string, Base> = {
  // Low, thick stone houses under steep slate, built against the wind.
  highland: { walls: "stone", roof: "shingle", base: null, form: "gable", pitch: 1.05, wallH: 1.65, overhang: 0.1, wallTint: "#ebe6dc", wallGain: 1.04, shingleTint: "#7c8894", thatchTint: "#b3a586", plinth: 0.12, plinthTint: "#5d5b5f", stilts: 0, trim: "#3c4f6b" },
  // Half-timbered plaster and thatch along the rivers: the old look, kept.
  river: { walls: null, roof: null, base: null, form: "gable", pitch: 0.8, wallH: 2, overhang: 0.2, wallTint: "#ffffff", wallGain: 1, shingleTint: "#8a5a3c", thatchTint: "#ffffff", plinth: 0.06, plinthTint: "#6e6c70", stilts: 0, trim: "#5a7a4a" },
  // Whitewashed walls under low terracotta hipped roofs, against the sun.
  coastal: { walls: "plaster", roof: "shingle", base: null, form: "hip", pitch: 0.5, wallH: 2, overhang: 0.24, wallTint: "#fbf6ea", wallGain: 1.14, shingleTint: "#cf6a3e", thatchTint: "#d8c48e", plinth: 0.1, plinthTint: "#d6cdbb", stilts: 0, trim: "#2a6b8a" },
  // Dark log walls, steep mossy shakes and deep eaves under the trees.
  forest: { walls: "plank", roof: "shingle", base: null, form: "gable", pitch: 1.12, wallH: 1.85, overhang: 0.3, wallTint: "#a5764e", wallGain: 1, shingleTint: "#5a6640", thatchTint: "#9a8c66", plinth: 0.1, plinthTint: "#4f4d50", stilts: 0, trim: "#3a5a2a" },
  // Felt yurts for homes; flat-roofed mud-brick for the rest.
  steppe: { walls: "plaster", roof: "shingle", base: null, form: "flat", pitch: 0, wallH: 1.9, overhang: 0, wallTint: "#d8a868", wallGain: 1, shingleTint: "#b08a58", thatchTint: "#c8aa70", plinth: 0.06, plinthTint: "#9a7a50", stilts: 0, trim: "#a83a2a" },
  // Tall cream stucco under red-tiled hipped roofs on stone footings.
  imperial: { walls: "plaster", roof: "shingle", base: "stone", form: "hip", pitch: 0.55, wallH: 2.35, overhang: 0.16, wallTint: "#f4ddb0", wallGain: 1.06, shingleTint: "#b5452c", thatchTint: "#c9b27a", plinth: 0.28, plinthTint: "#bdb6aa", stilts: 0, trim: "#8a2a2a" },
};

/** A culture this doesn't know is built the way its land suggests. */
/** The cultures whose poorer homes go thatched. */
const THATCHED = new Set(["highland", "river", "forest", "coastal"]);

const BY_LAND: Record<string, string> = { hills: "highland", forest: "forest", coast: "coastal", marsh: "coastal", plains: "river", valley: "river", desert: "steppe", snow: "forest", mountain: "highland", steppe: "steppe", moor: "highland", jungle: "forest", volcanic: "imperial", badlands: "steppe", lakeland: "river" };

/** What the harder lands make of every people's houses (N133): a form, more or less of each measure, and the colour of the stone or earth to hand. */
const BY_NEED: Record<string, { form?: RoofForm; wallH?: number; pitch?: number; overhang?: number; plinth?: number; stilts?: number; walls?: WallMaterial; roof?: RoofMaterial; wall?: string; thatch?: string; shingle?: string }> = {
  // Flat roofs to sleep on, no eaves, high blank walls that shade the lane.
  desert: { form: "flat", wallH: 0.25, overhang: -1, walls: "plaster", wall: "#e2b478" },
  badlands: { form: "flat", wallH: 0.1, overhang: -1, plinth: 0.2, walls: "stone", wall: "#d08a5c" },
  // Roofs that snow slides off, low walls that keep the warmth.
  snow: { form: "gable", wallH: -0.15, pitch: 0.4, overhang: 0.14, plinth: 0.2, walls: "plank" },
  // A high stone footing against the slope and the drifts, wide eaves over the hay.
  mountain: { form: "gable", wallH: 0.1, pitch: -0.15, overhang: 0.18, plinth: 0.45, walls: "stone" },
  // Low, thick and rounded against the wind.
  moor: { form: "hip", wallH: -0.4, pitch: 0.1, overhang: 0.02, walls: "stone", roof: "thatch", thatch: "#a08a66" },
  // Off the wet ground, under a roof as big again as the house.
  jungle: { form: "hip", wallH: -0.1, pitch: 0.55, overhang: 0.32, stilts: 0.7, walls: "plank", roof: "thatch", thatch: "#a9b070" },
  // Sun-dried brick and sods: low, with a shallow roof the grass grows over.
  steppe: { form: "gable", wallH: -0.15, pitch: -0.2, overhang: 0.02 },
  volcanic: { plinth: 0.3, overhang: -0.04, walls: "stone", wall: "#7a747c" },
  lakeland: { overhang: 0.08, stilts: 0.5 },
};

export const SHAPE_STYLES = Object.keys(CULTURES);

export type BuildingRole = "home" | "civic" | "work" | "other";

/** What a building is for, by its kind: homes, the place's great buildings, workshops and barns, and the rest (stalls, tents, carts). */
export function roleOf(kind: string | undefined): BuildingRole {
  const k = kind ?? "house";
  if (k === "house" || k === "hut") return "home";
  if (["hall", "palace", "castle", "temple", "guildhall", "barracks", "manor", "inn"].includes(k) || isGreat(k)) return "civic";
  if (["smithy", "farm", "granary", "mine"].includes(k)) return "work";
  return "other";
}

const SIZE_BONUS: Record<string, number> = { hamlet: -0.15, village: -0.05, town: 0.05, city: 0.15, capital: 0.25 };

/** How grand a place is: its wealth, lifted by its size (0..~1.2). */
export const standingOf = (l: Locale): number => l.wealth + (SIZE_BONUS[l.size] ?? 0);

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967295;
}

/** A colour scaled towards black (k < 1) or white (k > 1), as hex. */
export function shade(hex: string, k: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  const n = m ? parseInt(m[1]!, 16) : 0xffffff;
  const ch = (s: number) => {
    const c = (n >> s) & 255;
    const v = k <= 1 ? c * k : c + (255 - c) * (k - 1);
    return Math.max(0, Math.min(255, Math.round(v)));
  };
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, "0")}`;
}

export interface StyledBuilding {
  id: number | string;
  kind?: string;
  /** The template it wears (a market's stalls and a camp's tents keep theirs). */
  template?: string;
}

/**
 * The style a building is built in, or null to draw it as its template has it (no locale; a stall, tent or cart).
 * `key` makes the per-building variation stable across visits (the map and the building's id).
 */
export function shapeFor(locale: Locale | null | undefined, b: StyledBuilding, key = String(b.id)): BuildShape | null {
  if (!locale) return null;
  const role = roleOf(b.kind);
  // `<template>~<style>`: styles.ts has dressed it already; another people's hold (`~dwarf`) keeps the plain shape.
  const [template, look] = (b.template ?? "").split("~");
  if (look && !look.includes(".")) return null;
  const id = CULTURES[locale.culture] ? locale.culture : (BY_LAND[locale.terrain] ?? "river");
  const yurt = id === "steppe" && role === "home";
  if (role === "other" || template === "market" || template === "camp" || (template === "tent" && !yurt)) return null;
  const s: BuildShape = { id, materials: !look, ...CULTURES[id]! };
  const standing = standingOf(locale);
  const poor = standing < 0.42;
  const rich = standing > 0.66;
  if (locale.colours?.[0]) s.trim = locale.colours[0];

  // ---- the land ----
  if (locale.terrain === "marsh") {
    if (role === "civic") s.plinth = Math.max(s.plinth, 0.35);
    else s.stilts = 0.45;
    if (role !== "civic" && s.walls !== "stone") s.walls = "plank";
  }
  if (locale.terrain === "hills") {
    s.plinth = Math.max(s.plinth, 0.3);
    s.pitch += 0.1;
  }
  if (locale.terrain === "forest") {
    s.overhang += 0.1;
    if (role === "home" && s.walls === "plaster" && !rich) s.walls = "plank";
  }
  if (locale.terrain === "coast") {
    s.wallGain += 0.06;
    s.pitch = Math.max(0.35, s.pitch - 0.05);
  }

  const need = BY_NEED[locale.terrain];

  // ---- what the building is for, and how well the place lives ----
  if (role === "home") {
    if (id === "steppe") {
      s.form = "round";
      s.wallH = 1.25;
      s.pitch = 0.55;
      s.overhang = 0.08;
      s.walls = null;
      s.base = null;
      s.wallTint = "#ece2cc";
      s.stilts = 0;
      s.plinth = 0.04;
    } else if (poor || (THATCHED.has(id) && hash(`${key}:thatch`) < Math.min(0.7, (0.62 - standing) * 1.6))) {
      // A poor place's homes, and in middling places some of them: lower, thatched, plainer.
      s.wallH -= 0.2;
      if (id !== "imperial" && id !== "steppe") s.roof = "thatch";
      if (s.form === "hip" && id !== "imperial") s.form = "gable";
      if (id === "river") s.walls = "plank";
      s.base = null;
    } else if (rich) {
      s.wallH += 0.35;
      if (s.walls === "plank" && id !== "forest") s.walls = "plaster";
      if (id === "river" && hash(`${key}:tile`) < 0.5) s.roof = "shingle";
    }
  } else if (role === "civic") {
    const great = b.kind !== "inn" && b.kind !== "barracks";
    s.wallH += great ? 0.55 : 0.3;
    if (great && id !== "steppe" && id !== "coastal") s.walls = "stone";
    if (s.walls === s.base) s.base = null;
    if (s.roof === "thatch" || (id === "river" && great)) s.roof = "shingle";
    s.plinth = Math.max(s.plinth, great ? 0.3 : 0.16);
    s.stilts = 0;
  } else {
    // Workshops and barns: a smithy stays stone; a barn is boards, thatched where the place is poor or rustic.
    if (b.kind === "smithy") s.walls = "stone";
    else if (id !== "steppe") s.walls = "plank";
    s.base = null;
    if ((b.kind === "farm" || b.kind === "granary") && (poor || id === "river")) s.roof = "thatch";
    if (b.kind === "farm" || b.kind === "granary") s.wallTint = id === "steppe" ? s.wallTint : shade(s.wallTint, 0.95);
  }

  // ---- what a hard land leaves no choice in (a felt tent goes anywhere) ----
  if (need && s.form !== "round") {
    s.form = need.form ?? s.form;
    s.wallH += need.wallH ?? 0;
    s.pitch = Math.max(s.form === "flat" ? 0 : 0.35, s.pitch + (need.pitch ?? 0));
    if (s.form !== "flat" && s.pitch < 0.5) s.pitch = 0.5;
    s.overhang = Math.max(0, s.overhang + (need.overhang ?? 0));
    s.plinth = Math.max(s.plinth, need.plinth ?? 0);
    if (need.stilts) s.stilts = role === "civic" ? need.stilts * 0.5 : need.stilts;
    if (need.walls && !(role === "civic" && need.walls === "plank")) s.walls = need.walls;
    if (need.roof && role !== "civic") s.roof = need.roof;
    if (need.wall) s.wallTint = need.wall;
    if (need.thatch) s.thatchTint = need.thatch;
    if (need.shingle) s.shingleTint = need.shingle;
    s.base = null;
  }

  // ---- each building its own: a little taller or lower, steeper or shallower, darker or lighter ----
  const u = (k: string) => hash(`${key}:${k}`) - 0.5;
  if (role === "home") s.wallH += u("h") * 0.24;
  if (s.form === "gable" || s.form === "hip") s.pitch = Math.max(0.3, s.pitch + u("p") * 0.16);
  const tone = 1 + u("t") * 0.14;
  const stone = need?.wall && s.form !== "round" ? shade(need.wall, tone) : null;
  s.wallTint = shade(s.wallTint, tone);
  s.shingleTint = shade(s.shingleTint, 1 + u("r") * 0.18);
  s.thatchTint = shade(s.thatchTint, 1 + u("r") * 0.12);
  s.wallH = Math.max(1.2, Math.min(3, s.wallH));
  if (!s.materials && s.form !== "round") {
    // styles.ts chose the materials: no tile swaps, and only the per-building tone, never the culture's tints.
    s.walls = s.roof = s.base = null;
    // But for a land whose earth or stone has a colour of its own.
    s.wallTint = locale.terrain === "badlands" && stone ? stone : shade("#ffffff", Math.min(1, tone));
    s.wallGain = 1;
    s.shingleTint = s.thatchTint = shade("#ffffff", Math.min(1, 1 + u("r") * 0.18));
  }
  // A castle or a palace is stone under slate whatever its people build their own houses of (N135).
  if ((b.kind === "castle" || b.kind === "palace") && s.form !== "round") {
    s.walls = "stone";
    s.roof = "shingle";
    s.base = null;
    s.wallH = 3;
    s.stilts = 0;
    s.wallTint = stone ?? (b.kind === "palace" ? "#f1ebdd" : "#d9d5cb");
    s.shingleTint = b.kind === "palace" ? "#6f8f86" : "#76839a";
  }
  return s;
}

const WALL_RE = /^buildings\/(plank|plaster|stone|log|white|daub|ochre|brick|sand|darkstone|skin)_(l|m|r|win|side|gable)$/;
const ROOF_RE = /^buildings\/(thatch|shingle|reed|slate|tile|turf|bark|hide)_(top|mid|near)_(l|m|r)$/;

/** A wall or roof tile in the style's materials (anything else unchanged): `plank_win` → `stone_win`, `thatch_top_l` → `shingle_top_l`. */
export function restyleFrame(frame: string, s: BuildShape | null): string {
  if (!s) return frame;
  const w = s.walls ? WALL_RE.exec(frame) : null;
  if (w) return `buildings/${s.walls}_${w[2]}`;
  const r = s.roof ? ROOF_RE.exec(frame) : null;
  if (r) return `buildings/${s.roof}_${r[2]}_${r[3]}`;
  return frame;
}

/** The door that goes with the walls: a stone house gets the stone doorway, a timber one the wooden door (barn doors stay). */
export function restyleDoor(door: string, s: BuildShape | null): string {
  if (!s?.walls) return door;
  if (s.walls === "stone" && door === "buildings/door_wood") return "buildings/door_stone";
  if (s.walls !== "stone" && door === "buildings/door_stone") return "buildings/door_wood";
  return door;
}

/** Is this roof tile shingle (tinted by the style) or thatch (tinted only a little)? */
export const isShingle = (frame: string): boolean => frame.startsWith("buildings/shingle_");
