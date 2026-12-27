// Puts models together in code: blocks with softened edges, turned legs and pots, bars, balls and cloth, each in one of the kit's painted materials or in
// a plain colour. Rooms (Rooms.cs) and the scenes of a place (Scenes.cs) are made of these, so nothing has to be modelled elsewhere first.
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

namespace GardenOfEden.World
{
    public class Shape
    {
        class Buf { public readonly List<Vector3> v = new List<Vector3>(), n = new List<Vector3>(), c = new List<Vector3>(); public readonly List<Vector2> u = new List<Vector2>(); public readonly List<int> t = new List<int>(); }
        readonly Dictionary<string, Buf> all = new Dictionary<string, Buf>();
        Buf b;
        Vector3 tint = Vector3.one, at;
        Quaternion turn = Quaternion.identity;
        float grain = 1, big = 1;
        bool dim = true;

        /// <summary>What the next pieces are made of: a material of the kit (planks, timber, stone, plaster, thatch, iron...), or "paint" for a plain colour, or
        /// "glow" for what is alight. Fine: how small its picture is drawn.</summary>
        bool hewn;
        public Shape On(string mat, string hex = "#ffffff", float fine = 1)
        {
            if (!all.TryGetValue(mat, out b)) all[mat] = b = new Buf();
            hewn = mat == "rock" || mat == "marble";
            Vector4 q = Kit.Lin(hex);
            tint = new Vector3(q.x, q.y, q.z);
            // the kit's pictures of wood and stone are made for sunlight: too dark and too red for under a roof
            if (mat == "timber" || mat == "planks" || mat == "stone")
            {
                float g = tint.x * .3f + tint.y * .6f + tint.z * .1f;
                tint = Vector3.Lerp(tint, Vector3.one * g, mat == "stone" ? 0 : .45f) * (mat == "timber" ? 5.5f : mat == "planks" ? 3.4f : 1.9f);
                if (mat != "stone") tint = Vector3.Scale(tint, new Vector3(.95f, 1.03f, 1.05f));
            }
            grain = fine * .5f;
            dim = mat != "glow";
            return this;
        }
        public Shape Paint(string hex) => On("paint", hex);
        public Shape Glow(string hex) => On("glow", hex);

        /// <summary>Where the next pieces go: a point, which way it faces (degrees), how big.</summary>
        public Shape At(Vector3 p, float yaw = 0, float scale = 1) => At(p, Quaternion.Euler(0, yaw, 0), scale);
        public Shape At(Vector3 p, Quaternion q, float scale = 1) { at = p; turn = q; big = scale; return this; }
        /// <summary>Make something at a place within the place set now, and come back.</summary>
        public Shape In(Vector3 p, float yaw, System.Action<Shape> make, float scale = 1) => In(p, Quaternion.Euler(0, yaw, 0), make, scale);
        public Shape In(Vector3 p, Quaternion lean, System.Action<Shape> make, float scale = 1)
        {
            var (a, q, s) = (at, turn, big);
            at = a + q * (p * s); turn = q * lean; big = s * scale;
            make(this);
            (at, turn, big) = (a, q, s);
            return this;
        }

        /// <summary>Make something tipped any way about the point set now, and come back.</summary>
        public Shape At2(Quaternion lean, System.Action<Shape> make) { var q = turn; turn = q * lean; make(this); turn = q; return this; }

        int Add(Vector3 p, Vector3 n, Vector2 u)
        {
            b.v.Add(at + turn * (p * big));
            b.n.Add((turn * n).normalized);
            // carved and wild stone keep there how open to the sky a point is, and how near an edge
            b.u.Add(hewn ? new Vector2(.95f, .6f) : u * grain * big + new Vector2(at.x * .37f + at.z * .21f, at.z * .43f) * .5f);
            // a little darker low down, where less light gets
            b.c.Add(tint * (dim ? Mathf.Lerp(.74f, 1, Mathf.Clamp01((at + turn * (p * big)).y / .45f)) : 1));
            return b.v.Count - 1;
        }

