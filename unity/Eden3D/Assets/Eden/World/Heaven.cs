// The sky as physics has it: sunlight comes through the air, the air turns it aside (blue more than red, and haze all colours alike), and what reaches
// the eye from each direction is the colour of the sky there. From it follow the colour of the sun itself, the light of the open sky, and the colour that
// far hills fade into (EdenCore.hlsl, edenDome). One march up through the air for each height above the horizon, so it is quick enough to do at any time.
using UnityEngine;

namespace GardenOfEden.World
{
    public class Heaven
    {
        const int W = 32, H = 32;
        const float Planet = 6360000, Top = 60000;
        /// <summary>Of a metre of air at the sea: what it turns aside of red, green and blue; the haze; what the ozone high up swallows.</summary>
        static readonly Vector3 Air = new Vector3(5.8e-6f, 13.5e-6f, 33.1e-6f), Ozone = new Vector3(.65e-6f, 1.88e-6f, .085e-6f);
        const float AirHigh = 8000, HazeHigh = 1200, OzoneDeep = 15000;
        /// <summary>The sun above the air, in the units everything here is lit in.</summary>
        static readonly Vector3 Sun = new Vector3(4.5f, 4.4f, 4.3f);
        readonly Texture2D dome;
        readonly Color[] px = new Color[W * H];

        /// <summary>The sun's light where we stand; what the whole sky throws on level ground; the sky at the horizon and overhead.</summary>
        public Vector3 sun, open, low, high;

        public Heaven()
        {
            dome = new Texture2D(W, H, TextureFormat.RGBAHalf, false, true) { name = "sky", wrapMode = TextureWrapMode.Clamp, filterMode = FilterMode.Bilinear };
            Shader.SetGlobalTexture("_EdenDome", dome);
        }

        static Vector3 Exp(Vector3 a) => new Vector3(Mathf.Exp(-a.x), Mathf.Exp(-a.y), Mathf.Exp(-a.z));
        static Vector3 Mul(Vector3 a, Vector3 b) => new Vector3(a.x * b.x, a.y * b.y, a.z * b.z);
        static float Grey(Vector3 a) => a.x * .3f + a.y * .6f + a.z * .1f;

        /// <summary>What is left of the sun's light at a height, having come in at this angle (radians above the horizon).</summary>
        static Vector3 Left(float h, float el, float haze)
        {
            float deg = Mathf.Max(el * Mathf.Rad2Deg, -.5f), m = 1 / (Mathf.Sin(Mathf.Max(el, 0)) + .50572f * Mathf.Pow(deg + 6.07995f, -1.6364f));
            return Exp((Air * (AirHigh * Mathf.Exp(-h / AirHigh)) + Vector3.one * (haze * 1.1f * HazeHigh * Mathf.Exp(-h / HazeHigh)) + Ozone * OzoneDeep) * m);
        }

        /// <summary>`el`: the sun's height in radians; `at`: where it is; `night` 0 to 1 and the night's own colours; `dull` 0 clear to 1 heavy cloud.</summary>
        public void Set(float el, Vector3 at, float night, Vector3 nightLow, Vector3 nightHigh, float dull)
        {
            float haze = Mathf.Lerp(2.4e-5f, 7e-5f, dull), day = 1 - night, clear = 1 - dull;
            sun = Mul(Sun, Left(0, el, haze)) * day;
            Vector3 open_ = Vector3.zero, low_ = Vector3.zero;
            float solid = 0, sh = Mathf.Clamp01(at.y), ch = Mathf.Sqrt(1 - sh * sh);
            // under cloud all the light there is comes from everywhere, a little more from above
            float cloud = (.10f + .16f * Grey(sun) / 3.6f * Mathf.Clamp01(Mathf.Sin(el) * 1.6f + .25f)) * Mathf.Lerp(1.5f, .75f, dull) * day;
            for (int j = 0; j < H; j++)
            {
                float y = j / (H - 1f); y *= y;
                float s = Mathf.Max(y, .008f), end = -Planet * s + Mathf.Sqrt(Planet * Planet * s * s + 2 * Planet * Top + Top * Top), was = 0;
                Vector3 T = Vector3.one, R = Vector3.zero, M = Vector3.zero;
                const int N = 24;
                for (int i = 0; i < N; i++)
                {
                    // short steps near by, where the air is thick
                    float f = (i + 1f) / N, t = end * f * f * f, d = t - was, mid = (t + was) / 2; was = t;
                    float h = Mathf.Sqrt(Planet * Planet + 2 * Planet * mid * s + mid * mid) - Planet, a = Mathf.Exp(-h / AirHigh), z = Mathf.Exp(-h / HazeHigh) * haze;
                    var step = Exp((Air * a + Vector3.one * (z * 1.1f) + (h > 10000 && h < 40000 ? Ozone * .5f : Vector3.zero)) * d);
                    var l = Mul(T, Left(h, el, haze));
                    T = Mul(T, step);
                    R += Mul(l, Air) * (a * d); M += l * (z * d);
                }
                // light that is turned aside more than once comes from every side
                Vector3 many = (Mul(R, new Vector3(.125f, .118f, .105f)) + M * .09f) * Mathf.Lerp(1.35f, 1, Mathf.Clamp01(el * 2));
                float strength = Grey(M) / Mathf.Max(Grey(Left(0, el, haze)), .02f) * day * clear * .5f;
                var over = Mul(new Vector3(.94f, .99f, 1.06f), Vector3.one * cloud * (1 + 1.1f * Mathf.Sqrt(y)) / 1.6f);
                var dark = Vector3.Lerp(nightLow, nightHigh, Mathf.Pow(y, .42f)) * night;
                for (int i = 0; i < W; i++)
                {
                    float c = Mathf.Cos(i / (W - 1f) * Mathf.PI) * Mathf.Sqrt(1 - y * y) * ch + y * sh, phase = .0597f * (1 + c * c);
                    var o = Mul(Sun, R * phase + many) * day;
                    o = Vector3.Lerp(o, over, Mathf.Min(1, dull * 1.15f)) + dark;
                    px[j * W + i] = new Color(o.x, o.y, o.z, strength);
                    var with = o + sun * (strength * Mie(c));
                    float w = y * Mathf.Sqrt(y);   // rows lie closer together low down
                    open_ += with * w; solid += w;
                    if (j == 3) low_ += o / W;
                }
            }
            open = open_ / solid * Mathf.PI;
            low = low_; var q = px[(H - 1) * W]; high = new Vector3(q.r, q.g, q.b);
            sun *= Mathf.Pow(1 - dull, 1.2f) * .97f + .03f;
            dome.SetPixels(px);
            dome.Apply(false);
            Shader.SetGlobalVector("_EdenSunAir", new Vector4(sun.x, sun.y, sun.z, 1));
        }

        public static float Mie(float c) => .0196f * (1 + c * c) / Mathf.Pow(Mathf.Max(1.5776f - 1.52f * c, .001f), 1.5f);

        public void Dispose() { Object.Destroy(dome); }
    }
}
