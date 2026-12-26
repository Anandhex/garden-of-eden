// The things that stand about in a place's yards, lanes and squares (N133): what each is put together from. The catalog is the one the web view
// draws (packages/shared/src/view/propKinds.ts), copied here as Resources/Eden/Models/props.bytes by `npm run props`. Lengths are in tiles, y runs
// south and a turn of 0 faces south, as the server has them. No Unity types, so it can be checked anywhere.
using System.Collections.Generic;
using Newtonsoft.Json.Linq;

namespace GardenOfEden.World
{
    public struct PropPart
    {
        /// <summary>b box, c cylinder (w across below, d above), s ball, r gable roof, q sheet, g flat round on the ground; and for houses (Houses.cs) o an oval drum, w by d across, `end` of that at the top, and f a hipped block, drawn in by `end` at the top.</summary>
        public char solid;
        public string stuff;
        public float x, up, y, w, h, d, turn, tilt, end;
    }

    public class PropKind
    {
        /// <summary>How far it reaches, in tiles, for whoever walks round it; 0 for what is stepped over or hangs on a wall.</summary>
        public float round;
        /// <summary>It follows the ground up hill and down.</summary>
        public bool lies;
        public PropPart[] parts;
        float high = -1;
        /// <summary>How far up it reaches, in tiles.</summary>
        public float High { get { if (high < 0) { high = 0; foreach (var p in parts) high = System.Math.Max(high, p.up + p.h); } return high; } }
    }

    public class PropBook
    {
        public readonly Dictionary<string, string> stuff = new Dictionary<string, string>();
        public readonly Dictionary<string, PropKind> kinds = new Dictionary<string, PropKind>();

        public static PropBook Read(string json)
        {
            var o = JObject.Parse(json);
            var b = new PropBook();
            foreach (var s in (JObject)o["stuff"]) b.stuff[s.Key] = (string)s.Value;
            foreach (var k in (JObject)o["kinds"])
            {
                var parts = new List<PropPart>();
                foreach (var a in (JArray)k.Value["parts"])
                {
                    float N(int i) => ((JArray)a).Count > i ? (float)a[i] : 0;
                    parts.Add(new PropPart { solid = ((string)a[0])[0], stuff = (string)a[1], x = N(2), up = N(3), y = N(4), w = N(5), h = N(6), d = N(7), turn = N(8), tilt = N(9) });
                }
                b.kinds[k.Key] = new PropKind { round = (float)k.Value["round"], lies = (bool?)k.Value["lies"] == true, parts = parts.ToArray() };
            }
            return b;
        }
    }
}
