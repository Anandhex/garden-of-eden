// What the player stands on besides the land itself: the tops of rocks, found from their own shapes. The server knows nothing of
// cliffs and boulders and walks straight over them, so here they are ground, never a wall: stepped onto, jumped onto, or climbed.
using System.Collections.Generic;
using UnityEngine;

namespace GardenOfEden.World
{
    public class Footing
    {
        /// <summary>What is stepped onto without a thought, in metres; and how far round the player a rock is felt.</summary>
        public const float Step = .6f, Round = .25f;
        const float Jump = 5.6f, Pull = 13, Climb = 2.4f, Cell = 4, None = -1e6f;

        class Shape { public Vector2 from; public int w, d; public float[] top; public float reach; }
        struct Stone { public Shape shape; public Put at; public float sin, cos; }
        const float Fine = .15f;
        readonly Kit kit;
        readonly Dictionary<string, Shape> shapes = new Dictionary<string, Shape>();
        readonly Dictionary<Vector2Int, List<Stone>> cells = new Dictionary<Vector2Int, List<Stone>>();

        /// <summary>Whether the player is off the ground, and how fast they rise.</summary>
        public bool air;
        /// <summary>Whether they are on their way up a rock.</summary>
        public bool climbs { get; private set; }
        float rise, pushed;

        public Footing(Kit kit) { this.kit = kit; }

        /// <summary>Take the rocks out of what has been set down.</summary>
        public void Set(params List<Put>[] all)
        {
            cells.Clear();
            foreach (var puts in all) foreach (var p in puts)
            {
                if (!kit.stones.ContainsKey(p.prim)) continue;
                if (!shapes.TryGetValue(p.prim, out var s)) shapes[p.prim] = s = Look(kit.stones[p.prim]);
                float r = s.reach * Mathf.Max(p.sx, p.sz), a = p.yaw * Mathf.Deg2Rad;
                var one = new Stone { shape = s, at = p, sin = Mathf.Sin(a), cos = Mathf.Cos(a) };
                for (int i = Mathf.FloorToInt((p.x - r) / Cell); i <= Mathf.FloorToInt((p.x + r) / Cell); i++)
                    for (int j = Mathf.FloorToInt((p.z - r) / Cell); j <= Mathf.FloorToInt((p.z + r) / Cell); j++)
                    {
                        var k = new Vector2Int(i, j);
                        if (!cells.TryGetValue(k, out var l)) cells[k] = l = new List<Stone>();
                        l.Add(one);
                    }
            }
        }

        // a rock from above: how high it is at each point of a fine grid
        static Shape Look(KeyValuePair<Vector3[], int[]> m)
        {
            Vector3[] v = m.Key;
            int[] t = m.Value;
            float x0 = float.MaxValue, z0 = float.MaxValue, x1 = float.MinValue, z1 = float.MinValue, reach = 0;
            foreach (var p in v) { x0 = Mathf.Min(x0, p.x); z0 = Mathf.Min(z0, p.z); x1 = Mathf.Max(x1, p.x); z1 = Mathf.Max(z1, p.z); reach = Mathf.Max(reach, new Vector2(p.x, p.z).magnitude); }
            var s = new Shape { from = new Vector2(x0, z0), w = Mathf.CeilToInt((x1 - x0) / Fine) + 1, d = Mathf.CeilToInt((z1 - z0) / Fine) + 1, reach = reach };
            s.top = new float[s.w * s.d];
            for (int i = 0; i < s.top.Length; i++) s.top[i] = None;
            for (int q = 0; q < t.Length; q += 3)
            {
                Vector3 a = v[t[q]], b = v[t[q + 1]], c = v[t[q + 2]];
                float area = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z);
                if (Mathf.Abs(area) < 1e-7f) continue;
                int i0 = Mathf.CeilToInt((Mathf.Min(a.x, Mathf.Min(b.x, c.x)) - x0) / Fine), i1 = Mathf.FloorToInt((Mathf.Max(a.x, Mathf.Max(b.x, c.x)) - x0) / Fine);
                int j0 = Mathf.CeilToInt((Mathf.Min(a.z, Mathf.Min(b.z, c.z)) - z0) / Fine), j1 = Mathf.FloorToInt((Mathf.Max(a.z, Mathf.Max(b.z, c.z)) - z0) / Fine);
                for (int j = j0; j <= j1; j++) for (int i = i0; i <= i1; i++)
                {
                    float x = x0 + i * Fine, z = z0 + j * Fine;
                    float u = ((x - a.x) * (c.z - a.z) - (c.x - a.x) * (z - a.z)) / area, w = ((b.x - a.x) * (z - a.z) - (x - a.x) * (b.z - a.z)) / area;
                    if (u < -1e-3f || w < -1e-3f || u + w > 1.001f) continue;
                    int k = j * s.w + i;
                    s.top[k] = Mathf.Max(s.top[k], a.y + (b.y - a.y) * u + (c.y - a.y) * w);
                }
            }
            return s;
        }

