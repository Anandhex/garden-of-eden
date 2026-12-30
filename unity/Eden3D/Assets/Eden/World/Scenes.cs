// What the world's systems lay out in a place: feasts and fairs, sieges, building sites, courts, herds, boats, burning houses. Each scene has its own ground,
// which the server keeps free (frame.stage), and says what is going on there in the place's description (map.locale) and marks. This sets the stage only:
// nobody is drawn here. The people at a scene are the place's own, who come and stand in it because the server sends them; and the beasts are ones it keeps.
// The same scenes as the 2.5D view's (client adapter/web/iso), one method for each of its modules, with the same places in tiles, so people stand right in both.
// This file: when they are drawn again, where things go, and the props they share. ScenesFeast, ScenesTown and ScenesFields: the scenes.
using System;
using System.Collections.Generic;
using System.Linq;
using GardenOfEden.Net;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.Rendering;
using Object = UnityEngine.Object;

namespace GardenOfEden.World
{
    public partial class Scenes
    {
        const float T = Land.Tile;
        readonly Kit kit;
        readonly Land land;
        readonly Layout layout;
        readonly Transform root;
        readonly Func<string, CreaturePlan> stable;
        Mirror Here => land.mirror;

        readonly List<Built> built = new List<Built>();
        readonly List<Put> puts = new List<Put>();
        readonly List<float[]> solid = new List<float[]>(), lamps = new List<float[]>(), bare = new List<float[]>();
        readonly List<Vector4> fires = new List<Vector4>(), smokes = new List<Vector4>();
        string key = "";
        /// <summary>The room the player is in, seen from above: nothing of a scene is in it.</summary>
        Vector2[] hole;

        public Scenes(Kit kit, Land land, Layout layout, Transform root, Func<string, CreaturePlan> stable)
        {
            this.kit = kit; this.land = land; this.layout = layout; this.root = root; this.stable = stable;
            Prims();
        }

        // ---- when ----

        /// <summary>What the place says of itself, whole.</summary>
        JObject L = new JObject();
        Dictionary<int, PlanBuilding> byId = new Dictionary<int, PlanBuilding>();
        readonly Dictionary<int, Hinge> doorOf = new Dictionary<int, Hinge>();
        bool night, alight, winter;

        static bool On(JToken t, string path) { var v = t?.SelectToken(path); return v != null && v.Type != JTokenType.Null && (v.Type != JTokenType.Boolean || (bool)v); }
        static float Num(JToken t, string path, float or = 0) { var v = t?.SelectToken(path); return v == null || v.Type != JTokenType.Integer && v.Type != JTokenType.Float ? or : (float)v; }
        static string Str(JToken t, string path) => (string)t?.SelectToken(path);
        static IEnumerable<JToken> Each(JToken t, string path) => t?.SelectToken(path) as JArray ?? Enumerable.Empty<JToken>();
        static int Up(float x) => Mathf.CeilToInt(x - 1e-4f);

        string Said()
        {
            var m = Here;
            var a = m.ambience;
            if (m.stage == null || m.plan.Count == 0) return "";
            float lie = 0;
            // the land comes in a piece at a time, and what stands on it with it
            foreach (var s in m.stage.spots.Values) if (m.PatchAt(s.x + (s.w >> 1), s.y + (s.h >> 1)) != null) { float x = (s.x + s.w / 2f - land.ox) * T, z = -(s.y + s.h / 2f - land.oy) * T; lie += land.Bare(x, z) * (1 + s.x % 7); }
            return JsonOf(m.map?.locale?.more) + "|" + string.Join(";", m.marks.Select(k => k.id + k.kind + k.x + "," + k.y + k.colour)) + "|" + (a.light < .3) + (a.fires != false) + (a.season == "winter" || a.snow == true) + "|" + m.plan.Count + "|" + lie.ToString("0.0") + (m.map?.room is Room r ? r.x0 + "," + r.y0 + "," + r.x1 + "," + r.y1 : "");
        }
        static string JsonOf(object o) => o == null ? "" : Newtonsoft.Json.JsonConvert.SerializeObject(o);

        IDictionary<string, JToken> told;
        List<Mark> marks;
        Ambience sky;
        /// <summary>Has the server said anything new of what goes on here? Then everything is set out again.</summary>
        public bool News()
        {
            var m = Here;
            var more = m.map?.locale?.more;
            bool same = ReferenceEquals(more, told) && ReferenceEquals(m.marks, marks) && ReferenceEquals(m.ambience, sky);
            told = more; marks = m.marks; sky = m.ambience;
            return !same && Said() != key;
        }

        /// <summary>Lay the scenes out, if anything about them has changed, and add what stands in the way and what gives light to the street's own.</summary>
        public void Set(List<Put> all, Vector2[] room)
        {
            string now = Said();
            if (now != key)
            {
                key = now; hole = room; Draw();
                if (hole != null)
                {
                    bool In(float x, float z) => Carve.Holds(hole, x, z);
                    fires.RemoveAll(f => In(f.x, f.z)); smokes.RemoveAll(f => In(f.x, f.z)); lamps.RemoveAll(f => In(f[0], f[2])); solid.RemoveAll(f => In(f[0], f[1]));
                }
            }
            all.AddRange(puts);
            layout.solid.AddRange(solid);
            layout.lamps.AddRange(lamps);
            land.bare.AddRange(bare);
        }

        public void Destroy() { Clear(); foreach (var b in beasts.Values) b.c.Destroy(); beasts.Clear(); }
        void Clear()
        {
            foreach (var b in built) b.Destroy();
            built.Clear(); tops.Clear(); puts.Clear(); solid.Clear(); lamps.Clear(); bare.Clear(); fires.Clear(); smokes.Clear(); afloat.Clear(); sails = mill = null;
        }

        void Draw()
        {
            Clear();
            wanted.Clear();
            if (key != "")
            {
                var m = Here;
                L = m.map?.locale?.more == null ? new JObject() : JObject.FromObject(m.map.locale.more);
                byId = m.plan.GroupBy(b => b.id).ToDictionary(g => g.Key, g => g.First());
                doorOf.Clear();
                foreach (var h in layout.doors) doorOf[h.id] = h;
                night = m.ambience.light < .3;
                alight = m.ambience.fires != false;
                winter = m.ambience.season == "winter" || m.ambience.snow == true;
                Raised(); Life(); Statecraft();
                Works(); Trade(); Learning(); Commons(); Justice(); Devotion(); Lifecourse(); Mind(); Estates(); Tables();
                Husbandry(); Needs(); Defences();
                foreach (var k in m.marks) Marked(k);
            }
            foreach (var id in beasts.Keys.Where(k => !wanted.Contains(k)).ToList()) { beasts[id].c.Destroy(); beasts.Remove(id); }
        }

