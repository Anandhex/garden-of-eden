// How a held thing shows what it is: the metal of its tier, its wear, and the light of the magic worked into it. The same looks go on what is
// built here and on models that were added, so one model of a kind does for every tier.
using System.Collections.Generic;
using GardenOfEden.Net;
using UnityEngine;

namespace GardenOfEden.World
{
    public static class Finish
    {
        // from the roughest to the finest: the metal, the fittings, how bright it shines, and a light of its own
        static readonly (string metal, string fit, float shine, float own)[] Grades =
        {
            ("#5e554d", "#5f5040", .02f, 0), ("#7d838f", "#8f7345", .12f, 0), ("#a9b4c2", "#d9a441", .30f, 0), ("#d3e0ec", "#f2c24e", .50f, 0), ("#b4d0ff", "#ffd968", .65f, .10f),
        };
        const string Tiers = "G F E D C B A S SS SSS";
        /// <summary>0 for G and F, 1 for E and D, 2 for C and B, 3 for A and S, 4 above that.</summary>
        public static int Grade(string tier) { int i = tier == null ? -1 : System.Array.IndexOf(Tiers.Split(' '), tier); return i < 0 ? 1 : i / 2; }

        static readonly Dictionary<string, string> Schools = new Dictionary<string, string>
        {
            ["fire"] = "#ff7a2a", ["water"] = "#3aa0ff", ["earth"] = "#d9a03a", ["air"] = "#a8f0ee", ["healing"] = "#7dff9e", ["illusion"] = "#e58aff", ["divination"] = "#8f9cff", ["warding"] = "#ffe07a",
            ["beast_speech"] = "#c8e05a", ["growth"] = "#6fe04a", ["necromancy"] = "#4fe0a0", ["blood"] = "#ff3a4a", ["runes"] = "#5fd0ff", ["elven"] = "#b8ffc8", ["shamanic"] = "#ff9ad0", ["draconic"] = "#ff5a1a",
        };
        /// <summary>The colour of a school's light. One the game made up later gets a colour of its own from its name.</summary>
        public static Vector4 Light(string school)
        {
            if (Schools.TryGetValue(school, out var hex)) return Kit.Lin(hex);
            float h = Land.Hash(Cast.Number(school), 7) * 6;
            float C(float at) => Mathf.Clamp01(Mathf.Abs((h + at) % 6 - 3) - 1);
            return new Vector4(.25f + .75f * C(0), .25f + .75f * C(4), .25f + .75f * C(2), 1);
        }

        /// <summary>Two makes with the same key look the same.</summary>
        public static string Key(Made m) => m == null ? "" : m.item + "|" + m.tier + "|" + m.school + "|" + m.metal + "|" + m.name + "|" + Worn(m) + "|" + Power(m);
        static int Worn(Made m) => Mathf.RoundToInt(Mathf.Clamp01((float)(m.worn ?? 0)) * 4);
        static int Power(Made m) => m.school == null ? 0 : Mathf.Clamp(Mathf.RoundToInt((float)(m.power ?? 1)), 1, 3);