        /// <summary>How high the highest rock is at a point; far below everything where there is none.</summary>
        public float Top(float x, float z)
        {
            float top = None;
            if (!cells.TryGetValue(new Vector2Int(Mathf.FloorToInt(x / Cell), Mathf.FloorToInt(z / Cell)), out var l)) return top;
            foreach (var o in l)
            {
                float dx = x - o.at.x, dz = z - o.at.z;
                var s = o.shape;
                int i = Mathf.RoundToInt(((dx * o.cos - dz * o.sin) / o.at.sx - s.from.x) / Fine), j = Mathf.RoundToInt(((dx * o.sin + dz * o.cos) / o.at.sz - s.from.y) / Fine);
                if (i < 0 || j < 0 || i >= s.w || j >= s.d) continue;
                float y = s.top[j * s.w + i];
                if (y > None) top = Mathf.Max(top, o.at.y + y * o.at.sy);
            }
            return top;
        }

        float Highest(float x, float z) => Mathf.Max(Top(x, z), Mathf.Max(Mathf.Max(Top(x + Round, z), Top(x - Round, z)), Mathf.Max(Top(x, z + Round), Top(x, z - Round))));

        /// <summary>Whether rock is in the way of a step for someone whose feet are at p.y. The way down is always open.</summary>
        public bool Bars(Vector3 p, float x, float z)
        {
            float to = Highest(x, z);
            return to > p.y + Step && to > Highest(p.x, p.z) + .01f;
        }

        /// <summary>Set down somewhere: on the ground there.</summary>
        public void Still() { air = climbs = false; rise = pushed = 0; }

        /// <summary>Where the feet are next. `barred`: walking against rock; `up`: the jump key was pressed.</summary>
        public float Feet(Vector3 p, float land, float speed, bool barred, bool up, float dt)
        {
            float top = Top(p.x, p.z), on = Mathf.Max(land, top), y = p.y;
            pushed = barred ? pushed + dt : 0;
            climbs = false;
            if (Mathf.Abs(y - on) > 12) { Still(); return on; }
            if (up && !air) { air = true; rise = Jump; pushed = 0; }
            // held against a rock: up it, hand over hand
            else if (pushed > .2f && rise <= 0) { air = false; climbs = true; rise = 0; return Mathf.Max(on, y + Climb * dt); }
            if (!air)
            {
                // the land is followed as it is, a rock is stepped up to; off an edge one falls
                if (y <= on) return Mathf.Max(land, Mathf.MoveTowards(y, on, (4 + speed * 2) * dt));
                if (y - on <= .35f + speed * dt * (top > land ? 3 : 14)) return Mathf.MoveTowards(y, on, (5 + speed * 14) * dt);
                air = true; rise = 0;
            }
            rise -= Pull * dt;
            y += rise * dt;
            if (y > on) return y;
            if (rise <= 0) { air = false; rise = 0; }
            return on;
        }
    }
}
