// Houses, trees, stalls and props: their shapes and pictures, and the drawing of many copies at once.
using System.Collections.Generic;
using Newtonsoft.Json.Linq;
using GardenOfEden.Net;
using UnityEngine;
using UnityEngine.Rendering;

namespace GardenOfEden.World
{
    public class Kit
    {
        public struct Part { public Mesh mesh; public Material mat; }
        public readonly Dictionary<string, Part[]> prims = new Dictionary<string, Part[]>();
        /// <summary>The points and triangles of each rock, to stand on (Footing.cs): the graphics card has the only copy of the meshes.</summary>
        public readonly Dictionary<string, KeyValuePair<Vector3[], int[]>> stones = new Dictionary<string, KeyValuePair<Vector3[], int[]>>();
        public readonly Dictionary<string, HouseInfo> info = new Dictionary<string, HouseInfo>();
        /// <summary>What glows after dark: windows with someone home, and lamp flames.</summary>
        public Material glassLit, glow;
        public readonly Dictionary<string, Material> mats = new Dictionary<string, Material>();
        static readonly Dictionary<string, string> Paint = new Dictionary<string, string>
        {
            // the pictures (Tools/surfaces/make.py) have their own colours; these only lean them a little
            ["thatch"] = "#fbf6ea", ["tile"] = "#ffffff", ["shingle"] = "#f4f4f6", ["plaster"] = "#fffaf2", ["timber"] = "#f4ece4", ["planks"] = "#f6eee6",
            ["stone"] = "#f6f6f8", ["leaf_oak"] = "#86a452", ["leaf_birch"] = "#a3b257", ["leaf_fir"] = "#5f8a62", ["bark"] = "#ffffff",
        };
        /// <summary>How deep each picture's relief goes, in metres, as Tools/surfaces/make.py made it; the shader sinks the hollows by as much (EdenKit.shader).</summary>
        static readonly Dictionary<string, float> Relief = new Dictionary<string, float>
        {
            ["stone"] = .022f, ["cobble"] = .04f, ["plaster"] = .006f, ["timber"] = .010f, ["planks"] = .012f, ["thatch"] = .05f, ["tile"] = .04f, ["shingle"] = .034f, ["bark"] = .03f, ["ground_earth"] = .015f, ["ground_grass"] = .02f,
        };

        /// <summary>Gives a material one of the made surfaces: its colour, its bumps, and the picture of its hollows, shine and height.</summary>
        public static void Surface(Material m, string pic)
        {
            bool made = pic != null && Relief.ContainsKey(pic);
            var paint = new Vector4(pic != null ? 1 : 0, made ? 1 : 0, pic == "plaster" ? .45f : 1, .44f);
            m.SetVector("_Paint", paint);
            var deep = new Vector4(made ? Relief[pic] : 0, made ? 1 : 0, 0, 0);
            m.SetVector("_Deep", deep);
            paints[m] = paint; deeps[m] = deep;
            if (pic == null) return;
            m.SetTexture("_Map", Pic(pic));
            if (!made) return;
            m.SetTexture("_Nm", Pic(pic + "_n"));
            m.SetTexture("_Mk", Pic(pic + "_m_n"));
        }

        public static Vector4 Lin(string hex) => ColorUtility.TryParseHtmlString(hex, out var c) ? (Vector4)c.linear : Vector4.one;
        public static Texture2D Pic(string n) => string.IsNullOrEmpty(n) ? null : Resources.Load<Texture2D>("Eden/Textures/" + n);
        public static Material New(string shader)
        {
            var s = Resources.Load<Shader>("Eden/Shaders/" + shader);
            if (s == null) Debug.LogError("The shader " + shader + " is missing.");
            return new Material(s) { name = shader };
        }

