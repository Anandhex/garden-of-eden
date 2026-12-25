// The scenes of days out of the ordinary: feasts, fairs and tourneys going up and coming down (raised), gangs, warlords and musters (life), lords, armies
// and sieges (statecraft), and the marks events leave on a place (marks): a burning house, graves, a watch post.
using System;
using System.Linq;
using GardenOfEden.Net;
using Newtonsoft.Json.Linq;
using UnityEngine;

namespace GardenOfEden.World
{
    public partial class Scenes
    {
        static readonly int[] Buntings = { 0xc0392b, 0xf1c40f, 0x2e86c1, 0x27ae60, 0xe8e0cc };
        static readonly int[] Dyed = { 0xc0392b, 0x2e6b9e, 0xc8a020, 0x3a7a4a, 0x8a3a7a };

        // ---- what a place puts up for an occasion, as far as its crew have got with it ----

        void Raised()
        {
            var all = Each(L, "raised").ToList();
            if (L["raised"] == null)
            {
                if (On(L, "built.market.today")) all.Add(new JObject { ["kind"] = "stalls", ["spot"] = "stalls", ["up"] = 1 });
                string how = Str(L, "life.feast.how"), what = Str(L, "life.feast.kind");
                if (what != null && how != "none") all.Add(new JObject { ["kind"] = "feast", ["what"] = how == "poor" ? what + ":poor" : what, ["spot"] = "feast", ["up"] = 1 });
            }
            bool fair = On(L, "built.market.fair");
            float stock = Num(L, "trade.stalls", .5f);
            foreach (var r in all)
            {
                string kind = Str(r, "kind"), what = Str(r, "what") ?? "";
                float up = Num(r, "up", 1);
                if (r["building"] != null) { Door((int)Num(r, "building"), () => Put(kind, what, 0, .5f, up, fair, stock)); continue; }
                if (r["spot"] != null) At(Str(r, "spot"), g => Put(kind, what, g.x, g.y, up, fair, stock));
            }
        }

        void Put(string kind, string what, float x, float y, float up, bool fair, float stock)
        {
            if (up < 1) Lying(x + (kind == "lists" ? 5 : kind == "trestles" ? 1.8f : 3.4f), y + (kind == "trestles" ? .6f : 1.7f), up);
            switch (kind)
            {
                case "stalls":
                    // the square's own stalls stand there (Layout.Square); on its day the market spills out round them
                    Row(4, up, (k, done) =>
                    {
                        float tx = x + (k - 1.5f) * 1.8f, ty = y + 2.5f;
                        if (done) Stall(tx, ty, Dyed[k % 5], k % 2 == 1 ? 0xc87a3a : 0xb03a2a, 1.35f, stock); else { Frame(tx, ty, 1.35f, .84f, 1.6f); Box(tx, ty, 1.35f, .06f, .55f, PaleWood, .55f); }
                    });
                    if (fair && up >= 1) foreach (int e in new[] { -1, 1 }) Flag(x + e * 3.9f, y - 1.9f, Dyed[e > 0 ? 0 : 1], 3.2f, 1.4f);
                    break;
                case "feast": Feast(x, y, what.Split(':')[0], what.EndsWith("poor", StringComparison.Ordinal), up); break;
                case "tents": Row(5, up, (k, done) => FairTent(x + k % 3 * 2.6f - 2.6f + (k > 2 ? 1.3f : 0), y - 1.3f + (k > 2 ? 2.3f : 0), k, done)); break;
                case "lists": Lists(x, y, up); break;
                case "platform": Platform(x, y - 1.1f, up); break;
                case "barricade":
                    Row(5, up, (k, done) =>
                    {
                        float a = x + (k - 2) * .95f;
                        if (!done) { Crate(a, y); return; }
                        if (k == 2) { Cart(a, y, Sacking, "over"); return; }
                        Barrel(a - .2f, y); Crate(a + .25f, y + .1f); Sack(a, y, .5f);
                        foreach (float dx in new[] { -.3f, .3f }) Cone(a + dx, y + .75f, .06f, 1.2f, PaleWood, .1f, 6, .7f);
                    });
                    break;
                default:
                    // a wedding's tables at the door
                    Row(2, up, (k, done) =>
                    {
                        float a = x - 1.4f + k * 2.8f;
                        if (!done) { Trestle(a, y + 1); return; }
                        Laid(a, y + 1, 1.6f, .6f); Bench(a, y + 1.6f, 1.5f); Barrel(a + 1, y + .7f);
                    });
                    if (up >= 1) { Rope(x - 2.4f, y + .2f, 1.9f, x, y - .3f, 1.75f, .25f, .035f, Leaf); Rope(x, y - .3f, 1.75f, x + 2.4f, y + .2f, 1.9f, .25f, .035f, Leaf); foreach (int e in new[] { -1, 1 }) { Post(x + e * 2.4f, y + .2f, 1.95f, DarkWood, .035f); for (int k = 0; k < 4; k++) Ball(x + e * (.3f + k * .55f), y - .2f + k * .11f, .06f, k % 2 == 0 ? 0xf6eef0 : 0xd8506a, 1.68f - .05f * (k % 3)); } }
                    break;
            }
        }

