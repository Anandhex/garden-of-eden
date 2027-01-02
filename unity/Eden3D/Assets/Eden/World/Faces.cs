// The people of a town who wear one body have faces of their own: the maker blended them from the approved ones, and they are kept as small moves of the points of that body's own face (Tools/villager/otherfaces.py).
using System.Collections.Generic;
using UnityEngine;

namespace GardenOfEden.World
{
    public class Faces
    {
        readonly Pack pack;
        readonly int points;
        readonly float unit;
        readonly Vector3 first;
        readonly Matrix4x4 into;
        readonly int nx, ny, nz;
        readonly int[] move, blink, nor, grid, wet;
        readonly int[] wets;
        readonly int[] ages;
        readonly Vector4[][] moles;
        readonly int start;
        public int count => move.Length;

        static readonly Dictionary<string, Faces> had = new Dictionary<string, Faces>();
        class Kept { public Mesh mesh; public int seen; }
        static readonly Dictionary<(int, int, bool), Kept> kept = new Dictionary<(int, int, bool), Kept>();
        /// <summary>How many changed meshes are kept at once: the eight nearest people with body, face and locks, and as many again who were near a moment ago.</summary>
        const int Most = 48;

        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.SubsystemRegistration)]
        static void Forget() { had.Clear(); kept.Clear(); }

        /// <summary>The faces made for this body; null if it has only its own.</summary>
        public static Faces For(PersonPlan p)
        {
            if (p.hero == null || p.herself) return null;
            if (!had.TryGetValue(p.hero, out var f))
            {
                string file = "faces_" + p.hero;
                f = Resources.Load<TextAsset>("Eden/Models/" + file) == null ? null : new Faces(file);
                if (f != null && f.points != p.face.vertexCount) { Debug.LogWarning("faces made for another " + p.hero); f = null; }
                had[p.hero] = f;
            }
            return f;
        }

        Faces(string file)
        {
            pack = Pack.Load(file);
            var h = pack.head;
            points = (int)h["n"]; unit = (float)h["unit"];
            var g = h["grid"];
            first = Pack.Vec(g["at"]);
            nx = (int)g["n"][0]; ny = (int)g["n"][1]; nz = (int)g["n"][2];
            var m = Matrix4x4.identity;
            for (int i = 0; i < 3; i++) m.SetColumn(i, Pack.Vec(g["step"][i]));
            into = m.inverse;
            var all = (Newtonsoft.Json.Linq.JArray)h["faces"];
            int n = all.Count;
            move = new int[n]; blink = new int[n]; nor = new int[n]; grid = new int[n]; wet = new int[n];
            for (int i = 0; i < n; i++) { move[i] = (int)all[i]["move"]; blink[i] = (int)all[i]["blink"]; nor[i] = (int)all[i]["nor"]; grid[i] = (int)all[i]["grid"]; wet[i] = (int)all[i]["wet"]; }
            ages = new int[n]; moles = new Vector4[n][];
            for (int i = 0; i < n; i++)
            {
                ages[i] = (int)all[i]["age"]; moles[i] = new Vector4[3];
                if (all[i]["moles"] is Newtonsoft.Json.Linq.JArray q) for (int j = 0; j < q.Count && j < 3; j++) moles[i][j] = Pack.Vec(q[j]);
            }
            foreach (char c in file) start = start * 31 + c & 0xffff;
            wets = new int[(int)h["wet"]["n"]];
            System.Buffer.BlockCopy(pack.Bytes((int)h["wet"]["o"], wets.Length * 4), 0, wets, 0, wets.Length * 4);
        }

        // eyes as people have them; so ordered that those who follow each other on one body differ
        static readonly Vector4[] Eyes =
        {
            new Vector4(.066f, .031f, .014f, 1), new Vector4(.088f, .128f, .152f, 1), new Vector4(.096f, .070f, .027f, 1), new Vector4(.034f, .017f, .009f, 1), new Vector4(.078f, .096f, .052f, 1),
            new Vector4(.082f, .042f, .017f, 1), new Vector4(.118f, .135f, .140f, 1), new Vector4(.050f, .024f, .011f, 1), new Vector4(.104f, .092f, .040f, 1), new Vector4(.062f, .098f, .128f, 1),
        };
        /// <summary>What is theirs besides the shape: the colour of the eyes, moles, and skin as lined as their years.</summary>
        public void Tint(Material m, int which)
        {
            m.SetVector("_Eye", Eyes[(start + which) % Eyes.Length]);
            for (int i = 0; i < 3; i++) m.SetVector("_Mole" + i, moles[which][i]);
            m.SetFloat("_Worn", Mathf.Lerp(-.9f, .15f, Mathf.InverseLerp(20, 58, ages[which])));
        }

        /// <summary>This mesh with face number `which`. `face`: the mesh of the face itself, whose every point is known; anything else (`body`, locks, a coat) follows the coarse grid, except that the body's wet skin round the eyes goes with the lids.</summary>
        public Mesh With(Mesh of, int which, bool face, bool body = false)
        {
            if (of == null || !of.isReadable) return of;
            var key = (of.GetInstanceID(), which, face);
            if (!kept.TryGetValue(key, out var k) || k.mesh == null)
            {
                Clear();
                kept[key] = k = new Kept { mesh = face ? Face(of, which) : Around(of, which, body) };
            }
            k.seen = Time.frameCount;
            return k.mesh;
        }

        /// <summary>Those nobody has worn for a few seconds make room.</summary>
        static void Clear()
        {
            if (kept.Count < Most) return;
            var old = new List<(int, int, bool)>();
            foreach (var q in kept) if (Time.frameCount - q.Value.seen > 240) old.Add(q.Key);
            foreach (var q in old)
            {
                if (kept[q].mesh != null) { if (Application.isPlaying) Object.Destroy(kept[q].mesh); else Object.DestroyImmediate(kept[q].mesh); }
                kept.Remove(q);
            }
        }

        Mesh Face(Mesh of, int f)
        {
            var m = Object.Instantiate(of);
            m.name = of.name;
            var v = of.vertices; var shut = new List<Vector3>(); of.GetUVs(1, shut);
            var d = pack.Shorts(move[f], points * 3); var b = pack.Shorts(blink[f], points * 3); var n = pack.Bytes(nor[f], points * 3);
            var up = new Vector3[points];
            for (int i = 0, j = 0; i < points; i++, j += 3)
            {
                v[i] += new Vector3(d[j], d[j + 1], d[j + 2]) * unit;
                shut[i] = new Vector3(b[j], b[j + 1], b[j + 2]) * unit;
                up[i] = new Vector3((sbyte)n[j], (sbyte)n[j + 1], (sbyte)n[j + 2]).normalized;
            }
            m.vertices = v; m.normals = up; m.SetUVs(1, shut);
            m.bounds = of.bounds;
            m.UploadMeshData(true);
            return m;
        }

        Mesh Around(Mesh of, int f, bool body)
        {
            var m = Object.Instantiate(of);
            m.name = of.name;
            var v = of.vertices;
            var g = pack.Shorts(grid[f], nx * ny * nz * 3);
            for (int i = 0; i < v.Length; i++)
            {
                var q = into.MultiplyPoint3x4(v[i] - first);
                if (q.z <= 0) continue;   // below the neck nothing moves
                float x = Mathf.Clamp(q.x, 0, nx - 1.001f), y = Mathf.Clamp(q.y, 0, ny - 1.001f), z = Mathf.Min(q.z, nz - 1.001f);
                int a = (int)x, b = (int)y, c = (int)z;
                x -= a; y -= b; z -= c;
                Vector3 s = default;
                for (int e = 0; e < 8; e++)
                {
                    int ex = e & 1, ey = e >> 1 & 1, ez = e >> 2;
                    int j = (((a + ex) * ny + b + ey) * nz + c + ez) * 3;
                    float w = (ex == 1 ? x : 1 - x) * (ey == 1 ? y : 1 - y) * (ez == 1 ? z : 1 - z);
                    s.x += g[j] * w; s.y += g[j + 1] * w; s.z += g[j + 2] * w;
                }
                v[i] += s * unit;
            }
            if (body && wets.Length > 0)
            {
                var was = of.vertices; var d = pack.Shorts(wet[f], wets.Length * 3);
                for (int i = 0; i < wets.Length; i++) v[wets[i]] = was[wets[i]] + new Vector3(d[i * 3], d[i * 3 + 1], d[i * 3 + 2]) * unit;
            }
            m.vertices = v;
            m.bounds = of.bounds;
            m.UploadMeshData(true);
            return m;
        }
    }
}