        public Kit()
        {
            var p = Pack.Load("kit");
            foreach (var i in (JObject)p.head["info"])
            {
                if (i.Value["w"] == null) continue;   // props have no walls
                info[i.Key] = new HouseInfo { w = (int)i.Value["w"], d = (int)i.Value["d"], two = (int)i.Value["two"] != 0, wall = i.Value["wall"].ToObject<float[]>(), up = i.Value["up"].ToObject<float[]>() };
            }
            foreach (var m in (JObject)p.head["mats"]) mats[m.Key] = Dress(m.Key, m.Value);
            glassLit = Dress("glass", p.head["mats"]["glass"]);
            glassLit.SetVector("_Color", Lin("#3a2a16"));
            glow = mats["glow"];
            var meshes = (JArray)p.head["meshes"];
            foreach (var q in (JObject)p.head["prims"])
            {
                var l = new List<Part>();
                foreach (var a in q.Value)
                {
                    var j = meshes[(int)a[0]];
                    // houses are kept in memory too, to find where their roofs are when one is patched (Scenes.cs)
                    var mesh = p.Mesh(j, null, info.ContainsKey(q.Key));
                    bool hasUv = false;
                    foreach (var c in j["ch"]) hasUv |= (string)c["k"] == "uv";
                    if (!hasUv) Debug.LogWarning("no picture places on " + (string)j["name"]);
                    l.Add(new Part { mesh = mesh, mat = mats[(string)a[1]] });
                }
                prims[q.Key] = l.ToArray();
            }
            prims["window_lit"] = System.Array.ConvertAll(prims["window"], x => new Part { mesh = x.mesh, mat = x.mat == mats["glass"] ? glassLit : x.mat });
            prims["townwall"] = new[] { new Part { mesh = Boxes("townwall", new Vector3(-.75f, -1f, -.75f), new Vector3(.75f, 3.1f, .75f), new Vector3(-.75f, 3.1f, -.86f), new Vector3(.75f, 3.4f, .86f)), mat = mats["stone"] } };
            Stones();
            Cloths();
            // the leaf of a door hangs by itself (Doors.cs), before a dark doorway
            var door = prims["door"];
            prims["door_leaf"] = System.Array.FindAll(door, x => x.mat == mats["planks"] || x.mat == mats["iron"]);
            var rest = new List<Part>(System.Array.FindAll(door, x => x.mat != mats["planks"] && x.mat != mats["iron"]));
            rest.AddRange(new Shape().Paint("#140e0a").Slab(-.47f, 0, -.02f, .47f, 2.03f, .004f).Parts(this, "doorway"));
            prims["door"] = rest.ToArray();
        }

        // ---- stone, marble, ivy and cloth ----

        /// <summary>The place's two strong colours, as it dyes its flags.</summary>
        public string dyeA = "#3f6f9a", dyeB = "#a8392e";
        Material marble, clothA, clothB, clothC;

        void Stones()
        {
            var p = Pack.Load("world");
            Material rock = New("EdenStone");
            marble = New("EdenStone");
            marble.EnableKeyword("_MARBLE");
            foreach (var m in new[] { rock, marble }) { m.enableInstancing = true; m.SetVector("_Color", Vector4.one); Earth(m); }
            marble.SetTexture("_RA", Pic("world_marble"));
            var ivy = New("EdenKit");
            ivy.enableInstancing = true;
            ivy.EnableKeyword("_LEAF");
            ivy.SetFloat("_Cull", (float)CullMode.Off);
            Green(ivy);
            ivy.SetVector("_Color", new Vector4(.075f, .125f, .040f, 1));
            ivy.SetVector("_Emis", Vector4.zero);
            mats["rock"] = rock; mats["marble"] = marble; mats["ivy"] = ivy;
            var meshes = (JArray)p.head["meshes"];
            foreach (var q in (JObject)p.head["prims"])
            {
                var l = new List<Part>();
                foreach (var a in q.Value) l.Add(new Part { mesh = p.Mesh(meshes[(int)a[0]]), mat = mats[(string)a[1]] });
                prims[q.Key] = l.ToArray();
                if (q.Key.EndsWith("_far") || !q.Key.StartsWith("cliff_") && !q.Key.StartsWith("boulder_")) continue;
                var one = meshes[(int)q.Value[0][0]];
                stones[q.Key] = new KeyValuePair<Vector3[], int[]>(p.Points((int)one["pos"], (int)one["n"]), p.Triangles(one));
            }
        }

