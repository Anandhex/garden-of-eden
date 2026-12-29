// The shapes of plants (N129), built here from what the catalog says of a kind: its form, its height and its colours. Soft masses of leaf with
// small painted cards over them, lit as one round thing. Everything is one mesh and one material (the pictures of flora.png, coloured by the
// points of the mesh), so a wood of twenty kinds costs what a wood of one does. To restyle the plants change the pictures (Tools/flora/paint.py),
// the numbers here, or the catalog's colours; nothing else knows how a plant is made.
using System;
using System.Collections.Generic;
using UnityEngine;

namespace GardenOfEden.World
{
    public class FloraShape
    {
        const int Spray = 0, Bough = 1, Narrow = 2, Frond = 3, Grass = 4, Open = 5, Cup = 6, Spike = 7, Umbel = 8, Plain = 9, Pad = 10, Ears = 11, Blossom = 12, Berries = 13, Broad = 14, Straps = 15;
        public readonly List<Vector3> v = new List<Vector3>(), n = new List<Vector3>(), c = new List<Vector3>();
        public readonly List<Vector2> u = new List<Vector2>();
        public readonly List<int> t = new List<int>();
        /// <summary>The solid insides of its crown: middle, half width, half height.</summary>
        public readonly List<float[]> crown = new List<float[]>();
        /// <summary>Its trunk, from the ground up in rounds: middle x, height, middle z, how thick. Empty when it has none.</summary>
        public readonly List<float[]> stem = new List<float[]>();
        uint seed;

        float R() { unchecked { seed = (seed ^ (seed >> 15)) * 0x2c1b3c6d + 0x9e3779b9; return ((seed ^ (seed >> 13)) & 0xffffff) / 16777216f; } }
        float B(float a, float z) => a + (z - a) * R();

        static Vector3 Lin(string hex) { var q = Kit.Lin(hex); return new Vector3(q.x, q.y, q.z); }
        /// <summary>The catalog's greens are bright, for a map; a leaf in life throws back a tenth of the light, and never one pure colour.</summary>
        static Vector3 Leaf(string hex) { var c = Lin(hex); float g = c.x * .3f + c.y * .6f + c.z * .1f, green = Mathf.Clamp01((c.y - Mathf.Max(c.x, c.z)) / Mathf.Max(c.y, .01f) * 2.5f); return Times(Vector3.Lerp(new Vector3(g, g, g * .8f), c, Mathf.Lerp(.90f, .90f, green)), Mathf.Lerp(.74f, .56f, green)); }
        static Vector3 Times(Vector3 a, float k) => new Vector3(a.x * k, a.y * k, a.z * k);
        static Vector3 Warm(Vector3 a, float k) => new Vector3(a.x * k * 1.06f, a.y * k * 1.02f, a.z * k * .9f);

        void Point(Vector3 p, Vector3 nn, float U, float V, Vector3 col) { v.Add(p); n.Add(nn); u.Add(new Vector2(U, V)); c.Add(col); }

        /// <summary>A picture stood in the air: its middle, half its width and height as directions, the way it is lit, and its colour at the foot and top.</summary>
        void Card(int cell, Vector3 at, Vector3 right, Vector3 up, Vector3 nn, Vector3 low, Vector3 high)
        {
            float x = (cell % 4) * .25f, y = 1 - (cell / 4 + 1) * .25f; const float e = .003f;
            int k = v.Count;
            Point(at - right - up, nn, x + e, y + e, low); Point(at - right + up, nn, x + e, y + .25f - e, high);
            Point(at + right + up, nn, x + .25f - e, y + .25f - e, high); Point(at + right - up, nn, x + .25f - e, y + e, low);
            t.Add(k); t.Add(k + 1); t.Add(k + 2); t.Add(k); t.Add(k + 2); t.Add(k + 3);
        }

        static readonly Vector2 Flat = new Vector2(.375f, .375f);
        /// <summary>What shows between the leaves: shade from near, but from far off the lump is most of what is seen, so it keeps its colour.</summary>
        static Vector3 Inside(Vector3 col, bool far) => Times(col, far ? .55f : .28f);

        /// <summary>A soft lump of leaf: dark underneath, sunlit on top.</summary>
        void Puff(Vector3 at, float rx, float ry, Vector3 col, int across, int down, float lump = .12f)
        {
            int k = v.Count; float a0 = B(0, 6.3f), a1 = B(0, 6.3f);
            for (int j = 0; j <= down; j++) for (int i = 0; i <= across; i++)
            {
                float f = Mathf.PI * j / down, a = Mathf.PI * 2 * i / across, y = Mathf.Cos(f), s = Mathf.Sin(f);
                float w = 1 + lump * s * (Mathf.Sin(a * 3 + a0) + Mathf.Sin(a * 2 + f * 4 + a1));
                var d = new Vector3(Mathf.Cos(a) * s, y, Mathf.Sin(a) * s);
                v.Add(at + new Vector3(d.x * rx * w, d.y * ry * w, d.z * rx * w)); n.Add(d); u.Add(Flat);
                c.Add(Warm(col, .56f + .34f * (y * .5f + .5f)));
            }
            for (int j = 0; j < down; j++) for (int i = 0; i < across; i++)
            {
                int q = k + j * (across + 1) + i;
                if (j > 0) { t.Add(q); t.Add(q + 1); t.Add(q + across + 1); }
                if (j < down - 1) { t.Add(q + 1); t.Add(q + across + 2); t.Add(q + across + 1); }
            }
        }

        /// <summary>How wide the picture of bark is laid, in metres, and its middle colour.</summary>
        const float Wide = .9f;
        static readonly Vector3 Bark = new Vector3(.126f, .101f, .073f);
        /// <summary>A trunk or bough, round and tapering.</summary>
        void Limb(Vector3 a, Vector3 b, float ra, float rb, Vector3 col, int sides = 6)
        {
            var d = (b - a).normalized; var x = Vector3.Cross(d, Mathf.Abs(d.y) > .9f ? Vector3.right : Vector3.up).normalized; var z = Vector3.Cross(x, d);
            int k = v.Count; bool bark = ra > .045f;
            // bark goes round it a whole number of times, and on from one length to the next; the places of bark in the shader begin at 2
            float round = Mathf.Max(1, Mathf.RoundToInt(ra * 6.283f / Wide)), v0 = a.y / Wide, v1 = v0 + (b - a).magnitude / Wide;
            var c0 = bark ? new Vector3(Mathf.Min(3, col.x / Bark.x), Mathf.Min(3, col.y / Bark.y), Mathf.Min(3, col.z / Bark.z)) : col;
            for (int i = 0; i <= sides; i++)
            {
                float q = Mathf.PI * 2 * i / sides, u0 = 2 + round * i / sides; var o = x * Mathf.Cos(q) + z * Mathf.Sin(q);
                Point(a + o * ra, o, bark ? u0 : Flat.x, bark ? v0 : Flat.y, Times(c0, .85f)); Point(b + o * rb, o, bark ? u0 : Flat.x, bark ? v1 : Flat.y, c0);
            }
            for (int i = 0; i < sides; i++) { int q = k + i * 2; t.Add(q); t.Add(q + 1); t.Add(q + 3); t.Add(q); t.Add(q + 3); t.Add(q + 2); }
        }

