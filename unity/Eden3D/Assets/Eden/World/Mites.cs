// The small life in the air that nobody counts: butterflies over the grass by day, dragonflies along the water, fireflies on warm nights. How many
// there are is the land's (Lands). They are weather more than animals: every beast and bird is the server's, and comes through Folk.
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

namespace GardenOfEden.World
{
    public class Mites
    {
        const float Cell = 5, Reach = 24;
        static readonly string[] Wings = { "#f4f0dc", "#e8c840", "#e07830", "#6c9ce0", "#a04a34", "#f0e8a0" };
        readonly Land land;
        readonly Material mat, spark;
        readonly Mesh[] wing = new Mesh[6];
        readonly Mesh dart, dot;
        readonly List<Matrix4x4>[] flies = new List<Matrix4x4>[6];
        readonly List<Matrix4x4> darts = new List<Matrix4x4>(), dots = new List<Matrix4x4>();
        Vector3 at;

        public Mites(Land land)
        {
            this.land = land;
            Material Plain(Vector4 glow)
            {
                var m = Kit.New("EdenKit");
                m.enableInstancing = true;
                m.SetVector("_Color", Vector4.one); m.SetVector("_Emis", glow); m.SetVector("_Paint", new Vector4(0, 0, 0, .5f)); m.SetFloat("_Cull", (float)CullMode.Off);
                return m;
            }
            mat = Plain(Vector4.zero); spark = Plain(new Vector4(1.6f, 2.4f, .5f, 1));
            for (int i = 0; i < 6; i++)
            {
                Vector3 c = Kit.Lin(Wings[i]);
                // one side's two wings, hinged on the middle line: the other side is the same turned over
                wing[i] = Shape("wing", new[] { 0, .006f, .012f, .05f, .012f, .05f, .062f, .008f, .016f, 0, .006f, -.012f, .044f, 0, -.012f, .034f, 0, -.046f, .006f, 0, -.022f }, new[] { c * .5f, c, c * .55f, c * .8f, c * .5f, c, c * .7f, c * .8f }, new[] { 0, 1, 2, 0, 2, 3, 4, 5, 6 });
                flies[i] = new List<Matrix4x4>();
            }
            Vector3 blue = Kit.Lin("#2f7fa8"), clear = Kit.Lin("#cfdde0");
            dart = Shape("dart", new[] { -.004f, 0, .03f, .004f, 0, .03f, 0, .002f, -.05f, .002f, .003f, .016f, .055f, .004f, .026f, .052f, .004f, .012f, -.002f, .003f, .016f, -.055f, .004f, .026f, -.052f, .004f, .012f, .002f, .003f, .006f, .048f, .004f, .002f, .044f, .004f, -.010f, -.002f, .003f, .006f, -.048f, .004f, .002f, -.044f, .004f, -.010f },
                new[] { blue, blue, blue * .6f, clear, clear, clear, clear, clear, clear, clear, clear, clear, clear, clear, clear }, new[] { 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14 });
            dot = Kit.Boxes("spark", new Vector3(-.011f, -.011f, -.011f), new Vector3(.011f, .011f, .011f));
        }

        static Mesh Shape(string name, float[] p, Vector3[] c, int[] t)
        {
            var v = new List<Vector3>(); var n = new List<Vector3>(); var u = new List<Vector2>(); var k = new List<Vector3>();
            for (int i = 0; i + 2 < p.Length; i += 3) { v.Add(new Vector3(p[i], p[i + 1], p[i + 2])); n.Add(Vector3.up); u.Add(Vector2.zero); k.Add(c[i / 3]); }
            var m = new Mesh { name = name };
            m.SetVertices(v); m.SetNormals(n); m.SetUVs(0, u); m.SetUVs(1, k); m.SetTriangles(t, 0);
            return m;
        }

        public void Dispose() { foreach (var m in wing) Object.Destroy(m); Object.Destroy(dart); Object.Destroy(dot); Object.Destroy(mat); Object.Destroy(spark); }

