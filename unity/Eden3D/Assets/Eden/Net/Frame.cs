// The frame: what to draw (packages/shared/src/view/schema.ts). Field names match the JSON so Newtonsoft maps them
// directly; unknown fields are ignored. Lists that can be absent (patches, buildings, lights, signs, marks, drop,
// sound) are left null when absent, because "absent" and "empty" mean different things.
using Newtonsoft.Json.Linq;
using System;
using System.Collections.Generic;
using Newtonsoft.Json;

namespace GardenOfEden.Net
{
    public class Point
    {
        public double x;
        public double y;
    }

    public class MapInfo
    {
        public string id;
        public string name;
        /// <summary>"place" or "road".</summary>
        public string kind;
        /// <summary>Null on the road, which has no edge.</summary>
        public double? w;
        public double? h;
        /// <summary>The place's locale (G8 locality); null on the road, inside, or with no realm.</summary>
        public Locale locale;
        /// <summary>The room the player is in (N118), laid on the land where its building stands; null outdoors.</summary>
        public Room room;
        public bool IsRoad => kind == "road";
    }

    public class Room
    {
        public int x0, y0, x1, y1;
        /// <summary>earth, boards or stone.</summary>
        public string ground;
        /// <summary>What the building is and how it lives; null from an older server.</summary>
        public RoomHouse house;
        /// <summary>The rooms by what each is for, and each piece of furniture by its own kind, both in the room's own tiles.</summary>
        public List<RoomPart> rooms;
        public List<RoomThing> things;
        public bool Holds(double x, double y) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
    }

    public class RoomHouse { public string kind, style, trade; public int wealth, floor; }
    public class RoomPart { public string kind; public int x, y, w, h; }
    public class RoomThing { public string kind; public int x, y; }

    /// <summary>One building of the place's whole plan: where it stands and what it is, in view or not.</summary>
    public class PlanBuilding
    {
        public int id;
        public double x, y, w, h;
        public string kind;
        public Point door;
        /// <summary>How it is built; null for what is no house, or from a server that does not say.</summary>
        public HouseLook look;
    }

    /// <summary>What a house is built of and how: names of wall and roof, gable, hip, flat or round, and lengths in tiles.</summary>
    public class HouseLook
    {
        public string wall, roof, form;
        public float h, pitch, eave, plinth, stilts;
        public bool two;
        public string tint, roofTint;
    }

    /// <summary>The free ground each of the place's scenes is laid out on.</summary>
    public class StageSpot { public int x, y, w, h; }
    /// <summary>One stretch of the line round a place, where its ditch, stakes or wall run: which side (n, e, s, w) and its two ends.</summary>
    public class StageRun { public string side; public int x0, y0, x1, y1; }
    public class Stage
    {
        public Dictionary<string, StageSpot> spots = new Dictionary<string, StageSpot>();
        public List<StageRun> ring = new List<StageRun>();
        /// <summary>Its walls are in the ground's own tiles already.</summary>
        public bool walled;
    }

    /// <summary>A creature's made body (N95): the kinds the world invents while it runs.</summary>
    public class Form
    {
        /// <summary>four_legged, crawler, winged, serpent, person or spirit.</summary>
        public string body;
        public string @base;
        public string tint;
        public double size = 1;
        public List<string> features;
        public string glow;
    }

    /// <summary>How the place lives, for how its buildings are built: culture template, land, wealth 0..1, size.</summary>
    public class Locale
    {
        /// <summary>All it says of itself besides: what goes on there, a part for each of the world's systems (Scenes.cs reads it).</summary>
        [JsonExtensionData] public IDictionary<string, JToken> more;
        public string culture;
        /// <summary>valley, hills, forest, plains, coast or marsh.</summary>
        public string terrain;
        public double wealth;
        /// <summary>The colours its people dye their cloth.</summary>
        public List<string> colours;
        /// <summary>hamlet, village, town, city or capital.</summary>
        public string size;
        /// <summary>How well its streets are kept, 0 (filthy) to 1 (swept every day); null where nobody is said to keep them.</summary>
        public double? care;
    }

    /// <summary>What stands about in the place (N133): the names of the things once, then for each thing which name, x, y, turn and size.</summary>
    public class Dressing
    {
        public List<string> kinds = new List<string>();
        public List<double[]> at = new List<double[]>();
    }

    public class Box
    {
        public double x0, y0, x1, y1;
    }

    public class Patch
    {
        public string key;
        public int x0, y0, w, h;
        /// <summary>Indices into ArtIds.TERRAIN_IDS, row by row.</summary>
        public int[] ground = Array.Empty<int>();
        /// <summary>Indices into ArtIds.OBJECT_IDS (0 = nothing), row by row.</summary>
        public int[] objects = Array.Empty<int>();
        /// <summary>Land height in eighths of a tile, row by row; null means flat.</summary>
        public int[] height;
        /// <summary>Land relief in eighths of a tile (0..255) for this 3D client; null means use <see cref="height"/>.</summary>
        public int[] relief;
        /// <summary>The plant on each tile, row by row: a kind's place in the catalog (FloraBook) from 1, or 0; null when the server says nothing of plants.</summary>
        public int[] flora;
        /// <summary>A second plant or thing lying on each tile, numbered as flora is; null when there is none.</summary>
        public int[] under;
        /// <summary>The kind of land the patch lies in (LandLooks), or null.</summary>
        public string land;

