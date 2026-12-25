// Light that has been somewhere first. On a grid round the player, for each tile: how much of the sky it sees past the houses and hills about it, and the
// colour that sunlit ground, sunlit walls and, after dark, lamps throw onto it. The shaders read it as two small pictures (EdenCore.hlsl, edenAround).
using System.Collections.Generic;
using UnityEngine;

namespace GardenOfEden.World
{
    public class Glow
    {
        const int N = 96, Ways = 12, Far = 9;
        const float T = Land.Tile;
        readonly Land land;
        readonly Texture2D a, b;
        readonly float[] top = new float[N * N], low = new float[N * N], lit = new float[N * N], see = new float[N * N], seeUp = new float[N * N];
        // a crown is no wall: some of the sky is seen through it, and in sunlight its leaves glow green on what is under them
        readonly bool[] leaf = new bool[N * N];
        readonly Color[] tint = new Color[N * N], pa = new Color[N * N], pb = new Color[N * N];
        readonly Dictionary<long, float> roofs = new Dictionary<long, float>();
        int x0, y0, row = -1, stage;
        bool again = true;
        float sunWas = -99;
        Vector3 sun, sky;
        Color sunCol, skyCol;

        public Glow(Land land)
        {
            this.land = land;
            Texture2D New(string n) => new Texture2D(N, N, TextureFormat.RGBAHalf, false, true) { name = n, wrapMode = TextureWrapMode.Clamp, filterMode = FilterMode.Bilinear };
            a = New("glow"); b = New("glow above");
            Shader.SetGlobalVector("_EdenGiAt", Vector4.zero);
            Shader.SetGlobalTexture("_EdenGi", a);
            Shader.SetGlobalTexture("_EdenGi2", b);
        }

        static long Key(int x, int y) => ((long)x << 32) ^ (uint)y;

        /// <summary>The houses have been set out again.</summary>
        public void Houses(List<PlanBuildingBox> all)
        {
            roofs.Clear();
            foreach (var q in all) for (int j = 0; j < q.h; j++) for (int i = 0; i < q.w; i++) roofs[Key(q.x + i, q.y + j)] = q.high;
            again = true;
        }
        public struct PlanBuildingBox { public int x, y, w, h; public float high; }

        public void Dispose() { Object.Destroy(a); Object.Destroy(b); Shader.SetGlobalVector("_EdenGiAt", Vector4.zero); }

        /// <summary>Some of the work, or all of it at once.</summary>
        public void Work(Vector3 at, Day day, List<float[]> lamps, bool all)
        {
            if (row < 0)
            {
                int tx = land.TileX(at.x), ty = land.TileY(at.z);
                bool moved = Mathf.Abs(tx - x0 - N / 2) > 12 || Mathf.Abs(ty - y0 - N / 2) > 12, turned = Vector3.Distance(day.sunDir, sun) > .02f || Mathf.Abs(day.night - sunWas) > .03f;
                if (!again && !moved && !turned) return;
                if (moved || again) { x0 = tx - N / 2; y0 = ty - N / 2; stage = 0; } else stage = 1;
                again = false;
                sun = day.sunDir; sunWas = day.night; sunCol = day.sunCol; skyCol = day.skyCol;
                row = 0;
            }
            for (int n = all ? 100000 : stage == 1 ? 6 : 4; n > 0 && row >= 0; n--)
            {
                if (stage == 0) Heights(row); else if (stage == 1) Sun(row); else if (stage == 2) Sky(row); else Gather(row, lamps, day.night);
                if (++row < N) continue;
                row = 0;
                if (++stage == 4) { Show(); row = -1; }
            }
        }

        void Heights(int j)
        {
            for (int i = 0; i < N; i++)
            {
                int x = x0 + i, y = y0 + j, k = j * N + i;
                low[k] = land.High(x, y, x0 + N / 2, y0 + N / 2);
                bool house = roofs.TryGetValue(Key(x, y), out float r);
                int o = land.Object(x, y), g = land.Ground(x, y);
                top[k] = low[k] + (house ? r : o == 1 ? 3.2f : o == 10 ? 3.3f : 0);
                leaf[k] = !house && o == 1;
                tint[k] = house ? new Color(.62f, .54f, .42f) : g == Land.Path || g == Land.Road || g == Land.Yard || g == Land.Sand ? new Color(.44f, .36f, .27f) : g == Land.Town || g == Land.Bridge ? new Color(.42f, .39f, .34f) : g == Land.Water ? new Color(.05f, .10f, .12f) : new Color(.17f, .26f, .07f);
            }
        }

        float Top(float i, float j) { int a = Mathf.RoundToInt(i), b = Mathf.RoundToInt(j); return a < 0 || b < 0 || a >= N || b >= N ? -99 : top[b * N + a]; }

        float Thin(float i, float j) { int a = Mathf.RoundToInt(i), b = Mathf.RoundToInt(j); return a >= 0 && b >= 0 && a < N && b < N && leaf[b * N + a] ? .55f : 1; }

        // whether the sun reaches the ground, or the roof, of each tile
        void Sun(int j)
        {
            float f = Mathf.Sqrt(sun.x * sun.x + sun.z * sun.z), up = sun.y / Mathf.Max(f, .05f) * T, dx = sun.x / Mathf.Max(f, .05f), dy = -sun.z / Mathf.Max(f, .05f);
            for (int i = 0; i < N; i++)
            {
                float h = top[j * N + i] + .3f, l = 1;
                for (int s = 1; s < 14 && l > 0; s++) l = Mathf.Min(l, Mathf.Clamp01(.5f + (h + up * s - Top(i + dx * s, j + dy * s)) / 1.2f));
                lit[j * N + i] = l;
            }
        }

