// The inside of the building the player is in: its floor, walls, windows and beams, the furniture the server says stands on each tile (Stuff.cs), and
// what a house of its kind has on its walls. Nothing here decides anything: where a wall, a door or a table is comes from the frame (map.room and the patches).
// A round tent is round inside too: a lattice of laths, felt over it, and poles up to the ring the smoke goes out by.
// Seen from close by it is shut in, ceiling and all; from further off the roof is lifted and the walls on the near side are cut down.
using System.Collections.Generic;
using GardenOfEden.Net;
using UnityEngine;

namespace GardenOfEden.World
{
    public class Rooms
    {
        const float T = Land.Tile;
        /// <summary>From the middle of an outer wall's tile in to its face, and half the thickness of a wall between rooms.</summary>
        const float Face = .35f, Half = .22f;
        /// <summary>How far off the camera is when the roof is lifted.</summary>
        public const float Far = 9;

        /// <summary>A stretch of wall or a tall piece of furniture: taken out of the way (its shadow stays) when it stands before the camera.</summary>
        class Piece { public Built high, low; public Bounds box; public Vector3 inward; public bool side, tall; }

        readonly Kit kit;
        readonly Room r;
        readonly GameObject root;
        readonly List<Piece> pieces = new List<Piece>();
        readonly List<(Transform at, float seed)> flames = new List<(Transform, float)>();
        readonly List<Vector4> fires = new List<Vector4>();
        readonly int W, H;
        readonly int[,] what;
        readonly float top;
        /// <summary>A round tent: the foot of its wall, one corner after another round to the left, in the room's own space; null for a square room.</summary>
        readonly Vector2[] ring;
        readonly string kind, style;
        readonly int wealth, seed;
        readonly string dyeA, dyeB;
        // cloth that is lived with: the colours of the place's flags, softer
        static string Worn(string hex)
        {
            if (!ColorUtility.TryParseHtmlString(hex, out var c)) return hex;
            float g = c.r * .3f + c.g * .55f + c.b * .15f;
            string X(float a, float to) => ((int)(Mathf.Clamp01(Mathf.Lerp(Mathf.Lerp(a, g, .3f), to, .22f) * .92f) * 255)).ToString("x2");
            return "#" + X(c.r, .55f) + X(c.g, .42f) + X(c.b, .30f);
        }
        Built roof;
        Vector3 origin;
        /// <summary>The faces of the outer walls, x and z from and to, and the ceiling, in the world.</summary>
        public Vector4 walls;
        /// <summary>The door to the street, on the ground floor; it opens inwards.</summary>
        public Hinge? Door;
        public float Ceiling => origin.y + top;
        /// <summary>The floor's height above the land it lies on.</summary>
        public const float Up = .04f;

        /// <summary>What a room is made of: when this is the same, nothing need be built again.</summary>
        public static string Key(Room r, Land land)
        {
            var b = new System.Text.StringBuilder();
            b.Append(r.x0).Append(',').Append(r.y0).Append(',').Append(r.x1).Append(',').Append(r.y1).Append(r.house?.kind).Append(r.house?.floor).Append(r.house?.trade).Append(r.house?.wealth);
            for (int y = r.y0; y <= r.y1; y++) for (int x = r.x0; x <= r.x1; x++) b.Append((char)('0' + land.Object(x, y)));
            if (r.things != null) foreach (var t in r.things) b.Append(t.kind).Append(t.x).Append(',').Append(t.y);
            return b.ToString();
        }

        public Rooms(Kit kit, Land land, Transform parent, Room room, bool tent = false)
        {
            this.kit = kit;
            r = room;
            W = r.x1 - r.x0 + 1; H = r.y1 - r.y0 + 1;
            kind = r.house?.kind ?? "house"; style = r.house?.style ?? ""; wealth = r.house?.wealth ?? 1;
            seed = r.x0 * 31 + r.y0 * 17 + (r.house?.floor ?? 0) * 7;
            top = (r.house?.floor ?? 0) > 0 ? 2.9f : kind == "temple" ? 5.4f : Great ? 4.2f : kind == "inn" || kind == "smithy" ? 3.4f : kind == "granary" || kind == "market" ? 3.8f : tent ? 2.5f : style == "hovel" ? 2.6f : 3f;
            dyeA = Worn(kit.dyeA); dyeB = Worn(kit.dyeB);
            what = new int[W, H];
            for (int j = 0; j < H; j++) for (int i = 0; i < W; i++) what[i, j] = land.Object(r.x0 + i, r.y0 + j);
            float x = land.X((r.x0 + r.x1) / 2f), z = land.Z((r.y0 + r.y1) / 2f);
            origin = new Vector3(land.X(r.x0), land.Height(x, z) + Up, land.Z(r.y0));
            walls = new Vector4(origin.x + Face, origin.z - (H - 1) * T + Face, origin.x + (W - 1) * T - Face, origin.z - Face);
            root = new GameObject("Room");
            root.transform.SetParent(parent, false);
            root.transform.localPosition = origin;

            if (tent) ring = Ring(r, land);
            Ground();
            if (tent) Round(); else Outer();
            Between();
            Things();
            if (tent) Crown(); else Overhead();
            Flames();
        }

        // ---- a round one ----

        /// <summary>How round: a room that is nearly an oval, with a little more in the corners than one, so there is space to stand on every tile.</summary>
        const float Bend = 3;
        const float Panel = 1.25f, Gap = 1.36f;

        /// <summary>The foot of the wall of a round tent, from the left side of its door round to the left, in the room's own space.</summary>
        static Vector2[] Ring(Room r, Land land)
        {
            int w = r.x1 - r.x0 + 1, h = r.y1 - r.y0 + 1, di = w / 2, dj = h - 1;
            for (int j = 0; j < h; j++) for (int i = 0; i < w; i++) if (land.Object(r.x0 + i, r.y0 + j) == 11) { di = i; dj = j; }
            var mid = new Vector2((w - 1) * T / 2, -(h - 1) * T / 2);
            float a = mid.x - Face, b = -mid.y - Face;
            const int N = 720;
            Vector2 On(int k)
            {
                float q = (k % N) * Mathf.PI * 2 / N, c = Mathf.Cos(q), s = Mathf.Sin(q);
                return mid + new Vector2(a * Mathf.Sign(c) * Mathf.Pow(Mathf.Abs(c), 2 / Bend), b * Mathf.Sign(s) * Mathf.Pow(Mathf.Abs(s), 2 / Bend));
            }
            // where the door is on it: straight in from the door's tile
            bool ns = dj == 0 || dj == h - 1;
            int at = 0; float best = 1e9f;
            for (int k = 0; k < N; k++)
            {
                var p = On(k);
                bool there = ns ? (dj == 0) == (p.y > mid.y) : (di == 0) == (p.x < mid.x);
                float d = there ? Mathf.Abs(ns ? p.x - di * T : p.y + dj * T) : 1e9f;
                if (d < best) { best = d; at = k; }
            }
            var far = new float[N + 1];
            for (int k = 0; k < N; k++) far[k + 1] = far[k] + (On(at + k + 1) - On(at + k)).magnitude;
            float all = far[N];
            int n = Mathf.Max(5, Mathf.RoundToInt((all - Gap) / Panel));
            var o = new Vector2[n + 1];
            for (int e = 0; e <= n; e++)
            {
                float d = Gap / 2 + (all - Gap) * e / n;
                int k = 0;
                while (k < N - 1 && far[k + 1] < d) k++;
                o[e] = Vector2.Lerp(On(at + k), On(at + k + 1), Mathf.InverseLerp(far[k], far[k + 1], d));
            }
            return o;
        }

