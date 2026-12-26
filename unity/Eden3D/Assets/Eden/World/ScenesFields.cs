// The scenes of the land and of the household: herds, fields, mines and plantings (husbandry), what homes are short of and how they wear (needs), births,
// deaths and old age (lifecourse), quarrels and circles (mind), land and debt (estates), tables before the inns (table), and the ring round a place (defences).
using System;
using System.Collections.Generic;
using System.Linq;
using Newtonsoft.Json.Linq;
using GardenOfEden.Net;
using UnityEngine;

namespace GardenOfEden.World
{
    public partial class Scenes
    {
        // ---- a whole life ----

        void Lifecourse()
        {
            var l = L["lifecourse"];
            if (l == null) return;
            foreach (var id in Each(l, "wreaths")) Door((int)id, () =>
            {
                for (int k = 0; k < 16; k++) { float a = k * .393f; Heap(Mathf.Cos(a) * .15f, .1f, .055f, .04f, .035f, k % 3 == 0 ? 0x2e4a2e : 0x1e3020, 1.12f + Mathf.Sin(a) * .15f); }
                foreach (float r in new[] { .25f, -.25f }) Box(r * .2f, .11f, .06f, .26f, .01f, 0x111114, .76f, 0, 0, r);
            });
            foreach (var id in Each(l, "newborn")) Door((int)id, () => { foreach (float r in new[] { .35f, -.35f }) Box(.3f + r * .15f, .1f, .06f, .32f, .01f, 0xf6f2ea, .88f, 0, 0, r); foreach (int e in new[] { -1, 1 }) Heap(.3f + e * .07f, .1f, .07f, .045f, .025f, 0xf6f2ea, 1.2f); Ball(.3f, .11f, .03f, 0xf6f2ea, 1.2f); });
            foreach (var id in Each(l, "benches")) Door((int)id, () => Bench(1.15f, .5f, 1));
            if (On(l, "almshouse")) Door(new[] { "temple" }, () => { Hearthpot(-1.6f, 1.3f); Bench(-1.6f, 2.1f, 1.2f); });
            if (On(l, "council")) At("council", g => { Tree(g.x, g.y, 4.6f, "oak_a"); RoundBench(g.x, g.y, .72f); });
        }
        void RoundBench(float x, float y, float r)
        {
            for (int k = 0; k < 8; k++) { float a = k * .785f + .39f; Box(x + Mathf.Cos(a) * r, y + Mathf.Sin(a) * r, .6f, .05f, .28f, PaleWood, .28f, -a - 1.571f); Box(x + Mathf.Cos(a + .39f) * r, y + Mathf.Sin(a + .39f) * r, .07f, .28f, .22f, DarkWood, 0, -a - 1.96f); }
        }
        /// <summary>A small cooking fire with its pot, by a door.</summary>
        void Hearthpot(float x, float y, bool lit = true) { Fire(x, y, .7f, lit); Pot(x, y); }

        // ---- inner life ----

        void Mind()
        {
            var m = L["mind"];
            if (m == null) return;
            foreach (string kind in Each(m, "circles").Select(c => Str(c, "kind")).Distinct().ToList())
            {
                if (kind == "regulars") At("regulars", g => { Barrel(g.x, g.y); Cyl(g.x, g.y, .4f, .05f, PaleWood, .52f, -1, 16); foreach (var (dx, dy) in new[] { (-.15f, -.1f), (.18f, .05f), (0f, .2f) }) Mug(g.x + dx, g.y + dy, .57f, 0xf0e8d0); });
                else if (kind == "bench") At("bench", g => Bench(g.x, g.y + .1f, 2.6f, .35f));
                else if (kind != "well") At("speech", g => { Barrel(g.x - .2f, g.y); Barrel(g.x + .27f, g.y); Barrel(g.x + .03f, g.y, .52f); });
            }
            var homes = Each(m, "quarrel.homes").ToList();
            // the fence they quarrel over, by the first one's door, a rail torn off it
            if (homes.Count == 2) Door((int)homes[0], () => { foreach (float y in new[] { .5f, 1.15f, 1.8f }) Post(2, y, .8f, DarkWood, .045f); Rod(2, .4f, .3f, 2, 1.9f, .3f, .03f, Wood); Rod(2, .4f, .62f, 2, 1.15f, .62f, .03f, Wood); Rod(2.1f, 1.3f, .04f, 2.75f, 1.75f, .04f, .03f, Wood); });
            foreach (var id in Each(m, "shut")) Door((int)id, () => { for (int k = 0; k < 4; k++) Box(-.26f + k * .175f, .1f, .165f, 1.25f, .03f, k % 2 == 0 ? DarkWood : Wood, .05f); foreach (float up in new[] { .35f, .95f }) Box(0, .13f, .8f, .1f, .035f, Wood, up); });
            if (On(m, "oath")) Door(Str(m, "oath") == "hall" ? new[] { "hall", "temple" } : new[] { "temple", "hall" }, () => Flag(1.4f, .9f, 0xf6f2ea, 2.6f, 1.3f));
        }
        void Mug(float x, float y, float up, int drink) { Cyl(x, y, .055f, .12f, 0xb08050, up, .05f, 9); Cyl(x, y, .045f, .012f, drink, up + .115f, -1, 9); Rod(x + .055f, y, up + .03f, x + .095f, y, up + .06f, .009f, 0x8a6038); Rod(x + .095f, y, up + .06f, x + .055f, y, up + .1f, .009f, 0x8a6038); }

        // ---- land, money and class ----