        /// <summary>Things put up one after another: those done, and the one they are at.</summary>
        static void Row(int n, float up, Action<int, bool> one)
        {
            int done = Mathf.FloorToInt(up * n + 1e-4f);
            for (int k = 0; k < done; k++) one(k, true);
            if (done < n) one(done, false);
        }
        void Lying(float x, float y, float up) { Planks(x, y, Mathf.Max(1, Mathf.RoundToInt((1 - up) * 6))); Sack(x + .7f, y + .3f, 0, Canvas); Roll(x + .75f, y - .4f, .13f, .9f, Canvas, .13f, 1.4f); }
        void Frame(float x, float y, float w, float d, float h) { foreach (float dx in new[] { -.5f, .5f }) foreach (float dy in new[] { -.5f, .5f }) Post(x + dx * w, y + dy * d, h, DarkWood, .04f); }
        void Trestle(float x, float y) { foreach (float dx in new[] { -.5f, .5f }) foreach (float l in new[] { -.35f, .35f }) Box(x + dx, y, .07f, .6f, .07f, DarkWood, 0, 0, l); }
        /// <summary>A table under a cloth with a meal on it.</summary>
        void Laid(float x, float y, float w, float d, bool poor = false) => Level(x, y, () =>
        {
            Table(x, y, w, d);
            if (!poor) { Box(x, y, w * .96f, .012f, d + .03f, Linen, .56f); foreach (int e in new[] { -1, 1 }) Box(x, y + e * (d / 2 + .012f), w * .96f, .16f, .012f, Linen, .41f); }
            int n = Mathf.Max(2, Mathf.RoundToInt(w / .42f));
            for (int k = 0; k < n; k++)
            {
                float a = x - w / 2 + w * (k + .5f) / n;
                foreach (int e in new[] { -1, 1 }) { Cyl(a, y + e * d * .3f, .085f, .015f, 0x9a7650, .572f, .1f, 9); Cyl(a + .12f, y + e * d * .26f, .035f, .09f, 0xb08050, .572f, -1, 8); }
                if (poor && k % 2 == 1) continue;
                switch (k % 4)
                {
                    case 0: Heap(a, y, .13f, .065f, .08f, 0xc89a50, .62f, k); break;
                    case 1: Cyl(a, y, .13f, .03f, 0x8a8a92, .572f, .15f); Heap(a, y, .1f, .075f, .075f, 0x9a4a2a, .65f, k); break;
                    case 2: Cyl(a, y, .09f, .06f, 0xa88850, .572f, .13f); foreach (int e in new[] { 0, 1, 2 }) Ball(a + Mathf.Cos(e * 2.1f) * .055f, y + Mathf.Sin(e * 2.1f) * .055f, .045f, e == 0 ? 0xb03a2a : 0x8a9a3a, .66f); break;
                    default: s.Paint("#9a6a48").At(P(a, y, .572f), Turn(0, 0, 0)).Turned(0, 0, 0, 9, .05f * T, 0, .08f * T, .06f * T, .035f * T, .15f * T, .045f * T, .19f * T); break;
                }
            }
        });

        void FairTent(float x, float y, int k, bool done)
        {
            if (!done) { Cyl(x, y, .05f, 1.9f, DarkWood); Heap(x, y, .85f, .12f, .8f, Canvas); }
            else if (k % 2 == 0) Pavilion(x, y, Linen, Dyed[(k + 1) % 5]);
            else Stall(x, y, Dyed[k % 5], 0xc87a3a, 1.5f, .8f);
        }

        /// <summary>The barrier down the middle, a stand for those who look on, and a pavilion at each end.</summary>
        void Lists(float x, float y, float up)
        {
            float len = 9 * Mathf.Min(1, up * 2);
            Trodden(x, y, 9, 2.6f);
            Fence(x - 4.5f, y, x - 4.5f + len, y);
            if (up < .5f) return;
            for (int k = 0; k < 3; k++)
            {
                Box(x, y - 2.6f + k * .45f, 5, .08f, .42f, RawWood, .95f - k * .32f);
                if (up >= 1) for (int e = 0; e < 5; e++) Box(x - 2.4f + e * 1.2f, y - 2.6f + k * .45f, .08f, .95f - k * .32f, .3f, DarkWood);
            }
            if (up >= 1) for (int e = 0; e < 10; e++) Box(x - 2.25f + e * .5f, y - 1.46f, .5f, .3f, .02f, e % 2 == 0 ? Dyed[0] : Linen, .02f);
            if (up < .75f) return;
            Frame(x, y - 2.5f, 5, 1, 2.3f);
            if (up < 1) return;
            for (int e = 0; e < 10; e++) { Box(x - 2.3f + e * .51f, y - 2.4f, .51f, .03f, 1.35f, e % 2 == 0 ? Dyed[0] : Linen, 2.28f, 0, .1f); Cone(x - 2.3f + e * .51f, y - 1.74f, .24f, .24f, e % 2 == 0 ? Dyed[0] : Linen, 1.98f, 4, Mathf.PI); }
            foreach (int e in new[] { -1, 1 }) { Pavilion(x + e * 4.9f, y + 1.7f, e > 0 ? Dyed[1] : Dyed[2], Linen); Flag(x + e * 2.6f, y - 2.9f, e > 0 ? Dyed[1] : Dyed[2], 3.4f, 1.5f); }
        }

        void Platform(float x, float y, float up)
        {
            Frame(x, y, 3, 1.2f, up < 1 ? .5f : .24f);
            if (up >= .5f)
            {
                int n = Mathf.RoundToInt(10 * up);
                for (int k = 0; k < n; k++) Box(x - 1.4f + k * .311f, y, .3f, .06f, 1.35f, k % 2 == 0 ? RawWood : PaleWood, .22f);
                Box(x + 1.75f, y + .3f, .3f, .12f, .5f, Wood);
            }
            if (up < 1) return;
            foreach (int e in new[] { -1, 1 }) Flag(x + e * 1.6f, y - .6f, Buntings[e > 0 ? 0 : 2], 2.6f, 1.2f);
            for (int k = 0; k < 6; k++) Box(x - 1.29f + k * .516f, y + .69f, .5f, .2f, .02f, k % 2 == 0 ? Buntings[0] : Linen, .02f);
            Bunting(x - 1.6f, y - .6f, 2.1f, x + 1.6f, y - .6f, 2.1f);
        }

