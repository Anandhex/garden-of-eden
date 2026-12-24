// What makes a place more than its houses: columns and a gable before the temple and the hall, statues and a fountain, ivy on old walls, banners, flags
// and bunting in the place's own colours, lanterns at the doors. No Unity types, so it can be checked anywhere.
using System;
using System.Collections.Generic;
using GardenOfEden.Net;

namespace GardenOfEden.World
{
    public partial class Layout
    {
        /// <summary>How rich and how big the place is, 0 to 1.</summary>
        float Means => land.mirror.map?.locale == null ? .5f : (float)land.mirror.map.locale.wealth;
        string Size => land.mirror.map?.locale?.size ?? "town";
        bool Large => Size == "town" || Size == "city" || Size == "capital";

        static readonly string[] Statues = { "statue_jug", "statue_elder", "statue_reader", "statue_crown" };

        void Statue(List<Put> o, float x, float south, float ry, int which, float sc = 1)
        {
            if (!Free(x, south)) return;
            float y = land.Height(x, -south) - .08f;
            o.Add(Set("pedestal", x, y, south, ry, sc, sc, sc));
            o.Add(Set(Statues[((which % 4) + 4) % 4], x, y + 1.6f * sc, south, ry, sc, sc, sc));
            solid.Add(new[] { x, -south, .75f * sc });
        }

        /// <summary>The front of a temple, hall or inn. (cx, cz) is its middle, `wall` how far the wall is from there, `half` half as long as that wall.</summary>
        bool Front(List<Put> o, PlanBuilding b, float cx, float cz, float g, int s, float doorAt, float wall, float half, bool temple, bool hall)
        {
            float ry = (float)Math.Atan2(OX[s], OY[s]);
            float X(float t, float d) => cx + (OX[s] != 0 ? OX[s] * (wall + d) : t);
            float Z(float t, float d) => cz + (OY[s] != 0 ? OY[s] * (wall + d) : t);
            bool Clear(float t0, float t1, float d1) { for (float t = t0; t <= t1 + .1f; t += .75f) for (float d = .8f; d <= d1; d += .75f) if (!Free(X(t, d), Z(t, d))) return false; return true; }
            float means = Means;
            bool grand = (temple || hall) && means > .34f && Size != "hamlet";
            bool done = false;
            float k = Math.Min(1, (half - Math.Abs(doorAt) + 1f) / 3.7f);
            if (grand && k > .6f && Clear(doorAt - 3.4f * k, doorAt + 3.4f * k, 4.2f))
            {
                float up = g + .45f, deep = 1.65f * 1.45f;
                o.Add(Set("steps", X(doorAt, 1.75f), g - .03f, Z(doorAt, 1.75f), ry, k, 1, 1.45f));
                land.floors.Add(new[] { X(doorAt, 1.75f), -Z(doorAt, 1.75f), OX[s] != 0 ? deep : 4.2f * k, OX[s] != 0 ? 4.2f * k : deep, .45f, up });
                done = true;
                foreach (float t in new[] { -3.05f, -1.35f, 1.35f, 3.05f })
                {
                    float x = X(doorAt + t * k, 2.55f), z = Z(doorAt + t * k, 2.55f);
                    o.Add(Set("column", x, up, z, ry, .92f, 1, .92f));
                    solid.Add(new[] { x, -z, .5f });
                }
                o.Add(Set("pediment", X(doorAt, 1.55f), up + 4.58f, Z(doorAt, 1.55f), ry, k * .98f, 1, 1.75f));
                if (Land.Hash(b.id, 21) < .7f) o.Add(Set("ivy_hang_a", X(doorAt + 2.6f * k, 3.15f), up + 4.9f, Z(doorAt + 2.6f * k, 3.15f), ry, 1, .9f, 1));
                int which = (int)(Land.Hash(b.id, 22) * 4);
                foreach (int m in new[] { -1, 1 })
                {
                    float t = doorAt + m * (3.4f * k + 1.7f);
                    if (Clear(t, t, 2.4f)) Statue(o, X(t, 2.2f), Z(t, 2.2f), ry, which + (m + 1) / 2, .95f);
                }
            }
            if (!Large && !temple && !hall) return done;
            // cloth on the wall either side of the door, and a flag at each corner of the hall
            float high = hall ? 6.3f : temple ? 5.6f : 4.7f;
            foreach (int m in new[] { -1, 1 })
            {
                float t = doorAt + m * (grand ? 4.6f * k : 2.6f);
                if (Math.Abs(t) < half - .5f && means > .25f) o.Add(Set(m < 0 ? "banner_a" : "banner_b", X(t, temple ? 1.02f : .42f), g + high, Z(t, temple ? 1.02f : .42f), ry, 1, 1, 1));
                float c = m * (half - .4f);
                if (hall && Free(X(c, 1.5f), Z(c, 1.5f))) { o.Add(Set(m < 0 ? "flag_a" : "flag_b", X(c, 1.5f), g - .1f, Z(c, 1.5f), .5f, 1, 1, 1)); solid.Add(new[] { X(c, 1.5f), -Z(c, 1.5f), .2f }); }
            }
            if (!grand || k <= .6f) Lantern(o, X(doorAt + 1.05f, .34f), g + 2.45f, Z(doorAt + 1.05f, .34f), ry);
            return done;
        }