        void Estates()
        {
            var e = L["estates"];
            if (e == null) return;
            foreach (var id in Each(e, "bailiff")) Door((int)id, () =>
            {
                Chest(1.3f, 1, 0); Table(1.7f, 1.7f, .8f, .45f); Roll(.95f, 1.6f, .14f, .7f, 0xb8a888, .14f, .4f);
                Bench(2.2f, 1.1f, .6f); s.Paint("#9a6a48").At(P(1.6f, 1.7f, .56f), Turn(0, 0, 0)).Turned(0, 0, 0, 9, .05f * T, 0, .08f * T, .06f * T, .035f * T, .15f * T, .045f * T, .19f * T);
            });
            int evicted = Each(e, "evicted").Count();
            if (evicted > 0) At("convoy", g => { for (int k = 0; k < Math.Min(3, evicted); k++) Handcart(g.x - 2.5f + k * 3, g.y); });
            float enclosed = Num(e, "enclosed");
            if (enclosed > 0) At("enclosed", g => { float len = Mathf.Min(g.w - .6f, 4 + enclosed * 2); for (float k = 0; k < len; k += .5f) Heap(g.x - len / 2 + k + .25f, g.y - .7f, .36f, .42f, .32f, k % 1 == 0 ? 0x3a6a2e : 0x457a36, .36f, k); for (float k = 0; k < len; k += .7f) Round(g.x - len / 2 + k, g.y - .7f, .35f); Fence(g.x - len / 2, g.y + .4f, g.x + len / 2, g.y + .4f); });
            if (On(e, "counting")) At("counting", g =>
            {
                bool fallen = On(e, "counting.fallen"); int gold = fallen ? 0x3a3a3a : Gold; float x = g.x, y = g.y - .2f;
                Table(x, y, 1.3f, .6f); Box(x, y, 1.2f, .012f, .5f, 0x2a5a3a, .56f);
                Cyl(x, y, .09f, .03f, gold, .57f); Cyl(x, y, .022f, .6f, gold, .58f, .016f, 7); Box(x, y, .62f, .025f, .025f, gold, 1.15f);
                foreach (int k in new[] { -1, 1 }) { foreach (int q in new[] { -1, 1 }) Rod(x + k * .3f, y, 1.15f, x + k * .3f + q * .09f, y, .85f, .005f, gold); Cyl(x + k * .3f, y, .06f, .035f, gold, .82f, .11f, 10); }
                if (!fallen) for (int k = 0; k < 4; k++) for (int i = 0; i <= k; i++) Cyl(x - .5f + k * .11f, y + .15f, .04f, .016f, Gold, .575f + i * .018f, -1, 10);
                Box(x + .42f, y + .1f, .24f, .05f, .3f, 0x5a2a2a, .57f, .15f);
            });
            int snares = (int)Num(e, "snares");
            if (snares > 0) At("snares", g => { for (int k = 0; k < Math.Min(6, snares); k++) { float x = g.x - 1.2f + k % 3 * 1.2f, y = g.y - .6f + k / 3 * 1.2f; Rod(x, y, 0, x + .05f, y, .4f, .025f, DarkWood); Rod(x + .05f, y, .38f, x + .18f, y, .3f, .008f, 0x9a8a62); Hoop(x + .18f, y, .13f, .008f, 0x9a8a62, .18f); } });
            if (On(e, "hunt")) { var dogs = Each(L, "mounts.hunt").Select(m => Str(m, "id")).ToList(); At("hunt", g => { foreach (var (dx, dy, k) in new[] { (-1f, 1.1f, 0), (.4f, 1.3f, 1), (1.4f, .9f, 2) }) Animal(k < dogs.Count ? dogs[k] : "hound" + k, g.x + dx, g.y + dy, "dog", k * 70, 1, .8f, k == 1 ? "sit" : null); }); }
            foreach (var id in Each(e, "signs")) Door((int)id, () => { Box(0, .1f, .9f, .3f, .04f, 0x6a4a22, 1.62f); Box(0, .125f, .8f, .22f, .02f, 0xc89a3a, 1.66f); });
            if (On(e, "funeral")) At("funeral", g => Level(g.x, g.y, () => { foreach (float dx in new[] { -.45f, .45f }) { Box(g.x + dx, g.y, .07f, .06f, .55f, DarkWood, .42f); foreach (float l in new[] { -.25f, .25f }) Box(g.x + dx, g.y, .06f, .46f, .06f, DarkWood, -.01f, 0, l); } Box(g.x, g.y, 1.45f, .3f, .46f, 0x4a3424, .48f); Box(g.x, g.y, 1.5f, .05f, .52f, 0x5a4030, .77f); Box(g.x, g.y, .6f, .012f, .56f, 0x5a1a3a, .82f); foreach (int k in new[] { -1, 1 }) Hanging(g.x, g.y + k * .275f, .6f, .3f, 0x5a1a3a, .83f); for (int k = 0; k < 4; k++) Ball(g.x + .38f + k * .07f, g.y + .04f * (k % 2), .045f, k % 2 == 0 ? 0xf0e8e0 : 0xc8506a, .85f); Round(g.x, g.y, .6f); }));
            if (On(e, "charter")) Door(new[] { "market", "hall" }, () => { Box(.85f, .06f, .5f, .6f, .05f, 0xb02020, 1.35f); foreach (float up in new[] { 1.33f, 1.93f }) Box(.85f, .08f, .56f, .05f, .06f, Gold, up); foreach (int k in new[] { -1, 0, 1 }) Heap(.85f, .1f, .13f, .035f, .02f, Gold, 1.65f + k * .14f); });
            if (On(e, "revolt")) At("muster", g =>
            {
                Box(g.x - 1.8f, g.y - 1, .7f, .3f, .42f, Wood, .1f, .3f, 0, 1.1f); Box(g.x - 1.45f, g.y - .8f, .7f, .05f, .42f, Wood, .05f, .8f);
                for (int k = 0; k < 10; k++) Box(g.x - 1.3f + k * 37 % 10 * .15f, g.y - .9f + k % 4 * .17f, .2f, .008f, .15f, Paper, .012f, k); for (int k = 0; k < 12; k++) Cyl(g.x - 1.5f + k * 29 % 12 * .08f, g.y - .75f + k * 17 % 9 * .06f, .03f, .012f, Gold, .012f, -1, 8);
                Flag(g.x + 2, g.y - 1, 0x7a6a4a, 2.8f, 1.6f);
            });
        }
        void Chest(float x, float y, float up) { Box(x, y, .62f, .26f, .38f, Wood, up); Cyl(x, y, .19f, .6f, Wood, up + .26f - .3f, -1, 14, 0, Mathf.PI / 2); foreach (float dx in new[] { -.2f, .2f }) { Box(x + dx, y, .05f, .27f, .4f, Iron, up); Cyl(x + dx, y, .197f, .05f, Iron, up + .235f, -1, 14, 0, Mathf.PI / 2); } Box(x, y + .2f, .08f, .1f, .03f, Gold, up + .2f); }

        // ---- where people eat and drink ----

        void Tables()
        {
            float love = Num(L, "table.love");
            foreach (var b in Here.plan.Where(b => b.kind == "inn").ToList()) if (!On(L, "built.inn.shut")) Front(b.id, "inn", love);
            foreach (var h in Each(L, "table.houses")) { int id = (int)Num(h, "lot"); if (On(h, "shut")) Door(id, () => Boards(.75f, .18f, -.18f)); else Front(id, Str(h, "kind"), love); }
        }