        void Feast(float x, float y, string kind, bool poor, float up)
        {
            // poles first, then the flags between them, then the tables, the maypole or the fire
            const float l = 8.6f;
            foreach (float dy in new[] { -2.6f, 2.6f }) foreach (float dx in new[] { -l / 2, l / 2 }) { Cyl(x + dx, y + dy, .07f, 3.1f, DarkWood, 0, .05f, 8); Ball(x + dx, y + dy, .09f, Gold, 3.14f); Round(x + dx, y + dy, .12f); }
            if (up >= .4f)
            {
                foreach (float dy in new[] { -2.6f, 2.6f }) Bunting(x - l / 2, y + dy, 3, x + l / 2, y + dy, 3);
                if (!poor && up >= .6f) { foreach (float dx in new[] { -l / 2, l / 2 }) Bunting(x + dx, y - 2.6f, 3, x + dx, y + 2.6f, 3); if (kind != "midsummer") { Bunting(x - l / 2, y - 2.6f, 3, x + l / 2, y + 2.6f, 3); } }
            }
            if (up < .75f) return;
            // long tables down both sides, for whoever comes
            foreach (int e in new[] { -1, 1 }) for (int k = 0; k < (poor ? 1 : 2); k++)
            {
                float a = x + (poor ? 0 : k * 3.2f - 1.6f), b = y + e * 2.05f;
                if (up >= 1) Laid(a, b, 2.6f, .6f, poor); else Table(a, b, 2.6f, .6f);
                Bench(a, b + e * .5f, 2.4f); if (!poor) Bench(a, b - e * .5f, 2.4f);
            }
            if (up >= 1) { Barrel(x + 3.75f, y - .5f); Barrel(x + 3.8f, y + .05f); Barrel(x + 3.75f, y - .25f, .52f); foreach (float dy in new[] { -.5f, .45f }) Crate(x - 3.8f, y + dy); }
            if (kind == "midsummer")
            {
                Trodden(x, y, 3.6f, 3);
                Cyl(x, y, .12f, 4.4f, 0xe8dcc0, 0, .08f, 10); Round(x, y, .2f);
                for (int k = 0; k < 9; k++) Box(x, y, .26f - k * .008f, .09f, .26f - k * .008f, k % 2 == 0 ? 0xc0392b : 0x3a7a4a, .4f + k * .42f, k * .7f);
                foreach (float h in new[] { 4.1f, 3.5f }) { Hoop(x, y, h > 4 ? .5f : .72f, .09f, Leaf, h, true, 14); for (int k = 0; k < 10; k++) Ball(x + Mathf.Cos(k * .63f) * (h > 4 ? .52f : .74f), y + Mathf.Sin(k * .63f) * (h > 4 ? .52f : .74f), .07f, Buntings[k % 5], h + .07f); }
                Ball(x, y, .18f, 0xe8c040, 4.5f);
                for (int i = 0; i < 10; i++)
                {
                    float a = i / 10f * Mathf.PI * 2;
                    Rope(x + Mathf.Cos(a) * .5f, y + Mathf.Sin(a) * .5f, 4.05f, x + Mathf.Cos(a) * 1.55f, y + Mathf.Sin(a) * 1.55f, .8f, .12f, .028f, Buntings[i % 5]);
                }
            }
            else if (kind == "harvest")
            {
                Laid(x, y, 2.4f, .8f, poor);
                foreach (float dx in new[] { -3.6f, -3, 3, 3.6f }) { Sheaf(x + dx, y - 1.4f, 1.1f); Sheaf(x + dx * .97f, y + 1.35f); }
                if (up >= 1 && !poor) { for (int i = 0; i < 5; i++) { Heap(x - 2 + (i % 3) * .3f, y + .1f + i / 3 * .3f, .17f, .14f, .17f, i % 2 == 0 ? 0xd07a2a : 0xc8902a, .13f); Heap(x + 1.8f + (i % 3) * .3f, y - .1f + i / 3 * .3f, .15f, .13f, .15f, i % 2 == 0 ? 0x7a9a3a : 0xd07a2a, .12f); } }
            }
            else
            {
                Trodden(x, y, 2.6f, 2.6f);
                for (int k = 0; k < 14; k++) { float a = k * .449f; Rod(x + Mathf.Cos(a) * .85f, y + Mathf.Sin(a) * .85f, 0, x + Mathf.Cos(a + .5f) * .1f, y + Mathf.Sin(a + .5f) * .1f, 1.25f, .06f, k % 3 == 0 ? Wood : DarkWood); }
                for (int k = 0; k < 12; k++) Rock(x + Mathf.Cos(k * .5236f) * 1.05f, y + Mathf.Sin(k * .5236f) * 1.05f, .16f, 0x8a847a, .05f);
                Round(x, y, 1);
                if (up >= 1) { Burn(x, y, .25f, 2); Burn(x + .3f, y + .1f, .1f, 1.2f, false); Burn(x - .3f, y - .1f, .1f, 1.3f, false); }
            }
        }

        // ---- a world that runs itself: gangs, warlords, relics, founders, calls for help ----