        void Tri(int i, int j, int k)
        {
            var f = Vector3.Cross(b.v[j] - b.v[i], b.v[k] - b.v[i]);
            if (Vector3.Dot(f, b.n[i] + b.n[j] + b.n[k]) < 0) { int e = j; j = k; k = e; }
            b.t.Add(i); b.t.Add(j); b.t.Add(k);
        }
        void Quad(int i, int j, int k, int l) { Tri(i, j, k); Tri(i, k, l); }

        /// <summary>A block standing at y, its middle at x and z. Its grain runs along its longest side.</summary>
        public Shape Box(float x, float y, float z, float w, float h, float d, Quaternion? lean = null, float soft = .014f)
        {
            var q = lean ?? Quaternion.identity;
            Vector3 mid = new Vector3(x, y + h / 2, z), s = new Vector3(w, h, d) / 2;
            float e = Mathf.Min(soft, Mathf.Min(s.x, Mathf.Min(s.y, s.z)) * .45f);
            int longest = w >= h && w >= d ? 0 : h >= d ? 1 : 2;
            var id = new int[3, 2, 2, 2];
            for (int ax = 0; ax < 3; ax++)
            {
                int p = (ax + 1) % 3, r = (ax + 2) % 3;
                // the grain runs up the picture
                bool swap = p == longest;
                for (int i = 0; i < 2; i++)
                {
                    var n = Vector3.zero; n[ax] = i * 2 - 1;
                    for (int j = 0; j < 2; j++) for (int k = 0; k < 2; k++)
                    {
                        var c = Vector3.zero;
                        c[ax] = n[ax] * s[ax]; c[p] = (j * 2 - 1) * (s[p] - e); c[r] = (k * 2 - 1) * (s[r] - e);
                        id[ax, i, j, k] = Add(mid + q * c, q * n, swap ? new Vector2(c[r] + s[ax] * i * 1.3f, c[p]) : new Vector2(c[p] + s[ax] * i * 1.3f, c[r]));
                    }
                    Quad(id[ax, i, 0, 0], id[ax, i, 1, 0], id[ax, i, 1, 1], id[ax, i, 0, 1]);
                }
            }
            if (e < .003f) return this;
            // the softened edges, and the corners where three of them meet
            for (int ax = 0; ax < 3; ax++)
            {
                int o = (ax + 1) % 3;   // the edge between the faces of ax and o; along the third
                for (int i = 0; i < 2; i++) for (int j = 0; j < 2; j++)
                    Quad(id[ax, i, j, 0], id[ax, i, j, 1], id[o, j, 1, i], id[o, j, 0, i]);
            }
            for (int i = 0; i < 2; i++) for (int j = 0; j < 2; j++) for (int k = 0; k < 2; k++) Tri(id[0, i, j, k], id[1, j, k, i], id[2, k, i, j]);
            return this;
        }

        /// <summary>A length of wall, floor or ceiling between two corners, square-edged, its picture running on from one piece to the next.</summary>
        public Shape Slab(float x0, float y0, float z0, float x1, float y1, float z1)
        {
            var lo = new Vector3(Mathf.Min(x0, x1), Mathf.Min(y0, y1), Mathf.Min(z0, z1)); var hi = new Vector3(Mathf.Max(x0, x1), Mathf.Max(y0, y1), Mathf.Max(z0, z1));
            for (int ax = 0; ax < 3; ax++) for (int i = 0; i < 2; i++)
            {
                int p = (ax + 1) % 3, r = (ax + 2) % 3;
                var n = Vector3.zero; n[ax] = i * 2 - 1;
                var id = new int[4];
                for (int k = 0; k < 4; k++)
                {
                    var c = Vector3.zero; c[ax] = i == 0 ? lo[ax] : hi[ax]; c[p] = k == 1 || k == 2 ? hi[p] : lo[p]; c[r] = k > 1 ? hi[r] : lo[r];
                    var u = ax == 1 ? new Vector2(c.x, c.z) : ax == 0 ? new Vector2(c.z, c.y) : new Vector2(c.x, c.y);
                    id[k] = Add(c, n, Vector2.zero);
                    if (!hewn) b.u[id[k]] = u * grain;
                }
                Quad(id[0], id[1], id[2], id[3]);
            }
            return this;
        }

