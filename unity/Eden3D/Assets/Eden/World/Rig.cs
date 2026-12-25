// Bones, and the moves that turn them, thirty poses a second.
using System.Collections.Generic;
using Newtonsoft.Json.Linq;
using UnityEngine;

namespace GardenOfEden.World
{
    public class RigPlan
    {
        public string[] names;
        public int[] parent;
        public Vector3[] pos, scale;
        public Quaternion[] rot;
        public Matrix4x4[] bind;

        public RigPlan(JToken bones)
        {
            var a = (JArray)bones;
            int n = a.Count;
            names = new string[n]; parent = new int[n]; pos = new Vector3[n]; scale = new Vector3[n]; rot = new Quaternion[n]; bind = new Matrix4x4[n];
            for (int i = 0; i < n; i++)
            {
                var b = a[i];
                names[i] = (string)b["n"];
                parent[i] = (int)b["par"];
                Vector4 p = Pack.Vec(b["p"]), q = Pack.Vec(b["q"]), s = Pack.Vec(b["s"]);
                pos[i] = p; scale[i] = s; rot[i] = new Quaternion(q.x, q.y, q.z, q.w);
                var m = new Matrix4x4();
                var c = (JArray)b["bind"];
                for (int k = 0; k < 16; k++) m[k] = (float)c[k];   // column by column, as Unity keeps it
                bind[i] = m;
            }
        }

        public Transform[] Build(Transform root)
        {
            var t = new Transform[names.Length];
            for (int i = 0; i < t.Length; i++) t[i] = new GameObject(names[i]).transform;
            for (int i = 0; i < t.Length; i++)
            {
                t[i].SetParent(parent[i] < 0 ? root : t[parent[i]], false);
                t[i].localPosition = pos[i];
                t[i].localRotation = rot[i];
                t[i].localScale = scale[i];
            }
            return t;
        }

        public static SkinnedMeshRenderer Skin(Transform root, string name, Mesh mesh, Transform[] bones, Material mat, bool shadow, float reach)
        {
            var o = new GameObject(name);
            o.transform.SetParent(root, false);
            var r = o.AddComponent<SkinnedMeshRenderer>();
            r.sharedMesh = mesh;
            r.bones = bones;
            r.rootBone = root;
            r.sharedMaterial = mat;
            r.localBounds = new Bounds(new Vector3(0, reach * .5f, 0), Vector3.one * reach * 1.6f);
            r.shadowCastingMode = shadow ? UnityEngine.Rendering.ShadowCastingMode.On : UnityEngine.Rendering.ShadowCastingMode.Off;
            r.receiveShadows = shadow;
            r.lightProbeUsage = UnityEngine.Rendering.LightProbeUsage.Off;
            r.reflectionProbeUsage = UnityEngine.Rendering.ReflectionProbeUsage.Off;
            return r;
        }
    }

    /// <summary>Every move a person has (Tools/moves/people.py). All bodies share the same bones, so they share the moves; how far the hips go is told as a part of their own height.</summary>
    public class Moves
    {
        public class Clip { public string name; public float dur; public int poses; public bool once; public short[] q; public Vector3[] hip; }

        public readonly Dictionary<string, Clip> clips = new Dictionary<string, Clip>();
        public readonly int bones;
        public readonly int hips;
        static Moves had;
        public static Moves All => had ?? (had = new Moves(Pack.Load("moves")));

        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.SubsystemRegistration)]
        static void Forget() => had = null;

        Moves(Pack p)
        {
            var names = (JArray)p.head["bones"];
            bones = names.Count;
            for (int i = 0; i < bones; i++) if ((string)names[i] == "Hips") hips = i;
            foreach (var c in p.head["clips"])
            {
                int k = (int)c["k"];
                clips[(string)c["n"]] = new Clip { name = (string)c["n"], dur = (float)c["dur"], once = (bool)c["once"], poses = k, q = p.Shorts((int)c["q"], k * bones * 4), hip = p.Points((int)c["hip"], k) };
            }
        }

        /// <summary>Sets every bone to the pose nearest to this moment.</summary>
        public void Pose(Clip c, float at, Transform[] to)
        {
            Split(c, at, out int a, out int b, out float f);
            if (f > .5f) a = b;
            for (int i = 0; i < to.Length; i++) to[i].localRotation = Read(c, a, i);
        }

        public Quaternion Turn(Clip c, int bone, float at)
        {
            Split(c, at, out int a, out int b, out float f);
            return Quaternion.Slerp(Read(c, a, bone), Read(c, b, bone), f);
        }

        /// <summary>How far the hips are from where they rest, as a part of their height.</summary>
        public Vector3 Hip(Clip c, float at)
        {
            Split(c, at, out int a, out int b, out float f);
            return Vector3.Lerp(c.hip[a], c.hip[b], f);
        }

        static void Split(Clip c, float at, out int a, out int b, out float f)
        {
            // a move done once stops at its end; the others go round
            float x = (c.once ? Mathf.Clamp(at, 0, c.dur) : Mathf.Repeat(at, c.dur)) / c.dur * (c.poses - 1);
            a = Mathf.Min((int)x, c.poses - 1);
            b = Mathf.Min(a + 1, c.poses - 1);
            f = x - a;
        }

        Quaternion Read(Clip c, int pose, int bone)
        {
            int i = (pose * bones + bone) * 4;
            const float k = 1f / 32767f;
            return new Quaternion(c.q[i] * k, c.q[i + 1] * k, c.q[i + 2] * k, c.q[i + 3] * k);
        }
    }
}