        static int Sign(string kind) => kind == "inn" ? 0x8a2a2a : kind == "alehouse" ? 0x3a6a34 : kind == "cookshop" ? 0xc07a2a : kind == "tavern" ? 0x5a2a5a : 0x24486a;
        void Front(int id, string kind, float love)
        {
            if (!byId.TryGetValue(id, out var b) || !doorOf.TryGetValue(id, out var hinge)) return;
            // how far the wall runs to either side of the door
            var turn = Quaternion.Euler(0, hinge.yaw + 180, 0);
            var mid = Quaternion.Inverse(turn) * new Vector3(((float)(b.x + b.w / 2) - land.ox) * T - hinge.x, 0, -((float)(b.y + b.h / 2) - land.oy) * T - hinge.z) / T;
            float half = (float)(Mathf.Abs((turn * Vector3.right).x) > .7f ? b.w : b.h) / 2, more = mid.x + half, less = half - mid.x, room = Mathf.Max(more, less);
            int side = more >= less ? 1 : -1;
            Door(id, () =>
            {
                // the sign: a board on a bracket out from the wall, where it is seen up and down the street
                float x = -side * .85f;
                Rod(x, 0, 1.98f, x, .8f, 1.98f, .025f, Iron); Rod(x, 0, 1.68f, x, .35f, 1.97f, .018f, Iron); foreach (float y in new[] { .32f, .72f }) Rod(x, y, 1.97f, x, y, 1.88f, .008f, Iron);
                Box(x, .52f, .05f, .48f, .52f, PaleWood, 1.4f); Box(x, .52f, .065f, .38f, .42f, Sign(kind), 1.45f);
                foreach (int e in new[] { -1, 1 }) Device(x + e * .04f, .52f, 1.64f, kind);
                if (night) { Rod(x, .8f, 1.98f, x, .8f, 1.86f, .008f, Iron); Shine(x, .8f, .06f, 0xffd890, 1.8f); foreach (float up in new[] { 1.72f, 1.88f }) Cyl(x, .8f, .07f, .02f, Iron, up); Lamp(x, 1.1f, 1.7f); }
                if (kind == "alehouse")
                {
                    // the ale-stake: a pole out over the street with a bush on it, the old sign that there is ale
                    Rod(-side * 1.5f, 0, 1.75f, -side * 1.5f, 1.1f, 2.15f, .035f, DarkWood); foreach (var (dx, dy, u) in new[] { (0f, 0f, 0f), (.14f, .05f, .1f), (-.12f, .08f, .06f), (0f, -.12f, .14f) }) Ball(-side * 1.5f + dx, 1.1f + dy, .19f, u > .08f ? 0x55803a : 0x3f6a2c, 2.1f + u);
                    Barrel(-side * 1.45f, .4f);
                }
                else if (kind == "cookshop") { Hearthpot(-side * 1.7f, 1.3f, !night); }
                else if (kind == "tavern")
                {
                    foreach (var (k, up) in new[] { (0f, 0f), (.52f, 0f), (.26f, .52f) }) Barrel(-side * (1.3f + k), .35f, up);
                    for (int k = 0; k < 14; k++) Ball(side * (.55f + k % 7 * .035f), .1f + k % 3 * .03f, .04f, 0x6a2a6a, 1.75f - k / 3 * .06f); for (int k = 0; k < 6; k++) Heap(side * (.3f + k * .13f), .07f, .1f, .07f, .03f, 0x4f7a34, 1.88f + .04f * (k % 2));
                }
                else if (kind == "inn") Trough(-side * 1.9f, .7f);
                // the tables along the wall
                int n = Mathf.Clamp((int)Mathf.Min(1 + love + (kind == "eating_house" ? 1 : 0), Mathf.Floor((room - .6f) / 1.75f)), 1, 4);
                for (int k = 0; k < n; k++)
                {
                    float a = side * (1.75f + k * 1.8f), y = 1.05f;
                    Table(a, y, 1.35f, .55f); Bench(a, y - .5f, 1.25f, .24f); Bench(a, y + .5f, 1.25f, .24f);
                    if (kind == "eating_house") { Box(a, y, 1.4f, .012f, .6f, 0xe8e2d4, .56f); foreach (int e in new[] { -1, 1 }) Hanging(a, y + e * .3f, 1.38f, .14f, 0xe8e2d4, .57f); }
                    foreach (var (e, d) in new[] { (-.42f, -.12f), (.05f, .12f), (.42f, -.1f) })
                        if (kind == "alehouse" || kind == "tavern") Mug(a + e, y + d, .57f, kind == "tavern" ? 0x7a2030 : 0xf0e8d0);
                        else { Cyl(a + e, y + d, .08f, .035f, 0x9a7650, .572f, .12f, 11); Heap(a + e, y + d, .08f, .05f, .07f, e == .05f ? 0x9a3a2a : 0xc89a50, .615f); Mug(a + e + .16f, y - d * .8f, .572f, 0xf0e8d0); }
                    if (night && k == 0) { Candle(a, y - .02f, .57f); Lamp(a, y + .3f, 1.1f); }
                }
            });
        }
        void Lamp(float x, float y, float up) { var p = o + P(x, y, up); lamps.Add(new[] { p.x, p.y, p.z }); }
        /// <summary>What is painted on the sign: a jug, a pie, grapes, a plate, a crown.</summary>
        void Device(float x, float y, float up, string kind)
        {
            if (kind == "tavern") { for (int k = 0; k < 6; k++) Ball(x, y + (k < 3 ? (k - 1) * .06f : k < 5 ? (k - 3.5f) * .06f : 0), .035f, 0xb070b0, up + .05f - (k < 3 ? 0 : k < 5 ? .055f : .11f)); return; }
            if (kind == "cookshop") { Heap(x, y, .02f, .06f, .13f, 0xf0d8a0, up); return; }
            if (kind == "inn") { Box(x, y, .02f, .07f, .24f, Gold, up - .08f); for (int k = -1; k < 2; k++) Cone(x, y + k * .09f, .04f, .12f, Gold, up - .02f, 4); return; }
            if (kind == "eating_house") { Cyl(x, y, .12f, .015f, 0xe8e2d4, up - .007f, -1, 14, 0, Mathf.PI / 2); return; }
            Box(x, y, .02f, .19f, .14f, Gold, up - .1f); Box(x, y + .1f, .02f, .11f, .05f, Gold, up - .06f);
        }

        // ---- land and animals ----

