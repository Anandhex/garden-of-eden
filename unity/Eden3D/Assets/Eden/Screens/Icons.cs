// The small pictures: things in the pack, pages of the menu, places on the map. Each is a shape and, for some, a second line drawn inside
// it. Things are on a 24 by 24 square, places on 16 by 16 (the same ones the browser's map uses).
using System.Collections.Generic;

namespace GardenOfEden.Screens
{
    public static class Icons
    {
        static readonly Dictionary<string, string[]> Art = new Dictionary<string, string[]>
        {
            // what is worn and wielded
            ["blade"] = new[] { "M19 3L20.500 4.500L10 15L8 13Z", "M6 12L12 18M8.500 15.500L4 20" },
            ["short blade"] = new[] { "M17 5L18.500 6.500L11 14L9.500 12.500Z", "M7.500 11.500L12.500 16.500M9.500 14.500L5.500 18.500" },
            ["pole"] = new[] { "M20 4L18.500 9.500L14.500 5.500Z", "M16 8L4 20" },
            ["club"] = new[] { "M17 3C20 3 21 5 20.500 7L10 16L8 14Z", "M9 15L4 20" },
            ["hammer"] = new[] { "M12 3L20 11L17 14L9 6Z", "M13 10L4 20" },
            ["pick"] = new[] { "M7 4C14 3 21 10 20 17C18 11 13 6 7 4Z", "M14.500 9.500L4 20" },
            ["stick"] = new[] { "M18 3L20 5L6 20L4 18Z", "M13 9L16 10" },
            ["leather"] = new[] { "M8 3L12 6L16 3L20 6L18 11V20H6V11L4 6Z", "M12 6V20M9 10H15M9 14H15" },
            ["mail"] = new[] { "M8 3L12 6L16 3L21 7L18 12V20H6V12L3 7Z", "M8 10Q10 12 12 10Q14 12 16 10M8 13Q10 15 12 13Q14 15 16 13M8 16Q10 18 12 16Q14 18 16 16" },
            ["shield"] = new[] { "M12 3C15 5 18 5 20 5C20 13 17 18 12 21C7 18 4 13 4 5C6 5 9 5 12 3Z", "M12 7V17M8 10H16" },
            ["linen"] = new[] { "M9 4Q12 7 15 4L20 7L18 11L16 10V20H8V10L6 11L4 7Z", "M12 7V11" },
            ["wool"] = new[] { "M9 3H15L20 7L19 14L16.500 13V21H7.500V13L5 14L4 7Z", "M12 5V21M14 9H15M14 13H15M14 17H15" },
            ["cloak"] = new[] { "M12 3C16 3 16 7 15 8C18 11 19 17 20 21C15 19 9 19 4 21C5 17 6 11 9 8C8 7 8 3 12 3Z", "M10 9H14M12 9V19" },
            ["fur"] = new[] { "M8 5L20 8L19 15L16.500 14V21H7.500V14L5 15L4 8Z", "M7 6Q8 2 12 4Q16 2 17 6Q15 9 12 7Q9 9 7 6ZM12 9V21M7.500 21L9 19L10.500 21L12 19L13.500 21L15 19L16.500 21" },
            // to eat, drink and mend with
            ["bread"] = new[] { "M4 12C3 7 8 6 12 6C16 6 21 7 20 12C20 14 19 14 19 14V18H5V14C5 14 4 14 4 12Z", "M9 9L8 12M13 9L12 12M17 9L16 12" },
            ["bowl"] = new[] { "M3 11H21C21 17 17 20 12 20C7 20 3 17 3 11Z", "M9 8Q8 6 9 4M13 8Q12 6 13 4M17 8Q16 6 17 4" },
            ["mug"] = new[] { "M5 7H16V20H5Z", "M16 10H19V16H16M8 11V16M12 11V16M5 7Q7 4 9 6Q11 3 13 6Q15 4 16 7" },
            ["egg"] = new[] { "M12 4C16 4 18 10 18 14C18 18 15 20 12 20C9 20 6 18 6 14C6 10 8 4 12 4Z" },
            ["turnip"] = new[] { "M12 9C18 8 20 12 18 15C16 18 13 18 12 21C11 18 8 18 6 15C4 12 6 8 12 9Z", "M12 9Q11 5 8 4M12 9Q13 5 16 3" },
            ["meat"] = new[] { "M9 5C14 2 20 6 19 11C18 16 12 17 9 15C5 13 5 7 9 5Z", "M9 15L5 19M4 18L6 20M12 8Q15 8 15 11" },
            ["fish"] = new[] { "M3 12C7 6 14 6 17 12C14 18 7 18 3 12Z", "M17 12L21 8V16ZM7 11V11.500" },
            ["berry"] = new[] { "M8 11C11 11 12 13 12 15C12 18 10 19 8 19C6 19 4 18 4 15C4 13 5 11 8 11ZM16 11C19 11 20 13 20 15C20 18 18 19 16 19C14 19 12 18 12 15C12 13 13 11 16 11Z", "M8 11Q9 6 14 4Q15 8 16 11" },
            ["mushroom"] = new[] { "M3 12C4 6 8 4 12 4C16 4 20 6 21 12Z", "M10 12V18Q12 20 14 18V12M8 8H8.500M13 7H13.500M16 10H16.500" },
            ["leaf"] = new[] { "M5 19C4 10 10 4 20 4C20 14 14 20 5 19Z", "M4 20L14 10M9 15V11M12 12H16" },
            ["flask"] = new[] { "M10 4H14V9C18 11 19 14 18 17C17 20 15 20 12 20C9 20 7 20 6 17C5 14 6 11 10 9Z", "M9 4H15M7 14H17" },
            // goods
            ["pelt"] = new[] { "M5 3L9 6H15L19 3L18 8L20 13L17 14L18 20L12 18L6 20L7 14L4 13L6 8Z", "M12 9V15" },
            ["feather"] = new[] { "M20 3C12 3 7 8 7 16L9 17C16 17 20 11 20 3Z", "M4 21L16 7M10 14H14M12 11H17" },
            ["ore"] = new[] { "M4 15L8 7L14 5L20 11L18 19H7Z", "M8 7L12 12L20 11M12 12L10 19" },
            ["gem"] = new[] { "M7 5H17L21 10L12 20L3 10Z", "M3 10H21M9 10L12 20L15 10L12 5Z" },
            ["log"] = new[] { "M4 9L16 5C19 5 21 8 20 11L8 16Z", "M4 9C2 10 3 15 6 16C9 16 9 9 4 9ZM12 9L16 8" },
            ["bone"] = new[] { "M5 15C3 15 3 18 5 18C5 21 8 21 8 19L18 9C20 9 21 6 18 6C18 3 15 3 15 5L5 15Z" },
            ["horseshoe"] = new[] { "M6 20C3 12 5 4 12 4C19 4 21 12 18 20H15C17 13 16 8 12 8C8 8 7 13 9 20Z" },
            ["lantern"] = new[] { "M8 8H16V19H8Z", "M9 8Q12 3 15 8M7 19H17M12 11Q14 14 12 16Q10 14 12 11" },
            ["rod"] = new[] { "M4 20L18 3L19 4Z", "M18.500 3.500Q20 10 19 15Q17 17 17 14" },
            ["coin"] = new[] { "M12 4C17 4 20 8 20 12C20 17 16 20 12 20C7 20 4 16 4 12C4 7 8 4 12 4Z", "M12 8V16M9.500 10H14.500" },
            ["sack"] = new[] { "M9 7H15C20 12 20 20 16 20H8C4 20 4 12 9 7Z", "M8 4H16L15 7H9Z" },
            // pages
            ["pack"] = new[] { "M6 9C6 5 18 5 18 9V20H6Z", "M9 6V3H15V6M6 13H18M10 13V16H14V13" },
            ["person"] = new[] { "M12 3C15 3 16 5 16 7C16 10 14 11 12 11C10 11 8 10 8 7C8 5 9 3 12 3ZM5 21C5 15 8 13 12 13C16 13 19 15 19 21Z" },
            ["scroll"] = new[] { "M6 4H17V18C17 20 19 20 19 18V16H9V18C9 20 6 20 6 18Z", "M9 8H14M9 11H14" },
            ["book"] = new[] { "M12 6C9 4 6 4 3 5V19C6 18 9 18 12 20C15 18 18 18 21 19V5C18 4 15 4 12 6Z", "M12 6V20" },
            ["map"] = new[] { "M3 6L9 4L15 6L21 4V18L15 20L9 18L3 20Z", "M9 4V18M15 6V20" },
            ["crown"] = new[] { "M4 18V8L8 12L12 5L16 12L20 8V18Z", "M4 21H20" },
            ["world"] = new[] { "M12 3C18 3 21 8 21 12C21 17 17 21 12 21C6 21 3 17 3 12C3 7 7 3 12 3Z", "M3 12H21M12 3C7 8 7 16 12 21C17 16 17 8 12 3" },
            ["house"] = new[] { "M4 11L12 4L20 11V20H4Z", "M10 20V14H14V20" },
            ["glass"] = new[] { "M6 4H18C18 9 13 10 13 12C13 14 18 15 18 20H6C6 15 11 14 11 12C11 10 6 9 6 4Z", "M9 18H15" },
            ["anvil"] = new[] { "M3 7H20V10C16 10 15 12 15 14H17V18H7V14H9C9 11 6 10 3 7Z", "M5 21H19" },
            ["star"] = new[] { "M12 3L14 10L21 12L14 14L12 21L10 14L3 12L10 10Z" },
            ["bell"] = new[] { "M6 17C7 15 7 13 7 10C7 6 9 4 12 4C15 4 17 6 17 10C17 13 17 15 18 17Z", "M10 20H14" },
        };