        /// <summary>The land's height at index i in eighths of a tile (relief when the server sent it, else height, else flat).</summary>
        public int EighthsAt(int i)
        {
            var a = relief ?? height;
            return a != null && i < a.Length ? a[i] : 0;
        }

        public bool Contains(int x, int y) => x >= x0 && y >= y0 && x < x0 + w && y < y0 + h;
        public int IndexOf(int x, int y) => (y - y0) * w + (x - x0);
    }

    public class Building
    {
        public int id;
        public double x, y, w, h;
        public string kind;
        public string color;
        public bool lit;
        public string label;
        public string tip;
        /// <summary>The template it is dressed in (templates.json).</summary>
        public string template;
        /// <summary>Its door's tile, if any.</summary>
        public Point door;
        public bool? smoke;
        /// <summary>Architecture of the town's culture: highland, river, coastal, forest, steppe, imperial. Null: default.</summary>
        public string style;
    }

    public class Light
    {
        public string id;
        public double x, y;
        /// <summary>window, lamp, fire, torch, forge, magic.</summary>
        public string kind;
        public bool on;
    }

    public class Sign
    {
        public string id;
        public double x, y;
        public string text;
        /// <summary>exit or place.</summary>
        public string kind;
    }

    /// <summary>A mark on a place's map (N31); see ArtIds.MARK_KINDS.</summary>
    public class Mark
    {
        public string id;
        public string kind;
        public double x, y, w, h;
        public string label;
        public string colour;
    }

    public class Mind
    {
        public double strain;
        public List<string> tags;
    }

    /// <summary>What the thing in someone's hand is like, where the game knows.</summary>
    public class Made
    {
        /// <summary>The kind of item ("iron sword"), its tier (G, F, E, D, C, B, A, S, SS, SSS), the school of magic worked into it, and its own name.</summary>
        public string item, tier, school, name;
        /// <summary>The colour of its material ("#b08d57"), when that is not the plain metal of its tier.</summary>
        public string metal;
        /// <summary>How worn it is, 0 to 1.</summary>
        public double? worn;
        /// <summary>How strong the magic is, 1 to 3.</summary>
        public double? power;
    }

    public class ActorLook
    {
        /// <summary>An art id (people/body, creature/wolf, fx/grave...).</summary>
        public string sprite;
        public string tint;
        public string trim;
        public double? size;
        /// <summary>Who this is, for building a body from parts (all optional). People: human, elf, dwarf, halfling, orc. Creatures: wolf, deer, goblin...</summary>
        public string species;
        /// <summary>"f" or "m"; null: pick from the id.</summary>
        public string sex;
        /// <summary>child, adult, elder, venerable.</summary>
        public string age;
        /// <summary>Social class (slave ... royal) of townsfolk.</summary>
        public string cls;
        /// <summary>Job or role (smith, innkeeper, guard, child...).</summary>
        public string job;
        /// <summary>Culture template of the place (highland, river, coastal, forest, steppe, imperial).</summary>
        public string culture;
        /// <summary>What a life has left on the body (N93): crutch, eye_patch, stoop, ragged...</summary>
        public List<string> life;
        public Form form;
        /// <summary>How many move as one (N116).</summary>
        public int? herd;
        /// <summary>On horseback.</summary>
        public bool? mount;
        /// <summary>Lying down.</summary>
        public bool? lying;
        /// <summary>Trading blows (N110).</summary>
        public bool? fight;
        /// <summary>What they hold (sword, basket, lantern...), and the colour of the banner or cloth they carry.</summary>
        public string hold, holdColour;
        /// <summary>The clothes they have put on, one word for the outfit: linen, wool, cloak, fur. Null: what they always wear.</summary>
        public string wear;
        /// <summary>What they push, pull or drive: handcart, bier, cart, coach, a pack horse.</summary>
        public string cart;
        /// <summary>The move that goes with what they do (server view/act.ts): forge, wash, sell, sit...</summary>
        public string act;
        /// <summary>What the thing they hold is like: its tier, wear, enchantment and name.</summary>
        public Made make;
        /// <summary>Inner life (N98): drunk, mad and the like.</summary>
        public Mind mind;
    }

    public static class ActorKind
    {
        public const string Player = "player", Npc = "npc", Folk = "folk", Traveller = "traveller", Creature = "creature", Companion = "companion", Plant = "plant";
    }

    public static class ActorFlag
    {
        public const string Hostile = "hostile", Dead = "dead", Unconscious = "unconscious", Engaged = "engaged", Quest = "quest",
            Busy = "busy", Inside = "inside", Noble = "noble", Lowborn = "lowborn";
    }