        // ---- where ----

        /// <summary>A scene's ground: its middle, and its size, in tiles from the corner the land is counted from.</summary>
        struct G { public float x, y; public int w, h; }
        Shape s;
        Vector3 o;
        /// <summary>By a door, x runs along the wall (east, for a door to the south) and y out from it into the street.</summary>
        bool atDoor;
        Quaternion wall = Quaternion.identity;
        float? level;
        float MX(float x) => x * T;
        float MZ(float y) => -y * T;

        void Begin(float x, float y) { s = new Shape(); o = new Vector3(MX(x), land.Height(MX(x), MZ(y)), MZ(y)); }
        void End(string name)
        {
            if (hole != null) s.Cut(Carve.Moved(hole, -o.x, -o.z), false);
            if (!s.Empty) { var b = s.Set(kit, root, name); b.root.transform.localPosition = o; built.Add(b); }
            s = null;
        }

        /// <summary>Lay something out on a scene's ground, if this place has one for it.</summary>
        void At(string spot, Action<G> make)
        {
            var all = Here.stage?.spots;
            // ground that has not come in yet has no height: its scene waits for it
            if (all == null || !all.TryGetValue(spot, out var q) || Here.PatchAt(q.x + (q.w >> 1), q.y + (q.h >> 1)) == null) return;
            var g = new G { x = q.x - land.ox + (q.w >> 1) + .5f, y = q.y - land.oy + (q.h >> 1) + .5f, w = q.w, h = q.h };
            Begin(g.x, g.y);
            make(g);
            End(spot);
        }

        /// <summary>Hang or stand something at a building's door.</summary>
        void Door(int id, Action make)
        {
            if (!doorOf.TryGetValue(id, out var h)) return;
            wall = Quaternion.Euler(0, h.yaw + 180, 0);
            var foot = new Vector3(h.x, 0, h.z) - wall * Vector3.forward * .8f;
            s = new Shape();
            o = new Vector3(h.x, land.Height(foot.x, foot.z), h.z);
            atDoor = true;
            make();
            atDoor = false;
            End("door");
        }
        /// <summary>The first building of one of these kinds.</summary>
        void Door(string[] kinds, Action make) { foreach (var k in kinds) { var b = Here.plan.FirstOrDefault(p => p.kind == k); if (b != null) { Door(b.id, make); return; } } }
        static readonly string[] Halls = { "hall", "manor", "keep", "palace" };
        /// <summary>By a building: its corner and size, in the tiles scenes are counted in.</summary>
        void By(int id, Action<float, float, float, float> make)
        {
            if (!byId.TryGetValue(id, out var b)) return;
            float x = (float)b.x - land.ox, y = (float)b.y - land.oy;
            Begin(x + (float)b.w / 2, y + (float)b.h / 2);
            make(x, y, (float)b.w, (float)b.h);
            End(b.kind);
        }

        Vector3 P(float x, float y, float up)
        {
            if (atDoor) return wall * new Vector3(x * T, up * T, -y * T);
            float X = MX(x), Z = MZ(y);
            return new Vector3(X, (level ?? land.Height(X, Z)) + up * T, Z) - o;
        }
        /// <summary>One thing made of many pieces stands level, on the ground at its middle.</summary>
        void Level(float x, float y, Action make)
        {
            if (atDoor || level != null) { make(); return; }
            level = land.Height(MX(x), MZ(y));
            make();
            level = null;
        }
        Quaternion Turn(float turn, float rx, float rz)
        {
            var q = Quaternion.AngleAxis(-rx * Mathf.Rad2Deg, Vector3.right) * Quaternion.AngleAxis(-turn * Mathf.Rad2Deg, Vector3.up) * Quaternion.AngleAxis(rz * Mathf.Rad2Deg, Vector3.forward);
            return atDoor ? wall * q : q;
        }
        /// <summary>Something here is walked round: how wide, in tiles.</summary>
        void Round(float x, float y, float r) { if (!atDoor) solid.Add(new[] { MX(x), MZ(y), r * T }); }
        /// <summary>No grass here.</summary>
        void Trodden(float x, float y, float w, float h) { if (!atDoor) bare.Add(new[] { MX(x), MZ(y), w * T / 2, h * T / 2 }); }

        // ---- what things are made of ----

        const int Wood = 0x7a5a3a, DarkWood = 0x4e3a28, PaleWood = 0xa9824f, RawWood = 0xc9a878, Stone = 0x9a948a, DarkStone = 0x6e6a62, PaleStone = 0xc2bcb0, Plaster = 0xd8ccb0, RoofTile = 0x7a3b2a,
            Thatch = 0xb08c48, Iron = 0x4a4a52, Gold = 0xd8b040, Sacking = 0xb89a6a, Canvas = 0xd2bf96, Hay = 0xc8a850, Paper = 0xeee4c8, Soot = 0x1e1a18, Leaf = 0x4a7a36, Earth = 0x6a5238, Water = 0x3f7294,
            Linen = 0xeeeadc, Black = 0x18181c, Bone = 0xe8e0cc, Dark = 0x14100c, Glass = 0x2a3440, DoorWood = 0x3a2a1c;
        static readonly int[] Houses = { 0xb8202a, 0x1a3a8a, 0x1a6a2a, 0xc8a020, 0x7a2a8a, 0x2a7a7a };
        static int House(float i) => Houses[(((int)i % 6) + 6) % 6];
        /// <summary>A colour as this light wants it: the 2.5D view's own are stronger than dye and earth are here.</summary>
        static string Hex(int c)
        {
            float r = c >> 16 & 255, g = c >> 8 & 255, b = c & 255, l = r * .3f + g * .6f + b * .1f;
            int M(float v) => Mathf.Clamp(Mathf.RoundToInt((v + (l - v) * .2f) * .94f + 12), 0, 255);
            return "#" + (M(r) << 16 | M(g) << 8 | M(b)).ToString("x6");
        }

        Shape Of(int c)
        {
            switch (c)
            {
                case Wood: return s.On("timber", "#98a0a8", .8f);
                case DarkWood: return s.On("timber", "#7c6a5a", .8f);
                case PaleWood: return s.On("planks", "#b4c0cc", .9f);
                case RawWood: return s.On("planks", "#dce2e6", .9f);
                case Stone: return s.On("stone", "#cfc8bc", 1.5f);
                case DarkStone: return s.On("stone", "#9c968c", 1.5f);
                case PaleStone: return s.On("marble", "#d8d0c0", .8f);
                case Plaster: return s.On("plaster", "#fff8e8");
                case Glass: return s.On("glass", "#a8b4c0");
                case RoofTile: return s.On("tile", "#d8b8ac");
                case Thatch: case Hay: return s.On("thatch");
                case DoorWood: return s.On("planks", "#7c6654", .8f);
                case Iron: return s.On("iron", "#b8b8c0");
                default: return s.Paint(Hex(c));
            }
        }