        /// <summary>What a plant is made of: the painted leaves, which way each of them faces, and bark.</summary>
        public static void Green(Material m)
        {
            m.SetTexture("_Map", Pic("flora")); m.SetTexture("_Nm", Pic("flora_n")); m.SetTexture("_Bk", Pic("bark")); m.SetTexture("_Bn", Pic("bark_n"));
            m.SetVector("_Paint", new Vector4(1, 1, 0, .5f));
            m.SetFloat("_Soft", 1);
        }

        /// <summary>The pictures of grass, earth and rock that ground, rocks and grass blades share.</summary>
        public static void Earth(Material m)
        {
            foreach (var k in new[] { "_GA:ground_grass", "_EA:ground_earth", "_RA:world_rock", "_RN:world_rock_n", "_RM:world_rock_m_n" }) { var a = k.Split(':'); m.SetTexture(a[0], Pic(a[1])); }
        }

        /// <summary>A model of the kit with the walls and the roof this place builds with: the same shapes, other materials. Made once for each.</summary>
        public string Clad(string prim, HouseLook l)
        {
            string wall = Houses.WallStuff(l), roof = Houses.RoofStuff(l);
            if (l.wall == "plaster" && l.tint == null) wall = "";
            if (l.roof == "thatch" || l.roof == "shingle" && l.roofTint == null) roof = "";
            // great houses keep their dressed stone, in the colour of the land's
            if (wall == "" && roof == "") return prim;
            string name = prim + "|" + wall + "|" + roof;
            if (prims.ContainsKey(name)) return name;
            Material Of(Material m)
            {
                bool top = m == mats["thatch"] || m == mats["shingle"] || m == mats["tile"], side = m == mats["plaster"] || m == mats["stone"];
                string to = top ? roof : side ? wall : "";
                // logs and boards have no place in what was cut as stone and plaster
                if (to == "" || side && to.StartsWith("wood")) return m;
                string pic = top ? to.StartsWith("straw") ? "thatch" : to.StartsWith("turf") ? "ground_grass" : to.StartsWith("white") ? "plaster" : to.Split('#')[0] : m == mats["stone"] ? "stone" : to.StartsWith("stone") ? "stone" : "plaster";
                // under plastered walls the footing stays as it is
                if (m == mats["stone"] && !to.StartsWith("stone") && l.tint == null) return m;
                string key = pic + "#" + to.Split('#')[1];
                if (mats.TryGetValue(key, out var made)) return made;
                made = Like(mats.TryGetValue(pic, out var from) ? from : mats["plaster"], Vector4.one);
                made.name = key;
                if (from == null) Surface(made, pic);
                var c = Lin("#" + to.Split('#')[1]); var mid = Goods.Mid(pic);
                made.SetVector("_Color", new Vector4(Mathf.Min(4, c.x / mid.x), Mathf.Min(4, c.y / mid.y), Mathf.Min(4, c.z / mid.z), 1));
                return mats[key] = made;
            }
            prims[name] = System.Array.ConvertAll(prims[prim], x => new Part { mesh = x.mesh, mat = Of(x.mat) });
            return name;
        }

        /// <summary>The stone and the cloth of a place are its people's own.</summary>
        public void Dye(string culture, List<string> colours)
        {
            marble.SetVector("_Color", Lin(culture == "highland" ? "#aeb3bb" : culture == "forest" ? "#c3b494" : culture == "steppe" ? "#e0c092" : culture == "imperial" || culture == "coastal" ? "#fbf7ee" : "#f0e6d2"));
            // the place's colours as it dyes its wool, made strong enough for a flag
            Color Strong(string hex, string or)
            {
                if (!ColorUtility.TryParseHtmlString(hex ?? or, out var c)) ColorUtility.TryParseHtmlString(or, out c);
                float hi = Mathf.Max(c.r, Mathf.Max(c.g, c.b)), lo = Mathf.Min(c.r, Mathf.Min(c.g, c.b)), up = .72f / Mathf.Max(hi, .05f), more = 1.7f, mid = (hi + lo) / 2;
                return new Color(Mathf.Clamp01((mid + (c.r - mid) * more) * up), Mathf.Clamp01((mid + (c.g - mid) * more) * up), Mathf.Clamp01((mid + (c.b - mid) * more) * up));
            }
            string Hex(Color c) => "#" + ((int)(c.r * 255)).ToString("x2") + ((int)(c.g * 255)).ToString("x2") + ((int)(c.b * 255)).ToString("x2");
            string At(int i) => colours != null && i < colours.Count ? colours[i] : null;
            Color a = Strong(At(1), "#3f6f9a"), b = Strong(At(2), "#a8392e");
            dyeA = Hex(a); dyeB = Hex(b);
            a = a.linear; b = b.linear;
            int sign = culture == "imperial" ? 1 : culture == "highland" || culture == "steppe" ? 2 : culture == "river" || culture == "coastal" ? 4 : 3;
            Vector4 gold = Lin("#e8c878"); gold.w = sign;
            clothA.SetVector("_Color", a); clothA.SetVector("_Trim", gold);
            clothB.SetVector("_Color", b); clothB.SetVector("_Trim", gold);
            clothC.SetVector("_Color", Color.Lerp(b, Color.white, .1f)); clothC.SetVector("_Trim", Vector4.zero);
        }