        /// <summary>A trunk that swells at the root and bends a little.</summary>
        Vector3 Trunk(float h, float r, float bend, Vector3 col, int sides)
        {
            float a = B(0, 6.3f); var m = new Vector3(Mathf.Cos(a) * bend * .5f, h * .5f, Mathf.Sin(a) * bend * .5f); var e = new Vector3(Mathf.Cos(a) * bend, h, Mathf.Sin(a) * bend);
            var f = new Vector3(m.x * .1f, h * .1f, m.z * .1f);
            Limb(new Vector3(0, -.15f, 0), f, r * 1.7f, r * 1.12f, col, sides); Limb(f, m, r * 1.12f, r * .9f, col, sides); Limb(m, e, r * .9f, r * .68f, col, sides);
            stem.Add(new[] { 0, 0, 0, r * 1.7f }); stem.Add(new[] { f.x, f.y, f.z, r * 1.12f }); stem.Add(new[] { m.x, m.y, m.z, r * .9f }); stem.Add(new[] { e.x, e.y, e.z, r * .68f });
            return e;
        }

        /// <summary>Leaves over a lump: cards that lie along it and stand off it a little, lit as the crown is.</summary>
        void Leaves(int cell, Vector3 at, float rx, float ry, int count, float size, Vector3 col, Vector3 mid, float lift = .9f, bool deep = false)
        {
            for (int i = 0; i < count; i++)
            {
                // spread evenly over the lump, few underneath
                float y = 1 - (cell == Bough ? 1.95f : 1.62f) * (i + .5f) / count, s = Mathf.Sqrt(Mathf.Max(0, 1 - y * y)), a = i * 2.39996f + B(-.25f, .25f);
                var d = new Vector3(Mathf.Cos(a) * s, y, Mathf.Sin(a) * s);
                var p = at + new Vector3(d.x * rx, d.y * ry, d.z * rx) * (lift * (deep ? B(.62f, 1.10f) : 1));
                var side = Vector3.Cross(Vector3.up, d); side = side.sqrMagnitude < .01f ? Vector3.right : side.normalized;
                var up = Vector3.Cross(d, side).normalized;
                // tipped outwards, and turned any way round
                float q = B(-.9f, .9f), e = size * B(.8f, 1.2f); var tip = (up + d * B(.1f, .75f)).normalized;
                var right = side * Mathf.Cos(q) + tip * Mathf.Sin(q); var over = tip * Mathf.Cos(q) - side * Mathf.Sin(q);
                var light = (d * .75f + (p - mid).normalized * .5f + Vector3.up * .25f).normalized;
                float k = .74f + .36f * Mathf.Clamp01(y * .6f + .5f) + B(-.10f, .10f);
                Card(cell, p, right * e, over * e, light, Warm(col, k * .86f), Warm(col, k * 1.06f));
            }
        }

        // ---- a plant ----

        /// <summary>One plant with its foot at nothing, in metres. `far`: the light shape for a distance. `wide` limits what grows low to about its tile.</summary>
        public void Build(FloraKind k, FloraLook l, int shape, bool far = false)
        {
            seed = 17; foreach (char q in k.id) unchecked { seed = seed * 31 + q; }
            seed += (uint)shape * 977; for (int i = 0; i < 4; i++) R();
            float H = (float)k.h * (k.h >= 1.5 ? .9f + shape * .1f : .95f + shape * .08f);
            Vector3 leaf = k.form == "stones" || k.form == "shells" || k.form == "log" || k.form == "stump" ? Times(Lin(l.leaf), .8f) : Leaf(l.leaf), bark = Lin(k.bark ?? "#6b4d36");
            Vector3? flower = l.flower != null ? Lin(l.flower) : (Vector3?)null, fruit = l.fruit != null ? Lin(l.fruit) : (Vector3?)null;
            if (!Tree(k, l, H, leaf, bark, flower, fruit, far) && !Bush(k, l, H, leaf, bark, flower, fruit, far)) Herb(k, l, H, leaf, flower, fruit);
        }

        struct Lump { public float x, y, z, rx, ry; }
        static Lump L(float x, float y, float z, float rx, float ry) => new Lump { x = x, y = y, z = z, rx = rx, ry = ry };