        void Husbandry()
        {
            var h = L["husbandry"];
            if (h == null) return;
            var all = Each(h, "beasts").ToList();
            List<JToken> Of(string kind) => all.Where(b => Str(b, "kind") == kind && !On(b, "dead")).ToList();
            float Size(JToken b) => On(b, "young") ? .68f : 1;
            var dead = all.Where(b => On(b, "dead")).ToList();
            string pest = Str(h, "pest.kind");
            At("herd", g =>
            {
                var cows = Of("cow");
                for (int k = 0; k < Math.Min(8, cows.Count); k++) Animal(Str(cows[k], "id"), g.x - 2.8f + k % 4 * 1.8f + (k > 3 ? .6f : 0), g.y - 1.4f + k / 4 * 1.6f, "cow", k * 77, Size(cows[k]), 1.6f, "graze");
                // the dead lie by the pit until they are burned: lit at dusk, ashes by day
                for (int k = 0; k < Math.Min(6, dead.Count); k++) Animal(Str(dead[k], "id"), g.x - 2.8f + k * 1.6f, g.y + 2, "cow", k * 50, Size(dead[k]), 0, null, true);
                if (pest == "murrain" && Num(h, "pest.dead") > 0) { bool lit = On(h, "pest.burning") && night; Fire(g.x + 3.2f, g.y + 1.8f, 1.8f, lit); if (lit) Smoke(g.x + 3.2f, g.y + 1.8f, 4, 1.3f); }
            });
            if (pest == "rats") At("goods", g => { for (int k = 0; k < 5; k++) Animal("rats" + k, g.x - 1.3f + k * 37 % 10 * .28f, g.y + .3f + k * 23 % 7 * .2f, "rat", k * 75, 1, 1.2f); });
            if (On(h, "flooded") || pest == "blight" || pest == "locusts") At("crop", g =>
            {
                int bad = pest == "locusts" ? 0x9a9048 : pest == "blight" ? 0x5a4a2a : 0x8a9a4a;
                Field(g.x, g.y, 6.6f, 3.6f, 5);
                for (int r = 0; r < 5; r++) for (int k = 0; k < 22; k++) if ((k * 7 + r * 3) % 5 != 0 || On(h, "flooded")) foreach (float l in new[] { -.25f, .2f }) Cone(g.x - 3.1f + k * .3f, g.y - 1.4f + r * .7f, .022f, .34f + .14f * Land.Hash(k, r), bad, 0, 3, l, l * .7f);
                if (On(h, "flooded")) { level = land.Height(MX(g.x), MZ(g.y)); Patch(g.x, g.y + .3f, 6.8f, 3, 0x5a7a92, .14f); level = null; }
                if (pest == "locusts") for (int k = 0; k < 40; k++) Heap(g.x - 3 + k * 37 % 40 * .15f, g.y - 1.5f + k * 53 % 20 * .15f, .05f, .018f, .02f, 0x7a7a2a, .25f + k % 5 * .22f, k);
            });
            var oxen = Of("ox");
            if (oxen.Count > 0) At("plough", g =>
            {
                Field(g.x, g.y, 7.6f, 2.4f, 4);
                for (int k = 0; k < Math.Min(2, oxen.Count); k++) { float x = g.x - 1.6f + k * 4; Animal(Str(oxen[k], "id"), x, g.y, "cow", 90, 1.12f); Plough(x - 1.9f, g.y); Rod(x - 1.2f, g.y, .42f, x - .5f, g.y, .5f, .02f, 0xc8b488); }
            });
            var horses = Of("horse");
            if (horses.Count > 0) At("paddock", g =>
            {
                const float x = 2.9f, y = 2.2f;
                Fence(g.x - x, g.y - y, g.x + x, g.y - y); Fence(g.x + x, g.y - y, g.x + x, g.y + y); Fence(g.x - x, g.y - y, g.x - x, g.y + y); Fence(g.x - x, g.y + y, g.x - .8f, g.y + y); Fence(g.x + .8f, g.y + y, g.x + x, g.y + y);
                Rod(g.x - .8f, g.y + y, .5f, g.x + .8f, g.y + y, .5f, .035f, PaleWood); Trough(g.x + 1.6f, g.y - 1.7f);
                for (int k = 0; k < Math.Min(6, horses.Count); k++) Animal(Str(horses[k], "id"), g.x - 1.6f + k % 3 * 1.5f, g.y - .6f + k / 3 * 1.4f, "horse", k * 83, Size(horses[k]), .6f, "graze");
            });
            foreach (string kind in new[] { "dog", "cat" }) foreach (var b in Of(kind))
            {
                int lot = (int)Num(b, "lot", -1);
                if (!doorOf.TryGetValue(lot, out var d)) continue;
                var q = Quaternion.Euler(0, d.yaw, 0) * new Vector3(kind == "dog" ? -1.2f : 1.1f, 0, kind == "dog" ? 1.6f : 1);
                Animal(Str(b, "id"), (d.x + q.x) / T, -(d.z + q.z) / T, kind, d.yaw + lot * 40 % 90 - 45, On(b, "young") ? .7f : 1, kind == "dog" ? night ? .1f : 1.1f : .3f, night ? "sleep" : "sit");
            }
            if (On(h, "stumps") || Num(h, "newFields") > 0) At("clearing", g =>
            {
                for (int k = 0; k < Math.Min(4, (int)Num(h, "newFields")); k++) Field(g.x - 1.6f + k % 2 * 3.4f, g.y + .6f + k / 2 * 1.9f, 3, 1.6f, 3);
                for (int k = 0; k < (On(h, "stumps") ? 9 : 4); k++) Stump(g.x - 3.2f + k * 37 % 10 * .7f, g.y - 1.9f + k * 17 % 4 * .5f);
                for (int k = 0; k < 5; k++) Pine(g.x - 3.4f + k * 1.7f, g.y - 3.3f, 2.4f + k % 2 * .4f);
                for (int k = 0; k < 6; k++) { Roll(g.x + 2.4f, g.y - 1.4f + (k < 3 ? k * .32f : k < 5 ? (k - 3) * .32f + .16f : .32f), .15f, 1.7f, Wood, k < 3 ? .15f : k < 5 ? .41f : .67f); }
            });
            float scrub = Num(h, "scrub");
            if (scrub > 0) At("scrub", g => { for (int k = 0; k < Up(scrub * 12); k++) { float x = g.x - 1.9f + k % 4 * 1.2f + .4f * Land.Hash(k, 6), y = g.y - 1.3f + k / 4 * 1.2f + .4f * Land.Hash(6, k); if (k % 2 == 1) Tree(x, y, 1.6f + scrub * 2, "birch_a"); else Set("bush", x, y, k * 70, .8f + .4f * Land.Hash(k, k)); } });
            if (On(h, "fallow") && !On(h, "fallow.forced")) At("fallow", g =>
            {
                var sheep = Of("sheep"); int strips = Mathf.Clamp(Mathf.RoundToInt(Num(h, "fallow.strips") / 3), 1, 4);
                for (int k = 0; k < strips; k++)
                {
                    float x = g.x - 3 + k * 2;
                    // turf ridges between the strips, and a few stones at their heads
                    Heap(x + 1, g.y, .14f, .1f, 2.3f, 0x6a5a38); Rock(x, g.y - 2.4f, .14f, 0x9a9488, .06f);
                    for (int j = 0; j < 3; j++) if (k * 3 + j < sheep.Count) { var b = sheep[k * 3 + j]; Animal(Str(b, "id"), x - .3f + j % 2 * .6f, g.y - 1.5f + j * 1.4f, "sheep", j * 120 + k * 50, Size(b), 1.1f, "graze"); }
                }
            });
            if (On(h, "snow") && !winter) foreach (string id in new[] { "scrub", "enclosed", "moot", "hay", "orchard2", "clearing", "gang" }) At(id, g => { for (int k = 0; k < 3; k++) Patch(g.x + .5f + (k - 1) * g.w * .22f, g.y - .4f + (k % 2) * g.h * .2f, g.w * (.4f - .08f * k), g.h * .35f, 0xf0f2f6, .035f + k * .004f); });
            int wary = (int)Num(h, "wary");
            if (wary > 0) At("traps", g =>
            {
                Hoop(g.x, g.y, .3f, .022f, 0x8a8a92, .05f, true, 14); for (int k = 0; k < 12; k++) Cone(g.x + Mathf.Cos(k * .524f) * .3f, g.y + Mathf.Sin(k * .524f) * .3f, .022f, .09f, 0x8a8a92, .06f, 4); Cyl(g.x, g.y, .09f, .015f, Iron, .05f); Rod(g.x + .3f, g.y, .04f, g.x + .8f, g.y + .2f, .02f, .014f, Iron); Post(g.x + .85f, g.y + .22f, .22f, DarkWood, .035f);
                for (int r = 0; r < Math.Min(2, wary); r++) for (int k = 0; k < 14; k++) { float a = k / 14f * Mathf.PI * 2, e = 1.3f + r * .7f + .07f * (k % 2); Heap(g.x + Mathf.Cos(a) * e, g.y + Mathf.Sin(a) * e, .06f, .008f, .045f, 0x3a3028, .006f, -a); }
            });
            if (On(h, "bold") && night) At("wolves", g => { for (int k = 0; k < 3; k++) foreach (float dx in new[] { 0, .09f }) Shine(g.x - 1 + k * .9f + dx, g.y - 1 + k % 2 * 1.4f, .02f, 0xffe060, .5f); });
            if (On(h, "mine")) At("mine", g => Mine(g, h["mine"]));
            if (On(h, "door"))
            {
                bool bear = Str(h, "door.kind") == "bear"; var ids = Each(L, "mounts.wolves").Select(m => Str(m, "id")).ToList();
                At("wolves", g => { if (winter || On(h, "snow")) Patch(g.x, g.y, 3.8f, 5.6f, 0xf0f2f6, .03f); for (int k = 0; k < Math.Min(6, (int)Num(h, "door.n")); k++) Animal(k < ids.Count ? ids[k] : "edge" + k, g.x - .8f + k % 2 * 1.5f, g.y - 1.8f + k * .8f, bear ? "bear" : "wolf", 180 + k * 40, 1, 1.5f); });
            }
            int sled = (int)Num(h, "crowds.sled");
            if (sled > 0) At("sled", g =>
            {
                s.Paint("#f0f2f6").At(P(g.x, g.y, -.1f), Turn(0, 0, 0)).Turned(0, 0, 0, 28, 3 * T, 0, 2.2f * T, .3f * T, 1.2f * T, .72f * T, .5f * T, .88f * T, 0, .9f * T);
                for (int k = 0; k < Math.Min(4, sled); k++) { float a = k * 1.7f, x = g.x + Mathf.Cos(a) * 2.8f, y = g.y + Mathf.Sin(a) * 2.8f; for (int i = -1; i < 2; i++) Box(x - Mathf.Sin(a) * i * .11f, y + Mathf.Cos(a) * i * .11f, .7f, .03f, .1f, Wood, .11f, -a); foreach (float e in new[] { -.13f, .13f }) Box(x - Mathf.Sin(a) * e, y + Mathf.Cos(a) * e, .8f, .06f, .035f, DarkWood, .04f, -a); }
            });
            if (On(h, "night") && night && Num(h, "night.danger") >= .3f) Door(new[] { "inn", "tavern" }, () => { Post(1.2f, .7f, 1.7f, DarkWood, .035f); Rod(1.2f, .7f, 1.68f, 1.2f, 1, 1.68f, .02f, DarkWood); Shine(1.2f, 1, .06f, 0xffd070, 1.5f); foreach (float up in new[] { 1.4f, 1.6f }) Box(1.2f, 1, .17f, .025f, .17f, Iron, up); Lamp(1.2f, 1.3f, 1.5f); });
            int n = 0;
            foreach (var p in Each(h, "plantings").Take(4)) { At("orchard" + n, g => Planting(g, p)); n++; }
        }

