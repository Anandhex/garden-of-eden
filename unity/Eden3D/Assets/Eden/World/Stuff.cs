// The furniture of the game's rooms, each kind made in code (Shape.cs) on its own tile: its back to z -1.08, where the wall is, its front to +z.
// What it looks like follows who lives there: rough in a hovel, carved and polished in a great house.
using System.Collections.Generic;
using UnityEngine;

namespace GardenOfEden.World
{
    /// <summary>What a piece of furniture is told about where it stands.</summary>
    public class Spot
    {
        public string kind, room, house, trade;
        /// <summary>0 poor to 3 rich.</summary>
        public int wealth, seed;
        /// <summary>Its back to a wall, and one of its own kind to its left or right (as it looks out).</summary>
        public bool wall, left, right;
        /// <summary>How high the ceiling is.</summary>
        public float top = 3;
        public string cloth = "#a8392e", cloth2 = "#3f6f9a";
        /// <summary>What burns on it: where, and how brightly it lights the room.</summary>
        public readonly List<(Vector3 at, float size, float light)> fires = new List<(Vector3, float, float)>();
        int n;
        public float Any() => Land.Hash(seed, 91 + n++);
        public float Any(float a, float b) => a + (b - a) * Any();
        public string Of(params string[] a) => a[(int)(Any() * a.Length) % a.Length];
        public bool Rich => wealth >= 2;
    }

    public static class Stuff
    {
        public const float Back = -1.08f;
        static Quaternion Tip(float x, float y, float z) => Quaternion.Euler(x, y, z);

        // wood by how well they live: grey and rough, plain, dark and polished
        static Shape Wood(Shape s, Spot q, float fine = 1.6f) => s.On("planks", q.wealth == 0 ? "#bda88c" : q.wealth == 1 ? "#d8b48a" : q.wealth == 2 ? "#b8845a" : "#a06c4a", fine);
        static Shape Beam(Shape s, Spot q, float fine = 1.6f) => s.On("timber", q.wealth == 0 ? "#c9b9a4" : q.wealth == 1 ? "#cfa67c" : q.wealth == 2 ? "#b0805a" : "#98664a", fine);

        /// <summary>Make the piece on the tile set now. False when there is no such piece.</summary>
        public static bool Make(Shape s, Spot q)
        {
            switch (q.kind)
            {
                case "bed": Bed(s, q); break;
                case "straw": Straw(s, q); break;
                case "table": Table(s, q); break;
                case "desk": Desk(s, q); break;
                case "hearth": Hearth(s, q); break;
                case "oven": Oven(s, q); break;
                case "chest": Chest(s, q, false); break;
                case "strongbox": Chest(s, q, true); break;
                case "shelf": Shelf(s, q); break;
                case "cupboard": Cupboard(s, q); break;
                case "wardrobe": Wardrobe(s, q); break;
                case "anvil": Anvil(s, q); break;
                case "forge": Forge(s, q); break;
                case "loom": Loom(s, q); break;
                case "altar": Altar(s, q); break;
                case "pew": Pew(s, q); break;
                case "counter": Counter(s, q); break;
                case "barrel": Barrels(s, q); break;
                case "cell": Bars(s, q); break;
                case "throne": Throne(s, q); break;
                case "rack": Rack(s, q); break;
                case "bench": Bench(s, q); break;
                case "workbench": Workbench(s, q); break;
                case "sacks": Sacks(s, q); break;
                case "crates": Crates(s, q); break;
                case "candles": Candles(s, q); break;
                case "lectern": Lectern(s, q); break;
                case "font": Font(s, q); break;
                default: return false;
            }
            return true;
        }

        // ---- small things that lie about ----

        public static void Candle(Shape s, Spot q, float x, float y, float z, float h = .16f, float light = 0)
        {
            s.Paint("#f3e8cc").Cyl(x, y, z, .022f, h, .02f, 7);
            s.Paint("#c98f3a").Turned(x, y, z, 8, .06f, 0, .065f, .012f, .025f, .016f);
            q.fires.Add((new Vector3(x, y + h + .005f, z), .055f, light));
        }
        static void Mug(Shape s, Spot q, float x, float y, float z) => s.On("planks", "#c08a58", 3).Cyl(x, y, z, .045f, .11f, .042f, 8).Paint("#5d5f66").Turned(x, y + .02f, z, 8, .047f, 0, .047f, .014f).Turned(x, y + .08f, z, 8, .046f, 0, .046f, .014f);
        static void Plate(Shape s, Spot q, float x, float y, float z)
        {
            s.Paint(q.wealth == 3 ? "#c9cdd4" : q.wealth == 0 ? "#a8855c" : "#c4835a").Turned(x, y, z, 12, .06f, 0, .11f, .02f, .105f, .024f, .06f, .012f).Disc(x, y + .013f, z, .062f, 10);
            float a = q.Any();
            if (a < .35f) Loaf(s, q, x, y + .015f, z, .7f);
            else if (a < .6f) s.Paint("#a8432e").Ball(x - .03f, y + .045f, z, .035f).Paint("#7f9a3c").Ball(x + .035f, y + .04f, z + .01f, .032f);
            else if (a < .8f) s.Paint("#e0b848").Box(x, y + .015f, z, .1f, .045f, .07f, Tip(0, 30, 0));
        }
        static void Loaf(Shape s, Spot q, float x, float y, float z, float k = 1) => s.Paint(q.Of("#c98a45", "#b87838", "#d9a259")).Ball(x, y + .045f * k, z, .13f * k, .06f * k, .08f * k, .1f, 1, 9, Tip(0, q.Any(0, 180), 0));
        static void Jug(Shape s, Spot q, float x, float y, float z, float k = 1, string hex = null)
        {
            s.Paint(hex ?? q.Of("#a8623c", "#8a6f52", "#5f7a86", "#c9b48a")).Turned(x, y, z, 10, .055f * k, 0, .1f * k, .07f * k, .095f * k, .15f * k, .045f * k, .22f * k, .055f * k, .26f * k, .042f * k, .255f * k);
            s.Bar(new Vector3(x + .09f * k, y + .1f * k, z), new Vector3(x + .12f * k, y + .19f * k, z), .012f * k).Bar(new Vector3(x + .12f * k, y + .19f * k, z), new Vector3(x + .045f * k, y + .235f * k, z), .012f * k);
        }
        static void Bottle(Shape s, Spot q, float x, float y, float z) => s.Paint(q.Of("#4a6b45", "#6b3f2e", "#3f5f78")).Turned(x, y, z, 8, .04f, 0, .042f, .13f, .015f, .18f, .016f, .24f).Paint("#c9a877").Cyl(x, y + .235f, z, .013f, .02f, .013f, 6);
        static void Bowl(Shape s, Spot q, float x, float y, float z, string full = null)
        {
            s.Paint(q.Of("#b8754a", "#9c8463", "#d1bf9c")).Turned(x, y, z, 11, .05f, 0, .11f, .05f, .125f, .085f, .115f, .085f, .1f, .055f);
            if (full != null) for (int i = 0; i < 5; i++) s.Paint(full).Ball(x + Mathf.Cos(i * 1.3f) * .055f, y + .085f + (i == 4 ? .035f : 0), z + Mathf.Sin(i * 1.3f) * .055f, .036f);
            else s.Paint("#b88a4a").Disc(x, y + .062f, z, .1f, 10);
        }
        static void Book(Shape s, Spot q, float x, float y, float z, float yaw) => s.Paint(q.Of("#7a3a2c", "#3b5a48", "#38506f", "#8a6a34")).Box(x, y, z, .19f, .012f, .26f, Tip(0, yaw, 0)).Box(x, y + .05f, z, .19f, .012f, .26f, Tip(0, yaw, 0)).Paint("#efe3c4").Box(x, y + .012f, z, .175f, .038f, .245f, Tip(0, yaw, 0));
        static void Books(Shape s, Spot q, float x, float y, float z, float wide)
        {
            for (float at = 0; at < wide - .05f;)
            {
                float w = q.Any(.03f, .065f), h = q.Any(.19f, .28f);
                s.Paint(q.Of("#7a3a2c", "#3b5a48", "#38506f", "#8a6a34", "#5b3b5f", "#a08a62")).Box(x + at + w / 2, y, z, w * .94f, h, .17f, Tip(0, 0, q.Any() < .12f ? 8 : 0));
                at += w;
            }
        }
        static void Pot(Shape s, Spot q, float x, float y, float z, float r) => s.Paint("#3c3d42").Turned(x, y, z, 12, r * .5f, 0, r, r * .5f, r * .95f, r, r * .8f, r * 1.25f, r * .95f, r * 1.32f, r * .8f, r * 1.28f).Paint("#8a5a34").Disc(x, y + r * 1.12f, z, r * .86f, 10);
        static void Basket(Shape s, Spot q, float x, float y, float z, float r, string full)
        {
            s.Paint("#b88e55").Turned(x, y, z, 11, r * .8f, 0, r, r * .35f, r * 1.02f, r * .9f, r * .92f, r * .9f).Paint("#9c7442").Turned(x, y + r * .82f, z, 11, r * 1.05f, 0, r * 1.07f, r * .1f, r * .95f, r * .12f);
            for (int i = 0; i < 9; i++) { float a = i * 2.4f, e = r * .28f * Mathf.Sqrt(i); s.Paint(full).Ball(x + Mathf.Cos(a) * e, y + r * .92f, z + Mathf.Sin(a) * e, r * .3f); }
        }
        public static void Stool(Shape s, Spot q, float x, float z, float h = .45f)
        {
            float a = q.Any(0, 90);
            Wood(s, q, 2.4f).Cyl(x, h - .04f, z, .17f, .045f, .175f, 12);
            Beam(s, q, 2.4f);
            for (int i = 0; i < 3; i++) { float b = (a + i * 120) * Mathf.Deg2Rad; s.Bar(new Vector3(x + Mathf.Cos(b) * .16f, 0, z + Mathf.Sin(b) * .16f), new Vector3(x + Mathf.Cos(b) * .09f, h - .03f, z + Mathf.Sin(b) * .09f), .022f); }
        }
        public static void Chair(Shape s, Spot q, float x, float z, float yaw)
        {
            s.In(new Vector3(x, 0, z), yaw, c =>
            {
                Beam(c, q, 2.4f);
                foreach (int i in new[] { -1, 1 }) c.Box(i * .19f, 0, .18f, .045f, .44f, .045f).Box(i * .19f, 0, -.19f, .045f, 1f, .05f, Tip(-4, 0, 0)).Box(i * .19f, .2f, 0, .03f, .035f, .36f);
                Wood(c, q, 2.4f).Box(0, .43f, 0, .46f, .035f, .44f).Box(0, .86f, -.225f, .42f, .12f, .03f).Box(0, .66f, -.21f, .38f, .07f, .025f);
                if (q.wealth == 3) c.Paint(q.cloth).Ball(0, .475f, .01f, .2f, .045f, .19f);
            });
        }

