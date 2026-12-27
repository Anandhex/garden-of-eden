// Draws what stands about in the yards, lanes and squares (Yards.cs): every block of land has one mesh for wood, one for stone, one for plaster, one for
// straw, one for leaves, one for soil, one each for slates, tiles and turf, and one for the rest, so a town full of fences, woodpiles and pots costs a few draws. Blocks are made one at a time as the walker comes near.
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

namespace GardenOfEden.World
{
    public class Goods
    {
        readonly float Block, Near, Shade;
        static readonly string[] Pictures = { "planks", "stone", "plaster", "thatch", null, "leaf_oak", "ground_earth", "shingle", "tile", "ground_grass", null, null };
        /// <summary>The middle colour of each picture, in linear light: a thing's own colour is laid over the picture's grain, not over its colour.</summary>
        static readonly Vector3[] Middle = { new Vector3(.206f, .113f, .050f), new Vector3(.280f, .252f, .192f), new Vector3(.742f, .655f, .479f), new Vector3(.230f, .155f, .053f), Vector3.one / 1.15f, new Vector3(.16f, .26f, .07f), new Vector3(.308f, .201f, .096f), new Vector3(.151f, .071f, .036f), new Vector3(.234f, .057f, .022f), new Vector3(.14f, .214f, .031f), Vector3.one / 1.15f, Vector3.one / 1.15f };
        static readonly Dictionary<string, int> Of = new Dictionary<string, int>
        {
            ["wood"] = 0, ["dark"] = 0, ["pale"] = 0, ["logs"] = 0, ["cut"] = 0, ["stone"] = 1, ["darkstone"] = 1, ["palestone"] = 1, ["brick"] = 1, ["redstone"] = 1,
            ["white"] = 2, ["mudwall"] = 2, ["straw"] = 3, ["reed"] = 3, ["thatch"] = 3, ["wicker"] = 3, ["grain"] = 3, ["cane"] = 3, ["leaf"] = 5, ["darkleaf"] = 5, ["cabbage"] = 5, ["glow"] = Lit, ["ember"] = Lit + 1, ["earth"] = 6, ["mud"] = 6, ["dung"] = 6, ["filth"] = 6, ["peat"] = 6, ["ash"] = 6, ["shingle"] = 7, ["slate"] = 7, ["tile"] = 8, ["turf"] = 9, ["moss"] = 9,
        };

        class Heap { public readonly List<Vector3> v = new List<Vector3>(), n = new List<Vector3>(), c = new List<Vector3>(); public readonly List<Vector2> u = new List<Vector2>(); public readonly List<int> t = new List<int>(); }
        class Lot { public bool old; public List<Good> of = new List<Good>(); public Vector3 mid; public Mesh[] made; public Matrix4x4[] at; public Bounds[] box; }

        /// <summary>What shines of itself: the mages' light, and the flame in a street lamp after dark (N135).</summary>
        const int Lit = 10;
        public void Night(float night)
        {
            mats[Lit].SetVector("_Emis", new Vector4(.25f, .62f, 1) * (.25f + night * 2.6f));
            mats[Lit + 1].SetVector("_Emis", new Vector4(1, .5f, .16f) * (night * 3.2f));
        }

        readonly Material[] mats = new Material[Pictures.Length];
        readonly Dictionary<Vector2Int, Lot> lots = new Dictionary<Vector2Int, Lot>();
        readonly Dictionary<string, Vector3> colour = new Dictionary<string, Vector3>();
        readonly PropBook book;
        readonly Plane[] planes = new Plane[6];
        Land land;

        /// <summary>`near`: how far off it is still drawn; `shade`: how far off it still throws a shadow; both in metres.</summary>
        public Goods(Kit kit, PropBook book, float block = 24, float near = 78, float shade = 45)
        {
            this.book = book; Block = block; Near = near; Shade = shade;
            for (int i = 0; i < mats.Length; i++)
            {
                Material of = null;
                if (Pictures[i] != null) kit.mats.TryGetValue(Pictures[i], out of);
                mats[i] = of != null ? Kit.Like(of, Vector4.one) : Kit.New("EdenKit");
                mats[i].name = "goods " + (Pictures[i] ?? "plain");
                mats[i].enableInstancing = true;
                mats[i].SetVector("_Color", Vector4.one);
                if (of != null) continue;
                mats[i].SetVector("_Emis", Vector4.zero);
                mats[i].SetVector("_Paint", new Vector4(Pictures[i] != null ? 1 : 0, 0, .45f, .44f));
                if (Pictures[i] != null) mats[i].SetTexture("_Map", Kit.Pic(Pictures[i]));
            }
        }