        /// <summary>The room seen from above, in the world. As far out as the middle of its walls, nothing outdoors is drawn inside of this; further out, nothing
        /// loose is, as the camera steps back through the wall in a small room (Back).</summary>
        public static Vector2[] Hole(Room r, Land land, bool tent, float past = .1f)
        {
            float x = land.X(r.x0), z = land.Z(r.y0), w = (r.x1 - r.x0) * T, h = (r.y1 - r.y0) * T;
            float f = Face - past;
            if (!tent) return new[] { new Vector2(x + f, z - h + f), new Vector2(x + w - f, z - h + f), new Vector2(x + w - f, z - f), new Vector2(x + f, z - f) };
            var mid = new Vector2(w / 2, -h / 2);
            return System.Array.ConvertAll(Ring(r, land), p => p + (p - mid).normalized * past + new Vector2(x, z));
        }

        /// <summary>Where the wall is from a point, going this way (east, north...), in the room's own space.</summary>
        float Out(Vector2 from, Vector2 way)
        {
            float far = 99;
            for (int i = 0; i < ring.Length; i++)
            {
                Vector2 a = ring[i], e = ring[(i + 1) % ring.Length] - a, d = from - a;
                float c = way.x * e.y - way.y * e.x;
                if (c > 1e-5f) far = Mathf.Min(far, (e.x * d.y - e.y * d.x) / c);
            }
            return far;
        }

        /// <summary>The way in from the wall nearest to where this points.</summary>
        Vector2 Inward(Vector2 from, Vector2 way)
        {
            float far = 99; var o = -way;
            for (int i = 0; i < ring.Length; i++)
            {
                Vector2 a = ring[i], e = ring[(i + 1) % ring.Length] - a, d = from - a;
                float c = way.x * e.y - way.y * e.x, l = c > 1e-5f ? (e.x * d.y - e.y * d.x) / c : 99;
                if (l < far) { far = l; o = new Vector2(-e.y, e.x).normalized; }
            }
            return o;
        }

        /// <summary>The wall of a tent, a panel of lattice at a time, with felt behind it, and the door.</summary>
        void Round()
        {
            string felt = Worn("#e6dcc6");
            for (int e = 0; e < ring.Length; e++)
            {
                // the last stretch is the door's
                Vector2 a = ring[e], b = ring[(e + 1) % ring.Length], m = (a + b) / 2, d = (b - a).normalized;
                var way = new Vector3(-d.y, 0, d.x);
                float yaw = Mathf.Atan2(way.x, way.z) * Mathf.Rad2Deg, w = (b - a).magnitude / 2;
                var turn = Quaternion.Euler(0, yaw, 0);
                var mid = new Vector3(m.x, 0, m.y);
                bool door = e == ring.Length - 1;
                Shape s = new Shape(), l = new Shape();
                s.At(mid, turn); l.At(mid, turn);
                const float back = -.2f;
                if (door)
                {
                    var p = origin + mid + turn * new Vector3(0, .012f, -.19f);
                    Door = new Hinge { id = -1, x = p.x, y = p.y, z = p.z, yaw = yaw, wide = 1.14f, high = 1.06f };
                    s.Paint(felt).Slab(-w - .03f, 2.16f, back, w + .03f, top, 0).Slab(-w - .03f, -.3f, back, -.56f, 2.16f, 0).Slab(.56f, -.3f, back, w + .03f, 2.16f, 0);
                    l.Paint(felt).Slab(-w, -.3f, back, -.56f, .5f, 0).Slab(.56f, -.3f, back, w, .5f, 0);
                    s.Paint(dyeA).Slab(-w, 2.26f, 0, w, 2.44f, .03f);
                    s.On("timber", "#a85a3c", 1.4f).Box(-.6f, 0, -.11f, .12f, 2.2f, .34f).Box(.6f, 0, -.11f, .12f, 2.2f, .34f).Box(0, 2.14f, -.11f, 1.36f, .16f, .36f);
                    s.On("timber", "#c9a27c", 1.5f).Slab(-.56f, -.2f, -.35f, .56f, .012f, .07f);
                }
                else
                {
                    s.Paint(felt).Slab(-w - .03f, -.3f, back, w + .03f, top, 0);
                    l.Paint(felt).Slab(-w - .03f, -.3f, back, w + .03f, .5f, 0);
                    // laths crossing one another, tied to a rail at the top; a woven band goes round above them
                    const float up = 1.5f; const int N = 3;
                    float g = w * 2 / N;
                    s.On("timber", "#b98a62", 2);
                    for (int k = -1; k < N; k++) foreach (int f in new[] { 1, -1 })
                    {
                        float x0 = -w + k * g, x1 = x0 + 2 * g, u0 = Mathf.InverseLerp(x0, x1, -w), u1 = Mathf.InverseLerp(x0, x1, w);
                        s.Bar(new Vector3(f * Mathf.Lerp(x0, x1, u0), u0 * up, f > 0 ? .02f : .038f), new Vector3(f * Mathf.Lerp(x0, x1, u1), u1 * up, f > 0 ? .02f : .038f), .015f, -1, 5);
                    }
                    s.Bar(new Vector3(-w, up, .03f), new Vector3(w, up, .03f), .024f, -1, 5).Bar(new Vector3(-w, .03f, .03f), new Vector3(w, .03f, .03f), .024f, -1, 5);
                    s.Paint(dyeA).Slab(-w - .01f, up + .1f, 0, w + .01f, up + .36f, .022f);
                    s.Paint(dyeB).Slab(-w - .01f, up + .19f, .0f, w + .01f, up + .27f, .028f);
                    s.On("rope", "#ffffff", 2).Bar(new Vector3(-w, 2.3f, .02f), new Vector3(w, 2.3f, .02f), .016f, -1, 5);
                    // a hanging or a light where nothing tall stands
                    var i = m + new Vector2(way.x, way.z) * .9f;
                    int ti = Mathf.Clamp(Mathf.RoundToInt(i.x / T), 1, W - 2), tj = Mathf.Clamp(Mathf.RoundToInt(-i.y / T), 1, H - 2);
                    string thing = ThingAt(ti, tj);
                    if (e % 2 == 0 && !(thing != null && (tall.Contains(thing) || thing == "stairs")))
                    {
                        var q = Spot(ti, tj, "wall");
                        s.At(mid + turn * new Vector3(0, 0, .05f), turn);
                        if (e % 4 == 0) { Stuff.Sconce(s, q, 1.75f); Kept(q, mid + turn * new Vector3(0, 0, .05f), turn); }
                        else s.Paint(e % 8 == 2 ? dyeB : dyeA).Hang(0, 2.05f, .02f, Mathf.Min(.95f, w * 1.7f), 1.25f, .02f, 3);
                    }
                }
                s.At(Vector3.zero); l.At(Vector3.zero);
                var piece = new Piece { high = Put(s, "tent wall"), low = Put(l, "tent wall cut down"), box = new Bounds(mid + Vector3.up * top / 2, new Vector3(w * 2, top, .3f)), side = true, tall = true, inward = way };
                piece.low.root.SetActive(false);
                pieces.Add(piece);
            }
        }

