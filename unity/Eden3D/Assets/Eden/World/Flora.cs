// The plants of the land (N129). The server says which kind is on each tile (`patch.flora`); the season says how it looks (FloraBook); FloraShape
// makes it. Trees and big bushes are copies like the houses' parts, drawn by `Copies`; everything lower is laid into one mesh a patch, which is
// one draw for a whole meadow and is left out altogether at a distance.
using System.Collections.Generic;
using System.Text;
using GardenOfEden.Net;
using UnityEngine;
using UnityEngine.Rendering;

namespace GardenOfEden.World
{
    public class Flora
    {
        const float T = Land.Tile;
        /// <summary>How far off the low plants are drawn, and how far off they have shadows, in metres.</summary>
        public float lowTo = 62, shadeTo = 22;
        readonly Kit kit;
        readonly List<FloraKind> kinds;
        readonly Material mat;
        Land land;
        double year = -1;
        /// <summary>Shapes made, by name, and those of the low plants (their numbers, to be laid into a patch).</summary>
        readonly HashSet<string> made = new HashSet<string>();
        readonly Dictionary<string, FloraShape> low = new Dictionary<string, FloraShape>();
        readonly Dictionary<string, List<float[]>> crowns = new Dictionary<string, List<float[]>>();
        readonly Dictionary<Vector2Int, List<Put>> stood = new Dictionary<Vector2Int, List<Put>>();
        /// <summary>Shapes of the last season: still drawn until the land is set out again (Show).</summary>
        readonly List<Mesh> old = new List<Mesh>();
        class Bed { public Mesh mesh; public Bounds box; public Matrix4x4[] at; public Patch from; }
        readonly Dictionary<string, Bed> beds = new Dictionary<string, Bed>();
        readonly Queue<string> todo = new Queue<string>();
        readonly Plane[] planes = new Plane[6];

        public Flora(Kit kit)
        {
            this.kit = kit;
            var a = Resources.Load<TextAsset>("Eden/Models/flora");
            kinds = FloraBook.Read(Encoding.UTF8.GetString(a.bytes));
            mat = Kit.New("EdenKit");
            mat.name = "flora";
            mat.enableInstancing = true;
            mat.EnableKeyword("_LEAF");
            mat.SetFloat("_Cull", (float)CullMode.Off);
            mat.SetTexture("_Map", Kit.Pic("flora"));
            mat.SetVector("_Color", Vector4.one);
            mat.SetVector("_Emis", Vector4.zero);
            mat.SetVector("_Paint", new Vector4(1, 0, 0, .5f));
        }

        /// <summary>A new world: nothing of the last one is kept.</summary>
        public void Begin(Land land) { this.land = land; foreach (var b in beds.Values) Gone(b.mesh); beds.Clear(); todo.Clear(); }

        /// <summary>The yards have changed: the low plants are set out again round them.</summary>
        public void Again() { foreach (var b in beds) b.Value.from = null; }

        /// <summary>The day of the year. True when the plants have changed and must be set out again.</summary>
        public bool Season(Ambience a)
        {
            // in steps of about a day, so a clock that runs on does not make everything again each minute
            double y = System.Math.Floor(FloraBook.YearAt(a.season, a.turn) * 96) / 96 + 1 / 192.0;
            if (y == year) return false;
            year = y;
            foreach (var k in made) if (kit.prims.TryGetValue(k, out var p)) { foreach (var q in p) old.Add(q.mesh); kit.prims.Remove(k); }
            made.Clear(); low.Clear(); crowns.Clear();
            foreach (var b in beds) b.Value.from = null;
            return true;
        }

        static void Gone(Mesh m) { if (m != null) Object.Destroy(m); }
        FloraKind Kind(int n) => n > 0 && n <= kinds.Count ? kinds[n - 1] : null;