        void Cloths()
        {
            Material Cloth() { var m = New("EdenCloth"); m.enableInstancing = true; return m; }
            clothA = Cloth(); clothB = Cloth(); clothC = Cloth();
            var clothD = Cloth();
            clothD.SetVector("_Color", Lin("#efe2c0")); clothD.SetVector("_Trim", Vector4.zero);
            Dye("river", null);
            // a sheet held at one side (or at the top), w by h, in the plane that faces z
            Mesh Sheet(string n, float w, float h, float x, float y, bool hangs, bool tail)
            {
                const int A = 9, B = 7;
                var v = new Vector3[(A + 1) * (B + 1)]; var u = new Vector4[v.Length]; var no = new Vector3[v.Length]; var t = new List<int>();
                for (int j = 0; j <= B; j++) for (int i = 0; i <= A; i++)
                {
                    int k = j * (A + 1) + i;
                    float a = i / (float)A, b = j / (float)B, cut = tail ? hangs ? (1 - b) * .16f * (1 - Mathf.Abs(a * 2 - 1)) : 0 : 0;
                    v[k] = new Vector3(x + a * w, y + b * h + cut * h * (hangs ? 1 : 0), 0);
                    u[k] = new Vector4(a, b, hangs ? (1 - b) * .8f : a, h / w); no[k] = Vector3.forward;
                    if (i < A && j < B) t.AddRange(new[] { k, k + A + 1, k + 1, k + 1, k + A + 1, k + A + 2 });
                }
                var m = new Mesh { name = n };
                m.SetVertices(v); m.SetNormals(no); m.SetUVs(0, u); m.SetTriangles(t, 0);
                m.bounds = new Bounds(m.bounds.center, m.bounds.size + Vector3.one * .6f);
                return m;
            }
            Part Wood(Mesh m) => new Part { mesh = m, mat = mats["timber"] };
            var pole = Boxes("pole", new Vector3(-.05f, 0, -.05f), new Vector3(.05f, 6.2f, .05f), new Vector3(-.09f, 6.2f, -.09f), new Vector3(.09f, 6.38f, .09f));
            var rod = Boxes("rod", new Vector3(-.56f, -.03f, -.03f), new Vector3(.56f, .03f, .03f));
            var flag = Sheet("flag", 1.95f, 1.2f, .05f, 4.9f, false, false);
            var banner = Sheet("banner", .95f, 2.5f, -.475f, -2.5f, true, true);
            prims["flag_a"] = new[] { Wood(pole), new Part { mesh = flag, mat = clothA } };
            prims["flag_b"] = new[] { Wood(pole), new Part { mesh = flag, mat = clothB } };
            prims["banner_a"] = new[] { Wood(rod), new Part { mesh = banner, mat = clothA } };
            prims["banner_b"] = new[] { Wood(rod), new Part { mesh = banner, mat = clothB } };
            prims["post"] = new[] { Wood(Boxes("post", new Vector3(-.06f, 0, -.06f), new Vector3(.06f, 4.55f, .06f))) };
            prims["lantern"] = new[]
            {
                new Part { mesh = Boxes("lantern", new Vector3(-.02f, .0f, -.34f), new Vector3(.02f, .04f, .02f), new Vector3(-.11f, -.12f, -.11f), new Vector3(.11f, -.08f, .11f), new Vector3(-.10f, -.42f, -.10f), new Vector3(.10f, -.39f, .10f)), mat = mats["iron"] },
                new Part { mesh = Boxes("flame", new Vector3(-.075f, -.39f, -.075f), new Vector3(.075f, -.12f, .075f)), mat = glow },
            };
            // bunting: little flags along a hanging line eight metres long, every other one of another colour
            Mesh Line(string n, int odd)
            {
                var v = new List<Vector3>(); var u = new List<Vector4>(); var no = new List<Vector3>(); var t = new List<int>();
                float Sag(float x) => -.85f * (1 - x * x / 16);
                for (int i = 0; i < 20; i++)
                {
                    if (i % 2 != odd) continue;
                    float x = -3.9f + i * .4f; int k = v.Count;
                    v.Add(new Vector3(x, Sag(x), 0)); v.Add(new Vector3(x + .32f, Sag(x + .32f), 0)); v.Add(new Vector3(x + .16f, Sag(x + .16f) - .40f, 0));
                    u.Add(new Vector4(.2f, 1, 0, 1)); u.Add(new Vector4(.8f, 1, 0, 1)); u.Add(new Vector4(.5f, 0, .7f, 1));
                    for (int q = 0; q < 3; q++) no.Add(Vector3.forward);
                    t.AddRange(new[] { k, k + 1, k + 2 });
                    if (odd == 0) for (int q = 0; q < 2; q++)
                    {
                        // the line itself
                        float a = x + q * .4f, b = a + .4f; k = v.Count;
                        foreach (var p in new[] { new Vector3(a, Sag(a) + .012f, 0), new Vector3(b, Sag(b) + .012f, 0), new Vector3(b, Sag(b) - .012f, 0), new Vector3(a, Sag(a) - .012f, 0) }) { v.Add(p); u.Add(new Vector4(.5f, .5f, 0, 1)); no.Add(Vector3.forward); }
                        t.AddRange(new[] { k, k + 1, k + 2, k, k + 2, k + 3 });
                    }
                }
                var m = new Mesh { name = n };
                m.SetVertices(v); m.SetNormals(no); m.SetUVs(0, u.ToArray()); m.SetTriangles(t, 0);
                m.bounds = new Bounds(m.bounds.center, m.bounds.size + Vector3.one * .6f);
                return m;
            }
            prims["bunting"] = new[] { new Part { mesh = Line("bunting", 0), mat = clothC }, new Part { mesh = Line("bunting too", 1), mat = clothD } };
            Fountain();
        }

