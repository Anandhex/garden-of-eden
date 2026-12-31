// Hands that close. The bodies have no finger bones, so when a person's model is loaded its fingers are bent round a bar and the thumb laid over them,
// and that is kept with the model as a second shape (a blend shape) for each hand: half closed, closed round something, and a fist.
using System;
using UnityEngine;

namespace GardenOfEden.World
{
    public class Grip
    {
        // an arm at rest points down and out
        static readonly Vector3 Out = new Vector3(.68f, -.73f, 0).normalized, Palm = Vector3.Cross(Out, Vector3.forward);
        /// <summary>The middle of the closed right hand, from its wrist, when the body stands at rest. The left is its mirror picture.</summary>
        public Vector3 middle = Out * .075f + Vector3.forward * .012f;
        /// <summary>The middle of the left one, and the way the shaft runs through each, as seen when the body stands at rest.</summary>
        public Vector3 middleL, up = Vector3.forward, upL = Vector3.forward;
        public bool shaped;
        /// <summary>One hand that was closed finger by finger where the model was made: which points move, how far, and how they turn.</summary>
        public class Made { public int[] at; public Vector3[] move, turn; public Vector3 middle, up; }

        /// <summary>The hands that come with a model, right and then left; null for a model that has none, whose hands are bent here.</summary>
        public static Made[] From(Pack p, Newtonsoft.Json.Linq.JToken h)
        {
            if (h == null) return null;
            var o = new Made[2];
            for (int i = 0; i < 2; i++) { int n = (int)h[i]["n"]; o[i] = new Made { at = Array.ConvertAll(p.Shorts((int)h[i]["i"], n), v => (int)(ushort)v), move = p.Points((int)h[i]["p"], n), turn = p.Points((int)h[i]["d"], n), middle = Pack.Vec(h[i]["mid"]), up = Pack.Vec(h[i]["up"]) }; }
            return o;
        }

        public static Vector3 Flip(Vector3 v) => new Vector3(-v.x, v.y, v.z);