        /// <summary>The felt over a tent, its poles, and the ring they all lean on, open to the sky.</summary>
        void Crown()
        {
            var s = new Shape();
            var mid = new Vector3((W - 1) * T / 2, 0, -(H - 1) * T / 2);
            float r = Mathf.Min(W, H) * T * .11f + .12f, high = top + Mathf.Min(1.5f, Mathf.Min(W, H) * T * .16f);
            string felt = Worn("#ddd0b4");
            Vector3 Edge(Vector2 p, float out_, float y) { var d = new Vector3(p.x - mid.x, 0, p.y - mid.z); return mid + d + d.normalized * out_ + Vector3.up * y; }
            Vector3 Eye(Vector2 p, float k, float y) { var d = new Vector3(p.x - mid.x, 0, p.y - mid.z).normalized; return mid + d * k + Vector3.up * y; }
            for (int e = 0; e < ring.Length; e++)
            {
                Vector2 a = ring[e], b = ring[(e + 1) % ring.Length];
                s.Paint(felt).Sheet(Edge(a, .25f, top - .1f), Edge(b, .25f, top - .1f), Eye(b, r, high), Eye(a, r, high));
                foreach (var p in new[] { a, (a + b) / 2 }) s.On("timber", "#b0603f", 1.6f).Bar(Edge(p, -.02f, top - .16f), Eye(p, r - .02f, high - .05f), .03f, .024f, 5);
                s.On("timber", "#8f4a34", 1.6f).Bar(Eye(a, r, high - .02f), Eye(b, r, high - .02f), .06f, -1, 6);
            }
            foreach (float q in new[] { 45f, 135f }) { var d = Quaternion.Euler(0, q, 0) * Vector3.forward * r; s.Bar(mid - d + Vector3.up * high, mid + d + Vector3.up * high, .035f, -1, 6); }
            // the day through the smoke hole
            s.On("pane", "#dfeaf0").Disc(mid.x, high + .1f, mid.z, r + .05f, 18, true);
            roof = Put(s, "tent roof");
        }

        bool Great => kind == "castle" || kind == "palace" || kind == "hall" || kind == "manor" || kind == "guildhall";
        bool Stony => kind == "temple" || kind == "castle" || kind == "palace" || kind == "hall" || kind == "manor" || kind == "barracks" || kind == "smithy";
        bool Rough => style == "hovel" || kind == "granary" || kind == "market";
        bool Upstairs => (r.house?.floor ?? 0) > 0;
        bool Wall(int i, int j) => i < 0 || j < 0 || i >= W || j >= H || what[i, j] == 10;
        bool Ring(int i, int j) => i == 0 || j == 0 || i == W - 1 || j == H - 1;
        /// <summary>The middle of a tile, in the room's own space.</summary>
        static Vector3 At(float i, float j) => new Vector3(i * T, 0, -j * T);

        string RoomOf(int i, int j)
        {
            if (r.rooms != null) foreach (var p in r.rooms) if (i >= p.x && i < p.x + p.w && j >= p.y && j < p.y + p.h) return p.kind;
            return kind == "temple" ? "chapel" : "main";
        }

        Spot Spot(int i, int j, string thing) => new Spot { kind = thing, room = RoomOf(i, j), house = kind, trade = r.house?.trade ?? (kind == "smithy" ? "smith" : ""), wealth = kind == "castle" || kind == "palace" ? 3 : wealth, seed = seed + i * 131 + j * 977, cloth = dyeB, cloth2 = dyeA, top = top };

        readonly List<Built> made = new List<Built>();
        Built Put(Shape s, string name) { var b = s.Set(kit, root.transform, name); made.Add(b); return b; }

        // ---- floor ----

        /// <summary>Window glass with the day behind it.</summary>
        Material Pane()
        {
            if (!kit.mats.TryGetValue("pane", out var m)) { kit.mats["pane"] = m = Kit.New("EdenKit"); m.SetVector("_Paint", new Vector4(0, 0, .45f, .44f)); }
            return m;
        }

        Material Earth()
        {
            if (kit.mats.TryGetValue("floor", out var m)) return m;
            m = Kit.New("EdenKit");
            m.SetVector("_Color", Kit.Lin("#d9b893")); m.SetVector("_Emis", Vector4.zero); m.SetVector("_Paint", new Vector4(1, 1, .5f, .44f));
            m.SetTexture("_Map", Kit.Pic("ground_earth")); m.SetTexture("_Nm", Kit.Pic("ground_earth_n"));
            return kit.mats["floor"] = m;
        }