        // ---- shapes, in tiles: `up` is how high over the ground they start ----

        void Box(float x, float y, float w, float h, float d, int c, float up = 0, float turn = 0, float rx = 0, float rz = 0) =>
            Of(c).At(P(x, y, up + h / 2), Turn(turn, rx, rz)).Box(0, -h * T / 2, 0, w * T, h * T, d * T);
        static int Shade(int c, float k) => (int)((c >> 16 & 255) * k) << 16 | (int)((c >> 8 & 255) * k) << 8 | (int)((c & 255) * k);
        void Lit(float x, float y, float w, float h, float d, int c, float up = 0) => s.Glow(Hex(c)).At(P(x, y, up), Turn(0, 0, 0)).Box(0, 0, 0, w * T, h * T, d * T);
        void Cyl(float x, float y, float r, float h, int c, float up = 0, float top = -1, int sides = 12, float rx = 0, float rz = 0, float turn = 0) =>
            Of(c).At(P(x, y, up + h / 2), Turn(turn, rx, rz)).Cyl(0, -h * T / 2, 0, r * T, h * T, top < 0 ? r * T : top * T, sides);
        /// <summary>A roll lying along the ground: `turn` 0 is east to west.</summary>
        void Roll(float x, float y, float r, float l, int c, float up, float turn = 0) => Cyl(x, y, r, l, c, up - l / 2, -1, 10, 0, Mathf.PI / 2, turn);
        void Cone(float x, float y, float r, float h, int c, float up = 0, int sides = 10, float rx = 0, float rz = 0) => Cyl(x, y, r, h, c, up, 0, sides, rx, rz);
        void Ball(float x, float y, float r, int c, float up) => Of(c).At(P(x, y, up), Turn(0, 0, 0)).Ball(0, 0, 0, r * T);
        void Heap(float x, float y, float rx, float ry, float rz, int c, float up = 0, float turn = 0) => Of(c).At(P(x, y, up), Turn(turn, 0, 0)).Ball(0, 0, 0, rx * T, ry * T, rz * T, 0, 1, 12);
        void Shine(float x, float y, float r, int c, float up) => s.Glow(Hex(c)).At(P(x, y, up), Turn(0, 0, 0)).Ball(0, 0, 0, r * T);
        void Rock(float x, float y, float r, int c, float up) => s.On("rock", Hex(c)).At(P(x, y, up), Turn(0, 0, 0)).Rock(0, 0, 0, r * T, (int)(x * 31 + y * 17));
        void Rod(float x0, float y0, float up0, float x1, float y1, float up1, float r, int c) => Of(c).At(Vector3.zero, Quaternion.identity).Bar(P(x0, y0, up0), P(x1, y1, up1), r * T);
        void Post(float x, float y, float h, int c = DarkWood, float r = .06f) => Box(x, y, r * 2, h, r * 2, c);
        /// <summary>A hoop: upright, facing south, unless it lies flat.</summary>
        void Hoop(float x, float y, float R, float r, int c, float up, bool flat = false, int n = 12)
        {
            Of(c).At(P(x, y, up), Turn(0, 0, 0));
            for (int k = 0; k < n; k++)
            {
                float a = k * Mathf.PI * 2 / n, b = (k + 1) * Mathf.PI * 2 / n;
                Vector3 V(float q) => (flat ? new Vector3(Mathf.Cos(q), 0, Mathf.Sin(q)) : new Vector3(Mathf.Cos(q), Mathf.Sin(q), 0)) * R * T;
                s.Bar(V(a), V(b), r * T, -1, 6);
            }
        }
        /// <summary>Slack rope or a garland between two points.</summary>
        void Rope(float x0, float y0, float up0, float x1, float y1, float up1, float sag, float r, int c)
        {
            Of(c).At(Vector3.zero, Quaternion.identity);
            Vector3 a = P(x0, y0, up0), b = P(x1, y1, up1), was = a;
            for (int k = 1; k <= 8; k++) { float q = k / 8f; var p = Vector3.Lerp(a, b, q) + Vector3.down * sag * T * 4 * q * (1 - q); s.Bar(was, p, r * T, -1, 5); was = p; }
        }
        void Wheel(float x, float y, float r, float up = -1, int c = DarkWood, bool flat = false)
        {
            if (up < 0) up = r;
            Hoop(x, y, r * .92f, .045f, c, up, flat);
            Of(c).At(P(x, y, up), Turn(0, 0, 0));
            for (int k = 0; k < 6; k++) { float a = k * Mathf.PI / 3; s.Bar(Vector3.zero, (flat ? new Vector3(Mathf.Cos(a), 0, Mathf.Sin(a)) : new Vector3(Mathf.Cos(a), Mathf.Sin(a), 0)) * r * .92f * T, .028f * T, -1, 5); }
            s.Ball(0, 0, 0, .07f * T);
        }
        void Roof(float x, float y, float w, float d, float h, int c, float up) => Of(c).At(P(x, y, up), Turn(0, 0, 0)).Roof(0, 0, 0, w * T, d * T, h * T, .12f);

        /// <summary>A piece of ground of another colour, lying on the land, its edge worn; or square and neat, as a carpet is.</summary>
        void Patch(float x, float y, float w, float h, int c, float up = .02f, bool neat = false)
        {
            if (!neat) Trodden(x, y, w * .92f, h * .92f);
            s.Paint(Hex(c)).At(Vector3.zero, Quaternion.identity);
            up += .012f;
            int A = neat ? Mathf.Max(1, Up(w * 2)) : Mathf.Max(20, Up((w + h) * 2.4f)), B = neat ? Mathf.Max(1, Up(h * 2)) : Mathf.Max(3, Up(Mathf.Max(w, h) * 1.1f));
            Vector3 V(int i, int j)
            {
                if (neat) return P(x - w / 2 + w * i / A, y - h / 2 + h * j / B, up);
                float a = i % A * Mathf.PI * 2 / A, k = 1 / Mathf.Pow(Mathf.Pow(Mathf.Abs(Mathf.Cos(a)), 3.2f) + Mathf.Pow(Mathf.Abs(Mathf.Sin(a)), 3.2f), 1 / 3.2f), e = j == B ? .86f + .2f * Land.Hash(i % A + (int)(x * 7), (int)(y * 13)) : 1;
                k *= e * j / B;
                return P(x + Mathf.Cos(a) * k * w / 2, y + Mathf.Sin(a) * k * h / 2, j == B ? up * .2f : up);
            }
            for (int j = 0; j < B; j++) for (int i = 0; i < A; i++) s.Sheet(V(i, j), V(i + 1, j), V(i + 1, j + 1), V(i, j + 1));
        }

