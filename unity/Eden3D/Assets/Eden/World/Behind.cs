// What a house hides. Unity can work this out beforehand for a scene that never changes; here the town is built as it is told, so each frame the nearest
// houses are taken as plain boxes, a little smaller than they are, and whatever lies wholly in the blind space behind one of them is not drawn.
using System.Collections.Generic;
using UnityEngine;

namespace GardenOfEden.World
{
    public static class Behind
    {
        struct Block { public Vector3 a, b; }
        static readonly List<Block> all = new List<Block>();
        static readonly List<(float far, Block block)> order = new List<(float, Block)>();
        static readonly Block[] near = new Block[24];
        static int n;
        static Vector3 eye;
        /// <summary>How many things were left out this frame.</summary>
        public static int hidden;

        public static void Set(Land land, List<Net.PlanBuilding> houses)
        {
            all.Clear();
            foreach (var b in houses)
            {
                // a tent is round and a market open
                if (b.kind == "market" || b.look?.form == "round" || b.look?.stilts > 0) continue;
                int x = (int)b.x, y = (int)b.y, w = Mathf.Max(1, Mathf.RoundToInt((float)b.w)), h = Mathf.Max(1, Mathf.RoundToInt((float)b.h));
                float x0 = (x - land.ox) * Land.Tile + .6f, x1 = (x + w - land.ox) * Land.Tile - .6f, z1 = -(y - land.oy) * Land.Tile - .6f, z0 = -(y + h - land.oy) * Land.Tile + .6f;
                if (x1 - x0 < 1 || z1 - z0 < 1) continue;
                float g = land.Height((x0 + x1) / 2, (z0 + z1) / 2), high = b.look == null ? 2.2f : Houses.High(b.look) - .1f;
                all.Add(new Block { a = new Vector3(x0, g - 3, z0), b = new Vector3(x1, g + high, z1) });
            }
        }

        /// <summary>Once a frame, before anything is drawn. Indoors nothing is hidden, as the house is opened up.</summary>
        public static void Look(Vector3 from, bool outdoors)
        {
            eye = from; n = 0; hidden = 0;
            if (!outdoors) return;
            order.Clear();
            foreach (var q in all)
            {
                float dx = Mathf.Max(0, Mathf.Max(q.a.x - eye.x, eye.x - q.b.x)), dz = Mathf.Max(0, Mathf.Max(q.a.z - eye.z, eye.z - q.b.z)), d = dx * dx + dz * dz;
                // from within a wall one sees out
                if (d < .04f && eye.y < q.b.y + .3f) { n = 0; return; }
                if (d < 45 * 45) order.Add((d, q));
            }
            order.Sort((p, q) => p.far.CompareTo(q.far));
            n = Mathf.Min(near.Length, order.Count);
            for (int i = 0; i < n; i++) near[i] = order[i].block;
        }

        static bool Through(in Block q, float x, float y, float z)
        {
            float t0 = 0, t1 = 1;
            return Slab(eye.x, x - eye.x, q.a.x, q.b.x, ref t0, ref t1) && Slab(eye.z, z - eye.z, q.a.z, q.b.z, ref t0, ref t1) && Slab(eye.y, y - eye.y, q.a.y, q.b.y, ref t0, ref t1);
        }

        static bool Slab(float o, float d, float a, float b, ref float t0, ref float t1)
        {
            if (Mathf.Abs(d) < 1e-6f) return o > a && o < b;
            float p = (a - o) / d, q = (b - o) / d;
            if (p > q) (p, q) = (q, p);
            if (p > t0) t0 = p;
            if (q < t1) t1 = q;
            return t0 < t1;
        }

        /// <summary>Is all of this box behind one house? If the lines to all its corners go through the same box, so do those to everything between them.</summary>
        public static bool Hides(Bounds box)
        {
            Vector3 c = box.center, a = box.min, b = box.max;
            for (int i = 0; i < n; i++)
            {
                ref var q = ref near[i];
                if (!Through(q, c.x, b.y, c.z)) continue;
                if (Through(q, a.x, b.y, a.z) && Through(q, b.x, b.y, a.z) && Through(q, a.x, b.y, b.z) && Through(q, b.x, b.y, b.z)
                    && Through(q, a.x, a.y, a.z) && Through(q, b.x, a.y, a.z) && Through(q, a.x, a.y, b.z) && Through(q, b.x, a.y, b.z)) { hidden++; return true; }
            }
            return false;
        }
    }
}
