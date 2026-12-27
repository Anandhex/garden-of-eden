// What stands where: the server says there is a house of this size here with its door there; this picks the model,
// turns it, and hangs its door and windows. No Unity types, so it can be checked anywhere.
using System;
using System.Collections.Generic;
using System.Linq;
using GardenOfEden.Net;

namespace GardenOfEden.World
{
    /// <summary>One model set down. Yaw is in degrees, clockwise from north, as Unity turns things.</summary>
    public struct Put
    {
        public string prim;
        public float x, y, z, yaw, sx, sy, sz;
    }

    public class HouseInfo
    {
        public int w, d;
        public bool two;
        /// <summary>Half the width and depth of the walls, below and above.</summary>
        public float[] wall, up;
    }

    public partial class Layout
    {
        const float T = Land.Tile;
        static readonly int[] OX = { 0, 1, 0, -1 }, OY = { 1, 0, -1, 0 };   // south, east, north, west in the game's tiles
        readonly Dictionary<string, HouseInfo> info;
        readonly Land land;
        /// <summary>Round things to walk round: x, z and how wide; then how far the camera keeps from it (one with a roof further); then how high it is, for whoever jumps over it.</summary>
        public readonly List<float[]> solid = new List<float[]>();
        /// <summary>For how high: a rock, which the player stands on and does not walk round (Footing.cs). For how far the camera keeps off: as from anything.</summary>
        public const float Rock = -1, Usual = -1;
        readonly Dictionary<long, List<float[]>> cells = new Dictionary<long, List<float[]>>();
        static readonly List<float[]> None = new List<float[]>();
        const float Cell = 4;
        static long CellAt(float x, float z) => ((long)Math.Floor(x / Cell) << 32) ^ (uint)(int)Math.Floor(z / Cell);
        /// <summary>The round things a walker at this point could touch.</summary>
        public List<float[]> Near(float x, float z) => cells.TryGetValue(CellAt(x, z), out var l) ? l : None;

        /// <summary>Forget the round things, before everything is set out again.</summary>
        public void Clear() { solid.Clear(); lamps.Clear(); doors.Clear(); stands.Clear(); raised.Clear(); land.bare.Clear(); land.floors.Clear(); land.pools.Clear(); land.kept.Clear(); land.worn.Clear(); land.muck.Clear(); goods.Clear(); houses.Clear(); inset.Clear(); cells.Clear(); fore.Clear(); }
        public void Sort()
        {
            cells.Clear();
            foreach (var q in solid)
            {
                float r = Math.Max(q[2] + .6f, q.Length > 3 ? q[3] : 0);
                for (int i = (int)Math.Floor((q[0] - r) / Cell); i <= (int)Math.Floor((q[0] + r) / Cell); i++)
                    for (int j = (int)Math.Floor((q[1] - r) / Cell); j <= (int)Math.Floor((q[1] + r) / Cell); j++)
                    {
                        long k = CellAt((i + .5f) * Cell, (j + .5f) * Cell);
                        if (!cells.TryGetValue(k, out var l)) cells[k] = l = new List<float[]>();
                        l.Add(q);
                    }
            }
        }

        /// <summary>The ground before each door, where nothing tall may stand and hide it.</summary>
        readonly HashSet<long> fore = new HashSet<long>();
        static long Tile(int x, int y) => ((long)x << 32) ^ (uint)y;

        public readonly List<float[]> lamps = new List<float[]>();
        /// <summary>The leaves of the doors, which move (Doors.cs).</summary>
        public readonly List<Hinge> doors = new List<Hinge>();
        /// <summary>Where each building stands and which model of the kit it is, by its id. Houses put together by Houses.cs are in `raised`.</summary>
        public readonly Dictionary<int, Put> stands = new Dictionary<int, Put>();
        public readonly Dictionary<int, Good> raised = new Dictionary<int, Good>();