        // ---- props ----

        readonly Dictionary<int, Material> cloths = new Dictionary<int, Material>();
        Material Cloth(int c)
        {
            if (cloths.TryGetValue(c, out var m)) return m;
            m = Kit.New("EdenCloth");
            m.enableInstancing = true;
            m.SetVector("_Color", Kit.Lin(Hex(c)));
            m.SetVector("_Trim", Vector4.zero);
            return cloths[c] = m;
        }
        /// <summary>A flag on its pole, flying.</summary>
        void Flag(float x, float y, int c, float h = 2, float size = 1)
        {
            Cyl(x, y, .035f, h + .06f, DarkWood, 0, .03f, 7);
            Ball(x, y, .05f, Gold, h + .08f);
            if (hole != null) { var f = o + P(x, y, 0); if (Carve.Holds(hole, f.x, f.z)) return; }
            var g = new GameObject("flag");
            g.transform.SetParent(root, false);
            float k = .62f * size * T / 1.95f;
            g.transform.localPosition = o + P(x, y, h) - new Vector3(0, 6.1f * k, 0);
            g.transform.localScale = Vector3.one * k;
            g.transform.localRotation = Quaternion.Euler(0, Land.Hash((int)(x * 10), (int)(y * 10)) * 50 - 25, 0);
            g.AddComponent<MeshFilter>().sharedMesh = kit.prims["flag_a"][1].mesh;
            g.AddComponent<MeshRenderer>().sharedMaterial = Cloth(c);
            built.Add(new Built { root = g });
        }

        /// <summary>A fire on the ground: burning while there is a reason for one, else its ashes.</summary>
        void Fire(float x, float y, float size = 1, bool? burns = null)
        {
            bool lit = burns ?? alight;
            Trodden(x, y, size, size);
            Heap(x, y, .36f * size, .04f, .36f * size, lit ? Soot : 0x6a6560);
            for (int k = 0; k < 8; k++) Rock(x + Mathf.Cos(k * .785f) * .4f * size, y + Mathf.Sin(k * .785f) * .4f * size, .09f * size, 0x8a847a, .03f);
            for (int k = 0; k < 4; k++) { float a = k * .8f; Rod(x - Mathf.Cos(a) * .3f * size, y - Mathf.Sin(a) * .3f * size, .04f, x + Mathf.Cos(a) * .12f * size, y + Mathf.Sin(a) * .12f * size, .2f * size, .045f * size, lit ? DarkWood : Soot); }
            if (lit) Burn(x, y, .06f, size);
            Round(x, y, .35f * size);
        }
        /// <summary>Flames, with their light and a little smoke.</summary>
        void Burn(float x, float y, float up, float size, bool smoke = true)
        {
            var p = o + P(x, y, up);
            fires.Add(new Vector4(p.x, p.y, p.z, size));
            lamps.Add(new[] { p.x, p.y + .5f + .4f * size, p.z });
            if (smoke) smokes.Add(new Vector4(p.x, p.y + .7f * size, p.z, .5f * size));
        }
        void Smoke(float x, float y, int n = 3, float from = 1) { var p = o + P(x, y, from); smokes.Add(new Vector4(p.x, p.y, p.z, .35f + .2f * n)); }
        /// <summary>An iron basket of fire on a stand.</summary>
        void Brazier(float x, float y)
        {
            for (int k = 0; k < 3; k++) Rod(x + Mathf.Cos(k * 2.1f) * .2f, y + Mathf.Sin(k * 2.1f) * .2f, 0, x, y, .58f, .022f, Iron);
            Cyl(x, y, .16f, .24f, Iron, .52f, .26f);
            Burn(x, y, .72f, .6f, false);
            Round(x, y, .3f);
        }
        void Candle(float x, float y, float up = 0) { Cyl(x, y, .03f, .18f, 0xf2ead8, up, .026f, 7); s.Glow("#ffd27a").At(P(x, y, up + .19f), Turn(0, 0, 0)).Turned(0, 0, 0, 6, .004f, 0, .02f, .02f, .004f, .075f); }