        void Ground()
        {
            var s = new Shape();
            float x0 = .1f, x1 = (W - 1) * T - .1f, z1 = -.1f, z0 = -(H - 1) * T + .1f;
            Earth(); Pane();
            void Flat(float a, float b, float c, float d, float y) => s.Sheet(new Vector3(a, y, d), new Vector3(b, y, d), new Vector3(b, y, c), new Vector3(a, y, c), false);
            if (r.ground == "stone")
            {
                s.On("floor", "#6f665c").Slab(x0, -.7f, z0, x1, -.012f, z1);
                // flags, laid like bricks and no two the same colour
                const float A = .75f;
                int row = 0;
                for (float z = z1; z > z0; z -= A, row++)
                    for (float x = x0 - (row % 2) * A * .7f; x < x1; x += A * 1.4f)
                    {
                        float a = Mathf.Max(x, x0) + .008f, b = Mathf.Min(x + A * 1.4f, x1) - .008f;
                        if (b - a < .05f) continue;
                        float q = Land.Hash(seed + row * 57, (int)(x * 9));
                        s.On("plaster", kind == "temple" || kind == "palace" ? new[] { "#e6dccb", "#d9cdb9", "#efe7d8", "#d0c3b0" }[(int)(q * 4) % 4] : new[] { "#a9a59f", "#98948f", "#b5b0a8", "#a29a90" }[(int)(q * 4) % 4], .8f);
                        Flat(a, b, Mathf.Max(z - A, z0) + .008f, z - .008f, -.004f * q);
                    }
            }
            else if (r.ground == "earth")
            {
                s.On("floor", "#ffffff").Slab(x0, -.7f, z0, x1, 0, z1);
                for (int i = 0; i < W * H * 2; i++)
                {
                    // rushes and straw trodden into it
                    float a = Land.Hash(seed + i, 5) * x1, b = Land.Hash(seed + i, 6) * z0, c = Land.Hash(seed + i, 7) * 6.28f, l = .1f + .14f * Land.Hash(seed + i, 8);
                    if (Wall(Mathf.RoundToInt(a / T), Mathf.RoundToInt(-b / T))) continue;
                    s.Paint(new[] { "#c9a95c", "#b8944a", "#d6bd78" }[i % 3]).Bar(new Vector3(a, .006f, b), new Vector3(a + Mathf.Cos(c) * l, .008f, b + Mathf.Sin(c) * l), .005f, .003f, 3);
                }
            }
            else
            {
                s.On("floor", "#4a3a2e").Slab(x0, -.7f, z0, x1, -.02f, z1);
                const float B = .24f;
                int row = 0;
                string[] c = wealth >= 2 ? new[] { "#b8885e", "#ac7c54", "#c09468", "#b0825a" } : new[] { "#cfa87e", "#c09a72", "#d8b48c", "#b8916a" };
                for (float z = z1; z > z0; z -= B, row++)
                    for (float x = x0 - Land.Hash(seed, row) * 2.4f; x < x1;)
                    {
                        float l = 2.1f + Land.Hash(seed + row, (int)(x * 7)) * 1.8f, a = Mathf.Max(x, x0), b = Mathf.Min(x + l, x1) - .006f;
                        x += l;
                        if (b - a < .04f) continue;
                        s.On("planks", c[(int)(Land.Hash(row, (int)(x * 13) + seed) * 4) % 4], 1.389f);   // one board of the picture to each of these
                        // the grain runs along the board
                        float d = Mathf.Max(z - B, z0) + .004f, y = -.003f * Land.Hash(row * 7, (int)(x * 5));
                        s.Sheet(new Vector3(a, y, d), new Vector3(a, y, z - .004f), new Vector3(b, y, z - .004f), new Vector3(b, y, d), false);
                    }
            }
            if (ring != null)
            {
                var mid = new Vector2((x0 + x1) / 2, (z0 + z1) / 2);
                s.Cut(System.Array.ConvertAll(ring, p => p + (p - mid).normalized * .12f), true);
            }
            Rugs(s);
            Put(s, "floor");
        }

        void Rugs(Shape s)
        {
            if (r.rooms == null || wealth < 1 || Rough || r.ground == "earth") return;
            foreach (var p in r.rooms)
            {
                if (kind == "temple") { s.At(At(p.x + (p.w - 1) / 2f, p.y + (p.h - 1) / 2f), 90); Stuff.Rug(s, p.h * T - 1.2f, 1.3f, dyeB, dyeA); s.At(Vector3.zero); continue; }
                if (p.kind != "main" && p.kind != "hall" && p.kind != "bed" || kind == "inn" && p.kind == "hall" || kind == "barracks" || p.w < 3 || p.h < 3) continue;
                if (wealth == 1 && Land.Hash(seed, p.x + p.y * 3) < .4f) continue;
                bool along = p.w >= p.h;
                float a = (along ? p.w : p.h) * T, b = (along ? p.h : p.w) * T;
                s.At(At(p.x + (p.w - 1) / 2f, p.y + (p.h - 1) / 2f), along ? 0 : 90);
                bool flip = Land.Hash(seed + 3, p.x) < .5f;
                Stuff.Rug(s, Mathf.Clamp(a * .55f, 1.6f, 5), Mathf.Clamp(b * .5f, 1.2f, 2.6f), flip ? dyeA : dyeB, flip ? dyeB : dyeA);
                s.At(Vector3.zero);
            }
        }

        // ---- walls ----

        Shape Skin(Shape s) => kind == "temple" || kind == "palace" ? s.On("plaster", "#f3ead8", .7f) : Stony ? s.On("stone", kind == "smithy" ? "#b8aea4" : "#d9d4cc", 1.7f)
            : kind == "granary" || kind == "market" ? s.On("planks", "#c9a884", 1.2f) : s.On("plaster", style == "hovel" ? "#c9b08a" : wealth >= 2 ? "#f2e6cc" : "#e8d8b8", .8f);

        // is there something tall right before this wall?
        readonly HashSet<string> tall = new HashSet<string> { "hearth", "shelf", "cupboard", "wardrobe", "oven", "forge", "loom", "rack", "throne", "altar", "workbench", "barrel", "crates", "desk" };
        string ThingAt(int i, int j)
        {
            if (r.things != null) foreach (var t in r.things) if (t.x == i && t.y == j) return t.kind;
            return i >= 0 && j >= 0 && i < W && j < H && what[i, j] == 23 ? "stairs" : null;
        }