        /// <summary>A round thing by its outline, from the bottom up: pairs of how wide and how high.</summary>
        public Shape Turned(float x, float y, float z, int sides, params float[] line)
        {
            int m = line.Length / 2, k = b.v.Count;
            for (int j = 0; j < m; j++)
            {
                float r = line[j * 2], h = line[j * 2 + 1];
                int lo = Mathf.Max(0, j - 1), hi = Mathf.Min(m - 1, j + 1);
                float dr = line[hi * 2] - line[lo * 2], dh = line[hi * 2 + 1] - line[lo * 2 + 1];
                for (int i = 0; i <= sides; i++)
                {
                    float a = i * Mathf.PI * 2 / sides, c = Mathf.Cos(a), s = Mathf.Sin(a);
                    Add(new Vector3(x + c * r, y + h, z + s * r), new Vector3(c * dh, -dr, s * dh).normalized + new Vector3(c, 0, s) * .01f, new Vector2(a * Mathf.Max(r, .08f), h + r));
                }
            }
            for (int j = 0; j + 1 < m; j++) for (int i = 0; i < sides; i++) { int q = k + j * (sides + 1) + i; Quad(q, q + 1, q + sides + 2, q + sides + 1); }
            return this;
        }

        /// <summary>A flat round top or floor.</summary>
        public Shape Disc(float x, float y, float z, float r, int sides = 14, bool down = false)
        {
            var n = down ? Vector3.down : Vector3.up;
            int m = Add(new Vector3(x, y, z), n, new Vector2(x, z));
            for (int i = 0; i <= sides; i++) { float a = i * Mathf.PI * 2 / sides; var p = new Vector3(x + Mathf.Cos(a) * r, y, z + Mathf.Sin(a) * r); Add(p, n, new Vector2(p.x, p.z)); }
            for (int i = 0; i < sides; i++) Tri(m, m + 1 + i, m + 2 + i);
            return this;
        }
        /// <summary>A round post or tub, r wide at the foot and top wide at the top.</summary>
        public Shape Cyl(float x, float y, float z, float r, float h, float top = -1, int sides = 12)
        {
            if (top < 0) top = r;
            Turned(x, y, z, sides, r, 0, top, h);
            return top > .004f ? Disc(x, y + h, z, top, sides) : this;
        }

        /// <summary>A bar from one point to another.</summary>
        public Shape Bar(Vector3 p, Vector3 q, float r, float end = -1, int sides = 7)
        {
            if (end < 0) end = r;
            var u = (q - p).normalized;
            var x = Vector3.Cross(u, Mathf.Abs(u.y) > .9f ? Vector3.right : Vector3.up).normalized;
            var y = Vector3.Cross(u, x);
            float l = (q - p).magnitude;
            int k = b.v.Count;
            for (int i = 0; i <= sides; i++)
            {
                float a = i * Mathf.PI * 2 / sides;
                var o = x * Mathf.Cos(a) + y * Mathf.Sin(a);
                Add(p + o * r, o, new Vector2(a * r, 0)); Add(q + o * end, o, new Vector2(a * r, l));
            }
            for (int i = 0; i < sides; i++) Quad(k + i * 2, k + i * 2 + 1, k + i * 2 + 3, k + i * 2 + 2);
            foreach (var e in new[] { 0, 1 })
            {
                float w = e == 0 ? r : end;
                if (w < .004f) continue;
                int m = Add(e == 0 ? p : q, e == 0 ? -u : u, Vector2.zero);
                for (int i = 0; i <= sides; i++) { float a = i * Mathf.PI * 2 / sides; Add((e == 0 ? p : q) + (x * Mathf.Cos(a) + y * Mathf.Sin(a)) * w, e == 0 ? -u : u, new Vector2(Mathf.Cos(a), Mathf.Sin(a)) * w); }
                for (int i = 0; i < sides; i++) Tri(m, m + 1 + i, m + 2 + i);
            }
            return this;
        }
        public Shape Bar(float x0, float y0, float z0, float x1, float y1, float z1, float r, float end = -1) => Bar(new Vector3(x0, y0, z0), new Vector3(x1, y1, z1), r, end);