        static readonly Dictionary<string, Material> had = new Dictionary<string, Material>();
        static readonly Dictionary<(string, Material), Material> worn = new Dictionary<(string, Material), Material>();
        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.SubsystemRegistration)]
        static void Forget() { had.Clear(); worn.Clear(); stones.Clear(); }

        /// <summary>The look of a make. From: what an added model was painted with, or null for a thing built here.</summary>
        public static Material Of(Made m, Material from)
        {
            string k = (m == null ? "" : Grade(m.tier) + "|" + m.school + "|" + m.metal + "|" + Worn(m) + "|" + Power(m));
            if (from == null) { if (had.TryGetValue(k, out var h) && h != null) return h; }
            else if (worn.TryGetValue((k, from), out var w) && w != null) return w;
            var g = Grades[Grade(m?.tier)];
            var o = Kit.New("EdenThing");
            // a material of its own is darker in rough work and brighter in fine
            o.SetVector("_Metal", m?.metal != null ? Kit.Lin(m.metal) * (.65f + .2f * Grade(m.tier)) : Kit.Lin(g.metal)); o.SetVector("_Fit", Kit.Lin(g.fit));
            var light = m?.school != null ? Light(m.school) : Vector4.one;
            light.w = m?.school != null ? .30f + .30f * Power(m) : g.own;
            o.SetVector("_Aura", light);
                        o.SetVector("_Wear", new Vector4(m == null ? 0 : Worn(m) / 4f, m?.school == null ? 0 : .5f + .13f * Power(m), 0, 0));
            if (from == null) { o.SetVector("_Color", Vector4.one); o.SetVector("_How", new Vector4(1, 0, 1, g.shine)); return had[k] = o; }
            var pic = from.HasProperty("_BaseMap") ? from.GetTexture("_BaseMap") : from.HasProperty("_MainTex") ? from.GetTexture("_MainTex") : null;
            var c = from.HasProperty("_BaseColor") ? from.GetColor("_BaseColor") : from.HasProperty("_Color") ? from.GetColor("_Color") : Color.white;
            if (pic != null) o.SetTexture("_Map", pic);
            o.SetVector("_Color", (Vector4)c.linear);
            o.SetVector("_How", new Vector4(0, pic != null ? 1 : 0, m == null ? 0 : 1, g.shine));
            return worn[(k, from)] = o;
        }

        static readonly Dictionary<string, Material> stones = new Dictionary<string, Material>();
        /// <summary>For a mage's stone and for sparks: light in the colour of the school.</summary>
        public static Material Stone(string school)
        {
            if (stones.TryGetValue(school, out var o) && o != null) return o;
            var c = Light(school);
            o = Kit.New("EdenKit");
            o.SetVector("_Color", new Vector4(c.x, c.y, c.z, 1) * 2); o.SetVector("_Emis", c * .75f); o.SetVector("_Paint", new Vector4(0, 0, .45f, .44f));
            return stones[school] = o;
        }

        /// <summary>Gives a model that was added the look of the thing it stands for.</summary>
        public static void Dress(GameObject o, Made m)
        {
            foreach (var r in o.GetComponentsInChildren<Renderer>())
            {
                var all = r.sharedMaterials;
                for (int i = 0; i < all.Length; i++) if (all[i] != null) all[i] = Of(m, all[i]);
                r.sharedMaterials = all;
            }
        }
    }

    /// <summary>
    /// Models that were added under Resources/Eden/Held, by name. The most particular one that is there is used: the thing's own name, then its kind of
    /// item, then its shape; each may have a "_fine" (tier A and up) or "_poor" (tier G and F) of its own, and a shape may have "_2" to "_9" besides, which
    /// different people have.
    /// </summary>
    public static class Models
    {
        static readonly Dictionary<string, GameObject> had = new Dictionary<string, GameObject>();
        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.SubsystemRegistration)]
        static void Forget() => had.Clear();

        static GameObject Get(string n)
        {
            if (!had.TryGetValue(n, out var o)) had[n] = o = Resources.Load<GameObject>("Eden/Held/" + n);
            return o;
        }

        /// <summary>A name as a file would have it: "Greyfang's Bane" is greyfangs_bane.</summary>
        public static string Slug(string s)
        {
            var o = new System.Text.StringBuilder();
            foreach (char c in s.ToLowerInvariant())
                if (char.IsLetterOrDigit(c)) o.Append(c);
                else if (c != '\'' && c != '’' && o.Length > 0 && o[o.Length - 1] != '_') o.Append('_');
            return o.ToString().TrimEnd('_');
        }

        public static GameObject Find(string shape, Made m, int own)
        {
            GameObject o;
            if (m?.name != null && (o = Get(Slug(m.name))) != null) return o;
            int g = m == null ? 1 : Finish.Grade(m.tier);
            string sort = g >= 3 ? "_fine" : g == 0 ? "_poor" : null;
            string item = m?.item != null ? Slug(m.item) : shape;
            if (item != shape && (sort != null && (o = Get(item + sort)) != null || (o = Get(item)) != null)) return o;
            if (sort != null && (o = Get(shape + sort)) != null) return o;
            int n = 1;
            while (n < 9 && Get(shape + "_" + (n + 1)) != null) n++;
            int pick = (own & 0x7fffffff) % n;
            return pick > 0 ? Get(shape + "_" + (pick + 1)) : Get(shape);
        }
    }
}