        /// <summary>The four outer walls. South 0, east 1, north 2, west 3, as the game counts them.</summary>
        void Outer()
        {
            for (int side = 0; side < 4; side++)
            {
                bool along = side % 2 == 0;
                int n = along ? W : H, line = side == 0 ? H - 1 : side == 1 ? W - 1 : 0;
                Shape s = new Shape(), l = new Shape();
                var turn = Quaternion.Euler(0, side == 0 ? 0 : side == 1 ? 270 : side == 2 ? 180 : 90, 0);
                // built facing +z from its own middle line, its left end first; k counts tiles along it as seen from within
                Vector3 Mid(int k) => along ? At(side == 0 ? k : n - 1 - k, line) : At(line, side == 3 ? k : n - 1 - k);
                (int i, int j) Cell(int k) { var p = Mid(k); return (Mathf.RoundToInt(p.x / T), Mathf.RoundToInt(-p.z / T)); }
                (int i, int j) Before(int k) { var c = Cell(k); return side == 0 ? (c.i, c.j - 1) : side == 1 ? (c.i - 1, c.j) : side == 2 ? (c.i, c.j + 1) : (c.i + 1, c.j); }
                for (int k = 0; k < n; k++)
                {
                    var c = Cell(k); var b = Before(k);
                    bool end = k == 0 || k == n - 1, door = what[c.i, c.j] == 11, inner = !end && Wall(b.i, b.j);
                    string thing = end ? null : ThingAt(b.i, b.j);
                    // the corner tiles lie behind the faces of the walls beside them
                    float x0 = k == 0 ? Face - .02f : -T / 2, x1 = k == n - 1 ? -Face + .02f : T / 2;
                    s.At(Mid(k), turn); l.At(Mid(k), turn);
                    const float a = .1f, f = Face;
                    float q = Land.Hash(seed + side * 71, k * 13 + 3);
                    bool window = !end && !door && !inner && !(thing != null && (tall.Contains(thing) || thing == "stairs")) && q < (kind == "temple" ? .7f : Rough ? .3f : .52f);
                    if (door)
                    {
                        var w = origin + Mid(k) + turn * new Vector3(0, .012f, .16f);
                        Door = new Hinge { id = -1, x = w.x, y = w.y, z = w.z, yaw = side == 0 ? 0 : side == 1 ? 270 : side == 2 ? 180 : 90, wide = 1.14f, high = 1.06f };
                        Skin(s).Slab(x0, 2.16f, a, x1, top, f).Slab(x0, -.3f, a, -.56f, 2.16f, f).Slab(.56f, -.3f, a, x1, 2.16f, f);
                        Skin(l).Slab(x0, -.3f, a, -.56f, .5f, f).Slab(.56f, -.3f, a, x1, .5f, f);
                        s.On("timber", "#a87a58", 1.4f).Box(-.6f, 0, .24f, .12f, 2.2f, .34f).Box(.6f, 0, .24f, .12f, 2.2f, .34f).Box(0, 2.14f, .24f, 1.36f, .16f, .36f);
                        s.On("stone", "#c9c2ba", 1.5f).Slab(-.56f, -.2f, 0, .56f, .012f, .42f);
                    }
                    else if (window)
                    {
                        float w = kind == "temple" ? .34f : .4f, y0 = kind == "temple" ? 1.5f : Upstairs ? .95f : 1.12f, y1 = kind == "temple" ? 4f : Rough ? 1.75f : 2.12f;
                        if (Rough) w = .3f;
                        Skin(s).Slab(x0, -.3f, a, x1, y0, f).Slab(x0, y1, a, x1, top, f).Slab(x0, y0, a, -w, y1, f).Slab(w, y0, a, x1, y1, f);
                        Skin(l).Slab(x0, -.3f, a, x1, .5f, f);
                        s.On("timber", "#a87a58", 1.6f).Box(-w, y0, .24f, .07f, y1 - y0, .3f).Box(w, y0, .24f, .07f, y1 - y0, .3f).Box(0, y1 - .02f, .24f, w * 2 + .16f, .08f, .3f).Box(0, y0 - .05f, .27f, w * 2 + .22f, .06f, .4f);
                        if (Upstairs || kind == "temple")
                        {
                            // leaded panes, with the day behind them: nothing of the street is seen from up here
                            string[] pane = kind == "temple" ? new[] { "#e8a03c", "#4f86c0", "#c0503c", "#6fa85a", "#f0dca0" } : new[] { "#cfe0e6", "#dce9ea", "#c2d6de" };
                            int nx = 3, ny = kind == "temple" ? 9 : 4;
                            for (int e = 0; e < nx; e++) for (int g = 0; g < ny; g++)
                                s.On("pane", pane[(int)(Land.Hash(seed + k * 7 + side, e == 2 ? g * 9 : e * 40 + g * 9) * pane.Length) % pane.Length]).Slab(-w + e * w * 2 / nx + .01f, y0 + g * (y1 - y0) / ny + .01f, .19f, -w + (e + 1) * w * 2 / nx - .01f, y0 + (g + 1) * (y1 - y0) / ny - .01f, .2f);
                            s.Paint("#3a3b40").Slab(-w, y0, .182f, w, y1, .188f);
                        }
                        else
                        {
                            s.On("timber", "#a87a58", 2).Box(0, y0, .2f, .04f, y1 - y0, .04f).Box(0, (y0 + y1) / 2, .2f, w * 2, .04f, .04f);
                            if (!Rough && wealth > 0) foreach (int e in new[] { -1, 1 }) s.Paint(q < .26f ? dyeB : dyeA).In(new Vector3(e * (w + .06f), 0, f + .05f), 0, h => h.Hang(0, y1 + .08f, 0, .26f, y1 - y0 + .2f, .03f, 2));
                            if (!Rough && wealth > 0) s.On("timber", "#8a5a3c", 2).Bar(new Vector3(-w - .24f, y1 + .1f, f + .05f), new Vector3(w + .24f, y1 + .1f, f + .05f), .014f);
                        }
                    }
                    else { Skin(s).Slab(x0, -.3f, a, x1, top, f); Skin(l).Slab(x0, -.3f, a, x1, .5f, f); }
                    Trim(s, x0, x1, f, k, n, window, door);
                    // what hangs there
                    if (!end && !door && !window && !inner && !(thing != null && (tall.Contains(thing) || thing == "stairs"))) Hung(s, Mid(k), turn, f, b.i, b.j, k);
                }
                s.At(Vector3.zero); l.At(Vector3.zero);
                var box = new Bounds(At(along ? (W - 1) / 2f : line, along ? line : (H - 1) / 2f) + Vector3.up * top / 2, new Vector3(along ? W * T : .6f, top, along ? .6f : H * T));
                var p = new Piece { high = Put(s, "wall"), low = Put(l, "wall cut down"), box = box, side = true, tall = true, inward = turn * Vector3.forward };
                p.low.root.SetActive(false);
                pieces.Add(p);
            }
        }

        // posts and rails on a plastered wall, a plinth and pilasters on a stone one
        void Trim(Shape s, float x0, float x1, float f, int k, int n, bool window, bool door)
        {
            if (Stony)
            {
                if (!door) s.On("stone", "#a8a29a", 1.6f).Box((x0 + x1) / 2, 0, f + .02f, x1 - x0, .22f, .09f, null, .02f);
                if ((kind == "temple" || Great) && k > 0 && k < n - 1 && k % 3 == 0 && !window && !door)
                    s.On("marble", "#ffffff").Box(T / 2, 0, f + .06f, .42f, .35f, .2f, null, .02f).Box(T / 2, .35f, f + .05f, .32f, top - .75f, .15f, null, .02f).Box(T / 2, top - .4f, f + .06f, .44f, .3f, .22f, null, .03f);
                return;
            }
            string c = style == "hovel" ? "#a89680" : wealth >= 2 ? "#a07052" : "#a87a58";
            s.On("timber", c, 1.4f);
            if (!door) s.Box((x0 + x1) / 2, 0, f + .012f, x1 - x0, .14f, .05f, null, .008f);
            s.Box((x0 + x1) / 2, top - .2f, f + .02f, x1 - x0, .2f, .07f, null, .008f);
            if (k % 2 == 1 && k < n - 1) s.Box(T / 2, .14f, f + .014f, .15f, top - .3f, .055f, null, .008f);
            if (wealth >= 2 && !door && kind != "granary" && kind != "market")
            {
                // panelling
                s.On("planks", "#b07c58", 1.6f).Box((x0 + x1) / 2, .14f, f + .008f, x1 - x0, .78f, .03f, null, .004f);
                s.On("timber", c, 1.6f).Box((x0 + x1) / 2, .92f, f + .02f, x1 - x0, .06f, .07f, null, .008f);
            }
        }