        /// <summary>Everything anew: where it stands, and the colours the place dyes its cloth.</summary>
        public void Set(Land land, List<Good> all, List<string> dyes)
        {
            this.land = land;
            Clear();
            colour.Clear();
            foreach (var s in book.stuff)
            {
                string hex = s.Value;
                int dye = s.Key == "dyeA" ? 0 : s.Key == "dyeB" ? 1 : s.Key == "dyeC" ? 2 : 9;
                if (dyes != null && dye < dyes.Count) hex = dyes[dye];
                Vector4 c = Kit.Lin(hex);
                var m = Middle[Of.TryGetValue(s.Key, out int g) ? g : 4];
                colour[s.Key] = new Vector3(Mathf.Min(4, c.x / (m.x * 1.15f)), Mathf.Min(4, c.y / (m.y * 1.15f)), Mathf.Min(4, c.z / (m.z * 1.15f)));
            }
            foreach (var q in all)
            {
                var k = new Vector2Int(Mathf.FloorToInt(q.x / Block), Mathf.FloorToInt(q.z / Block));
                if (!lots.TryGetValue(k, out var l)) lots[k] = l = new Lot { mid = new Vector3((k.x + .5f) * Block, 0, (k.y + .5f) * Block) };
                l.of.Add(q);
            }
        }

        /// <summary>More of the land has come: everything is set on it again, a block at a time.</summary>
        public void Again() { foreach (var l in lots.Values) l.old = true; }

        public void Clear() { foreach (var l in lots.Values) Drop(l); lots.Clear(); }

        static void Drop(Lot l) { if (l.made != null) foreach (var m in l.made) if (m != null) Object.Destroy(m); l.made = null; }

        float Away(Lot l, Vector3 p) => Mathf.Max(Mathf.Abs(l.mid.x - p.x), Mathf.Abs(l.mid.z - p.z)) - Block / 2;

        /// <summary>Make the nearest blocks that are not made yet, and let go of the ones left behind.</summary>
        public void Work(Vector3 p, int blocks)
        {
            while (blocks-- > 0)
            {
                Lot next = null; float best = Near;
                foreach (var l in lots.Values)
                {
                    float d = Away(l, p);
                    if (l.made == null || l.old) { if (d < best) { best = d; next = l; } }
                    if (l.made != null && d > Near + 40) Drop(l);
                }
                if (next == null) return;
                Make(next);
            }
        }

        public static Vector3 Mid(string picture) => Middle[System.Array.IndexOf(Pictures, picture)];
        static int Group(string stuff) => Of.TryGetValue(stuff.Split('#')[0], out int g) ? g : 4;

        /// <summary>A stuff's colour over its picture; `stuff#rrggbb` is that stuff in a colour of its own.</summary>
        Vector3 Colour(string stuff)
        {
            if (colour.TryGetValue(stuff, out var c)) return c;
            Vector4 l = Kit.Lin("#" + stuff.Split('#')[1]);
            var m = Middle[Group(stuff)];
            return colour[stuff] = new Vector3(Mathf.Min(4, l.x / (m.x * 1.15f)), Mathf.Min(4, l.y / (m.y * 1.15f)), Mathf.Min(4, l.z / (m.z * 1.15f)));
        }

        Vector2[] hole, wide;
        /// <summary>Nothing is drawn inside this outline (the room the player is in), nor what stands in the wider one, where the camera may step back to; null: everything is. The blocks it touches are made again at once.</summary>
        public void Around(Vector2[] room, Vector2[] clear = null)
        {
            wide = clear;
            if (hole == null ? room == null : room != null && hole.Length == room.Length && System.Linq.Enumerable.SequenceEqual(hole, room)) return;
            var before = hole;
            hole = room;
            foreach (var l in lots.Values) if (l.made != null && (Touches(l, before) || Touches(l, room))) Make(l);
        }

        // a thing at a block's edge reaches a few metres into the next
        bool Touches(Lot l, Vector2[] a)
        {
            if (a != null) foreach (var p in a) if (Mathf.Abs(p.x - l.mid.x) < Block / 2 + 9 && Mathf.Abs(p.y - l.mid.z) < Block / 2 + 9) return true;
            return false;
        }