        /// <summary>Measures the hands of this body and adds their closed shapes: "right", then "left".</summary>
        public static Grip Shape(Mesh mesh, Vector3[] p, Vector3[] n, RigPlan rig, Made[] made = null)
        {
            var g = new Grip();
            float body = rig.bind[Array.IndexOf(rig.names, "Hips")].inverse.GetColumn(3).y / .916f;
            g.middle *= body; g.middleL = Flip(g.middle);
            var w = mesh.boneWeights;
            foreach (bool right in new[] { true, false })
            {
                int hand = Array.IndexOf(rig.names, right ? "RightHand" : "LeftHand");
                Vector3 wrist = rig.bind[hand].inverse.GetColumn(3);
                // x along the hand, y out of the palm, z to the thumb's side
                Vector3 In(Vector3 v) { if (!right) v.x = -v.x; return new Vector3(Vector3.Dot(v, Out), Vector3.Dot(v, Palm), v.z); }
                Vector3 Back(Vector3 v) { var o = Out * v.x + Palm * v.y + Vector3.forward * v.z; return right ? o : Flip(o); }
                float Of(BoneWeight b) => (b.boneIndex0 == hand ? b.weight0 : 0) + (b.boneIndex1 == hand ? b.weight1 : 0) + (b.boneIndex2 == hand ? b.weight2 : 0) + (b.boneIndex3 == hand ? b.weight3 : 0);
                var q = new Vector3[p.Length];
                var mine = new bool[p.Length];
                float len = 0;
                for (int i = 0; i < p.Length; i++) if (Of(w[i]) > .5f) { mine[i] = true; q[i] = In(p[i] - wrist); len = Mathf.Max(len, q[i].x); }
                if (len < .03f) return g;
                // a hand with real fingers, or a small mitten with a line drawn for each
                bool fine = len > .155f * body;
                float knuckle = len * (fine ? .56f : .58f), round = fine ? len * .135f : len * .20f, thumb = len * (fine ? .155f : .255f);
                // how the fingers lie: a straight line through them, so that a hand modelled a little bent is not bent twice
                float sx = 0, sy = 0, sxx = 0, sxy = 0; int k = 0;
                for (int i = 0; i < p.Length; i++) if (mine[i] && q[i].x > knuckle && q[i].z < thumb) { float x = q[i].x - knuckle, y = q[i].y; sx += x; sy += y; sxx += x * x; sxy += x * y; k++; }
                if (k < 6) return g;
                float slope = (k * sxy - sx * sy) / Mathf.Max(1e-9f, k * sxx - sx * sx), low = (sy - slope * sx) / k;
                Vector3 root = new Vector3(len * .32f, low + len * .06f, thumb * 1.15f), from = Vector3.zero;
                int c = 0;
                for (int i = 0; i < p.Length; i++) if (mine[i] && q[i].z > thumb && q[i].x > len * (fine ? .5f : .45f)) { from += q[i]; c++; }
                var turn = c == 0 ? Quaternion.identity : Quaternion.FromToRotation((from / c - root).normalized, new Vector3(.80f, .58f, fine ? -.22f : -.45f).normalized);
                for (int step = 1; step <= 3; step++)
                {
                    // 1 half closed, 2 round a bar, 3 a fist with nothing in it
                    float bend = (step < 3 ? step * .5f : 1.9f) / round, start = step < 3 ? knuckle : knuckle - len * .05f;
                    var half = Quaternion.Slerp(Quaternion.identity, turn, Mathf.Min(1, step * .5f));
                    Vector3[] dp = new Vector3[p.Length], dn = new Vector3[p.Length];
                    for (int i = 0; i < p.Length; i++)
                    {
                        if (!mine[i]) continue;
                        Vector3 a = q[i], m = In(n[i]), b = a, r = m;
                        float t = Mathf.SmoothStep(0, 1, (a.z - thumb * .85f) / (thumb * .3f)) * Mathf.SmoothStep(0, 1, (a.x - len * .27f) / (len * .13f));
                        if (a.x > start && t < 1)
                        {
                            float s = a.x - start, turned = Mathf.Min(s * bend, 4.6f), off = a.y - low - slope * Mathf.Max(0, a.x - knuckle), sin = Mathf.Sin(turned), cos = Mathf.Cos(turned);
                            // fingers spread in the model come together
                            b = new Vector3(start + (1 / bend - off) * sin, low + 1 / bend - (1 / bend - off) * cos, a.z * (1 - (fine ? .2f : 0) * Mathf.SmoothStep(0, 1, s / (len * .2f)) * Mathf.Min(1, step * .5f)));
                            r = new Vector3(m.x * cos - m.y * sin, m.x * sin + m.y * cos, m.z);
                        }
                        if (t > 0) { b = Vector3.Lerp(b, root + half * (a - root), t); r = Vector3.Lerp(r, half * m, t).normalized; }
                        dp[i] = Back(b - a); dn[i] = Back(r - m);
                    }
                    if (made != null && step == 2) { var one = made[right ? 0 : 1]; Array.Clear(dp, 0, dp.Length); Array.Clear(dn, 0, dn.Length); for (int i = 0; i < one.at.Length; i++) { dp[one.at[i]] = one.move[i]; dn[one.at[i]] = one.turn[i]; } }
                    mesh.AddBlendShapeFrame(right ? "right" : "left", step * 50, dp, dn, null);
                }
                if (right) { g.middle = Out * knuckle + Palm * (low + round) + Vector3.forward * (fine ? -.02f * len : 0); g.middleL = Flip(g.middle); g.shaped = true; }
            }
            if (made != null) { g.middle = made[0].middle; g.middleL = made[1].middle; g.up = made[0].up; g.upL = made[1].up; }
            return g;
        }
    }
}