        bool Tree(FloraKind k, FloraLook l, float H, Vector3 leaf, Vector3 bark, Vector3? flower, Vector3? fruit, bool far)
        {
            bool bare = l.state == "bare", dense = k.form == "fruit" || k.id == "hawthorn";
            int sides = far ? 3 : 7; float r = .035f * H + .04f;
            var lumps = new List<Lump>(); int cell = Spray; float size = .058f * H + .1f + Mathf.Min(.1f, H * .012f), trunk; var joint = new List<Vector3>();
            switch (k.form)
            {
                case "round": trunk = .42f; Crown(lumps, H, .3f, .66f, .27f, .2f, 5); break;
                case "dome": trunk = .36f; r *= 1.15f; Crown(lumps, H, .37f, .62f, .3f, .22f, 6); break;
                case "fruit": trunk = .36f; Crown(lumps, H, .3f, .66f, .29f, .23f, 4); break;
                case "gnarled": trunk = .34f; r *= 1.7f; cell = Narrow; Crown(lumps, H, .36f, .7f, .27f, .19f, 4); break;
                case "multi": trunk = 0; r *= .55f; Crown(lumps, H, .28f, .6f, .27f, .3f, 4); break;
                case "birch": trunk = .8f; r *= .72f; for (int i = 0; i < 6; i++) { float y = .4f + i * .1f, a = i * 2.4f + B(0, 1), w = .15f * (1.25f - i * .14f); lumps.Add(L(Mathf.Cos(a) * w * H * .8f, y * H, Mathf.Sin(a) * w * H * .8f, w * H, .1f * H)); } size *= .8f; break;
                case "pollard": trunk = .45f; r *= 2f; cell = Narrow; lumps.Add(L(0, H * .68f, 0, H * .34f, H * .26f)); break;
                case "weeping": trunk = .5f; r *= 1.3f; cell = Narrow; Crown(lumps, H, .3f, .74f, .27f, .17f, 5); break;
                case "scots": trunk = .8f; r *= .85f; cell = Bough; foreach (var q in new[] { .52f, .62f, .74f, .84f, .93f }) { float a = q * 23 + B(0, 1), w = q > .9f ? 0 : .2f; lumps.Add(L(Mathf.Cos(a) * w * H, q * H, Mathf.Sin(a) * w * H, H * .19f, H * .065f)); } size *= .9f; break;
                case "umbrella": trunk = .74f; cell = Bough; r *= 1.05f; for (int i = 0; i < 6; i++) { float a = i * 1.257f, w = i == 5 ? 0 : .3f; lumps.Add(L(Mathf.Cos(a) * w * H, H * (i == 5 ? .87f : .81f), Mathf.Sin(a) * w * H, H * .24f, H * .09f)); } break;
                case "column": trunk = .2f; cell = k.winter == "ever" ? Bough : Spray; for (int i = 0; i < 5; i++) { float y = .17f + i * .18f; lumps.Add(L(B(-.01f, .01f) * H, y * H, B(-.01f, .01f) * H, H * (.115f - (i > 2 ? (i - 2) * .032f : i == 0 ? .02f : 0)), H * .135f)); } size *= .62f; break;
                case "spire": trunk = .15f; cell = k.id == "juniper" ? Bough : Spray; for (int i = 0; i < 4; i++) lumps.Add(L(B(-.02f, .02f) * H, (.2f + i * .21f) * H, B(-.02f, .02f) * H, H * (.25f - i * .055f), H * .17f)); size *= .72f; break;
                case "cone":
                case "larch": Conifer(k, l, H, leaf, bark, fruit, r * .55f, far); return true;
                case "palm": Palm(H, leaf, bark, r, far); return true;
                case "snag": bare = true; trunk = .5f; r *= 1.2f; Crown(lumps, H, .3f, .75f, .2f, .15f, 3); break;
                default: return false;
            }
            var top = trunk > 0 ? Trunk(H * trunk, r, H * .04f * B(.4f, 1.6f) * (k.form == "gnarled" ? 2.4f : 1), bark, sides) : Vector3.zero;
            if (k.id == "birch" && !far) for (int i = 0; i < 9; i++) { float a = B(0, 6.3f), y = B(.04f, .5f) * H; var o = new Vector3(Mathf.Cos(a), 0, Mathf.Sin(a)); Card(Plain, new Vector3(top.x * y / (trunk * H), y, top.z * y / (trunk * H)) + o * r * 1.02f, Vector3.Cross(Vector3.up, o) * r * .55f, Vector3.up * .035f, o, Lin("#38332e"), Lin("#38332e")); }
            var mid = new Vector3(0, H * .6f, 0);
            // boughs, seen through the leaves and bare in winter
            foreach (var q in lumps)
            {
                var e = new Vector3(q.x, q.y, q.z);
                var from = trunk > 0 ? new Vector3(top.x * Mathf.Min(1, q.y / (H * trunk) - .2f), Mathf.Min(H * trunk * .98f, q.y - H * .1f), top.z * Mathf.Min(1, q.y / (H * trunk) - .2f)) : new Vector3(q.x * .15f, 0, q.z * .15f);
                if (!far || bare) Limb(from, e, r * .46f, r * .13f, bark, far ? 3 : 5);
                if (!bare) continue;
                for (int i = 0; i < (far ? 2 : 5); i++)
                {
                    float a = i * 1.26f + B(0, .6f); var tip = e + new Vector3(Mathf.Cos(a) * q.rx * .95f, q.ry * B(.25f, 1.1f), Mathf.Sin(a) * q.rx * .95f); var m = Vector3.Lerp(from, e, B(.55f, .95f));
                    Limb(m, tip, r * .16f, r * .035f, bark, 3);
                    if (far || k.form == "snag") continue;
                    for (int j = 0; j < 2; j++) Limb(Vector3.Lerp(m, tip, .55f), tip + new Vector3(B(-.5f, .5f) * q.rx, B(.1f, .7f) * q.ry, B(-.5f, .5f) * q.rx), r * .07f, r * .02f, bark, 3);
                    joint.Add(tip);
                }
            }
            if (bare)
            {
                foreach (var p in joint)
                {
                    if (flower != null) Card(Blossom, p, Turn(size * .75f), Vector3.up * size * .75f, Vector3.up, flower.Value, Warm(flower.Value, 1.05f));
                    if (fruit != null) Card(Berries, p, Turn(size * .6f), Vector3.up * size * .6f, Vector3.up, fruit.Value, fruit.Value);
                }
                return true;
            }
            foreach (var q in lumps)
            {
                var at = new Vector3(q.x, q.y, q.z);
                var core = Inside(flower != null && dense ? Vector3.Lerp(leaf, flower.Value, far ? .6f : .25f) : leaf, far);
                crown.Add(new[] { q.x, q.y, q.z, q.rx, q.ry });
                Puff(at, q.rx * (far ? .74f : .58f), q.ry * (far ? .74f : .58f), core, far ? 5 : 7, far ? 3 : 4, .2f);
                int cards = far ? 9 : Mathf.Clamp((int)(q.rx * q.ry * 15 / (size * size)), 24, 84);
                Leaves(cell, at, q.rx, q.ry, cards, far ? size * 1.7f : size * .92f, flower != null && dense ? Vector3.Lerp(leaf, flower.Value, .25f) : leaf, mid, .95f, !far);
                if (flower != null) Leaves(Blossom, at, q.rx * 1.12f, q.ry * 1.12f, dense ? (far ? 5 : cards) : far ? 2 : cards / 3, far ? size * 1.5f : size * .85f, flower.Value, mid);
                if (fruit != null && !far) Leaves(Berries, at, q.rx * 1.08f, q.ry * 1.05f, Mathf.Max(3, cards / 3), size * .8f, fruit.Value, mid);
                if (k.form == "weeping")
                    for (int i = 0; i < (far ? 3 : 9); i++) { float a = i * .7f + B(0, .4f), len = H * B(.14f, .24f); var o = new Vector3(Mathf.Cos(a), 0, Mathf.Sin(a)); Card(Narrow, at + o * q.rx * .95f + Vector3.down * (len * .75f), Vector3.Cross(Vector3.up, o) * size * 1.1f, Vector3.down * len, o, Warm(leaf, 1), Warm(leaf, .74f)); }
                if (k.form == "pollard")
                    for (int i = 0; i < (far ? 5 : 16); i++) { float a = i * 2.4f, s = B(.3f, .9f); var d = new Vector3(Mathf.Cos(a) * s, 1, Mathf.Sin(a) * s).normalized; Card(Narrow, new Vector3(top.x, H * .45f, top.z) + d * H * .33f, Turn(size * .9f), d * H * .27f, d, Warm(leaf, .7f), Warm(leaf, 1.1f)); }
            }
            return true;
        }

        Vector3 Turn(float k) { float a = B(0, 6.3f); return new Vector3(Mathf.Cos(a) * k, 0, Mathf.Sin(a) * k); }