        // the water of the fountain: still in its two bowls, and falling from one to the other all round
        void Fountain()
        {
            Mesh Disc(string n, params Vector2[] ring)   // how wide, how high
            {
                var v = new List<Vector3>(); var u = new List<Vector4>(); var t = new List<int>();
                foreach (var r in ring)
                {
                    int k = v.Count;
                    v.Add(new Vector3(0, r.y, 0)); u.Add(new Vector4(0, 0, 1, 0));
                    for (int i = 0; i <= 28; i++)
                    {
                        float a = i * Mathf.PI / 14;
                        for (int q = 0; q < 2; q++) { float w = r.x * (q == 0 ? .7f : 1); v.Add(new Vector3(Mathf.Cos(a) * w, r.y, Mathf.Sin(a) * w)); u.Add(new Vector4(Mathf.Cos(a) * .3f, Mathf.Sin(a) * .3f, q == 0 ? .8f : .35f, q == 0 ? .35f : 0)); }
                        if (i == 28) continue;
                        int e = k + 1 + i * 2;
                        t.AddRange(new[] { k, e + 2, e, e, e + 2, e + 1, e + 1, e + 2, e + 3 });
                    }
                }
                var m = new Mesh { name = n };
                m.SetVertices(v); m.SetUVs(0, u.ToArray()); m.SetTriangles(t, 0); m.RecalculateNormals();
                return m;
            }
            var pool = New("EdenWater"); pool.enableInstancing = true;
            var fall = New("EdenFall"); fall.enableInstancing = true;
            var v2 = new List<Vector3>(); var u2 = new List<Vector4>(); var t2 = new List<int>();
            for (int s = 0; s < 2; s++)
                for (int i = 0; i <= 28; i++) for (int j = 0; j <= 6; j++)
                {
                    float a = i * Mathf.PI / 14, q = j / 6f, r = s == 0 ? .98f + .34f * Mathf.Sqrt(q) : .05f + .30f * q, y = s == 0 ? Mathf.Lerp(1.64f, .62f, q * q) : 1.62f + .75f * (1 - Mathf.Pow(q * 1.55f - .55f, 2)) - (q < .35f ? 0 : 0);
                    int k = v2.Count;
                    v2.Add(new Vector3(Mathf.Cos(a) * r, y, Mathf.Sin(a) * r));
                    // four times round, away from the edges of the sheet where it would thin out
                    u2.Add(new Vector4(.5f + .22f * Mathf.Sin(a * 4), .4f + q * 1.1f, .25f + q * .6f, s));
                    if (i < 28 && j < 6) t2.AddRange(new[] { k, k + 1, k + 7, k + 7, k + 1, k + 8 });
                }
            var sheet = new Mesh { name = "fountain fall" };
            sheet.SetVertices(v2); sheet.SetUVs(0, u2.ToArray()); sheet.SetTriangles(t2, 0); sheet.RecalculateNormals();
            prims["fountain_water"] = new[] { new Part { mesh = Disc("fountain pool", new Vector2(2.2f, .62f), new Vector2(.98f, 1.62f)), mat = pool }, new Part { mesh = sheet, mat = fall } };
        }