        public Layout(Land land, Dictionary<string, HouseInfo> info) { this.land = land; this.info = info; }

        // the plan is worked out with z running south, like the game's rows; this turns it round for Unity
        static Put Set(string prim, float x, float y, float south, float ry, float sx, float sy, float sz) =>
            new Put { prim = prim, x = x, y = y, z = -south, yaw = 180f - ry * 57.29578f, sx = sx, sy = sy, sz = sz };

        /// <summary>The name of a kit model in a place's own materials (Kit.cs).</summary>
        public Func<string, HouseLook, string> Clad;

        public string Model(string kind, int A, int B, int id)
        {
            string nm = kind == "inn" ? "inn_8x6" : kind == "hall" ? "hall_10x8" : kind == "temple" ? "temple_12x8" : kind == "market" ? "market_6x5" : null;
            if (nm != null && info[nm].w == A && info[nm].d == B) return nm;
            string want = "house_" + A + "x" + B + "_";
            var c = info.Keys.Where(k => k.StartsWith(want, StringComparison.Ordinal)).OrderBy(k => k, StringComparer.Ordinal).ToList();
            if (c.Count == 0)
            {
                // no house of this size: the one nearest in shape, stretched to fit
                float best = float.MaxValue;
                foreach (var k in info.Keys.Where(k => k.StartsWith("house_", StringComparison.Ordinal)).OrderBy(k => k, StringComparer.Ordinal))
                {
                    var h = info[k];
                    float e = Math.Abs((float)Math.Log((float)h.w / A)) + Math.Abs((float)Math.Log((float)h.d / B));
                    if (e < best - 1e-4f) { best = e; c.Clear(); }
                    if (e < best + 1e-4f) { best = Math.Min(best, e); c.Add(k); }
                }
            }
            return c[Math.Min(c.Count - 1, (int)(Land.Hash(id, 7) * c.Count))];
        }

        /// <summary>Is the house this room is in a round tent, as Building draws it?</summary>
        public bool Tent(Room r)
        {
            foreach (var b in land.Buildings())
            {
                if ((int)b.x != r.x0 + 1 || (int)b.y != r.y0 + 1 || b.look?.form != "round") continue;
                int w = Math.Max(1, (int)Math.Round(b.w)), h = Math.Max(1, (int)Math.Round(b.h));
                return !Houses.Kits(b.look) && Model(b.kind, Math.Max(w, h), Math.Min(w, h), b.id).StartsWith("house", StringComparison.Ordinal);
            }
            return false;
        }