        // how much of the sky is left over the edge of what stands round about: low down, and at the height of an upper window
        void Sky(int j)
        {
            for (int i = 0; i < N; i++)
            {
                int k = j * N + i;
                float s = 0, su = 0, h = low[k] + .4f;
                for (int w = 0; w < Ways; w++)
                {
                    float c = Mathf.Cos(w * 6.28319f / Ways), z = Mathf.Sin(w * 6.28319f / Ways), m = 0, mu = 0;
                    for (int q = 1; q <= Far; q++) { float t = Top(i + c * q, j + z * q), d = (q - .35f) * T / Thin(i + c * q, j + z * q); m = Mathf.Max(m, (t - h) / d); mu = Mathf.Max(mu, (t - h - 5) / d); }
                    s += 1 / (1 + m * m); su += 1 / (1 + mu * mu);
                }
                see[k] = s / Ways; seeUp[k] = su / Ways;
            }
        }

        void Gather(int j, List<float[]> lamps, float night)
        {
            for (int i = 0; i < N; i++)
            {
                int k = j * N + i;
                float r = 0, g = 0, b_ = 0, W = 0, through = leaf[k] ? lit[k] * 2 : 0;
                float h = low[k];
                for (int w = 0; w < Ways; w++)
                {
                    float c = Mathf.Cos(w * 6.28319f / Ways), z = Mathf.Sin(w * 6.28319f / Ways);
                    for (int q = 1; q <= 6; q++)
                    {
                        int x = Mathf.RoundToInt(i + c * q), y = Mathf.RoundToInt(j + z * q);
                        if (x < 0 || y < 0 || x >= N || y >= N) break;
                        int e = y * N + x;
                        float rise = top[e] - h, wall = Mathf.Clamp01(rise / 2.5f);
                        // a wall throws back what falls on the side that faces us; the ground before it what falls from above
                        float face = Mathf.Max(0, -(c * sun.x - z * sun.z)), got = wall > .3f ? face * lit[Mathf.Clamp(Mathf.RoundToInt(y - z), 0, N - 1) * N + Mathf.Clamp(Mathf.RoundToInt(x - c), 0, N - 1)] * 1.6f : lit[e] * Mathf.Max(0, sun.y) * .8f, p = (wall > .3f ? 2.2f : 1f) / (q + .6f);
                        var t = tint[e];
                        r += t.r * (sunCol.r * got + skyCol.r * .35f) * p; g += t.g * (sunCol.g * got + skyCol.g * .35f) * p; b_ += t.b * (sunCol.b * got + skyCol.b * .35f) * p; W += p;
                        if (leaf[e]) through += lit[e] * p;
                        if (wall > .9f) break;
                    }
                }
                float m = W > 0 ? .30f / W : 0;
                r *= m; g *= m; b_ *= m;
                through *= W > 0 ? .8f * Mathf.Max(0, sun.y) / W : 0;
                r += sunCol.r * through * .30f; g += sunCol.g * through * .42f; b_ += sunCol.b * through * .13f;
                if (night > .05f)
                {
                    float X = (x0 + i - land.ox + .5f) * T, Z = -(y0 + j - land.oy + .5f) * T;
                    foreach (var l in lamps) { float dx = X - l[0], dz = Z - l[2], d = dx * dx + dz * dz; if (d > 260) continue; float f = night * .55f / (1 + d * .11f) * (1 - d / 260); r += f; g += f * .44f; b_ += f * .15f; }
                }
                pa[k] = new Color(r, g, b_, see[k]);
                pb[k] = new Color(seeUp[k], h, 0, 1);
            }
        }

        void Show()
        {
            // under a roof there is nothing to see: the walls there take their light from the ground beside them
            for (int turn = 0; turn < 2; turn++)
                for (int j = 1; j < N - 1; j++) for (int i = 1; i < N - 1; i++)
                {
                    int k = j * N + i;
                    if (!roofs.ContainsKey(Key(x0 + i, y0 + j))) continue;
                    float r = 0, g = 0, l = 0, s = 0, u = 0; int n = 0;
                    for (int q = -1; q <= 1; q++) for (int p = -1; p <= 1; p++)
                    {
                        int e = k + q * N + p;
                        if (e == k || turn == 0 && roofs.ContainsKey(Key(x0 + i + p, y0 + j + q))) continue;
                        r += pa[e].r; g += pa[e].g; l += pa[e].b; s += pa[e].a; u += pb[e].r; n++;
                    }
                    if (n > 0) { pa[k] = new Color(r / n, g / n, l / n, s / n); pb[k] = new Color(u / n, pb[k].g, 0, 1); }
                }
            a.SetPixels(Flip(pa)); a.Apply(false);
            b.SetPixels(Flip(pb)); b.Apply(false);
            // rows run south in the game and north in Unity
            Shader.SetGlobalVector("_EdenGiAt", new Vector4((x0 - land.ox) * T, -(y0 + N - land.oy) * T, 1 / (N * T), 1 / (N * T)));
        }

        static readonly Color[] flip = new Color[N * N];
        static Color[] Flip(Color[] c) { for (int j = 0; j < N; j++) System.Array.Copy(c, j * N, flip, (N - 1 - j) * N, N); return flip; }
    }
}