        static readonly Dictionary<Material, Vector4> paints = new Dictionary<Material, Vector4>(), deeps = new Dictionary<Material, Vector4>();
        /// <summary>
        /// A material like another, with its own colour. Unity's own copy keeps only what the shader lists as its properties, and these three
        /// are not listed: without them a copied wall has no picture and comes out plain white.
        /// </summary>
        public static Material Like(Material from, Vector4 colour)
        {
            var m = new Material(from) { enableInstancing = true };
            m.SetVector("_Color", colour);
            m.SetVector("_Emis", Vector4.zero);
            m.SetVector("_Paint", paints.TryGetValue(from, out var p) ? p : Vector4.zero);
            m.SetVector("_Deep", deeps.TryGetValue(from, out var d) ? d : Vector4.zero);
            return m;
        }

        static Material Dress(string name, JToken j)
        {
            var m = New("EdenKit");
            m.name = name;
            m.enableInstancing = true;
            string map = (string)j["map"];
            bool leaf = name.StartsWith("leaf");
            m.SetVector("_Color", Paint.TryGetValue(name, out var hex) ? Lin(hex) : Pack.Vec(j["c"], 1));
            m.SetVector("_Emis", name == "glow" ? Pack.Vec(j["e"]) * .15f : Vector4.zero);
            Surface(m, map);
            if (leaf) { m.EnableKeyword("_LEAF"); m.SetFloat("_Cull", (float)CullMode.Off); m.SetFloat("_Soft", 1); }
            return m;
        }