        void Barrel(float x, float y, float up = 0)
        {
            s.On("planks", "#c09468", .8f).At(P(x, y, up), Turn(0, 0, 0)).Turned(0, 0, 0, 12, .19f * T, 0, .225f * T, .14f * T, .235f * T, .26f * T, .225f * T, .4f * T, .19f * T, .52f * T);
            s.Disc(0, .5f * T, 0, .19f * T, 12);
            foreach (float h in new[] { .1f, .4f }) Cyl(x, y, .232f, .04f, Iron, up + h);
            if (up == 0) Round(x, y, .22f);
        }
        void Crate(float x, float y, float up = 0, float k = .5f, float turn = 0)
        {
            Box(x, y, k * .94f, k * .85f, k * .94f, PaleWood, up, turn);
            foreach (float h in new[] { 0, k * .74f }) Box(x, y, k, k * .13f, k, Wood, up + h, turn);
            if (up == 0) Round(x, y, k * .5f);
        }
        void Sack(float x, float y, float up = 0, int c = Sacking)
        {
            s.Paint(Hex(c)).At(P(x, y, up), Turn(x * 5, 0, 0)).Turned(0, 0, 0, 10, .15f * T, 0, .21f * T, .06f * T, .2f * T, .2f * T, .13f * T, .32f * T, .05f * T, .36f * T, .1f * T, .43f * T, 0, .42f * T);
        }
        /// <summary>A cart, its shafts to the west: loaded or empty; "down" with a wheel off, "over" on its side.</summary>
        void Cart(float x, float y, int load = 0, string how = "up") => Level(x, y, () =>
        {
            Round(x, y, .7f);
            if (how == "over")
            {
                Box(x, y, 1.5f, .1f, .9f, Wood, .4f, 0, 1.25f);
                foreach (float dx in new[] { -.72f, 0, .72f }) Box(x + dx, y - .06f, .06f, .9f, .06f, DarkWood, .02f, 0, .3f);
                Wheel(x - .45f, y + .35f, .34f, .55f); Wheel(x + 1, y + .6f, .34f, .06f, DarkWood, true);
                Sack(x - .3f, y + .9f); Sack(x + .35f, y + 1.1f); Sack(x + .8f, y - .5f);
                return;
            }
            float rx = how == "down" ? .28f : 0;
            Box(x, y, 1.5f, .08f, .85f, PaleWood, .42f, 0, rx);
            foreach (float dy in new[] { -.42f, .42f })
            {
                float down = -dy * Mathf.Sin(rx);
                Box(x, y + dy, 1.5f, .2f, .05f, Wood, .5f + down, 0, rx);
                for (int k = 0; k < 4; k++) Box(x - .66f + k * .44f, y + dy * 1.07f, .05f, .32f, .04f, DarkWood, .42f + down, 0, rx);
            }
            Rod(x + .1f, y - .55f, .36f, x + .1f, y + .55f, .36f, .035f, DarkWood);
            Wheel(x + .1f, y - .52f, .37f);
            if (how == "up") Wheel(x + .1f, y + .52f, .37f); else Wheel(x + .5f, y + 1, .37f, .05f, DarkWood, true);
            foreach (float dy in new[] { -.3f, .3f }) Rod(x - .7f, y + dy, .46f, x - 1.6f, y + dy * .9f, .4f, .032f, DarkWood);
            if (load == 0) return;
            if (load == 0xd8c690) { for (int k = 0; k < 5; k++) Sack(x - .4f + k % 3 * .42f, y + (k < 3 ? -.18f : .2f), .5f); Sack(x + .1f, y, .78f); return; }
            Box(x + .15f, y, 1.05f, .32f, .66f, load, .5f); Box(x - .1f, y, .5f, .24f, .5f, load, .82f);
            Rope(x + .4f, y - .36f, .5f, x + .4f, y + .36f, .5f, -.42f, .015f, 0xc8b488);
        });
        /// <summary>A household's things on a small cart: a rolled bed, a chest, a stool.</summary>
        void Handcart(float x, float y) => Level(x, y, () =>
        {
            Box(x, y, .95f, .07f, .6f, PaleWood, .34f);
            foreach (float dy in new[] { -.36f, .36f }) { Wheel(x, y + dy, .28f); Rod(x - .4f, y + dy * .55f, .38f, x - 1.15f, y + dy * .55f, .42f, .025f, DarkWood); }
            Box(x + .15f, y, .45f, .28f, .42f, Wood, .41f); Box(x + .15f, y, .47f, .05f, .44f, Iron, .52f);
            Roll(x - .25f, y, .14f, .55f, 0xb8a888, .55f, Mathf.PI / 2);
            Cyl(x + .18f, y, .13f, .05f, PaleWood, .7f); for (int k = 0; k < 3; k++) Rod(x + .18f, y, .74f, x + .18f + Mathf.Cos(k * 2.1f) * .13f, y + Mathf.Sin(k * 2.1f) * .13f, .98f, .015f, Wood);
            Round(x, y, .45f);
        });
        void Table(float x, float y, float w = 1.2f, float d = .6f) => Level(x, y, () =>
        {
            Box(x, y, w, .06f, d, PaleWood, .5f);
            foreach (int e in new[] { -1, 1 }) foreach (float l in new[] { -.28f, .28f }) Box(x + e * (w / 2 - .14f), y, .06f, .55f, .06f, DarkWood, -.01f, 0, l);
            if (!atDoor) Round(x, y, Mathf.Min(w, d) * .5f);
        });
        void Bench(float x, float y, float w = 1.2f, float d = .26f) => Level(x, y, () =>
        {
            Box(x, y, w, .055f, d, PaleWood, .27f);
            foreach (int e in new[] { -1, 1 }) Box(x + e * (w / 2 - .12f), y, .06f, .28f, d - .05f, DarkWood);
        });
        /// <summary>A market stall: a counter of goods under a striped awning on four posts.</summary>
        void Stall(float x, float y, int cloth, int goods = 0xb05a30, float w = 1.5f, float stock = .5f) => Level(x, y, () =>
        {
            Box(x, y, w, .5f, .5f, Wood); Box(x, y, w + .1f, .05f, .64f, PaleWood, .5f);
            int n = Mathf.Clamp(Mathf.RoundToInt(stock * 6), 1, 6);
            for (int k = 0; k < n; k++)
            {
                float px = x - w / 3 + k % 3 * w / 3, py = y + (n > 3 ? k < 3 ? .13f : -.14f : 0);
                Cyl(px, py, .13f, .07f, 0xa88850, .55f, .16f, 10);
                for (int j = 0; j < 5; j++) Ball(px + Mathf.Cos(j * 1.6f) * .07f * Mathf.Min(j, 1), py + Mathf.Sin(j * 1.6f) * .07f * Mathf.Min(j, 1), .055f, k % 2 == 1 ? 0x6a8a3a : goods, .64f + (j == 0 ? .04f : 0));
            }
            foreach (int dx in new[] { -1, 1 }) { Post(x + dx * w / 2, y - .42f, 1.68f, DarkWood, .035f); Post(x + dx * w / 2, y + .42f, 1.42f, DarkWood, .035f); }
            for (int k = 0; k < 6; k++)
            {
                float px = x - w / 2 + w * (k + .5f) / 6;
                Box(px, y, w / 6 + .02f, .035f, 1.15f, k % 2 == 1 ? Linen : cloth, 1.56f, 0, .27f);
                Cone(px, y + .56f, w / 12, .16f, k % 2 == 1 ? Linen : cloth, 1.26f, 4, Mathf.PI);
            }
            Round(x, y, .7f);
        });
        /// <summary>A ridge tent of cloth over a pole, open to the south.</summary>
        void Tent(float x, float y, int c = Canvas, float r = .9f) => Level(x, y, () =>
        {
            Trodden(x, y, r * 1.6f, r * 1.8f);
            s.At(P(x, y, 0), Turn(0, 0, 0));
            float w = r * .8f * T, h = r * 1.12f * T, d = r * .92f * T;
            const int N = 5, M = 4;
            Vector3 b = new Vector3(0, h, d), f = new Vector3(0, h, -d);
            foreach (int e in new[] { -1, 1 })
            {
                // breadths of cloth sewn together, hanging a little hollow between ridge and pegs
                Vector3 V(int i, int j) { float a = i / (float)N, q = j / (float)M, sag = Mathf.Sin(q * Mathf.PI) * (.07f + .05f * Mathf.Sin(a * Mathf.PI)); return new Vector3(e * w * (q - sag), h * (1 - q) - sag * h * .6f - .05f * h * Mathf.Sin(a * Mathf.PI) * (1 - q), Mathf.Lerp(-d, d, a) * (1 + .06f * q)); }
                for (int i = 0; i < N; i++) for (int j = 0; j < M; j++) s.Paint(Hex(i % 2 == 0 ? c : Shade(c, .9f))).Sheet(V(i, j), V(i + 1, j), V(i + 1, j + 1), V(i, j + 1));
                // the flaps, tied back
                s.Paint(Hex(Shade(c, .82f))).Sheet(f, new Vector3(e * w * .2f, h * .55f, -d * 1.08f), new Vector3(e * w * .52f, 0, -d * 1.14f), V(0, M));
            }
            s.Paint(Hex(Shade(c, .85f))).Sheet(b, new Vector3(-w, 0, d), new Vector3(0, 0, d), new Vector3(0, 0, d)); s.Sheet(b, new Vector3(w, 0, d), new Vector3(0, 0, d), new Vector3(0, 0, d));
            s.Paint("#2a211a").Sheet(new Vector3(0, h * .96f, -d * .7f), new Vector3(-w * .9f, 0, -d * .7f), new Vector3(0, 0, -d * .7f), new Vector3(w * .9f, 0, -d * .7f));
            Of(DarkWood);
            s.Bar(new Vector3(0, 0, -d), new Vector3(0, h * 1.12f, -d), .035f); s.Bar(new Vector3(0, h, -d * 1.1f), new Vector3(0, h, d * 1.05f), .03f);
            foreach (int e in new[] { -1, 1 }) foreach (int q in new[] { -1, 1 }) { s.Paint("#c8b488").Bar(new Vector3(e * w * .8f, h * .2f, q * d), new Vector3(e * w * 1.45f, 0, q * d * 1.15f), .009f); }
            Round(x, y, r * .75f);
        });
        /// <summary>A round tent with a pointed top, in two colours: a tourney's, a lord's.</summary>
        void Pavilion(float x, float y, int c, int trim) => Level(x, y, () =>
        {
            Trodden(x, y, 1.8f, 1.8f);
            const int N = 16;
            Vector3 V(int i, float r, float h) { float a = i * Mathf.PI * 2 / N; return new Vector3(Mathf.Cos(a) * r, h, Mathf.Sin(a) * r) * T; }
            for (int i = 0; i < N; i++)
            {
                s.Paint(Hex(i % 2 == 0 ? c : trim)).At(P(x, y, 0), Turn(0, 0, 0));
                // the way in, to the south
                if (i != 11 && i != 12) s.Sheet(V(i, .82f, 0), V(i + 1, .82f, 0), V(i + 1, .78f, 1.02f), V(i, .78f, 1.02f));
                s.Sheet(V(i, .92f, .96f), V(i + 1, .92f, .96f), V(i + 1, .4f, 1.4f), V(i, .4f, 1.4f)); s.Sheet(V(i, .4f, 1.4f), V(i + 1, .4f, 1.4f), V(i, 0, 1.95f), V(i, 0, 1.95f));
                s.Paint(Hex(i % 2 == 0 ? trim : c)).Sheet(V(i, .92f, .97f), V(i + 1, .92f, .97f), (V(i, .93f, .78f) + V(i + 1, .93f, .78f)) / 2, (V(i, .93f, .78f) + V(i + 1, .93f, .78f)) / 2);
            }
            Cyl(x, y, .76f, .02f, 0x4a3a2a, .01f); Flag(x, y, trim, 2.5f, .8f);
            Round(x, y, .85f);
        });
        /// <summary>A post and rail fence from one point to another.</summary>
        void Fence(float x0, float y0, float x1, float y1)
        {
            float l = Mathf.Sqrt((x1 - x0) * (x1 - x0) + (y1 - y0) * (y1 - y0));
            int n = Mathf.Max(1, Mathf.RoundToInt(l / 1.3f));
            for (int k = 0; k <= n; k++)
            {
                float x = Mathf.Lerp(x0, x1, k / (float)n), y = Mathf.Lerp(y0, y1, k / (float)n);
                Cyl(x, y, .055f, .82f, DarkWood, -.05f, .045f, 7);
                Round(x, y, .15f);
                if (k < n) foreach (float up in new[] { .3f, .6f }) Rod(x, y, up, Mathf.Lerp(x0, x1, (k + 1f) / n), Mathf.Lerp(y0, y1, (k + 1f) / n), up + .02f, .032f, Wood);
            }
        }
        void Notice(float x, float y, int c = Paper, bool torn = false)
        {
            Post(x, y, 1.3f);
            if (torn) Box(x + .2f, y + .2f, .5f, .02f, .5f, c, .02f, .5f); else { Box(x, y + .07f, .58f, .62f, .04f, Wood, .7f); Box(x, y + .095f, .46f, .5f, .015f, c, .76f); }
        }
        static int Pale(int c) => (((c >> 16 & 255) + 510) / 3) << 16 | (((c >> 8 & 255) + 510) / 3) << 8 | ((c & 255) + 510) / 3;
        /// <summary>A small house: plaster between timbers, a roof, a door to the south.</summary>
        void Cottage(float x, float y, float w, float d, float h, int plaster, int roof) => Level(x, y, () =>
        {
            Box(x, y, w + .06f, .3f, d + .06f, Stone, -.12f);
            s.On("plaster", Hex(Pale(plaster))).At(P(x, y, 0), Turn(0, 0, 0)).Box(0, 0, 0, w * T, h * T, d * T);
            foreach (int e in new[] { -1, 1 })
            {
                foreach (int q in new[] { -1, 1 }) Box(x + e * w / 2, y + q * d / 2, .13f, h, .13f, DarkWood);
                Box(x, y + e * d / 2, w, .1f, .08f, DarkWood, h - .1f); Box(x, y + e * d / 2, w, .08f, .08f, DarkWood, h * .52f);
                Box(x + e * w / 2, y, .08f, .1f, d, DarkWood, h - .1f);
                // the gable, under the roof
                float rise = Mathf.Min(1.4f, d * .55f);
                s.On("plaster", Hex(Pale(plaster))).At(P(x + e * (w / 2 - .02f), y, h), Turn(0, 0, 0)).Sheet(new Vector3(0, 0, -d * T / 2), new Vector3(0, 0, d * T / 2), new Vector3(0, rise * .94f * T, 0), new Vector3(0, rise * .94f * T, 0));
            }
            Roof(x, y, w + .3f, d + .45f, Mathf.Min(1.4f, d * .55f) * (d + .45f) / d, roof, h - .1f);
            Box(x, y + d / 2 + .02f, .55f, Mathf.Min(1.25f, h * .8f), .06f, DoorWood);
            foreach (int e in new[] { -1, 1 }) if (w > 1.8f) { Box(x + e * w * .33f, y + d / 2 + .02f, .36f, .36f, .05f, Glass, h * .56f); Box(x + e * w * .33f, y + d / 2 + .04f, .44f, .05f, .07f, DarkWood, h * .53f); }
            for (float k = -w / 2 + .5f; k < w / 2; k += .9f) Round(x + k, y, d / 2 + .1f);
        });
        /// <summary>Poles, planks and a ladder round a block.</summary>
        void Scaffold(float x, float y, float w, float d, float h)
        {
            foreach (int e in new[] { -1, 1 }) foreach (int q in new[] { -1, 0, 1 }) Cyl(x + e * (q == 0 ? 0 : 1) * (w + .4f) / 2, y + (q == 0 ? e : q) * (d + .4f) / 2, .045f, h + .5f, PaleWood, 0, .04f, 7);
            for (float up = .9f; up < h + .3f; up += .9f)
            {
                Box(x, y + (d + .4f) / 2, w + .6f, .05f, .32f, RawWood, up); Box(x - (w + .4f) / 2, y, .32f, .05f, d + .4f, RawWood, up);
                Rod(x - w / 2 - .3f, y + d / 2 + .37f, up + .35f, x + w / 2 + .3f, y + d / 2 + .37f, up + .35f, .025f, PaleWood);
            }
            foreach (float dx in new[] { .5f, .8f }) Rod(x + dx, y + d / 2 + .75f, 0, x + dx, y + d / 2 + .3f, 1.25f, .025f, Wood);
            for (int k = 1; k < 5; k++) Rod(x + .5f, y + d / 2 + .75f - k * .09f, k * .25f, x + .8f, y + d / 2 + .75f - k * .09f, k * .25f, .018f, Wood);
        }
        /// <summary>Sawn timber lying ready.</summary>
        void Planks(float x, float y, int n = 5) { for (int k = 0; k < n; k++) Box(x + k % 3 * .17f - .17f, y, .15f, .07f, 1.6f, k % 2 == 1 ? RawWood : PaleWood, k / 3 * .08f, .04f * (k - 2)); }
        void Sheaf(float x, float y, float k = 1)
        {
            s.On("thatch", "#fff0b8").At(P(x, y, 0), Turn(0, 0, 0)).Turned(0, 0, 0, 10, .2f * k * T, 0, .1f * k * T, .4f * k * T, .24f * k * T, .85f * k * T, .1f * k * T, .92f * k * T);
            Cyl(x, y, .115f * k, .05f, 0xb08a40, .37f * k);
        }
        static readonly string[] Trees = { "oak_a", "oak_b", "birch_a" };
        /// <summary>A tree of the kit's, so many tiles high.</summary>
        void Tree(float x, float y, float h, string kind = null)
        {
            kind = kind ?? Trees[(int)(Land.Hash((int)(x * 9), (int)(y * 9)) * 3) % 3];
            if (!kit.prims.TryGetValue(kind, out var p)) return;
            float top = p.Max(q => q.mesh.bounds.max.y), k = h * T / top;
            float X = MX(x), Z = MZ(y);
            puts.Add(new Put { prim = kind, x = X, y = land.Height(X, Z) - .05f, z = Z, yaw = Land.Hash((int)(x * 7), (int)(y * 7)) * 360, sx = k, sy = k, sz = k });
            Round(x, y, .2f);
        }
        void Pine(float x, float y, float h = 2.4f) => Tree(x, y, h * 1.7f, "fir_a");
        void Stump(float x, float y, bool burned = false)
        {
            Of(burned ? Soot : Wood).At(P(x, y, 0), Turn(0, 0, 0)).Turned(0, 0, 0, 9, .26f * T, 0, .19f * T, .08f * T, .17f * T, .24f * T);
            s.Paint(burned ? "#2a2420" : "#d8b888").Disc(0, .24f * T, 0, .17f * T, 9);
        }
        void Set(string prim, float x, float y, float yaw = 0, float k = 1, float up = 0, float tall = 1) { float X = MX(x), Z = MZ(y); puts.Add(new Put { prim = prim, x = X, y = land.Height(X, Z) + up, z = Z, yaw = yaw, sx = k, sy = k * tall, sz = k }); }
        /// <summary>A line of bunting between two points, on the kit's own flags.</summary>
        void Bunting(float x0, float y0, float up0, float x1, float y1, float up1)
        {
            Vector3 a = o + P(x0, y0, up0), b = o + P(x1, y1, up1), d = b - a;
            float l = Mathf.Sqrt(d.x * d.x + d.z * d.z);
            puts.Add(new Put { prim = "bunting", x = (a.x + b.x) / 2, y = (a.y + b.y) / 2, z = (a.z + b.z) / 2, yaw = -Mathf.Atan2(d.z, d.x) * Mathf.Rad2Deg, sx = l / 8, sy = 1, sz = 1 });
        }

