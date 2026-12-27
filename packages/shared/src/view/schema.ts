/**
 * The view protocol (G5): what the server (the brain) sends an engine adapter, and what the adapter sends back.
 * Defined once here in zod; TypeScript types come from `z.infer`, and `npm run schema` writes JSON Schema to
 * protocol/schema/ for Unity (C#) and Unreal (C++) adapters. The rule of the line: an adapter decides how to
 * show something, never what is true or allowed.
 */
import { z } from "zod";
import { ScapeInputSchema } from "./sound.js";
import { LocaleSchema } from "./shapes.js";

/** Bumped when a message changes shape; the server refuses a client with another version. */
export const PROTOCOL_VERSION = 1;

const Point = z.object({ x: z.number(), y: z.number() });

// ---------- intents (adapter → server) ----------

export const IntentSchema = z.discriminatedUnion("t", [
  z.object({ t: z.literal("hello"), version: z.number().int(), view: z.object({ w: z.number().int(), h: z.number().int() }), engine: z.string() }),
  z.object({ t: z.literal("view"), w: z.number().int().optional(), h: z.number().int().optional(), hidden: z.boolean().optional() }),
  z.object({ t: z.literal("step"), dx: z.union([z.literal(-1), z.literal(0), z.literal(1)]), dy: z.union([z.literal(-1), z.literal(0), z.literal(1)]) }),
  z.object({ t: z.literal("moveTo"), x: z.number().int(), y: z.number().int() }),
  z.object({ t: z.literal("click"), x: z.number().int(), y: z.number().int() }),
  z.object({ t: z.literal("interact") }),
  z.object({ t: z.literal("fight") }),
  z.object({ t: z.literal("flee") }),
  z.object({ t: z.literal("say"), mode: z.string(), text: z.string().max(500) }),
  z.object({ t: z.literal("act"), action: z.string(), args: z.record(z.string(), z.unknown()).optional() }),
  /** Open a dialog (train, wares, repair, give, favour, order, steal, ability, craft) or close it (null). */
  z.object({ t: z.literal("panel"), panel: z.string().nullable(), arg: z.string().optional() }),
  /** Pick something in a panel (the realm map's place), or one of a place's beasts in the view (`beast`, by the id in `locale.husbandry.beasts`). */
  z.object({ t: z.literal("select"), what: z.string(), id: z.string().nullable() }),
  z.object({ t: z.literal("close") }),
  z.object({ t: z.literal("answer"), prompt: z.string(), option: z.string() }),
  z.object({ t: z.literal("time"), flow: z.boolean() }),
  z.object({ t: z.literal("simulate"), speed: z.enum(["off", "slow", "normal", "fast", "days"]) }),
  z.object({ t: z.literal("cancel") }),
  z.object({ t: z.literal("newGame") }),
]);
export type Intent = z.infer<typeof IntentSchema>;

// ---------- the frame: what to draw ----------

/**
 * N95 step 5: how a creature's body is put together, for kinds the world makes while it runs: a body plan, the art it is drawn from, a
 * tint, a size and a few features the adapter adds (horns, a glow, eyes in the dark, thorns, wings, frost, bones). A never-seen kind still
 * draws as something sensible.
 */
