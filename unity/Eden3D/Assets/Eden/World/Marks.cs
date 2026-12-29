// The marks of weather and use: cracks, rain streaks, grime, moss, stains and puddles, laid over walls and streets as boxes (EdenMark.shader). All of them
// are one mesh, made again when the town is set out again.
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

namespace GardenOfEden.World
{
    public class Marks
    {
        const int Crack = 0, Streak = 1, Grime = 2, Moss = 3, Stain = 4, Puddle = 5;
        const float T = Land.Tile;
        readonly List<Vector3> at = new List<Vector3>();
        readonly List<Vector4> mid = new List<Vector4>(), face = new List<Vector4>(), size = new List<Vector4>();
        readonly List<int> tris = new List<int>();
        readonly Mesh mesh;
        readonly MeshRenderer drawn;
        // the corners of a box, two triangles to a side
        static readonly int[] Box = { 0, 2, 1, 1, 2, 3, 4, 5, 6, 5, 7, 6, 0, 1, 4, 1, 5, 4, 2, 6, 3, 3, 6, 7, 0, 4, 2, 2, 4, 6, 1, 3, 5, 3, 7, 5 };

        public Marks(Transform root)
        {
            mesh = new Mesh { name = "marks", indexFormat = IndexFormat.UInt32 };
            var o = new GameObject("Marks");
            o.transform.SetParent(root, false);
            o.AddComponent<MeshFilter>().sharedMesh = mesh;
            drawn = o.AddComponent<MeshRenderer>();
            drawn.sharedMaterial = Kit.New("EdenMark");
            drawn.shadowCastingMode = ShadowCastingMode.Off;
            drawn.receiveShadows = false;
        }

        void Put(int kind, Vector3 c, Vector3 to, float w, float h, float deep, float much, float own)
        {
            var side = Mathf.Abs(to.y) > .5f ? new Vector3(Mathf.Cos(own * 6.28f), 0, Mathf.Sin(own * 6.28f)) : new Vector3(to.z, 0, -to.x);
            var up = Mathf.Abs(to.y) > .5f ? Vector3.Cross(to, side) : Vector3.up;
            int n = at.Count;
            for (int i = 0; i < 8; i++)
            {
                at.Add(c + side * ((i & 1) == 0 ? -w : w) + up * ((i & 2) == 0 ? -h : h) + to * ((i & 4) == 0 ? -deep : deep));
                mid.Add(new Vector4(c.x, c.y, c.z, own)); face.Add(new Vector4(to.x, to.y, to.z, kind)); size.Add(new Vector4(w, h, deep, much));
            }
            foreach (int q in Box) tris.Add(n + q);
        }

        /// <summary>Marks for these houses, and for the streets between them. paved: the middle of the paving, and how far it goes.</summary>
        public void Set(Land land, List<Net.PlanBuilding> all, Vector3 paved, Vector3 near)
        {
            at.Clear(); mid.Clear(); face.Clear(); size.Clear(); tris.Clear();
            foreach (var b in all)
            {
                int x = (int)b.x, y = (int)b.y, w = Mathf.Max(1, Mathf.RoundToInt((float)b.w)), h = Mathf.Max(1, Mathf.RoundToInt((float)b.h));
                float cx = (x + w / 2f - land.ox) * T, cz = -(y + h / 2f - land.oy) * T;
                if ((new Vector2(cx, cz) - new Vector2(near.x, near.z)).sqrMagnitude > 90 * 90 || b.look?.form == "round" || b.kind == "market") continue;
                for (int s = 0; s < 4; s++)
                {
                    var to = s == 0 ? Vector3.forward : s == 1 ? Vector3.right : s == 2 ? Vector3.back : Vector3.left;
                    float half = (s % 2 == 0 ? h : w) * T / 2, wide = (s % 2 == 0 ? w : h) * T / 2;
                    var along = new Vector3(to.z, 0, -to.x);
                    var wall = new Vector3(cx, 0, cz) + to * (half - .42f);
                    float g = land.Height(wall.x + to.x * .8f, wall.z + to.z * .8f);
                    float R(int k) => Land.Hash(b.id * 7 + s, 300 + k);
                    void On(int kind, float where, float high, float ww, float hh, float much, int k)
                    {
                        var c = wall + along * (where * (wide - .5f)); c.y = g + high;
                        Put(kind, c, to, ww, hh, .58f, much, R(k));
                    }
                    On(Grime, 0, .42f, wide, .55f, .85f, 1);
                    On(Streak, R(2) * 2 - 1, 1.55f, .5f + R(3) * .5f, 1.0f, .9f, 4);
                    if (wide > 2) On(Streak, R(5) * 2 - 1, 1.7f, .4f + R(6) * .6f, .9f, .8f, 7);
                    if (R(8) < .45f) On(Crack, R(9) * 1.6f - .8f, .9f + R(10) * .9f, .45f, .55f + R(11) * .4f, .9f, 12);
                    // moss likes the north side
                    if (R(13) < (s == 0 ? .9f : .3f)) On(Moss, R(14) * 1.6f - .8f, .25f + R(15) * .4f, .7f + R(16) * .6f, .5f, .9f, 17);
                }
            }
            // the ground: a mark here and there, by the tile
            int tx = land.TileX(near.x), ty = land.TileY(near.z);
            const int Far = 32;
            for (int j = ty - Far; j <= ty + Far; j++) for (int i = tx - Far; i <= tx + Far; i++)
            {
                float r = Land.Hash(i * 31 + 7, j * 17 + 3);
                if (r > .16f || land.Built(i, j)) continue;
                int g = land.Ground(i, j);
                if (g != Land.Town && g != Land.Road && g != Land.Path && g != Land.Yard) continue;
                float a = Land.Hash(i, j + 91), c = Land.Hash(i + 57, j), X = land.X(i) + (a - .5f) * T, Z = land.Z(j) + (c - .5f) * T;
                bool stone = g == Land.Town && paved.z > 0 && (new Vector2(X, Z) - new Vector2(paved.x, paved.y)).sqrMagnitude < paved.z * paved.z;
                var p = new Vector3(X, land.Height(X, Z), Z);
                if (r < .025f) Put(Puddle, p, Vector3.up, .5f + a * .7f, .4f + c * .5f, .16f, 1, a);
                else if (r < .09f) Put(Stain, p, Vector3.up, .5f + c * .8f, .5f + a * .7f, .22f, .9f, c);
                else if (stone && r < .13f) Put(Crack, p, Vector3.up, .6f, .8f + a * .5f, .2f, .8f, a);
                else if (stone) Put(Moss, p, Vector3.up, .5f + a * .5f, .5f + c * .5f, .2f, .6f, c);
            }
            mesh.Clear();
            mesh.SetVertices(at); mesh.SetUVs(0, mid); mesh.SetUVs(1, face); mesh.SetUVs(2, size);
            mesh.SetTriangles(tris, 0);
            mesh.bounds = new Bounds(near, Vector3.one * 400);
        }
    }
}