        // something on this stretch of wall, or a light, or nothing
        void Hung(Shape s, Vector3 at, Quaternion turn, float f, int i, int j, int k)
        {
            var q = Spot(i, j, "wall");
            float a = q.Any();
            s.At(at + turn * new Vector3(0, 0, f), turn);
            if (a < .24f && !Rough) { Stuff.Sconce(s, q, 1.75f); Kept(q, at + turn * new Vector3(0, 0, f), turn); }
            else if (a < (Rough || kind == "smithy" ? .42f : .74f)) Stuff.OnWall(s, q);
            s.At(at, turn);
        }

        /// <summary>The walls between rooms: runs along a row first, then down the columns.</summary>
        void Between()
        {
            var had = new bool[W, H];
            bool In(int i, int j) => i > 0 && j > 0 && i < W - 1 && j < H - 1;
            bool Is(int i, int j) => In(i, j) && what[i, j] == 10;
            // a gap one tile wide between two walls is a doorway
            bool Way(int i, int j, bool row) => In(i, j) && what[i, j] == 0 && (row ? Wall(i - 1, j) && Wall(i + 1, j) && !Wall(i, j - 1) && !Wall(i, j + 1) && (Is(i - 1, j) || Is(i + 1, j)) : Wall(i, j - 1) && Wall(i, j + 1) && !Wall(i - 1, j) && !Wall(i + 1, j) && (Is(i, j - 1) || Is(i, j + 1)));
            void Run(int i, int j, bool row)
            {
                int n = 0;
                while (row ? Is(i + n, j) || Way(i + n, j, true) : (Is(i, j + n) && (n == 0 || !had[i, j + n])) || Way(i, j + n, false)) { if (row) had[i + n, j] = true; else had[i, j + n] = true; n++; }
                Shape s = new Shape(), l = new Shape();
                var turn = Quaternion.Euler(0, row ? 0 : 90, 0);
                for (int k = 0; k < n; k++)
                {
                    int x = row ? i + k : i, y = row ? j : j + k;
                    bool gap = what[x, y] == 0;
                    // out to the outer wall's face, or into the middle of the wall it meets
                    float a = -T / 2, b = T / 2;
                    if (k == 0) a = Ring(row ? x - 1 : x, row ? y : y - 1) ? -T + .2f : Wall(row ? x - 1 : x, row ? y : y - 1) ? -T : -Half;
                    if (k == n - 1) b = Ring(row ? x + 1 : x, row ? y : y + 1) ? T - .2f : Wall(row ? x + 1 : x, row ? y : y + 1) ? T : Half;
                    if (gap) { a = Mathf.Min(a, -T / 2); b = Mathf.Max(b, T / 2); }
                    s.At(At(x, y), turn); l.At(At(x, y), turn);
                    if (gap)
                    {
                        Skin(s).Slab(a, 2.12f, -Half, b, top, Half).Slab(a, -.3f, -Half, -.6f, 2.12f, Half).Slab(.6f, -.3f, -Half, b, 2.12f, Half);
                        Skin(l).Slab(a, -.3f, -Half, -.6f, .5f, Half).Slab(.6f, -.3f, -Half, b, .5f, Half);
                        s.On("timber", wealth >= 2 ? "#a07052" : "#a87a58", 1.4f).Box(-.6f, 0, 0, .1f, 2.14f, Half * 2 + .06f).Box(.6f, 0, 0, .1f, 2.14f, Half * 2 + .06f).Box(0, 2.08f, 0, 1.34f, .14f, Half * 2 + .08f);
                        continue;
                    }
                    Skin(s).Slab(a, -.3f, -Half, b, top, Half); Skin(l).Slab(a, -.3f, -Half, b, .5f, Half);
                    foreach (int e in new[] { 0, 1 })
                    {
                        // each face as it is seen from its own room
                        int fx = x + (row ? 0 : e == 0 ? 1 : -1), fy = y + (row ? e == 0 ? -1 : 1 : 0);
                        if (Wall(fx, fy)) continue;
                        // facing north is +z here for a row, and west to east for a column
                        var t = Quaternion.Euler(0, row ? e * 180 : e == 0 ? 90 : 270, 0);
                        s.At(At(x, y), t);
                        bool flip = row ? e == 1 : e == 0;
                        Trim(s, flip ? -b : a, flip ? -a : b, Half, 0, 9, false, false);
                        string thing = ThingAt(fx, fy);
                        if (!(thing != null && (tall.Contains(thing) || thing == "stairs"))) Hung(s, At(x, y), t, Half, fx, fy, k);
                    }
                }
                s.At(Vector3.zero); l.At(Vector3.zero);
                if (ring != null) { s.Cut(ring, true); l.Cut(ring, true); }
                var mid = At(row ? i + (n - 1) / 2f : i, row ? j : j + (n - 1) / 2f) + Vector3.up * top / 2;
                var p = new Piece { high = Put(s, "wall between"), low = Put(l, "wall between, cut down"), box = new Bounds(mid, new Vector3(row ? n * T : .7f, top, row ? .7f : n * T)), tall = true };
                p.low.root.SetActive(false);
                pieces.Add(p);
            }
            for (int j = 1; j < H - 1; j++) for (int i = 1; i < W - 1; i++) if (!had[i, j] && (Is(i, j) || Way(i, j, true)) && (Is(i + 1, j) || Way(i + 1, j, true)) || !had[i, j] && Is(i, j) && Ring(i - 1, j) && Way(i, j, true)) Run(i, j, true);
            for (int i = 1; i < W - 1; i++) for (int j = 1; j < H - 1; j++) if (!had[i, j] && (Is(i, j) || Way(i, j, false))) Run(i, j, false);
        }

        // ---- furniture ----

        static readonly int[] DX = { 0, 1, 0, -1 }, DY = { 1, 0, -1, 0 };

