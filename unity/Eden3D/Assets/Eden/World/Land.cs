// The land under everything, read from what the server sent: heights, what covers each tile, what stands in the way.
// No Unity types, so it can be checked anywhere. Tiles are the game's; metres are Unity's: x is east, z is north.
using System;
using System.Collections.Generic;
using GardenOfEden.Net;

namespace GardenOfEden.World
{
    public class Land
    {
        /// <summary>A tile's side, and the height of one eighth of a tile of the server's land.</summary>
        public const float Tile = 1.5f, Eighth = .15f;
        public const int Grass = 0, Path = 1, Water = 2, Sand = 3, Hill = 4, Marsh = 5, Field = 6, Ford = 7, Bridge = 8, Town = 9, Yard = 10, Road = 11, Snow = 12, Scree = 13, Ash = 14, Heath = 15, Dry = 16, Red = 17;
        /// <summary>Whether grass grows on a ground: any the client does not know is taken for grass.</summary>
        public static bool Green(int g) => g == Grass || g == Hill || g == Marsh || g == Heath || g == Dry || g > Red;

        public readonly Mirror mirror;
        /// <summary>The tile that sits at Unity's origin: the open land runs to tens of thousands of tiles, far past what a float holds well.</summary>
        public readonly int ox, oy;
        readonly HashSet<long> built = new HashSet<long>();

        public Land(Mirror m, int ox, int oy) { mirror = m; this.ox = ox; this.oy = oy; }

        public float X(double tx) => (float)((tx - ox + .5) * Tile);
        public float Z(double ty) => (float)(-(ty - oy + .5) * Tile);
        public int TileX(float x) => (int)Math.Floor(x / Tile) + ox;
        public int TileY(float z) => (int)Math.Floor(-z / Tile) + oy;

        static long Key(int x, int y) => ((long)x << 32) ^ (uint)y;

        /// <summary>Every building there is: the place's whole plan, and what is in view where there is no plan.</summary>
        public List<PlanBuilding> Buildings()
        {
            var o = new List<PlanBuilding>(mirror.plan ?? new List<PlanBuilding>());
            var at = new HashSet<long>();
            foreach (var b in o) at.Add(Key((int)b.x, (int)b.y));
            foreach (var b in mirror.buildings)
                if (at.Add(Key((int)b.x, (int)b.y))) o.Add(new PlanBuilding { id = b.id, x = b.x, y = b.y, w = b.w, h = b.h, kind = b.kind, door = b.door });
            return o;
        }

        public void MarkBuilt(List<PlanBuilding> all)
        {
            built.Clear();
            foreach (var b in all)
                for (int y = (int)b.y; y < b.y + b.h; y++) for (int x = (int)b.x; x < b.x + b.w; x++) built.Add(Key(x, y));
        }

        /// <summary>Ground that scenes are laid out on (Scenes.cs), where nothing grows: its middle, and half its width and depth.</summary>
        public readonly List<float[]> bare = new List<float[]>();
        public bool Trodden(int x, int y)
        {
            float a = X(x), b = Z(y);
            foreach (var q in bare) if (Math.Abs(a - q[0]) < q[2] && Math.Abs(b - q[1]) < q[3]) return true;
            return false;
        }

        public bool Built(int x, int y) => built.Contains(Key(x, y));

        /// <summary>Tiles something of the place stands on, where nothing grows wild; ground worn bare by feet, and fouled ground, 0 to 1 (Yards.cs).</summary>
        public readonly HashSet<long> kept = new HashSet<long>();
        public readonly Dictionary<long, float> worn = new Dictionary<long, float>(), muck = new Dictionary<long, float>();
        public bool Kept(int x, int y) => kept.Contains(Key(x, y));
        public float Worn(int x, int y) => worn.TryGetValue(Key(x, y), out float v) ? v : 0;
        /// <summary>How foul the ground of a tile is: what lies there, and on every way of a place whose streets nobody sweeps.</summary>
        public float Muck(int x, int y, bool way)
        {
            float v = muck.TryGetValue(Key(x, y), out float m) ? m : 0;
            double? care = mirror.dressing == null ? null : mirror.map?.locale?.care;
            if (way && care != null) v = Math.Max(v, Clamp((float)(.72 - care.Value) / .5f, 0, 1) * (.45f + .55f * Hash(x + 13, y + 57)));
            return v;
        }

