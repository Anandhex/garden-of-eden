// What stands about in the place today (N133), as the server laid it out: which of it the kit has a model for, what is only the state of the ground,
// and what is in a walker's way. No Unity types, so it can be checked anywhere.
using System;
using System.Collections.Generic;
using GardenOfEden.Net;

namespace GardenOfEden.World
{
    /// <summary>One thing set down: metres, z north; `turn` as the server has it (0 faces south, a quarter turn east).</summary>
    public struct Good { public PropKind kind; public float x, z, turn, size; /** It stands at this height, whatever the ground does. */ public bool set; public float y; }

    public partial class Layout
    {
        /// <summary>What the kit has a finer model of, and how large it is set down.</summary>
        static readonly Dictionary<string, KeyValuePair<string, float>> Finer = new Dictionary<string, KeyValuePair<string, float>>
        {
            ["barrels_wall"] = new KeyValuePair<string, float>("barrel", 1), ["crates_wall"] = new KeyValuePair<string, float>("crates", .85f), ["sacks_wall"] = new KeyValuePair<string, float>("sacks", .9f),
            ["bench_wall"] = new KeyValuePair<string, float>("bench", .9f), ["haycock"] = new KeyValuePair<string, float>("haystack", .62f),
        };
        /// <summary>What the kit has no model of, for Goods.cs to build.</summary>
        public readonly List<Good> goods = new List<Good>();
        /// <summary>Houses the kit has no model of, for another Goods.cs to build.</summary>
        public readonly List<Good> houses = new List<Good>();
        /// <summary>How far a house's walls stand in from the edge of its tiles, in metres: east and west, then north and south.</summary>
        readonly Dictionary<long, float[]> inset = new Dictionary<long, float[]>();

        void Walls(int x, int y, int w, int h, float ew, float ns)
        {
            var a = new[] { Math.Max(0, ew), Math.Max(0, ns) };
            for (int j = y; j < y + h; j++) for (int i = x; i < x + w; i++) inset[Tile(i, j)] = a;
        }

        /// <summary>Sets out the yards and the lanes. After the houses, before what grows.</summary>
        public void Yards(PropBook book, List<Put> o)
        {
            var d = land.mirror.dressing;
            if (d == null) return;
            foreach (var p in d.at)
            {
                if (p.Length < 5 || !book.kinds.TryGetValue(d.kinds[(int)p[0]], out var kind)) continue;
                string k = d.kinds[(int)p[0]];
                double px = p[1], py = p[2];
                float turn = (float)p[3], size = (float)p[4];
                int tx = (int)Math.Floor(px), ty = (int)Math.Floor(py);
                // worn and fouled ground is the ground's own to show
                if (k == "paving") continue;
                if (k == "trodden") { land.worn[Tile(tx, ty)] = .8f; continue; }
                if (k == "mudpatch" || k == "slops") { land.muck[Tile(tx, ty)] = 1; continue; }
                if (k == "heap" || k == "midden" || k == "dungbricks" || k == "sty") land.muck[Tile(tx, ty)] = .8f;
                float x = (float)(px - land.ox) * T, south = (float)(py - land.oy) * T, sin = (float)Math.Sin(turn), cos = (float)Math.Cos(turn);
                // against a wall: the wall may stand in from the edge of its tile
                if (kind.round < .3f && inset.TryGetValue(Tile((int)Math.Floor(px - sin * .3), (int)Math.Floor(py - cos * .3)), out var back) && !land.Built(tx, ty) | OnEdge(px, sin) | OnEdge(py, cos))
                {
                    float by = Math.Abs(sin) > .7f ? back[0] : back[1];
                    x -= sin * by; south -= cos * by;
                }
                if (kind.round > .2f)
                {
                    land.kept.Add(Tile(tx, ty));
                    { float wide = Math.Min(kind.round, .5f) * T * .85f; solid.Add(new[] { x, -south, wide, Usual, kind.High * size * T }); }
                }
                else if (kind.lies) land.kept.Add(Tile(tx, ty));
                if (Finer.TryGetValue(k, out var fine))
                {
                    float off = kind.round < .3f ? .42f : 0;   // the model's middle, clear of the wall
                    o.Add(Set(fine.Key, x + sin * off, land.Height(x + sin * off, -south - cos * off), south + cos * off, turn, fine.Value * size, fine.Value * size, fine.Value * size));
                    continue;
                }
                // a lamp in the street, and what the mages have lit (N135)
                if (Lights.TryGetValue(k, out var up)) lamps.Add(new[] { x + sin * .3f, land.Height(x, -south) + up * T, -(south + cos * .3f), k == "streetlamp" ? 0 : 1 });
                // towers and spires are seen from as far off as the houses are, and stand on the ground the building does
                if (kind.High > 3)
                {
                    houses.Add(new Good { kind = kind, x = x, z = -south, turn = turn, size = size, set = true, y = land.High(tx, ty, tx, ty) });
                    continue;
                }
                goods.Add(new Good { kind = kind, x = x, z = -south, turn = turn, size = size });
            }
        }

        /// <summary>What gives light, and how high up it does (tiles).</summary>
        static readonly Dictionary<string, float> Lights = new Dictionary<string, float> { ["streetlamp"] = 2.05f, ["magelamp"] = 1.95f, ["wardstone"] = 1.3f, ["magefountain"] = 1.6f, ["bay_enchanter"] = 1.7f };

        static bool OnEdge(double v, float way) => Math.Abs(way) > .7f && Math.Abs(v - Math.Round(v)) < .02;
    }
}