        /// <summary>Ploughed ground: dark earth in ridges.</summary>
        void Field(float x, float y, float w, float d, int rows) { Patch(x, y, w, d, 0x7a5a38, .015f); for (int r = 0; r < rows; r++) { float b = y - d / 2 + d * (r + .5f) / rows; for (float a = -w / 2 + .4f; a < w / 2 - .3f; a += 1) Heap(x + a + .15f, b, .62f, .06f, d / rows * .28f, r % 2 == 0 ? 0x5e4228 : 0x664a2e, .02f); } }

        void Planting(G g, JToken p)
        {
            string kind = Str(p, "kind"); float grown = Num(p, "grown");
            for (int j = 0; j < 8; j++)
            {
                float x = g.x - 1.5f + j % 4, y = g.y - .7f + j / 4 * 1.4f;
                if (On(p, "burned")) { Stump(x, y, true); continue; }
                if (kind == "orchard")
                {
                    float h = 1 + grown * 1.7f;
                    Tree(x, y, h, "oak_b"); if (grown < .5f) Rod(x + .1f, y, 0, x + .08f, y, .7f, .02f, PaleWood);
                    if (grown >= .8f) for (int k = 0; k < 7; k++) Ball(x + Mathf.Cos(k * .9f) * h * .2f, y + Mathf.Sin(k * .9f) * h * .2f, .045f, 0xc83a2a, h * (.5f + .05f * (k % 4)));
                }
                else if (kind == "vineyard")
                {
                    Post(x, y, .7f + grown * .5f, DarkWood, .03f); if (j % 4 < 3) foreach (float up in new[] { .4f, .7f }) Rod(x, y, up, x + 1, y, up, .008f, 0x8a7a5a);
                    for (int k = 0; k < 2 + (int)(grown * 5); k++) { float a = x + (k * .19f - .45f) * grown, up = .38f + .09f * (k % 4); Heap(a, y + .05f * (k % 2), .12f, .09f, .07f, k % 2 == 0 ? 0x4f7230 : 0x628a3c, up, k); if (grown >= .8f && k % 2 == 0) for (int i = 0; i < 5; i++) Ball(a + .02f * (i % 2), y + .1f, .024f, 0x5a2a5a, up - .02f - i * .024f); }
                    Rod(x, y, .02f, x + .05f, y + .03f, .45f, .025f, 0x5a4030);
                }
                else for (int k = 0; k < 2; k++) { Heap(x - .25f + k * .5f, y, .34f, .2f + grown * .32f, .27f, (j + k) % 2 == 0 ? 0x3a6228 : 0x457033, .15f + grown * .25f, j + k); if (k == 0) Round(x, y, .4f); }
            }
        }

        void Mine(G g, JToken m)
        {
            float x = g.x - .6f, y = g.y - 1.8f; string state = Str(m, "state");
            Level(g.x, y, () =>
            {
                for (int k = 0; k < 9; k++) { float a = k * .698f; Of(DarkStone); s.On("rock", "#7c766a", .5f).At(P(x + Mathf.Cos(a) * 1.3f, y - .7f + Mathf.Sin(a) * .7f, .5f), Turn(0, 0, 0)).Rock(0, 0, 0, (.95f + .3f * Land.Hash(k, 2)) * T, k * 7); }
                s.On("rock", "#7c766a", .5f).At(P(x, y - .7f, 1.2f), Turn(0, 0, 0)).Rock(0, 0, 0, 1.25f * T, 5);
                Box(x, y + .82f, 1.25f, 1.5f, .5f, 0x100c0a); foreach (float dx in new[] { -.68f, .68f }) Box(x + dx, y + 1.05f, .2f, 1.55f, .22f, DarkWood); Box(x, y + 1.05f, 1.75f, .2f, .26f, DarkWood, 1.53f); foreach (int e in new[] { -1, 1 }) Rod(x + e * .6f, y + 1.1f, 1.2f, x + e * .3f, y + 1.1f, 1.55f, .05f, DarkWood);
                if (state == "out") foreach (var (up, r) in new[] { (.25f, .12f), (.65f, -.1f), (1.05f, .15f) }) Box(x, y + 1.2f, 1.6f, .16f, .05f, Wood, up, 0, 0, r);
                else
                {
                    for (int k = 0; k < 6; k++) Box(x + .2f, y + 1.35f + k * .36f, .62f, .05f, .12f, Wood); foreach (float dx in new[] { 0, .4f }) Box(x + dx, y + 2.2f, .05f, .06f, 2.1f, Iron, .05f);
                    // the cart on its rails, full
                    Box(x + .2f, y + 2.2f, .62f, .36f, .8f, Wood, .24f); foreach (float up in new[] { .26f, .52f }) Box(x + .2f, y + 2.2f, .66f, .05f, .84f, Iron, up); foreach (float dx in new[] { 0, .4f }) foreach (float dy in new[] { -.25f, .25f }) Cyl(x + dx, y + 2.2f + dy, .11f, .04f, Iron, .18f, -1, 12, 0, Mathf.PI / 2);
                    for (int k = 0; k < 7; k++) Rock(x + .02f + k % 3 * .17f, y + 1.95f + k / 3 * .22f, .13f, k % 3 == 0 ? 0x8a6a4a : 0x6e6a62, .64f);
                }
            });
            if (state != "out") { Heap(g.x + 2.3f, y + 1.3f, 1.05f, .6f, .9f, 0x7a7064); for (int k = 0; k < 9; k++) Rock(g.x + 2.3f + Mathf.Cos(k * .7f) * (.7f + .3f * (k % 2)), y + 1.3f + Mathf.Sin(k * .7f) * .8f, .13f, 0x8a8074, .12f); }
            foreach (float dx in new[] { -1.4f, -.7f, .7f, 1.4f }) Round(x + dx, y - .3f, .9f); Round(g.x + 2.3f, y + 1.3f, .9f);
            if (On(m, "boom")) for (int k = 0; k < 5; k++) Tent(g.x - 2.8f + k % 3 * 2.3f, g.y + 1.4f + k / 3 * 2, new[] { 0xd0c0a0, 0xb0a080, 0xe0d0b0 }[k % 3], .75f);
            if (On(m, "badAir")) Smoke(x, y + 1.5f, 2, .8f);
        }

        // ---- everything needs something ----