        // ---- the pieces ----

        static void Bed(Shape s, Spot q)
        {
            float L = q.house == "barracks" ? 1.85f : 1.95f, w = q.Rich && q.house != "inn" && q.house != "barracks" ? 1.3f : .95f, b = q.wall ? Back + .04f : -L / 2, m = b + L / 2;
            float up = q.wealth == 0 ? .28f : .36f;
            Beam(s, q);
            foreach (int i in new[] { -1, 1 })
            {
                float h = q.wealth == 3 ? 2.05f : .95f;
                s.Box(i * (w / 2), 0, b + .04f, .08f, h, .08f).Box(i * (w / 2), 0, b + L, .08f, q.wealth == 3 ? 2.05f : .6f, .08f).Box(i * (w / 2), up - .1f, m, .05f, .16f, L);
                if (q.wealth > 0 && q.wealth < 3) s.Ball(i * (w / 2), h + .03f, b + .04f, .055f).Ball(i * (w / 2), .63f, b + L, .05f);
            }
            Wood(s, q).Box(0, up, b + .03f, w, .5f, .04f).Box(0, up - .1f, b + L, w, .3f, .04f);
            // the mattress, the pillow and the blanket turned down
            s.Paint("#e4d6b6").Box(0, up - .02f, m + .02f, w - .06f, .16f, L - .1f, null, .06f);
            foreach (float x in w > 1.1f ? new[] { -.3f, .3f } : new[] { 0f }) s.Paint("#f4ecd8").Ball(x, up + .19f, b + .28f, w > 1.1f ? .28f : .33f, .085f, .18f);
            string cover = q.wealth == 0 ? q.Of("#8f7b5c", "#7b7460") : q.wealth == 1 ? q.Of("#7d8f6a", "#a8643f", "#5f7f96", "#9a7a4a") : q.cloth;
            float from = b + .62f, len = L - .62f;
            s.Paint(cover).Box(0, up + .035f, from + len / 2, w + .05f, .135f, len, null, .055f);
            foreach (int i in new[] { -1, 1 }) s.Box(i * (w / 2 + .035f), up - .16f, from + len / 2 - .03f, .035f, .29f, len - .1f, null, .015f);
            s.Paint("#efe4cc").Box(0, up + .09f, from + .02f, w + .06f, .1f, .16f, null, .045f);
            if (q.Rich) s.Paint("#d9b25a").Box(0, up + .105f, from + .2f, w + .06f, .075f, .06f, null, .02f);
            if (q.wealth == 1) for (int i = 0; i < 6; i++) s.Paint(i % 2 == 0 ? "#e0cfa4" : "#b85a40").Box((i % 3 - 1) * w * .28f, up + .1f, from + .45f + (i / 3) * .42f, w * .2f, .074f, .2f, null, .01f);
            if (q.wealth == 3)
            {
                // a tester bed, its curtains drawn back
                Beam(s, q);
                s.Box(0, 2.03f, b + .04f, w + .1f, .08f, .09f).Box(0, 2.03f, b + L, w + .1f, .08f, .09f);
                foreach (int i in new[] { -1, 1 }) s.Box(i * w / 2, 2.03f, m, .09f, .08f, L);
                s.Paint(q.cloth).Box(0, 2.1f, m, w + .06f, .02f, L).Hang(0, 2.05f, b + L + .05f, w + .12f, .24f, .02f, 4, .05f).Hang(0, 2.0f, b + .1f, w, 1.3f, .025f, 3);
                foreach (int i in new[] { -1, 1 }) foreach (float z in new[] { b + .22f, b + L - .17f }) s.In(new Vector3(i * (w / 2 + .03f), 0, z), 90, c => c.Hang(0, 2.03f, 0, .3f, 1.75f, .045f, 3));
            }
        }

        static void Straw(Shape s, Spot q)
        {
            float b = q.wall ? Back : -.9f;
            s.On("thatch", "#e8d49a", 1.6f).Ball(0, .02f, b + .95f, .52f, .17f, .98f, .45f, 1, 14);
            for (int i = 0; i < 14; i++) { float x = q.Any(-.62f, .62f), z = b + q.Any(.05f, 1.95f); s.Paint(q.Of("#d9b860", "#c9a54c", "#e6cc80")).Bar(new Vector3(x, .02f, z), new Vector3(x + q.Any(-.2f, .2f), q.Any(.02f, .1f), z + q.Any(-.2f, .2f)), .006f, .004f, 4); }
            string cover = q.Of("#8f7b5c", "#7b6f5a", "#8a5f48");
            s.Paint(cover).Ball(.02f, .06f, b + 1.2f, .5f, .17f, .68f, .5f, 1, 14, Tip(0, q.Any(-8, 8), 0));
            s.Paint("#cdbb95").Ball(0, .17f, b + .3f, .27f, .08f, .16f);
        }

        static void Table(Shape s, Spot q)
        {
            bool joined = q.left || q.right;
            float h = .76f, w = joined ? 1.5f : q.wealth == 0 ? 1.05f : 1.2f, d = q.Rich && joined ? .95f : .78f, z = 0;
            bool round = !joined && q.house == "inn" && q.Any() < .5f;
            if (round)
            {
                Wood(s, q, 1.8f).Cyl(0, h - .05f, 0, .52f, .055f, .53f, 18);
                Beam(s, q).Turned(0, .06f, 0, 10, .11f, 0, .07f, .15f, .1f, .35f, .06f, .5f, .13f, .66f);
                for (int i = 0; i < 4; i++) { float a = i * Mathf.PI / 2 + .6f; s.Bar(new Vector3(0, .13f, 0), new Vector3(Mathf.Cos(a) * .34f, .03f, Mathf.Sin(a) * .34f), .045f, .035f); }
                for (int i = 0; i < 4; i++) { float a = i * Mathf.PI / 2 + .2f + q.Any(-.2f, .2f); if (q.Any() < .85f) Stool(s, q, Mathf.Cos(a) * .62f, Mathf.Sin(a) * .62f); }
            }
            else
            {
                float gap = joined ? 0 : .012f;
                Wood(s, q, 1.8f);
                for (int i = 0; i < 4; i++) s.Box(0, h - .05f, z + (i - 1.5f) * d / 4, w - gap, .055f, d / 4 - .006f, null, .01f);
                Beam(s, q);
                float ex = w / 2 - .1f;
                foreach (int i in new[] { -1, 1 })
                {
                    if (joined && (i < 0 ? q.left : q.right)) continue;
                    if (q.Rich) foreach (int k in new[] { -1, 1 }) s.Turned(i * ex, 0, z + k * (d / 2 - .1f), 9, .05f, 0, .055f, .04f, .035f, .09f, .06f, .3f, .035f, .52f, .05f, .6f, .05f, h - .05f);
                    else foreach (int k in new[] { -1, 1 }) s.Bar(new Vector3(i * ex, 0, z + k * (d / 2 - .06f)), new Vector3(i * ex, h - .05f, z - k * .1f), .035f);
                }
                s.Box(0, q.Rich ? h - .15f : .3f, z, w - (joined ? 0 : .2f), .09f, q.Rich ? d - .2f : .05f);
                // a runner of cloth down a rich table
                if (q.Rich) s.Paint(q.cloth).Box(0, h + .004f, z, w - gap, .008f, d * .4f, null, .002f).Paint("#d9b25a").Box(0, h + .005f, z + d * .19f, w - gap, .009f, .025f, null, .002f).Box(0, h + .005f, z - d * .19f, w - gap, .009f, .025f, null, .002f);
                // benches down a long table, stools or chairs round a small one
                if (joined && q.house != "house") foreach (int k in new[] { -1, 1 }) { Wood(s, q, 2).Box(0, .4f, k * .64f, w, .045f, .22f); Beam(s, q); s.Box(-.5f, 0, k * .64f, .05f, .41f, .18f).Box(.5f, 0, k * .64f, .05f, .41f, .18f); }
                else if (q.wealth > 0) { Chair(s, q, -.3f, .55f, 180 + q.Any(-14, 14)); if (q.Any() < .8f) Chair(s, q, .3f, .56f, 180 + q.Any(-14, 14)); if (!q.wall) Chair(s, q, q.Any(-.2f, .2f), -.55f, q.Any(-14, 14)); }
                else { Stool(s, q, -.3f, .56f, .42f); if (!q.wall) Stool(s, q, .28f, -.56f, .42f); }
            }
            Laid(s, q, h + .008f, w * .4f, d * .36f);
        }