        void Life()
        {
            if (On(L, "help.call")) At("muster", g =>
            {
                Flag(g.x + 2.2f, g.y - 1, 0x8a1a1a, 3.2f, 1.8f);
                // poles stacked where the fighters gather
                for (int k = 0; k < 6; k++) Rod(g.x - 2.2f + Mathf.Cos(k * 1.05f) * .32f, g.y - 1 + Mathf.Sin(k * 1.05f) * .32f, 0, g.x - 2.2f - Mathf.Cos(k * 1.05f) * .08f, g.y - 1 - Mathf.Sin(k * 1.05f) * .08f, 1.55f, .024f, PaleWood);
                Crate(g.x + 1.4f, g.y - 1.1f); Crate(g.x + 1.45f, g.y - 1.1f, .43f, .4f, .4f); Barrel(g.x + .8f, g.y - 1.15f);
            });
            var plan = Here.plan;
            for (int i = 0; i < Math.Min(8, (int)Num(L, "life.gangs") * 2); i++)
                Door(plan[i * 7 % plan.Count].id, () => { foreach (float r in new[] { .6f, -.6f }) Box(.8f, .03f, .5f, .09f, .015f, 0x9e1b1b, .85f, 0, 0, r); });
            if (On(L, "life.warlord")) At("warlord", g =>
            {
                Flag(g.x, g.y, Black, 4.6f, 3);
                foreach (var d in new[] { new Vector2(-.8f, .5f), new Vector2(.7f, .6f) })
                {
                    Post(g.x + d.x, g.y + d.y, 1.4f, DarkWood, .04f);
                    Heap(g.x + d.x, g.y + d.y, .12f, .14f, .13f, Bone, 1.5f);
                    foreach (int e in new[] { -1, 1 }) { Ball(g.x + d.x + e * .045f, g.y + d.y + .11f, .03f, Dark, 1.51f); Rod(g.x + d.x + e * .09f, g.y + d.y, 1.58f, g.x + d.x + e * .26f, g.y + d.y, 1.76f, .025f, Bone); }
                }
            });
            if (On(L, "life.relic")) At("relic", g =>
            {
                Level(g.x, g.y, () =>
                {
                    for (int k = 0; k < 13; k++) { int ring = k < 6 ? 0 : k < 10 ? 1 : 2; float a = k * 1.1f, r = .42f - ring * .16f; Rock(g.x + Mathf.Cos(a) * r, g.y + Mathf.Sin(a) * r, .27f - ring * .03f, 0x8a8a80, .16f + ring * .34f); }
                    s.Glow("#ffd870").At(P(g.x, g.y, 1.35f), Turn(.4f, 0, 0)).Turned(0, 0, 0, 4, 0, 0, .15f * T, .2f * T, 0, .42f * T);
                });
                Round(g.x, g.y, .6f);
            });
            if (On(L, "life.founder")) At("founder", g => { Box(g.x + .8f, g.y + .6f, .8f, .1f, .55f, DarkStone, 0, .2f); Box(g.x + .8f, g.y + .6f, .5f, 1.2f, .26f, Stone, .06f, .2f); Box(g.x + .8f, g.y + .74f, .3f, .4f, .02f, 0x5a564e, .6f, .2f); });
        }

        // ---- lords and armies ----