        void Needs()
        {
            var n = L["needs"];
            if (n == null) return;
            foreach (var w in Each(n, "woodpiles"))
            {
                int size = Mathf.Clamp((int)Num(w, "size"), 0, 5);
                // split logs, their cut ends to the street, as high as the household's store
                if (size > 0) Door((int)Num(w, "lot"), () => { for (int r = 0; r < size * 2; r++) for (int k = 0; k < 7 - r % 2; k++) { float a = -1.45f + k * .13f + r % 2 * .065f, up = .065f + r * .115f; Cyl(a, .22f, .066f, .34f, Wood, up - .17f, -1, 7, Mathf.PI / 2); s.Paint(Hex((k + r) % 3 == 0 ? 0xc8a068 : 0xb89058)).At(P(a, .392f, up), Turn(0, -Mathf.PI / 2, 0)).Disc(0, .002f, 0, .06f * T, 7); } });
            }
            int hay = Math.Min(4, (int)Num(n, "hay"));
            if (hay > 0) At("hay", g => { for (int k = 0; k < hay; k++) { float x = g.x - 2.2f + k * 1.6f, y = g.y + k % 2 * .6f - .3f; s.On("thatch", "#ffeeb0").At(P(x, y, -.05f), Turn(k, 0, 0)).Turned(0, 0, 0, 14, .6f * T, 0, .74f * T, .45f * T, .78f * T, .85f * T, .5f * T, 1.25f * T, .06f * T, 1.62f * T, 0, 1.65f * T); Rod(x, y, 1.4f, x, y, 1.95f, .03f, DarkWood); Round(x, y, .7f); } });
            int broken = Each(n, "carts").Count(c => On(c, "broken"));
            if (broken > 0) At("wreck", g => { for (int k = 0; k < Math.Min(2, broken); k++) Cart(g.x, g.y + .3f + k * 1.7f, 0, "down"); });
            if (On(n, "tannery")) At("tanyard", g =>
            {
                for (int k = 0; k < Math.Min(4, (int)Num(n, "tannery.pits")); k++) { float x = g.x - 1.6f + k * 1.1f, y = g.y + .9f; foreach (int e in new[] { -1, 1 }) { Box(x + e * .45f, y, .1f, .14f, 1, Wood, -.03f); Box(x, y + e * .45f, .8f, .14f, .1f, Wood, -.03f); } Box(x, y, .82f, .02f, .82f, 0x3a2a18, .06f); Round(x, y, .5f); }
                for (int k = 0; k < Math.Min(4, (int)Num(n, "tannery.frames")); k++)
                {
                    float x = g.x - 1.6f + k * 1.1f, y = g.y - 1.2f;
                    foreach (float dx in new[] { -.42f, .42f }) Post(x + dx, y, 1.3f, Wood, .03f); foreach (float up in new[] { .15f, 1.2f }) Rod(x - .46f, y, up, x + .46f, y, up, .028f, Wood);
                    // a hide, laced out by its edges
                    s.Paint(k % 2 == 0 ? "#b89068" : "#a07a54").At(P(x, y, .68f), Turn(0, 0, 0)); int N = 28; Vector3 V(int i) { float a = i * Mathf.PI * 2 / N, r = (.31f + .05f * Mathf.Cos(a * 4 + Mathf.PI)) * T; return new Vector3(Mathf.Cos(a) * r, Mathf.Sin(a) * r * 1.2f, 0); } for (int i = 0; i < N; i++) s.Sheet(Vector3.zero, V(i), V(i + 1), V(i + 1));
                    for (int i = 0; i < 8; i++) { float a = i * .785f + .39f; Rod(x + Mathf.Cos(a) * .27f, y, .68f + Mathf.Sin(a) * .33f, x + Mathf.Sign(Mathf.Cos(a)) * .42f, y, .68f + Mathf.Sin(a) * .5f, .005f, 0xc8b488); }
                }
            });
            if (On(n, "ash")) At("ash", g => { Heap(g.x - .6f, g.y, .62f, .42f, .55f, 0x8a8680); Hearthpot(g.x + .7f, g.y); });
            foreach (var lot in Each(n, "washing")) By((int)lot, (x, y, w, h) =>
            {
                float a = x + w + .45f, y0 = y + .3f, y1 = Mathf.Min(y + h - .3f, y0 + 1.9f);
                foreach (float b in new[] { y0, y1 }) { Post(a, b, 1.25f, Wood, .028f); Rod(a - .14f, b, 1.2f, a + .14f, b, 1.2f, .02f, Wood); }
                Rope(a, y0, 1.2f, a, y1, 1.2f, .06f, .008f, 0xc8b488);
                int k = Math.Max(2, (int)((y1 - y0) / .5f));
                for (int i = 0; i < k; i++) { float b = y0 + .3f + i * ((y1 - y0 - .6f) / Math.Max(1, k - 1)); s.Paint(Hex(new[] { 0xeeeadc, 0x7a90b0, 0x9a7050, 0xd8d0b0 }[((int)lot + i) % 4])).At(P(a, b, 1.15f), Turn(Mathf.PI / 2, 0, 0)).Hang(0, 0, 0, .36f * T, (.45f + .15f * (i % 2)) * T, .03f, 3); }
            });
            foreach (var lot in Each(n, "tarred")) By((int)lot, (x, y, w, h) => { foreach (int e in new[] { -1, 1 }) { Box(x + w / 2, y + h / 2 + e * (h / 2 - .02f), w - .1f, .32f, .05f, 0x1e1a16); Box(x + w / 2 + e * (w / 2 - .02f), y + h / 2, .05f, .32f, h - .1f, 0x1e1a16); } });
            foreach (var lot in Each(n, "worm")) By((int)lot, (x, y, w, h) => { foreach (var (a, b) in new[] { (.25f, 1.02f), (.7f, 1.02f), (1.02f, .5f) }) Heap(x + w * a, y + h * b, .16f, .06f, .12f, 0xdcc8a0); });
            int mice = (int)Num(n, "mice");
            if (mice > 0) At(Here.stage.spots.ContainsKey("goods") ? "goods" : "hay", g => { for (int k = 0; k < Math.Min(6, mice * 2); k++) Animal("mice" + k, g.x - .4f + k * 37 % 7 * .2f, g.y + .3f + k * 53 % 9 * .14f, "rat", k * 75, .5f, 1); });
            foreach (var id in Each(n, "masters")) Door((int)id, () => { Rod(.7f, 0, 1.95f, .7f, .7f, 1.95f, .02f, Iron); Box(.7f, .42f, .04f, .34f, .46f, 0xd4a83a, 1.55f); Box(.7f, .42f, .055f, .24f, .36f, 0x3a2a1a, 1.6f); foreach (int e in new[] { -1, 1 }) Ball(.7f + e * .03f, .42f, .07f, 0xd4a83a, 1.72f); });
            foreach (var id in Each(n, "shut")) Door((int)id, () => { Boards(.7f, .7f, -.7f); Box(.3f, .15f, .3f, .36f, .012f, 0xe8e0c8, .95f, 0, 0, .05f); });
            foreach (var h in Each(n, "homes")) Worn((int)Num(h, "lot"), h);
        }

        /// <summary>A home's roof as it wears: patched, holed, fallen in; boards over the worst of the wall; a ladder against one being mended.</summary>
        void Worn(int id, JToken h)
        {
            if (!byId.TryGetValue(id, out var b)) return;
            int roof = (int)Num(h, "roof"); string of = Str(h, "roofOf");
            int fresh = of == "shingle" ? 0xa07850 : of == "slate" ? 0x6a7078 : of == "tile" ? 0xc87a58 : 0xe0c878;
            // a house built the way of its land is mended with what its own roof is made of, not yet weathered
            string with = "thatch";
            if (layout.raised.ContainsKey(id)) (with, fresh) = Fresh(b.look);
            By(id, (x, y, w, d) =>
            {
                // on both slopes, so it shows from either side
                if (roof == 1) { Mend(id, .62f, .28f, .9f, fresh, .07f, with); Mend(id, .4f, .76f, .9f, fresh, .07f, with); }
                if (roof >= 2) { Mend(id, .3f, .34f, .85f, 0x1a1612, .05f); Mend(id, .7f, .74f, .85f, 0x1a1612, .05f); Mend(id, .62f, .26f, .7f, fresh, .07f, with); Mend(id, .4f, .78f, .75f, fresh, .07f, with); }
                if (roof == 3)
                {
                    Mend(id, .5f, .5f, 1.5f, 0x1a1612, .06f);
                    if (Over(id, .5f, .5f, out var top)) for (int k = 0; k < 5; k++) s.On("timber", "#6e5644", .7f).At(Vector3.zero, Quaternion.identity).Bar(top - o + new Vector3((k - 2) * .5f, -.4f, -.4f), top - o + new Vector3((k - 2) * .6f, .55f + .2f * (k % 2), .25f * (k % 3 - 1)), .06f);
                    for (int k = 0; k < 9; k++) Rock(x + w * .2f + k * .17f, y + d + .45f + .15f * (k % 3), .14f, 0x7a7068, .04f);
                }
            });
            if (Num(h, "walls") >= 2 || Num(h, "frame") >= 2) Door(id, () => { foreach (float r in new[] { .5f, -.4f }) Box(.95f, .07f, .7f, .12f, .035f, Wood, .85f, 0, 0, r); });
            if (On(h, "mending")) Door(id, () =>
            {
                foreach (float dx in new[] { -.16f, .16f }) Rod(1.35f + dx, .95f, 0, 1.35f + dx, .12f, 2.3f, .024f, Wood);
                for (int k = 1; k < 9; k++) Rod(1.19f, .95f - k * .092f, k * .256f, 1.51f, .95f - k * .092f, k * .256f, .016f, Wood);
                for (int k = 0; k < 4; k++) Roll(1.95f + k % 2 * .22f, .8f, .1f, .8f, fresh, .1f + k / 2 * .17f, Mathf.PI / 2); Trestle(2.5f, .9f);
            });
        }

