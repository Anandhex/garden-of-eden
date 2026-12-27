// Where the land is steep it is rock: pieces of cliff (Tools/world/make.py) are set into the slope, boulders lie at the foot, ivy hangs over the edge,
// and here and there, where a high face stands over water, a stream comes down it.
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

namespace GardenOfEden.World
{
    public class Crags
    {
        const float T = Land.Tile;
        readonly Land land;
        readonly Transform root;
        readonly Material fall;
        readonly List<GameObject> falls = new List<GameObject>();
        /// <summary>Where falling water lands: x, y, z, and how far its mist reaches.</summary>
        public readonly List<Vector4> spray = new List<Vector4>();
        struct Face { public float x, z, dx, dz, drop, h; public int tx, ty; }

        public Crags(Land land, Transform root) { this.land = land; this.root = root; fall = Kit.New("EdenFall"); }
        public void Dispose() { foreach (var o in falls) Gone(o); falls.Clear(); Object.Destroy(fall); }
        static void Gone(GameObject o) { if (o == null) return; Object.Destroy(o.GetComponent<MeshFilter>().sharedMesh); Object.Destroy(o); }

        bool Kept(int x, int y)
        {
            for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++)
            {
                int g = land.Ground(x + i, y + j);
                if (land.Built(x + i, y + j) || g == Land.Path || g == Land.Road || g == Land.Town || g == Land.Bridge || g == Land.Yard || g == Land.Ford) return true;
            }
            return false;
        }