        void Make(Lot l)
        {
            Drop(l);
            l.old = false;
            var heaps = new Heap[mats.Length];
            foreach (var q in l.of) if (wide == null || !Carve.Holds(wide, q.x, q.z)) Build(heaps, q, l.mid);
            if (Touches(l, hole))
            {
                var by = Carve.Moved(hole, -l.mid.x, -l.mid.z);
                foreach (var h in heaps) if (h != null) Carve.Cut(h.v, h.n, h.c, h.u, h.t, by, false);
            }
            l.made = new Mesh[mats.Length]; l.box = new Bounds[mats.Length];
            l.at = new[] { Matrix4x4.TRS(l.mid, Quaternion.identity, Vector3.one) };
            for (int i = 0; i < heaps.Length; i++)
            {
                var h = heaps[i];
                if (h == null || h.t.Count == 0) continue;
                var m = new Mesh { name = "goods " + i, indexFormat = IndexFormat.UInt32 };
                m.SetVertices(h.v); m.SetNormals(h.n); m.SetUVs(0, h.u); m.SetUVs(1, h.c); m.SetTriangles(h.t, 0);
                m.RecalculateBounds();
                l.made[i] = m;
                l.box[i] = new Bounds(m.bounds.center + l.mid, m.bounds.size + Vector3.one * .1f);
            }
        }

        void Build(Heap[] heaps, Good q, Vector3 mid)
        {
            foreach (var p in q.kind.parts)
            {
                int g = Group(p.stuff);
                Stand(heaps[g] ?? (heaps[g] = new Heap()), p, q, mid, land, Colour(p.stuff));
            }
        }

        /// <summary>What of a house looks up at the sky, in the world's own places: three corners to a face. To find where its roof is (Scenes.cs).</summary>
        public static Vector3[] Tops(Good q)
        {
            var h = new Heap(); var o = new List<Vector3>();
            foreach (var p in q.kind.parts) if (Group(p.stuff) != 5) Stand(h, p, q, Vector3.zero, null, Vector3.one);
            for (int i = 0; i < h.t.Count; i += 3) if (h.n[h.t[i]].y > .1f) for (int j = 0; j < 3; j++) o.Add(h.v[h.t[i + j]]);
            return o.ToArray();
        }

        /// <summary>One solid of a thing, built, turned and set where it stands. The land is only asked for what is not `set`.</summary>
        static void Stand(Heap h, PropPart p, Good q, Vector3 mid, Land land, Vector3 c)
        {
            const float T = Land.Tile;
            float sin = Mathf.Sin(q.turn), cos = Mathf.Cos(q.turn), k = T * q.size, ground = q.set ? q.y : land.Height(q.x, q.z);
            int g = Group(p.stuff), from = h.v.Count;
            wood = g == 0;
            if (g == 5) Leaves(h, p); else Solid(h, p);
            float s1 = Mathf.Sin(p.tilt), c1 = Mathf.Cos(p.tilt), s2 = Mathf.Sin(p.turn), c2 = Mathf.Cos(p.turn);
            // leaning, turning, set in its place in the thing; then the thing is turned and set on the ground. x east, y up, z south until the last.
            Vector3 Turn(Vector3 a)
            {
                a = new Vector3(a.x * c1 - a.y * s1, a.x * s1 + a.y * c1, a.z);
                return new Vector3(a.x * c2 + a.z * s2, a.y, -a.x * s2 + a.z * c2);
            }
            Vector3 Face(Vector3 a) => new Vector3(a.x * cos + a.z * sin, a.y, -a.x * sin + a.z * cos);
            for (int i = from; i < h.v.Count; i++)
            {
                var a = Face(Turn(h.v[i]) + new Vector3(p.x, p.up, p.y)) * k;
                var n = Face(Turn(h.n[i]));
                float X = q.x + a.x, Z = q.z - a.z;
                h.v[i] = new Vector3(X - mid.x, (q.kind.lies ? land.Height(X, Z) : ground) + a.y, Z - mid.z);
                h.n[i] = new Vector3(n.x, n.y, -n.z);
                // darker at the foot, where little light comes
                h.c.Add(c * Mathf.Lerp(.68f, 1f, Mathf.Clamp01(a.y / .35f)));
            }
        }

