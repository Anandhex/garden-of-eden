// Puts a house together the way the server says its people and its land build (N133): mud brick under a flat roof, notched logs under turf, dry stone
// under heather, felt over a round frame, a leaf roof on posts. Houses of timber and plaster are the kit's own models (Layout.cs); every other kind
// is made here of the same simple solids as what stands in the yards (Goods.cs). Lengths are in tiles, y runs south. No Unity types.
using System;
using System.Collections.Generic;
using GardenOfEden.Net;

namespace GardenOfEden.World
{
    public static class Houses
    {
        /// <summary>How far the walls stand in from the edge of the house's tiles.</summary>
        public const float In = .22f;
        const float Q = (float)Math.PI / 2;

        /// <summary>What a wall or a roof is made of, as Goods.cs knows it, with its colour.</summary>
        static readonly Dictionary<string, string> Wall = new Dictionary<string, string>
        {
            ["plank"] = "wood#a87f56", ["stone"] = "stone#b9b4a8", ["log"] = "wood#8f6a47", ["white"] = "white#f7f1e2", ["daub"] = "white#c59b69", ["ochre"] = "white#e3b266", ["brick"] = "stone#b5694a",
            ["sand"] = "white#d9b17c", ["darkstone"] = "stone#6b6770", ["skin"] = "white#a5835c", ["felt"] = "white#e6dcc6", ["plaster"] = "white#efe3c4",
        };
        static readonly Dictionary<string, string> Roof = new Dictionary<string, string>
        {
            ["thatch"] = "straw#b88f45", ["reed"] = "straw#94835a", ["shingle"] = "shingle#8a6243", ["slate"] = "shingle#6d7886", ["tile"] = "tile#c0593a", ["turf"] = "turf#6d8a3c", ["bark"] = "shingle#6f5a44", ["felt"] = "white#d8ccb2", ["hide"] = "white#94714c",
        };

        /// <summary>Whether the kit's timbered houses are the right ones.</summary>
        public static bool Kits(HouseLook l) => l == null || l.wall == "plaster" && l.form == "gable" && l.stilts <= 0 && l.plinth < .35f;
        public static string WallStuff(HouseLook l) => l.tint != null ? Wall[l.wall].Split('#')[0] + l.tint : Dyed(Wall, l.wall, "white#efe3c4");
        public static string RoofStuff(HouseLook l) => l.roofTint != null ? Dyed(Roof, l.roof, "straw").Split('#')[0] + l.roofTint : Dyed(Roof, l.roof, "straw#b88f45");
        static string Dyed(Dictionary<string, string> of, string name, string or) => name != null && of.TryGetValue(name, out var s) ? s : or;

        /// <summary>The walls' height: high enough for a door, and for people over people.</summary>
        public static float High(HouseLook l) => Math.Max(1.75f, l.h + (l.form == "round" ? .3f : 0)) + (l.two ? 1.55f : 0);
        public static float Lift(HouseLook l) => Math.Max(.08f, l.plinth) + l.stilts;

