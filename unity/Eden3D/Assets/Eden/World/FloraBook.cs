// What the plants are (N129): the catalog the server and the web view share (packages/shared/src/nature/floraKinds.ts, copied here as
// Resources/Eden/Models/flora.bytes by `npm run flora`), and how one looks on a day of the year. The same rules as nature/flora.ts and the
// web view's pictures.ts, so a tree in blossom here is in blossom there. No Unity types, so it can be checked anywhere.
using System;
using System.Collections.Generic;
using System.Globalization;
using Newtonsoft.Json;

namespace GardenOfEden.World
{
    public class FloraShow { public string[] c; public double[] at; }

    public class FloraKind
    {
        public string id, name, form, leaf, young, winter, bark;
        public double h;
        public string[] on = Array.Empty<string>(), autumn;
        public double[] up;
        public FloraShow flower, fruit;
        public bool Tall => h >= 1.5;
        public bool Is(string spot) => Array.IndexOf(on, spot) >= 0;
    }

    /// <summary>A plant on a day: `state` is young, leaf, turned or bare.</summary>
    public class FloraLook { public string state, leaf, flower, fruit; public string Key => state + leaf + flower + "/" + fruit; }

    public static class FloraBook
    {
        static readonly double[] Up = { 0.97, 1.72 };
        static readonly string[] Turned = { "#d2a634", "#c98f2c" };
        const string Straw = "#b8a468";

        public static List<FloraKind> Read(string json) => JsonConvert.DeserializeObject<List<FloraKind>>(json);

        /// <summary>A plant's own number, 0 to 1, one of several, from its tile.</summary>
        public static double Own(int x, int y, int k)
        {
            unchecked
            {
                uint h = (uint)(x * 0x27d4eb2d) ^ (uint)(y * 0x165667b1) ^ (uint)(k * (int)0x9e3779b1);
                h = (h ^ (h >> 15)) * 0x85ebca6b;
                h = (h ^ (h >> 13)) * 0xc2b2ae35;
                return (h ^ (h >> 16)) / 4294967296.0;
            }
        }

        static readonly string[] Seasons = { "spring", "summer", "autumn", "winter" };
        /// <summary>Where in the year, 0 (the first day of spring) to 1.</summary>
        public static double YearAt(string season, double? turn) => (Math.Max(0, Array.IndexOf(Seasons, season)) + Math.Max(0, Math.Min(.999, turn ?? .5))) / 4;

        static bool During(double[] s, double at) => (at >= s[0] && at < s[1]) || (at + 1 >= s[0] && at + 1 < s[1]) || (at - 1 >= s[0] && at - 1 < s[1]);

        public static string Mix(string a, string b, double k)
        {
            int x = int.Parse(a.Substring(1), NumberStyles.HexNumber, CultureInfo.InvariantCulture), y = int.Parse(b.Substring(1), NumberStyles.HexNumber, CultureInfo.InvariantCulture);
            int Ch(int s) => (int)Math.Floor(((x >> s) & 255) + (((y >> s) & 255) - ((x >> s) & 255)) * k + .5);
            return "#" + ((Ch(16) << 16) | (Ch(8) << 8) | Ch(0)).ToString("x6", CultureInfo.InvariantCulture);
        }

        static string One(string[] c, double v) => c == null || c.Length == 0 ? null : c[Math.Min(c.Length - 1, (int)(v * c.Length))];

        /// <summary>How a plant looks on a day, or null while it is under the ground. `u` and `v` are its own numbers (Own 1 and 2).</summary>
        public static FloraLook Look(FloraKind k, double at, double u, double v)
        {
            double t = at + (u - .5) * .045, year = ((t % 1) + 1) % 1;
            string flower = k.flower != null && During(k.flower.at, t) ? One(k.flower.c, v) : null, fruit = k.fruit != null && During(k.fruit.at, t) ? One(k.fruit.c, v) : null;
            FloraLook L(string state, string leaf) => new FloraLook { state = state, leaf = leaf, flower = flower, fruit = fruit };
            string young = k.young ?? Mix(k.leaf, "#c0d860", .3), turned = One(k.autumn, v);
            if (k.Is("crop")) return L("leaf", k.leaf);
            switch (k.winter)
            {
                case "ever": return L(year < .14 && k.young != null ? "young" : "leaf", year < .14 ? k.young ?? k.leaf : year > .55 && turned != null ? turned : k.leaf);
                case "bare":
                    if (year > .71 && year < .985) return L("bare", k.leaf);
                    if (year < .16 || year >= .985) return L("young", young);
                    return year > .54 ? L("turned", turned ?? Turned[(int)(v * 2)]) : L("leaf", k.leaf);
                case "dry":
                    if (year > .7 && year < .985) return L("turned", Mix(turned ?? Straw, "#a89878", .35));
                    if (year < .16 || year >= .985) return L("young", young);
                    return year > .5 ? L("turned", turned ?? Straw) : L("leaf", k.leaf);
                default:
                    if (!During(k.up ?? Up, t) && flower == null) return null;
                    if (k.up != null) return L("leaf", k.leaf);
                    return year < .12 || year >= .97 ? L("young", young) : year > .58 ? L("turned", turned ?? Mix(k.leaf, Straw, .6)) : L("leaf", k.leaf);
            }
        }
    }
}