        void Statecraft()
        {
            var sc = L["statecraft"];
            if (sc == null) return;
            if (On(sc, "whispers.death")) Door(Halls, () => { Box(0, .1f, 1.1f, .16f, .04f, 0x0e0e0e, 1.55f); foreach (float dx in new[] { -.5f, .5f }) s.Paint("#0e0e0e").At(P(dx, .1f, 1.55f), Turn(0, 0, 0)).Hang(0, 0, 0, .2f * T, 1.1f * T, .02f, 2); });
            if (On(sc, "custom")) At("custom", g =>
            {
                Box(g.x + .1f, g.y, .7f, 1.15f, .4f, Stone, -.05f, .15f);
                for (int k = 0; k < 4; k++) Box(g.x + .1f, g.y + .205f, .4f, .025f, .02f, 0x4a4a40, .5f + k * .13f, .15f);
                Notice(g.x + 1.5f, g.y - .4f, Paper, On(sc, "custom.defied"));
            });
            bool court = On(sc, "procession.court"), royal = sc["procession"] != null && !court;
            At("riders", g =>
            {
                // riders come in: their horses at a rail by the road, their colours planted by them
                var flags = Each(sc, "envoys.riding").Select(e => House(Num(e, "colour"))).ToList();
                if (On(sc, "retainers")) flags.Add(House(Num(sc, "retainers.colour")));
                int n = Math.Min(4, flags.Count + (On(sc, "retainers") ? 2 : 0) + (royal ? 3 : 0));
                Horses(g.x, g.y, n, "riders");
                for (int k = 0; k < Math.Min(3, flags.Count); k++) Flag(g.x - 2.4f + k * .7f, g.y + 1, flags[k], 2.6f, 1.4f);
                if (royal) Flag(g.x + 2.6f, g.y + .8f, House(Num(sc, "procession.colour")), 3.2f, 2);
            });
            if (On(sc, "envoys.received")) Door(Halls, () =>
            {
                Box(0, 1.5f, .8f, .012f, 2.4f, 0x9a1a2a, .01f); foreach (float dx in new[] { -.36f, .36f }) Box(dx, 1.5f, .05f, .014f, 2.4f, Gold, .011f);
                Flag(-1, .9f, House(Num(sc, "envoys.received.colour")), 2.4f, 1.2f); Flag(.9f, .9f, 0xc8a020, 2.4f, 1.2f);
            });
            if (On(sc, "speech")) At("speech", g => { Crate(g.x - .5f, g.y - 1.4f, 0, .6f); Crate(g.x + .2f, g.y - 1.5f, 0, .6f, .2f); Flag(g.x + 1, g.y - 1.4f, House(Num(sc, "speech.colour")), 2.6f, 1.5f); });
            foreach (var h in Each(sc, "colours")) Door((int)Num(h, "lot"), () => { Rod(.65f, .06f, 1.62f, 1.09f, .06f, 1.62f, .015f, DarkWood); s.Paint(Hex(House(Num(h, "colour")))).At(P(.87f, .07f, 1.61f), Turn(0, 0, 0)).Hang(0, 0, 0, .36f * T, .62f * T, .015f, 2, .1f * T); });
            foreach (var lot in Each(sc, "burned")) By((int)lot, (x, y, w, h) =>
            {
                float a = x + w + .35f, b = y + h / 2;
                Patch(a, b, .9f, 1.8f, Soot, .022f);
                foreach (var d in new[] { new Vector2(-.6f, .3f), new Vector2(0, -.2f), new Vector2(.6f, .35f) }) Box(a, b + d.x, .11f, 1.1f, .11f, 0x2a2420, 0, 0, 0, d.y);
                Smoke(a, b, 2, .8f);
            });
            if (court) At("royal", g =>
            {
                int c = House(Num(sc, "procession.colour"));
                float x = g.x, y = g.y - 1.1f;
                Level(x, y, () =>
                {
                    for (int k = 0; k < 8; k++) Box(x - 1.4f + k * .4f, y, .39f, .28f, 1.4f, k % 2 == 0 ? Wood : PaleWood);
                    Box(x, y + .8f, 1, .14f, .3f, PaleWood); Box(x, y + .35f, .8f, .015f, 1.4f, c, .285f);
                    // the throne
                    Box(x, y, .7f, .42f, .55f, Gold, .28f); Box(x, y, .56f, .07f, .46f, c, .7f); Box(x, y - .26f, .7f, 1.25f, .1f, Gold, .28f); Box(x, y - .2f, .5f, .7f, .03f, c, .75f);
                    foreach (int e in new[] { -1, 1 }) { Box(x + e * .33f, y, .07f, .24f, .5f, Gold, .7f); Ball(x + e * .33f, y - .26f, .07f, Gold, 1.58f); foreach (float dy in new[] { -.55f, .55f }) Cyl(x + e * 1.4f, y + dy, .045f, 2.45f, Gold); }
                    for (int k = 0; k < 8; k++) { int q = k % 2 == 0 ? c : Linen; Box(x - 1.36f + k * .389f, y, .389f, .04f, 1.4f, q, 2.42f); Cone(x - 1.36f + k * .389f, y + .69f, .18f, .26f, q, 2.16f, 4, Mathf.PI); }
                    s.Paint(Hex(c)).At(P(x, y - .6f, 2.4f), Turn(0, 0, 0)).Hang(0, 0, 0, 2.8f * T, 2.1f * T, .05f, 7);
                });
                Patch(x, g.y + .5f, .9f, 1.8f, c, .03f, true);
                foreach (float dx in new[] { -2.3f, 2.3f }) Flag(x + dx, y, c, 3.2f, 1.8f);
            });
            if (On(sc, "moot")) At("moot", g => { Tree(g.x, g.y, 5.4f, "oak_a"); for (int k = 0; k < 9; k++) Rock(g.x + Mathf.Cos(k * .7f) * 2.7f, g.y + Mathf.Sin(k * .7f) * 2.7f, .24f, 0xa8a298, .1f); });
            if (On(sc, "siege")) Siege(sc["siege"]);
            if (On(sc, "camp")) At("siege", g =>
            {
                int c = House(Num(sc, "camp.colour"));
                if (!On(sc, "siege"))
                {
                    int n = Mathf.Clamp(Up(Num(sc, "camp.men") / 12), 3, 8);
                    for (int k = 0; k < n; k++) Tent(g.x - 4.2f + k % 4 * 2.7f, g.y - 2.4f + k / 4 * 4.6f, k == 1 ? c : k % 2 == 0 ? 0xc0b08a : 0xa89a78);
                    Fire(g.x, g.y, 1.2f); Pot(g.x, g.y);
                    if (night) Fire(g.x + 3.4f, g.y + .4f, 1, true);
                    Barrel(g.x + 1.3f, g.y - .4f); Crate(g.x + 1.8f, g.y - .3f); Racks(g.x - 1.9f, g.y + .3f);
                }
                Flag(g.x - 1.4f, g.y - 3.4f, c, 3.6f, 2.2f);
            });
            if (On(sc, "fought")) At("battle", g =>
            {
                // trodden mud, broken shafts and split boards where the lines stood
                for (int k = 0; k < 14; k++) { float r = .5f + k * 29 % 10 / 11f; Patch(g.x - 4.6f + k * 61 % 92 / 10f, g.y - 3 + k * 43 % 60 / 10f, r * 2, r * 1.7f, k % 3 != 0 ? 0x4e3c28 : 0x5a4630, .012f + k * .001f); }
                for (int k = 0; k < Math.Min(18, 6 + (int)Num(sc, "fought")); k++)
                {
                    float x = g.x - 5 + k * 37 % 100 / 10f, y = g.y - 3.4f + k * 53 % 68 / 10f;
                    if (k % 3 == 0) { Cyl(x, y, .3f, .04f, k % 2 == 1 ? 0x7a2f2f : 0x3f5478, .03f, .3f, 12, .15f); Ball(x, y, .06f, Iron, .08f); }
                    else Box(x, y, .045f, k % 3 == 1 ? 1 : .6f, .045f, PaleWood, .05f, k, 0, k % 2 == 1 ? .7f : -1.35f);
                }
            });
            if (On(sc, "company")) At("company", g =>
            {
                int c = House(Num(sc, "company.colour")), n = Mathf.Clamp(Up(Num(sc, "company.men") / 8), 2, 4);
                for (int k = 0; k < n; k++) Tent(g.x - 2.4f + k * 1.7f, g.y - 1.2f, k == 1 ? c : 0xb0a27c, .85f);
                Flag(g.x + 2.8f, g.y + .4f, c, 3.4f, 2.1f); Fire(g.x, g.y + 1.1f); Pot(g.x, g.y + 1.1f);
                if (On(sc, "company.plunder")) for (int k = 0; k < 4; k++) if (k % 2 == 1) Sack(g.x - 2 + k * .4f, g.y + 1.3f); else Crate(g.x - 2 + k * .4f, g.y + 1.3f);
            });
            if (On(sc, "scorched")) At("burned", g =>
            {
                for (int k = 0; k < 3; k++)
                {
                    float x = g.x - 3.2f + k * 3.2f;
                    Patch(x, g.y, 3, 3.1f, Soot);
                    for (int r = 0; r < 14; r++) Cone(x - 1.1f + r % 5 * .5f + r % 3 * .08f, g.y - 1 + r / 5 * .9f, .03f, .22f, 0x3a3028, 0, 5, .2f * (r % 3 - 1));
                    if (k != 1) Smoke(x, g.y, 2, .2f);
                }
            });
            if (On(sc, "refugees")) At("gatecamp", g => { for (int k = 0; k < Math.Min(3, Up(Num(sc, "refugees") / 5)); k++) Handcart(g.x - 2.4f + k * 2.4f, g.y + 1.7f); });
            if (On(sc, "tourney") || Num(sc, "knights") > 0) At("tourney", g =>
            {
                // a long barrier riders pass on either side of, and the ring they ride at
                Trodden(g.x, g.y, 8, 2.4f);
                Fence(g.x - 3.6f, g.y + .1f, g.x + 3.6f, g.y + .1f);
                Post(g.x + 3.9f, g.y + 1.2f, 2, DarkWood, .06f); Box(g.x + 3.5f, g.y + 1.2f, .9f, .08f, .08f, DarkWood, 1.9f); Rod(g.x + 3.15f, g.y + 1.2f, 1.9f, g.x + 3.15f, g.y + 1.2f, 1.72f, .01f, 0xc8b488); Hoop(g.x + 3.15f, g.y + 1.2f, .15f, .025f, Gold, 1.57f);
                if (On(sc, "tourney")) for (int k = 0; k < 3; k++) Pavilion(g.x - 2.8f + k * 2.6f, g.y - 1.6f, k % 2 == 1 ? 0xf0e8d8 : House(k), k % 2 == 1 ? House(k) : 0xf0e8d8);
            });
            if (On(sc, "rebuild")) At("ruins", g =>
            {
                float x = g.x, y = g.y - .8f;
                foreach (float dx in new[] { -1.4f, 1.4f }) Box(x + dx, y, .2f, 1.3f, 1.4f, RawWood);
                Box(x, y - .6f, 2.8f, 1.1f, .2f, RawWood); Scaffold(x, y, 2.8f, 1.4f, 1.6f); Planks(x + 2.4f, y + .6f, 6);
            });
            if (Num(sc, "gang") > 0) At("gang", g =>
            {
                for (int k = 0; k < 12; k++) Rock(g.x - 2.8f + k * .5f, g.y - .9f + k % 2 * .25f, .2f + k % 3 * .08f, 0x9a948a, .12f);
                for (int k = 0; k < 12; k++) Hoop(g.x - 2.8f + k * .42f, g.y + .45f, .1f, .022f, Iron, .03f, true, 6);
                if (night) Fire(g.x + 2.8f, g.y - .9f, 1, true);
            });
        }