        /// <summary>Set the rocks of this block of patches (x0, y0, x1, y1).</summary>
        public void Set(int[] now, List<Put> puts, List<float[]> solid)
        {
            const int P = Net.Mirror.PATCH;
            foreach (var o in falls) Gone(o);
            falls.Clear(); spray.Clear();
            var faces = new List<Face>();
            int x0 = now[0] * P + 2, y0 = now[1] * P + 2, x1 = now[2] * P + P - 3, y1 = now[3] * P + P - 3;
            float H(int x, int y) => land.High(x, y, x, y);
            for (int y = y0; y <= y1; y++) for (int x = x0; x <= x1; x++)
            {
                // how far it falls over three metres, and which way (dx east, dz north)
                float gx = (H(x - 1, y) - H(x + 1, y)), gz = (H(x, y + 1) - H(x, y - 1)), d = Mathf.Sqrt(gx * gx + gz * gz);
                if (d < 2.1f || Kept(x, y)) continue;
                // a high sheer face takes several, one over the other
                int rows = Mathf.Clamp(Mathf.CeilToInt(d / 2.6f), 1, 9);
                for (int q = 0; q < rows; q++)
                {
                    float t = (q + .5f) / rows - .5f;
                    faces.Add(new Face { x = land.X(x) - gx / d * t * 3, z = land.Z(y) - gz / d * t * 3, dx = gx / d, dz = gz / d, drop = d, h = H(x, y) + d * t, tx = x, ty = y + q * 977 });
                }
            }
            // the steepest first; each piece keeps the others off, more along the face than up it
            faces.Sort((a, b) => (b.drop + Land.Hash(b.tx, b.ty) * 1.5f).CompareTo(a.drop + Land.Hash(a.tx, a.ty) * 1.5f));
            var by = new Dictionary<Vector2Int, List<Face>>();
            foreach (var f in faces)
            {
                var c = new Vector2Int(Mathf.FloorToInt(f.x / 8), Mathf.FloorToInt(f.z / 8));
                bool room = true;
                for (int j = -1; j <= 1 && room; j++) for (int i = -1; i <= 1 && room; i++)
                    if (by.TryGetValue(new Vector2Int(c.x + i, c.y + j), out var l))
                        foreach (var q in l)
                        {
                            float ex = f.x - q.x, ez = f.z - q.z, along = ex * -f.dz + ez * f.dx, up = f.h - q.h;
                            if (along * along / 30 + up * up / 8 + (ex * ex + ez * ez) / 90 < 1) { room = false; break; }
                        }
                if (!room) continue;
                if (!by.TryGetValue(c, out var some)) by[c] = some = new List<Face>();
                some.Add(f);
                float r = Land.Hash(f.tx, f.ty), s = Mathf.Clamp(.56f + f.drop * .10f, .7f, 1.3f) * (.9f + .25f * r), yaw = Mathf.Atan2(f.dx, f.dz) * Mathf.Rad2Deg + (r - .5f) * 26;
                // set back into the slope, with its foot under the ground before it
                float px = f.x - f.dx * .5f * s, pz = f.z - f.dz * .5f * s, foot = Mathf.Max(f.h - 2.1f * s, land.Height(f.x + f.dx * 1.7f, f.z + f.dz * 1.7f)), tall = s * (1 + .25f * Land.Hash(f.ty, f.tx));
                // its top no higher than the ground behind it
                foot = Mathf.Min(foot, land.Height(f.x - f.dx * 2.4f, f.z - f.dz * 2.4f) + .10f - 3.6f * tall);
                // no wider than the slope it leans on, or its ends would hang in the air
                float wide = 1;
                foreach (float w in new[] { 1f, .78f, .58f, .42f })
                {
                    wide = w;
                    bool held = true;
                    foreach (float e in new[] { -4.6f * s * w, 4.6f * s * w }) if (land.Height(f.x - f.dx * 2.2f * s - f.dz * e, f.z - f.dz * 2.2f * s + f.dx * e) < foot + 1.6f * tall) held = false;
                    if (held) break;
                }
                puts.Add(new Put { prim = "cliff_" + "abcd"[(int)(r * 4) % 4], x = px, y = foot - .7f * s, z = pz, yaw = yaw, sx = s * wide, sy = tall, sz = s });
                solid.Add(new[] { px, pz, 1.7f * s, 0, Layout.Rock });
                float r2 = Land.Hash(f.tx, f.ty + 7), r3 = Land.Hash(f.tx + 5, f.ty);
                bool low = f.h - land.Height(f.x + f.dx * 2.2f, f.z + f.dz * 2.2f) < 3;
                if (r2 < .55f && low)
                {
                    float bx = f.x + f.dx * (2.6f + r3 * 2) - f.dz * (r3 - .5f) * 6, bz = f.z + f.dz * (2.6f + r3 * 2) + f.dx * (r3 - .5f) * 6, k = .45f + r3 * .9f;
                    if (!Kept(land.TileX(bx), land.TileY(bz))) { puts.Add(new Put { prim = "boulder_" + "abc"[(int)(r3 * 3) % 3], x = bx, y = land.Height(bx, bz) - land.Wet(bx, bz) * .4f, z = bz, yaw = r2 * 700, sx = k, sy = k, sz = k }); solid.Add(new[] { bx, bz, k * .9f, 0, Layout.Rock }); }
                }
                if (r2 > .62f && f.drop > 2.6f)
                    puts.Add(new Put { prim = r2 > .8f ? "ivy_hang_a" : "ivy_hang_b", x = px + f.dx * 1.0f * s, y = foot + 3.1f * tall, z = pz + f.dz * 1.0f * s, yaw = yaw, sx = 1.2f, sy = 1.3f, sz = 1.4f });
            }
            Falls(x0, y0, x1, y1, H, solid);
        }

        // a stream comes over the highest edges above water, never two close together
        void Falls(int x0, int y0, int x1, int y1, System.Func<int, int, float> H, List<float[]> solid)
        {
            var at = new List<(float score, int x, int y, int dx, int dy, float high, int run)>();
            for (int y = y0; y <= y1; y++) for (int x = x0; x <= x1; x++)
            {
                if (land.Ground(x, y) != Land.Water) continue;
                for (int w = 0; w < 4; w++)
                {
                    int dx = w == 0 ? 1 : w == 1 ? -1 : 0, dy = w == 2 ? 1 : w == 3 ? -1 : 0;
                    if (land.Ground(x + dx, y + dy) == Land.Water) continue;
                    float h0 = H(x, y), best = 0; int run = 0;
                    for (int q = 1; q <= 5; q++) { int ax = x + dx * q, ay = y + dy * q; if (ax < x0 - 2 || ay < y0 - 2 || ax > x1 + 2 || ay > y1 + 2 || Kept(ax, ay)) { best = 0; break; } float h = H(ax, ay) - h0; if (h > best * 1.12f + .2f) { best = h; run = q; } }
                    if (best > 5) at.Add((best * (.7f + .6f * Land.Hash(x, y)), x, y, dx, dy, best, run));
                }
            }
            at.Sort((a, b) => b.score.CompareTo(a.score));
            foreach (var f in at)
            {
                if (falls.Count >= 4) break;
                float X = land.X(f.x), Z = land.Z(f.y);
                bool near = false;
                foreach (var q in spray) if (new Vector2(q.x - X, q.z - Z).magnitude < 75) near = true;
                if (near) continue;
                float base_ = land.Height(X, Z) - .25f, wide = 2.2f + f.high * .13f;
                falls.Add(Sheet(X, Z, f.dx, -f.dy, f.high, f.run * T, wide));
                spray.Add(new Vector4(X, base_ + .6f, Z, 2.6f + f.high * .22f));
                solid.Add(new[] { X, Z, 1f });
            }
        }