        void Lantern(List<Put> o, float x, float y, float south, float ry) { o.Add(Set("lantern", x, y, south, ry, 1, 1, 1)); lamps.Add(new[] { x, y - .2f, -south }); }

        /// <summary>A line of bunting between two points.</summary>
        void Bunting(List<Put> o, float ax, float ay, float as_, float bx, float by, float bs)
        {
            float dx = bx - ax, dz = -(bs - as_), l = (float)Math.Sqrt(dx * dx + dz * dz);
            o.Add(new Put { prim = "bunting", x = (ax + bx) / 2, y = (ay + by) / 2, z = -(as_ + bs) / 2, yaw = (float)(-Math.Atan2(dz, dx) * 57.29578), sx = l / 8, sy = 1, sz = 1 });
        }

        /// <summary>The square: its fountain and statues, and cloth over the market.</summary>
        void Dressing(List<Put> o)
        {
            var spots = land.mirror.stage?.spots;
            if (spots == null) return;
            bool At(string k, out float x, out float s, out StageSpot p) { x = s = 0; if (!spots.TryGetValue(k, out p)) return false; x = (p.x + p.w / 2f - land.ox) * T; s = (p.y + p.h / 2f - land.oy) * T; return true; }
            float means = Means;
            if (Large && means > .4f && At("memorial", out float x, out float z, out _))
            {
                // over the square's own basin, if it has one
                int mx = land.TileX(x), my = land.TileY(-z), best = 145;
                for (int j = -12; j <= 12; j++) for (int i = -12; i <= 12; i++)
                    if (i * i + j * j < best && land.Basin(mx + i, my + j)) { best = i * i + j * j; x = land.X(mx + i); z = -land.Z(my + j); }
                if (Free(x, z))
                {
                    const float k = .86f;
                    float y = land.Height(x, -z) - .06f;
                    foreach (var n in new[] { "fountain", "fountain_water" }) o.Add(Set(n, x, y, z, 0, k, k, k));
                    solid.Add(new[] { x, -z, 2.7f * k });
                    land.pools.Add(new[] { x, -z, 2.7f * k + .4f });
                }
            }
            if (means > .3f && At("statue", out x, out z, out _)) Statue(o, x, z, 0, 3 + (int)(means * 7));
            if (Large && means > .55f && At("founder", out x, out z, out _)) Statue(o, x, z, -1.57f, 1);
            if (At("stalls", out x, out z, out var st) && means > .2f)
            {
                // four posts round the stalls, and lines of little flags from one to the next
                float hx = st.w * T / 2 + 1.1f, hz = st.h * T / 2 + 1.1f;
                var c = new[] { new[] { x - hx, z - hz }, new[] { x + hx, z - hz }, new[] { x + hx, z + hz }, new[] { x - hx, z + hz } };
                var up = new float[4];
                for (int i = 0; i < 4; i++)
                {
                    up[i] = land.Height(c[i][0], -c[i][1]) + 4.35f;
                    o.Add(Set("post", c[i][0], up[i] - 4.45f, c[i][1], 0, 1, 1, 1));
                    solid.Add(new[] { c[i][0], -c[i][1], .15f });
                }
                for (int i = 0; i < 4; i++) { int j = (i + 1) % 4; Bunting(o, c[i][0], up[i], c[i][1], c[j][0], up[j], c[j][1]); }
                Bunting(o, c[0][0], up[0], c[0][1], c[2][0], up[2], c[2][1]);
                for (int i = 0; i < 4; i += 2) Lantern(o, c[i][0], up[i] - .55f, c[i][1] + .16f, 0);
            }
        }
    }
}
