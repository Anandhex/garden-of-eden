// The land as shapes: one mesh for each patch the server sends, water where it says there is water, the country
// beyond what is loaded, and the grass that grows round whoever walks.
using System.Collections.Generic;
using GardenOfEden.Net;
using UnityEngine;
using UnityEngine.Rendering;

namespace GardenOfEden.World
{
    public class Ground
    {
        const float T = Land.Tile;
        const int Fine = 2;   // points to a tile
        readonly Land land;
        readonly Transform root;
        readonly Material mat, water, blades;
        readonly Dictionary<string, GameObject[]> made = new Dictionary<string, GameObject[]>();
        readonly Queue<string> todo = new Queue<string>();
        readonly HashSet<string> waiting = new HashSet<string>();
        GameObject beyond;
        readonly Mesh blade;
        readonly List<Matrix4x4[]> grass = new List<Matrix4x4[]>();
        Vector3 grassAt = Vector3.one * 1e9f;
        /// <summary>The middle of the place in tiles, where the streets are cobbled; radius 0 when there is none.</summary>
        public Vector3 cobbled;

        public Ground(Land land, Transform root)
        {
            this.land = land; this.root = root;
            mat = Kit.New("EdenGround");
            foreach (var k in new[] { "_GA:ground_grass", "_EA:ground_earth", "_CA:ground_cobble", "_GN:ground_grass_n", "_EN:ground_earth_n", "_CN:ground_cobble_n" })
            {
                var a = k.Split(':');
                mat.SetTexture(a[0], Kit.Pic(a[1]));
            }
            water = Kit.New("EdenWater");
            blades = Kit.New("EdenKit");
            blades.enableInstancing = true;
            blades.EnableKeyword("_GRASS");
            blades.SetTexture("_Map", Kit.Pic("ground_blades"));
            blades.SetVector("_Color", Kit.Lin("#d6f090"));
            blades.SetVector("_Paint", new Vector4(1, 0, 0, .55f));
            blades.SetFloat("_Cull", (float)CullMode.Off);
            blade = Blade();
        }

        public int Waiting => todo.Count;

        public void Dirty(Patch p)
        {
            // a patch's edge leans on its neighbours, so they are done again too
            for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++)
            {
                string k = Mirror.PatchKey(p.x0 + i * Mirror.PATCH, p.y0 + j * Mirror.PATCH);
                if (land.mirror.patches.ContainsKey(k) && waiting.Add(k)) todo.Enqueue(k);
            }
        }

        public void DirtyAll() { foreach (var k in land.mirror.patches.Keys) if (waiting.Add(k)) todo.Enqueue(k); }

        public void Work(int patches)
        {
            while (patches-- > 0 && todo.Count > 0)
            {
                string k = todo.Dequeue();
                waiting.Remove(k);
                if (land.mirror.patches.TryGetValue(k, out var p)) Make(k, p);
            }
        }

        int[] shown;
        /// <summary>Show only this block of patches (x0, y0, x1, y1): the country beyond is laid round it.</summary>
        public void Show(int[] block)
        {
            shown = block;
            foreach (var g in made) Shown(g.Key, g.Value);
        }

        void Shown(string key, GameObject[] g)
        {
            if (shown == null) return;
            int c = key.IndexOf(':'), x = int.Parse(key.Substring(0, c)), y = int.Parse(key.Substring(c + 1));
            bool on = x >= shown[0] && x <= shown[2] && y >= shown[1] && y <= shown[3];
            foreach (var o in g) if (o != null && o.activeSelf != on) o.SetActive(on);
        }

        public void Dispose()
        {
            foreach (var f in root.GetComponentsInChildren<MeshFilter>(true)) Object.Destroy(f.sharedMesh);
            Object.Destroy(blade); Object.Destroy(mat); Object.Destroy(water); Object.Destroy(blades);
        }