        /// <summary>Plain blocks, given as pairs of corners, low and high.</summary>
        public static Mesh Boxes(string name, params Vector3[] corners)
        {
            var v = new List<Vector3>(); var n = new List<Vector3>(); var u = new List<Vector2>(); var c = new List<Vector3>(); var t = new List<int>();
            void Box(Vector3 lo, Vector3 hi)
            {
                Vector3 s = hi - lo, mid = (lo + hi) / 2;
                foreach (var d in new[] { Vector3.right, Vector3.left, Vector3.up, Vector3.forward, Vector3.back })
                {
                    Vector3 a = d.y != 0 ? Vector3.right : Vector3.Cross(Vector3.up, d), b = Vector3.Cross(d, a);
                    float da = Mathf.Abs(Vector3.Dot(a, s)) / 2, db = Mathf.Abs(Vector3.Dot(b, s)) / 2, dd = Mathf.Abs(Vector3.Dot(d, s)) / 2;
                    int k = v.Count;
                    foreach (var q in new[] { new Vector2(-1, -1), new Vector2(-1, 1), new Vector2(1, 1), new Vector2(1, -1) })
                    {
                        var p = mid + d * dd + a * da * q.x + b * db * q.y;
                        v.Add(p); n.Add(d); u.Add(new Vector2(q.x * da, q.y * db) * .5f + Vector2.one * .5f); c.Add(Vector3.one * (p.y < 0 ? .7f : 1f));
                    }
                    // seen from outside, Unity wants the corners clockwise
                    bool flip = Vector3.Dot(Vector3.Cross(v[k + 1] - v[k], v[k + 2] - v[k]), d) < 0;
                    t.AddRange(flip ? new[] { k, k + 2, k + 1, k, k + 3, k + 2 } : new[] { k, k + 1, k + 2, k, k + 2, k + 3 });
                }
            }
            for (int i = 0; i + 1 < corners.Length; i += 2) Box(corners[i], corners[i + 1]);
            var m = new Mesh { name = name };
            m.SetVertices(v); m.SetNormals(n); m.SetUVs(0, u); m.SetUVs(1, c); m.SetTriangles(t, 0);
            m.UploadMeshData(true);
            return m;
        }
    }

    /// <summary>Draws many copies of a few models, a block of land at a time so what is behind you costs nothing.</summary>
    public class Copies
    {
        const float Block = 36;
        class Batch { public Kit.Part part; public Matrix4x4[] at; public Bounds box; }
        class Lot { public Vector2Int key; public long sum; public Vector3 mid; public List<Batch> near = new List<Batch>(), far; }
        readonly Kit kit;
        List<Lot> lots = new List<Lot>();
        public int count, triangles;
        readonly Plane[] planes = new Plane[6];

        public Copies(Kit kit) { this.kit = kit; }

        public void Set(IEnumerable<Put> all)
        {
            var blocks = new Dictionary<Vector2Int, List<Put>>();
            count = 0;
            foreach (var p in all)
            {
                if (!kit.prims.ContainsKey(p.prim)) continue;
                var k = new Vector2Int(Mathf.FloorToInt(p.x / Block), Mathf.FloorToInt(p.z / Block));
                if (!blocks.TryGetValue(k, out var some)) blocks[k] = some = new List<Put>();
                some.Add(p);
                count++;
            }
            // a block where nothing has changed is kept as it was: walking on changes only the edges
            var before = lots;
            lots = new List<Lot>();
            foreach (var b in blocks)
            {
                long sum = Sum(b.Value);
                var lot = before.Find(l => l.key == b.Key && l.sum == sum);
                lots.Add(lot ?? Make(b.Key, sum, b.Value));
            }
        }

        /// <summary>A number that is another one when any copy of a block, or the shape it is a copy of, is another one.</summary>
        long Sum(List<Put> some)
        {
            unchecked
            {
                long h = some.Count;
                void Add(int v) => h = (h ^ v) * 1099511628211L + (h >> 29);
                foreach (var p in some)
                {
                    Add(p.prim.GetHashCode());
                    // the plants of another season can have the old name
                    foreach (var q in kit.prims[p.prim]) { Add(System.Runtime.CompilerServices.RuntimeHelpers.GetHashCode(q.mesh)); Add(System.Runtime.CompilerServices.RuntimeHelpers.GetHashCode(q.mat)); }
                    Add(p.x.GetHashCode()); Add(p.y.GetHashCode()); Add(p.z.GetHashCode()); Add(p.yaw.GetHashCode()); Add(p.sx.GetHashCode()); Add(p.sy.GetHashCode()); Add(p.sz.GetHashCode());
                }
                return h;
            }
        }