        // ---- beasts: each one the place keeps, or that somebody came on ----

        class Beast { public Creature c; public Vector3 home; public float roam, seed, face; public string act; public bool dead, started; }
        readonly Dictionary<string, Beast> beasts = new Dictionary<string, Beast>();
        readonly HashSet<string> wanted = new HashSet<string>();
        void Animal(string id, float x, float y, string kind, float face, float size = 1, float roam = 0, string act = null, bool dead = false)
        {
            string k = id + ":" + kind + ":" + x.ToString("0.0") + ":" + y.ToString("0.0") + dead + size;
            if (!wanted.Add(k)) return;
            var home = new Vector3(MX(x), 0, MZ(y));
            if (!beasts.TryGetValue(k, out var b))
            {
                beasts[k] = b = new Beast { c = new Creature(stable(kind), root, kind, size), home = home, seed = Land.Hash(id.GetHashCode() & 0xffff, 5) * 50, face = face, dead = dead };
                b.c.root.localPosition = home + Vector3.up * land.Height(home.x, home.z);
                b.c.root.localRotation = Quaternion.Euler(0, face, 0);
            }
            b.roam = roam * T; b.act = act;
        }
        /// <summary>A rail with saddled horses tied to it: as many as somebody came on.</summary>
        void Horses(float x, float y, int n, string whose)
        {
            if (n <= 0) return;
            Fence(x - n * .65f, y - .75f, x + n * .65f, y - .75f);
            var ids = Each(L, "mounts." + whose).Select(m => Str(m, "id")).ToList();
            for (int k = 0; k < n; k++) Animal(k < ids.Count ? ids[k] : whose + k, x - (n - 1) * .65f + k * 1.3f, y + .1f, "horse", k % 2 * 14 - 7);
        }