        // what stands on a table: supper, drink, a candle
        static void Laid(Shape s, Spot q, float y, float x, float z)
        {
            if (q.room == "work") { Tools(s, q, y); return; }
            bool light = q.Any() < (q.Rich ? .75f : .5f);
            if (light) Candle(s, q, q.Any(-.05f, .05f), y, 0, q.Any(.1f, .2f), .25f);
            if (q.house == "inn" || q.house == "guildhall")
            {
                int n = 2 + (int)(q.Any() * 3);
                for (int i = 0; i < n; i++) Mug(s, q, q.Any(-x, x), y, (i % 2 * 2 - 1) * q.Any(z * .5f, z));
                if (q.Any() < .6f) Jug(s, q, .16f, y, .06f);
                if (q.Any() < .6f) Plate(s, q, -.24f, y, .12f);
                return;
            }
            Plate(s, q, -x * .7f, y, z * .55f);
            if (q.wealth > 0) Plate(s, q, x * .7f, y, -z * .5f);
            if (q.Any() < .7f) Mug(s, q, -x * .3f, y, z * .8f);
            if (q.Any() < .6f) Jug(s, q, .17f, y, .05f);
            if (q.Any() < .5f) Bowl(s, q, -.16f, y, -.08f, q.wealth > 0 ? q.Of("#b8402e", "#8fa045", "#d9a03c") : null);
            else Loaf(s, q, -.17f, y, -.06f);
        }

        static void Tools(Shape s, Spot q, float y)
        {
            Beam(s, q, 3).Bar(new Vector3(-.4f, y + .02f, .1f), new Vector3(-.12f, y + .02f, .18f), .014f);
            s.Paint("#6f747e").Box(-.12f, y, .18f, .05f, .05f, .13f, Tip(0, 16, 0));
            s.Paint("#8b919b").Box(.2f, y, .15f, .28f, .006f, .05f, Tip(0, 25, 0), 0);
            s.On("planks", "#d8b48a", 3).Box(.35f, y, .18f, .09f, .03f, .12f, Tip(0, 25, 0)).Box(-.3f, y, -.12f, .3f, .05f, .12f, Tip(0, -8, 0)).Box(-.26f, y + .05f, -.13f, .26f, .04f, .1f, Tip(0, 9, 0));
            for (int i = 0; i < 8; i++) s.Paint("#e0c48e").Box(q.Any(-.5f, .5f), y, q.Any(-.2f, .3f), .05f, .012f, .02f, Tip(0, q.Any(0, 180), 0), 0);
        }

        static void Desk(Shape s, Spot q)
        {
            float z = q.wall ? Back + .42f : 0;
            Wood(s, q, 1.8f).Box(0, .74f, z, 1.3f, .05f, .7f).Box(-.42f, .1f, z, .36f, .64f, .62f).Box(.42f, .1f, z, .36f, .64f, .62f).Box(0, .6f, z - .28f, .5f, .14f, .03f);
            Beam(s, q, 2);
            foreach (int i in new[] { -1, 1 }) for (int k = 0; k < 3; k++) s.Box(i * .42f, .14f + k * .2f, z + .315f, .31f, .17f, .02f);
            foreach (int i in new[] { -1, 1 }) for (int k = 0; k < 3; k++) s.Paint("#c99a3c").Ball(i * .42f, .225f + k * .2f, z + .335f, .018f).On("timber", "#a87650");
            Chair(s, q, 0, z + .62f, 180);
            // a letter begun, ink, books
            s.Paint("#f1e4c3").Box(-.05f, .79f, z + .06f, .24f, .004f, .32f, Tip(0, 9, 0), 0).Box(.03f, .794f, z + .03f, .24f, .004f, .32f, Tip(0, -12, 0), 0);
            for (int i = 0; i < 6; i++) s.Paint("#5a4a3a").Box(.03f, .7985f, z - .08f + i * .035f, .17f, .002f, .008f, Tip(0, -12, 0), 0);
            s.Paint("#2c2f3a").Cyl(.25f, .79f, z + .05f, .035f, .05f, .025f, 8).Paint("#f4f0e4").Bar(new Vector3(.25f, .82f, z + .05f), new Vector3(.33f, 1.02f, z), .012f, .002f, 5);
            Book(s, q, -.42f, .79f, z - .1f, 15); Book(s, q, -.41f, .853f, z - .1f, -9);
            Candle(s, q, .46f, .79f, z - .12f, .14f, .3f);
        }

        static void Hearth(Shape s, Spot q)
        {
            bool grand = q.Rich || q.house == "inn" || q.house == "castle" || q.house == "palace" || q.house == "hall";
            if (!q.wall)
            {
                // an open hearth in the middle of the floor
                s.On("cobble", "#cfc7bd", 1.6f).Cyl(0, 0, 0, .66f, .06f, .62f, 16);
                for (int i = 0; i < 11; i++) { float a = i * Mathf.PI * 2 / 11; s.On("stone", "#c9c2ba", 2).Rock(Mathf.Cos(a) * .56f, .07f, Mathf.Sin(a) * .56f, .13f, q.seed + i); }
                Logs(s, q, 0, .06f, 0, .34f);
                s.Paint("#34343a"); for (int i = 0; i < 3; i++) { float a = i * 2.1f; s.Bar(new Vector3(Mathf.Cos(a) * .6f, .02f, Mathf.Sin(a) * .6f), new Vector3(0, 1.4f, 0), .02f); }
                s.Bar(new Vector3(0, 1.4f, 0), new Vector3(0, .82f, 0), .008f);
                Pot(s, q, 0, .52f, 0, .19f);
                q.fires.Add((new Vector3(0, .15f, 0), .34f, 1));
                return;
            }
            float w = grand ? 1.5f : 1.3f, D = .62f, z = Back + D / 2, op = grand ? .95f : .78f, h = grand ? 1.15f : .95f;
            string st = q.house == "house" && q.wealth < 2 ? "#cdbfae" : "#d6d3cf";
            s.On("stone", st, 1.5f);
            float side = (w - op) / 2;
            foreach (int i in new[] { -1, 1 }) s.Box(i * (op / 2 + side / 2), 0, z, side, h, D);
            s.Box(0, h, z, w, .28f, D).Box(0, 0, z + D / 2 + .2f, w + .1f, .07f, .5f);
            s.On("stone", "#6f6660", 1.5f).Box(0, .0f, Back + .04f, op, h, .06f);   // sooty at the back
            // the breast going up to the ceiling, narrower as it rises
            s.On(grand ? "stone" : "plaster", grand ? st : "#e8dcc4", 1.5f).Box(0, h + .28f, z - .08f, w * .86f, 1.1f, D - .16f).Box(0, h + 1.36f, z - .13f, w * .7f, Mathf.Max(.1f, q.top - h - 1.36f), D - .26f);
            Beam(s, q, 1.4f).Box(0, h + .25f, z + .06f, w + .16f, .1f, D + .12f);
            Logs(s, q, 0, .07f, z, .27f);
            q.fires.Add((new Vector3(0, .15f, z + .02f), .3f, 1));
            // a pot on its hook, irons, and things on the mantel
            s.Paint("#34343a").Bar(new Vector3(-op / 2, h - .12f, z + .05f), new Vector3(.02f, h - .12f, z + .05f), .016f).Bar(new Vector3(0, h - .12f, z + .05f), new Vector3(0, .66f, z + .05f), .008f);
            Pot(s, q, 0, .42f, z + .05f, .14f);
            s.Paint("#34343a").Bar(new Vector3(op / 2 + .1f, .07f, z + D / 2 + .1f), new Vector3(op / 2 + .14f, .8f, z + D / 2 + .02f), .013f).Bar(new Vector3(op / 2 + .19f, .07f, z + D / 2 + .1f), new Vector3(op / 2 + .2f, .74f, z + D / 2 + .02f), .013f);
            float m = h + .35f, mz = z + .2f;
            Jug(s, q, -w * .34f, m, mz, .8f);
            if (q.wealth > 0) Plate(s, q, w * .1f, m, mz);
            Candle(s, q, w * .34f, m, mz, .13f);
            for (int i = 0; i < 5; i++) Log(s, q, new Vector3(-op / 2 - .06f + (i % 3) * .1f - .3f, .12f + i / 3 * .1f, z + D / 2 + .2f), .24f, 90);
        }
        static void Log(Shape s, Spot q, Vector3 at, float half, float yaw)
        {
            var d = Quaternion.Euler(0, yaw + q.Any(-9, 9), 0) * Vector3.right * half;
            s.On("bark", "#c9a488", 2).Bar(at - d, at + d, .05f, .045f, 7);
            s.Paint("#d6b07c").Bar(at - d * 1.01f, at - d, .042f, .042f, 7).Bar(at + d, at + d * 1.01f, .038f, .038f, 7);
        }
        static void Logs(Shape s, Spot q, float x, float y, float z, float l)
        {
            for (int i = 0; i < 4; i++) { var d = Quaternion.Euler(0, i * 47 + 20, 0) * Vector3.right * l; var a = new Vector3(x, y + .05f + i * .025f, z); s.On("bark", "#5a4438", 2).Bar(a - d, a + d, .045f, .04f, 7); }
            s.Glow("#ff5a1c").Ball(x, y + .02f, z, l * .8f, .05f, l * .6f, .5f, 1, 9);
        }