        // three sheets of water, one before the other: over the edge, out, and down. (bx, bz) points back up the slope.
        GameObject Sheet(float X, float Z, float bx, float bz, float high, float run, float wide)
        {
            const int A = 8, B = 26;
            var v = new List<Vector3>(); var u = new List<Vector4>(); var t = new List<int>();
            float sx = -bz, sz = bx, y0 = land.Height(X, Z) - .25f;
            for (int s = 0; s < 3; s++)
            {
                float w = wide * (1 - s * .24f), side = (s - 1) * wide * .13f * (s == 0 ? 0 : 1);
                int k0 = v.Count;
                for (int j = 0; j <= B; j++) for (int i = 0; i <= A; i++)
                {
                    float q = j / (float)B, a = i / (float)A - .5f, back, y, fallen;
                    if (j < 4) { float e = j / 4f; back = run + 2.2f * (1 - e) - .1f; y = high + .12f - .10f * e * e; fallen = e * 2.2f; }
                    else
                    {
                        // thrown a little way out, then straight down, clear of the rock behind
                        float e = (j - 4) / (float)(B - 4); y = high * (1 - e) + .02f; back = Mathf.Lerp(run - .1f, .45f, Mathf.Pow(e, .42f)); fallen = 2.2f + high * e;
                        float rock = 0; for (float z = 0; z < run + 1; z += .4f) if (land.Height(X + bx * z, Z + bz * z) - y0 > y - .1f) { rock = z; break; }
                        if (rock > 0) back = Mathf.Min(back, rock - .25f);
                    }
                    back -= s * .22f * Mathf.Clamp01(q * 3) + (.25f - a * a) * .5f * q;
                    float across = a * w * (1 + .30f * q) + side;
                    v.Add(new Vector3(bx * back + sx * across, y, bz * back + sz * across));
                    u.Add(new Vector4(i / (float)A, fallen, q, s));
                    if (i == A || j == B) continue;
                    int k = k0 + j * (A + 1) + i;
                    t.AddRange(new[] { k, k + A + 1, k + 1, k + 1, k + A + 1, k + A + 2 });
                }
            }
            var m = new Mesh { name = "fall" };
            m.SetVertices(v); m.SetUVs(0, u.ToArray()); m.SetTriangles(t, 0); m.RecalculateNormals(); m.RecalculateBounds();
            var o = new GameObject("fall");
            o.transform.SetParent(root, false);
            o.transform.localPosition = new Vector3(X, y0, Z);
            o.AddComponent<MeshFilter>().sharedMesh = m;
            var r = o.AddComponent<MeshRenderer>();
            r.sharedMaterial = fall;
            r.shadowCastingMode = ShadowCastingMode.Off;
            return o;
        }

        readonly Vector4[] four = new Vector4[4];
        /// <summary>The four nearest places where water throws up mist.</summary>
        public Vector4[] Nearest(Vector3 p)
        {
            spray.Sort((a, b) => (new Vector2(a.x - p.x, a.z - p.z).magnitude).CompareTo(new Vector2(b.x - p.x, b.z - p.z).magnitude));
            for (int i = 0; i < 4; i++) four[i] = i < spray.Count ? spray[i] : Vector4.zero;
            return four;
        }
    }
}
