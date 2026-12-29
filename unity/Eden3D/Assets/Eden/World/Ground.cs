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
        readonly HashSet<Mesh> own = new HashSet<Mesh>();
        readonly Dictionary<string, GameObject[]> made = new Dictionary<string, GameObject[]>();
        readonly Queue<string> todo = new Queue<string>();
        readonly HashSet<string> waiting = new HashSet<string>();
        GameObject beyond;
        readonly Mesh blade, bladeFar;
        List<Matrix4x4[]> grass = new List<Matrix4x4[]>(), grassFar = new List<Matrix4x4[]>(), next = new List<Matrix4x4[]>(), nextFar = new List<Matrix4x4[]>();
        List<Matrix4x4[]> out0 = new List<Matrix4x4[]>(), out1 = new List<Matrix4x4[]>();
        Vector3 grassAt = Vector3.one * 1e9f, farAt = Vector3.one * 1e9f, farNow;
        int farRow = int.MaxValue;
        /// <summary>The middle of the place in tiles, where the streets are cobbled; radius 0 when there is none.</summary>
        public Vector3 cobbled;

        public Ground(Land land, Transform root)
        {
            this.land = land; this.root = root;
            mat = Kit.New("EdenGround");
            Kit.Earth(mat);
            foreach (var k in new[] { "_CA:cobble", "_GN:ground_grass_n", "_EN:ground_earth_n", "_CN:cobble_n", "_GM:ground_grass_m_n", "_EM:ground_earth_m_n", "_CM:cobble_m_n" })
            {
                var a = k.Split(':');
                mat.SetTexture(a[0], Kit.Pic(a[1]));
            }
            water = Kit.New("EdenWater");
            blades = Kit.New("EdenGrass");
            blades.enableInstancing = true;
            Kit.Earth(blades);
            blade = Blade("blades", 46, 2, .185f, .0095f);
            bladeFar = Blade("blades far", 14, 1, .20f, .026f);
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
            // only its own: under the same root hang flags and held things, whose shapes the next place needs too
            foreach (var m in own) Object.Destroy(m);
            own.Clear();
            Object.Destroy(blade); Object.Destroy(bladeFar); Object.Destroy(mat); Object.Destroy(water); Object.Destroy(blades);
        }

        void Make(string key, Patch p)
        {
            int nx = p.w * Fine + 1, ny = p.h * Fine + 1;
            var mid = new Vector3((p.x0 + p.w * .5f - land.ox) * T, 0, -(p.y0 + p.h * .5f - land.oy) * T);
            var v = new Vector3[nx * ny]; var n = new Vector3[nx * ny]; var c = new Color[nx * ny]; var qs = new Vector4[nx * ny]; var foul = new Vector2[nx * ny];
            float s = T / Fine;
            bool anyWater = false;
            for (int j = 0; j < ny; j++) for (int i = 0; i < nx; i++)
            {
                float X = (p.x0 - land.ox) * T + i * s, Z = -(p.y0 - land.oy) * T - j * s, wet = land.Wet(X, Z);
                anyWater |= wet > .05f;
                float y = land.Bare(X, Z) - wet * .75f;
                v[j * nx + i] = new Vector3(X, y, Z) - mid;
                float dx = land.Bare(X + .4f, Z) - land.Bare(X - .4f, Z), dz = land.Bare(X, Z + .4f) - land.Bare(X, Z - .4f);
                n[j * nx + i] = new Vector3(-dx, .8f, -dz).normalized;
                c[j * nx + i] = Cover(X, Z, wet, out qs[j * nx + i], out foul[j * nx + i].x);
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
            m.SetVertices(v); m.SetNormals(n); m.SetColors(c); m.SetUVs(0, qs); m.SetUVs(1, foul); m.SetTriangles(idx, 0);
            if (g[1] != null) { var was = g[1].GetComponent<MeshFilter>().sharedMesh; own.Remove(was); Object.Destroy(was); Object.Destroy(g[1]); g[1] = null; }
            if (anyWater) g[1] = Pond(key, p);
            Shown(key, g);
        }

        GameObject Pond(string key, Patch p)
        {
            var v = new List<Vector3>(); var t = new List<int>(); var f = new List<Vector4>();
            var at = new Dictionary<int, int>();
            int Corner(int x, int y)
            {
                int k = (y - p.y0) * 1000 + x - p.x0;
                if (at.TryGetValue(k, out int n)) return n;
                float X = (x - land.ox) * T, Z = -(y - land.oy) * T;
                at[k] = n = v.Count;
                v.Add(new Vector3(X, land.Bare(X, Z) - .22f, Z));
                f.Add(Flow(x, y));
                return n;
            }
            for (int j = 0; j < p.h; j++) for (int i = 0; i < p.w; i++)
            {
                bool near = false;
                for (int b = -1; b <= 1 && !near; b++) for (int a = -1; a <= 1; a++) { int g = land.Ground(p.x0 + i + a, p.y0 + j + b); if (g == Land.Water || g == Land.Ford) { near = true; break; } }
                if (!near) continue;
                int x = p.x0 + i, y = p.y0 + j;
                int c0 = Corner(x, y), c1 = Corner(x + 1, y), c2 = Corner(x + 1, y + 1), c3 = Corner(x, y + 1);
                t.AddRange(new[] { c0, c1, c2, c0, c2, c3 });
            }
            var o = Piece("water " + key, water, false);
            var m = o.GetComponent<MeshFilter>().sharedMesh;
            m.SetVertices(v); m.SetUVs(0, f.ToArray()); m.SetTriangles(t, 0); m.RecalculateBounds();
            return o;
        }

        // Which way the water runs at the corner of a tile and how fast (x east, z north, metres a second), how far from the bank it is (0 to 1), how white.
        // The water round about is long one way and narrow the other: it runs the long way, south and east rather than back.
        Vector4 Flow(int x, int y)
        {
            float n = 0, mx = 0, my = 0, xx = 0, yy = 0, xy = 0, near = 0, all = 0, lo = 1e9f, hi = -1e9f, stone = 0;
            const int R = 5;
            for (int j = -R; j < R; j++) for (int i = -R; i < R; i++)
            {
                int g = land.Ground(x + i, y + j);
                bool wet = g == Land.Water || g == Land.Ford;
                float a = i + .5f, b = j + .5f, d = a * a + b * b;
                if (d < 5.5f) { all++; if (wet) near++; }
                if (d < 3 && land.Object(x + i, y + j) == 2) stone = .5f;
                if (g == Land.Ford && d < 3) stone = Mathf.Max(stone, .35f);
                if (!wet || d > R * R) continue;
                n++; mx += a; my += b; xx += a * a; yy += b * b; xy += a * b;
                if (d < 9) { float h = land.High(x + i, y + j, x, y); lo = Mathf.Min(lo, h); hi = Mathf.Max(hi, h); }
            }
            if (n < 2) return new Vector4(0, 0, 0, 0);
            mx /= n; my /= n; xx = xx / n - mx * mx; yy = yy / n - my * my; xy = xy / n - mx * my;
            float tr = xx + yy, s = Mathf.Sqrt((xx - yy) * (xx - yy) + 4 * xy * xy), ang = .5f * Mathf.Atan2(2 * xy, xx - yy), ax = Mathf.Cos(ang), ay = Mathf.Sin(ang);
            float to = ax * .55f + ay * .83f, speed = Mathf.Clamp01(s / Mathf.Max(tr, .01f) * 1.5f) * Mathf.Clamp(to * 2.2f, -1, 1), steep = Mathf.Clamp01((hi - lo) / 1.2f);
            speed *= .75f + .9f * steep;
            return new Vector4(ax * speed, -ay * speed, Mathf.Clamp01((near / Mathf.Max(all, 1) - .42f) / .58f), Mathf.Max(stone, steep));
        }

        GameObject Piece(string name, Material mt, bool shade)
        {
            var o = new GameObject(name);
            o.transform.SetParent(root, false);
            var m = new Mesh { name = name };
            own.Add(m);
            o.AddComponent<MeshFilter>().sharedMesh = m;
            var r = o.AddComponent<MeshRenderer>();
            r.sharedMaterial = mt;
            r.shadowCastingMode = ShadowCastingMode.Off;
            r.receiveShadows = shade;
            return o;
        }

        // how much path, cobble, ploughed field and wet bank there is at a point, softened over the tiles round it
        Color Cover(float X, float Z, float wet, out Vector4 skin, out float foul)
        {
            float fx = X / T - .5f, fy = -Z / T - .5f;
            int bx = Mathf.RoundToInt(fx), by = Mathf.RoundToInt(fy);
            float W = 0, path = 0, cob = 0, field = 0, bank = 0, muck = 0;
            skin = Vector4.zero;
            for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++)
            {
                float d = (bx + i - fx) * (bx + i - fx) + (by + j - fy) * (by + j - fy), w = Mathf.Exp(-d / .52f);
                int x = bx + i + land.ox, y = by + j + land.oy, g = land.Ground(x, y);
                W += w;
                var own = Lands.Skin(g); skin += new Vector4(own.x * own.w, own.y * own.w, own.z * own.w, own.w) * w;
                bool way = g == Land.Path || g == Land.Road || g == Land.Town || g == Land.Bridge;
                path += w * (way ? 1 : g == Land.Yard ? .78f : land.Worn(x, y));
                muck += w * land.Muck(x, y, way);
                if (g == Land.Town) cob += w;   // a street the place has had laid with stone (N135)
                else if (way && cobbled.z > 0) { float r = Mathf.Sqrt((x - cobbled.x) * (x - cobbled.x) + (y - cobbled.y) * (y - cobbled.y) * 1.21f); cob += w * Mathf.Clamp01((cobbled.z - r) / 9f); }
                if (g == Land.Field) field += w;
                if (g == Land.Water || g == Land.Ford || g == Land.Marsh) bank += w * (g == Land.Marsh ? .55f : 1);
            }
            skin /= W; foul = muck / W;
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
                float h = land.Bare(mid.x + Mathf.Clamp(X, -hx + 1, hx - 1), mid.z + Mathf.Clamp(Z, -hz + 1, hz - 1));
                return h * Mathf.Exp(-o / 40) + h * .6f * (1 - Mathf.Exp(-o / 40)) - .4f + Mathf.Pow(o / 60, 1.5f) * 4 * (.75f + .45f * Mathf.Sin(a * 5 + 1) + .3f * Mathf.Sin(a * 11)) + Peaks(mid.x + X, mid.z + Z) * Mathf.Clamp01((o - 90) / 260) * 74;
            }
            const int A = 180, B = 44;
            var v = new Vector3[(A + 1) * (B + 1)]; var qs = new Vector4[v.Length]; var idx = new List<int>();
            for (int j = 0; j <= B; j++) for (int i = 0; i <= A; i++)
            {
                // rings of the same shape as the loaded land, growing outwards
                float a = i * Mathf.PI * 2 / A, c = Mathf.Cos(a), z = Mathf.Sin(a), edge = Mathf.Min(hx / Mathf.Max(1e-4f, Mathf.Abs(c)), hz / Mathf.Max(1e-4f, Mathf.Abs(z)));
                float r = edge - 3 + 520 * Mathf.Pow(j / (float)B, 1.7f), X = c * r, Z = z * r;
                v[j * (A + 1) + i] = new Vector3(X, High(X, Z), Z);
                // what covers the ground at the edge goes on past it
                Cover(mid.x + Mathf.Clamp(X, -hx + 1, hx - 1), mid.z + Mathf.Clamp(Z, -hz + 1, hz - 1), 0, out qs[j * (A + 1) + i], out _);
                if (i == A || j == B) continue;
                int k = j * (A + 1) + i;
                idx.AddRange(new[] { k, k + 1, k + A + 1, k + 1, k + A + 2, k + A + 1 });
            }
            if (beyond == null) beyond = Piece("country beyond", mat, true);
            beyond.transform.localPosition = mid;
            var m = beyond.GetComponent<MeshFilter>().sharedMesh;
            m.Clear();
            m.SetVertices(v); m.SetTriangles(idx, 0); m.SetColors(new Color[v.Length]); m.SetUVs(0, qs); m.SetUVs(1, new Vector2[v.Length]);
            m.RecalculateNormals(); m.RecalculateBounds();
            trees.Clear();
            // as many trees as this land has: a wood goes on, a desert stays empty
            int wood = 0, all = 0;
            for (int y = y0; y <= y1; y += 2) for (int x = x0; x <= x1; x += 2) { all++; if (land.Object(x, y) == 1) wood++; }
            int many = Mathf.RoundToInt(900 * Mathf.Clamp(wood / (float)Mathf.Max(1, all) / .05f, .02f, 1));
            for (int i = 0; i < many; i++)
            {
                float a = Land.Hash(i, 1) * 6.283f, d = hz + 20 + Mathf.Pow(Land.Hash(i, 2), .7f) * 230, X = Mathf.Cos(a) * d * 1.15f, Z = Mathf.Sin(a) * d;
                if (Mathf.Abs(X) < hx + 3 && Mathf.Abs(Z) < hz + 3) continue;
                trees.Add(Layout.Tree(mid.x + X, High(X, Z) - .6f, mid.z + Z, Land.Hash(i, 3)));
            }
        }

        // ridges with sharp backs, for the mountains far off
        static float Peaks(float x, float z)
        {
            float Noise(float a, float b)
            {
                int i = Mathf.FloorToInt(a), j = Mathf.FloorToInt(b);
                float u = Land.Ease(a - i), v = Land.Ease(b - j);
                return Land.Mix(Land.Mix(Land.Hash(i, j), Land.Hash(i + 1, j), u), Land.Mix(Land.Hash(i, j + 1), Land.Hash(i + 1, j + 1), u), v);
            }
            float s = 0, w = 1, k = 1 / 130f, all = 0, was = 1;
            for (int q = 0; q < 4; q++) { float r = 1 - Mathf.Abs(Noise(x * k + q * 9, z * k) * 2 - 1); r *= r; s += r * w * was; all += w; was = r; w *= .5f; k *= 2.1f; }
            return Mathf.Max(0, s / all - .12f) * 1.4f;
        }

        // one tuft: thin bent strips that stand in a ring and lean outwards
        static Mesh Blade(string name, int count, int steps, float high, float wide)
        {
            var v = new List<Vector3>(); var u = new List<Vector2>(); var n = new List<Vector3>(); var t = new List<int>();
            for (int k = 0; k < count; k++)
            {
                float a = k * 2.4f, r = .02f + .36f * Mathf.Sqrt((k + .5f) / count), h = high * (.45f + .95f * Land.Hash(k, 5)), lean = high * (.25f + .85f * Land.Hash(k, 6)), q = Land.Hash(k, 7);
                var at = new Vector3(Mathf.Cos(a) * r, 0, Mathf.Sin(a) * r);
                var to = new Vector3(Mathf.Cos(a + q * 2 - 1), 0, Mathf.Sin(a + q * 2 - 1));
                var side = new Vector3(-to.z, 0, to.x) * wide;
                int b = v.Count;
                for (int s = 0; s <= steps; s++)
                {
                    float e = s / (float)steps, w = 1 - e * e * .7f;
                    var c = at + to * (lean * e * e) + Vector3.up * (h * (e - .12f * e * e));
                    if (s == steps) { v.Add(c); u.Add(new Vector2(q, 1)); n.Add(to); break; }
                    v.Add(c - side * w * .5f); v.Add(c + side * w * .5f); u.Add(new Vector2(q, e)); u.Add(new Vector2(q, e)); n.Add(to); n.Add(to);
                    if (s < steps - 1) t.AddRange(new[] { b + s * 2, b + s * 2 + 2, b + s * 2 + 1, b + s * 2 + 1, b + s * 2 + 2, b + s * 2 + 3 });
                    else t.AddRange(new[] { b + s * 2, b + s * 2 + 2, b + s * 2 + 1 });
                }
            }
            var m = new Mesh { name = name };
            m.SetVertices(v); m.SetUVs(0, u); m.SetNormals(n); m.SetTriangles(t, 0);
            return m;
        }

        // a soft number from 0 to 1 that changes over some metres: where grass stands in drifts
        static float Drift(float x, float z)
        {
            int i = Mathf.FloorToInt(x), j = Mathf.FloorToInt(z); float u = Land.Ease(x - i), v = Land.Ease(z - j);
            return Land.Mix(Land.Mix(Land.Hash(i, j), Land.Hash(i + 1, j), u), Land.Mix(Land.Hash(i, j + 1), Land.Hash(i + 1, j + 1), u), v);
        }

        LandLook LookAt(int x, int y) => Lands.Of(land.mirror.PatchAt(x, y)?.land);

        bool Grassy(int x, int y)
        {
            return !land.Built(x, y) && !land.Trodden(x, y) && land.mirror.map?.room?.Holds(x, y) != true && Land.Green(land.Ground(x, y));
        }

        bool Steep(float X, float Z) => Mathf.Abs(land.Bare(X + .5f, Z) - land.Bare(X - .5f, Z)) + Mathf.Abs(land.Bare(X, Z + .5f) - land.Bare(X, Z - .5f)) > .75f;

        readonly List<Matrix4x4> l = new List<Matrix4x4>(500), lf = new List<Matrix4x4>(500);
        int nearRow = int.MaxValue, tufts;
        /// <summary>Grass round a point, where the tile is grass: every tuft near by, and thinner, broader ones as far as the eye picks them out.
        /// A few rows are done a frame, so that walking has no stops in it; the old stands until the new is done.</summary>
        public void Grow(Vector3 at, bool again)
        {
            Afar(at, again);
            const float R = Near, st = .42f; int k = Mathf.CeilToInt(R / st);
            if (again || Vector3.Distance(at, grassAt) >= 3 && nearRow > k) { grassAt = at; nearRow = -k; tufts = 0; next.Clear(); nextFar.Clear(); l.Clear(); lf.Clear(); }
            if (nearRow > k) return;
            var p = grassAt;
            int cx = Mathf.RoundToInt(p.x / st), cz = Mathf.RoundToInt(p.z / st);
            for (int rows = 12; rows > 0 && nearRow <= k; rows--, nearRow++) for (int i = -k, j = nearRow; i <= k && tufts < 14000; i++)
            {
                int gx = cx + i, gz = cz + j;
                float h1 = Land.Hash(gx, gz), X = (gx + h1 * .9f) * st, Z = (gz + Land.Hash(gz, gx) * .9f) * st, d = Mathf.Sqrt((X - p.x) * (X - p.x) + (Z - p.z) * (Z - p.z));
                if (d > R || h1 > .92f - d / R * .45f) continue;
                int x = land.TileX(X), y = land.TileY(Z);
                if (!Grassy(x, y) || land.Kept(x, y) || land.Worn(x, y) > 0 && h1 > .12f) continue;
                var look = LookAt(x, y);
                if (look.thick < 1 && Land.Hash(gx + 7, gz * 3) > look.thick) continue;
                bool edge = land.Ground(x + 1, y) == Land.Path || land.Ground(x - 1, y) == Land.Path || land.Ground(x, y + 1) == Land.Path || land.Ground(x, y - 1) == Land.Path;
                // none on rock, less where it is trodden
                if (h1 > .35f && edge || Steep(X, Z)) continue;
                float drift = Drift(X * .14f + 3, Z * .14f), e = (.6f + .75f * Land.Hash(gx * 3, gz)) * (1 - .45f * Mathf.Max(0, d / R - .55f) / .45f), tall = e * Mathf.Lerp(.8f, look.tall * (.7f + 1.1f * drift * drift), edge ? .3f : 1);
                var some = d < 13 ? l : lf;
                some.Add(Matrix4x4.TRS(new Vector3(X, land.Bare(X, Z) - .02f, Z), Quaternion.Euler(0, h1 * 1146, 0), new Vector3(e, tall, e)));
                tufts++;
                if (some.Count == 500) { (d < 13 ? next : nextFar).Add(some.ToArray()); some.Clear(); }
            }
            if (nearRow <= k) return;
            if (l.Count > 0) next.Add(l.ToArray());
            if (lf.Count > 0) nextFar.Add(lf.ToArray());
            (grass, next) = (next, grass); (grassFar, nextFar) = (nextFar, grassFar);
        }

        const float Near = 34, Out = 84;
        readonly List<Matrix4x4> some1 = new List<Matrix4x4>(500);
        /// <summary>The far grass, a few rows a frame, so that no one frame pays for it. The old stands until the new is done.</summary>
        void Afar(Vector3 p, bool again)
        {
            const float st = 1.05f; int k = Mathf.CeilToInt(Out / st);
            if (again || Vector3.Distance(p, farAt) > 9 && farRow > k) { farAt = farNow = p; farRow = -k; out1.Clear(); some1.Clear(); }
            if (farRow > k) return;
            int cx = Mathf.RoundToInt(farNow.x / st), cz = Mathf.RoundToInt(farNow.z / st);
            for (int rows = 8; rows > 0 && farRow <= k; rows--, farRow++) for (int i = -k; i <= k; i++)
            {
                int gx = cx + i, gz = cz + farRow;
                float h1 = Land.Hash(gx, gz + 5), X = (gx + h1 * .9f) * st, Z = (gz + Land.Hash(gz, gx + 5) * .9f) * st, d = Mathf.Sqrt((X - farNow.x) * (X - farNow.x) + (Z - farNow.z) * (Z - farNow.z));
                // it begins inside the near grass, which moves on before this does
                if (d > Out || d < Near - 9 || Land.Hash(gx * 5, gz) > .95f - .45f * (d - Near) / (Out - Near)) continue;
                int x = land.TileX(X), y = land.TileY(Z);
                if (!Grassy(x, y)) continue;
                var look = LookAt(x, y);
                if (look.thick < 1 && Land.Hash(gx + 7, gz * 3) > look.thick || Steep(X, Z)) continue;
                float drift = Drift(X * .14f + 3, Z * .14f), e = (1.1f + .6f * h1) * (1 - .5f * Mathf.Max(0, d / Out - .6f) / .4f);
                some1.Add(Matrix4x4.TRS(new Vector3(X, land.Bare(X, Z) - .03f, Z), Quaternion.Euler(0, h1 * 1146, 0), new Vector3(e * 1.7f, e * .75f * look.tall * (.7f + 1.1f * drift * drift), e * 1.7f)));
                if (some1.Count == 500) { out1.Add(some1.ToArray()); some1.Clear(); }
            }
            if (farRow <= k) return;
            if (some1.Count > 0) out1.Add(some1.ToArray());
            (out0, out1) = (out1, out0);
        }

        public void Draw()
        {
            var rp = new RenderParams(blades) { worldBounds = new Bounds(grassAt, Vector3.one * 2 * (Out + 10)), receiveShadows = true, shadowCastingMode = ShadowCastingMode.Off };
            foreach (var g in grass) Graphics.RenderMeshInstanced(rp, blade, 0, g);
            foreach (var g in grassFar) Graphics.RenderMeshInstanced(rp, bladeFar, 0, g);
            foreach (var g in out0) Graphics.RenderMeshInstanced(rp, bladeFar, 0, g);
        }
    }
}