        static void Oven(Shape s, Spot q)
        {
            float z = q.wall ? Back + .55f : 0;
            s.On("stone", "#cbbfb0", 1.6f).Box(0, 0, z, 1.35f, .72f, 1.1f, null, .03f);
            s.On("plaster", "#d8bd98", 1.4f).Ball(0, .72f, z - .02f, .62f, .68f, .52f, .5f, 1, 18);
            s.On("stone", "#a89a8c", 2);
            for (int i = 0; i <= 6; i++) { float a = i * Mathf.PI / 6; s.Box(Mathf.Cos(a) * .27f, .72f + Mathf.Sin(a) * .29f - .05f, z + .47f, .12f, .1f, .14f, Tip(0, 0, a * Mathf.Rad2Deg)); }
            s.Paint("#1c1512").Ball(0, .73f, z + .5f, .23f, .25f, .03f, .5f, 1, 12);
            s.Glow("#ff6a20").Ball(0, .74f, z + .515f, .17f, .1f, .02f, .5f, 1, 10);
            q.fires.Add((new Vector3(0, .76f, z + .53f), .1f, .8f));
            s.On("plaster", "#c9b08c", 1.4f).Cyl(0, 1.3f, z - .25f, .16f, q.top - 1.3f, .13f, 10);
            Wood(s, q, 2).Box(0, .72f, z + .56f, .7f, .025f, .16f);
            Loaf(s, q, -.18f, .745f, z + .57f, .9f); Loaf(s, q, .14f, .745f, z + .57f, .9f);
            // the long shovel leaning by
            Beam(s, q, 2).Bar(new Vector3(.66f, .04f, z + .72f), new Vector3(.62f, 1.7f, z + .3f), .016f); s.Box(.66f, .02f, z + .73f, .2f, .3f, .015f, Tip(-14, 0, 0));
            s.On("stone", "#6f6660", 2).Box(0, .06f, z + .53f, .55f, .4f, .06f);
        }

        static void Chest(Shape s, Spot q, bool iron)
        {
            float w = iron ? .78f : 1.02f, d = .52f, h = iron ? .42f : .4f, z = q.wall ? Back + d / 2 + .05f : 0;
            Wood(s, q, 2).Box(0, .05f, z, w, h, d);
            float r = d / 2;
            // the lid is a slice of a barrel
            for (int i = 0; i < 6; i++) { float a = (15 + i * 30) * Mathf.Deg2Rad; s.Box(0, .05f + h + Mathf.Sin(a) * r * .62f - .02f, z + Mathf.Cos(a) * (r - .02f), w, .04f, r * .56f, Tip(90 - Mathf.Atan2(Mathf.Sin(a) * 1.0f, Mathf.Cos(a) * .62f) * Mathf.Rad2Deg, 0, 0)); }
            s.Box(0, .05f + h, z, w - .02f, r * .42f, d * .7f);
            s.On("iron", iron ? "#ffffff" : "#d8b890", 2);
            foreach (float x in iron ? new[] { -.33f, -.11f, .11f, .33f } : new[] { -.36f, .36f })
            {
                s.Box(x, .04f, z + d / 2 + .004f, .06f, h + .03f, .016f).Box(x, .04f, z - d / 2 - .004f, .06f, h + .03f, .016f);
                for (int i = 0; i < 6; i++) { float a = (15 + i * 30) * Mathf.Deg2Rad; s.Box(x, .072f + h + Mathf.Sin(a) * r * .66f - .02f, z + Mathf.Cos(a) * r, .06f, .02f, r * .58f, Tip(90 - Mathf.Atan2(Mathf.Sin(a), Mathf.Cos(a) * .62f) * Mathf.Rad2Deg, 0, 0)); }
            }
            s.Paint("#c99a3c").Box(0, h - .07f, z + d / 2 + .012f, .13f, .15f, .025f).Paint("#2c2620").Box(0, h - .02f, z + d / 2 + .026f, .02f, .05f, .004f, null, 0);
        }

        static void Frame(Shape s, Spot q, float w, float h, float d, float z, int boards, out float step)
        {
            Beam(s, q, 1.6f);
            foreach (int i in new[] { -1, 1 }) s.Box(i * (w / 2 - .03f), 0, z, .06f, h, d);
            Wood(s, q, 1.8f).Box(0, .05f, z - d / 2 + .015f, w - .08f, h - .08f, .02f);
            step = (h - .16f) / (boards - 1);
            for (int i = 0; i < boards; i++) s.Box(0, .08f + i * step, z, w - .1f, .035f, d - .02f);
        }

        static void Shelf(Shape s, Spot q)
        {
            float w = 1.36f, h = q.Rich ? 2.05f : 1.8f, d = .36f, z = q.wall ? Back + d / 2 : 0;
            Frame(s, q, w, h, d, z, 5, out float st);
            bool books = q.room == "chapel" || q.Rich && q.room != "store" && q.room != "shop" && q.house != "inn";
            for (int i = 0; i < 4; i++)
            {
                float y = .117f + i * st;
                if (books && i > 0) { Books(s, q, -.58f, y, z, q.Any(.6f, 1.1f)); if (q.Any() < .5f) Jug(s, q, .5f, y, z, .7f); continue; }
                for (float x = -.5f; x < .55f; x += q.Any(.2f, .3f))
                {
                    float a = q.Any();
                    if (q.house == "inn") { if (a < .5f) Bottle(s, q, x, y, z); else if (a < .8f) Mug(s, q, x, y, z); else Jug(s, q, x, y, z, .85f); }
                    else if (q.trade == "baker" && q.room != "bed") Loaf(s, q, x, y, z);
                    else if (q.trade == "weaver" && q.room != "bed") s.Paint(q.Of("#b8453c", "#4a6fa8", "#d9a441", "#6f9a4e", "#e9dcc0")).Bar(new Vector3(x, y + .07f, z - .14f), new Vector3(x, y + .07f, z + .15f), .07f);
                    else if (a < .28f) Jug(s, q, x, y, z, .9f);
                    else if (a < .5f) Bowl(s, q, x, y, z, q.Any() < .5f ? q.Of("#b8402e", "#8fa045", "#d9a03c") : null);
                    else if (a < .68f) s.On("planks", "#c9a070", 3).Box(x, y, z, .2f, .15f, .2f, Tip(0, q.Any(-12, 12), 0));
                    else if (a < .85f) s.Paint(q.Of("#c2a574", "#b0936a")).Ball(x, y + .08f, z, .1f, .1f, .09f).Ball(x, y + .19f, z, .035f);
                    else Bottle(s, q, x, y, z);
                }
            }
            if (q.Any() < .6f) Basket(s, q, .2f, h - .05f, z, .16f, "#c9a45c");
        }

        static void Cupboard(Shape s, Spot q)
        {
            float w = 1.3f, d = .48f, z = q.wall ? Back + d / 2 : 0;
            Wood(s, q, 1.8f).Box(0, .08f, z, w, .84f, d);
            Beam(s, q, 1.8f).Box(0, 0, z, w + .06f, .09f, d + .04f).Box(0, .92f, z, w + .08f, .05f, d + .06f);
            foreach (int i in new[] { -1, 1 })
            {
                s.Box(i * w * .245f, .14f, z + d / 2 + .012f, w * .44f, .72f, .025f);
                Wood(s, q, 1.8f).Box(i * w * .245f, .22f, z + d / 2 + .02f, w * .3f, .56f, .025f);
                s.Paint("#c99a3c").Ball(i * .06f, .52f, z + d / 2 + .04f, .02f);
                Beam(s, q, 1.8f);
            }
            // the open shelves above, with the good plates stood up
            float zz = z - .1f, dd = d - .2f;
            foreach (int i in new[] { -1, 1 }) s.Box(i * (w / 2 - .03f), .97f, zz, .05f, .95f, dd);
            Wood(s, q, 1.8f).Box(0, .97f, zz - dd / 2 + .01f, w - .06f, .95f, .02f).Box(0, 1.4f, zz, w - .08f, .03f, dd);
            Beam(s, q, 1.8f).Box(0, 1.9f, zz, w + .08f, .07f, dd + .06f);
            foreach (float y in new[] { .97f, 1.43f })
                for (int i = 0; i < 4; i++)
                {
                    float x = (i - 1.5f) * .29f;
                    if (q.Any() < .62f)
                    {
                        s.Paint(q.wealth == 3 ? "#cfd3d9" : q.Of("#c9855c", "#e6d8b8", "#6f8fa4")).In(new Vector3(x, y + .14f, zz - .06f), 0, c => c.Ball(0, 0, 0, .125f, .125f, .016f, 0, 1, 12));
                        s.Paint(q.wealth == 3 ? "#aab0ba" : "#a8623c").Ball(x, y + .14f, zz - .05f, .075f, .075f, .014f, 0, 1, 10);
                    }
                    else if (q.Any() < .5f) Jug(s, q, x, y, zz + .02f, .85f); else Mug(s, q, x, y, zz + .02f);
                }
            Bowl(s, q, -.35f, .97f, z + .1f, q.Of("#b8402e", "#8fa045", "#d9a03c"));
            if (q.Any() < .6f) Candle(s, q, .42f, .97f, z + .12f, .12f, .15f);
        }

        static void Wardrobe(Shape s, Spot q)
        {
            float w = 1.22f, d = .56f, h = 1.95f, z = q.wall ? Back + d / 2 : 0;
            Wood(s, q, 1.5f).Box(0, .1f, z, w, h, d);
            Beam(s, q, 1.8f).Box(0, 0, z, w + .06f, .12f, d + .05f).Box(0, h + .08f, z, w + .1f, .08f, d + .1f).Box(0, h + .16f, z, w + .02f, .05f, d + .02f);
            foreach (int i in new[] { -1, 1 })
            {
                Beam(s, q, 1.8f).Box(i * w * .245f, .2f, z + d / 2 + .01f, w * .45f, h - .2f, .025f);
                foreach (float y in new[] { .3f, 1.12f }) Wood(s, q, 1.8f).Box(i * w * .245f, y, z + d / 2 + .022f, w * .3f, .7f, .02f);
                s.Paint("#c99a3c").Bar(new Vector3(i * .05f, 1.0f, z + d / 2 + .045f), new Vector3(i * .05f, 1.12f, z + d / 2 + .045f), .012f);
            }
            if (q.Any() < .6f) s.On("planks", "#c9a070", 2).Box(-.2f, h + .21f, z, .5f, .2f, .35f, Tip(0, 7, 0));
            if (q.Any() < .5f) Basket(s, q, .33f, h + .21f, z, .15f, "#e9dcc0");
        }

