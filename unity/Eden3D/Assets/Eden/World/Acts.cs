// What a move looks like for what the game says someone does: which clip, with which tool, and how they walk with what they have.
using System.Collections.Generic;
using GardenOfEden.Net;
using UnityEngine;

namespace GardenOfEden.World
{
    public static class Acts
    {
        public class Act
        {
            /// <summary>The moves it may be; someone goes from one to another as time passes.</summary>
            public string[] clips;
            /// <summary>What is in the hand for it when the game names nothing.</summary>
            public string tool;
            /// <summary>Too taken up with it to turn and chat with whoever stands by.</summary>
            public bool deep;
            /// <summary>Moves done once and again, with a breath between.</summary>
            public bool strikes;
        }

        static Act A(string clips, string tool = null, bool deep = true, bool strikes = false) => new Act { clips = clips.Split(' '), tool = tool, deep = deep, strikes = strikes };

        /// <summary>By the server's word for it (view/act.ts).</summary>
        static readonly Dictionary<string, Act> all = new Dictionary<string, Act>
        {
            ["sleep"] = A("Sleep"), ["mourn"] = A("Mourn"), ["pray"] = A("Pray"), ["preach"] = A("Preach"), ["proclaim"] = A("Proclaim"), ["beg"] = A("Beg"),
            ["argue"] = A("Argue Jeer"), ["watch"] = A("Watch", null, false), ["juggle"] = A("Juggle"), ["lute"] = A("Lute"), ["dance"] = A("Dance"), ["tug"] = A("Tug"),
            ["play"] = A("Play Skip Play Clap Laugh"), ["shoot"] = A("Loose", "bow", true, true), ["drill"] = A("Slash Overhead Block Backslash", "sword", true, true),
            ["cheer"] = A("Cheer Clap Watch"), ["forge"] = A("Forge"), ["saw"] = A("Saw"), ["chop"] = A("Chop", "axe"), ["hammer"] = A("Hammer", "hammer"), ["weave"] = A("Weave"),
            ["sew"] = A("Sew"), ["pot"] = A("Pot"), ["wash"] = A("Wash"), ["sweep"] = A("Sweep", "broom"), ["knead"] = A("Knead"), ["stir"] = A("Stir"), ["write"] = A("Write"),
            ["count"] = A("Count", null, false), ["read"] = A("Read", "book"), ["mine"] = A("Pickaxe", "pick"), ["dig"] = A("Hoe", "shovel"), ["mow"] = A("Mow", "scythe"),
            ["rake"] = A("Rake", "rake"), ["sow"] = A("Sow"), ["gather"] = A("Gather"), ["hoe"] = A("Hoe", "hoe"), ["fish"] = A("Fish", "rod"), ["net"] = A("Net", "net"),
            ["sell"] = A("Sell Idle Sell Count", null, false), ["tray"] = A("Tray", "tray", false), ["eat"] = A("Eat"), ["drink"] = A("Drink Laugh Drink", "mug", false), ["lift"] = A("Lift", "sack"),
            ["nurse"] = A("Listen Give Listen", null, false), ["cradle"] = A("Cradle", "baby", false), ["sit"] = A("Sit", null, false), ["listen"] = A("Listen Idle2", null, false),
            ["talk"] = A("Talk Listen Talk2 Listen", null, false), ["ring"] = A("Ring", "bell"),
        };

        // for a server that does not say: by the job, as well as that can be told
        static readonly Dictionary<string, string> byJob = new Dictionary<string, string>
        {
            ["smith"] = "forge", ["carpenter"] = "saw", ["wash"] = "wash", ["weaver"] = "weave", ["tailor"] = "sew", ["cobbler"] = "hammer", ["potter"] = "pot", ["baker"] = "knead", ["stallholder"] = "sell",
        };

        public static Act Of(ActorLook l, float seed)
        {
            string w = l?.act;
            if (w == null && l != null && l.hold == null && l.job != null && l.age != "child" && seed > .35f) foreach (var j in byJob) if (l.job.Contains(j.Key)) w = j.Value;
            return w != null && all.TryGetValue(w, out var a) ? a : null;
        }

        static readonly HashSet<string> Upright = new HashSet<string> { "staff", "magestaff", "crook", "spear", "banner", "lance", "torch", "lantern", "candle", "hoe", "rake", "broom", "shovel", "scythe" };
        static readonly HashSet<string> Shouldered = new HashSet<string> { "sack", "hoe", "pick", "rake", "broom", "shovel", "scythe", "axe", "rod", "plank", "lance", "saw" };
        static readonly HashSet<string> Free = new HashSet<string> { "Walk", "Stroll", "Idle", "Idle2", "Talk", "Talk2", "Listen", "Laugh" };