        void Crown(List<Lump> o, float H, float wide, float high, float rx, float ry, int n)
        {
            float a0 = B(0, 6.3f);
            for (int i = 0; i < n; i++) { float a = a0 + i * 6.283f / n + B(-.25f, .25f), w = wide * B(.55f, .75f) * H; o.Add(L(Mathf.Cos(a) * w, (high + B(-.07f, .05f)) * H, Mathf.Sin(a) * w, rx * B(.78f, .95f) * H, ry * B(.85f, 1) * H)); }
            o.Add(L(0, (high + .13f) * H, 0, rx * 1.02f * H, ry * 1.02f * H));
        }

        void Conifer(FloraKind k, FloraLook l, float H, Vector3 leaf, Vector3 bark, Vector3? fruit, float r, bool far)
        {
            bool bare = l.state == "bare", airy = k.form == "larch";
            Limb(new Vector3(0, -.1f, 0), new Vector3(0, H * .96f, 0), r * 1.2f, r * .1f, bark, far ? 4 : 7);
            stem.Add(new[] { 0, 0, 0, r * 1.2f }); stem.Add(new[] { 0, H * .96f, 0, r * .1f });
            int tiers = far ? 4 : airy ? 11 : 12; float R0 = H * (airy ? .2f : .25f);
            for (int i = 0; i < tiers; i++)
            {
                float f = i / (float)tiers, y = H * (.13f + f * .82f), w = R0 * (1 - f * .9f), drop = w * (airy ? .34f : .5f), hgt = H * .92f / tiers;
                if (bare) { for (int j = 0; j < (far ? 3 : 6); j++) { float a = j * 1.05f + i * .6f; Limb(new Vector3(0, y, 0), new Vector3(Mathf.Cos(a) * w, y + w * .12f, Mathf.Sin(a) * w), r * .22f, r * .04f, bark, 3); } continue; }
                // the dark inside of a tier, then its boughs hanging over the one below
                crown.Add(new[] { 0, y, 0, w * .85f, hgt });
                Skirt(y - drop * .4f, y + hgt * (airy ? .5f : 1.1f), w * (airy ? .5f : far ? .8f : .46f), w * .16f, Inside(leaf, far), far ? 6 : 12);
                int n = far ? 7 : Mathf.Max(8, (int)(17 - f * 9));
                for (int j = 0; j < n; j++)
                {
                    float a = (j + (i % 2) * .5f) * 6.283f / n + B(-.12f, .12f), len = w * B(.9f, 1.12f); var o = new Vector3(Mathf.Cos(a), 0, Mathf.Sin(a));
                    var d = (o * len + Vector3.down * drop) * .5f; float k1 = .78f + .3f * f + B(-.06f, .06f);
                    Card(Bough, new Vector3(0, y + hgt * .62f, 0) + d, Vector3.Cross(Vector3.up, o) * Mathf.Max(.2f, w * (far ? .62f : .5f)), d, (o * .6f + Vector3.up * .8f).normalized, Warm(leaf, k1 * .7f), Warm(leaf, k1 * 1.35f));
                    if (fruit != null && !far && i > 7 && j % 3 == 0) Limb(new Vector3(0, y + hgt * .62f, 0) + d * 1.7f, new Vector3(0, y + hgt * .62f - .24f, 0) + d * 1.7f, .05f, .03f, fruit.Value, 4);
                }
            }
            if (!bare) for (int j = 0; j < 2; j++) Card(Bough, new Vector3(0, H * .95f, 0), new Vector3(j == 0 ? H * .035f : 0, 0, j == 0 ? 0 : H * .035f), Vector3.up * H * .07f, Vector3.up, leaf, Warm(leaf, 1.15f));
        }

        void Skirt(float y0, float y1, float r0, float r1, Vector3 leaf, int sides)
        {
            int k = v.Count;
            for (int i = 0; i <= sides; i++) { float a = Mathf.PI * 2 * i / sides, w = i % 2 == 0 ? 1 : .88f; var o = new Vector3(Mathf.Cos(a), 0, Mathf.Sin(a)); var nn = (o + Vector3.up * .5f).normalized; Point(o * r0 * w + Vector3.up * y0, nn, Flat.x, Flat.y, Times(leaf, .62f)); Point(o * r1 + Vector3.up * y1, nn, Flat.x, Flat.y, Times(leaf, .95f)); }
            for (int i = 0; i < sides; i++) { int q = k + i * 2; t.Add(q); t.Add(q + 1); t.Add(q + 3); t.Add(q); t.Add(q + 3); t.Add(q + 2); }
        }

        void Palm(float H, Vector3 leaf, Vector3 bark, float r, bool far)
        {
            var top = Trunk(H * .72f, r * 1.1f, H * .07f, bark, far ? 4 : 8); int n = far ? 7 : 18;
            for (int i = 0; i < n; i++)
            {
                float a = i * 2.4f, tip = i < n / 2 ? B(.1f, .5f) : B(-.7f, .05f), len = H * B(.26f, .34f); var o = new Vector3(Mathf.Cos(a), 0, Mathf.Sin(a)); var s = Vector3.Cross(Vector3.up, o) * len * .3f;
                var d1 = (o + Vector3.up * (tip + .55f)).normalized * len * .5f; var d2 = (o + Vector3.up * (tip - .75f)).normalized * len * .5f; var nn = (Vector3.up + o * .5f).normalized;
                // a frond in two halves, bent over at its middle
                int k = v.Count; const float x = .75f, y = .75f, e = .004f; var m = top + d1; var end = m + d2 * 1.2f;
                Point(top - s * .5f, nn, x + e, y + e, Warm(leaf, .6f)); Point(top + s * .5f, nn, x + .25f - e, y + e, Warm(leaf, .6f)); Point(m - s, nn, x + e, y + .125f, leaf); Point(m + s, nn, x + .25f - e, y + .125f, leaf); Point(end - s, nn, x + e, y + .25f - e, Warm(leaf, 1.12f)); Point(end + s, nn, x + .25f - e, y + .25f - e, Warm(leaf, 1.12f));
                t.AddRange(new[] { k, k + 2, k + 3, k, k + 3, k + 1, k + 2, k + 4, k + 5, k + 2, k + 5, k + 3 });
            }
        }