        static (string, int) Fresh(HouseLook l)
        {
            string of = l.form == "flat" ? "white" : World.Houses.RoofStuff(l).Split('#')[0];
            return of == "white" ? ("plaster", 0xe2c69c) : of == "shingle" ? ("planks", 0xffffff) : of == "tile" ? ("tile", 0xffffff) : ("thatch", 0xffffff);
        }

        /// <summary>The roofs of the houses put together here (Houses.cs), as they stand; forgotten when the scenes are set out again.</summary>
        readonly Dictionary<int, Vector3[]> tops = new Dictionary<int, Vector3[]>();
        bool OverRaised(PlanBuilding b, Good g, float fx, float fy, out Vector3 at)
        {
            if (!tops.TryGetValue(b.id, out var v)) tops[b.id] = v = Goods.Tops(g);
            float X = ((float)(b.x + b.w * fx) - land.ox) * T, Z = -((float)(b.y + b.h * fy) - land.oy) * T, best = float.MinValue;
            for (int i = 0; i < v.Length; i += 3) best = Mathf.Max(best, Above(v[i], v[i + 1], v[i + 2], X, Z));
            at = new Vector3(X, best, Z);
            return best != float.MinValue;
        }
        /// <summary>How high a face is over this place, if it is over it at all.</summary>
        static float Above(Vector3 A, Vector3 B, Vector3 C, float x, float z)
        {
            float q = (B.z - C.z) * (A.x - C.x) + (C.x - B.x) * (A.z - C.z);
            if (Mathf.Abs(q) < 1e-6f) return float.MinValue;
            float u = ((B.z - C.z) * (x - C.x) + (C.x - B.x) * (z - C.z)) / q, w = ((C.z - A.z) * (x - C.x) + (A.x - C.x) * (z - C.z)) / q;
            return u < 0 || w < 0 || u + w > 1 ? float.MinValue : u * A.y + w * B.y + (1 - u - w) * C.y;
        }

        readonly Dictionary<string, (Vector3[] v, int[] t)> shells = new Dictionary<string, (Vector3[], int[])>();
        /// <summary>The highest point of a building over a place in its plan, as shares of its width and depth.</summary>
        bool Over(int id, float fx, float fy, out Vector3 at)
        {
            at = default;
            if (!byId.TryGetValue(id, out var b)) return false;
            if (layout.raised.TryGetValue(id, out var own)) return OverRaised(b, own, fx, fy, out at);
            if (!layout.stands.TryGetValue(id, out var p) || !kit.prims.TryGetValue(p.prim, out var parts)) return false;
            if (!shells.TryGetValue(p.prim, out var m))
            {
                var v = new List<Vector3>(); var t = new List<int>();
                foreach (var q in parts) { int n = v.Count; v.AddRange(q.mesh.vertices); t.AddRange(q.mesh.triangles.Select(k => k + n)); }
                shells[p.prim] = m = (v.ToArray(), t.ToArray());
            }
            var to = Matrix4x4.TRS(new Vector3(p.x, p.y, p.z), Quaternion.Euler(0, p.yaw, 0), new Vector3(p.sx, p.sy, p.sz));
            float X = ((float)(b.x + b.w * fx) - land.ox) * T, Z = -((float)(b.y + b.h * fy) - land.oy) * T, best = float.MinValue;
            var c = to.inverse.MultiplyPoint3x4(new Vector3(X, p.y, Z));
            for (int i = 0; i < m.t.Length; i += 3)
                best = Mathf.Max(best, Above(m.v[m.t[i]], m.v[m.t[i + 1]], m.v[m.t[i + 2]], c.x, c.z));
            if (best == float.MinValue) return false;
            at = to.MultiplyPoint3x4(new Vector3(c.x, best, c.z));
            return true;
        }
        /// <summary>A piece of roof of another colour, lying close on the slope it is on.</summary>
        void Mend(int id, float fx, float fy, float size, int c, float up, string of = "thatch")
        {
            var b = byId[id];
            const int N = 4;
            var p = new Vector3[N + 1, N + 1];
            for (int j = 0; j <= N; j++) for (int i = 0; i <= N; i++)
            {
                float a = (i / (float)N - .5f) * size, e = (j / (float)N - .5f) * size;
                if (i % N == 0 || j % N == 0) { float k = .82f + .3f * Land.Hash(i * 5 + id, j * 3); a *= k; e *= k; }
                if (!Over(id, fx + a / (float)b.w, fy + e / (float)b.h, out var q)) return;
                p[i, j] = q - o + Vector3.up * up;
            }
            // not across a chimney or over the eaves
            for (int j = 0; j < N; j++) for (int i = 0; i < N; i++) if (Mathf.Abs(p[i, j].y - p[i + 1, j + 1].y) > size * .8f) return;
            (c == 0x1a1612 ? s.Paint(Hex(c)) : s.On(of, Hex(c))).At(Vector3.zero, Quaternion.identity);
            for (int j = 0; j < N; j++) for (int i = 0; i < N; i++) s.Sheet(p[i, j], p[i + 1, j], p[i + 1, j + 1], p[i, j + 1]);
        }

        // ---- the ring round a place ----