        /// <summary>The tree or big bush on a tile as a copy to set down, or null when there is none that tall.</summary>
        public Put? Tree(int n, int x, int y, float X, float Y, float Z, bool atDoor)
        {
            var k = Kind(n);
            if (k == null || !k.Tall) return null;
            var l = FloraBook.Look(k, year, FloraBook.Own(x, y, 1), FloraBook.Own(x, y, 2));
            if (l == null) return null;
            float q = (float)FloraBook.Own(x, y, 4), s = .88f + .24f * (float)FloraBook.Own(x, y, 5);
            // before a door nothing may stand tall: a young one
            if (atDoor) s *= Mathf.Min(1, 1.3f / (float)k.h);
            int shape = (int)(FloraBook.Own(x, y, 3) * 3);
            var put = new Put { prim = Prim(k, l, shape), x = X, y = Y, z = Z, yaw = q * 360, sx = s, sy = s, sz = s };
            var at = new Vector2Int(Mathf.FloorToInt(X / 12), Mathf.FloorToInt(Z / 12));
            if (!stood.TryGetValue(at, out var some)) stood[at] = some = new List<Put>();
            some.Add(put);
            return put;
        }

        /// <summary>The trees are about to be set out again.</summary>
        public void Clear() => stood.Clear();

        /// <summary>Whether a place is inside the leaves of a tree, where the camera would see nothing else.</summary>
        public bool Inside(Vector3 p)
        {
            int bx = Mathf.FloorToInt(p.x / 12), bz = Mathf.FloorToInt(p.z / 12);
            for (int i = bx - 1; i <= bx + 1; i++) for (int j = bz - 1; j <= bz + 1; j++)
            {
                if (!stood.TryGetValue(new Vector2Int(i, j), out var some)) continue;
                foreach (var t in some)
                {
                    if (!crowns.TryGetValue(t.prim, out var c)) continue;
                    // into the tree's own space: turned back and shrunk
                    float a = t.yaw * Mathf.Deg2Rad, ca = Mathf.Cos(a), sa = Mathf.Sin(a), dx = (p.x - t.x) / t.sx, dy = (p.y - t.y) / t.sy, dz = (p.z - t.z) / t.sz, x = dx * ca - dz * sa, z = dx * sa + dz * ca;
                    foreach (var q in c) { float u = (x - q[0]) / (q[3] + .3f), v = (dy - q[1]) / (q[4] + .3f), w = (z - q[2]) / (q[3] + .3f); if (u * u + v * v + w * w < 1) return true; }
                }
            }
            return false;
        }

        string Prim(FloraKind k, FloraLook l, int shape)
        {
            string name = "flora/" + k.id + "/" + l.Key + "/" + shape;
            if (!made.Add(name)) return name;
            made.Add(name + "_far");
            foreach (bool far in new[] { false, true })
            {
                var f = new FloraShape();
                f.Build(k, l, shape, far);
                if (!far) crowns[name] = f.crown;
                kit.prims[far ? name + "_far" : name] = new[] { new Kit.Part { mesh = Mesh(name, f), mat = mat } };
            }
            return name;
        }

        static Mesh Mesh(string name, FloraShape f)
        {
            var m = new Mesh { name = name };
            if (f.v.Count > 65535) m.indexFormat = IndexFormat.UInt32;
            m.SetVertices(f.v); m.SetNormals(f.n); m.SetUVs(0, f.u); m.SetUVs(1, f.c); m.SetTriangles(f.t, 0);
            m.RecalculateBounds();
            m.UploadMeshData(true);
            return m;
        }

        /// <summary>The far country's trees are the same sorts as the near.</summary>
        public void Beyond(List<Put> far, List<Put> near)
        {
            var some = new List<Put>();
            foreach (var p in near) if (p.prim.StartsWith("flora/", System.StringComparison.Ordinal)) some.Add(p);
            if (some.Count < 3) return;
            for (int i = 0; i < far.Count; i++) { var p = far[i]; var q = some[(int)(Land.Hash(i, 9) * some.Count) % some.Count]; p.prim = q.prim; p.sx = p.sy = p.sz = q.sx; far[i] = p; }
        }

        /// <summary>These patches are what is shown now: the beds of the rest go, and theirs are made over the next frames.</summary>
        public void Show(List<Patch> shown)
        {
            foreach (var m in old) Gone(m);
            old.Clear();
            var keep = new HashSet<string>();
            todo.Clear();
            foreach (var p in shown) { string k = Mirror.PatchKey(p.x0, p.y0); keep.Add(k); if (p.flora != null) todo.Enqueue(k); }
            foreach (var k in new List<string>(beds.Keys)) if (!keep.Contains(k)) { Gone(beds[k].mesh); beds.Remove(k); }
        }