        static void Anvil(Shape s, Spot q)
        {
            s.On("bark", "#c9a488", 2).Turned(0, 0, 0, 12, .3f, 0, .27f, .1f, .26f, .52f); s.Paint("#cfa874").Disc(0, .52f, 0, .26f, 12);
            s.Paint("#5b5f68").Box(0, .52f, 0, .3f, .07f, .2f).Box(0, .58f, 0, .16f, .1f, .13f).Box(.03f, .68f, 0, .42f, .11f, .17f, null, .02f);
            s.Bar(new Vector3(-.17f, .745f, 0), new Vector3(-.4f, .77f, 0), .055f, .012f, 8);
            s.Paint("#9aa1ac").Box(.03f, .785f, 0, .4f, .008f, .155f, null, 0);
            Beam(s, q, 3).Bar(new Vector3(.1f, .82f, .05f), new Vector3(.38f, .83f, .16f), .016f); s.Paint("#6f747e").Box(.09f, .79f, .045f, .07f, .07f, .15f, Tip(0, -20, 0));
            s.Paint("#4a4d55").Bar(new Vector3(-.33f, .02f, .3f), new Vector3(-.26f, .6f, .16f), .012f).Bar(new Vector3(-.28f, .02f, .33f), new Vector3(-.25f, .6f, .17f), .012f);
        }

        static void Forge(Shape s, Spot q)
        {
            float z = q.wall ? Back + .5f : 0;
            s.On("stone", "#a89f98", 1.6f).Box(0, 0, z, 1.42f, .75f, 1f, null, .03f).Box(0, .75f, z - .4f, 1.42f, .5f, .2f).Box(-.63f, .75f, z, .16f, .16f, .98f).Box(.63f, .75f, z, .16f, .16f, .98f);
            s.Paint("#2b2422").Ball(0, .75f, z + .05f, .5f, .13f, .38f, .5f, 1, 14);
            for (int i = 0; i < 16; i++) { float a = q.Any(0, 6.28f), r = q.Any(0, .36f); bool hot = r < .24f; (hot ? s.Glow(q.Of("#ff7a24", "#ff4a14", "#ffa040")) : s.Paint("#2e2826")).Rock(Mathf.Cos(a) * r, .87f - r * .12f, z + .05f + Mathf.Sin(a) * r * .75f, .05f, q.seed + i * 3); }
            q.fires.Add((new Vector3(0, .9f, z + .05f), .2f, 1.1f));
            // the hood and its flue
            s.On("stone", "#8f8680", 1.6f).Box(0, 1.6f, z - .1f, 1.36f, .16f, .8f).Box(0, 1.75f, z - .16f, 1f, .35f, .6f).Box(0, 2.08f, z - .22f, .62f, q.top - 2.08f, .44f);
            Beam(s, q); foreach (int i in new[] { -1, 1 }) s.Box(i * .6f, .9f, z + .24f, .08f, .72f, .08f);
            // the bellows at its side
            s.In(new Vector3(.83f, 0, z + .1f), 0, c => { Wood(c, q, 2).Box(0, .72f, 0, .3f, .03f, .7f, Tip(8, 0, 0)).Box(0, .98f, .04f, .3f, .03f, .7f, Tip(-10, 0, 0)); c.Paint("#6b3f2a").Box(0, .76f, .06f, .24f, .22f, .54f, null, .08f); Beam(c, q).Box(0, 0, 0, .1f, .72f, .1f); });
            s.Paint("#4a4d55"); for (int i = 0; i < 4; i++) s.Bar(new Vector3(-.45f + i * .13f, .28f, z + .53f), new Vector3(-.45f + i * .13f, .62f, z + .53f), .012f);
        }

        static void Loom(Shape s, Spot q)
        {
            float z = q.wall ? Back + .3f : 0;
            Beam(s, q);
            foreach (int i in new[] { -1, 1 }) s.Box(i * .62f, 0, z, .09f, 1.85f, .1f).Box(i * .62f, 0, z + .22f, .08f, .07f, .7f);
            s.Bar(new Vector3(-.7f, 1.76f, z), new Vector3(.7f, 1.76f, z), .05f).Bar(new Vector3(-.66f, .36f, z), new Vector3(.66f, .36f, z), .05f).Bar(new Vector3(-.66f, 1.05f, z + .07f), new Vector3(.66f, 1.05f, z + .07f), .02f);
            s.Paint("#eadfc6"); for (int i = 0; i < 30; i++) s.Box(-.5f + i * .0345f, .4f, z + .03f, .009f, 1.36f, .006f, null, 0);
            // the cloth so far, in bands
            string[] c = { q.cloth, "#e9dcc0", q.cloth2, "#d9a441" };
            for (int i = 0; i < 9; i++) s.Paint(c[i % 4]).Box(0, .4f + i * .065f, z + .034f, 1.03f, .064f, .012f, null, 0);
            Stool(s, q, .05f, z + .75f);
            Basket(s, q, -.48f, 0, z + .75f, .19f, q.cloth); s.Paint("#4a6fa8").Ball(-.44f, .25f, z + .78f, .07f);
        }

        static void Altar(Shape s, Spot q)
        {
            float z = q.wall ? Back + .5f : 0;
            s.On("marble", "#ffffff", 1).Box(0, 0, z, 1.7f, .14f, 1.1f, null, .02f).Box(0, .14f, z - .05f, 1.2f, .74f, .6f, null, .02f).Box(0, .88f, z - .05f, 1.4f, .1f, .74f, null, .025f);
            s.Paint("#f2ead8").Box(0, .982f, z - .05f, .62f, .012f, .76f, null, .003f).Box(0, .5f, z + .325f, .62f, .49f, .012f, null, .003f);
            s.Paint("#d9b25a").Box(0, .52f, z + .333f, .62f, .035f, .008f, null, 0).Ball(0, .75f, z + .335f, .1f, .1f, .01f, 0, 1, 14);
            foreach (int i in new[] { -1, 1 })
            {
                s.Paint("#d9a441").Turned(i * .5f, .98f, z - .1f, 10, .07f, 0, .02f, .04f, .025f, .16f, .05f, .19f);
                Candle(s, q, i * .5f, 1.17f, z - .1f, .22f, .55f);
            }
            s.Paint("#d9a441").Turned(0, .99f, z - .12f, 12, .07f, 0, .02f, .03f, .02f, .1f, .09f, .16f, .1f, .24f, .09f, .24f);
            // offerings
            Bowl(s, q, -.26f, .99f, z + .1f, "#d9a03c"); Loaf(s, q, .25f, .99f, z + .1f, .8f);
            for (int i = 0; i < 9; i++) { float a = i * .7f; s.Paint("#6f9a4e").Bar(new Vector3(-.62f, .14f, z + .4f), new Vector3(-.62f + Mathf.Cos(a) * .14f, .42f + (i % 3) * .05f, z + .4f + Mathf.Sin(a) * .1f), .006f, .004f, 4).Paint(q.Of("#e9dcc0", "#d9a441", "#b8453c", "#8a7ac0")).Ball(-.62f + Mathf.Cos(a) * .14f, .43f + (i % 3) * .05f, z + .4f + Mathf.Sin(a) * .1f, .032f); }
        }

        static void Pew(Shape s, Spot q)
        {
            // it looks towards -z, where the altar is, so the back is at +z
            float w = 1.5f;
            Wood(s, q, 1.6f).Box(0, .42f, 0, w, .045f, .38f).Box(0, .5f, .2f, w, .42f, .035f, Tip(6, 0, 0));
            Beam(s, q, 1.6f).Box(0, .9f, .22f, w, .05f, .07f);
            foreach (int i in new[] { -1, 1 })
            {
                if (i < 0 ? q.right : q.left) { s.Box(i * .74f, 0, .02f, .04f, .42f, .34f); continue; }
                s.Box(i * (w / 2 - .02f), 0, .02f, .055f, .62f, .46f).Box(i * (w / 2 - .02f), .55f, .16f, .055f, .45f, .18f).Ball(i * (w / 2 - .02f), 1.03f, .16f, .05f);
            }
            if (q.Any() < .25f) Book(s, q, q.Any(-.4f, .4f), .465f, 0, q.Any(-40, 40));
        }

