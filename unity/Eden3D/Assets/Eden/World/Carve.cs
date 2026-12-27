// Cuts a mesh by the outline of a room, seen from above: what stands outdoors stops at the wall of the room it would reach into, and what is made for a round
// room (its boards, the walls between) stops at the wall round it.
using System.Collections.Generic;
using UnityEngine;

namespace GardenOfEden.World
{
    public static class Carve
    {
        class P { public Vector3 v, n, c; public Vector2 u; public int i = -1; }

        static float Side(Vector2 a, Vector2 b, float x, float z) => (b.x - a.x) * (z - a.y) - (b.y - a.y) * (x - a.x);

        /// <summary>Whether two outlines meet. Both go round to the left and nowhere bend inwards.</summary>
        public static bool Meet(Vector2[] a, Vector2[] b)
        {
            bool Apart(Vector2[] p, Vector2[] q)
            {
                for (int i = 0; i < p.Length; i++)
                {
                    bool all = true;
                    foreach (var e in q) if (Side(p[i], p[(i + 1) % p.Length], e.x, e.y) > 0) { all = false; break; }
                    if (all) return true;
                }
                return false;
            }
            return !Apart(a, b) && !Apart(b, a);
        }

        public static bool Holds(Vector2[] a, float x, float z)
        {
            for (int i = 0; i < a.Length; i++) if (Side(a[i], a[(i + 1) % a.Length], x, z) < 0) return false;
            return true;
        }

        /// <summary>The ground a box takes up once it is turned and set down.</summary>
        public static Vector2[] Under(Bounds b, Matrix4x4 m)
        {
            Vector2 At(float x, float z) { var p = m.MultiplyPoint3x4(new Vector3(x, 0, z)); return new Vector2(p.x, p.z); }
            var o = new[] { At(b.min.x, b.min.z), At(b.max.x, b.min.z), At(b.max.x, b.max.z), At(b.min.x, b.max.z) };
            if (Side(o[0], o[1], o[2].x, o[2].y) < 0) System.Array.Reverse(o);
            return o;
        }

        public static Vector2[] Moved(Vector2[] a, float x, float z) => System.Array.ConvertAll(a, p => new Vector2(p.x + x, p.y + z));

        /// <summary>Keep what is outside the outline, or what is inside it. Of `c` and `u`, whatever the mesh has none of may be empty.</summary>
        public static void Cut(List<Vector3> v, List<Vector3> n, List<Vector3> c, List<Vector2> u, List<int> t, Vector2[] by, bool inside)
        {
            Vector2 lo = by[0], hi = by[0];
            foreach (var p in by) { lo = Vector2.Min(lo, p); hi = Vector2.Max(hi, p); }
            var o = new List<int>(t.Count);
            bool C = c.Count > 0, U = u.Count > 0;
            P Of(int i) => new P { v = v[i], n = n[i], c = C ? c[i] : Vector3.zero, u = U ? u[i] : Vector2.zero, i = i };
            int Put(P p)
            {
                if (p.i >= 0) return p.i;
                v.Add(p.v); n.Add(p.n); if (C) c.Add(p.c); if (U) u.Add(p.u);
                return p.i = v.Count - 1;
            }
            void Keep(List<P> p) { for (int i = 2; i < p.Count; i++) { o.Add(Put(p[0])); o.Add(Put(p[i - 1])); o.Add(Put(p[i])); } }
            for (int k = 0; k < t.Count; k += 3)
            {
                Vector3 p0 = v[t[k]], p1 = v[t[k + 1]], p2 = v[t[k + 2]];
                if (Mathf.Min(p0.x, Mathf.Min(p1.x, p2.x)) >= hi.x || Mathf.Max(p0.x, Mathf.Max(p1.x, p2.x)) <= lo.x || Mathf.Min(p0.z, Mathf.Min(p1.z, p2.z)) >= hi.y || Mathf.Max(p0.z, Mathf.Max(p1.z, p2.z)) <= lo.y)
                {
                    if (!inside) { o.Add(t[k]); o.Add(t[k + 1]); o.Add(t[k + 2]); }
                    continue;
                }
                var rest = new List<P> { Of(t[k]), Of(t[k + 1]), Of(t[k + 2]) };
                var beyond = new List<List<P>>();
                for (int e = 0; e < by.Length && rest.Count > 2; e++)
                {
                    Vector2 a = by[e], b = by[(e + 1) % by.Length];
                    List<P> within = new List<P>(), past = new List<P>();
                    for (int i = 0; i < rest.Count; i++)
                    {
                        P p = rest[i], q = rest[(i + 1) % rest.Count];
                        float f = Side(a, b, p.v.x, p.v.z), g = Side(a, b, q.v.x, q.v.z);
                        if (f >= 0) within.Add(p);
                        if (f <= 0) past.Add(p);
                        if (f > 0 && g < 0 || f < 0 && g > 0)
                        {
                            float w = f / (f - g);
                            var m = new P { v = Vector3.Lerp(p.v, q.v, w), n = Vector3.Lerp(p.n, q.n, w).normalized, c = Vector3.Lerp(p.c, q.c, w), u = Vector2.Lerp(p.u, q.u, w) };
                            within.Add(m); past.Add(m);
                        }
                    }
                    if (past.Count > 2) beyond.Add(past);
                    rest = within;
                }
                if (inside) Keep(rest);
                // one that only came near stays whole
                else if (rest.Count < 3) { o.Add(t[k]); o.Add(t[k + 1]); o.Add(t[k + 2]); }
                else foreach (var p in beyond) Keep(p);
            }
            t.Clear(); t.AddRange(o);
        }
    }
}