        /// <summary>A ball, or a loaf, a heap or a cushion when it is not the same every way. From and to: which part of its height.</summary>
        public Shape Ball(float x, float y, float z, float rx, float ry, float rz, float from = 0, float to = 1, int fine = 10, Quaternion? lean = null)
        {
            var q = lean ?? Quaternion.identity;
            int k = b.v.Count, up = Mathf.Max(3, Mathf.RoundToInt(fine * .6f * (to - from) + 1));
            for (int j = 0; j <= up; j++) for (int i = 0; i <= fine; i++)
            {
                float v = Mathf.PI * (from + (to - from) * j / up), a = i * Mathf.PI * 2 / fine;
                var d = new Vector3(Mathf.Sin(v) * Mathf.Cos(a), -Mathf.Cos(v), Mathf.Sin(v) * Mathf.Sin(a));
                Add(new Vector3(x, y, z) + q * new Vector3(d.x * rx, d.y * ry, d.z * rz), q * new Vector3(d.x / rx, d.y / ry, d.z / rz).normalized, new Vector2(a * rx, v * ry));
            }
            for (int j = 0; j < up; j++) for (int i = 0; i < fine; i++) { int e = k + j * (fine + 1) + i; Quad(e, e + 1, e + fine + 2, e + fine + 1); }
            return this;
        }
        public Shape Ball(float x, float y, float z, float r) => Ball(x, y, z, r, r, r, 0, 1, 8);

        /// <summary>A stone with flat sides, no two the same.</summary>
        public Shape Rock(float x, float y, float z, float r, int seed)
        {
            int k = b.v.Count;
            for (int j = 0; j <= 4; j++) for (int i = 0; i <= 7; i++)
            {
                float v = Mathf.PI * j / 4, a = (i % 7) * Mathf.PI * 2 / 7, l = r * (.78f + .4f * Land.Hash(seed + (i % 7) * 13, j * 7));
                var d = new Vector3(Mathf.Sin(v) * Mathf.Cos(a), -Mathf.Cos(v) * .75f, Mathf.Sin(v) * Mathf.Sin(a));
                Add(new Vector3(x, y, z) + d * l, d, new Vector2(a * r, v * r));
            }
            for (int j = 0; j < 4; j++) for (int i = 0; i < 7; i++) { int e = k + j * 8 + i; Quad(e, e + 1, e + 9, e + 8); }
            return this;
        }

        /// <summary>A flat piece with any four corners, seen from both sides unless told otherwise.</summary>
        public Shape Sheet(Vector3 p0, Vector3 p1, Vector3 p2, Vector3 p3, bool both = true)
        {
            var n = Vector3.Cross(p1 - p0, p2 - p0).normalized;
            float w = (p1 - p0).magnitude, h = (p2 - p1).magnitude;
            foreach (var s in both ? new[] { 1, -1 } : new[] { 1 })
                Quad(Add(p0, n * s, Vector2.zero), Add(p1, n * s, new Vector2(w, 0)), Add(p2, n * s, new Vector2(w, h)), Add(p3, n * s, new Vector2(0, h)));
            return this;
        }

        /// <summary>Cloth that hangs in folds from y down: w wide, h long, facing z.</summary>
        public Shape Hang(float x, float y, float z, float w, float h, float fold = .03f, int folds = 3, float point = 0)
        {
            const int A = 14;
            foreach (int s in new[] { 1, -1 })
            {
                int k = b.v.Count;
                for (int j = 0; j < 2; j++) for (int i = 0; i <= A; i++)
                {
                    float a = i / (float)A, f = Mathf.Sin(a * folds * Mathf.PI * 2) * fold * (j == 0 ? .5f : 1), g = Mathf.Cos(a * folds * Mathf.PI * 2) * fold * folds * 6 / w;
                    Add(new Vector3(x + (a - .5f) * w, y - (j == 0 ? 0 : h + point * (1 - Mathf.Abs(a * 2 - 1))), z + f), new Vector3(-g, 0, 1) * s, new Vector2(a * w, j * h));
                }
                for (int i = 0; i < A; i++) Quad(k + i, k + i + 1, k + A + 2 + i, k + A + 1 + i);
            }
            return this;
        }