        void Make(string key, Patch p)
        {
            int nx = p.w * Fine + 1, ny = p.h * Fine + 1;
            var mid = new Vector3((p.x0 + p.w * .5f - land.ox) * T, 0, -(p.y0 + p.h * .5f - land.oy) * T);
            var v = new Vector3[nx * ny]; var n = new Vector3[nx * ny]; var c = new Color[nx * ny];
            float s = T / Fine;
            bool anyWater = false;
            for (int j = 0; j < ny; j++) for (int i = 0; i < nx; i++)
            {
                float X = (p.x0 - land.ox) * T + i * s, Z = -(p.y0 - land.oy) * T - j * s, wet = land.Wet(X, Z);
                anyWater |= wet > .05f;
                float y = land.Height(X, Z) - wet * .75f;
                v[j * nx + i] = new Vector3(X, y, Z) - mid;
                float dx = land.Height(X + .4f, Z) - land.Height(X - .4f, Z), dz = land.Height(X, Z + .4f) - land.Height(X, Z - .4f);
                n[j * nx + i] = new Vector3(-dx, .8f, -dz).normalized;
                c[j * nx + i] = Cover(X, Z, wet);
            }
            var idx = new int[(nx - 1) * (ny - 1) * 6];
            int q = 0;
            for (int j = 0; j < ny - 1; j++) for (int i = 0; i < nx - 1; i++)
            {
                int a = j * nx + i;   // rows run south, so clockwise from above is a, a+1, below
                idx[q++] = a; idx[q++] = a + 1; idx[q++] = a + nx;
                idx[q++] = a + 1; idx[q++] = a + nx + 1; idx[q++] = a + nx;
            }
            if (!made.TryGetValue(key, out var g))
            {
                made[key] = g = new GameObject[2];
                g[0] = Piece("land " + key, mat, true);
            }
            g[0].transform.localPosition = mid;
            var m = g[0].GetComponent<MeshFilter>().sharedMesh;
            m.Clear();
            m.SetVertices(v); m.SetNormals(n); m.SetColors(c); m.SetTriangles(idx, 0);
            if (g[1] != null) { Object.Destroy(g[1].GetComponent<MeshFilter>().sharedMesh); Object.Destroy(g[1]); g[1] = null; }
            if (anyWater) g[1] = Pond(key, p);
            Shown(key, g);
        }

        GameObject Pond(string key, Patch p)
        {
            var v = new List<Vector3>(); var t = new List<int>();
            for (int j = 0; j < p.h; j++) for (int i = 0; i < p.w; i++)
            {
                bool near = false;
                for (int b = -1; b <= 1 && !near; b++) for (int a = -1; a <= 1; a++) { int g = land.Ground(p.x0 + i + a, p.y0 + j + b); if (g == Land.Water || g == Land.Ford) { near = true; break; } }
                if (!near) continue;
                int k = v.Count;
                for (int e = 0; e < 4; e++)
                {
                    float X = (p.x0 + i + (e == 1 || e == 2 ? 1 : 0) - land.ox) * T, Z = -(p.y0 + j + (e >= 2 ? 1 : 0) - land.oy) * T;
                    v.Add(new Vector3(X, land.Height(X, Z) - .22f, Z));
                }
                t.AddRange(new[] { k, k + 1, k + 2, k, k + 2, k + 3 });
            }
            var o = Piece("water " + key, water, false);
            var m = o.GetComponent<MeshFilter>().sharedMesh;
            m.SetVertices(v); m.SetTriangles(t, 0); m.RecalculateBounds();
            return o;
        }

        GameObject Piece(string name, Material mt, bool shade)
        {
            var o = new GameObject(name);
            o.transform.SetParent(root, false);
            o.AddComponent<MeshFilter>().sharedMesh = new Mesh { name = name };
            var r = o.AddComponent<MeshRenderer>();
            r.sharedMaterial = mt;
            r.shadowCastingMode = ShadowCastingMode.Off;
            r.receiveShadows = shade;
            return o;
        }