        Lot Make(Vector2Int key, long sum, List<Put> some)
        {
            var by = new Dictionary<string, List<Matrix4x4>>();
            foreach (var p in some)
            {
                if (!by.TryGetValue(p.prim, out var l)) by[p.prim] = l = new List<Matrix4x4>();
                l.Add(Matrix4x4.TRS(new Vector3(p.x, p.y, p.z), Quaternion.Euler(0, p.yaw, 0), new Vector3(p.sx, p.sy, p.sz)));
            }
            var lot = new Lot { key = key, sum = sum, mid = new Vector3((key.x + .5f) * Block, 0, (key.y + .5f) * Block) };
            foreach (var d in by)
            {
                Fill(lot.near, d.Key, d.Value);
                // trees have a lighter shape for far off
                string far = d.Key + "_far";
                if (!kit.prims.ContainsKey(far)) continue;
                if (lot.far == null) lot.far = new List<Batch>();
                Fill(lot.far, far, d.Value);
            }
            if (lot.far != null)
                foreach (var d in by) if (!kit.prims.ContainsKey(d.Key + "_far")) Fill(lot.far, d.Key, d.Value);
            return lot;
        }

        void Fill(List<Batch> into, string prim, List<Matrix4x4> at)
        {
            foreach (var part in kit.prims[prim])
                for (int i = 0; i < at.Count; i += 500)
                {
                    var some = at.GetRange(i, Mathf.Min(500, at.Count - i)).ToArray();
                    var box = new Bounds(some[0].GetColumn(3), Vector3.zero);
                    var b = part.mesh.bounds;
                    float r = b.extents.magnitude + b.center.magnitude;
                    // the size of a copy is the length of its columns: asking the matrix for its scale takes it apart, which is slow for thousands
                    foreach (var m in some)
                    {
                        float w = Mathf.Sqrt(Mathf.Max(m.m00 * m.m00 + m.m10 * m.m10 + m.m20 * m.m20, m.m01 * m.m01 + m.m11 * m.m11 + m.m21 * m.m21));
                        box.Encapsulate(new Bounds(new Vector3(m.m03, m.m13, m.m23), Vector3.one * (r * 2 * w)));
                    }
                    into.Add(new Batch { part = part, at = some, box = box });
                }
        }

        public void Draw(Camera cam, float treesNear, float shadowsTo)
        {
            GeometryUtility.CalculateFrustumPlanes(cam, planes);
            var eye = cam.transform.position;
            triangles = 0;
            foreach (var l in lots)
            {
                float d = Vector2.Distance(new Vector2(eye.x, eye.z), new Vector2(l.mid.x, l.mid.z)) - Block * .5f;
                // the lighter shape comes in dot by dot while the full one goes, so that no tree changes at a blow
                float gone = l.far == null || treesNear <= 0 ? l.far == null ? 0 : 1 : Mathf.Clamp01((d - treesNear) / Fade + .5f);
                if (gone < 1) Some(l.near, d < shadowsTo, gone, false);
                if (gone > 0) Some(l.far, d < shadowsTo && gone >= 1, gone, true);
            }
        }

        const float Fade = 9;
        MaterialPropertyBlock part;
        /// <summary>The same surface, able to give way dot by dot. Kept apart because that is dear to draw.</summary>
        static readonly Dictionary<Material, Material> giving = new Dictionary<Material, Material>();

        static Material Giving(Material m)
        {
            if (!giving.TryGetValue(m, out var g) || g == null) giving[m] = g = new Material(m) { name = m.name + " giving way" };
            g.CopyPropertiesFromMaterial(m);
            g.EnableKeyword("_GIVE");
            return g;
        }

        void Some(List<Batch> of, bool shade, float gone, bool coming)
        {
            bool between = gone > 0 && gone < 1;
            if (between) { if (part == null) part = new MaterialPropertyBlock(); part.SetFloat("_Part", coming ? gone : gone - 1); }
            foreach (var b in of)
            {
                bool seen = GeometryUtility.TestPlanesAABB(planes, b.box) && !Behind.Hides(b.box);
                if (!seen && !shade) continue;
                var rp = new RenderParams(between ? Giving(b.part.mat) : b.part.mat) { matProps = between ? part : null, worldBounds = b.box, receiveShadows = true, shadowCastingMode = !shade ? ShadowCastingMode.Off : seen ? ShadowCastingMode.On : ShadowCastingMode.ShadowsOnly };
                Graphics.RenderMeshInstanced(rp, b.part.mesh, 0, b.at);
                triangles += (int)(b.part.mesh.GetIndexCount(0) / 3) * b.at.Length;
            }
        }
    }
}
