// Houses, trees, stalls and props: their shapes and pictures, and the drawing of many copies at once.
using System.Collections.Generic;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.Rendering;

namespace GardenOfEden.World
{
    public class Kit
    {
        public struct Part { public Mesh mesh; public Material mat; }
        public readonly Dictionary<string, Part[]> prims = new Dictionary<string, Part[]>();
        public readonly Dictionary<string, HouseInfo> info = new Dictionary<string, HouseInfo>();
        /// <summary>What glows after dark: windows with someone home, and lamp flames.</summary>
        public Material glassLit, glow;
        public readonly Dictionary<string, Material> mats = new Dictionary<string, Material>();
        static readonly Dictionary<string, string> Paint = new Dictionary<string, string>
        {
            ["thatch"] = "#ffe9a8", ["tile"] = "#ff9a78", ["shingle"] = "#a9b4d8", ["plaster"] = "#fff4dc", ["timber"] = "#d0a27e", ["planks"] = "#efcaa0",
            ["stone"] = "#e3e2ee", ["leaf_oak"] = "#c9ff8a", ["leaf_birch"] = "#eaff8c", ["leaf_fir"] = "#8fe0a8", ["bark"] = "#d9a98a",
        };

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
                    var mesh = p.Mesh(j);
                    bool hasUv = false;
                    foreach (var c in j["ch"]) hasUv |= (string)c["k"] == "uv";
                    if (!hasUv) Debug.LogWarning("no picture places on " + (string)j["name"]);
                    l.Add(new Part { mesh = mesh, mat = mats[(string)a[1]] });
                }
                prims[q.Key] = l.ToArray();
            }
            prims["window_lit"] = System.Array.ConvertAll(prims["window"], x => new Part { mesh = x.mesh, mat = x.mat == mats["glass"] ? glassLit : x.mat });
            prims["townwall"] = new[] { new Part { mesh = Boxes("townwall", new Vector3(-.75f, -1f, -.75f), new Vector3(.75f, 3.1f, .75f), new Vector3(-.75f, 3.1f, -.86f), new Vector3(.75f, 3.4f, .86f)), mat = mats["stone"] } };
        }

        static Material Dress(string name, JToken j)
        {
            var m = New("EdenKit");
            m.name = name;
            m.enableInstancing = true;
            string map = (string)j["map"], nm = (string)j["nm"];
            bool leaf = name.StartsWith("leaf");
            m.SetVector("_Color", Paint.TryGetValue(name, out var hex) ? Lin(hex) : Pack.Vec(j["c"], 1));
            m.SetVector("_Emis", name == "glow" ? Pack.Vec(j["e"]) * .15f : Vector4.zero);
            m.SetVector("_Paint", new Vector4(map != null ? 1 : 0, nm != null ? 1 : 0, .45f, .44f));
            if (map != null) m.SetTexture("_Map", Pic(map));
            if (nm != null) m.SetTexture("_Nm", Pic(nm));
            if (leaf) { m.EnableKeyword("_LEAF"); m.SetFloat("_Cull", (float)CullMode.Off); }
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
        class Lot { public Vector3 mid; public List<Batch> near = new List<Batch>(), far; }
        readonly Kit kit;
        List<Lot> lots = new List<Lot>();
        public int count, triangles;
        readonly Plane[] planes = new Plane[6];

        public Copies(Kit kit) { this.kit = kit; }

        public void Set(IEnumerable<Put> all)
        {
            var by = new Dictionary<Vector2Int, Dictionary<string, List<Matrix4x4>>>();
            count = 0;
            foreach (var p in all)
            {
                if (!kit.prims.ContainsKey(p.prim)) continue;
                var k = new Vector2Int(Mathf.FloorToInt(p.x / Block), Mathf.FloorToInt(p.z / Block));
                if (!by.TryGetValue(k, out var d)) by[k] = d = new Dictionary<string, List<Matrix4x4>>();
                if (!d.TryGetValue(p.prim, out var l)) d[p.prim] = l = new List<Matrix4x4>();
                l.Add(Matrix4x4.TRS(new Vector3(p.x, p.y, p.z), Quaternion.Euler(0, p.yaw, 0), new Vector3(p.sx, p.sy, p.sz)));
                count++;
            }
            lots = new List<Lot>();
            foreach (var b in by)
            {
                var lot = new Lot { mid = new Vector3((b.Key.x + .5f) * Block, 0, (b.Key.y + .5f) * Block) };
                foreach (var d in b.Value)
                {
                    Fill(lot.near, d.Key, d.Value);
                    // trees have a lighter shape for far off
                    string far = d.Key + "_far";
                    if (!kit.prims.ContainsKey(far)) continue;
                    if (lot.far == null) lot.far = new List<Batch>();
                    Fill(lot.far, far, d.Value);
                }
                if (lot.far != null)
                    foreach (var d in b.Value) if (!kit.prims.ContainsKey(d.Key + "_far")) Fill(lot.far, d.Key, d.Value);
                lots.Add(lot);
            }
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
                    foreach (var m in some) box.Encapsulate(new Bounds(m.GetColumn(3), Vector3.one * r * 2 * Mathf.Max(m.lossyScale.x, m.lossyScale.y)));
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
                foreach (var b in l.far != null && d > treesNear ? l.far : l.near)
                {
                    bool seen = GeometryUtility.TestPlanesAABB(planes, b.box), shade = d < shadowsTo;
                    if (!seen && !shade) continue;
                    var rp = new RenderParams(b.part.mat) { worldBounds = b.box, receiveShadows = true, shadowCastingMode = !shade ? ShadowCastingMode.Off : seen ? ShadowCastingMode.On : ShadowCastingMode.ShadowsOnly };
                    Graphics.RenderMeshInstanced(rp, b.part.mesh, 0, b.at);
                    triangles += (int)(b.part.mesh.GetIndexCount(0) / 3) * b.at.Length;
                }
            }
        }
    }
}