        // ---- the solids, each standing on its foot at the middle, z south ----

        /// <summary>Anything green: sprays of leaves standing out all round the shape it would fill.</summary>
        static void Leaves(Heap h, PropPart p)
        {
            float x = p.w / 2, y = p.h / 2, z = Mathf.Max(p.d, p.solid == 'c' ? p.w : .02f) / 2;
            int n = Mathf.Clamp((int)(6 + 60 * (x + z) * Mathf.Max(x, y)), 6, 22);
            float s = Mathf.Clamp(Mathf.Min(Mathf.Min(x, z), y * 1.6f) * 1.25f, .05f, .26f);
            for (int i = 0; i < n; i++)
            {
                float b = 1 - 1.75f * (i + .5f) / n, r = Mathf.Sqrt(Mathf.Max(0, 1 - b * b)), a = i * 2.4f + p.x * 9 + p.y * 5;
                var way = new Vector3(Mathf.Cos(a) * r, b, Mathf.Sin(a) * r);
                var at = new Vector3(way.x * x, way.y * y + y, way.z * z) * .82f + new Vector3(0, y * .1f, 0);
                var side = Vector3.Cross(way, Mathf.Abs(way.y) > .8f ? Vector3.right : Vector3.up).normalized;
                // each spray leans half outwards and is turned its own way
                var up = (Vector3.Cross(side, way) * .8f + way * .6f).normalized;
                float t = i * 1.7f; var q = side * Mathf.Cos(t) + up * Mathf.Sin(t); up = up * Mathf.Cos(t) - side * Mathf.Sin(t);
                int k = h.v.Count;
                foreach (var e in new[] { new Vector2(-1, -1), new Vector2(1, -1), new Vector2(1, 1), new Vector2(-1, 1) }) { h.v.Add(at + (q * e.x + up * e.y) * s); h.n.Add((way + Vector3.up * .35f).normalized); h.u.Add(e * .5f + Vector2.one * .5f); }
                Tri(h, k, k + 1, k + 2); Tri(h, k, k + 2, k + 3);
            }
        }

        static void Solid(Heap h, PropPart p)
        {
            switch (p.solid)
            {
                case 'b': Box(h, p.w, p.h, p.d); break;
                case 'q': Box(h, p.w, p.h, .012f); break;
                case 'c': Drum(h, p.w / 2, p.d / 2, p.h, p.w > .6f ? 14 : p.w > .15f ? 9 : 5); break;
                case 's': Ball(h, p.w / 2, p.h / 2, p.d / 2, Group(p.stuff) == 6 ? .3f : 0); break;
                case 'o': Oval(h, p.w / 2, p.d / 2, p.h, p.end); break;
                case 'f': Hip(h, p.w / 2, p.h, p.d / 2, p.end); break;
                case 'r': Gable(h, p.w / 2, p.h, p.d / 2); break;
                default: Drum(h, p.w / 2, p.w / 2, .012f, 12); break;
            }
        }

        /// <summary>What is being made is of wood.</summary>
        static bool wood;

        static void Tri(Heap h, int a, int b, int c)
        {
            // clockwise from outside once z is turned to the north
            Vector3 x = h.v[a], y = h.v[b], z = h.v[c];
            if (Vector3.Dot(Vector3.Cross(y - x, z - x), h.n[a] + h.n[b] + h.n[c]) > 0) h.t.AddRange(new[] { a, c, b }); else h.t.AddRange(new[] { a, b, c });
        }

        static void Quad(Heap h, Vector3 a, Vector3 b, Vector3 c, Vector3 d, Vector3 n)
        {
            int k = h.v.Count;
            float w = Vector3.Distance(a, b) * .75f, l = Vector3.Distance(b, c) * .75f;
            // the grain runs the long way
            // (boards are drawn standing up in their picture, straw and slates lying in rows)
            bool turn = l > w != wood;
            foreach (var q in new[] { a, b, c, d }) { h.v.Add(q); h.n.Add(n); }
            var u = new[] { new Vector2(0, 0), new Vector2(w, 0), new Vector2(w, l), new Vector2(0, l) };
            var off = new Vector2(k * .137f % 1, k * .291f % 1);
            foreach (var q in u) h.u.Add((turn ? new Vector2(q.y, q.x) : q) + off);
            Tri(h, k, k + 1, k + 2); Tri(h, k, k + 2, k + 3);
        }