    public class Actor
    {
        public string id;
        public string kind;
        public double x, y;
        /// <summary>n, e, s, w; null when not set.</summary>
        public string facing;
        /// <summary>The stand they are at (<see cref="Frame.stands"/>), by its id; null when at none.</summary>
        public string at;
        public ActorLook look = new ActorLook();
        public string label;
        public string shortLabel;
        public string tip;
        public double? hp;
        public List<string> flags = new List<string>();
        /// <summary>The tiles to animate through (no pathfinding in the adapter).</summary>
        public List<Point> route;

        public bool HasFlag(string flag) => flags != null && flags.Contains(flag);
    }

    /// <summary>Something people work or sit at outdoors. x, y: where whoever is at it stands; face: the way they face.</summary>
    public class Stand
    {
        public string id;
        /// <summary>anvil, bench, trestle, table, cauldron, tub, loom, wheel, desk, stump, stool, counter, or stall (one of the market's five).</summary>
        public string kind;
        public double x, y;
        public string face;
    }

    /// <summary>`[id, x, y]` in the JSON.</summary>
    [JsonConverter(typeof(MoveEntryConverter))]
    public class MoveEntry
    {
        public string id;
        public double x, y;
    }

    public class ActorRoute
    {
        public string id;
        public List<Point> route = new List<Point>();
    }

    public class ActorsDelta
    {
        public List<Actor> upsert = new List<Actor>();
        public List<MoveEntry> move;
        public List<ActorRoute> routes;
        public List<string> remove = new List<string>();
    }

    public class PlayerPos
    {
        public string id = "player";
        public double x, y;
    }

    public class Ambience
    {
        /// <summary>0 night ... 1 day.</summary>
        public double light = 1;
        public string timeOfDay = "day";
        public string weather = "clear";
        public string season = "spring";
        public bool? snow;
        /// <summary>Are the fires lit that burn for light and cooking?</summary>
        public bool? fires;
        /// <summary>How far through the season, 0 to 1.</summary>
        public double? turn;
    }

    /// <summary>"E: talk to Ada Lowe", drawn under `target`.</summary>
    public class FramePrompt
    {
        public string text;
        public string target;
        public double x, y;
        /// <summary>talk, fight or danger.</summary>
        public string tone;
    }

    public class FightClock
    {
        public double secondsLeft;
        public double tick;
    }

    public class Chatter
    {
        public string a, b;
        /// <summary>lines[0] is said by a, lines[1] is b's answer.</summary>
        public string[] lines = new string[2];
        public bool hot;
        public bool bow;
    }

    public class Gossip
    {
        public string who;
        public string text;
    }

    public class Drop
    {
        public List<int> buildings = new List<int>();
        public List<string> lights = new List<string>();
    }

    // The soundscape inputs (sound.ts ScapeInput): plain facts, turned into beds and spots by the adapter.
    public class ScapeWhere { public string kind; public string area; public string biome; public string building; }
    public class ScapeNear { public double people; public Dictionary<string, double> working = new Dictionary<string, double>(); public double chatting; public double children; }
    public class ScapeBuilding { public string kind; public double d; public double dx; }
    public class ScapeWildlife { public string species; public double d; public double dx; }
    public class ScapeMood { public double grief, fear, joy; }
    public class ScapeInput
    {
        [JsonProperty("where")] public ScapeWhere place;
        public double minute;
        public string season;
        public string weather;
        public ScapeNear near;
        public List<ScapeBuilding> buildings = new List<ScapeBuilding>();
        public List<ScapeWildlife> wildlife;
        /// <summary>river or sea.</summary>
        public string water;
        public bool? predatorsNear;
        public ScapeMood mood;
        public bool? curfew;
        public List<string> events;
    }

    public class Frame
    {
        public MapInfo map;
        public Box box = new Box();
        public List<Patch> patches;
        public List<Building> buildings;
        public List<Light> lights;
        /// <summary>Present: buildings/lights are only the new or changed ones, and these ids are gone from view.</summary>
        public Drop drop;
        public List<Sign> signs;
        /// <summary>Every building of the place, whole when it changes; empty on the road; null when unchanged.</summary>
        public List<PlanBuilding> plan;
        /// <summary>Whole when it changes. An explicit null in the message clears it, so ask <see cref="hasStage"/>.</summary>
        public Stage stage;
        [JsonIgnore] public bool hasStage;
        /// <summary>Whole when it changes; an explicit null clears it, so ask <see cref="hasDressing"/>.</summary>
        public Dressing dressing;
        [JsonIgnore] public bool hasDressing;
        /// <summary>What is set out to work and sit at, whole when it changes; null when unchanged.</summary>
        public List<Stand> stands;
        public ScapeInput sound;
        public List<Mark> marks;
        public ActorsDelta actors = new ActorsDelta();
        public PlayerPos player = new PlayerPos();
        public Ambience ambience = new Ambience();
        public FramePrompt prompt;
        public FightClock fight;
        public List<Chatter> chatter;
        public List<Gossip> gossip;
        public double stepMs = 100;
    }
}