        static void Counter(Shape s, Spot q)
        {
            float d = .6f, z = q.wall && q.room != "shop" ? Back + 1.05f : 0, w = q.left || q.right ? 1.5f : 1.4f;
            Wood(s, q, 1.6f).Box(0, .06f, z, w, .92f, d - .1f);
            Beam(s, q, 1.6f).Box(0, .98f, z, w + (q.left || q.right ? 0 : .06f), .065f, d + .06f).Box(0, 0, z, w, .1f, d - .04f);
            for (int i = 0; i < 3; i++) s.Box((i - 1) * .48f, .16f, z + d / 2 - .045f, .4f, .72f, .02f);
            Wood(s, q, 1.8f); for (int i = 0; i < 3; i++) s.Box((i - 1) * .48f, .23f, z + d / 2 - .035f, .28f, .58f, .02f);
            float y = 1.046f;
            if (q.house == "inn")
            {
                for (int i = 0; i < 4; i++) Mug(s, q, -.5f + i * .13f, y, z + q.Any(-.1f, .1f));
                Jug(s, q, .25f, y, z, 1.1f); if (q.Any() < .5f) Plate(s, q, .5f, y, z + .05f); else Candle(s, q, .52f, y, z, .15f, .35f);
            }
            else
            {
                // a pair of scales, and what is sold
                s.Paint("#c99a3c").Turned(-.35f, y, z, 9, .09f, 0, .02f, .03f, .015f, .36f).Bar(new Vector3(-.57f, y + .36f, z), new Vector3(-.13f, y + .36f, z), .009f);
                foreach (float x in new[] { -.57f, -.13f }) { s.Bar(new Vector3(x, y + .36f, z), new Vector3(x - .06f, y + .12f, z), .003f, .003f, 4).Bar(new Vector3(x, y + .36f, z), new Vector3(x + .06f, y + .12f, z), .003f, .003f, 4).Turned(x, y + .09f, z, 10, .03f, 0, .075f, .03f, .07f, .032f); }
                if (q.trade == "baker") for (int i = 0; i < 4; i++) Loaf(s, q, .12f + (i % 2) * .3f, y, z - .1f + i / 2 * .2f);
                else if (q.trade == "weaver") for (int i = 0; i < 4; i++) s.Paint(q.Of("#b8453c", "#4a6fa8", "#d9a441", "#6f9a4e")).Box(.32f, y + i * .06f, z, .46f, .058f, .34f, Tip(0, q.Any(-8, 8), 0), .02f);
                else { Bowl(s, q, .15f, y, z, "#b8402e"); Bowl(s, q, .47f, y, z + .04f, "#d9a03c"); }
            }
            if (q.house == "inn" && q.wall == false) Stool(s, q, 0, z + .55f, .62f);
        }

        static void Barrel(Shape s, Spot q, float x, float z, float k, float top = 1)
        {
            s.On("planks", "#c99870", 2).Turned(x, 0, z, 14, .25f * k, 0, .31f * k, .28f * k, .32f * k, .45f * k, .31f * k, .62f * k, .25f * k, .9f * k).Disc(x, .87f * k, z, .25f * k, 14);
            s.On("iron", "#ffffff", 2); foreach (var b in new[] { new Vector2(.268f, .06f), new Vector2(.312f, .26f), new Vector2(.312f, .6f), new Vector2(.268f, .8f) }) s.Turned(x, b.y * k, z, 14, b.x * k + .008f, 0, b.x * k + .01f, .05f * k);
        }
        static void Barrels(Shape s, Spot q)
        {
            float z = q.wall ? Back + .45f : 0;
            if (q.house == "inn" && q.wall)
            {
                // casks on their sides, with a tap
                Beam(s, q).Box(0, 0, z + .22f, 1.2f, .2f, .1f).Box(0, 0, z - .2f, 1.2f, .2f, .1f);
                foreach (var c in new[] { new Vector3(-.33f, .5f, 0), new Vector3(.33f, .5f, 0), new Vector3(0, 1.05f, 0) })
                    s.In(new Vector3(c.x, c.y, z - .42f), 0, b => b.At2(Tip(90, 0, 0), t => { Barrel(t, q, 0, 0, .96f); }));
                s.Paint("#c99a3c"); foreach (var c in new[] { new Vector3(-.33f, .36f, 0), new Vector3(.33f, .36f, 0) }) s.Bar(new Vector3(c.x, c.y, z + .42f), new Vector3(c.x, c.y - .01f, z + .54f), .018f).Bar(new Vector3(c.x, c.y, z + .5f), new Vector3(c.x, c.y + .07f, z + .5f), .012f);
                return;
            }
            Barrel(s, q, q.Any(-.2f, .05f), z, 1);
            if (q.Any() < .6f) Barrel(s, q, .48f, z + .1f, .72f);
            if (q.room == "work" && (q.trade == "smith" || q.house == "smithy")) s.Paint("#4f7f92").Disc(-.08f, .885f, z, .23f);
        }

        static void Bars(Shape s, Spot q)
        {
            s.Paint("#4a4d55");
            for (int i = 0; i < 9; i++) s.Bar(new Vector3(-.7f + i * .175f, 0, 0), new Vector3(-.7f + i * .175f, 2.3f, 0), .018f);
            foreach (float y in new[] { .1f, 1.15f, 2.25f }) s.Box(0, y, 0, 1.5f, .06f, .035f);
            s.Box(.35f, 1.05f, .03f, .16f, .2f, .06f);
        }

        static void Throne(Shape s, Spot q)
        {
            float z = q.wall ? Back + .7f : 0;
            s.On("marble", "#ffffff", 1).Box(0, 0, z, 1.7f, .14f, 1.35f, null, .02f).Box(0, .14f, z - .08f, 1.35f, .14f, 1.05f, null, .02f);
            s.On("planks", "#6b3f28", 1.8f).Box(0, .28f, z - .1f, .8f, .42f, .66f).Box(0, .7f, z - .4f, .84f, 1.25f, .1f);
            foreach (int i in new[] { -1, 1 })
            {
                s.On("timber", "#7a4a30", 1.8f).Box(i * .4f, .28f, z - .4f, .1f, 1.85f, .13f).Box(i * .4f, .7f, z - .08f, .1f, .28f, .6f).Box(i * .4f, .96f, z - .08f, .14f, .06f, .68f);
                s.Paint("#d9a441").Ball(i * .4f, 2.18f, z - .4f, .085f).Ball(i * .4f, 1.0f, z + .27f, .08f);
            }
            s.Paint("#d9a441").Ball(0, 2f, z - .39f, .4f, .2f, .05f, .5f, 1, 14).Ball(0, 2.16f, z - .36f, .07f);
            s.Paint(q.cloth).Ball(0, .73f, z - .06f, .34f, .07f, .28f).Box(0, .85f, z - .335f, .6f, .95f, .05f, null, .02f).Box(0, .285f, z + .43f, .62f, .008f, .34f, null, 0);
        }

        static void Rack(Shape s, Spot q)
        {
            // a stand of poles and staves, and shields hung over them
            float z = q.wall ? Back + .22f : 0;
            Beam(s, q);
            foreach (int i in new[] { -1, 1 }) s.Box(i * .62f, 0, z, .08f, 1.3f, .3f);
            s.Box(0, .16f, z + .05f, 1.26f, .06f, .24f).Box(0, 1.1f, z + .05f, 1.26f, .06f, .16f);
            for (int i = 0; i < 6; i++) { float x = -.48f + i * .19f, l = q.Any(1.7f, 2.05f); s.On("timber", "#d6b48c", 2).Bar(new Vector3(x, .2f, z + .1f), new Vector3(x + q.Any(-.04f, .04f), l, z - .08f), .018f, .016f); }
            foreach (int i in new[] { -1, 1 }) { s.Paint(i < 0 ? q.cloth : q.cloth2).Ball(i * .32f, .72f, z + .2f, .25f, .25f, .05f, 0, 1, 16).Paint("#aab2bd").Ball(i * .32f, .72f, z + .245f, .065f).In(new Vector3(i * .32f, .72f, z + .2f), 0, c => c.At2(Tip(90, 0, 0), t => t.Turned(0, 0, 0, 16, .25f, -.015f, .265f, 0, .25f, .025f))); }
        }

        static void Bench(Shape s, Spot q)
        {
            float z = q.wall ? Back + .3f : 0;
            Wood(s, q, 1.8f).Box(0, .42f, z, 1.4f, .05f, .36f);
            Beam(s, q, 1.8f); foreach (int i in new[] { -1, 1 }) s.Box(i * .52f, 0, z, .07f, .43f, .3f);
            s.Box(0, .2f, z, 1.02f, .05f, .05f);
            if (q.wall && q.Rich) { Wood(s, q, 1.8f).Box(0, .62f, Back + .06f, 1.4f, .5f, .04f); s.Paint(q.cloth).Ball(-.35f, .5f, z, .26f, .05f, .17f).Ball(.35f, .5f, z, .26f, .05f, .17f); }
            else if (q.Any() < .4f) s.Paint(q.Of("#8f7b5c", "#7d8f6a", "#a8643f")).Box(.3f, .47f, z, .4f, .07f, .3f, Tip(0, 8, 0), .03f);
        }

        static void Workbench(Shape s, Spot q)
        {
            float z = q.wall ? Back + .36f : 0;
            s.On("planks", "#c9a378", 1.6f).Box(0, .8f, z, 1.42f, .1f, .66f).Box(0, .22f, z, 1.24f, .04f, .5f);
            s.On("timber", "#c9a07a", 1.6f); foreach (int i in new[] { -1, 1 }) foreach (int k in new[] { -1, 1 }) s.Box(i * .58f, 0, z + k * .24f, .1f, .8f, .1f);
            // what hangs over it
            if (q.wall)
            {
                s.On("planks", "#b8926a", 1.8f).Box(0, 1.25f, Back + .03f, 1.35f, .6f, .035f);
                for (int i = 0; i < 6; i++)
                {
                    float x = -.55f + i * .22f, y = 1.74f; int t = (int)(q.Any() * 4);
                    s.Paint("#4a4d55").Bar(new Vector3(x, y, Back + .04f), new Vector3(x, y, Back + .1f), .008f);
                    s.On("timber", "#c08a5c", 3).Bar(new Vector3(x, y + .02f, Back + .08f), new Vector3(x, y - .26f, Back + .08f), .014f);
                    if (t == 0) s.Paint("#7d838f").Box(x, y - .03f, Back + .08f, .13f, .05f, .045f);
                    else if (t == 1) s.Paint("#9aa1ac").Box(x, y - .42f, Back + .08f, .05f, .18f, .012f, null, 0);
                    else if (t == 2) s.Paint("#7d838f").Bar(new Vector3(x - .03f, y - .24f, Back + .08f), new Vector3(x + .04f, y - .42f, Back + .08f), .01f).Bar(new Vector3(x + .03f, y - .24f, Back + .08f), new Vector3(x - .04f, y - .42f, Back + .08f), .01f);
                    else s.Paint("#9aa1ac").Box(x + .04f, y - .06f, Back + .08f, .12f, .09f, .015f, null, 0);
                }
            }
            if (q.trade == "baker" || q.trade == "cook")
            {
                s.Paint("#f1ead8").Ball(-.1f, .9f, z + .05f, .4f, .012f, .22f, .5f, 1, 12);
                for (int i = 0; i < 3; i++) s.Paint("#ecd9ae").Ball(-.3f + i * .2f, .94f, z + .06f, .085f, .055f, .08f);
                s.On("planks", "#d8b48a", 3).Bar(new Vector3(.2f, .94f, z + .2f), new Vector3(.55f, .94f, z + .1f), .032f); Bowl(s, q, .45f, .9f, z - .12f); Jug(s, q, -.55f, .9f, z - .12f);
            }
            else Tools(s, q, .905f);
            Basket(s, q, -.35f, .26f, z, .17f, q.Of("#8a7a66", "#c9a45c", "#b8453c")); s.On("planks", "#c9a070", 2).Box(.25f, .26f, z, .4f, .24f, .34f);
        }