        void Things()
        {
            var all = new List<RoomThing>(r.things ?? new List<RoomThing>());
            if (r.things == null)
                for (int j = 0; j < H; j++) for (int i = 0; i < W; i++)
                {
                    // an older server says only what each looks most like
                    string n = what[i, j] switch { 13 => "bed", 14 => "table", 15 => "hearth", 16 => "chest", 17 => "shelf", 18 => "anvil", 19 => "altar", 20 => "barrel", 21 => "counter", 22 => "bench", 24 => "shelf", 25 => "shelf", _ => null };
                    if (n != null) all.Add(new RoomThing { kind = n, x = i, y = j });
                }
            for (int j = 0; j < H; j++) for (int i = 0; i < W; i++) if (what[i, j] == 23) all.Add(new RoomThing { kind = "stairs", x = i, y = j });
            string At_(int i, int j) { foreach (var t in all) if (t.x == i && t.y == j) return t.kind; return null; }
            RoomThing altar = all.Find(t => t.kind == "altar");
            foreach (var t in all)
            {
                var q = Spot(t.x, t.y, t.kind);
                // its back to a wall: the one it has most beside it, north before the others
                int back = -1;
                foreach (int s in new[] { 2, 3, 1, 0 }) if (back < 0 && Wall(t.x + DX[s], t.y + DY[s])) back = s;
                // a row of one kind stands along its wall
                if (back >= 0) foreach (int s in new[] { 2, 3, 1, 0 })
                    if (Wall(t.x + DX[s], t.y + DY[s]) && (At_(t.x + DY[s], t.y + DX[s]) == t.kind || At_(t.x - DY[s], t.y - DX[s]) == t.kind)) { back = s; break; }
                int look = back >= 0 ? (back + 2) % 4 : 0;
                bool free = t.kind == "table" || t.kind == "pew" || t.kind == "counter" || t.kind == "anvil" || t.kind == "cell";
                if (free)
                {
                    bool ew = At_(t.x + 1, t.y) == t.kind || At_(t.x - 1, t.y) == t.kind, ns = !ew && (At_(t.x, t.y + 1) == t.kind || At_(t.x, t.y - 1) == t.kind);
                    if (t.kind == "table") { q.wall = back >= 0 && !ew && !ns; if (!q.wall) look = ns ? 1 : 0; }
                    else if (t.kind == "pew") { look = altar == null ? 0 : Mathf.Abs(altar.y - t.y) >= Mathf.Abs(altar.x - t.x) || ew ? altar.y <= t.y ? 0 : 2 : altar.x <= t.x ? 1 : 3; q.wall = false; }
                    else if (t.kind == "counter") { q.wall = back >= 0; if (ns) { if (look % 2 == 0) look = 1; } }
                    else if (back >= 0 && t.kind == "anvil") q.wall = false;
                }
                else q.wall = back >= 0;
                // the tiles to its left and right as it looks out
                int lx = -DY[look], ly = DX[look];
                q.right = At_(t.x + lx, t.y + ly) == t.kind;
                q.left = At_(t.x - lx, t.y - ly) == t.kind;
                var s2 = new Shape();
                var turn = Quaternion.Euler(0, look == 0 ? 180 : look == 1 ? 90 : look == 2 ? 0 : 270, 0);
                var at = At(t.x, t.y);
                // a wall between rooms is thinner than its tile, so what leans on it stands a little further back
                if (q.wall && back >= 0 && !Ring(t.x + DX[back], t.y + DY[back])) at -= turn * Vector3.forward * .14f;
                if (ring != null && back >= 0 && t.kind != "stairs")
                {
                    // its back to the bend of the wall: straight out for most, towards the corner for one that stands in it
                    int side = -1;
                    foreach (int s in new[] { 0, 1, 2, 3 }) if (s % 2 != back % 2 && Wall(t.x + DX[s], t.y + DY[s])) side = s;
                    var way = new Vector2(DX[back] + (side >= 0 ? DX[side] : 0), -DY[back] - (side >= 0 ? DY[side] : 0)).normalized;
                    var from = new Vector2(at.x, at.z);
                    var inn = Inward(from, way);
                    var foot = from + way * Out(from, way) + inn * (q.wall ? 1.1f : .95f);
                    if (t.kind == "bed" || t.kind == "straw")
                    {
                        // beds lie along the wall, clear of the door
                        var along = new Vector2(-inn.y, inn.x);
                        if (Vector2.Dot(along, foot - (ring[0] + ring[ring.Length - 1]) / 2) < 0) along = -along;
                        foot += along * .3f - inn * .45f;
                        inn = -along;
                    }
                    at = new Vector3(foot.x, 0, foot.y);
                    turn = Quaternion.Euler(0, Mathf.Atan2(inn.x, inn.y) * Mathf.Rad2Deg, 0);
                }
                s2.At(at, turn);
                if (t.kind == "stairs") Stuff.Stairs(s2, q, Upstairs, top);
                else if (!Stuff.Make(s2, q)) continue;
                Kept(q, at, turn);
                bool up = tall.Contains(t.kind) || t.kind == "stairs" || t.kind == "candles" || t.kind == "bed" && wealth == 3;
                var b = Put(s2, t.kind);
                pieces.Add(new Piece { high = b, box = new Bounds(at + Vector3.up * .9f, new Vector3(1.3f, 1.8f, 1.3f)), tall = up });
            }
        }

        // the flames of a piece, put into the room's own space
        readonly List<(Vector3 at, float size)> lit = new List<(Vector3, float)>();
        void Kept(Spot q, Vector3 at, Quaternion turn)
        {
            foreach (var f in q.fires)
            {
                var p = at + turn * f.at;
                if (f.size > 0) lit.Add((p, f.size));
                if (f.light > 0) { var w = origin + p + turn * new Vector3(0, f.size > .15f ? .55f : .12f, f.size > .15f ? .45f : .1f); fires.Add(new Vector4(w.x, w.y, w.z, f.light)); }
            }
            q.fires.Clear();
        }

        void Flames()
        {
            var small = new Shape();
            void Flame(Shape s, float x, float z, float k, float tall) => s.Turned(x, 0, z, 7, .02f * k, 0, .26f * k, .25f * k, .22f * k, .5f * k, .1f * k, .85f * k * tall, .005f * k, 1.25f * k * tall);
            foreach (var f in lit)
            {
                if (f.size < .09f) { small.At(f.at).Glow("#ffd27a"); Flame(small, 0, 0, f.size, 1.2f); continue; }
                foreach (int e in new[] { 0, 1, 2 })
                {
                    var s = new Shape();
                    float a = e * 2.1f + .4f, d = f.size * .42f;
                    s.Glow("#ff7a20"); Flame(s, 0, 0, f.size * (e == 0 ? 1 : .72f), 1.2f);
                    s.Glow("#ffd060"); Flame(s, .004f, f.size * .12f, f.size * (e == 0 ? .62f : .44f), 1.1f);
                    var b = Put(s, "flame");
                    foreach (var p in b.parts) p.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
                    b.root.transform.localPosition = f.at + new Vector3(Mathf.Cos(a) * d, 0, Mathf.Sin(a) * d * .5f);
                    flames.Add((b.root.transform, e * 1.7f + f.at.x));
                }
            }
            if (!small.Empty) foreach (var p in Put(small, "candle flames").parts) p.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
        }

        // ---- overhead ----