        /// <summary>What covers a tile. One tile of water by itself among paving is a town's basin, not a pond: the ground there is paving, and a fountain stands on it.</summary>
        public int Ground(int x, int y) { int g = Cover(x, y); return g == Water && Basin(x, y) ? Town : g; }

        public bool Basin(int x, int y)
        {
            if (Cover(x, y) != Water) return false;
            int paved = 0;
            for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++)
            {
                if (i == 0 && j == 0) continue;
                int g = Cover(x + i, y + j);
                if (g == Water || g == Ford) return false;
                if (g == Path || g == Town || g == Road) paved++;
            }
            return paved >= 4;
        }

        int Cover(int x, int y)
        {
            var p = mirror.PatchAt(x, y);
            if (p == null || !p.Contains(x, y)) return -1;
            int i = p.IndexOf(x, y);
            return i < p.ground.Length ? p.ground[i] : 0;
        }

        public int Object(int x, int y)
        {
            var p = mirror.PatchAt(x, y);
            if (p == null || !p.Contains(x, y)) return 0;
            int i = p.IndexOf(x, y);
            return i < p.objects.Length ? p.objects[i] : 0;
        }

        /// <summary>The widest whole block of land there is round a tile, in patches: x0, y0, x1, y1. Null if the tile itself has not come.</summary>
        public int[] Whole(int x, int y, int reach)
        {
            const int P = Mirror.PATCH;
            int px = (int)Math.Floor(x / (double)P), py = (int)Math.Floor(y / (double)P);
            bool Has(int i, int j) => mirror.patches.ContainsKey(i + ":" + j);
            if (!Has(px, py)) return null;
            var r = new[] { px, py, px, py };
            for (bool grew = true; grew;)
            {
                grew = false;
                for (int s = 0; s < 4; s++)
                {
                    int at = r[s] + (s < 2 ? -1 : 1);
                    if (Math.Abs(at - (s % 2 == 0 ? px : py)) > reach) continue;
                    bool all = true;
                    if (s % 2 == 0) for (int j = r[1]; j <= r[3] && all; j++) all = Has(at, j);
                    else for (int i = r[0]; i <= r[2] && all; i++) all = Has(i, at);
                    if (all) { r[s] = at; grew = true; }
                }
            }
            return r;
        }

        /// <summary>A tile's height in metres; for one not sent yet, the nearest tile there is towards (nx, ny).</summary>
        public float High(int x, int y, int nx, int ny)
        {
            for (int k = 0; k < 24; k++)
            {
                var p = mirror.PatchAt(x, y);
                if (p != null && p.Contains(x, y)) return p.EighthsAt(p.IndexOf(x, y)) * Eighth;
                if (x == nx && y == ny) break;
                x += Math.Sign(nx - x);
                y += Math.Sign(ny - y);
            }
            return 0;
        }

        /// <summary>Stone floors laid on the ground before a temple or a hall, with steps all round: middle x, z, half as wide and deep, how high.</summary>
        public readonly List<float[]> floors = new List<float[]>();

        /// <summary>How high one stands at a point: the land, or the stone floor laid on it.</summary>
        public float Height(float X, float Z)
        {
            float h = Bare(X, Z);
            foreach (var f in floors)
            {
                float d = Math.Min(f[2] - Math.Abs(X - f[0]), f[3] - Math.Abs(Z - f[1]));
                if (d > 0) h = Math.Max(h, f[5] - f[4] + f[4] * Clamp(d / .62f, .34f, 1));
            }
            return h;
        }

        /// <summary>Basins of water nobody stands in: middle x, z and how far to keep off. The server knows the square but not its fountain.</summary>
        public readonly List<float[]> pools = new List<float[]>();
        /// <summary>Moves a place that lies in a basin out to its rim.</summary>
        public bool Aside(ref float X, ref float Z)
        {
            foreach (var p in pools)
            {
                float dx = X - p[0], dz = Z - p[1], d = (float)Math.Sqrt(dx * dx + dz * dz);
                if (d >= p[2]) continue;
                if (d < .01f) { dx = 0; dz = -1; d = 1; }
                X = p[0] + dx / d * p[2]; Z = p[1] + dz / d * p[2];
                return true;
            }
            return false;
        }