        static void Box(Heap h, float w, float high, float d)
        {
            float x = w / 2, z = d / 2;
            Vector3 P(float a, float b, float c) => new Vector3(a * x, b * high, c * z);
            Quad(h, P(-1, 0, 1), P(1, 0, 1), P(1, 1, 1), P(-1, 1, 1), Vector3.forward);
            Quad(h, P(-1, 0, -1), P(1, 0, -1), P(1, 1, -1), P(-1, 1, -1), Vector3.back);
            Quad(h, P(1, 0, -1), P(1, 0, 1), P(1, 1, 1), P(1, 1, -1), Vector3.right);
            Quad(h, P(-1, 0, -1), P(-1, 0, 1), P(-1, 1, 1), P(-1, 1, -1), Vector3.left);
            Quad(h, P(-1, 1, -1), P(1, 1, -1), P(1, 1, 1), P(-1, 1, 1), Vector3.up);
        }

        /// <summary>A hipped block: four sides leaning in by `e` at the top.</summary>
        static void Hip(Heap h, float x, float high, float z, float e)
        {
            float X = Mathf.Max(0, x - e), Z = Mathf.Max(0, z - e);
            float l = Mathf.Sqrt(high * high + e * e); l = Mathf.Max(l, .001f); var n = new Vector2(high / l, e / l);
            foreach (int s in new[] { -1, 1 })
            {
                Quad(h, new Vector3(-x, 0, s * z), new Vector3(x, 0, s * z), new Vector3(X, high, s * Z), new Vector3(-X, high, s * Z), new Vector3(0, n.y, s * n.x));
                Quad(h, new Vector3(s * x, 0, -z), new Vector3(s * x, 0, z), new Vector3(s * X, high, Z), new Vector3(s * X, high, -Z), new Vector3(s * n.x, n.y, 0));
            }
            if (Z > .01f) Quad(h, new Vector3(-X, high, -Z), new Vector3(X, high, -Z), new Vector3(X, high, Z), new Vector3(-X, high, Z), Vector3.up);
        }

        /// <summary>An oval drum, `e` of its width at the top.</summary>
        static void Oval(Heap h, float x, float z, float high, float e)
        {
            const int N = 24;
            int k = h.v.Count;
            for (int i = 0; i <= N; i++)
            {
                float a = i * Mathf.PI * 2 / N, c = Mathf.Cos(a), s = Mathf.Sin(a), u = a * (x + z) * .5f * .75f;
                var n = new Vector3(c / x, (1 - e) / Mathf.Max(high, .01f), s / z).normalized;
                h.v.Add(new Vector3(c * x, 0, s * z)); h.v.Add(new Vector3(c * x * e, high, s * z * e)); h.n.Add(n); h.n.Add(n);
                h.u.Add(new Vector2(u, 0)); h.u.Add(new Vector2(u, Mathf.Sqrt(high * high + (1 - e) * (1 - e) * z * z) * .75f));
                if (i == 0) continue;
                int q = k + i * 2 - 2;
                Tri(h, q, q + 1, q + 3); Tri(h, q, q + 3, q + 2);
            }
            int m = h.v.Count;
            h.v.Add(new Vector3(0, high, 0)); h.n.Add(Vector3.up); h.u.Add(Vector2.zero);
            for (int i = 0; i <= N; i++)
            {
                float a = i * Mathf.PI * 2 / N; var q = new Vector3(Mathf.Cos(a) * x * e, high, Mathf.Sin(a) * z * e);
                h.v.Add(q); h.n.Add(Vector3.up); h.u.Add(new Vector2(q.x, q.z) * .75f);
                if (i > 0) Tri(h, m, m + i, m + i + 1);
            }
        }

        static void Gable(Heap h, float x, float high, float z)
        {
            Vector3 a = new Vector3(-x, high, 0), b = new Vector3(x, high, 0);
            var n = new Vector3(0, z, high).normalized;
            Quad(h, new Vector3(-x, 0, z), new Vector3(x, 0, z), b, a, n);
            Quad(h, new Vector3(-x, 0, -z), new Vector3(x, 0, -z), b, a, new Vector3(0, n.y, -n.z));
            foreach (int s in new[] { -1, 1 })
            {
                int k = h.v.Count;
                foreach (var q in new[] { new Vector3(s * x, 0, z), new Vector3(s * x, 0, -z), new Vector3(s * x, high, 0) }) { h.v.Add(q); h.n.Add(new Vector3(s, 0, 0)); h.u.Add(new Vector2(q.z, q.y) * .75f); }
                Tri(h, k, k + 1, k + 2);
            }
        }