        bool Bush(FloraKind k, FloraLook l, float H, Vector3 leaf, Vector3 bark, Vector3? flower, Vector3? fruit, bool far)
        {
            var lumps = new List<Lump>(); int cell = k.leaf == "#8a9a80" || k.id == "rosemary" || k.form == "spiny" ? Narrow : Spray; float size = Mathf.Max(.13f, H * .24f), W;
            switch (k.form)
            {
                case "bush": W = H * .52f; if (k.id == "box") { Puff(new Vector3(0, H * .48f, 0), H * .5f, H * .52f, Times(leaf, 1.15f), 12, 8, .01f); Leaves(Spray, new Vector3(0, H * .48f, 0), H * .5f, H * .52f, far ? 6 : 34, H * .15f, leaf, Vector3.zero, 1); return true; } break;
                case "mound": W = H * .8f; break;
                case "spiny": W = H * .5f; break;
                case "arch": W = H * .75f; break;
                default: return false;
            }
            if (l.state == "bare")
            {
                for (int i = 0; i < (far ? 5 : 13); i++)
                {
                    float a = i * 2.4f, s = B(.2f, 1) * W; var tip = new Vector3(Mathf.Cos(a) * s, H * B(.65f, 1) * (1 - s / W * .3f), Mathf.Sin(a) * s);
                    Limb(new Vector3(tip.x * .15f, 0, tip.z * .15f), tip, .012f + H * .012f, .005f, bark, 3);
                    if (flower != null) Card(Blossom, tip, Turn(size * .6f), Vector3.up * size * .6f, Vector3.up, flower.Value, flower.Value);
                    if (fruit != null) Card(Berries, tip, Turn(size * .6f), Vector3.up * size * .6f, Vector3.up, fruit.Value, fruit.Value);
                }
                return true;
            }
            float a0 = B(0, 6.3f);
            for (int i = 0; i < 3; i++) { float a = a0 + i * 2.1f; lumps.Add(L(Mathf.Cos(a) * W * .42f, H * .38f, Mathf.Sin(a) * W * .42f, W * .58f, H * .38f)); }
            lumps.Add(L(0, H * .6f, 0, W * .6f, H * .38f));
            var mid = Vector3.zero;
            bool heath = k.form == "mound" && k.h < 1, thick = k.form == "spiny" || heath;
            foreach (var q in lumps)
            {
                var at = new Vector3(q.x, q.y, q.z);
                Puff(at, q.rx * .62f, q.ry * .62f, Inside(far && flower != null && thick ? Vector3.Lerp(leaf, flower.Value, .35f) : leaf, far), far ? 5 : 7, far ? 3 : 4);
                Leaves(cell, at, q.rx, q.ry, far ? 5 : 26, far ? size * 1.6f : size * .92f, leaf, mid, .95f, !far);
                if (flower != null && heath) for (int i = 0; i < (far ? 2 : 7); i++) { float a = i * 2.4f, s = q.rx * .8f * Mathf.Sqrt((i + .5f) / 7); Card(Spike, at + new Vector3(Mathf.Cos(a) * s, q.ry * .95f, Mathf.Sin(a) * s), Turn(H * .11f), Vector3.up * H * .26f, Vector3.up, Warm(flower.Value, .8f), Warm(flower.Value, 1.1f)); }
                else if (flower != null) Leaves(k.id.StartsWith("rose", StringComparison.Ordinal) || k.id == "rockrose" ? Open : Blossom, at, q.rx * 1.12f, q.ry * 1.1f, far ? 2 : thick ? 9 : 5, k.id.StartsWith("ro", StringComparison.Ordinal) ? .09f : size * .8f, flower.Value, mid);
                if (fruit != null && !far) Leaves(Berries, at, q.rx * 1.1f, q.ry * 1.08f, 4, size * .75f, fruit.Value, mid);
            }
            return true;
        }

        /// <summary>A stem with a picture at its end that faces up or out.</summary>
        void Head(int cell, float x, float z, float h, float w, float tall, Vector3 stem, Vector3 col, float tilt = .45f)
        {
            var top = new Vector3(x + B(-.04f, .04f), h, z + B(-.04f, .04f)); var side = Turn(.012f);
            Card(Plain, new Vector3(x, h / 2, z), side, new Vector3((top.x - x) / 2, h / 2, (top.z - z) / 2), Vector3.up, Times(stem, .6f), Times(stem, .95f));
            if (cell == Open)
            {
                float a = B(0, 6.3f); var o = new Vector3(Mathf.Cos(a), 0, Mathf.Sin(a)); var nn = (Vector3.up + o * tilt).normalized; var right = Vector3.Cross(o, Vector3.up); var up = Vector3.Cross(nn, right);
                Card(Open, top, right * w, up * w, Vector3.up, Times(col, .96f), Warm(col, 1.08f));
                return;
            }
            var s1 = Turn(w); var s2 = new Vector3(-s1.z, 0, s1.x);
            foreach (var s in new[] { s1, s2 }) Card(cell, top + Vector3.up * tall * .8f, s, Vector3.up * tall, Vector3.up, Times(col, .86f), Warm(col, 1.1f));
        }

        void Tufts(int cell, int count, float spread, float w, float h, Vector3 col, float lean = .25f)
        {
            for (int i = 0; i < count; i++)
            {
                float a = i * 2.4f + B(-.3f, .3f), s = spread * Mathf.Sqrt((i + .3f) / count); var at = new Vector3(Mathf.Cos(a) * s, 0, Mathf.Sin(a) * s); float e = h * B(.78f, 1.08f);
                var up = new Vector3(Mathf.Cos(a) * lean * e * .5f, e / 2, Mathf.Sin(a) * lean * e * .5f);
                Card(cell, at + up, Turn(w * B(.85f, 1.15f)), up, Vector3.up, Warm(col, .56f), Warm(col, 1.1f));
            }
        }