        public void Building(PlanBuilding b, List<Put> o)
        {
            int x = (int)b.x, y = (int)b.y, w = Math.Max(1, (int)Math.Round(b.w)), h = Math.Max(1, (int)Math.Round(b.h)), id = b.id;
            float cx = (x + w / 2f - land.ox) * T, cz = (y + h / 2f - land.oy) * T, sd = Land.Hash(id, 7);
            int A = Math.Max(w, h), B = Math.Min(w, h);
            bool turn = h > w;
            float g = 0;
            for (int j = y; j < y + h; j++) for (int i = x; i < x + w; i++) g += land.High(i, j, x, y);
            g /= w * h;
            string nm = Model(b.kind, A, B, id);
            var I = info[nm];
            // the kit's own model, in the materials of the place; or one put together the way its people build
            // (a hall or an inn too where roofs are flat: the kit has none)
            bool own = (nm.StartsWith("house", StringComparison.Ordinal) || b.look?.form == "flat" && b.kind != "temple" && b.kind != "market") && !Houses.Kits(b.look), round = own && b.look.form == "round";
            string country = land.mirror.map?.locale?.terrain ?? "";
            float lift = 0, tall = 9;
            if (own)
            {
                lift = Houses.Lift(b.look) * T; tall = Houses.High(b.look) * T;
                I = new HouseInfo { w = A, d = B, two = b.look.two, wall = new[] { (A / 2f - Houses.In) * T, (B / 2f - Houses.In) * T } };
                I.up = I.wall;
                houses.Add(new Good { kind = Houses.Make(b.look, A, B, id, country), x = cx, z = -cz, turn = turn ? (float)Math.PI / 2 : 0, size = 1, set = true, y = g });
                raised[id] = houses[houses.Count - 1];
            }
            float kx = (float)A / I.w, kz = (float)B / I.d;
            if (!own)
            {
                o.Add(Set(Clad != null && b.look != null ? Clad(nm, b.look) : nm, cx, g, cz, (turn ? (float)Math.PI / 2 : 0) + (sd > .5f ? (float)Math.PI : 0), kx, 1, kz));
                stands[id] = o[o.Count - 1];
            }
            Walls(x, y, w, h, w * T / 2 - (turn ? I.wall[1] * kz : I.wall[0] * kx), h * T / 2 - (turn ? I.wall[0] * kx : I.wall[1] * kz));
            bool hall = !own && nm.StartsWith("hall", StringComparison.Ordinal), temple = nm.StartsWith("temple", StringComparison.Ordinal);
            int side = -1;
            float doorAt = 0;
            if (b.door != null)
            {
                int dx = (int)b.door.x, dy = (int)b.door.y;
                side = dy >= y + h - 1 ? 0 : dy <= y ? 2 : dx <= x ? 3 : 1;
                doorAt = side % 2 == 1 ? (dy + .5f - land.oy) * T - cz : (dx + .5f - land.ox) * T - cx;
            }
            float inset = temple ? B * T * .17f : 0;

            bool fronted = side >= 0 && !own && (temple || hall || nm.StartsWith("inn", StringComparison.Ordinal))
                && Front(o, b, cx, cz, g, side, doorAt, side % 2 == 1 ? (turn ? I.wall[1] * kz : I.wall[0] * kx) : (turn ? I.wall[0] * kx : I.wall[1] * kz), (side % 2 == 1 ? h : w) * T / 2, temple, hall);

            void Wall(int s, float t, bool upper, string name, float sc)
            {
                var hw = upper ? I.up : I.wall;
                float ex = turn ? hw[1] * kz : hw[0] * kx, ez = turn ? hw[0] * kx : hw[1] * kz;
                bool ew = OX[s] != 0;
                // a round wall falls away from the middle of its side
                float bend = round ? (float)Math.Sqrt(Math.Max(.1f, 1 - t * t / ((ew ? ez * ez : ex * ex)))) : 1;
                float dist = (ew ? ex : ez) * bend - (inset > 0 && (ew ? turn : !turn) ? inset : 0);
                float X = cx + (ew ? OX[s] * dist : t), Z = cz + (OY[s] != 0 ? OY[s] * dist : t);
                float Y = g + (name == "porch" || name.StartsWith("ivy", StringComparison.Ordinal) ? 0 : name == "door" ? (own ? lift : hall ? .5f : .32f) : own ? (upper ? lift + 4.05f : lift + Math.Min(1.45f, tall - .72f)) : hall ? (upper ? 5.3f : 2.3f) : upper ? 4.05f : 1.72f);
                o.Add(Set(name, X, Y, Z, (float)Math.Atan2(OX[s], OY[s]), sc, sc, sc));
                if (name == "door") { var q = o[o.Count - 1]; doors.Add(new Hinge { id = b.id, x = q.x, y = q.y, z = q.z, yaw = q.yaw, wide = sc, high = sc }); }
            }

            if (side >= 0)
            {
                bool porch = inset > 0 && (OX[side] != 0 ? turn : !turn);
                if (porch)
                {
                    // past the buttresses of a temple's long side
                    if (!fronted) Wall(side, doorAt, false, "porch", 1);
                    inset -= 1.05f;
                }
                Wall(side, doorAt, false, "door", temple || hall ? 1.35f : 1f);
                if (own && lift > .2f)
                {
                    float edge = (OX[side] != 0 ? (turn ? I.wall[1] : I.wall[0]) : turn ? I.wall[0] : I.wall[1]) + .1f;
                    houses.Add(new Good { kind = Houses.Steps(lift / T, b.look.stilts > 0), x = cx + (OX[side] != 0 ? OX[side] * edge : doorAt), z = -(cz + (OY[side] != 0 ? OY[side] * edge : doorAt)), turn = (float)Math.Atan2(OX[side], OY[side]), size = 1, set = true, y = g });
                }
                for (int far = 1; far < 5; far++)
                    for (int by = -2; by < 3; by++)
                        fore.Add(Tile((int)b.door.x + OX[side] * far + OY[side] * by, (int)b.door.y + OY[side] * far + OX[side] * by));
                // beside the door: a barrel, wood, a bench, a bush
                float t2 = doorAt + (Land.Hash(id, 3) > .5f ? 1.5f : -1.5f), D2 = (side % 2 == 1 ? w : h) * T / 2 + .55f;
                float px = cx + (OX[side] != 0 ? OX[side] * D2 : t2), pz = cz + (OY[side] != 0 ? OY[side] * D2 : t2);
                if (land.mirror.dressing == null && !fronted && Math.Abs(t2) < (side % 2 == 1 ? h : w) * T / 2 - .3f && Free(px, pz))
                {
                    string[] by = { "barrel", "woodpile", "bench", "crates", "bush", "barrel", "sacks" };
                    o.Add(Set(by[(int)(Land.Hash(id, 4) * 7)], px, land.Height(px, -pz), pz, (float)Math.Atan2(OX[side], OY[side]), 1, 1, 1));
                    solid.Add(new[] { px, -pz, .45f });
                }
            }
            if (temple || round) return;
            bool grown = Land.Hash(id, 11) < .42f && (!own || b.look.stilts <= 0 && (b.look.wall == "stone" || b.look.wall == "darkstone" || b.look.wall == "brick") && country != "snow" && country != "badlands");
            // small and few against great heat or great cold
            float open = country == "desert" ? .3f : country == "snow" || country == "moor" ? .4f : .62f;
            for (int s = 0; s < 4; s++)
            {
                int n = s % 2 == 1 ? h : w;
                for (int i = 0; i < n; i++)
                {
                    float t = (i + .5f - n / 2f) * T;
                    bool isDoor = s == side && Math.Abs(t - doorAt) < 1.2f, braced = (i == 0 || i == n - 1) && n > 2;
                    bool lit = !isDoor && !braced && Land.Hash(id * 31 + s, i) < open;
                    // old walls have ivy on them, most of all at the corners
                    if (grown && !isDoor && !lit && Land.Hash(id * 13 + s, i) < (braced ? .6f : .35f)) Wall(s, t, false, Land.Hash(id, i * 5 + s) < .6f ? "ivy_climb_a" : "ivy_climb_b", .9f + .35f * Land.Hash(id + s, i));
                    if (lit) Wall(s, t, false, Land.Hash(id * 7 + s, i) < .55f ? "window_lit" : "window", 1);
                    if (I.two && !braced && Land.Hash(id * 17 + s, i) < .66f) Wall(s, t, true, Land.Hash(id * 5 + s, i) < .5f ? "window_lit" : "window", 1);
                }
            }
        }