export const BODY_PLANS = ["four_legged", "crawler", "winged", "serpent", "person", "spirit"] as const;
export const FORM_BASES = ["wolf", "bear", "boar", "spider", "horse", "beast"] as const;
export const FORM_FEATURES = ["horns", "glow", "eyes", "thorns", "wings", "frost", "bones"] as const;
export const FormSchema = z.object({
  body: z.enum(BODY_PLANS),
  base: z.enum(FORM_BASES),
  tint: z.string().regex(/^#[0-9a-f]{6}$/i).optional(),
  size: z.number().min(0.5).max(3),
  features: z.array(z.enum(FORM_FEATURES)).max(4),
  /** The colour of its glow, eyes or frost (absent: the adapter's own). */
  glow: z.string().regex(/^#[0-9a-f]{6}$/i).optional(),
});
export type Form = z.infer<typeof FormSchema>;

export const ActorSchema = z.object({
  id: z.string(),
  kind: z.enum(["player", "npc", "folk", "traveller", "creature", "companion", "plant"]),
  x: z.number(),
  y: z.number(),
  facing: z.enum(["n", "e", "s", "w"]).optional(),
  /** The stand (`frame.stands`) they are at: they belong on its own point, facing its way, and its thing is not drawn with them. */
  at: z.string().optional(),
  /** `sprite` is an art id (art.ts); the adapter maps it to its own art. */
  look: z.object({
    sprite: z.string(),
    tint: z.string().optional(),
    trim: z.string().optional(),
    size: z.number().optional(),
    /** How many of them there are, for a herd or a flock that moves as one (N116). */
    herd: z.number().int().optional(),
    /** Who this is, for engines that build a body from parts (all optional; an adapter that does not need them ignores them). Species id: human, elf, dwarf, halfling, orc for people; wolf, deer, goblin... for creatures. */
    species: z.string().optional(),
    /** "f" or "m" (absent: the adapter picks from the id). */
    sex: z.enum(["f", "m"]).optional(),
    /** Age band: child, adult, elder, venerable. */
    age: z.enum(["child", "adult", "elder", "venerable"]).optional(),
    /** Social class (slave ... royal) for townsfolk. */
    cls: z.string().optional(),
    /** Job or role (smith, innkeeper, guard, farmer, child...). */
    job: z.string().optional(),
    /** Culture template of the place (highland, river, coastal, forest, steppe, imperial): sets the style of dress. */
    culture: z.string().optional(),
    /** What a life has left on the body (N93): mourning, crutch, eye_patch, one_hand, blind, scar, stoop, stick, veteran, ragged; fine_coat (N97 G4). */
    life: z.array(z.string()).optional(),
    /** N95 step 5: a creature's made body (a kind the world made, or any with a `look`): drawn from `base` art, scaled, with features. */
    form: FormSchema.optional(),
    /** N95: the strongest lasting feeling, when it is felt: its kind (any the world knows, made ones too) and the colour of its mark over the head. */
    feeling: z.object({ kind: z.string(), colour: z.string() }).optional(),
    /** Inner life (N98): strain 0..1 (a slumped walk, a darker face), tags (drunk, red_nose, mad, holy_mad, raving, holy_symbol, lapsed, oathbreaker) and the friend (an actor id) they walk with. */
    mind: z.object({ strain: z.number(), tags: z.array(z.string()), with: z.string().optional() }).optional(),
    /** Family likeness (N98 M1): hair (0..7), build (-1 slight .. 1 broad) and nose (0..2), shared down the family line. */
    kin: z.object({ hair: z.number().int(), build: z.number(), nose: z.number().int() }).optional(),
    /** What they hold in the scene they have a part in: spear, bow, banner, ledger, basket, sack, torch, bell, scroll, bucket, staff... */
    hold: z.string().optional(),
    /** The colour of the banner or the coat they carry it for. */
    holdColour: z.string().optional(),
    /** On horseback. */
    mount: z.boolean().optional(),
    /** What a traveller has with them on the road: a cart, a coach, a hand cart, a pack horse. */
    cart: z.string().optional(),
    /** The horses under them or before their cart: each one's id (`select` "beast") and hover text. */
    beasts: z.array(z.object({ id: z.string(), tip: z.string() })).optional(),
    /** The clothes they have put on, one word for the outfit: linen, wool, cloak, fur. Absent: what they always wear. */
    wear: z.string().optional(),
    /** Lying down (knocked out, abed, on a bier). */
    lying: z.boolean().optional(),
    /** Trading blows with whoever is in front of them (N110). */
    fight: z.boolean().optional(),
    /** What they are seen to do, one word for the move (server view/act.ts): forge, wash, hoe, sell, sit, sleep, juggle... Absent: nothing in particular. */
    act: z.string().optional(),
    /**
     * What the weapon, tool or staff in their hand is like, where the game knows: the kind of item ("iron sword"), its tier (G..SSS), how worn it
     * is (0..1), the colour of its material when that is not the plain metal of its tier, the school worked into it and how strongly (1..3), and its name once it has earned one.
     */
    make: z.object({ item: z.string(), tier: z.string().optional(), worn: z.number().optional(), metal: z.string().optional(), school: z.string().optional(), power: z.number().optional(), name: z.string().optional() }).optional(),
  }),
  label: z.string().nullable(),
  /** What to show when the actor is far (e.g. "[caravan]"), or null to show nothing. */
  shortLabel: z.string().nullable().optional(),
  tip: z.string(),
  hp: z.number().optional(),
  flags: z.array(z.enum(["hostile", "dead", "unconscious", "engaged", "quest", "busy", "inside", "noble", "lowborn"])),
  /** The tiles to animate through (no pathfinding in the adapter). */
  route: z.array(Point).optional(),
});
export type Actor = z.infer<typeof ActorSchema>;

export const PatchSchema = z.object({
  key: z.string(),
  x0: z.number().int(),
  y0: z.number().int(),
  w: z.number().int(),
  h: z.number().int(),
  /** Indices into TERRAIN_IDS, row by row. */
  ground: z.array(z.number().int()),
  /** Indices into OBJECT_IDS (0 = nothing), row by row. */
  objects: z.array(z.number().int()),
  /** The land's height (G7 Part B), eighths of a tile, row by row; drawing only. Absent: flat. */
  height: z.array(z.number().int().min(0).max(40)).optional(),
  /** The land's relief for the 3D client: the same unit as `height` but up to 255 (valleys, hills of tens of metres). Absent: use `height`. */
  relief: z.array(z.number().int().min(0).max(255)).optional(),
  /** The plant on each tile (N129), row by row: a kind's place in FLORA from 1, or 0. It says which tree a tree is, which crop the reeds of a field are, and what grows on open ground. Absent: draw the plain tree and reeds. */
  flora: z.array(z.number().int().min(0)).optional(),
  /** A second plant or thing lying on each tile (ferns under a tree, a log, stones), numbered as `flora` is. It stops nobody. */
  under: z.array(z.number().int().min(0)).optional(),
  /** The kind of land the patch lies in (LAND_LOOKS), for the colour of its grass and soil. */
  land: z.string().optional(),
});
export type Patch = z.infer<typeof PatchSchema>;

export const BuildingSchema = z.object({
  id: z.number().int(),
  x: z.number(),
  y: z.number(),
  w: z.number(),
  h: z.number(),
  kind: z.string(),
  color: z.string(),
  lit: z.boolean(),
  label: z.string(),
  tip: z.string(),
  /** The template it is dressed in (templates.json, G6); an adapter without it picks by `templateFor`. */
  template: z.string().optional(),
  /** Its door's tile, if it has one. */
  door: Point.nullable().optional(),
  /** Smoke from its chimney (N31): someone home with a fire lit, in the cold months or after dark. */
  smoke: z.boolean().optional(),
  /** How it is built (Unity client): the architecture of the town's culture (a culture template id: highland, river, coastal, forest, steppe, imperial). Absent: the client's default. */
  style: z.string().optional(),
});
const SpotSchema = z.object({ x: z.number().int(), y: z.number().int(), w: z.number().int(), h: z.number().int() });
/** Where each scene of the place has its ground (stage.ts `layStage`), and the line of its ditch or palisade in free runs. */
export const StageSchema = z.object({
  spots: z.record(z.string(), SpotSchema),
  ring: z.array(z.object({ x0: z.number().int(), y0: z.number().int(), x1: z.number().int(), y1: z.number().int(), side: z.enum(["n", "e", "s", "w"]) })),
  walled: z.boolean().optional(),
});

/**
 * A building in the place's whole plan: where it stands and what it is, for every building of the place (not only the ones in view).
 * What an adapter lays out round the town (a mill, carts, a fair, crowds) is placed from this, so it stays put while the player walks.
 */
export const PlanBuildingSchema = BuildingSchema.pick({ id: true, x: true, y: true, w: true, h: true, kind: true, door: true }).extend({
  /**
   * How it is built (houses.ts, N133), for a client with models of its own: what walls and roof are of, the roof's form, the walls' height,
   * the roof's pitch, its eaves, the footing and the posts under the floor (tiles), a second storey, and the land's own colours.
   */
  look: z
    .object({
      wall: z.string(),
      roof: z.string(),
      form: z.enum(["gable", "hip", "flat", "round"]),
      h: z.number(),
      pitch: z.number(),
      eave: z.number(),
      plinth: z.number(),
      stilts: z.number(),
      two: z.literal(true).optional(),
      tint: z.string().optional(),
      roofTint: z.string().optional(),
    })
    .optional(),
});
export type PlanBuilding = z.infer<typeof PlanBuildingSchema>;
export const LightSchema = z.object({ id: z.string(), x: z.number(), y: z.number(), kind: z.enum(["window", "lamp", "fire", "torch", "forge", "magic"]), on: z.boolean() });
export const SignSchema = z.object({ id: z.string(), x: z.number(), y: z.number(), text: z.string(), kind: z.enum(["exit", "place"]) });
/** A mark on a place's map (N31): what happened there, drawn over the ground and buildings; `label` on hover. */
export const MARK_KINDS = ["burned", "ruin", "scaffold", "grave", "stall_empty", "banner", "guards", "boarded", "memorial", "war_grave", "notice", "sabotaged", "gibbet", "burning"] as const;
export const MarkSchema = z.object({ id: z.string(), kind: z.enum(MARK_KINDS), x: z.number(), y: z.number(), w: z.number(), h: z.number(), label: z.string().optional(), colour: z.string().optional() });
export type Mark = z.infer<typeof MarkSchema>;
export const ChatterSchema = z.object({ a: z.string(), b: z.string(), lines: z.tuple([z.string(), z.string()]), hot: z.boolean(), bow: z.boolean() });

/** A kind the world made (N95): its type (emotions, traits, creatures, weapons), id, name, the day it appeared and why. */
export const MadeKindSchema = z.object({ type: z.string(), id: z.string(), name: z.string(), born: z.number(), cause: z.string() });
export type MadeKind = z.infer<typeof MadeKindSchema>;

/**
 * Something people work or sit at outdoors, in its place all day (server view/stands.ts). `x`, `y`: where whoever is at it stands, in tiles
 * as an actor's are; `face`: the way they face, with the thing itself just before them (a stool is under them). A `stall` is one of the
 * market's five, on the stage's `stalls` ground.
 */
export const StandSchema = z.object({
  id: z.string(),
  kind: z.enum(["anvil", "bench", "trestle", "table", "cauldron", "tub", "loom", "wheel", "desk", "stump", "stool", "counter", "stall"]),
  x: z.number(),
  y: z.number(),
  face: z.enum(["n", "e", "s", "w"]),
});
export type Stand = z.infer<typeof StandSchema>;
export type Facing = Stand["face"];

export const FrameSchema = z.object({
  map: z.object({
    id: z.string(),
    name: z.string(),
    kind: z.enum(["place", "road"]),
    w: z.number().nullable(),
    h: z.number().nullable(),
    /**
     * The place's locale (G8 locality), for how its buildings are built: its culture template, its land (valley, hills, forest,
     * plains, coast, marsh), how well it lives (wealth 0..1, from prosperity), its size (hamlet..capital) and its culture's
     * colours. Read by the Unity builder (LocaleArch.cs) and the web view (shapes.ts). Absent on the road, inside a building,
     * or where there is no realm.
     */
    locale: LocaleSchema.optional(),
    /** The room the player is in (N118), laid on the land where its building stands. */
    room: z
      .object({
        x0: z.number().int(),
        y0: z.number().int(),
        x1: z.number().int(),
        y1: z.number().int(),
        ground: z.enum(["earth", "boards", "stone"]).optional(),
        /** What the building is (house, inn, smithy, temple...), its trade, how well it lives (0 poor .. 3 rich) and which floor this is: for a view that furnishes it. */
        house: z.object({ kind: z.string(), style: z.string().optional(), trade: z.string().optional(), wealth: z.number().int(), floor: z.number().int() }).optional(),
        /** Its rooms by what each is for, and every piece of furniture by its own kind (generate.ts; the patches only say what it looks most like), in the room's own tiles. */
        rooms: z.array(z.object({ kind: z.string(), x: z.number().int(), y: z.number().int(), w: z.number().int(), h: z.number().int() })).optional(),
        things: z.array(z.object({ kind: z.string(), x: z.number().int(), y: z.number().int() })).optional(),
      })
      .optional(),
  }),
  box: z.object({ x0: z.number(), y0: z.number(), x1: z.number(), y1: z.number() }),
  patches: z.array(PatchSchema).optional(),
  buildings: z.array(BuildingSchema).optional(),
  lights: z.array(LightSchema).optional(),
  /**
   * Present: `buildings` and `lights` are only the ones new or changed (by id), and these are the ids gone from view (a busy town
   * has dozens of buildings in view, and a step moves the view). Absent: `buildings` and `lights` are the whole lists.
   */
  drop: z.object({ buildings: z.array(z.number()), lights: z.array(z.string()) }).optional(),
  signs: z.array(SignSchema).optional(),
  /** The place's whole plan (every building, by id = its index), whole, when it changes; empty on the road or inside. */
  plan: z.array(PlanBuildingSchema).optional(),
  /**
   * The stage (stage.ts): the free ground each of the place's scenes (`map.locale`) is laid out on, by scene id, and the line a ditch or a
   * palisade follows round the place; whole, when it changes. Null on the road, inside and in a place's woods or mine.
   */
  stage: StageSchema.nullable().optional(),
  /**
   * What stands about in the place's yards, lanes and squares today (dressing.ts, N133): the names of the things once (propKinds.ts), then a
   * row for each: which name, x and y of its middle in tiles, its turn (radians, 0: facing south) and its size. Whole, when it changes; null
   * where there is none (the road, a room). For drawing only.
   */
  dressing: z.object({ kinds: z.array(z.string()), at: z.array(z.array(z.number())) }).nullable().optional(),
  /** What stands ready to be worked at in the place today, whole, when it changes; empty where there is none (the road, a room). */
  stands: z.array(StandSchema).optional(),
  /** What there is to hear (N29): the plain facts `soundscape()` (sound.ts) turns into beds and spots; sent when they change. */
  sound: ScapeInputSchema.optional(),
  /** The place's marks (N31), whole, when they change. */
  marks: z.array(MarkSchema).optional(),
  /**
   * N95 step 7: the newest kinds the world made while it ran (feelings, traits, creatures the director or the world invented), whole,
   * when they change. The adapter shows a banner for one it has not seen before.
   */
  made: z.array(MadeKindSchema).optional(),
  /**
   * `upsert`: actors new or changed in more than their place (whole). `move`: actors that only moved, as compact
   * `[id, x, y]` (a busy town moves hundreds a minute). `routes`: the tiles to walk through for some of the movers.
   */
  actors: z.object({
    upsert: z.array(ActorSchema),
    move: z.array(z.tuple([z.string(), z.number(), z.number()])).optional(),
    routes: z.array(z.object({ id: z.string(), route: z.array(Point) })).optional(),
    remove: z.array(z.string()),
  }),
  player: z.object({ id: z.literal("player"), x: z.number(), y: z.number() }),
  /** `snow`: snow lies on the ground (N30), drawn as a white cover over the land. */
  ambience: z.object({ light: z.number(), timeOfDay: z.string(), weather: z.string(), season: z.string(), /** How far through the season, 0 to 1 (N114: leaves turn and fall by it). */ turn: z.number().optional(), snow: z.boolean().optional(), /** How wet the ground is, 0 to 1 (N123): mud and puddles while it rains and for a while after. */ wet: z.number().min(0).max(1).optional(), /** Is there a reason for a fire outdoors now (dark, cold, or a meal to cook)? Camp fires are out when false. */ fires: z.boolean().optional() }),
  /** "E: talk", drawn under `target`. */
  prompt: z.object({ text: z.string(), target: z.string(), x: z.number(), y: z.number(), tone: z.enum(["talk", "fight", "danger"]) }).nullable(),
  fight: z.object({ secondsLeft: z.number(), tick: z.number() }).nullable(),
  chatter: z.array(ChatterSchema).optional(),
  gossip: z.array(z.object({ who: z.string(), text: z.string() })).optional(),
  stepMs: z.number(),
});
export type Frame = z.infer<typeof FrameSchema>;

// ---------- the UI model: what the panels hold ----------

export interface UiAction {
  id: string;
  label: string;
  enabled: boolean;
  why?: string;
  style?: "danger" | "yes" | "ghost";
  /** A text box whose value goes into `intent.args[arg]` (give coin: "5 silver"). */
  input?: { arg: string; placeholder: string };
  intent: Intent;
}
export const UiActionSchema: z.ZodType<UiAction> = z.object({
  id: z.string(),
  label: z.string(),
  enabled: z.boolean(),
  why: z.string().optional(),
  style: z.enum(["danger", "yes", "ghost"]).optional(),
  input: z.object({ arg: z.string(), placeholder: z.string() }).optional(),
  intent: IntentSchema,
});

/** The thing a row is about, for an adapter that draws it: a picture, a tier, how worn it is. The row's own text says it in words. */
const RowItem = z.object({
  name: z.string(),
  kind: z.enum(["weapon", "armor", "clothes", "food", "drink", "medicine", "herb", "hide", "ore", "light", "coin", "other"]),
  tier: z.string().optional(),
  /** How whole it is, 0 (broken) to 1. Absent: it doesn't wear. */
  whole: z.number().optional(),
  qty: z.number().int().optional(),
  /** The slot this row stands for, on the rows of what is put on (`name` is empty when the slot is). */
  slot: z.enum(["weapon", "armor", "clothes"]).optional(),
  /** Its enchantment, in words. */
  enchant: z.string().optional(),
  /** An invented weapon (N130): the known one it was made from, whose picture it takes. */
  like: z.string().optional(),
});
export type RowItem = z.infer<typeof RowItem>;
const Row = z.object({ item: RowItem.optional(), text: z.string(), value: z.string().optional(), bar: z.number().optional(), actions: z.array(UiActionSchema).optional() });
const Section = z.object({ title: z.string(), rows: z.array(Row) });
export const FeedLineSchema = z.object({ id: z.number().int(), kind: z.string(), text: z.string() });

/**
 * The player's own map of the country round them (N126): only what they have seen, been told of or hold a map of. `rows` is a window of
 * cells round the player, a letter each: a space where they know nothing, else the country (g grass, w wood, h hills, m marsh, s shore,
 * f farmland), a capital where they have seen it with their own eyes and a small letter where a map they hold shows it.
 */
export const ChartSchema = z.object({
  /** Tiles to a cell, and the tile at the window's top left. */
  cell: z.number().int(),
  x0: z.number().int(),
  y0: z.number().int(),
  w: z.number().int(),
  h: z.number().int(),
  rows: z.array(z.string()),
  /** The known stretches of roads and rivers: x, y, x, y… in tiles. */
  roads: z.array(z.object({ pts: z.array(z.number().int()), main: z.boolean() })),
  rivers: z.array(z.object({ pts: z.array(z.number().int()), half: z.number() })),
  /** Where a known road runs off what the player knows, and the place it leads to. */
  ways: z.array(z.object({ x: z.number().int(), y: z.number().int(), text: z.string() })),
  /** `been`: visited; `seen`: passed or spotted; `map`: on a map they hold; `told`: heard of. */
  places: z.array(z.object({ id: z.string(), kind: z.string(), name: z.string(), x: z.number().int(), y: z.number().int(), known: z.enum(["been", "seen", "map", "told"]), note: z.string() })),
  /** The player, in tiles, as of this map (the frame's player is fresher on the open land). */
  at: z.object({ x: z.number().int(), y: z.number().int() }),
  /** They have lost their bearings (N27): the map can't say just where they are. */
  lost: z.boolean(),
});
export type Chart = z.infer<typeof ChartSchema>;

export const UiModelSchema = z.object({
  header: z.object({
    place: z.string(),
    placeTip: z.string(),
    clock: z.string(),
    today: z.string(),
    todayTip: z.string(),
    hp: z.string(),
    mp: z.string(),
    coin: z.string(),
    model: z.object({ ready: z.boolean(), text: z.string(), banner: z.string() }),
    busy: z.boolean(),
    actions: z.array(UiActionSchema),
    time: z.object({ flows: z.boolean(), shown: z.boolean() }),
    simulate: z.object({ speed: z.string(), note: z.string().nullable(), speeds: z.array(z.object({ id: z.string(), label: z.string() })) }),
  }),
  feed: z.object({ lines: z.array(FeedLineSchema) }),
  chat: z.union([
    z.object({ open: z.literal(false) }),
    z.object({
      open: z.literal(true),
      npc: z.string(),
      name: z.string(),
      role: z.string(),
      stats: z.array(z.string()),
      log: z.array(z.object({ kind: z.string(), text: z.string() })),
      offers: z.array(z.object({ text: z.string(), actions: z.array(UiActionSchema) })),
      quick: z.array(UiActionSchema),
      modes: z.array(z.object({ id: z.string(), label: z.string(), placeholder: z.string() })),
      tools: z.array(UiActionSchema),
    }),
  ]),
  sheet: z.object({ tabs: z.array(z.object({ id: z.string(), label: z.string(), sections: z.array(Section) })) }),
  roadbar: z.object({ shown: z.boolean(), items: z.array(z.object({ text: z.string(), dim: z.boolean().optional(), need: z.number().optional() })), actions: z.array(UiActionSchema) }),
  /** The realm (RealmView), drawn by the adapter as a map; null in worlds without one. */
  realm: z.record(z.string(), z.unknown()).nullable(),
  /** The player's map of the country round them; null in worlds without one. */
  chart: ChartSchema.nullable(),
  modal: z.object({ kind: z.string(), title: z.string(), body: z.string(), sections: z.array(Section), actions: z.array(UiActionSchema) }).nullable(),
  /** Who speaks, for the adapter's voice settings ("hear a sample"). */
  cast: z.array(z.object({ id: z.string(), name: z.string(), sample: z.string(), voice: z.record(z.string(), z.unknown()) })),
});
export type UiModel = z.infer<typeof UiModelSchema>;

// ---------- server messages ----------

export const SpeechSchema = z.object({
  t: z.literal("speech"),
  npc: z.string(),
  name: z.string().optional(),
  voice: z.record(z.string(), z.unknown()).nullable(),
  delta: z.string().optional(),
  filler: z.string().optional(),
  done: z.literal(true).optional(),
  thinking: z.literal(true).optional(),
});
export const PromptSchema = z.object({ t: z.literal("prompt"), id: z.string(), title: z.string(), body: z.string(), options: z.array(z.object({ id: z.string(), label: z.string() })) });

export const ServerMsgSchema = z.discriminatedUnion("t", [
  z.object({ t: z.literal("hello"), version: z.number().int(), session: z.string() }),
  /** Whole on connect and on a new map (`whole: true`), changes after. */
  z.object({ t: z.literal("frame"), seq: z.number().int(), whole: z.boolean(), frame: FrameSchema }),
  /** A T13 game event (packages/shared/src/events.ts), unchanged. */
  z.object({ t: z.literal("event"), event: z.record(z.string(), z.unknown()) }),
  SpeechSchema,
  /** Changed panels only. */
  z.object({ t: z.literal("ui"), ui: UiModelSchema.partial() }),
  /** New feed lines to append (the whole feed is in `ui.feed`). */
  z.object({ t: z.literal("feed"), lines: z.array(FeedLineSchema) }),
  PromptSchema,
  z.object({ t: z.literal("replaced") }),
  z.object({ t: z.literal("error"), text: z.string() }),
]);
export type ServerMsg = z.infer<typeof ServerMsgSchema>;
export type SpeechMsg = z.infer<typeof SpeechSchema>;
export type PromptMsg = z.infer<typeof PromptSchema>;
