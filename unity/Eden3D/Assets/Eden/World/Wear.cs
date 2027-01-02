// The clothes for the seasons that go over a painted person: a wool coat, a fur coat, a cloak, and a hood up or lying back (Tools/villager/wrapfit.py).
// Each has been fitted to each body beforehand. What a coat covers is left out of the body under it, so that nothing pokes through.
using System.Collections.Generic;
using Newtonsoft.Json.Linq;
using UnityEngine;

namespace GardenOfEden.World
{
    /// <summary>All the clothes that fit one body. strands: the loose hairs of fur, seen close by; null for cloth.</summary>
    public class WearPlan
    {
        public class Set { public string kind, pic; public Mesh near, far, strands; public float mid; public Texture2D colour, bumps; }

        static readonly string[] Order = { "wool", "fur", "cloak", "hood", "hooddown" };
        public readonly Dictionary<string, Set> sets = new Dictionary<string, Set>();
        // for each of the body's meshes (near, far, face) and each of its triangles, a bit for every garment that covers it
        readonly byte[][] under = new byte[3][];
        // how far each point of the body's skirt is drawn in under a coat, and how far forward the middle is that it is drawn to
        readonly byte[][] pull = new byte[3][];
        readonly float axis;
        readonly Dictionary<int, Mesh> bare = new Dictionary<int, Mesh>();
        static readonly Dictionary<string, WearPlan> had = new Dictionary<string, WearPlan>();

        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.SubsystemRegistration)]
        static void Forget() => had.Clear();

        /// <summary>The clothes for this person; null if none have been made to fit.</summary>
        public static WearPlan For(PersonPlan p)
        {
            if (p.hero == null) return null;
            if (!had.TryGetValue(p.hero, out var w)) had[p.hero] = w = Resources.Load<TextAsset>("Eden/Models/wear_" + p.hero) == null ? null : new WearPlan("wear_" + p.hero, p);
            return w;
        }

        WearPlan(string file, PersonPlan of)
        {
            var p = Pack.Load(file);
            foreach (var s in p.head["sets"])
            {
                string pic = (string)s["pic"];
                sets[(string)s["k"]] = new Set { kind = (string)s["k"], pic = pic, mid = (float)s["mid"], near = p.Mesh(s["meshes"][0], of.rig.bind, true), far = p.Mesh(s["meshes"][1], of.rig.bind), strands = ((JArray)s["meshes"]).Count > 2 ? p.Mesh(s["meshes"][2], of.rig.bind, true) : null, colour = Kit.Pic(pic + "_c"), bumps = Kit.Pic(pic + "_n") };
            }
            var h = (JArray)p.head["hide"];
            axis = (float)p.head["axis"];
            for (int i = 0; i < 3 && i < h.Count; i++) { under[i] = p.Bytes((int)h[i]["o"], (int)h[i]["n"]); pull[i] = p.Bytes((int)h[i]["pull"], (int)h[i]["v"]); }
        }

        public static int Bit(string kind) => 1 << System.Array.IndexOf(Order, kind);
        /// <summary>What this piece covers: a cloak has its hood on it, lying back or up (Tools/villager/wearjoin.py).</summary>
        public static int Bits(string kind) => kind == "cloak" ? Bit("cloak") | Bit("hooddown") : kind == "cloakhood" ? Bit("cloak") | Bit("hood") : Bit(kind);

        /// <summary>The body without what these clothes cover. Kept, since many wear the same.</summary>
        public Mesh Bare(PersonPlan p, int which, int bits)
        {
            var whole = which == 0 ? p.near : which == 1 ? p.far : p.face;
            var u = under[which];
            if (bits == 0 || u == null) return whole;
            int key = which << 8 | bits;
            if (bare.TryGetValue(key, out var m) && m != null) return m;
            var t = p.Triangles(which);
            if (t.Length != u.Length * 3) { Debug.LogWarning("clothes made for another " + p.name); return whole; }
            var left = new List<int>(t.Length);
            for (int i = 0; i < u.Length; i++) if ((u[i] & bits) == 0) { left.Add(t[i * 3]); left.Add(t[i * 3 + 1]); left.Add(t[i * 3 + 2]); }
            m = Object.Instantiate(whole);
            m.name = whole.name;
            if ((bits & (Bit("wool") | Bit("fur"))) != 0)
            {
                var v = m.vertices;
                for (int i = 0; i < v.Length && i < pull[which].Length; i++)
                {
                    float k = 1 - pull[which][i] / 255f * .34f;
                    v[i] = new Vector3(v[i].x * k, v[i].y, axis + (v[i].z - axis) * k);
                }
                m.vertices = v;
            }
            m.SetTriangles(left, 0, false);
            m.UploadMeshData(which == 1);
            return bare[key] = m;
        }
    }
}