        // how much path, cobble, ploughed field and wet bank there is at a point, softened over the tiles round it
        Color Cover(float X, float Z, float wet)
        {
            float fx = X / T - .5f, fy = -Z / T - .5f;
            int bx = Mathf.RoundToInt(fx), by = Mathf.RoundToInt(fy);
            float W = 0, path = 0, cob = 0, field = 0, bank = 0;
            for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++)
            {
                float d = (bx + i - fx) * (bx + i - fx) + (by + j - fy) * (by + j - fy), w = Mathf.Exp(-d / .52f);
                int x = bx + i + land.ox, y = by + j + land.oy, g = land.Ground(x, y);
                W += w;
                bool way = g == Land.Path || g == Land.Road || g == Land.Town || g == Land.Bridge;
                path += w * (way ? 1 : g == Land.Yard || g == Land.Sand ? .78f : 0);
                if (way && cobbled.z > 0) { float r = Mathf.Sqrt((x - cobbled.x) * (x - cobbled.x) + (y - cobbled.y) * (y - cobbled.y) * 1.21f); cob += w * Mathf.Clamp01((cobbled.z - r) / 9f); }
                if (g == Land.Field) field += w;
                if (g == Land.Water || g == Land.Ford || g == Land.Marsh) bank += w * (g == Land.Marsh ? .55f : 1);
            }
            return new Color(path / W, cob / W, field / W, Mathf.Max(bank / W, wet));
        }

        /// <summary>The country past what has been sent, so the world does not end at a table edge. Returns its trees.</summary>
        public void Beyond(int x0, int y0, int x1, int y1, List<Put> trees)
        {
            float L = (x0 - land.ox) * T, R = (x1 + 1 - land.ox) * T, N = -(y0 - land.oy) * T, S = -(y1 + 1 - land.oy) * T;
            var mid = new Vector3((L + R) / 2, 0, (N + S) / 2);
            float hx = (R - L) / 2, hz = (N - S) / 2;
            float High(float X, float Z)
            {
                float dx = Mathf.Max(0, Mathf.Abs(X) - hx), dz = Mathf.Max(0, Mathf.Abs(Z) - hz), o = Mathf.Sqrt(dx * dx + dz * dz), a = Mathf.Atan2(-Z, X);
                float h = land.Height(mid.x + Mathf.Clamp(X, -hx + 1, hx - 1), mid.z + Mathf.Clamp(Z, -hz + 1, hz - 1));
                return h * Mathf.Exp(-o / 40) + h * .6f * (1 - Mathf.Exp(-o / 40)) - .4f + Mathf.Pow(o / 60, 1.5f) * 4 * (.75f + .45f * Mathf.Sin(a * 5 + 1) + .3f * Mathf.Sin(a * 11));
            }
            const int A = 96, B = 30;
            var v = new Vector3[(A + 1) * (B + 1)]; var idx = new List<int>();
            for (int j = 0; j <= B; j++) for (int i = 0; i <= A; i++)
            {
                // rings of the same shape as the loaded land, growing outwards
                float a = i * Mathf.PI * 2 / A, c = Mathf.Cos(a), z = Mathf.Sin(a), edge = Mathf.Min(hx / Mathf.Max(1e-4f, Mathf.Abs(c)), hz / Mathf.Max(1e-4f, Mathf.Abs(z)));
                float r = edge - 3 + 520 * Mathf.Pow(j / (float)B, 1.7f), X = c * r, Z = z * r;
                v[j * (A + 1) + i] = new Vector3(X, High(X, Z), Z);
                if (i == A || j == B) continue;
                int k = j * (A + 1) + i;
                idx.AddRange(new[] { k, k + 1, k + A + 1, k + 1, k + A + 2, k + A + 1 });
            }
            if (beyond == null) beyond = Piece("country beyond", mat, true);
            beyond.transform.localPosition = mid;
            var m = beyond.GetComponent<MeshFilter>().sharedMesh;
            m.Clear();
            m.SetVertices(v); m.SetTriangles(idx, 0); m.SetColors(new Color[v.Length]);
            m.RecalculateNormals(); m.RecalculateBounds();
            trees.Clear();
            for (int i = 0; i < 900; i++)
            {
                float a = Land.Hash(i, 1) * 6.283f, d = hz + 20 + Mathf.Pow(Land.Hash(i, 2), .7f) * 230, X = Mathf.Cos(a) * d * 1.15f, Z = Mathf.Sin(a) * d;
                if (Mathf.Abs(X) < hx + 3 && Mathf.Abs(Z) < hz + 3) continue;
                trees.Add(Layout.Tree(mid.x + X, High(X, Z) - .6f, mid.z + Z, Land.Hash(i, 3)));
            }
        }

        static Mesh Blade()
        {
            var v = new List<Vector3>(); var u = new List<Vector2>(); var n = new List<Vector3>(); var c = new List<Vector3>(); var t = new List<int>();
            for (int k = 0; k < 2; k++)
            {
                float a = k * Mathf.PI / 2, x = Mathf.Cos(a) * .42f, z = Mathf.Sin(a) * .42f;
                int b = v.Count;
                v.AddRange(new[] { new Vector3(-x, 0, -z), new Vector3(x, 0, z), new Vector3(x, .42f, z), new Vector3(-x, .42f, -z) });
                u.AddRange(new[] { new Vector2(0, 0), new Vector2(1, 0), new Vector2(1, 1), new Vector2(0, 1) });
                for (int i = 0; i < 4; i++) { n.Add(Vector3.up); c.Add(Vector3.one); }
                t.AddRange(new[] { b, b + 1, b + 2, b, b + 2, b + 3 });
            }
            var m = new Mesh { name = "blades" };
            m.SetVertices(v); m.SetUVs(0, u); m.SetUVs(1, c); m.SetNormals(n); m.SetTriangles(t, 0);
            return m;
        }

        /// <summary>Grass round a point, where the tile is grass.</summary>
        public void Grow(Vector3 p, bool again)
        {
            if (!again && Vector3.Distance(p, grassAt) < 3) return;
            grassAt = p;
            grass.Clear();
            const float R = 30, st = .55f;
            var l = new List<Matrix4x4>(500);
            int cx = Mathf.RoundToInt(p.x / st), cz = Mathf.RoundToInt(p.z / st), k = Mathf.CeilToInt(R / st), n = 0;
            for (int j = -k; j <= k && n < 9000; j++) for (int i = -k; i <= k && n < 9000; i++)
            {
                int gx = cx + i, gz = cz + j;
                float h1 = Land.Hash(gx, gz), X = (gx + h1 * .9f) * st, Z = (gz + Land.Hash(gz, gx) * .9f) * st, d = Mathf.Sqrt((X - p.x) * (X - p.x) + (Z - p.z) * (Z - p.z));
                if (d > R || h1 > .92f - d / R * .45f) continue;
                int x = land.TileX(X), y = land.TileY(Z), g = land.Ground(x, y);
                if (land.Built(x, y) || land.mirror.map?.room?.Holds(x, y) == true || !(g == Land.Grass || g == Land.Hill || g == Land.Marsh)) continue;
                if (h1 > .35f && (land.Ground(x + 1, y) == Land.Path || land.Ground(x - 1, y) == Land.Path || land.Ground(x, y + 1) == Land.Path || land.Ground(x, y - 1) == Land.Path)) continue;
                float e = (.55f + .75f * Land.Hash(gx * 3, gz)) * (1 - .5f * Mathf.Max(0, d / R - .6f) / .4f);
                l.Add(Matrix4x4.TRS(new Vector3(X, land.Height(X, Z) - .02f, Z), Quaternion.Euler(0, h1 * 1146, 0), Vector3.one * e));
                n++;
                if (l.Count == 500) { grass.Add(l.ToArray()); l.Clear(); }
            }
            if (l.Count > 0) grass.Add(l.ToArray());
        }

        public void Draw()
        {
            var rp = new RenderParams(blades) { worldBounds = new Bounds(grassAt, Vector3.one * 70), receiveShadows = true, shadowCastingMode = ShadowCastingMode.Off };
            foreach (var g in grass) Graphics.RenderMeshInstanced(rp, blade, 0, g);
        }
    }
}