        // a thing by a word in its name; the first that fits
        static readonly string[,] Words =
        {
            { "sword", "blade" }, { "glaive", "pole" }, { "dagger", "short blade" }, { "knife", "short blade" }, { "spear", "pole" }, { "cudgel", "club" }, { "hammer", "hammer" }, { "pick", "pick" }, { "stick", "stick" },
            { "shield", "shield" }, { "chain", "mail" }, { "leather", "leather" }, { "linen", "linen" }, { "wool coat", "wool" }, { "cloak", "cloak" }, { "fur coat", "fur" },
            { "bread", "bread" }, { "stew", "bowl" }, { "ale", "mug" }, { "sap", "mug" }, { "egg", "egg" }, { "turnip", "turnip" }, { "root", "turnip" }, { "mandrake", "turnip" }, { "meat", "meat" }, { "venison", "meat" },
            { "carp", "fish" }, { "eel", "fish" }, { "herring", "fish" }, { "pike", "fish" }, { "salmon", "fish" }, { "trout", "fish" }, { "berries", "berry" }, { "haws", "berry" }, { "sloes", "berry" }, { "nuts", "berry" }, { "acorn", "berry" },
            { "mushroom", "mushroom" }, { "chanterelle", "mushroom" }, { "puffball", "mushroom" }, { "agaric", "mushroom" }, { "death cap", "mushroom" }, { "salve", "flask" }, { "lamp oil", "flask" },
            { "feather", "feather" }, { "bone", "bone" }, { "tusk", "bone" }, { "horn", "bone" }, { "antler", "bone" }, { "horseshoe", "horseshoe" }, { "lantern", "lantern" }, { "rod", "rod" }, { "gem", "gem" }, { "timber", "log" }, { "heartwood", "log" },
            { "grimoire", "book" }, { "book", "book" },
        };
        static readonly Dictionary<string, string> Kinds = new Dictionary<string, string>
        {
            ["weapon"] = "blade", ["armor"] = "leather", ["clothes"] = "linen", ["food"] = "bowl", ["drink"] = "mug", ["medicine"] = "flask", ["herb"] = "leaf", ["hide"] = "pelt", ["ore"] = "ore", ["light"] = "lantern", ["coin"] = "coin", ["other"] = "sack",
        };