        // ---- every frame ----

        Mesh puffs, sheet;
        Material smoke, burning;
        readonly List<Matrix4x4> some = new List<Matrix4x4>();
        void Prims()
        {
            burning = Kit.New("EdenFire");
            burning.enableInstancing = true;
            sheet = new Mesh { name = "flames" };
            sheet.SetVertices(new List<Vector3> { Vector3.zero, Vector3.zero, Vector3.zero, Vector3.zero });
            sheet.SetUVs(0, new[] { new Vector4(0, 0, 0, 0), new Vector4(1, 0, 0, 0), new Vector4(1, 1, 0, 0), new Vector4(0, 1, 0, 0) });
            sheet.SetTriangles(new List<int> { 0, 1, 2, 0, 2, 3 }, 0);
            sheet.bounds = new Bounds(Vector3.up, Vector3.one * 3);
            smoke = Kit.New("EdenSmoke");
            smoke.enableInstancing = true;
            // a plume is seven soft puffs, which the shader sends up, spreads and thins out
            var v = new List<Vector3>(); var u = new List<Vector4>(); var t = new List<int>();
            for (int i = 0; i < 7; i++)
            {
                int k = v.Count;
                for (int e = 0; e < 4; e++) { v.Add(Vector3.zero); u.Add(new Vector4(e == 1 || e == 2 ? 1 : 0, e > 1 ? 1 : 0, i / 7f, (i * .618f) % 1)); }
                t.AddRange(new[] { k, k + 1, k + 2, k, k + 2, k + 3 });
            }
            puffs = new Mesh { name = "smoke" };
            puffs.SetVertices(v); puffs.SetUVs(0, u.ToArray()); puffs.SetTriangles(t, 0);
            puffs.bounds = new Bounds(Vector3.up * 3, Vector3.one * 8);
            if (kit.prims.ContainsKey("stake")) return;
            foreach (var (n, c) in new[] { ("stake", "#8f8a80"), ("stake_old", "#6a6862"), ("stake_new", "#dcd6c8") })
                kit.prims[n] = new Shape().On("timber", c, .7f).Turned(0, 0, 0, 7, .2f, -.4f, .19f, 1.75f, .01f, 2.15f).Parts(kit, n);
            kit.prims["merlon"] = new Shape().On("stone", "#cfc8bc", 1.2f).Box(0, 0, 0, .75f, .45f, .74f).Parts(kit, "merlon");
        }