        /// <summary>A pot over a fire, on three legs.</summary>
        void Pot(float x, float y)
        {
            for (int k = 0; k < 3; k++) Rod(x + Mathf.Cos(k * 2.1f) * .5f, y + Mathf.Sin(k * 2.1f) * .5f, 0, x, y, 1.05f, .025f, DarkWood);
            Rod(x, y, 1, x, y, .68f, .01f, Iron);
            s.On("iron", "#6a6a70").At(P(x, y, .42f), Turn(0, 0, 0)).Turned(0, 0, 0, 12, .02f, 0, .16f * T, .05f * T, .19f * T, .14f * T, .15f * T, .25f * T, .17f * T, .28f * T, .14f * T, .27f * T, 0, .22f * T);
        }
        /// <summary>A rail with long shafts leant on it.</summary>
        void Racks(float x, float y)
        {
            foreach (float dx in new[] { -.6f, .6f }) Post(x + dx, y, 1, DarkWood, .04f);
            Rod(x - .7f, y, .95f, x + .7f, y, .95f, .03f, Wood);
            for (int k = 0; k < 6; k++) Rod(x - .5f + k * .2f, y + .3f, 0, x - .48f + k * .2f, y - .05f, 1.6f, .018f, PaleWood);
        }

        /// <summary>The siege camp (W1): tents, a stone-thrower, the mouths of the mines, the breach, the empty granary.</summary>
        void Siege(JToken si)
        {
            At("siege", g =>
            {
                for (int k = 0; k < 6; k++) Tent(g.x + 1 + k % 3 * 1.9f, g.y - 2.2f + k / 3 * 3.6f, k == 1 ? 0x8a2a2a : k % 2 == 0 ? 0xc0b08a : 0xa89a78);
                Fire(g.x + 1.9f, g.y - .2f, 1.2f); Pot(g.x + 1.9f, g.y - .2f);
                if (night) Fire(g.x + 4.5f, g.y - .2f, 1, true);
                Racks(g.x + 3.4f, g.y - .1f);
                float x = g.x - 2.6f, y = g.y + 1.4f;
                Level(x, y, () =>
                {
                    foreach (float dy in new[] { -.5f, .5f }) { foreach (int e in new[] { -1, 1 }) Rod(x + e * .8f, y + dy, .1f, x, y + dy, 1.95f, .07f, DarkWood); Box(x, y + dy, 2.2f, .14f, .14f, Wood); Rod(x - .42f, y + dy, 1, x + .42f, y + dy, 1, .045f, Wood); }
                    foreach (float dx in new[] { -1, 0, 1 }) Box(x + dx, y, .14f, .12f, 1.2f, Wood, .02f);
                    Rod(x, y - .6f, 1.95f, x, y + .6f, 1.95f, .06f, Iron);
                    // the long arm and the weight
                    Rod(x + .75f, y, 1.25f, x - 1.9f, y, 3.7f, .075f, PaleWood); Box(x + .8f, y, .6f, .55f, .62f, Wood, .62f); Box(x + .8f, y, .64f, .08f, .66f, Iron, .8f);
                    Rope(x - 1.9f, y, 3.7f, x - 1.2f, y + .1f, 1.6f, .15f, .014f, 0xc8b488);
                });
                for (int k = 0; k < 7; k++) Rock(x - .9f + k % 4 * .35f, y + 1.2f + k / 4 * .3f, .2f, 0xa8a298, .14f);
                Round(x, y, .9f);
                for (int k = 0; k < Math.Min(4, Up(Num(si, "mines") * 4)); k++) { Patch(g.x - 4.6f, g.y - 2.8f + k * 1.3f, 1, .95f, Dark, .015f); Heap(g.x - 3.9f, g.y - 2.8f + k * 1.3f, .42f, .3f, .4f, Earth); }
            });
            var ring = Here.stage.ring.Where(r => r.side == "e").OrderByDescending(r => Mathf.Abs(r.y1 - r.y0)).FirstOrDefault();
            if (On(si, "breach") && ring != null)
            {
                float x = ring.x0 - land.ox + .5f, y = (ring.y0 + ring.y1) / 2f - land.oy + .5f;
                Begin(x, y);
                for (int k = 0; k < 18; k++) Rock(x - .8f + k * 37 % 20 * .12f, y - 1.3f + k * 53 % 20 * .13f, .24f + k % 3 * .1f, 0x9a948a, .12f + (k % 4 == 0 ? .25f : 0));
                End("breach");
            }
            if (On(si, "starving")) At("granary", g => Level(g.x, g.y, () =>
            {
                float x = g.x, y = g.y - .3f;
                for (int k = 0; k < 6; k++) Cyl(x + Mathf.Cos(k * 1.05f) * .7f, y + Mathf.Sin(k * 1.05f) * .7f, .12f, .25f, DarkStone, 0, .09f, 8);
                Cyl(x, y, .95f, 1.2f, PaleWood, .22f, .98f, 14); Cone(x, y, 1.25f, .85f, Thatch, 1.4f, 14);
                Box(x, y + .93f, .55f, .8f, .08f, Dark, .27f); Box(x + .5f, y + 1.13f, .5f, .8f, .05f, Wood, .27f, -.9f);
                Round(x, y, 1);
            }));
        }