        static void Sack(Shape s, Spot q, float x, float y, float z, float k, float lean)
        {
            var r = Tip(q.Any(-6, 6), q.Any(0, 90), lean);
            s.Paint(q.Of("#c2a574", "#b8996a", "#cdb388")).Ball(x, y + .26f * k, z, .24f * k, .29f * k, .2f * k, .06f, .94f, 12, r);
            var up = r * Vector3.up * .29f * k; var n = new Vector3(x, y + .26f * k, z) + up;
            s.Paint("#8a6a40").Bar(n - up * .06f, n + up * .02f, .055f * k, .05f * k, 8).Paint("#c2a574").Bar(n, n + up * .28f, .045f * k, .09f * k, 8);
        }
        static void Sacks(Shape s, Spot q)
        {
            float z = q.wall ? Back + .35f : -.1f;
            Sack(s, q, -.42f, 0, z, 1.05f, 6); Sack(s, q, .06f, 0, z - .04f, 1.1f, -4); Sack(s, q, .5f, 0, z + .04f, .95f, -10);
            Sack(s, q, -.18f, 0, z + .4f, .95f, 5);
            if (q.Any() < .6f) Sack(s, q, -.18f, .48f, z + .02f, .9f, 70);
            // one stands open
            s.Paint("#c2a574").Turned(.36f, 0, z + .46f, 12, .2f, 0, .24f, .15f, .22f, .36f, .27f, .42f, .24f, .4f, .2f, .36f).Paint(q.Of("#e6cf8a", "#d9b860", "#b8743c")).Ball(.36f, .34f, z + .46f, .21f, .07f, .21f, .5f, 1, 11);
        }

        static void Crate(Shape s, Spot q, float x, float y, float z, float w, float yaw, string full = null)
        {
            s.In(new Vector3(x, y, z), yaw, c =>
            {
                float h = w * .82f;
                c.On("planks", "#cfa87c", 2).Box(0, .02f, 0, w - .04f, h - (full == null ? .02f : .12f), w - .04f);
                c.On("timber", "#c9a07a", 2);
                foreach (int i in new[] { -1, 1 }) foreach (int k in new[] { -1, 1 }) { c.Box(i * w / 2, 0, k * w / 2, .055f, h, .055f); }
                foreach (float e in new[] { 0, h - .055f }) foreach (int k in new[] { -1, 1 }) c.Box(0, e, k * w / 2, w, .055f, .05f).Box(k * w / 2, e, 0, .05f, .055f, w);
                if (full != null) for (int i = 0; i < 14; i++) { float a = i * 2.4f, r = w * .12f * Mathf.Sqrt(i); c.Paint(full).Ball(Mathf.Cos(a) * r, h - .08f, Mathf.Sin(a) * r, .065f); }
                else foreach (int k in new[] { -1, 1 }) c.Box(0, h / 2 - .03f, k * (w / 2 - .005f), w * 1.12f, .05f, .03f, Tip(0, 0, 36));
            });
        }
        static void Crates(Shape s, Spot q)
        {
            float z = q.wall ? Back + .4f : 0;
            Crate(s, q, -.32f, 0, z, .68f, q.Any(-5, 5)); Crate(s, q, .42f, 0, z + .04f, .56f, q.Any(-12, 12), q.Any() < .6f ? q.Of("#b8402e", "#8fa045", "#d9a03c", "#b0764a") : null);
            Crate(s, q, -.25f, .56f, z - .02f, .52f, q.Any(-16, 16), q.Any() < .4f ? "#8fa045" : null);
            if (q.Any() < .5f) Sack(s, q, .3f, 0, z + .55f, .8f, 8);
        }

        static void Candles(Shape s, Spot q)
        {
            float z = q.wall ? Back + .32f : 0;
            s.Paint("#3a3b40");
            for (int i = 0; i < 3; i++) { float a = i * 2.094f + .5f; s.Bar(new Vector3(0, .16f, z), new Vector3(Mathf.Cos(a) * .22f, 0, z + Mathf.Sin(a) * .22f), .016f); }
            s.Bar(new Vector3(0, .12f, z), new Vector3(0, 1.45f, z), .016f).Turned(0, .75f, z, 9, .016f, 0, .035f, .03f, .016f, .06f);
            for (int i = 0; i < 5; i++)
            {
                float a = i * Mathf.PI * 2 / 5; var p = i == 4 ? new Vector3(0, 1.48f, z) : new Vector3(Mathf.Cos(i * Mathf.PI / 2 + .4f) * .2f, 1.38f, z + Mathf.Sin(i * Mathf.PI / 2 + .4f) * .2f);
                if (i < 4) s.Paint("#3a3b40").Bar(new Vector3(0, 1.22f, z), p, .01f);
                Candle(s, q, p.x, p.y, p.z, .14f, i == 4 ? .8f : 0);
            }
        }

        static void Lectern(Shape s, Spot q)
        {
            float z = q.wall ? Back + .45f : 0;
            Beam(s, q).Box(0, 0, z, .5f, .07f, .42f).Turned(0, .07f, z, 9, .1f, 0, .055f, .1f, .08f, .4f, .05f, .7f, .09f, .98f);
            Wood(s, q, 2).Box(0, 1.06f, z, .6f, .035f, .46f, Tip(-28, 0, 0)).Box(0, .95f, z + .21f, .6f, .05f, .03f);
            s.At2(Quaternion.identity, c => { foreach (int i in new[] { -1, 1 }) c.Paint("#f1e4c3").Box(i * .125f, 1.1f, z, .24f, .03f, .32f, Tip(-28, 0, i * -5)); c.Paint("#7a3a2c").Box(0, 1.088f, z, .52f, .014f, .35f, Tip(-28, 0, 0)); });
            for (int i = 0; i < 7; i++) foreach (int k in new[] { -1, 1 }) s.Paint("#5a4a3a").Box(k * .125f, 1.134f + (i - 3) * -.0165f, z + .008f + (i - 3) * .031f, .17f, .002f, .007f, Tip(-28, 0, k * -5), 0);
        }

        static void Font(Shape s, Spot q)
        {
            float z = q.wall ? Back + .55f : 0;
            s.On("marble", "#ffffff", 1).Turned(0, 0, z, 8, .42f, 0, .42f, .1f, .34f, .12f, .2f, .2f, .18f, .55f, .3f, .66f, .46f, .74f, .48f, .98f, .4f, .98f, .38f, .9f);
            s.Paint("#5f9fb8").Disc(0, .92f, z, .39f, 16);
        }

        // ---- on the floor, the walls and the beams ----

        /// <summary>A rug, w by d, its middle here.</summary>
        public static void Rug(Shape s, float w, float d, string a, string b)
        {
            s.Paint(a).Box(0, 0, 0, w, .014f, d, null, .004f).Paint("#e6cf96").Box(0, .001f, 0, w - .16f, .015f, d - .16f, null, 0).Paint(b).Box(0, .002f, 0, w - .24f, .016f, d - .24f, null, 0).Paint(a);
            int n = Mathf.Max(1, Mathf.RoundToInt((w - .4f) / .5f));
            for (int i = 0; i < n; i++)
            {
                float x = (i - (n - 1) / 2f) * .5f;
                s.Paint("#e6cf96").Box(x, .003f, 0, .3f, .017f, .3f, Tip(0, 45, 0), 0).Paint(a).Box(x, .004f, 0, .19f, .018f, .19f, Tip(0, 45, 0), 0);
            }
            s.Paint("#e6cf96"); for (float z = -d / 2 + .04f; z < d / 2; z += .07f) foreach (int i in new[] { -1, 1 }) s.Box(i * (w / 2 + .035f), 0, z, .07f, .008f, .015f, null, 0);
        }