        /// <summary>Make a few beds. All of them are looked at again after each setting out, since a house may have come where one was.</summary>
        public void Work(int count)
        {
            while (count > 0 && todo.Count > 0)
            {
                string k = todo.Dequeue();
                if (!land.mirror.patches.TryGetValue(k, out var p) || p.flora == null) continue;
                if (beds.TryGetValue(k, out var b) && ReferenceEquals(b.from, p)) continue;
                if (b != null) Gone(b.mesh);
                beds.Remove(k);
                Lay(k, p);
                count--;
            }
        }

        void Lay(string key, Patch p)
        {
            var all = new FloraShape();
            var mid = new Vector3((p.x0 + p.w * .5f - land.ox) * T, 0, -(p.y0 + p.h * .5f - land.oy) * T);
            for (int j = 0; j < p.h; j++) for (int i = 0; i < p.w; i++)
            {
                int n = j * p.w + i, x = p.x0 + i, y = p.y0 + j;
                var k = n < p.flora.Length ? Kind(p.flora[n]) : null;
                if (k == null || land.Built(x, y) || land.Kept(x, y) || land.mirror.map?.room?.Holds(x, y) == true) continue;
                // a tree tile's own plant is a copy; what is low there is a bush like any other
                if (k.Tall && n < p.objects.Length && p.objects[n] == 1) continue;
                var l = FloraBook.Look(k, year, FloraBook.Own(x, y, 1), FloraBook.Own(x, y, 2));
                if (l == null) continue;
                int shape = (int)(FloraBook.Own(x, y, 3) * 3);
                string name = k.id + l.Key + shape;
                if (!low.TryGetValue(name, out var f)) { low[name] = f = new FloraShape(); f.Build(k, l, shape); }
                float q = (float)FloraBook.Own(x, y, 4), s = .85f + .3f * (float)FloraBook.Own(x, y, 5), a = k.form == "vine" ? 0 : q * 6.283f, X = land.X(x) + (q - .5f) * .5f, Z = land.Z(y) + ((q * 7.3f) % 1 - .5f) * .5f;
                if (n < p.objects.Length && p.objects[n] == 2) { X = land.X(x) + (q < .5f ? -.55f : .55f); Z -= .3f; }
                float ca = Mathf.Cos(a) * s, sa = Mathf.Sin(a) * s, cn = Mathf.Cos(a), sn = Mathf.Sin(a);
                bool pads = k.form == "pads";
                float ground = land.Height(X, Z) - (pads ? .2f : land.Wet(X, Z) * .5f + .02f);
                int b0 = all.v.Count;
                for (int e = 0; e < f.v.Count; e++)
                {
                    var o = f.v[e]; var m = f.n[e];
                    float px = X + o.x * ca + o.z * sa, pz = Z - o.x * sa + o.z * ca;
                    all.v.Add(new Vector3(px - mid.x, ground + o.y * s, pz - mid.z)); all.n.Add(new Vector3(m.x * cn + m.z * sn, m.y, -m.x * sn + m.z * cn));
                }
                all.u.AddRange(f.u); all.c.AddRange(f.c);
                foreach (int e in f.t) all.t.Add(b0 + e);
            }
            if (all.v.Count == 0) { beds[key] = new Bed { from = p }; return; }
            var mesh = Mesh("bed " + key, all);
            var box = mesh.bounds;
            beds[key] = new Bed { from = p, mesh = mesh, at = new[] { Matrix4x4.TRS(mid, Quaternion.identity, Vector3.one) }, box = new Bounds(box.center + mid, box.size + Vector3.one * .3f) };
        }

        public void Draw(Camera cam)
        {
            GeometryUtility.CalculateFrustumPlanes(cam, planes);
            var eye = cam.transform.position;
            foreach (var b in beds.Values)
            {
                if (b.mesh == null) continue;
                float dx = Mathf.Max(0, Mathf.Abs(eye.x - b.box.center.x) - b.box.extents.x), dz = Mathf.Max(0, Mathf.Abs(eye.z - b.box.center.z) - b.box.extents.z), d = Mathf.Sqrt(dx * dx + dz * dz);
                if (d > lowTo || !GeometryUtility.TestPlanesAABB(planes, b.box)) continue;
                Graphics.RenderMeshInstanced(new RenderParams(mat) { worldBounds = b.box, receiveShadows = true, shadowCastingMode = d < shadeTo ? ShadowCastingMode.On : ShadowCastingMode.Off }, b.mesh, 0, b.at);
            }
        }
    }
}