        public void Tick(float dt, Camera cam)
        {
            var eye = cam.transform.position;
            foreach (var b in beasts.Values)
            {
                var at = b.c.root.localPosition;
                float far = (at - eye).magnitude;
                bool on = far < 110 && !(hole != null && Carve.Holds(hole, at.x, at.z));
                if (b.c.root.gameObject.activeSelf != on) b.c.root.gameObject.SetActive(on);
                if (!on) continue;
                b.c.Detail(b.c.Step(far));
                if (b.dead) { if (!b.started) { b.started = true; b.c.Do("die"); } b.c.Tick(dt); continue; }
                bool go = false;
                if (b.roam > 0)
                {
                    // a few steps, a long while with its head down, a few steps more
                    float t = Time.time * .07f + b.seed; int leg = Mathf.FloorToInt(t);
                    float a = Land.Hash(leg, (int)(b.seed * 100)) * 6.28f, r = Mathf.Sqrt(Land.Hash((int)(b.seed * 100), leg)) * b.roam;
                    var to = b.home + new Vector3(Mathf.Cos(a) * r, 0, Mathf.Sin(a) * r) - at; to.y = 0;
                    if (to.magnitude > .25f)
                    {
                        go = true;
                        var d = to.normalized;
                        b.face = Mathf.MoveTowardsAngle(b.face, Mathf.Atan2(d.x, d.z) * Mathf.Rad2Deg, dt * 100);
                        at += Quaternion.Euler(0, b.face, 0) * Vector3.forward * dt * .7f * b.c.plan.leg;
                    }
                }
                at.y = land.Height(at.x, at.z);
                b.c.root.localPosition = at;
                b.c.root.localRotation = Quaternion.Euler(0, b.face, 0);
                b.c.walking = go;
                b.c.act = night && b.act == "graze" ? "sleep" : b.act == "graze" && Land.Hash(Mathf.FloorToInt(Time.time * .11f + b.seed), 3) < .3f ? null : b.act;
                b.c.Tick(dt, .7f);
            }
            if (sails != null) sails.localRotation = Quaternion.Euler(0, 0, Time.time * 22);
            if (mill != null) mill.localRotation = Quaternion.Euler(Time.time * -30, 0, 0);
            foreach (var b in afloat)
            {
                if (b.heel > 0) { b.at.localRotation = Quaternion.Euler(b.heel * 57, 0, 0); continue; }
                // working slowly to and fro, or at its rope, and lifting with the swell
                float t = Time.time + b.seed * 7;
                b.at.localPosition = b.home + new Vector3(Mathf.Sin(t / 11) * b.far, Mathf.Sin(t * 1.4f) * .03f, Mathf.Sin(t / 17 + b.seed) * b.far * .45f);
                b.at.localRotation = Quaternion.Euler(Mathf.Sin(t * 1.1f) * 2.5f, Mathf.Sin(t / 17 + b.seed) * 14, Mathf.Sin(t * .9f) * 1.8f);
            }
            var box = new Bounds(eye, Vector3.one * 400);
            some.Clear();
            foreach (var f in fires)
            {
                if ((new Vector3(f.x, f.y, f.z) - eye).sqrMagnitude > 160 * 160) continue;
                some.Add(Matrix4x4.TRS(new Vector3(f.x, f.y, f.z), Quaternion.identity, Vector3.one * f.w));
            }
            Copy(sheet, burning, box);
            some.Clear();
            foreach (var f in smokes) if ((new Vector3(f.x, f.y, f.z) - eye).sqrMagnitude < 200 * 200) some.Add(Matrix4x4.TRS(new Vector3(f.x, f.y, f.z), Quaternion.identity, Vector3.one * f.w));
            Copy(puffs, smoke, box);
        }
        void Copy(Mesh what, Material mat, Bounds box)
        {
            var how = new RenderParams(mat) { worldBounds = box, receiveShadows = false, shadowCastingMode = ShadowCastingMode.Off };
            for (int i = 0; i < some.Count; i += 500) Graphics.RenderMeshInstanced(how, what, 0, some.GetRange(i, Mathf.Min(500, some.Count - i)).ToArray());
        }
    }
}