        /// <summary>A house A by B tiles, its long side east and west before it is turned.</summary>
        public static PropKind Make(HouseLook l, int A, int B, int id, string land)
        {
            var p = new List<PropPart>();
            float a = A / 2f - In, b = B / 2f - In, lift = Lift(l), H = High(l), top = lift + H;
            float R(int k) => Land.Hash(id, k + 60);
            string wall = WallStuff(l), roof = RoofStuff(l), beam = land == "desert" ? "wood#8a6a45" : "wood#5b4330";
            void P(char solid, string stuff, float x, float up, float y, float w, float h, float d, float turn = 0, float tilt = 0, float end = 0) =>
                p.Add(new PropPart { solid = solid, stuff = stuff, x = x, up = up, y = y, w = w, h = h, d = d, turn = turn, tilt = tilt, end = end });
            // a round pole lying from here, along x or along the depth
            void Pole(string stuff, float x, float up, float y, float len, float thick, bool deep) => P('c', stuff, deep ? x : x + len / 2, up, deep ? y - len / 2 : y, thick, len, thick, deep ? Q : 0, Q);

            if (l.form == "round")
            {
                P('o', "earth", 0, -.4f, 0, a * 2 + .3f, .46f + lift * .5f, b * 2 + .3f, end: .97f);
                P('o', wall, 0, 0, 0, a * 2, top, b * 2, end: .97f);
                foreach (float u in new[] { .32f, .62f, .92f }) P('o', "rope", 0, top * u, 0, a * 2 + .03f, .05f, b * 2 + .03f, end: .995f);
                P('o', l.wall == "felt" ? "dyeA" : beam, 0, top - .16f, 0, a * 2 + .05f, .13f, b * 2 + .05f, end: .995f);
                float rise = Math.Max(.6f, l.pitch * b), e = l.eave;
                P('o', roof, 0, top - .03f, 0, (a + e) * 2, rise * .8f, (b + e) * 2, end: .3f);
                P('o', roof, 0, top + rise * .74f, 0, (a + e) * .66f, rise * .26f, (b + e) * .66f, end: .5f);
                P('o', beam, 0, top + rise, 0, a * .36f, .09f, b * .36f, end: .9f);
                for (int i = 0; i < 6; i++) { float t = i * Q * 2 / 3 + .4f; P('b', "rope", (float)Math.Cos(t) * (a + e) * .66f, top + rise * .36f, (float)Math.Sin(t) * (b + e) * .66f, (a + e) * .74f, .025f, .04f, -t, -(float)Math.Atan2(rise * .8f, a + e) * .98f); }
                return new PropKind { round = 1, parts = p.ToArray() };
            }

            // ---- what it stands on ----
            if (l.stilts > 0)
            {
                int nx = Math.Max(2, (int)Math.Round(a * 2 / 1.3f) + 1), nz = Math.Max(2, (int)Math.Round(b * 2 / 1.3f) + 1);
                for (int i = 0; i < nx; i++) for (int k = 0; k < nz; k++)
                    P('c', beam, -a + .1f + (2 * a - .2f) * i / (nx - 1), -.6f, -b + .1f + (2 * b - .2f) * k / (nz - 1), .2f, .6f + lift, .17f);
                P('b', "wood#94714d", 0, lift - .12f, 0, 2 * a + .34f, .12f, 2 * b + .34f);
                foreach (int s in new[] { -1, 1 }) Pole(beam, 0, lift - .2f, s * (b + .08f), 2 * a + .5f, .15f, false);
            }
            else
            {
                string foot = l.wall == "darkstone" ? wall : land == "badlands" || land == "desert" ? wall : "stone#8d8a86";
                P('b', foot, 0, -.7f, 0, 2 * a + .16f, .7f + lift, 2 * b + .16f);
            }

            // ---- walls ----
            bool stone = l.wall == "stone" || l.wall == "darkstone" || l.wall == "brick" || land == "badlands" && l.wall == "sand";
            if (stone && l.tint != null) wall = "stone" + l.tint;
            if (l.wall == "log")
            {
                P('b', beam, 0, lift, 0, 2 * a - .1f, H, 2 * b - .1f);
                int n = (int)Math.Round(H / .185f); float each = H / n;
                for (int i = 0; i < n; i++)
                    foreach (int s in new[] { -1, 1 })
                    {
                        string of = (i * 5 + s + id) % 3 == 0 ? "wood#7d5c3e" : wall;
                        Pole(of, 0, lift + each * (i + .5f), s * (b - .03f), 2 * a + .36f, each * 1.12f, false);
                        if (i < n - 1) Pole(of, s * (a - .03f), lift + each * (i + 1), 0, 2 * b + .36f, each * 1.12f, true);
                    }
            }
            else
            {
                P('b', wall, 0, lift, 0, 2 * a, H, 2 * b);
                if (stone)
                {
                    // dressed stones up the corners, long and short by turns
                    string dressed = l.wall == "brick" ? "stone#d9cfbd" : land == "badlands" ? "stone#dba680" : l.wall == "darkstone" ? "stone#8c8890" : "stone#cfcabd";
                    int n = Math.Max(4, (int)(H / .27f));
                    if (land != "moor") for (int i = 0; i < n; i++)
                        foreach (int s in new[] { -1, 1 }) foreach (int t in new[] { -1, 1 })
                        {
                            bool w = i % 2 == 0;
                            P('b', dressed, s * (a - (w ? .17f : .09f) + .03f), lift + H * i / n, t * (b - (w ? .09f : .17f) + .03f), w ? .36f : .2f, H / n * .94f, w ? .2f : .36f);
                        }
                    // the old mountain way: a course of timber between every few of stone
                    if (land == "mountain") for (int i = 1; i < 4; i++) { P('b', beam, 0, lift + H * i / 4, 0, 2 * a + .05f, .09f, 2 * b + .05f); }
                }
                else if (l.wall == "plank" || l.wall == "daub" && l.form != "flat" || l.wall == "skin")
                {
                    foreach (int s in new[] { -1, 1 })
                    {
                        foreach (int t in new[] { -1, 1 }) P('b', beam, s * (a - .03f), lift, t * (b - .03f), .17f, H, .17f);
                        for (int i = 1; i < A - 1; i += 2) P('b', beam, -a + 2 * a * (i + 1f) / A, lift, s * b, .1f, H, .06f);
                        P('b', beam, 0, lift + H - .1f, s * b, 2 * a + .1f, .11f, .08f);
                        P('b', beam, 0, lift, s * b, 2 * a + .1f, .12f, .08f);
                    }
                }
                else if (l.form == "flat")
                {
                    // thick at the foot, where the rain eats at it
                    P('b', wall, 0, lift, 0, 2 * a + .09f, H * .34f, 2 * b + .09f);
                }
                else
                {
                    // a dado against the splash of the street: painted by the sea, of stone inland
                    P('b', l.wall == "white" ? "dyeA" : "stone#a9a298", 0, lift, 0, 2 * a + .04f, l.wall == "white" ? .3f : .62f, 2 * b + .04f);
                    if (l.two) P('b', l.wall == "white" ? "white#e8dfca" : "stone#d9cfbd", 0, lift + 1.72f, 0, 2 * a + .08f, .09f, 2 * b + .08f);
                }
            }

            // ---- the roof ----
            bool soft = l.roof == "thatch" || l.roof == "reed" || l.roof == "turf" || l.roof == "hide";
            float eave = l.eave + .1f, slope = l.pitch, up = Math.Max(.35f, slope * b), thick = soft ? .17f : .055f;
            if (l.form == "flat")
            {
                float rim = .2f + .14f * R(1);
                foreach (int s in new[] { -1, 1 })
                {
                    P('b', wall, 0, top, s * (b - .08f), 2 * a, rim, .16f);
                    P('b', wall, s * (a - .08f), top, 0, .16f, rim, 2 * b);
                    if (land == "desert") foreach (int t in new[] { -1, 1 }) { P('b', wall, s * (a - .1f), top + rim, t * (b - .1f), .22f, .17f, .22f); P('b', wall, s * (a - .1f), top + rim + .17f, t * (b - .1f), .11f, .1f, .11f); }
                    // the ends of the roof beams
                    for (int i = 0; i < (int)(a * 2 / .5f); i++) Pole(beam, -a + .3f + i * .5f, top - .16f, s * b, .34f, .1f, true);
                }
                P('b', "earth#b3936a", 0, top - .02f, 0, 2 * a - .3f, .06f, 2 * b - .3f);
                // what is kept up there: a mat to sleep on, jars, a shade of reeds
                if (R(2) < .6f) P('b', "straw#c2a566", (R(3) - .5f) * a, top + .04f, (R(4) - .5f) * b * .6f, .8f, .03f, .5f, R(5));
                if (R(6) < .5f) { P('c', "clay", a - .45f, top + .04f, -b + .45f, .2f, .3f, .26f); P('c', "clay", a - .75f, top + .04f, -b + .42f, .16f, .24f, .2f); }
                if (R(7) < .4f && A > 3)
                {
                    foreach (int s in new[] { -1, 1 }) foreach (int t in new[] { -1, 1 }) P('c', beam, -a * .45f + s * .55f, top, t * .5f, .07f, 1.05f, .06f);
                    P('b', "straw#a98f5a", -a * .45f, top + 1.03f, 0, 1.4f, .05f, 1.25f, 0, .05f);
                }
            }
            else if (l.form == "hip")
            {
                // courses laid one over another, each a little smaller
                int n = soft ? 4 : 6;
                float ax = a + eave, bz = b + eave, low = top - eave * slope;
                float full = bz * slope, ridge = Math.Max(.3f, ax - bz);
                P('f', soft ? roof : beam, 0, low - .03f, 0, 2 * ax - .06f, .1f, 2 * bz - .06f, end: .02f);
                for (int i = 0; i < n; i++)
                {
                    float f0 = i / (float)n, f1 = (i + 1f) / n, lap = soft ? .07f : .03f;
                    P('f', roof, 0, low + full * f0, 0, 2 * (ax - (ax - ridge) * f0) + lap, full / n + (soft ? .1f : .035f), 2 * bz * (1 - f0) + lap, end: Math.Min(bz * (f1 - f0) + lap * .5f, bz * (1 - f0)));
                }
                Pole(soft ? roof : beam, 0, low + full + .03f, 0, 2 * ridge + .15f, soft ? .26f : .13f, false);
                if (land == "jungle") foreach (int s in new[] { -1, 1 }) foreach (int t in new[] { -1, 1 }) P('b', beam, s * ridge, low + full - .1f, 0, .06f, .75f, .06f, 0, t * .45f);
            }
            else
            {
                P('r', l.wall == "log" ? "wood#8a6746" : wall, 0, top - .02f, 0, 2 * a - .02f, up, 2 * b - .02f);
                float reach = b + eave, len = (float)Math.Sqrt(reach * reach * (1 + slope * slope)), lean = (float)Math.Atan(slope), wide = 2 * (a + Math.Min(eave, .4f));
                int n = soft ? 4 : 6;
                foreach (int s in new[] { -1, 1 })
                {
                    for (int i = 0; i < n; i++)
                    {
                        float m = (i + .5f) / n, z = reach * m;
                        // each course is thicker at its foot than at its head, and laps the one below
                        P('b', roof, 0, top + up - reach * slope * m + (soft ? .0f : .015f), s * z, len / n * 1.16f, thick, wide - (soft ? .05f * R(10 + i) : 0), s > 0 ? -Q : Q, -(lean - (soft ? .075f : .045f)));
                    }
                    // boards along the edge of the gable
                    if (l.roof != "thatch" && l.roof != "reed") foreach (int e in new[] { -1, 1 })
                        P('b', beam, e * wide / 2, top + up - reach * slope * .5f - .05f, s * reach * .5f, len, thick + .1f, .07f, s > 0 ? -Q : Q, -lean);
                    if (l.roof == "turf") for (int i = 0; i < A; i++) P('s', R(20 + i) < .4f ? "leaf#a9b04a" : "leaf#5f8a38", -a + (i + R(30 + i)) * 2 * a / A, top + up - reach * slope * R(40 + i + s) * .9f + .1f, s * reach * R(40 + i + s) * .9f, .34f, .3f, .3f);
                    // stones hold a mountain roof down in the wind
                    if (land == "mountain") for (int i = 0; i < A; i++) P('s', "stone#9a9892", -a + (i + .5f) * 2 * a / A, top + up - reach * slope * .72f + .06f, s * reach * .72f, .24f, .16f, .2f, R(50 + i) * 3);
                }
                P(soft ? 'b' : 'b', l.roof == "turf" ? "turf#7f9440" : soft ? roof : beam, 0, top + up + thick * .55f, 0, wide + .02f, soft ? .13f : .08f, soft ? .34f : .2f);
                // the crossed ends of the gable boards
                if (l.roof != "tile" && l.roof != "slate" && (land == "forest" || land == "snow" || l.roof == "hide" || l.roof == "bark"))
                    foreach (int e in new[] { -1, 1 }) foreach (int t in new[] { -1, 1 }) P('b', beam, e * (wide / 2 + .01f), top + up - .1f, 0, .09f, .72f, .06f, Q, t * .62f);
            }
            // ropes and stones over the thatch of a windy land
            if (land == "moor" && soft && l.form == "hip")
                for (int i = 0; i < A; i++) foreach (int s in new[] { -1, 1 }) { float x = -a + (i + .5f) * 2 * a / A; P('b', "rope", x, top - eave * slope + .02f, s * (b + eave + .03f), .03f, .3f, .03f); P('s', "stone#8d8a84", x, top - eave * slope - .24f, s * (b + eave + .04f), .19f, .24f, .17f); }

            // ---- a hearth's chimney, where winters are cold ----
            if (l.form != "flat" && land != "jungle" && land != "marsh" && l.roof != "hide")
            {
                float x = (R(8) < .5f ? -1 : 1) * a * .62f, z = b * .22f, over = top + up + .42f;
                string of = l.wall == "darkstone" ? wall : l.wall == "brick" ? "stone#a86448" : l.wall == "white" ? "white#efe7d4" : "stone#96928c";
                P('b', of, x, top - .1f, z, .42f, over - top + .1f, .4f);
                P('b', of, x, over, z, .52f, .1f, .5f);
                P('c', "clay", x, over + .1f, z, .2f, .2f, .16f);
            }
            return new PropKind { round = 1, parts = p.ToArray() };
        }

        /// <summary>Steps from the ground to a raised floor, going out from the wall; y runs out.</summary>
        public static PropKind Steps(float lift, bool wood)
        {
            var p = new List<PropPart>();
            int n = Math.Max(1, (int)Math.Round(lift / .15f));
            for (int i = 0; i < n; i++)
            {
                float h = lift * (n - i) / (n + (wood ? 0f : 0f)), y = .12f + i * .2f;
                if (wood) p.Add(new PropPart { solid = 'b', stuff = "wood#94714d", x = 0, up = h - .06f, y = y, w = .95f, h = .06f, d = .22f });
                else p.Add(new PropPart { solid = 'b', stuff = "stone#a5a199", x = 0, up = -.4f, y = y, w = 1.05f, h = .4f + h, d = .22f });
            }
            if (wood) foreach (int s in new[] { -1, 1 }) p.Add(new PropPart { solid = 'b', stuff = "wood#5b4330", x = s * .46f, up = 0, y = .1f + n * .1f, w = (float)Math.Sqrt(n * n * .04f + lift * lift), h = .1f, d = .06f, turn = -Q, tilt = -(float)Math.Atan2(lift, n * .2f) });
            return new PropKind { round = 0, parts = p.ToArray() };
        }
    }
}