        static void Drum(Heap h, float below, float above, float high, int sides)
        {
            int k = h.v.Count;
            for (int i = 0; i <= sides; i++)
            {
                float a = i * Mathf.PI * 2 / sides, c = Mathf.Cos(a), s = Mathf.Sin(a);
                var n = new Vector3(c, (below - above) / Mathf.Max(high, .01f), s).normalized;
                h.v.Add(new Vector3(c * below, 0, s * below)); h.v.Add(new Vector3(c * above, high, s * above));
                h.n.Add(n); h.n.Add(n);
                float u = i * Mathf.PI * 2 / sides * Mathf.Max(below, above) * .75f;
                if (wood)
                {
                    // round a pole goes the picture of one board, so that no seam runs along it
                    u = (k % 6 + .1f + .8f * Mathf.Abs(i * 2f / sides - 1)) / 6;
                    h.u.Add(new Vector2(u, k * .37f % 1)); h.u.Add(new Vector2(u, k * .37f % 1 + high * .75f));
                }
                else { h.u.Add(new Vector2(0, u)); h.u.Add(new Vector2(high * .75f, u)); }
                if (i == 0) continue;
                int q = k + i * 2 - 2;
                Tri(h, q, q + 1, q + 3); Tri(h, q, q + 3, q + 2);
            }
            if (above < .02f) return;
            int m = h.v.Count;
            h.v.Add(new Vector3(0, high, 0)); h.n.Add(Vector3.up); h.u.Add(Vector2.one * .5f);
            for (int i = 0; i <= sides; i++)
            {
                float a = i * Mathf.PI * 2 / sides;
                h.v.Add(new Vector3(Mathf.Cos(a) * above, high, Mathf.Sin(a) * above)); h.n.Add(Vector3.up); h.u.Add(new Vector2(Mathf.Cos(a), Mathf.Sin(a)) * above * .75f + Vector2.one * .5f);
                if (i > 0) Tri(h, m, m + i, m + i + 1);
            }
        }

        static void Ball(Heap h, float x, float y, float z, float rough)
        {
            const int A = 9, B = 5;
            int k = h.v.Count;
            for (int j = 0; j <= B; j++) for (int i = 0; i <= A; i++)
            {
                float a = i * Mathf.PI * 2 / A, b = j * Mathf.PI / B, r = Mathf.Sin(b);
                var n = new Vector3(Mathf.Cos(a) * r, -Mathf.Cos(b), Mathf.Sin(a) * r);
                float o = 1 - rough * Land.Hash(i % A + k, j == 0 || j == B ? j * 99 : j);   // clods are not round
                h.v.Add(new Vector3(n.x * x * o, n.y * y * o + y, n.z * z * o));
                h.n.Add(new Vector3(n.x / x, n.y / y, n.z / z).normalized);
                h.u.Add(new Vector2(i / (float)A, j / (float)B) * .5f);
                if (i == 0 || j == 0) continue;
                int q = k + (j - 1) * (A + 1) + i - 1;
                if (j > 1) Tri(h, q, q + 1, q + A + 1);
                if (j < B) Tri(h, q + 1, q + A + 2, q + A + 1);
            }
        }

        public void Draw(Camera cam)
        {
            GeometryUtility.CalculateFrustumPlanes(cam, planes);
            var eye = cam.transform.position;
            foreach (var l in lots.Values)
            {
                if (l.made == null) continue;
                float d = Away(l, eye);
                for (int i = 0; i < l.made.Length; i++)
                {
                    if (l.made[i] == null) continue;
                    bool seen = GeometryUtility.TestPlanesAABB(planes, l.box[i]), shade = d < Shade;
                    if (!seen && !shade) continue;
                    Graphics.RenderMeshInstanced(new RenderParams(mats[i]) { worldBounds = l.box[i], receiveShadows = true, shadowCastingMode = !shade ? ShadowCastingMode.Off : seen ? ShadowCastingMode.On : ShadowCastingMode.ShadowsOnly }, l.made[i], 0, l.at);
                }
            }
        }
    }
}