        /// <summary>What the right arm does of its own accord while the rest stands, walks or talks: a staff planted, a light held up, a sack on the shoulder.</summary>
        public static string Arm(string clip, string hold) => hold == null || !Free.Contains(clip) ? null : hold == "sack" || hold == "plank" ? "Shoulder" : Upright.Contains(hold) ? "Watch" : null;

        /// <summary>How they go on foot, for who they are and what they carry.</summary>
        public static string Gait(ActorLook l, string hold, float speed, float seed)
        {
            if (l.cart == "handcart") return "Push";
            if (l.cart == "bier") return "Carry";
            if (l.life != null && (l.life.Contains("crutch") || l.life.Contains("stoop") || l.life.Contains("stick"))) return "Stoop";
            if (l.mind?.tags != null && l.mind.tags.Contains("drunk")) return "Stagger";
            if (hold != null && Things.Arms.Contains(hold) && hold != "lute") return "Carry";
            if (hold != null && Shouldered.Contains(hold)) return "Shoulder";
            if (speed > 2.2f) return "Run";
            if (l.age == "child") return l.act == "play" ? speed > 1.4f ? "Run" : "Skip" : "Walk";
            if (l.age == "venerable") return "Stoop";
            if (speed < 1.15f && (l.cls == "noble" || l.cls == "royal" || l.cls == "gentry" || l.cls == "courtier")) return "Stroll";
            return "Walk";
        }

        /// <summary>One blow, in the way of whatever is in the hand. Gives how long it takes.</summary>
        public static float Strike(Person p)
        {
            bool other = Random.value < .4f;
            switch (p.holds)
            {
                case "sword": case "whip": return p.Do(other ? "Backslash" : "Slash");
                case "dagger": case "spear": case "lance": return p.Do("Thrust");
                case "bow": case "crossbow": return p.Do("Loose");
                case "magestaff": case "staff": case "crook": case "scroll": return p.Do("Cast");
                case "hammer": case "axe": case "pick": case "mace": case "club": case "hoe": case "shovel": return p.Do("Overhead");
                default: return p.Do(other ? "Kick" : "Punch");
            }
        }

        /// <summary>How far off a blow of theirs reaches, in seconds, before the other feels it.</summary>
        public static float Reach(Person p) => p.holds == "bow" ? .95f : p.holds == "magestaff" ? .75f : .38f;

        /// <summary>The other side of it: struck, or out of the way in time.</summary>
        public static void Struck(Person p, bool hit) { if (hit) p.Do("Hurt"); else p.Do(p.holds != null && Random.value < .6f ? "Block" : "Dodge"); }

        static readonly HashSet<string> Grazers = new HashSet<string> { "cow", "aurochs", "sheep", "goat", "wild_goat", "deer", "red_deer", "roe_deer", "elk", "horse", "rabbit", "hare", "hen", "goose", "pheasant", "partridge", "pigeon", "wood_pigeon", "rook", "crow", "pig", "boar", "mallard", "unicorn",
            "camel", "gazelle", "saiga", "ibex", "bighorn_sheep", "reindeer", "tapir", "marmot", "snow_hare", "ptarmigan", "red_grouse", "bustard", "curlew", "crane" };
        static readonly HashSet<string> Sitters = new HashSet<string> { "dog", "stray_dog", "cat", "wildcat", "lynx", "fox", "wolf", "black_dog", "jackal", "snow_fox", "snow_leopard", "jaguar", "polar_bear", "monkey" };
        static readonly HashSet<string> Nightly = new HashSet<string> { "wolf", "black_dog", "fox", "owl", "bat", "badger", "hedgehog", "wildcat", "rat", "spider", "wight", "ghoul", "skeleton", "wisp", "goblin", "troll", "jackal", "jaguar", "beaver", "sand_viper" };
        static readonly HashSet<string> Grounded = new HashSet<string> { "hen" };

        /// <summary>What a beast does while nothing calls it away: it grazes, sits, sleeps the night, or howls at it.</summary>
        public static string Beast(CreaturePlan p, float seed, float now, float hour)
        {
            bool night = hour > 21 || hour < 5;
            float slice = Land.Hash((int)(now / 11 + seed * 7), 60 + (int)(seed * 900));
            if (night && !Nightly.Contains(p.name)) return "sleep";
            if (night && (p.name == "wolf" || p.name == "black_dog" || p.name == "jackal") && slice < .3f) return "howl";
            if (!night && Nightly.Contains(p.name) && slice < .5f && p.plan == "quad") return "sleep";
            if (Grazers.Contains(p.name)) return slice < .68f ? "graze" : slice > .95f && p.plan == "quad" ? "sleep" : null;
            if (Sitters.Contains(p.name)) return slice < .3f ? "sit" : slice > .85f ? "sleep" : null;
            return null;
        }

        public static bool Flies(Creature c) => c.winged && !Grounded.Contains(c.plan.name);
    }
}