        // how high what stands about is, in metres: what is not named here cannot be jumped over
        static float High(string n) => n.StartsWith("boulder", StringComparison.Ordinal) ? Rock : n == "barrel" || n == "crates" ? 1 : n == "sacks" || n == "bench" ? .7f : n == "fence" ? 1.05f : n == "bush" ? .8f : 99;

        bool Free(float x, float south) => !land.Built(land.TileX(x), land.TileY(-south));

        void Prop(List<Put> o, string n, float x, float south, float ry = 0, float wide = .6f, float sc = 1, float roof = 0)
        {
            if (!Free(x, south)) return;
            o.Add(Set(n, x, land.Height(x, -south), south, ry, sc, sc, sc));
            solid.Add(new[] { x, -south, wide, n.StartsWith("boulder", StringComparison.Ordinal) ? 0 : roof > 0 ? roof : Usual, High(n) });
        }

        /// <summary>The middle of the place, in tiles: its stalls, else the middle of its buildings.</summary>
        public bool Middle(List<PlanBuilding> all, out float mx, out float my)
        {
            mx = my = 0;
            var spots = land.mirror.stage?.spots;
            if (spots != null && spots.TryGetValue("stalls", out var s)) { mx = s.x + 6; my = s.y + 8; return true; }
            if (all.Count < 5) return false;
            mx = (float)all.Average(b => b.x + b.w / 2);
            my = (float)all.Average(b => b.y + b.h / 2);
            return true;
        }