        void Overhead()
        {
            var s = new Shape();
            float x0 = 0, x1 = (W - 1) * T, z0 = -(H - 1) * T, z1 = 0;
            if (style == "hovel") s.On("thatch", "#c9b07a", 1.2f); else s.On("planks", Great || kind == "temple" ? "#8a5f42" : wealth >= 2 ? "#a87850" : "#b8926c", 1);
            s.Slab(x0, top, z0, x1, top + .12f, z1);
            string c = style == "hovel" ? "#a08c74" : wealth >= 2 || Great ? "#96684a" : "#a07452";
            bool across = W >= H;   // beams run the short way
            int n = across ? W : H;
            float big = Great || kind == "temple" ? .3f : .2f;
            for (int k = 1; k < n - 1; k++)
            {
                if ((Great || kind == "temple") && k % 2 == 0) continue;
                s.On("timber", c, 1.3f);
                if (across) s.Box(k * T, top - big, (z0 + z1) / 2, big * .85f, big, z1 - z0 - .5f, null, .02f); else s.Box((x0 + x1) / 2, top - big, -k * T, x1 - x0 - .5f, big, big * .85f, null, .02f);
            }
            if (across) s.Box((x0 + x1) / 2, top - big * 2, (z0 + z1) / 2, x1 - x0 - .5f, big, big, null, .02f); else s.Box((x0 + x1) / 2, top - big * 2, (z0 + z1) / 2, big, big, z1 - z0 - .5f, null, .02f);
            if (r.rooms != null) foreach (var p in r.rooms)
            {
                var q = Spot(p.x, p.y, "beam");
                var mid = At(p.x + (p.w - 1) / 2f, p.y + (p.h - 1) / 2f);
                bool hall = p.kind == "hall" || p.kind == "chapel";
                if (hall && p.w * p.h >= 12 && top > 3)
                {
                    bool along = p.w >= p.h;
                    int m = Mathf.Clamp((along ? p.w : p.h) / 5, 1, 3);
                    for (int e = 0; e < m; e++)
                    {
                        var at = mid + (along ? Vector3.right : Vector3.forward) * ((e - (m - 1) / 2f) * 4.5f * T * .8f);
                        s.At(at);
                        Stuff.Wheel(s, q, top - (top > 4 ? 1.3f : .95f), top, top > 4 ? .75f : .5f);
                        Kept(q, at, Quaternion.identity);
                    }
                }
                else if ((p.kind == "main" || p.kind == "work" || p.kind == "store") && !Great && q.Any() < .75f)
                {
                    // herbs, onions and hams from the beams
                    s.At(mid + new Vector3(0, 0, across ? .3f : 0), across ? 90 : 0);
                    Stuff.Herbs(s, q, 0, top - big, 0);
                    s.On("rope", "#ffffff", 2).Bar(new Vector3(-.6f, top - big, 0), new Vector3(.6f, top - big, 0), .012f);
                }
                s.At(Vector3.zero);
            }
            roof = Put(s, "ceiling");
        }

        public bool Holds(float x, float z) => x > walls.x - .5f && x < walls.z + .5f && z > walls.y - .5f && z < walls.w + .5f;

        // ---- every frame ----

        /// <summary>How far past the wall the camera may step back, and how far off it was from the wall the last time it was asked.</summary>
        public const float Back = 1;
        public float Clear { get; private set; }

        /// <summary>How far back the camera may go and still be in the room. With a wall close behind the player it steps out through it, and the wall is cut away.</summary>
        public float Reach(Vector3 target, Vector3 back, float want)
        {
            float far = want;
            void Side(float at, float d, float lo, float hi) { if (d > 1e-4f) far = Mathf.Min(far, (hi - at) / d); else if (d < -1e-4f) far = Mathf.Min(far, (lo - at) / d); }
            float flat = Mathf.Sqrt(back.x * back.x + back.z * back.z);
            if (ring == null) { Side(target.x, back.x, walls.x + .25f, walls.z - .25f); Side(target.z, back.z, walls.y + .25f, walls.w - .25f); }
            else if (flat > 1e-3f) far = Mathf.Min(far, Mathf.Max(0, Out(new Vector2(target.x - origin.x, target.z - origin.z), new Vector2(back.x, back.z) / flat) - .25f) / flat);
            Clear = far;
            if (far < 3) far = Mathf.Min(want, far + .25f + Back);
            Side(target.y, back.y, origin.y + .2f, Ceiling - .55f);
            return Mathf.Max(.7f, far);
        }

        /// <summary>Lift away what is before the camera; keep the fires going. open: the roof is off.</summary>
        public void Tick(Vector3 eye, Vector3 target, bool open, float night)
        {
            Pane().SetVector("_Color", Vector4.one * Mathf.Lerp(3.2f, .35f, night));
            Pane().SetVector("_Emis", new Vector4(.12f, .13f, .14f, 0) * (1 - night));
            Vector3 e = eye - origin, t = target - origin, d = t - e;
            float l = d.magnitude;
            roof.Show(!open);
            foreach (var p in pieces)
            {
                bool hide;
                if (p.side) hide = Vector3.Dot(e - p.box.center, p.inward) < .3f;
                else if (!p.tall) hide = false;
                else
                {
                    var b = p.box;
                    b.Expand(new Vector3(-.2f, 0, -.2f));
                    hide = Near(b, e, .35f) || Crosses(b, e, d / Mathf.Max(l, .01f), l - .75f);
                }
                p.high.Show(!hide);
                if (p.low != null && p.low.root.activeSelf != hide) p.low.root.SetActive(hide);
            }
            foreach (var f in flames)
            {
                float s = Time.time * 6 + f.seed * 3;
                f.at.localScale = new Vector3(1 + .08f * Mathf.Sin(s * 1.3f), 1 + .16f * Mathf.Sin(s) + .1f * Mathf.Sin(s * 2.3f), 1);
            }
            fires.Sort((p, q) => Weight(q, target).CompareTo(Weight(p, target)));
            Shader.SetGlobalVector("_EdenRoom", new Vector4(walls.x - .2f, walls.y - .2f, walls.z + .2f, walls.w + .2f));
            Shader.SetGlobalVector("_EdenRoomIn", new Vector4(origin.y - .3f, Ceiling + .05f, open ? .95f : .8f));
        }
        public List<Vector4> Fires => fires;
        static float Weight(Vector4 f, Vector3 at) => f.w / (2 + (new Vector3(f.x, f.y, f.z) - at).sqrMagnitude);

        static bool Near(Bounds b, Vector3 p, float r) => p.x > b.min.x - r && p.x < b.max.x + r && p.z > b.min.z - r && p.z < b.max.z + r && p.y < b.max.y + r;
        static bool Crosses(Bounds b, Vector3 from, Vector3 dir, float len)
        {
            float a = 0, z = len;
            for (int k = 0; k < 3; k++)
            {
                if (Mathf.Abs(dir[k]) < 1e-5f) { if (from[k] < b.min[k] || from[k] > b.max[k]) return false; continue; }
                float p = (b.min[k] - from[k]) / dir[k], q = (b.max[k] - from[k]) / dir[k];
                a = Mathf.Max(a, Mathf.Min(p, q)); z = Mathf.Min(z, Mathf.Max(p, q));
            }
            return a <= z;
        }

        public void Destroy()
        {
            Shader.SetGlobalVector("_EdenRoomIn", Vector4.zero);
            foreach (var b in made) b.Destroy();
            Object.Destroy(root);
        }
    }
}