        static readonly Dictionary<string, Vector2> Out = new Dictionary<string, Vector2> { ["n"] = new Vector2(0, -1), ["e"] = new Vector2(1, 0), ["s"] = new Vector2(0, 1), ["w"] = new Vector2(-1, 0) };
        void Defences()
        {
            var d = L["defences"]; var ring = Here.stage.ring; bool walled = Here.stage.walled;
            bool shut = On(L, "statecraft.barred") || L["commons"] != null && L.SelectToken("commons.gate") != null && !On(L, "commons.gate.open") || night && On(L, "husbandry.night.gates");
            bool mixed = On(L, "statecraft.mixed");
            float total = Mathf.Max(1, ring.Sum(r => Mathf.Abs(r.x1 - r.x0) + Mathf.Abs(r.y1 - r.y0) + 1));
            // walk the line step by step, as far round as a share of it, so many tiles outside it
            void Along(float share, float step, float off, Action<float, float, bool, int> put)
            {
                float walked = 0; int i = 0;
                foreach (var r in ring)
                {
                    int len = Mathf.Abs(r.x1 - r.x0) + Mathf.Abs(r.y1 - r.y0) + 1, dx = Math.Sign(r.x1 - r.x0), dy = Math.Sign(r.y1 - r.y0); var q = Out[r.side];
                    for (float t = step / 2 - .5f; t <= len - .5f; t += step, i++) { if ((walked + t) / total > share) return; put(r.x0 - land.ox + .5f + dx * t + q.x * off, r.y0 - land.oy + .5f + dy * t + q.y * off, dx != 0, i); }
                    walked += len;
                }
            }
            string work = Str(d, "work.kind"); float share = Num(d, "work.share"), cover = Num(d, "cover"), stone = Num(d, "stone");
            bool pal = d?.SelectToken("palisade") != null && d.SelectToken("palisade").Type != JTokenType.Null;
            if (d != null)
            {
                float ditch = work == "ditch" ? share : On(d, "ditch") ? cover : 0;
                if (ditch > 0)
                {
                    // a dark trench in short lengths, the dug earth banked behind it
                    int dark = Mathf.RoundToInt(0x5a * (1 - Num(d, "ditch", 60) / 100) + 0x2c * Num(d, "ditch", 60) / 100) << 16 | Mathf.RoundToInt(0x5a * (1 - Num(d, "ditch", 60) / 100) + 0x20 * Num(d, "ditch", 60) / 100) << 8 | 0x1c;
                    Shape was = null;
                    Along(ditch, 1, .75f, (x, y, flat, i) => { if (i % 60 == 0) { if (was != null) End("ditch"); Begin(x, y); was = s; } Patch(x, y, flat ? 1.12f : 1, flat ? 1 : 1.12f, dark, .02f); Heap(x + (flat ? 0 : -.62f * Side(x)), y + (flat ? -.62f * SideY(y) : 0), flat ? .6f : .26f, .16f, flat ? .26f : .6f, 0x6a5c38); });
                    if (was != null) End("ditch");
                }
                if (!walled)
                {
                    float tall = 1.3f + .35f * Mathf.Max(1, stone), upTo = stone > 0 ? cover : work == "stone" ? share : 0;
                    if (stone <= 0) tall *= .8f;
                    // one length of wall for each height it can have, so the stones in it keep their shape
                    string wall = "rampart" + Mathf.RoundToInt(tall * 20);
                    if (upTo > 0 && !kit.prims.ContainsKey(wall)) kit.prims[wall] = new Shape().On("stone", "#cfc8bc", 1.2f).Slab(-.77f, -.6f, -.38f, .77f, tall * T, .38f).Parts(kit, wall);
                    if (upTo > 0) Along(upTo, 1, -.2f, (x, y, flat, i) =>
                    {
                        float X = MX(x), Z = MZ(y), Y = land.Height(X, Z);
                        puts.Add(new Put { prim = wall, x = X, y = Y, z = Z, yaw = flat ? 0 : 90, sx = 1, sy = 1, sz = 1 });
                        if (i % 2 == 1) puts.Add(new Put { prim = "merlon", x = X, y = Y + tall * T, z = Z, yaw = flat ? 0 : 90, sx = 1, sy = 1, sz = 1 });
                        solid.Add(new[] { X, Z, .75f });
                    });
                    float stakes = work == "palisade" ? share : pal ? cover : 0, sound = work == "palisade" ? 100 : Num(d, "palisade", 100);
                    if (stakes > 0 && stone <= 0) Along(stakes, .27f, -.1f, (x, y, flat, i) =>
                    {
                        float X = MX(x), Z = MZ(y);
                        if (i % 4 == 0) solid.Add(new[] { X, Z, .5f });
                        if (Land.Hash(i, 7) > .15f + .85f * sound / 100) return;
                        puts.Add(new Put { prim = work == "palisade" ? "stake_new" : sound < 50 ? "stake_old" : "stake", x = X, y = land.Height(X, Z), z = Z, yaw = Land.Hash(i, 2) * 360, sx = 1, sy = .92f + .2f * Land.Hash(i, 3), sz = 1 });
                    });
                }
            }
            // the gate: the gap in the line where the road goes out, nearest the ground kept by the gate
            bool stands = d != null && !walled && (stone > 0 || pal);
            float bx = 0, by = 0; bool near = Here.stage.spots.TryGetValue("waiting", out var wait); if (near) { bx = wait.x + wait.w / 2; by = wait.y + wait.h / 2; }
            float best = 30, gx = 0, gy = 0; int wide = 0; bool across = false;
            for (int k = 0; k + 1 < ring.Count; k++)
            {
                var a = ring[k]; var b = ring[k + 1];
                if (a.side != b.side) continue;
                int len = Mathf.Abs(b.x0 - a.x1) + Mathf.Abs(b.y0 - a.y1) - 1; float x = (a.x1 + b.x0) / 2f + .5f, y = (a.y1 + b.y0) / 2f + .5f, far = near ? Mathf.Sqrt((x - bx) * (x - bx) + (y - by) * (y - by)) : 0;
                if (len >= 2 && len <= 6 && far < best) { best = far; gx = x - land.ox; gy = y - land.oy; wide = len; across = a.y1 == b.y0; }
            }
            if (wide > 0 && (stands || shut || mixed))
            {
                Begin(gx, gy); level = land.Height(MX(gx), MZ(gy));
                float half = wide / 2f; int ux = across ? 1 : 0, uy = 1 - ux;
                foreach (int e in new[] { -1, 1 })
                {
                    float x = gx + ux * e * half, y = gy + uy * e * half;
                    Box(x, y, .42f, 2.7f, .42f, DarkWood, -.2f); Cone(x, y, .38f, .45f, Thatch, 2.5f, 8); Round(x, y, .35f);
                    if (mixed) Flag(x, y, House(e > 0 ? 1 : 0), 3.8f, 1.5f);
                    // open: the leaves stand back against the posts, inward
                    if (!shut && stands) GateLeaf(x - uy * .8f, y - ux * .8f, 1.5f, !across);
                }
                Rod(gx - ux * half, gy - uy * half, 2.42f, gx + ux * half, gy + uy * half, 2.42f, .11f, DarkWood);
                if (shut) { GateLeaf(gx, gy, wide - .3f, across); for (float k = -half; k <= half; k += .5f) Round(gx + ux * k, gy + uy * k, .35f); foreach (float up in new[] { .5f, 1.3f }) Box(gx, gy, across ? wide : .28f, .15f, across ? .28f : wide, DarkWood, up); }
                level = null; End("gate");
            }
            if (On(L, "life.panic")) foreach (var side in Out.Keys)
            {
                var run = ring.Where(r => r.side == side).OrderByDescending(r => Mathf.Abs(r.x1 - r.x0) + Mathf.Abs(r.y1 - r.y0)).FirstOrDefault();
                if (run == null) continue;
                float x = (run.x0 + run.x1) / 2f + .5f - Out[side].x - land.ox, y = (run.y0 + run.y1) / 2f + .5f - Out[side].y - land.oy;
                Begin(x, y); Brazier(x, y); End("alarm");
            }
        }
        /// <summary>A gate's leaf of upright planks between two rails, along the wall or square to it.</summary>
        void GateLeaf(float x, float y, float w, bool flat) { int n = Mathf.Max(3, Mathf.RoundToInt(w / .24f)); for (int k = 0; k < n; k++) { float a = -w / 2 + w * (k + .5f) / n; Box(x + (flat ? a : 0), y + (flat ? 0 : a), flat ? w / n - .015f : .1f, 1.75f + .06f * (k % 2), flat ? .1f : w / n - .015f, k % 2 == 0 ? Wood : DarkWood, .05f); } foreach (float up in new[] { .3f, 1.35f }) Box(x, y, flat ? w : .16f, .12f, flat ? .16f : w, DarkWood, up); }
        float Side(float x) => x > Here.stage.ring.Average(r => (r.x0 + r.x1) / 2f) - land.ox ? 1 : -1;
        float SideY(float y) => y > Here.stage.ring.Average(r => (r.y0 + r.y1) / 2f) - land.oy ? 1 : -1;
    }
}