        /// <summary>The market square and the street lamps, on the ground the server keeps free for them.</summary>
        public void Square(List<PlanBuilding> all, List<Put> o)
        {
            var spots = land.mirror.stage?.spots;
            bool At(string k, int i, int j, out float a, out float b)
            {
                a = b = 0;
                if (spots == null || !spots.TryGetValue(k, out var s)) return false;
                a = (s.x + i - land.ox + .5f) * T;
                b = (s.y + j - land.oy + .5f) * T;
                return true;
            }
            float P = (float)Math.PI;
            if (At("stalls", 0, 0, out float x, out float z))
            {
                Prop(o, "stall_red", x, z, 0, 1.35f);
                Prop(o, "stall_blue", x + 3.4f * T, z + .2f * T, .08f, 1.35f);
                Prop(o, "stall_red", x + 6.9f * T, z - .1f * T, -.05f, 1.35f);
                Prop(o, "stall_blue", x + 1.2f * T, z + 3.4f * T, P, 1.35f);
                Prop(o, "stall_red", x + 5f * T, z + 3.5f * T, P + .06f, 1.35f);
            }
            if (At("well", 1, 1, out x, out z)) Prop(o, "well", x, z, .4f, 1.15f, 1, 2.8f);
            if (At("goods", 1, 1, out x, out z))
            {
                Prop(o, "crates", x, z, .3f, .9f);
                Prop(o, "sacks", x + 2.2f, z + .4f, 1);
                Prop(o, "barrel", x + 3.4f, z, 0, .4f);
                Prop(o, "barrel", x + 3.9f, z + .7f, .5f, .4f);
            }
            if (At("fair", 1, 1, out x, out z)) Prop(o, "cart", x, z, 2.2f, 1.2f);
            if (At("innyard", 2, 1, out x, out z)) { Prop(o, "cart", x, z, 1.2f, 1.2f); Prop(o, "haystack", x + 4, z, 0, 1.3f, .8f); }
            if (At("board", 1, 1, out x, out z)) Prop(o, "signpost", x, z, .3f, .3f);
            if (At("bench", 0, 0, out x, out z)) Prop(o, "bench", x, z);
            if (!Middle(all, out float mx, out float my)) return;
            int[,] by = { { -7, -4 }, { 6, -3 }, { -6, 6 }, { 8, 6 }, { 0, -11 }, { 1, 14 }, { -16, 2 }, { 16, 0 }, { -28, 0 }, { 27, 3 } };
            for (int k = 0; k < by.GetLength(0); k++)
            {
                int lx = (int)mx + by[k, 0], ly = (int)my + by[k, 1];
                for (int q = 0; q < 6 && land.Built(lx, ly); q++) ly++;
                float X = (lx - land.ox + .5f) * T, S = (ly - land.oy + .5f) * T, ry = Land.Hash(lx - (int)mx, ly - (int)my) * 6.28f;
                if (!Free(X, S)) continue;
                Prop(o, "lamp", X, S, ry, .2f, 1, 1.3f);
                lamps.Add(new[] { X + (float)Math.Sin(ry) * .5f, land.Height(X, -S) + 2.4f, -(S + (float)Math.Cos(ry) * .5f) });
            }
            Dressing(o);
        }