        /// <summary>Something for a bare stretch of wall, its back at z 0 and facing +z, 1.4 m of width to fill.</summary>
        public static void OnWall(Shape s, Spot q)
        {
            float a = q.Any();
            bool great = q.house == "castle" || q.house == "palace" || q.house == "hall" || q.house == "manor" || q.house == "guildhall";
            if (q.house == "temple" || great && a < .6f)
            {
                // a long hanging in the place's colours
                string c = q.Any() < .5f ? q.cloth : q.cloth2;
                s.On("timber", "#a87650", 2).Bar(new Vector3(-.45f, 2.75f, .07f), new Vector3(.45f, 2.75f, .07f), .022f).Paint("#d9a441").Ball(-.47f, 2.75f, .07f, .04f).Ball(.47f, 2.75f, .07f, .04f);
                s.Paint(c).Hang(0, 2.75f, .07f, .8f, 1.5f, .018f, 2, .25f).Paint("#e6c878").Hang(0, 2.62f, .082f, .82f, .05f, .018f, 2).Hang(0, 1.36f, .082f, .81f, .05f, .018f, 2, .25f);
                s.Ball(0, 2.05f, .1f, .16f, .16f, .012f, 0, 1, 16).Paint(c).Ball(0, 2.05f, .11f, .1f, .1f, .012f, 0, 1, 14);
            }
            else if (q.house == "barracks" || great) { s.Paint(q.cloth).Ball(0, 1.95f, .05f, .3f, .34f, .06f, 0, 1, 16).Paint("#d9a441").Ball(0, 1.95f, .09f, .09f, .09f, .05f).Box(0, 1.93f, .09f, .56f, .04f, .02f).Box(0, 1.66f, .09f, .04f, .58f, .02f); }
            else if (q.house == "smithy" || q.room == "work" || q.room == "store")
            {
                s.On("timber", "#c9a07a", 2).Box(0, 1.75f, .03f, 1.2f, .09f, .04f);
                for (int i = 0; i < 5; i++) { float x = -.48f + i * .24f; s.Paint("#4a4d55").Bar(new Vector3(x, 1.78f, .05f), new Vector3(x, 1.78f, .12f), .01f); if (i % 2 == 0) s.On("rope", "#ffffff", 2).In(new Vector3(x, 1.66f, .1f), 0, c => c.At2(Tip(90, 0, 0), t => t.Turned(0, -.03f, 0, 12, .11f, 0, .14f, .03f, .11f, .06f, .08f, .03f, .11f, 0))); else s.Paint("#6f747e").Bar(new Vector3(x, 1.78f, .1f), new Vector3(x + .02f, 1.3f, .08f), .014f).Bar(new Vector3(x - .06f, 1.3f, .08f), new Vector3(x + .1f, 1.3f, .08f), .016f); }
            }
            else if (a < .3f)
            {
                // pegs with a cloak, a hat and a bag
                s.On("timber", "#a87650", 2).Box(0, 1.72f, .025f, 1f, .08f, .035f);
                foreach (float x in new[] { -.4f, -.13f, .13f, .4f }) s.Bar(new Vector3(x, 1.75f, .04f), new Vector3(x, 1.78f, .12f), .013f);
                s.Paint(q.Of("#5f6f52", "#6b4a3a", "#4f5f78")).Hang(-.38f, 1.76f, .1f, .36f, 1.0f, .04f, 2).Paint("#c9a45c").Ball(.13f, 1.72f, .13f, .17f, .05f, .16f).Ball(.13f, 1.76f, .13f, .09f, .08f, .09f).Paint("#8a5a38").Ball(.4f, 1.45f, .1f, .13f, .16f, .07f).Bar(new Vector3(.31f, 1.52f, .1f), new Vector3(.4f, 1.78f, .1f), .01f).Bar(new Vector3(.49f, 1.52f, .1f), new Vector3(.4f, 1.78f, .1f), .01f);
            }
            else if (a < .55f)
            {
                // a shelf with pots
                s.On("planks", "#c9a070", 2).Box(0, 1.6f, .13f, 1.1f, .035f, .26f).On("timber", "#a87650", 2).Bar(new Vector3(-.4f, 1.4f, .02f), new Vector3(-.4f, 1.6f, .2f), .018f).Bar(new Vector3(.4f, 1.4f, .02f), new Vector3(.4f, 1.6f, .2f), .018f);
                for (int i = 0; i < 4; i++) if (q.Any() < .5f) Jug(s, q, -.4f + i * .27f, 1.635f, .13f, .85f); else Bowl(s, q, -.4f + i * .27f, 1.635f, .13f);
            }
            else if (a < .8f && q.wealth > 0)
            {
                // a woven hanging
                s.On("timber", "#a87650", 2).Bar(new Vector3(-.55f, 2.2f, .06f), new Vector3(.55f, 2.2f, .06f), .018f);
                s.Paint(q.cloth2).Hang(0, 2.2f, .06f, .98f, .95f, .012f, 2);
                for (int i = 0; i < 3; i++) s.Paint(i == 1 ? q.cloth : "#e6cf96").Hang(0, 2.08f - i * .3f, .07f, .985f, .12f, .012f, 2);
                s.Paint("#e6cf96"); for (int i = 0; i < 14; i++) s.Bar(new Vector3(-.45f + i * .069f, 1.25f, .06f), new Vector3(-.45f + i * .069f, 1.14f, .06f), .008f);
            }
            else Herbs(s, q, 0, 1.95f, .08f);
        }

        /// <summary>Bunches of herbs, onions and the like, hung in a row at this height.</summary>
        public static void Herbs(Shape s, Spot q, float x, float y, float z)
        {
            for (int i = 0; i < 4; i++)
            {
                float X = x - .42f + i * .28f, a = q.Any();
                s.Paint("#b89a68").Bar(new Vector3(X, y, z), new Vector3(X, y - .1f, z), .005f, .005f, 4);
                if (a < .55f) for (int k = 0; k < 7; k++) { float b = k * .9f; s.Paint(q.Of("#6f8f4a", "#7d9a58", "#8a8a4a", "#9a7ab0")).Bar(new Vector3(X, y - .08f, z), new Vector3(X + Mathf.Cos(b) * .07f, y - .36f, z + Mathf.Abs(Mathf.Sin(b)) * .07f), .008f, .02f, 5); }
                else for (int k = 0; k < 6; k++) s.Paint(a < .8f ? "#c98a45" : "#e6d8c0").Ball(X + (k % 2 - .5f) * .06f, y - .12f - k * .045f, z + .02f, .042f);
            }
        }

        /// <summary>A lamp on a wall bracket, its back at z 0.</summary>
        public static void Sconce(Shape s, Spot q, float y)
        {
            s.Paint("#3a3b40").Box(0, y - .1f, .012f, .07f, .22f, .02f).Bar(new Vector3(0, y - .06f, .02f), new Vector3(0, y - .02f, .15f), .012f);
            Candle(s, q, 0, y, .16f, .12f, .55f);
        }

        /// <summary>A wheel of candles on a chain from the beams; y is how high it hangs.</summary>
        public static void Wheel(Shape s, Spot q, float y, float top, float r)
        {
            int n = r > .5f ? 8 : 6;
            s.On("timber", "#8a5a3c", 2);
            for (int i = 0; i < 16; i++) { float a = i * Mathf.PI / 8, b = (i + 1) * Mathf.PI / 8; s.Bar(new Vector3(Mathf.Cos(a) * r, y, Mathf.Sin(a) * r), new Vector3(Mathf.Cos(b) * r, y, Mathf.Sin(b) * r), .035f); }
            for (int i = 0; i < 2; i++) { var d = Quaternion.Euler(0, i * 90, 0) * Vector3.right * r; s.Bar(new Vector3(0, y, 0) - d, new Vector3(0, y, 0) + d, .028f); }
            s.Paint("#3a3b40"); for (int i = 0; i < 4; i++) { float a = i * Mathf.PI / 2; s.Bar(new Vector3(Mathf.Cos(a) * r, y, Mathf.Sin(a) * r), new Vector3(0, y + .5f, 0), .008f, .008f, 4); }
            s.Bar(new Vector3(0, y + .5f, 0), new Vector3(0, top, 0), .01f, .01f, 4);
            for (int i = 0; i < n; i++) { float a = i * Mathf.PI * 2 / n + .2f; Candle(s, q, Mathf.Cos(a) * r, y + .03f, Mathf.Sin(a) * r, .1f); }
            q.fires.Add((new Vector3(0, y + .1f, 0), 0, 1.1f));
        }

        /// <summary>Stairs up out of a tile (or the head of them, on the floor above): they rise towards -z.</summary>
        public static void Stairs(Shape s, Spot q, bool down, float ceiling)
        {
            if (down)
            {
                s.Paint("#1d1612").Box(0, -.01f, -.1f, 1.1f, .02f, 1.5f, null, 0);
                Wood(s, q); for (int i = 0; i < 4; i++) s.Box(0, .004f - i * .003f, .45f - i * .26f, 1.04f, .012f, .2f - i * .03f, null, .002f);
                Beam(s, q);
                foreach (int i in new[] { -1, 1 }) { foreach (float z in new[] { -.8f, -.05f, .65f }) s.Box(i * .6f, 0, z, .08f, .95f, .08f); s.Box(i * .6f, .92f, -.08f, .07f, .06f, 1.55f).Box(i * .6f, .48f, -.08f, .04f, .05f, 1.5f); }
                s.Box(0, .92f, -.82f, 1.25f, .06f, .07f).Box(0, .48f, -.82f, 1.2f, .05f, .04f);
                return;
            }
            // steep, like a ship's: up through the ceiling within its own tile
            int n = Mathf.RoundToInt(ceiling / .24f);
            float from = .72f, to = -1.0f;
            for (int i = 0; i < n; i++) { float k = (i + .5f) / n; Wood(s, q, 1.8f).Box(0, (i + 1) * ceiling / n - .05f, Mathf.Lerp(from, to, k), 1f, .05f, .3f); }
            Beam(s, q);
            float l = Mathf.Sqrt((from - to) * (from - to) + ceiling * ceiling), a2 = Mathf.Atan2(ceiling, from - to) * Mathf.Rad2Deg;
            foreach (int i in new[] { -1, 1 })
            {
                s.Box(i * .53f, ceiling / 2 - .1f, (from + to) / 2, .06f, .2f, l, Tip(a2, 0, 0));
                s.Bar(new Vector3(i * .53f, .85f, from + .05f), new Vector3(i * .53f, ceiling, to + .45f), .028f).Box(i * .53f, 0, from + .05f, .08f, .95f, .08f);
            }
        }
    }
}