        // ---- the marks events leave ----

        void Marked(Mark k)
        {
            float x = (float)k.x - land.ox, y = (float)k.y - land.oy, w = (float)k.w, h = (float)k.h, mx = x + w / 2, my = y + h / 2;
            Begin(mx, my);
            switch (k.kind)
            {
                case "burned": case "ruin":
                    // soot, charred stumps of the walls, fallen beams
                    Patch(mx, my, w, h, k.kind == "ruin" ? 0x241c16 : 0x1e1814);
                    for (int i = 0; i < w * 2 + h * 2; i++)
                    {
                        float q = i < w ? i + .5f : i < w * 2 ? i - w + .5f : 0, r = i < w ? h - .3f : i < w * 2 ? .3f : 0;
                        if (i >= w * 2) { int j = i - (int)(w * 2); q = j < h ? .3f : w - .3f; r = (j < h ? j : j - h) + .5f; }
                        if (Land.Hash(i, (int)k.x) < .25f) continue;
                        Box(x + q, y + r, .17f, .35f + .9f * Land.Hash((int)k.y, i), .17f, 0x2a201a, 0, i, .1f * (i % 3 - 1), .08f * (i % 2));
                    }
                    for (int i = 0; i < 4; i++) Rod(x + w * (.2f + .2f * i), y + h * .2f, .08f, x + w * (.35f + .12f * i), y + h * .85f, .25f + i % 2 * .5f, .06f, 0x221a15);
                    for (int i = 0; i < 9; i++) Rock(x + w * Land.Hash(i, 3), y + h * Land.Hash(3, i), .15f, k.kind == "ruin" ? 0x7a746a : 0x3a342e, .05f);
                    if (k.kind == "burned") Smoke(mx, my, 1, .2f);
                    break;
                case "burning":
                {
                    // flames through the roof and at the windows, smoke rolling off it, the street lit up
                    Patch(mx, my + .4f, w + .8f, h + .8f, 0x2a1a10);
                    var hit = byId.Values.FirstOrDefault(b => Math.Abs(b.x + b.w / 2 - k.x - k.w / 2) < 1 && Math.Abs(b.y + b.h / 2 - k.y - k.h / 2) < 1);
                    int n = Math.Min(22, 8 + (int)w * 2);
                    for (int i = 0; i < n; i++)
                    {
                        float fx = .08f + .84f * (i * .618f % 1), fy = .06f + .88f * (i * .755f % 1), size = 2 + i * 37 % 7 / 4f;
                        bool roof = hit != null && Over(hit.id, fx, fy, out _);
                        Vector3 p = o + P(x + w * fx, y + h * fy, 2.4f);
                        if (roof) { Over(hit.id, fx, fy, out p); p.y -= .35f; }
                        fires.Add(new Vector4(p.x, p.y, p.z, size));
                        if (i % 3 == 0) smokes.Add(new Vector4(p.x, p.y + size * .6f, p.z, 2.4f));
                    }
                    // and out at the doors and windows of the front
                    for (int i = 0; i < Math.Max(2, (int)w / 2); i++) Burn(x + 1 + i * 2, y + h + .15f, .75f, 1.1f, false);
                    lamps.Add(new[] { MX(mx), o.y + 2.5f, MZ(y + h + 1) });
                    break;
                }
                case "scaffold": Scaffold(mx, my, w, h, 2.4f); Planks(x + w + 1, y + h + .8f); break;
                case "grave":
                {
                    bool tomb = k.label != null && k.label.StartsWith("the tomb of", StringComparison.Ordinal), old = k.label != null && k.label.StartsWith("an old grave", StringComparison.Ordinal);
                    Heap(x + .5f, y + .68f, .24f, old ? .05f : .11f, .42f, old ? 0x5a6a3a : 0x5a4632);
                    if (tomb) { Box(x + .5f, y + .5f, .62f, .4f, .95f, Stone); Box(x + .5f, y + .5f, .7f, .08f, 1.03f, PaleStone, .4f); }
                    else { Box(x + .5f, y + .2f, .38f, .45f, .11f, old ? DarkStone : Stone, -.06f, .06f * (x % 3 - 1), old ? .12f : 0); Cyl(x + .5f, y + .2f, .19f, .11f, old ? DarkStone : Stone, .335f, -1, 12, Mathf.PI / 2 + (old ? .12f : 0)); }
                    if (k.colour != null) for (int i = 0; i < 6; i++) Ball(x + .32f + i % 3 * .17f, y + .62f + i / 3 * .16f, .05f, i % 3 == 0 ? 0xc8506a : i % 3 == 1 ? 0xf0e8e0 : 0xe8c860, tomb ? .52f : .13f);
                    break;
                }
                case "war_grave":
                    Heap(mx, y + .55f, w / 2 - .1f, .22f, .42f, 0x5a4632);
                    for (int i = 0; i < w * 2; i++) { float a = x + (i + .5f) / 2; Box(a, y + .3f, .05f, .55f, .05f, PaleWood, 0, 0, 0, .05f * (i % 3 - 1)); Box(a, y + .3f, .22f, .05f, .04f, PaleWood, .38f); }
                    break;
                case "stall_empty": Frame(mx, y + .6f, w - .3f, .7f, 1.5f); Box(mx, y + .6f, w - .2f, .06f, .5f, Wood, .55f); break;
                case "banner": Flag(x + .5f, y + .5f, Colour(k.colour, 0xb5763f), 2.4f, 1.4f); break;
                case "notice": Notice(x + .5f, y + .5f); break;
                case "sabotaged": Patch(mx, my, w, h, 0x2a201a); for (int i = 0; i < 5; i++) Box(x + w * Land.Hash(i, 9), y + h * Land.Hash(9, i), .5f, .05f, .12f, Wood, .02f, i * 1.3f); break;
                case "gibbet": Post(x + .3f, y + .5f, 2.6f, DarkWood, .07f); Box(x + .7f, y + .5f, .95f, .1f, .1f, DarkWood, 2.5f); Rod(x + .3f, y + .5f, 2.1f, x + .72f, y + .5f, 2.52f, .04f, DarkWood); Rod(x + 1, y + .5f, 2.5f, x + 1, y + .5f, 2, .014f, 0xc8aa7a); break;
                case "boarded":
                    foreach (var (r, up) in new[] { (.35f, .7f), (-.3f, .65f), (.05f, 1.05f) }) Box(mx, y + h + .03f, Mathf.Min(1.5f, w), .15f, .05f, Wood, up, 0, 0, r);
                    Box(mx + .3f, y + h + .08f, .3f, .38f, .02f, Paper, .8f);
                    break;
                case "memorial":
                    Box(mx, my, .9f, .16f, .6f, DarkStone); Box(mx, my, .5f, 1, .22f, PaleStone, .14f); Cyl(mx, my, .25f, .22f, PaleStone, 1.03f, -1, 14, Mathf.PI / 2);
                    for (int i = 0; i < 7; i++) Ball(mx - .36f + i * .12f, my + .28f + i % 2 * .08f, .055f, new[] { 0xc8506a, 0xe8c860, 0xe8e0d8 }[i % 3], .2f);
                    Round(mx, my, .4f);
                    break;
                case "guards":
                    // a watch post: a striped barrier, a fire in a basket, shafts stood ready
                    foreach (float dx in new[] { -.55f, .55f }) Post(mx + dx, my, .95f, DarkWood, .05f);
                    for (int i = 0; i < 6; i++) Box(mx - .6f + i * .24f, my, .24f, .11f, .08f, i % 2 == 1 ? Linen : 0x9a2a2a, .72f);
                    Brazier(mx - 1, my + .2f); Racks(mx + 1.5f, my);
                    break;
                default: Patch(mx, my, w, h, 0xa89878); break;
            }
            End(k.kind);
        }
        static int Colour(string hex, int or) => ColorUtility.TryParseHtmlString(hex ?? "", out var c) ? (int)(c.r * 255) << 16 | (int)(c.g * 255) << 8 | (int)(c.b * 255) : or;
    }
}