        void Herb(FloraKind k, FloraLook l, float H, Vector3 leaf, Vector3? flower, Vector3? fruit)
        {
            const float S = .52f;   // how far from its middle a patch of one plant spreads
            bool crop = k.Is("crop"), dry = l.state == "turned"; var f = flower ?? Vector3.one; var stem = Times(leaf, .9f);
            void Heads(int cell, int count, float w, float tall, float low = .72f) { for (int i = 0; i < count; i++) { float a = i * 2.4f + B(0, .5f), s = S * Mathf.Sqrt((i + .5f) / count); Head(cell, Mathf.Cos(a) * s, Mathf.Sin(a) * s, H * B(low, 1) - tall * .5f, w, tall, stem, f); } }
            switch (k.form)
            {
                case "daisy": Tufts(Narrow, 7, S, .17f, H * .62f, leaf); if (flower != null) Heads(Open, 9, Mathf.Clamp(H * .13f, .05f, .085f), 0); break;
                case "star": Tufts(k.h > .5 ? Narrow : Broad, 7, S, .14f, Mathf.Max(.1f, H * .7f), leaf); if (flower != null) Heads(Open, crop ? 16 : 12, k.h > .3 ? .055f : .042f, 0, .8f); break;
                case "cup": Tufts(k.h > .35 ? Narrow : Broad, 7, S, .16f, H * .66f, leaf); if (flower != null) Heads(Cup, 8, k.id == "peony" || k.id == "steppe_peony" ? .11f : .055f, k.id == "peony" ? .09f : .055f); break;
                case "bell": Tufts(Straps, 7, S, .11f, H * .72f, leaf, .4f); if (flower != null) Heads(Spike, 11, H * .13f, H * .2f); else if (fruit != null) for (int i = 0; i < 6; i++) Card(Berries, new Vector3(B(-S, S), H * .7f, B(-S, S)), Turn(.07f), Vector3.up * .07f, Vector3.up, fruit.Value, fruit.Value); break;
                case "ball":
                    Tufts(k.h > .4 ? Narrow : Broad, 7, S, .17f, H * .66f, leaf);
                    if (flower != null || fruit != null || (dry && k.winter == "dry")) { f = flower ?? fruit ?? Times(leaf, .7f); for (int i = 0; i < 8; i++) { float x = B(-S, S) * .85f, z = B(-S, S) * .85f, h = H * B(.72f, 1), w = k.h > .9 ? .055f : .036f; Head(Cup, x, z, h, w * 1.1f, w, stem, f); Puff(new Vector3(x, h, z), w, w * .9f, Times(leaf, 1.2f), 5, 3, 0); } }
                    break;
                case "umbel": Tufts(Frond, 7, S * .8f, H * .17f, H * .58f, leaf, .7f); if (flower != null) Heads(Umbel, k.h > 1.2 ? 4 : 7, H * .17f, H * .13f); else if (dry) { f = Times(leaf, .85f); Heads(Umbel, 4, H * .15f, H * .13f); } break;
                case "spike": Tufts(Broad, 6, S * .8f, .17f, Mathf.Min(.45f, H * .45f), leaf, .5f); if (flower != null) { for (int i = 0; i < (k.h > 1.1 ? 5 : 8); i++) { float a = i * 2.4f, s = S * .8f * Mathf.Sqrt((i + .5f) / 8), h = H * B(.8f, 1.05f); Head(Spike, Mathf.Cos(a) * s, Mathf.Sin(a) * s, h * .45f, Mathf.Max(.04f, H * .06f), h * .3f, stem, f); } } else Tufts(Narrow, 4, S * .6f, .12f, H * .62f, leaf, .1f); break;
                case "fern": for (int i = 0; i < 13; i++) { float a = i * 2.4f, len = H * B(.95f, 1.3f), s = .2f * R(); var o = new Vector3(Mathf.Cos(a), 0, Mathf.Sin(a)); var up = (o * .85f + Vector3.up * B(.5f, .95f)).normalized * len * .5f; Card(Frond, o * s + up, Vector3.Cross(Vector3.up, o) * len * .27f, up, (Vector3.up + o * .4f).normalized, Warm(leaf, .55f), Warm(leaf, 1.12f)); } break;
                case "leafy": Tufts(Broad, crop ? 12 : 9, S * (crop ? 1.2f : 1), Mathf.Clamp(H * .4f, .12f, .28f), H, leaf, .3f); if (flower != null) for (int i = 0; i < 6; i++) Card(Blossom, new Vector3(B(-S, S), H * B(.7f, .95f), B(-S, S)), Turn(.12f), Vector3.up * .12f, Vector3.up, f, f); if (fruit != null) for (int i = 0; i < 6; i++) Card(Berries, new Vector3(B(-S, S), H * B(.4f, .85f), B(-S, S)), Turn(.11f), Vector3.up * .11f, Vector3.up, fruit.Value, fruit.Value); break;
                case "heads": for (int i = 0; i < 5; i++) { float a = i * 1.257f, s = i == 4 ? 0 : .5f; var at = new Vector3(Mathf.Cos(a) * s, H * .42f, Mathf.Sin(a) * s); Puff(at, H * .34f, H * .34f, Times(leaf, 1.35f), 7, 5, .05f); for (int j = 0; j < 6; j++) { float q = j * 1.05f; var o = new Vector3(Mathf.Cos(q), 0, Mathf.Sin(q)); var up = (o + Vector3.up * .7f).normalized * H * .36f; Card(Pad, at + Vector3.down * H * .28f + up * 1.1f, Vector3.Cross(Vector3.up, o) * H * .34f, up, (Vector3.up + o).normalized, Warm(leaf, .7f), Warm(leaf, 1.05f)); } } break;
                case "tuft": Tufts(Grass, crop ? 9 : 7, S * (crop ? 1.2f : .85f), crop ? .4f : Mathf.Clamp(H * .5f, .2f, .42f), H, leaf, .3f); if (flower != null) for (int i = 0; i < 6; i++) Card(Open, new Vector3(B(-S, S), H * B(.7f, 1), B(-S, S)), Turn(.05f), Turn(.05f), Vector3.up, f, f); break;
                case "ears":
                case "plume":
                    Tufts(Grass, crop ? 7 : 5, S * (crop ? 1.25f : .8f), .38f, H * .72f, leaf, .2f);
                    if (crop || flower != null) for (int i = 0; i < (crop ? 9 : 5); i++) { float a = i * 2.4f, s = S * 1.2f * Mathf.Sqrt((i + .4f) / 9), h = H * B(.92f, 1.06f); var o = new Vector3(Mathf.Cos(a) * s, h / 2, Mathf.Sin(a) * s); Card(k.form == "ears" ? Ears : Umbel, o, Turn(k.form == "ears" ? .42f : .3f), new Vector3(B(-.06f, .06f), h / 2, B(-.06f, .06f)), Vector3.up, Warm(leaf, .7f), Warm(flower ?? leaf, 1.08f)); }
                    break;
                case "reed":
                case "cattail":
                    Tufts(Straps, 8, S * .95f, .24f, H * .82f, leaf, .12f);
                    if (k.id == "papyrus") { for (int i = 0; i < 6; i++) Head(Umbel, B(-S, S), B(-S, S), H * B(.7f, .85f), .34f, .24f, stem, Warm(leaf, 1.1f)); }
                    else if (flower != null) for (int i = 0; i < 7; i++) { float x = B(-S, S), z = B(-S, S), h = H * B(.85f, 1.05f); if (k.form == "cattail") { Limb(new Vector3(x, h * .8f, z), new Vector3(x, h * .97f, z), .032f, .03f, f, 5); Limb(new Vector3(x, 0, z), new Vector3(x, h * 1.04f, z), .012f, .005f, stem, 3); } else Head(Spike, x, z, h * .8f, .06f, h * .1f, stem, f); }
                    break;
                case "cotton": Tufts(Grass, 6, S * .9f, .25f, H * .75f, leaf); if (flower != null) for (int i = 0; i < 9; i++) { float x = B(-S, S), z = B(-S, S), h = H * B(.75f, 1.05f); Head(Blossom, x, z, h, .05f, .04f, stem, f); Puff(new Vector3(x, h, z), .035f, .045f, Times(f, 1.4f), 5, 3, 0); } break;
                case "iris": Tufts(Straps, 8, S * .75f, .2f, H * .85f, leaf, .16f); if (flower != null) Heads(Cup, 5, .085f, .085f, .85f); break;
                case "pads":
                    for (int i = 0; i < 8; i++) { float a = i * 2.4f, s = S * 1.1f * Mathf.Sqrt((i + .3f) / 8), w = B(.13f, .21f), y = k.id == "lotus" ? H * B(0, .55f) : .012f + i * .002f; Card(Pad, new Vector3(Mathf.Cos(a) * s, y, Mathf.Sin(a) * s), Turn(w), Vector3.zero, Vector3.up, Warm(leaf, .9f), Warm(leaf, 1.1f)); FlatLast(w); if (y > .05f) Limb(new Vector3(Mathf.Cos(a) * s, -.1f, Mathf.Sin(a) * s), new Vector3(Mathf.Cos(a) * s, y, Mathf.Sin(a) * s), .01f, .01f, stem, 3); }
                    if (flower != null) for (int i = 0; i < 3; i++) { float x = B(-.4f, .4f), z = B(-.4f, .4f), y = k.id == "lotus" ? H * B(.7f, 1) : .05f; if (k.id == "lotus") Limb(new Vector3(x, -.1f, z), new Vector3(x, y, z), .01f, .01f, stem, 3); foreach (var s in new[] { new Vector3(.1f, 0, 0), new Vector3(0, 0, .1f), new Vector3(.07f, 0, .07f) }) Card(Cup, new Vector3(x, y + .04f, z), s, Vector3.up * .065f, Vector3.up, Times(f, .9f), Warm(f, 1.05f)); }
                    break;
                case "cushion":
                case "moss":
                case "mat":
                    for (int i = 0; i < (k.form == "cushion" ? 4 : 6); i++)
                    {
                        float a = i * 2.4f, s = S * .8f * Mathf.Sqrt((i + .3f) / 5), w = B(.2f, .32f); var at = new Vector3(Mathf.Cos(a) * s, 0, Mathf.Sin(a) * s);
                        Puff(at, w, H * .85f, Times(leaf, k.form == "moss" ? .7f : 1.15f), 8, 4, .08f);
                        Leaves(k.id == "ivy" ? Spray : Narrow, at, w, H * .8f, 8, Mathf.Max(.07f, H * .5f), leaf, at + Vector3.down);
                        if (flower != null) { if (k.id == "thrift") for (int j = 0; j < 5; j++) { float x = at.x + B(-w, w) * .7f, z = at.z + B(-w, w) * .7f, h = H + B(.03f, .1f); Head(Blossom, x, z, h, .04f, .03f, stem, f); Puff(new Vector3(x, h, z), .026f, .02f, Times(f, 1.3f), 5, 3, 0); } else Leaves(Blossom, at, w * 1.02f, H * 1.05f, 9, .085f, f, at + Vector3.down, 1); }
                        if (fruit != null) Leaves(Berries, at, w, H, 5, .07f, fruit.Value, at + Vector3.down, 1);
                    }
                    break;
                case "shroom":
                    for (int i = 0; i < 6; i++) { float x = B(-.3f, .3f), z = B(-.3f, .3f), h = H * B(.55f, 1.05f), w = h * .42f; Limb(new Vector3(x, 0, z), new Vector3(x, h * .9f, z), h * .12f, h * .08f, Lin("#efe6d2"), 5); Puff(new Vector3(x, h * .86f, z), w, h * .26f, Times(leaf, 1.4f), 9, 5, .02f); if (k.id == "fly_agaric") for (int j = 0; j < 6; j++) { float a = j * 2.4f, s = w * .75f * Mathf.Sqrt(j / 6f); Card(Pad, new Vector3(x + Mathf.Cos(a) * s, h * .86f + h * .27f * Mathf.Sqrt(1 - s * s / (w * w)), z + Mathf.Sin(a) * s), new Vector3(w * .14f, 0, 0), new Vector3(0, 0, w * .14f), Vector3.up, Vector3.one, Vector3.one); } }
                    break;
                case "vine":
                    var pole = Lin("#8a5e3c"); for (int i = -1; i < 2; i++) Limb(new Vector3(i * .6f, 0, 0), new Vector3(i * .6f, H, 0), .03f, .025f, pole, 5);
                    foreach (float y in new[] { .5f, .95f }) Limb(new Vector3(-.65f, H * y, 0), new Vector3(.65f, H * y, 0), .018f, .018f, pole, 4);
                    for (int i = -1; i < 2; i += 2) Limb(new Vector3(i * .3f, 0, .02f), new Vector3(i * .42f, H * .9f, .02f), .03f, .012f, Lin("#5c4030"), 5);
                    if (l.state == "bare") break;
                    for (int i = 0; i < 26; i++) { var o = new Vector3(0, .3f, i % 2 == 0 ? 1 : -1).normalized; Card(Spray, new Vector3(B(-.62f, .62f), H * B(.38f, 1), o.z * B(.04f, .14f)), new Vector3(.17f, 0, B(-.05f, .05f)), Vector3.up * .17f, o, Warm(leaf, .8f), Warm(leaf, 1.1f)); }
                    if (fruit != null) for (int i = 0; i < 9; i++) { float x = B(-.6f, .6f), y = H * B(.4f, .8f), z = (i % 2 == 0 ? 1 : -1) * .16f; for (int j = 0; j < 3; j++) Puff(new Vector3(x, y - j * .05f, z), .05f - j * .012f, .04f, Times(fruit.Value, 1.3f), 5, 3, .1f); }
                    break;
                case "log":
                {
                    // a trunk on its side, a broken bough or two, moss along the top; boughs are only sticks
                    bool sticks = H < .2f; var moss = k.bark != null ? Lin(k.bark) : (Vector3?)null; int many = sticks ? 5 : 1;
                    for (int i = 0; i < many; i++)
                    {
                        float a = sticks ? B(0, 6.3f) : B(-.4f, .4f), len = sticks ? B(.3f, .75f) : B(.75f, 1.15f), rr = sticks ? H * B(.12f, .28f) : H * .46f; var o = new Vector3(Mathf.Cos(a), 0, Mathf.Sin(a)); var at = sticks ? new Vector3(B(-.4f, .4f), rr * .6f, B(-.4f, .4f)) : new Vector3(0, rr * .72f, 0);
                        Vector3 e0 = at - o * len, e1 = at + o * len + Vector3.up * (sticks ? H * B(0, .6f) : 0);
                        Limb(e0, e1, rr, rr * (sticks ? .4f : .82f), leaf, sticks ? 4 : 9);
                        if (sticks) { Limb(Vector3.Lerp(e0, e1, .5f), e1 + new Vector3(-o.z, .3f, o.x) * len * .4f, rr * .5f, rr * .2f, Times(leaf, .9f), 3); continue; }
                        foreach (float end in new[] { -1f, 1f }) Disc(at + o * len * end, o * end, rr * (end > 0 ? .82f : 1), Warm(leaf, 1.55f), 9);
                        Limb(at + o * len * .3f, at + o * len * .5f + new Vector3(-o.z * .3f, H * .95f, o.x * .3f), rr * .3f, rr * .16f, Times(leaf, .9f), 5);
                        if (moss == null) continue;
                        for (int j = 0; j < 4; j++) Puff(at + o * len * B(-.8f, .8f) + Vector3.up * rr * .72f, rr * B(.5f, .85f), rr * .36f, Times(moss.Value, 1.1f), 7, 4, .1f);
                        for (int j = 0; j < 3; j++) { float f0 = B(-.7f, .7f); Card(Frond, at + o * len * f0 + Vector3.up * H * .7f, Turn(H * .3f), Vector3.up * H * .4f, Vector3.up, Warm(moss.Value, .7f), Warm(moss.Value, 1.2f)); }
                    }
                    break;
                }
                case "stump":
                {
                    float rr = H * .62f; var moss = Lin(k.bark ?? "#5c8040");
                    Limb(new Vector3(0, -.05f, 0), new Vector3(0, H * .35f, 0), rr * 1.35f, rr, leaf, 10); Limb(new Vector3(0, H * .35f, 0), new Vector3(0, H, 0), rr, rr * .92f, leaf, 10);
                    Disc(new Vector3(0, H, 0), Vector3.up, rr * .92f, Warm(leaf, 1.7f), 10);
                    for (int i = 0; i < 4; i++) { float a = i * 1.6f + B(0, .6f); var o = new Vector3(Mathf.Cos(a), 0, Mathf.Sin(a)); Limb(o * rr * .7f + Vector3.up * H * .22f, o * rr * 2.1f - Vector3.up * .04f, rr * .3f, rr * .1f, Times(leaf, .9f), 5); Puff(o * rr * 1.1f + Vector3.up * H * .1f, rr * .42f, H * .2f, moss, 6, 3, .1f); }
                    Tufts(Frond, 3, rr * 1.3f, H * .22f, H * .8f, moss, .5f);
                    break;
                }
                case "stones":
                {
                    int many = H < .16f ? 9 : 5; var moss = k.bark != null ? Lin(k.bark) : (Vector3?)null;
                    for (int i = 0; i < many; i++)
                    {
                        float a = i * 2.4f + B(-.4f, .4f), s = S * 1.1f * Mathf.Sqrt((i + .2f) / many), e = H * (i == 0 ? 1 : B(.3f, .75f)); var at = new Vector3(Mathf.Cos(a) * s, e * .22f, Mathf.Sin(a) * s);
                        Stone(at, e * B(.7f, 1.15f), e * B(.5f, .72f), Times(leaf, B(.8f, 1.12f)));
                        if (moss != null && i < 3) Puff(at + Vector3.up * e * .34f, e * .55f, e * .24f, moss.Value, 6, 3, .15f);
                    }
                    break;
                }
                case "shells":
                    for (int i = 0; i < 9; i++) { float s = B(.025f, .055f); var tint = Vector3.Lerp(leaf, Lin(i % 3 == 0 ? "#d8a090" : i % 3 == 1 ? "#a89c94" : "#f4ece0"), .6f); Puff(new Vector3(B(-S, S), s * .3f, B(-S, S)), s, s * .6f, Times(tint, 1.3f), 6, 3, .2f); }
                    break;
                case "litter":
                    for (int i = 0; i < 9; i++) { float w = B(.12f, .2f); Card(i % 2 == 0 ? Spray : Narrow, new Vector3(B(-.65f, .65f), .012f + i * .003f, B(-.65f, .65f)), Turn(w), Vector3.zero, Vector3.up, Warm(leaf, B(.75f, 1)), Warm(leaf, B(.95f, 1.25f))); FlatLast(w); }
                    break;
                case "hummock":
                    for (int i = 0; i < 3; i++) { float a = i * 2.1f + B(0, 1), s = i == 0 ? 0 : S * .75f, e = i == 0 ? 1 : B(.45f, .7f); Puff(new Vector3(Mathf.Cos(a) * s, 0, Mathf.Sin(a) * s), H * 1.05f * e + .08f, H * e, Times(leaf, 1.15f), 10, 6, .1f); }
                    if (k.id != "molehills" && k.id != "snow_heap") Tufts(Grass, 5, S * .7f, .16f, H * 1.25f, Warm(leaf, 1.05f), .5f);
                    break;
                default: Tufts(Grass, 6, S, .3f, H, leaf); break;
            }
        }

