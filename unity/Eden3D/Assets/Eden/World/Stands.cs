// What people work and sit at outdoors: anvils, benches, tables, looms, tubs, counters and stools. The server says where each one is and
// which way whoever is at it faces; it stands there all day, with someone at it or not.
using System.Collections.Generic;
using GardenOfEden.Net;
using UnityEngine;

namespace GardenOfEden.World
{
    public class Stands
    {
        public class One
        {
            public Stand stand;
            /// <summary>Where whoever is at it stands, and how they are turned.</summary>
            public Vector3 at;
            public float dir;
            /// <summary>The middle of the thing itself, and how far it reaches: walked round.</summary>
            public Vector3 mid;
            public float round;
            public GameObject body, fire;
            /// <summary>Until when the fire under it burns: while someone is at it.</summary>
            public float lit = -1;
        }

        /// <summary>The meshes of each kind (Held.cs `Things`), all made round the feet of whoever is at it. The market's own stalls are Layout's.</summary>
        static readonly Dictionary<string, string[]> Of = new Dictionary<string, string[]>
        {
            ["anvil"] = new[] { "anvil" }, ["bench"] = new[] { "bench" }, ["trestle"] = new[] { "trestle" }, ["table"] = new[] { "table" }, ["cauldron"] = new[] { "cauldron" }, ["tub"] = new[] { "tub" },
            ["loom"] = new[] { "loom", "stool" }, ["wheel"] = new[] { "wheel", "stool" }, ["desk"] = new[] { "desk", "stool" }, ["stump"] = new[] { "stump" }, ["stool"] = new[] { "stool" }, ["counter"] = new[] { "counter" }, ["stall"] = new string[0],
        };

        readonly Mirror mirror;
        readonly Land land;
        readonly Transform root;
        readonly Dictionary<string, One> all = new Dictionary<string, One>();
        readonly Dictionary<long, List<One>> cells = new Dictionary<long, List<One>>();
        static readonly List<One> None = new List<One>();
        static long Cell(int x, int z) => ((long)x << 32) ^ (uint)z;

        public Stands(Mirror m, Land l, Transform root) { mirror = m; land = l; this.root = root; }

        public One Find(string id) => id != null && all.TryGetValue(id, out var o) ? o : null;

        /// <summary>Set out what the server names, and take away the rest. Again when the ground has changed: they stand on it.</summary>
        public void Set()
        {
            var named = new HashSet<string>();
            foreach (var s in mirror.stands)
            {
                if (s.kind == null || !Of.TryGetValue(s.kind, out var meshes)) continue;
                named.Add(s.id);
                if (!all.TryGetValue(s.id, out var o))
                {
                    all[s.id] = o = new One();
                    if (meshes.Length > 0)
                    {
                        o.body = new GameObject("stand " + s.kind);
                        o.body.transform.SetParent(root, false);
                        foreach (var n in meshes)
                        {
                            Part(o.body, n, Things.Paint);
                            if (Things.Get(n + "*") != null) { o.fire = Part(o.body, n + "*", Things.Glow); o.fire.SetActive(false); }
                        }
                    }
                }
                o.stand = s;
                o.dir = s.face == "n" ? 0 : s.face == "e" ? 90 : s.face == "s" ? 180 : 270;
                o.at = new Vector3(land.X(s.x), 0, land.Z(s.y));
                o.at.y = land.Height(o.at.x, o.at.z);
                bool seat = s.kind == "stool";
                o.mid = o.at + Quaternion.Euler(0, o.dir, 0) * new Vector3(0, 0, seat ? -.06f : .6f);
                o.round = s.kind == "stall" ? 0 : seat ? .2f : .42f;
                if (o.body == null) continue;
                o.body.transform.localPosition = o.at;
                o.body.transform.localRotation = Quaternion.Euler(0, o.dir, 0);
            }
            var gone = new List<string>();
            foreach (var id in all.Keys) if (!named.Contains(id)) gone.Add(id);
            foreach (var id in gone) { if (all[id].body != null) Object.Destroy(all[id].body); all.Remove(id); }
            cells.Clear();
            foreach (var o in all.Values)
            {
                if (o.round <= 0) continue;
                int x = Mathf.FloorToInt(o.mid.x / 2), z = Mathf.FloorToInt(o.mid.z / 2);
                for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++)
                {
                    long k = Cell(x + i, z + j);
                    if (!cells.TryGetValue(k, out var l)) cells[k] = l = new List<One>();
                    l.Add(o);
                }
            }
        }

        static GameObject Part(GameObject of, string name, Material mat)
        {
            var o = new GameObject(name);
            o.AddComponent<MeshFilter>().sharedMesh = Things.Get(name);
            o.AddComponent<MeshRenderer>().sharedMaterial = mat;
            o.transform.SetParent(of.transform, false);
            return o;
        }

        /// <summary>Those within a step or two of here.</summary>
        public List<One> Near(float x, float z) => cells.TryGetValue(Cell(Mathf.FloorToInt(x / 2), Mathf.FloorToInt(z / 2)), out var l) ? l : None;

        /// <summary>Someone is at it: it is of a height for them, and its fire burns.</summary>
        public void Use(One o, Person p)
        {
            if (o.body == null) return;
            o.lit = Time.time + 1;
            float k = p.root.localScale.y * p.HipHeight / .916f;
            if (Mathf.Abs(o.body.transform.localScale.y - k) > .005f) o.body.transform.localScale = Vector3.one * k;
        }

        public void Tick(Vector3 eye)
        {
            foreach (var o in all.Values)
            {
                if (o.body == null) continue;
                bool on = (o.at - eye).sqrMagnitude < 80 * 80 && !land.Built(land.TileX(o.at.x), land.TileY(o.at.z));
                if (o.body.activeSelf != on) o.body.SetActive(on);
                if (o.fire != null && o.fire.activeSelf != o.lit > Time.time) o.fire.SetActive(o.lit > Time.time);
            }
        }
    }
}