        /// <summary>Where each is now. `year`: 0 the first day of spring.</summary>
        public void Frame(Vector3 me, LandLook look, Day day, double year, bool indoors)
        {
            at = me;
            foreach (var l in flies) l.Clear();
            darts.Clear(); dots.Clear();
            if (indoors || day.snow > 0 || day.dull > .5f) return;
            bool light = day.night < .25f, warm = year > .04 && year < .66, hot = year > .17 && year < .55;
            if (light ? !warm : !(hot && day.night > .5f)) return;
            float now = Time.time;
            int cx = Mathf.FloorToInt(me.x / Cell), cz = Mathf.FloorToInt(me.z / Cell), k = Mathf.CeilToInt(Reach / Cell);
            for (int j = -k; j <= k; j++) for (int i = -k; i <= k; i++) for (int s = 0; s < 3; s++)
            {
                int gx = cx + i, gz = cz + j;
                float r = Land.Hash(gx * 3 + s, gz), q = Land.Hash(gz, gx * 3 + s + 1), a = q * 40;
                float X = (gx + r) * Cell, Z = (gz + q) * Cell;
                if ((X - me.x) * (X - me.x) + (Z - me.z) * (Z - me.z) > Reach * Reach) continue;
                int g = land.Ground(land.TileX(X), land.TileY(Z));
                float had = Land.Hash(gx + s * 17, gz * 5);
                if (land.Built(land.TileX(X), land.TileY(Z))) continue;
                if (!light)
                {
                    if (had > look.firefly * .75f || !(Land.Green(g) || g == Land.Water)) continue;
                    float on = Mathf.Sin(now * (1.1f + q) + a); if (on < .1f) continue;
                    X += Mathf.Sin(now * .31f + a) * 1.3f; Z += Mathf.Cos(now * .23f + a * 2) * 1.3f;
                    dots.Add(Matrix4x4.TRS(new Vector3(X, land.Bare(X, Z) + .5f + .9f * r + .2f * Mathf.Sin(now * .7f + a), Z), Quaternion.identity, Vector3.one * Mathf.Min(1, on * 1.6f)));
                }
                else if (g == Land.Water || g == Land.Ford || g == Land.Marsh)
                {
                    if (had > look.dragon * .5f) continue;
                    // it hangs, darts to the next place, hangs again
                    float t = now * .45f + a, n = Mathf.Floor(t), f = Mathf.Clamp01((t - n) * 5 - 4); f = f * f * (3 - 2 * f);
                    Vector3 P(float m) => new Vector3((Land.Hash((int)m, gx) - .5f) * 3.4f, Land.Hash((int)m, gz) * .5f, (Land.Hash(gx, (int)m) - .5f) * 3.4f);
                    var d = P(n + 1) - P(n); var w = Vector3.Lerp(P(n), P(n + 1), f);
                    darts.Add(Matrix4x4.TRS(new Vector3(X + w.x, land.Bare(X, Z) + .5f + w.y + .03f * Mathf.Sin(now * 9 + a), Z + w.z), Quaternion.Euler(0, Mathf.Atan2(d.x, d.z) * Mathf.Rad2Deg, 0), Vector3.one * 1.3f));
                }
                else if (Land.Green(g))
                {
                    if (had > look.flutter * .42f) continue;
                    float t = now * (.22f + .1f * q) + a, x = X + Mathf.Sin(t * 1.3f) * 1.6f + Mathf.Sin(t * 3.1f) * .4f, z = Z + Mathf.Cos(t) * 1.6f + Mathf.Cos(t * 2.7f) * .4f;
                    float vx = Mathf.Cos(t * 1.3f) * 2.08f + Mathf.Cos(t * 3.1f) * 1.24f, vz = -Mathf.Sin(t) * 1.6f - Mathf.Sin(t * 2.7f) * 1.08f;
                    // strokes and short glides, bobbing with them
                    float beat = Mathf.Sin(now * 22 + a), open = Mathf.Sin(now * .9f + a) > .8f ? 12 : 12 + 58 * (.5f + .5f * beat);
                    var p = new Vector3(x, land.Bare(x, z) + .55f + .3f * r + .22f * Mathf.Sin(t * 2.3f) + .02f * beat, z);
                    var way = Quaternion.Euler(0, Mathf.Atan2(vx, vz) * Mathf.Rad2Deg, 0); float big = .85f + .5f * r;
                    var l = flies[(int)(q * 6) % 6];
                    l.Add(Matrix4x4.TRS(p, way * Quaternion.Euler(0, 0, open), Vector3.one * big));
                    l.Add(Matrix4x4.TRS(p, way * Quaternion.Euler(0, 0, -open), new Vector3(-big, big, big)));
                }
            }
        }

        public void Draw()
        {
            void Put(Material m, Mesh mesh, List<Matrix4x4> l)
            {
                if (l.Count == 0) return;
                Graphics.RenderMeshInstanced(new RenderParams(m) { worldBounds = new Bounds(at, Vector3.one * 2 * (Reach + 4)), receiveShadows = false, shadowCastingMode = ShadowCastingMode.Off }, mesh, 0, l.ToArray());
            }
            for (int i = 0; i < 6; i++) Put(mat, wing[i], flies[i]);
            Put(mat, dart, darts);
            Put(spark, dot, dots);
        }
    }
}
