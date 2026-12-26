// Doors that open: the leaf swings out from a dark doorway when someone goes in or comes out, or when the player walks up to it, and shuts after them.
// Drawing only: who is in and who is out is the server's.
using System.Collections.Generic;
using UnityEngine;

namespace GardenOfEden.World
{
    /// <summary>Where a door's leaf hangs: the middle of its foot, the way it faces (Unity's degrees), and how large it is.</summary>
    public struct Hinge { public int id; public float x, y, z, yaw, wide, high; }

    public class Doors
    {
        /// <summary>Which side of the leaf its straps are on, from its middle.</summary>
        const float Pin = .47f;
        const float Wide = 104;

        class Leaf { public Hinge at; public Vector3 front; public float open, want, hold; }
        readonly Dictionary<int, Leaf> leaves = new Dictionary<int, Leaf>();
        readonly Kit kit;
        readonly List<Matrix4x4> some = new List<Matrix4x4>();
        readonly Plane[] planes = new Plane[6];

        public Doors(Kit kit) { this.kit = kit; }

        /// <summary>These are the doors now. One right by the player was gone through a moment ago, and is still open.</summary>
        public void Set(List<Hinge> all, Vector3 me)
        {
            var was = new Dictionary<int, Leaf>(leaves);
            leaves.Clear();
            foreach (var h in all)
            {
                was.TryGetValue(h.id, out var l);
                bool fresh = l == null;
                if (fresh) l = new Leaf();
                l.at = h;
                l.front = Quaternion.Euler(0, h.yaw, 0) * Vector3.forward;
                if (fresh && Flat(new Vector3(h.x, 0, h.z) - me) < 2.2f) { l.open = 1; l.hold = .35f; }
                leaves[h.id] = l;
            }
        }

        static float Flat(Vector3 v) => Mathf.Sqrt(v.x * v.x + v.z * v.z);

        /// <summary>Someone is at this place to go through a door: the one there opens.</summary>
        public void Use(Vector3 p, float within = 1.7f)
        {
            Leaf best = null; float d = within;
            foreach (var l in leaves.Values) { float e = Flat(new Vector3(l.at.x, 0, l.at.z) - p); if (e < d) { d = e; best = l; } }
            if (best != null) best.hold = Mathf.Max(best.hold, .3f);
        }

        public void Tick(float dt, Vector3 me, float face)
        {
            var look = Quaternion.Euler(0, face, 0) * Vector3.forward;
            foreach (var l in leaves.Values)
            {
                var to = new Vector3(l.at.x - me.x, 0, l.at.z - me.z);
                float d = Flat(to);
                // the player walks up to it, not past it
                if (d < 1.9f && (d < .7f || Vector3.Dot(to / Mathf.Max(d, .01f), look) > .72f)) l.hold = Mathf.Max(l.hold, .2f);
                l.want = l.hold > 0 ? 1 : 0;
                l.hold -= dt;
                l.open = Mathf.MoveTowards(l.open, l.want, dt / (l.want > l.open ? .32f : .6f));
            }
        }

        public void Draw(Camera cam)
        {
            GeometryUtility.CalculateFrustumPlanes(cam, planes);
            var eye = cam.transform.position;
            some.Clear();
            foreach (var l in leaves.Values)
            {
                var p = new Vector3(l.at.x, l.at.y, l.at.z);
                if ((p - eye).sqrMagnitude > 160 * 160 || !GeometryUtility.TestPlanesAABB(planes, new Bounds(p + Vector3.up, Vector3.one * 5))) continue;
                // a room's own door goes with its wall, which is not drawn when the camera is behind it
                if (l.at.id < 0 && Vector3.Dot(eye - p, l.front) < .4f) continue;
                float k = l.open * l.open * (3 - 2 * l.open);
                some.Add(Matrix4x4.TRS(p, Quaternion.Euler(0, l.at.yaw, 0), new Vector3(l.at.wide, l.at.high, l.at.wide))
                    * Matrix4x4.TRS(new Vector3(Pin, 0, .06f), Quaternion.Euler(0, Wide * k, 0), Vector3.one) * Matrix4x4.TRS(new Vector3(-Pin, 0, -.06f), Quaternion.identity, Vector3.one));
            }
            if (some.Count == 0) return;
            var at = some.ToArray();
            var box = new Bounds(eye, Vector3.one * 330);
            foreach (var part in kit.prims["door_leaf"])
                Graphics.RenderMeshInstanced(new RenderParams(part.mat) { worldBounds = box, receiveShadows = true, shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.On }, part.mesh, 0, at);
        }
    }
}