        static readonly string[] Trees = { "oak_a", "oak_b", "birch_a", "oak_a", "fir_a" };
        public static Put Tree(float x, float y, float z, float q) =>
            Set(Trees[(int)(q * 5) % 5], x, y, -z, q * 31, .78f + .45f * (q * 97 % 1), .78f + .45f * (q * 97 % 1), .78f + .45f * (q * 97 % 1));

        /// <summary>What grows and lies on one patch of the land, and the town's own wall where it crosses it.</summary>
        /// <summary>What grows on a tile, when the server says which plant that is (Flora.cs): kind, tile, place, and whether it is before a door.</summary>
        public delegate Put? Grows(int kind, int x, int y, float X, float Y, float Z, bool atDoor);
        public Grows tree;

        public void Patch(Patch p, List<Put> o)
        {
            for (int j = 0; j < p.h; j++) for (int i = 0; i < p.w; i++)
            {
                int x = p.x0 + i, y = p.y0 + j, k = j * p.w + i, ob = k < p.objects.Length ? p.objects[k] : 0;
                if (land.Built(x, y)) continue;
                float q = Land.Hash(x, y), X = (x - land.ox + .5f) * T, S = (y - land.oy + .5f) * T;
                var room = land.mirror.map?.room;
                if (room != null && room.Holds(x, y))
                {
                    // floor, walls and furniture are Rooms' own
                    continue;
                }
                if (ob == 0 && land.Kept(x, y)) continue;
                // plants the server has named are not guessed at here: the tall ones are set down, the low ones are Flora's own
                if (tree != null && p.flora != null && k < p.flora.Length && (ob == 0 || ob == 1 || ob == 3))
                {
                    if (ob == 1) X += (q - .5f) * .7f;
                    var t = ob == 1 ? tree(p.flora[k], x, y, X, land.Height(X, -S) - .05f, -S, fore.Contains(Tile(x, y))) : null;
                    if (t != null) { o.Add(t.Value); solid.Add(new[] { X, -S, .3f }); }
                    continue;
                }
                switch (ob)
                {
                    case 1:
                        if (fore.Contains(Tile(x, y))) { Prop(o, "bush", X, S, q * 6, .4f, 1.1f); break; }
                        X += (q - .5f) * .7f;
                        o.Add(Tree(X, land.Height(X, -S) - .05f, -S, q));
                        solid.Add(new[] { X, -S, .3f });
                        break;
                    case 2: Prop(o, "boulder_" + "abc"[(int)(q * 7) % 3], X, S, q * 60, .55f, .38f + q * .45f); break;
                    case 3: o.Add(Set("bush", X, land.Height(X, -S), S, q * 6, .5f, .9f, .5f)); break;
                    case 4: Prop(o, "boulder_" + "abc"[(int)(q * 7) % 3], X, S, q * 60, .3f, .26f); break;
                    case 5: Prop(o, "signpost", X, S, q, .3f); break;
                    case 6: Prop(o, "well", X, S, q, 1f, .8f); break;
                    case 8: Prop(o, "fence", X, S, 0, .5f); break;
                    case 9: Prop(o, "haystack", X, S, q * 6, 1f, .8f); break;
                    case 10: o.Add(Set("townwall", X, land.High(x, y, x, y), S, 0, 1, 1, 1)); break;
                    case 0:
                        int g = k < p.ground.Length ? p.ground[k] : 0;
                        if ((g == Land.Grass || g == Land.Hill) && q < .012f) o.Add(Set("bush", X, land.Height(X, -S), S, q * 300, .8f + q * 30, .8f + q * 30, .8f + q * 30));
                        break;
                }
            }
        }
    }
}