        public static string[] For(string name, string kind)
        {
            string n = (name ?? "").ToLowerInvariant();
            if (kind == null && Art.TryGetValue(n, out var own)) return own;
            if (n != "" && kind != "coin")
                for (int i = 0; i < Words.GetLength(0); i++)
                    // "ale" is a drink, not the middle of "wyvern scale"
                    if (n.Contains(Words[i, 0]) && (Words[i, 0].Length > 3 || n == Words[i, 0] || n.EndsWith(" " + Words[i, 0]) || n.StartsWith(Words[i, 0]))) return Art[Words[i, 1]];
            return Art[kind != null && Kinds.TryGetValue(kind, out var k) ? k : "sack"];
        }

        // ---- places on the map, on a 16 by 16 square ----

        static readonly Dictionary<string, string> Places = new Dictionary<string, string>
        {
            ["house"] = "M2 8L8 3L14 8M4 7V13H12V7", ["town"] = "M1 13V8L4 5L7 8V13M7 13V5L10 2L14 6V13M1 13H14", ["waystation"] = "M2 8L7 4L12 8M3 8V13H11V8M13 3V8M11 4H15V7H11Z",
            ["farmstead"] = "M2 8L8 4L14 8V13H2ZM6 13V9H10V13", ["shrine"] = "M8 2V14M4 6H12", ["tollgate"] = "M3 3V14M3 6H14M13 5V7", ["bridge"] = "M1 11C4 5 12 5 15 11M4 8V12M12 8V12M8 7V11",
            ["ferry"] = "M2 9H14L12 13H4ZM8 9V3L12 7H8", ["stones"] = "M3 13V7H5V13M7 13V4H9V13M11 13V8H13V13", ["ruin"] = "M3 13V5L5 7V5L7 8M10 13V7L13 5V13M2 13H14", ["cave"] = "M2 13C2 1 14 1 14 13M6 13C6 8 10 8 10 13",
            ["herbs"] = "M8 14V5M8 9C4 9 3 6 3 4C6 4 8 6 8 9M8 7C8 4 10 2 13 2C13 5 11 7 8 7", ["ore"] = "M8 2L13 7L8 14L3 7ZM3 7H13", ["woods"] = "M5 2L2 9H8ZM5 9V14M11 4L8 11H14ZM11 11V14", ["grove"] = "M8 2L4 10H12ZM8 10V14",
            ["mine"] = "M3 5C6 2 10 2 13 5M8 4V14", ["hut"] = "M3 13V8L8 3L13 8V13Z", ["camp"] = "M2 13L8 3L14 13ZM8 3V13", ["watchpost"] = "M5 14V6H11V14M4 6V3H6V4H7V3H9V4H10V3H12V6", ["lair"] = "M4 9C4 13 12 13 12 9M4 6V6.500M7 4V4.500M10 4V4.500M12.500 6V6.500",
            ["dungeon"] = "M3 14V7C3 1 13 1 13 7V14M6 14V11H8V8H11", ["abandoned"] = "M3 13V7L6 4L8 7M11 13V8M2 13H14", ["battlefield"] = "M3 3L13 13M13 3L3 13M3 10L6 13M13 10L10 13",
        };

        public static readonly Dictionary<string, float> Towns = new Dictionary<string, float> { ["hamlet"] = 7, ["village"] = 8, ["town"] = 10, ["city"] = 12, ["capital"] = 14 };

        public static string Place(string kind) => Places.TryGetValue(kind ?? "", out var p) ? p : Places[kind == "hamlet" || kind == "village" ? "house" : Towns.ContainsKey(kind ?? "") ? "town" : "stones"];
    }
}