        /// <summary>The land's own height at a point, in metres, rounded between tile middles.</summary>
        public float Bare(float X, float Z)
        {
            float fx = X / Tile - .5f, fy = -Z / Tile - .5f;
            int x = (int)Math.Floor(fx), y = (int)Math.Floor(fy);
            float u = Ease(fx - x), v = Ease(fy - y);
            int nx = (int)Math.Floor(fx + .5f) + ox, ny = (int)Math.Floor(fy + .5f) + oy;
            x += ox; y += oy;
            return Mix(Mix(High(x, y, nx, ny), High(x + 1, y, nx, ny), u), Mix(High(x, y + 1, nx, ny), High(x + 1, y + 1, nx, ny), u), v);
        }

        /// <summary>How deep the bed is dug under water at a point (0 dry, 1 water all round).</summary>
        public float Wet(float X, float Z)
        {
            float fx = X / Tile - .5f, fy = -Z / Tile - .5f;
            int x = (int)Math.Floor(fx), y = (int)Math.Floor(fy);
            float u = Ease(fx - x), v = Ease(fy - y);
            x += ox; y += oy;
            return Mix(Mix(W(x, y), W(x + 1, y), u), Mix(W(x, y + 1), W(x + 1, y + 1), u), v);
        }

        float W(int x, int y) { int g = Ground(x, y); return g == Water ? 1 : g == Ford ? .45f : 0; }

        /// <summary>A way round the houses between two tiles, for a walker whose route the server did not send. Null if there is none near.</summary>
        public List<int[]> Way(int ax, int ay, int bx, int by)
        {
            var o = new List<int[]>();
            if (Clear(ax, ay, bx, by)) { o.Add(new[] { bx, by }); return o; }
            var from = new Dictionary<long, long>();
            var q = new Queue<int[]>();
            q.Enqueue(new[] { ax, ay });
            from[Key(ax, ay)] = Key(ax, ay);
            var tile = new Dictionary<long, int[]> { [Key(ax, ay)] = new[] { ax, ay } };
            while (q.Count > 0 && from.Count < 6000)
            {
                var c = q.Dequeue();
                if (c[0] == bx && c[1] == by) break;
                for (int k = 0; k < 9; k++)
                {
                    int dx = k % 3 - 1, dy = k / 3 - 1, x = c[0] + dx, y = c[1] + dy;
                    if ((dx == 0 && dy == 0) || Built(x, y) || from.ContainsKey(Key(x, y))) continue;
                    if (dx != 0 && dy != 0 && (Built(c[0] + dx, c[1]) || Built(c[0], c[1] + dy))) continue;
                    from[Key(x, y)] = Key(c[0], c[1]);
                    var t = new[] { x, y };
                    tile[Key(x, y)] = t;
                    q.Enqueue(t);
                }
            }
            long at = Key(bx, by);
            if (!from.ContainsKey(at)) return null;
            for (int guard = 0; from[at] != at && guard < 6000; guard++) { o.Add(tile[at]); at = from[at]; }
            o.Reverse();
            return o;
        }

        bool Clear(int ax, int ay, int bx, int by)
        {
            int n = Math.Max(Math.Abs(bx - ax), Math.Abs(by - ay)) * 2;
            for (int i = 1; i <= n; i++)
                if (Built((int)Math.Round(ax + (bx - ax) * (double)i / n), (int)Math.Round(ay + (by - ay) * (double)i / n))) return false;
            return true;
        }

        public static float Ease(float t) => t * t * (3 - 2 * t);
        public static float Mix(float a, float b, float t) => a + (b - a) * t;
        public static float Clamp(float v, float a, float b) => v < a ? a : v > b ? b : v;

        /// <summary>The same number from 0 to 1 for the same pair, always (as the web trial has it).</summary>
        public static float Hash(int a, int b = 0)
        {
            unchecked
            {
                int h = (int)(((uint)(a * 73856093) ^ (uint)(b * 19349663) ^ 0x9e3779b9u) * 0x85ebca6bu);
                h ^= (int)((uint)h >> 13);
                h = (int)((uint)h * 0xc2b2ae35u);
                return ((uint)h ^ ((uint)h >> 16)) / 4294967296f;
            }
        }
    }
}