        /// <summary>The sawn or broken end of a trunk.</summary>
        void Disc(Vector3 at, Vector3 d, float r, Vector3 col, int sides)
        {
            var x = Vector3.Cross(d, Mathf.Abs(d.y) > .9f ? Vector3.right : Vector3.up).normalized; var z = Vector3.Cross(x, d); int k = v.Count;
            Point(at, d, Flat.x, Flat.y, Times(col, 1.05f));
            for (int i = 0; i <= sides; i++) { float q = Mathf.PI * 2 * i / sides; Point(at + (x * Mathf.Cos(q) + z * Mathf.Sin(q)) * r, d, Flat.x, Flat.y, Times(col, .8f)); }
            for (int i = 0; i < sides; i++) { t.Add(k); t.Add(k + 1 + i); t.Add(k + 2 + i); }
        }

        /// <summary>A stone: few faces, each with its own light, flat underneath.</summary>
        void Stone(Vector3 at, float r, float h, Vector3 col)
        {
            const int A = 6; float a0 = B(0, 6.3f); var low = new Vector3[A]; var up = new Vector3[A];
            for (int i = 0; i < A; i++) { float a = a0 + i * 1.047f; var o = new Vector3(Mathf.Cos(a), 0, Mathf.Sin(a)); low[i] = at + o * r * B(.85f, 1.12f) - Vector3.up * h * .5f; up[i] = at + o * r * B(.45f, .72f) + Vector3.up * h * B(.45f, .7f); }
            var top = at + Vector3.up * h * .8f;
            void Face(Vector3 p, Vector3 q, Vector3 s) { var nn = Vector3.Cross(q - p, s - p).normalized; if (Vector3.Dot(nn, (p + q + s) / 3 - at) < 0) nn = -nn; int k = v.Count; float e = .86f + .14f * nn.y; Point(p, nn, Flat.x, Flat.y, Times(col, e)); Point(q, nn, Flat.x, Flat.y, Times(col, e)); Point(s, nn, Flat.x, Flat.y, Times(col, e)); t.Add(k); t.Add(k + 1); t.Add(k + 2); }
            for (int i = 0; i < A; i++) { int j = (i + 1) % A; Face(low[i], up[i], up[j]); Face(low[i], up[j], low[j]); Face(up[i], top, up[j]); }
        }

        /// <summary>Lays the card just made flat on the water.</summary>
        void FlatLast(float w)
        {
            int k = v.Count - 4; var at = (v[k] + v[k + 3]) / 2; var right = (v[k + 3] - v[k]) / 2; var up = new Vector3(-right.z, 0, right.x);
            v[k] = at - right - up; v[k + 1] = at - right + up; v[k + 2] = at + right + up; v[k + 3] = at + right - up;
        }
    }
}