        /// <summary>A roof of two slopes, its ridge along x, over a middle point.</summary>
        public Shape Roof(float x, float y, float z, float w, float d, float h, float thick = .07f)
        {
            float l = Mathf.Sqrt(d * d / 4 + h * h), a = Mathf.Atan2(h, d / 2) * Mathf.Rad2Deg;
            foreach (int s in new[] { -1, 1 }) Box(x, y + h / 2 - thick / 2, z + s * d / 4, w, thick, l + thick, Quaternion.Euler(s * a, 0, 0));
            return this;
        }

        /// <summary>Cut it by an outline seen from above, and keep what is inside, or what is outside.</summary>
        public Shape Cut(Vector2[] by, bool inside)
        {
            foreach (var q in all.Values) Carve.Cut(q.v, q.n, q.c, q.u, q.t, by, inside);
            return this;
        }

        public bool Empty => all.Count == 0;

        /// <summary>One mesh for each material.</summary>
        public Kit.Part[] Parts(Kit kit, string name)
        {
            var o = new List<Kit.Part>();
            foreach (var q in all)
            {
                if (q.Value.t.Count == 0) continue;
                var m = new Mesh { name = name + "/" + q.Key };
                if (q.Value.v.Count > 65000) m.indexFormat = IndexFormat.UInt32;
                m.SetVertices(q.Value.v); m.SetNormals(q.Value.n); m.SetUVs(0, q.Value.u); m.SetUVs(1, q.Value.c); m.SetTriangles(q.Value.t, 0);
                m.UploadMeshData(true);
                o.Add(new Kit.Part { mesh = m, mat = q.Key == "paint" ? Things.Paint : q.Key == "glow" ? Things.Glow : kit.mats[q.Key] });
            }
            return o.ToArray();
        }

        static MaterialPropertyBlock alone;
        static MaterialPropertyBlock Alone() { var b = new MaterialPropertyBlock(); b.SetFloat("_Alone", 1); return b; }

        /// <summary>The whole as one thing in the world.</summary>
        public Built Set(Kit kit, Transform root, string name)
        {
            var g = new GameObject(name);
            g.transform.SetParent(root, false);
            var o = new Built { root = g };
            foreach (var p in Parts(kit, name))
            {
                var c = new GameObject(p.mesh.name);
                c.transform.SetParent(g.transform, false);
                c.AddComponent<MeshFilter>().sharedMesh = p.mesh;
                var r = c.AddComponent<MeshRenderer>();
                r.sharedMaterial = p.mat;
                // the kit's shaders keep their colours outside the block Unity's batcher reads, which would draw every picture white: this keeps them out of it
                r.SetPropertyBlock(alone ??= Alone());
                o.parts.Add(r); o.meshes.Add(p.mesh);
            }
            return o;
        }
    }

    /// <summary>Something put together and set down, to be taken away again with its meshes.</summary>
    public class Built
    {
        public GameObject root;
        public readonly List<MeshRenderer> parts = new List<MeshRenderer>();
        public readonly List<Mesh> meshes = new List<Mesh>();
        bool shown = true;
        /// <summary>Seen, or only there for its shadow.</summary>
        public void Show(bool on)
        {
            if (on == shown) return;
            shown = on;
            foreach (var r in parts) r.shadowCastingMode = on ? ShadowCastingMode.On : ShadowCastingMode.ShadowsOnly;
        }
        public void Destroy() { foreach (var m in meshes) Object.Destroy(m); Object.Destroy(root); }
    }
}
