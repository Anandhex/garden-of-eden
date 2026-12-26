// The scenes of a place's own business: what it builds and has built (works), its market and mill (trade), school, library, boats and board (learning),
// its neighbours, ruin and street life (commons), its gaol and courts (justice), its shrines and holy places (devotion).
using System;
using System.Linq;
using Newtonsoft.Json.Linq;
using UnityEngine;

namespace GardenOfEden.World
{
    public partial class Scenes
    {
        bool Has(string path, string what) => Each(L, path).Any(t => (string)t == what);
        /// <summary>Cloth hung flat from a wall or a rail, its top at `up`.</summary>
        void Hanging(float x, float y, float w, float h, int c, float up, float point = 0) => s.Paint(Hex(c)).At(P(x, y, up), Turn(0, 0, 0)).Hang(0, 0, 0, w * T, h * T, .02f, 2, point * T);
        void Boards(float up, params float[] turns) { foreach (float r in turns) Box(0, .1f, 1, .13f, .045f, Wood, up, 0, 0, r); }

        // ---- what it builds and has built ----

        void Works()
        {
            var b = L["built"];
            if (Has("built.works", "drain")) At("well", g => { for (int k = 0; k < 5; k++) Patch(g.x + .4f, g.y + .9f + k * .32f, .34f, .36f, 0x3a3630, .02f); });
            if (b == null) return;
            int n = 0;
            foreach (var site in Each(b, "sites")) { At("site" + n, g => Site(g, site)); n++; }
            foreach (string t in Each(b, "works").Select(t => (string)t).Distinct().ToList()) At(t == "hall" ? "townhall" : t, g => Work(g, t));
            At("ruins", g =>
            {
                for (int k = 0; k < Math.Min(3, (int)Num(b, "houses.ruins")); k++)
                {
                    float x = g.x - 2 + k * 2, y = g.y - .7f;
                    Patch(x, y, 1.8f, 1.6f, 0x241c18);
                    for (int i = 0; i < 5; i++) { Box(x - .7f, y - .55f + i * .28f, .17f, .5f + .5f * Land.Hash(i, k), .24f, 0x3a322c, 0, .1f * (i % 2)); if (i < 4) Box(x - .45f + i * .32f, y - .65f, .24f, .3f + .4f * Land.Hash(k, i), .17f, 0x3a322c); }
                    Rod(x - .5f, y + .4f, .05f, x + .6f, y - .4f, .75f, .06f, Soot); Rod(x + .5f, y + .5f, .05f, x - .2f, y - .5f, .5f, .055f, Soot);
                    Round(x, y, .7f);
                }
            });
            At("fallen", g =>
            {
                for (int k = 0; k < Math.Min(3, (int)Num(b, "houses.fallen")); k++)
                {
                    float x = g.x - 2 + k * 2, y = g.y - .3f;
                    Level(x, y, () =>
                    {
                        s.On("plaster", "#c8b898").At(P(x, y - .55f, 0), Turn(0, 0, 0)); s.Slab(-1, -.1f, -.12f, -.2f, 1.1f, .12f); s.Slab(-.2f, -.1f, -.12f, 1, .5f, .12f);
                        // the roof has come down on one side
                        Of(Thatch).At(P(x, y + .15f, .3f), Turn(0, .35f, .12f)).Box(0, 0, 0, 1.6f * T, .16f * T, 1.2f * T);
                        Rod(x + .5f, y + .6f, 0, x + .1f, y - .5f, 1.1f, .05f, DarkWood); Rod(x - .6f, y + .5f, 0, x - .4f, y - .4f, .9f, .05f, DarkWood);
                        for (int i = 0; i < 5; i++) Rock(x - .7f + i * .35f, y + .75f, .13f, 0x8a8478, .04f);
                    });
                    Round(x, y, .75f);
                }
            });
            At("shacks", g =>
            {
                for (int k = 0; k < Math.Min(10, (int)Num(b, "houses.shacks")); k++)
                {
                    float x = g.x - 3.6f + k % 5 * 1.75f, y = g.y - 1 + k / 5 * 1.9f;
                    Level(x, y, () =>
                    {
                        for (int i = 0; i < 6; i++) { float h = .82f + .08f * Land.Hash(i, k); if (i != 2 && i != 3) Box(x - .46f + i * .184f, y + .47f, .18f, h, .05f, i % 2 == 0 ? Wood : PaleWood); Box(x - .46f + i * .184f, y - .47f, .18f, h + .28f, .05f, i % 2 == 0 ? PaleWood : Wood); }
                        foreach (int e in new[] { -1, 1 }) for (int i = 0; i < 5; i++) Box(x + e * .53f, y - .38f + i * .19f, .05f, 1.02f - i * .05f, .18f, i % 2 == 0 ? DarkWood : Wood);
                        Box(x, y, 1.35f, .09f, 1.35f, k % 3 == 0 ? PaleWood : Thatch, .93f, 0, .24f);
                        s.Paint("#6a5a48").At(P(x, y + .44f, .85f), Turn(0, 0, 0)).Hang(0, 0, 0, .36f * T, .8f * T, .03f, 2);
                    });
                    Round(x, y, .65f);
                }
            });
            if (On(b, "inn"))
            {
                bool shut = On(b, "inn.shut");
                int k = shut ? 0 : Math.Min(4, Mathf.RoundToInt(Num(b, "inn.busy") * 4));
                if (k > 0) At("innyard", g => { Horses(g.x - .4f, g.y - .3f, k, "inn"); Trough(g.x + 2.4f, g.y - .6f); });
                if (shut) Door(new[] { "inn" }, () => Box(.7f, .12f, .6f, .35f, .05f, 0x5a5048, 1.1f, 0, 0, .5f));
            }
            if (Each(b, "roads").Any(r => On(r, "toll"))) At("waiting", g =>
            {
                Post(g.x + 1.4f, g.y - .8f, 1.15f, DarkWood, .08f); Post(g.x - 1.4f, g.y - .8f, .95f, DarkWood, .06f);
                for (int k = 0; k < 6; k++) Box(g.x + 1.2f - k * .48f, g.y - .8f, .48f, .1f, .1f, k % 2 == 1 ? Linen : 0xb8322a, .88f);
                Box(g.x + 1.75f, g.y - .8f, .3f, .3f, .3f, Stone, .7f);
            });
        }

        void Trough(float x, float y) => Level(x, y, () => { Box(x, y, 1.15f, .3f, .46f, DarkWood, .06f); Box(x, y, 1, .02f, .33f, Water, .345f); foreach (float dx in new[] { -.45f, .45f }) Box(x + dx, y, .1f, .1f, .5f, Wood); Round(x, y, .4f); });

        void Site(G g, JToken site)
        {
            string kind = Str(site, "kind") ?? "";
            bool heavy = new[] { "keep", "bell", "tower", "temple", "wall", "bridge" }.Any(k => kind.Contains(k));
            float w = heavy ? 2.6f : 2.4f, tall = (heavy ? 2.8f : 1.7f) * Mathf.Max(.18f, (Num(site, "stage") + 1) / 4), y = g.y - .6f, x = g.x;
            Patch(x, y, w + 1.4f, w + .9f, 0x8a7450, .015f);
            Level(x, y, () =>
            {
                if (heavy)
                {
                    // walls in courses, not all as high yet; a gap for the way in
                    for (int k = 0; k < 6; k++)
                    {
                        float q = -w / 2 + w * (k + .5f) / 6, h = tall * (.72f + .28f * Land.Hash(k, 5));
                        Box(x + q, y - w / 2, w / 6 + .01f, h, .26f, PaleStone, -.1f); if (k != 2 && k != 3) Box(x + q, y + w / 2, w / 6 + .01f, tall * (.6f + .3f * Land.Hash(5, k)), .26f, PaleStone, -.1f);
                        foreach (int e in new[] { -1, 1 }) Box(x + e * w / 2, y + q, .26f, tall * (.65f + .35f * Land.Hash(k, 8 + e)), w / 6 + .01f, PaleStone, -.1f);
                    }
                }
                else
                {
                    // a timber frame going up: sill, posts, plates, and the first panels filled
                    foreach (int e in new[] { -1, 1 })
                    {
                        Box(x, y + e * w / 2, w, .14f, .16f, Stone, -.06f); Box(x + e * w / 2, y, .16f, .14f, w, Stone, -.06f);
                        for (int k = 0; k <= 3; k++) { float q = -w / 2 + w * k / 3; Box(x + q, y + e * w / 2, .11f, tall, .11f, RawWood); if (k > 0 && k < 3) Box(x + e * w / 2, y + q, .11f, tall, .11f, RawWood); }
                        if (tall > .8f) { Box(x, y + e * w / 2, w + .1f, .11f, .12f, RawWood, tall); Box(x + e * w / 2, y, .12f, .11f, w + .1f, RawWood, tall); }
                        if (tall > 1.1f) { Box(x + e * w / 3, y - w / 2, w / 3 - .1f, tall * .8f, .06f, Plaster, .05f); Box(x + e * w / 2, y, .06f, tall * .7f, w / 3 - .1f, Plaster, .05f); }
                    }
                }
            });
            Scaffold(x, y, w, w, Mathf.Max(1.1f, tall));
            if (On(site, "stopped")) s.Paint("#77726a").At(P(x, y + w / 2 + .3f, tall + .3f), Turn(0, 0, 0)).Hang(0, 0, 0, w * T, tall * .8f * T, .05f, 6);
            Planks(x + w / 2 + .9f, g.y + 1, 7);
            if (heavy) for (int k = 0; k < 6; k++) Box(x - w / 2 - .9f + k % 2 * .42f, g.y + .9f + k / 2 % 2 * .3f, .38f, .22f, .26f, PaleStone, k / 4 * .23f, .05f * k);
            else { Barrel(x - w / 2 - .8f, g.y + 1.1f); Heap(x - w / 2 - .9f, g.y + .3f, .4f, .16f, .35f, 0xc8b890); }
            for (float k = -w / 2; k <= w / 2; k += .6f) foreach (int e in new[] { -1, 1 }) { Round(x + k, y + e * w / 2, .3f); Round(x + e * w / 2, y + k, .3f); }
        }

        void Work(G g, string t)
        {
            float x = g.x, y = g.y;
            switch (t)
            {
                case "cistern":
                    Level(x, y, () => { Hollow(x, y, 1, .16f, .75f, Stone); Cyl(x, y, .86f, .02f, Water, .58f, -1, 20); for (int k = 0; k < 2; k++) Box(x, y + 1.15f + k * .22f, 1, .28f - k * .14f, .24f, Stone); });
                    Round(x, y, 1.05f);
                    break;
                case "bath":
                    Level(x, y, () =>
                    {
                        Box(x, y, 3.2f, .2f, 2.3f, Stone, -.1f); s.On("plaster", "#f4ecd8").At(P(x, y - .15f, 0), Turn(0, 0, 0)).Box(0, 0, 0, 2.9f * T, 1.3f * T, 1.6f * T);
                        Roof(x, y, 3.5f, 2.7f, .8f, RoofTile, 1.3f);
                        foreach (float dx in new[] { -1.4f, -.7f, 0, .7f, 1.4f }) { Cyl(x + dx, y + 1.05f, .085f, 1.2f, PaleStone, .1f, .075f); Box(x + dx, y + 1.05f, .24f, .08f, .24f, PaleStone, 1.25f); }
                        Box(x, y + .67f, .55f, 1, .06f, DoorWood, .1f); foreach (float dx in new[] { -.95f, .95f }) Box(x + dx, y + .67f, .4f, .3f, .05f, Glass, .85f);
                    });
                    Smoke(x + 1, y - .4f, 1, 2.2f);
                    for (float k = -1.3f; k < 1.5f; k += .65f) Round(x + k, y, 1);
                    break;
                case "tower":
                    Level(x, y, () =>
                    {
                        s.On("stone", "#cfc8bc", .8f).At(P(x, y, -.1f), Turn(0, 0, 0)).Turned(0, 0, 0, 16, 1.02f * T, 0, .95f * T, .4f * T, .82f * T, 3.8f * T, 1.05f * T, 4.05f * T, 1.05f * T, 4.3f * T, .9f * T, 4.3f * T, .9f * T, 4.1f * T, 0, 4.1f * T);
                        for (int k = 0; k < 8; k++) Box(x + Mathf.Cos(k * .785f) * .97f, y + Mathf.Sin(k * .785f) * .97f, .32f, .3f, .2f, Stone, 4.18f, -k * .785f - Mathf.PI / 2);
                        Box(x, y + .93f, .5f, 1, .1f, DoorWood); foreach (float up in new[] { 1.7f, 2.8f }) Box(x, y + .87f, .1f, .45f, .12f, Dark, up);
                        Cyl(x, y, .3f, .28f, Iron, 4.05f, .4f);
                        if (On(L, "built.beacon")) Burn(x, y, 4.3f, 1.8f); else for (int k = 0; k < 5; k++) Rod(x - .3f + k * .15f, y - .25f, 4.35f, x + .3f - k * .15f, y + .25f, 4.42f, .05f, DarkWood);
                    });
                    Round(x, y, 1.05f);
                    break;
                case "butts":
                    foreach (float dx in new[] { -1.2f, 0, 1.2f })
                    {
                        float a = x + dx, b = y - 2.3f;
                        Cyl(a, b, .48f, .3f, Hay, .5f, -1, 16, Mathf.PI / 2 - .12f);
                        foreach (var (r, c) in new[] { (.4f, 0xf2e6c8), (.27f, 0xb8322a), (.12f, 0xf0d060) }) Cyl(a, b + .17f, r, .02f + (.4f - r) * .06f, c, .65f, -1, 16, Mathf.PI / 2 - .12f);
                        foreach (float e in new[] { -.3f, .3f }) Rod(a + e, b + .1f, 0, a + e * .6f, b - .25f, 1.15f, .035f, DarkWood);
                        Round(a, b, .4f);
                    }
                    break;
                case "keep": Keep(x, y); break;
                case "manor":
                    Cottage(x - .5f, y, 3.8f, 2.4f, 2.4f, 0xeadfc4, RoofTile); Cottage(x + 1.9f, y + .4f, 1.5f, 2, 1.9f, 0xeadfc4, RoofTile);
                    foreach (float dx in new[] { -1.8f, -1, 0, .8f }) Box(x + dx, y + 1.22f, .36f, .5f, .05f, Glass, 1.6f);
                    Box(x - 1.6f, y - .6f, .4f, 4.3f, .4f, Stone); Smoke(x - 1.6f, y - .6f, 1, 4.3f);
                    break;
                case "hall":
                    Level(x, y, () =>
                    {
                        // the market beneath on its stone posts, the chamber over it
                        foreach (float dx in new[] { -1.5f, -.5f, .5f, 1.5f }) foreach (float dy in new[] { -.85f, .85f }) { Cyl(x + dx, y + dy, .13f, 1.3f, PaleStone, -.05f, .11f); Box(x + dx, y + dy, .3f, .1f, .3f, PaleStone, 1.2f); Round(x + dx, y + dy, .2f); }
                        Box(x, y, 3.5f, .16f, 2.1f, DarkWood, 1.3f); s.On("plaster", "#f0e2bc").At(P(x, y, 1.45f), Turn(0, 0, 0)).Box(0, 0, 0, 3.4f * T, 1.3f * T, 2 * T);
                        foreach (int e in new[] { -1, 1 })
                        {
                            for (int k = 0; k <= 5; k++) Box(x - 1.7f + k * .68f, y + e, .1f, 1.3f, .1f, DarkWood, 1.45f);
                            Box(x, y + e, 3.5f, .1f, .1f, DarkWood, 2.68f); Box(x, y + e, 3.4f, .08f, .08f, DarkWood, 1.95f);
                            foreach (float dx in new[] { -1.36f, 0, 1.36f }) Box(x + dx, y + e * 1.01f, .44f, .55f, .05f, Glass, 2.06f);
                            s.On("plaster", "#f0e2bc").At(P(x + e * 1.68f, y, 2.75f), Turn(0, 0, 0)).Sheet(new Vector3(0, 0, -T), new Vector3(0, 0, T), new Vector3(0, 1.1f * T, 0), new Vector3(0, 1.1f * T, 0));
                        }
                        Roof(x, y, 3.9f, 2.6f, 1.35f, RoofTile, 2.68f);
                        Box(x, y, .4f, .5f, .4f, PaleWood, 3.95f); Cone(x, y, .38f, .5f, RoofTile, 4.45f, 4);
                    });
                    break;
                case "bell":
                    Level(x, y, () =>
                    {
                        Box(x, y, 1.35f, .3f, 1.35f, DarkStone, -.1f); Box(x, y, 1.15f, 3.6f, 1.15f, Stone);
                        foreach (float dx in new[] { -.46f, .46f }) foreach (float dy in new[] { -.46f, .46f }) Box(x + dx, y + dy, .22f, 1.2f, .22f, Stone, 3.6f);
                        Box(x, y, 1.3f, .14f, 1.3f, PaleStone, 3.55f); Box(x, y, 1.3f, .14f, 1.3f, PaleStone, 4.8f); Cone(x, y, .95f, 1.1f, RoofTile, 4.92f, 8);
                        Rod(x - .4f, y, 4.7f, x + .4f, y, 4.7f, .04f, DarkWood);
                        s.Paint(On(L, "built.bell") ? "#d4a017" : "#8a7440").At(P(x, y, 4.05f), Turn(0, 0, 0)).Turned(0, 0, 0, 14, .33f * T, 0, .29f * T, .06f * T, .19f * T, .3f * T, .15f * T, .48f * T, .05f * T, .55f * T, .04f * T, .65f * T);
                        Box(x, y + .59f, .45f, .9f, .05f, DoorWood); foreach (float up in new[] { 1.6f, 2.6f }) Box(x, y + .58f, .1f, .45f, .05f, Dark, up);
                    });
                    Round(x, y, .85f);
                    break;
            }
        }

        /// <summary>A round wall of masonry, open inside.</summary>
        void Hollow(float x, float y, float r, float thick, float h, int c) => Of(c).At(P(x, y, -.1f), Turn(0, 0, 0)).Turned(0, 0, 0, 20, r * T, 0, r * T, (h + .1f) * T, (r - thick) * T, (h + .1f) * T, (r - thick) * T, .1f);

        void Keep(float x, float y) => Level(x, y, () =>
        {
            Box(x, y, 3.9f, .75f, 3.9f, DarkStone, -.3f); for (int k = 0; k < 2; k++) Box(x, y + 2.05f + k * .26f, 1.5f, .3f - k * .14f, .3f, Stone);
            Box(x, y, 3.4f, 5, 3.4f, Stone, .3f);
            for (int e = -1; e < 2; e += 2) for (int k = 0; k < 4; k++) { Box(x - 1.05f + k * .7f, y + e * 1.62f, .36f, .4f, .2f, Stone, 5.3f); Box(x + e * 1.62f, y - 1.05f + k * .7f, .2f, .4f, .36f, Stone, 5.3f); }
            foreach (int dx in new[] { -1, 1 }) foreach (int dy in new[] { -1, 1 })
            {
                float a = x + dx * 1.7f, b = y + dy * 1.7f;
                s.On("stone", "#cfc8bc", 1.2f).At(P(a, b, -.3f), Turn(0, 0, 0)).Turned(0, 0, 0, 16, .95f * T, 0, .8f * T, .5f * T, .68f * T, 1.1f * T, .64f * T, 5.8f * T, .78f * T, 6.05f * T, .78f * T, 6.45f * T, 0, 6.45f * T);
                Cone(a, b, .9f, 1.25f, RoofTile, 6.1f, 16); foreach (float up in new[] { 2, 3.6f }) Box(a, b + dy * .66f, .09f, .45f, .08f, Dark, up);
            }
            // the gate under its arch
            Box(x, y + 1.72f, 1.15f, 1.75f, .12f, DarkStone, .3f); Box(x, y + 1.78f, .9f, 1.5f, .08f, DoorWood, .3f); foreach (float up in new[] { .6f, 1.2f }) Box(x, y + 1.83f, .9f, .07f, .03f, Iron, up);
            foreach (float dx in new[] { -.8f, .8f }) { Box(x + dx, y + 1.71f, .2f, .6f, .06f, Dark, 3.2f); Hanging(x + dx, y + 1.75f, .5f, 1.4f, 0xb8202a, 3, .25f); }
            Flag(x, y, 0xb8202a, 7.4f, 1.8f);
            for (int e = -1; e < 2; e++) for (int k = -1; k < 2; k++) Round(x + e * 1.4f, y + k * 1.4f, 1);
        });

        // ---- market and mill ----

        void Trade()
        {
            var t = L["trade"];
            string mill = Str(t, "mill.kind") ?? (Has("built.works", "mill") || Has("learning.ways", "mill") ? "wind" : null);
            if (mill != null) At("mill", g => Mill(g.x, g.y, mill, On(t, "mill.lord")));
            if (t == null) return;
            bool riot = On(t, "riot");
            At("goods", g =>
            {
                int n = Mathf.RoundToInt(Num(t, "stalls") * 8);
                for (int k = 0; k < n; k++)
                {
                    if (riot) { if (k % 2 == 1) Sack(g.x - 1.6f + k * 37 % 10 * .35f, g.y - 1 + k * 53 % 7 * .3f); else Crate(g.x - 1.6f + k * 41 % 10 * .35f, g.y - 1 + k * 29 % 7 * .3f, 0, .45f, k); continue; }
                    float x = g.x - .75f + k % 4 * .52f, y = g.y - 1.35f - (k >= 4 ? .5f : 0);
                    if (k % 3 == 2) Sack(x, y); else Crate(x, y, 0, .46f, .1f * (k % 3 - 1));
                }
            });
            if (riot) At("stalls", g =>
            {
                Box(g.x + 1.2f, g.y + 1.4f, 1.4f, .5f, .6f, Wood, .05f, .4f, 0, .9f);
                for (int k = 0; k < 9; k++) Box(g.x - 1.5f + k * 47 % 12 * .3f, g.y + .9f + k * 31 % 6 * .25f, .5f, .04f, .12f, PaleWood, .01f, k);
            });
            var carts = Each(t, "carts").Where(c => !On(c, "wrecked")).Take(3).ToList();
            var tied = Each(L, "mounts.carts").Select(m => Str(m, "id")).ToList();
            At("carts", g =>
            {
                for (int k = 0; k < carts.Count; k++)
                {
                    float y = g.y - 2 + k * 2;
                    string good = Str(carts[k], "good");
                    Cart(g.x - .4f, y, Str(carts[k], "kind") == "relief" || good == "grain" ? 0xd8c690 : good == "iron" ? 0x5a5a62 : 0x9c8462);
                    Animal(k < tied.Count ? tied[k] : "carts" + k, g.x - 2.1f, y, "horse", -90);
                }
            });
            if (Each(t, "carts").Any(c => On(c, "wrecked"))) At("wreck", g => Cart(g.x, g.y - 1.2f, 0, "over"));
            foreach (var id in Each(t, "boarded")) Door((int)id, () => Boards(.75f, .6f, -.6f));
        }

        void Mill(float x, float y, string kind, bool lord)
        {
            if (kind == "wind")
            {
                Level(x, y, () =>
                {
                    s.On(lord ? "plaster" : "stone", lord ? "#f0e6d0" : "#d8ccb8", .8f).At(P(x, y, -.1f), Turn(0, 0, 0)).Turned(0, 0, 0, 18, 1.3f * T, 0, 1.22f * T, .5f * T, .9f * T, 3.7f * T);
                    Of(DarkWood).At(P(x, y, 3.55f), Turn(0, 0, 0)).Turned(0, 0, 0, 18, 1.05f * T, 0, 1.05f * T, .12f * T, .8f * T, .6f * T, .35f * T, 1.05f * T, 0, 1.15f * T);
                    Box(x, y + 1.2f, .6f, 1.1f, .14f, DoorWood); foreach (float up in new[] { 1.8f, 2.7f }) Box(x, y + 1.12f - up * .09f, .3f, .34f, .1f, Glass, up);
                    Rod(x, y, 3.75f, x, y + 1.42f, 3.7f, .1f, DarkWood);
                    // a worn step, sacks waiting
                    Box(x, y + 1.42f, .8f, .1f, .3f, Stone); Sack(x + .8f, y + 1.3f); Sack(x + 1.05f, y + 1.1f); Sack(x + .95f, y + 1.55f, 0, 0xd0b888);
                });
                Round(x, y, 1.3f);
                // the sails turn, slowly
                var q = new Shape();
                q.On("timber", "#7a5a40", .7f).At(Vector3.zero, Quaternion.identity).Ball(0, 0, 0, .16f * T);
                for (int k = 0; k < 4; k++) q.In(Vector3.zero, Quaternion.Euler(0, 0, k * 90), _ =>
                {
                    q.On("timber", "#7a5a40", .7f).Box(0, 0, 0, .1f * T, 2.6f * T, .08f * T);
                    for (int i = 0; i < 7; i++) q.Box(.26f * T, (.6f + i * .32f) * T, 0, .56f * T, .035f * T, .04f * T);
                    q.Box(.53f * T, .58f * T, 0, .04f * T, 2 * T, .04f * T);
                    q.Paint("#ece4d0").Box(.28f * T, .62f * T, -.035f, .48f * T, 1.88f * T, .02f);
                });
                var b = q.Set(kit, root, "sails");
                b.root.transform.localPosition = o + P(x, y + 1.48f, 3.7f) + Vector3.zero;
                built.Add(b); sails = b.root.transform;
                return;
            }
            Cottage(x - .6f, y, 2.3f, 2, 1.8f, lord ? 0xf0e4c8 : 0xd8c8a8, Thatch);
            Patch(x + 1.3f, y, .8f, 3.8f, Water, .025f, true);
            foreach (float dx in new[] { .8f, 1.8f }) Box(x + dx, y, .16f, .3f, 3.9f, Stone, -.08f);
            var wheel = new Shape();
            for (int k = 0; k < 12; k++) wheel.In(Vector3.zero, Quaternion.Euler(k * 30, 0, 0), _ =>
            {
                foreach (int e in new[] { -1, 1 }) { wheel.On("timber", "#7a5a40", .7f).Box(e * .2f * T, 0, 0, .06f * T, .95f * T, .07f * T); wheel.Box(e * .2f * T, .88f * T, 0, .06f * T, .1f * T, .52f * T); }
                wheel.On("planks", "#c8a070", .8f).Box(0, .74f * T, 0, .42f * T, .26f * T, .04f * T);
            });
            var w = wheel.Set(kit, root, "wheel");
            w.root.transform.localPosition = o + P(x + 1.3f, y, .8f);
            built.Add(w); mill = w.root.transform;
            Rod(x + .4f, y, .8f, x + 1.9f, y, .8f, .06f, DarkWood); Post(x + 1.85f, y, .95f);
        }
        Transform sails, mill;

        // ---- school and library, new ways, the board, boats ----

        void Learning()
        {
            var le = L["learning"];
            Board();
            if (On(L, "statecraft.cried") || On(L, "estates.scandal") || On(le, "crier")) At("crier", g => Level(g.x, g.y - 1, () =>
            {
                // the market cross on its steps, behind whoever cries the news
                for (int k = 0; k < 3; k++) Cyl(g.x, g.y - 1, .8f - k * .2f, .16f, Stone, k * .16f, -1, 8);
                Cyl(g.x, g.y - 1, .1f, 1.7f, PaleStone, .48f, .075f, 8); Box(g.x, g.y - 1, .62f, .14f, .14f, PaleStone, 1.75f); Box(g.x, g.y - 1, .14f, .5f, .14f, PaleStone, 1.75f);
                Round(g.x, g.y - 1, .7f);
            }));
            bool remembering = On(le, "remembering");
            if (On(L, "statecraft.memorial") || remembering) At("memorial", g =>
            {
                float x = g.x + (Here.stage.spots.ContainsKey("memorial") && g.w > 4 ? 2.2f : 0), y = g.y;
                Box(x, y, 1.1f, .18f, .7f, DarkStone, -.05f); Box(x, y, .62f, 1.25f, .24f, 0x8a8a84, .12f); Cyl(x, y, .31f, .24f, 0x8a8a84, 1.25f, -1, 16, Mathf.PI / 2);
                for (int k = 0; k < 5; k++) Box(x, y + .125f, .4f - k % 2 * .1f, .03f, .01f, 0x5a5a54, .5f + k * .16f);
                if (remembering) for (int k = 0; k < 8; k++) Candle(x + Mathf.Cos(k * .785f) * .75f, y + Mathf.Sin(k * .785f) * .55f);
                Round(x, y, .5f);
            });
            var boats = le?["boats"];
            if (On(le, "boats") || Num(L, "husbandry.crowds.river") > 0) At("water", g => Waterside(g, On(le, "boats") ? boats : null));
            if (le == null) return;
            if (On(le, "school")) At("school", g =>
            {
                float x = g.x, y = g.y;
                Patch(x, y, 4.8f, 3.6f, 0xa8946e, .015f);
                Box(x, y - 1.75f, 4.8f, 1.1f, .16f, Plaster, -.05f); Box(x, y - 1.75f, 4.9f, .09f, .22f, DarkWood, 1.05f); Box(x - 2.35f, y, .16f, .75f, 3.5f, Plaster, -.05f);
                Box(x - .6f, y - 1.65f, 1.4f, .75f, .04f, DarkWood, .3f); Box(x - .6f, y - 1.62f, 1.28f, .63f, .03f, 0x2a3230, .36f);
                for (int k = 0; k < 8; k++) Box(x - 1.05f + k % 4 * .28f, y - 1.6f, .17f, .025f, .01f, Linen, .56f + k / 4 * .2f);
                Table(x - 1.3f, y - .5f, 1, .5f); for (int k = 0; k < 3; k++) Box(x - 1.5f + k * .02f, y - .5f, .26f, .05f, .2f, new[] { 0x7a2a2a, 0x2a4a6a, 0x4a5a2a }[k], .56f + k * .05f, .2f * k);
                foreach (float dy in new[] { .15f, .75f, 1.35f }) Bench(x + .7f, y + dy, 2.6f);
            });
            if (On(le, "library")) At("library", g =>
            {
                bool burned = On(le, "library.burned");
                int wood = burned ? 0x241e1a : DarkWood;
                Patch(g.x, g.y, 4.8f, 3.4f, burned ? 0x3a322a : 0x9a8460, .015f);
                for (int k = 0; k < Mathf.Clamp(Up(Num(le, "library.books") / 8), 1, 4); k++)
                {
                    float x = g.x - 1.65f + k * 1.1f, y = g.y - 1.3f;
                    Level(x, y, () =>
                    {
                        Box(x, y - .18f, 1.02f, 1.75f, .06f, wood); foreach (int e in new[] { -1, 1 }) Box(x + e * .5f, y, .06f, 1.75f, .4f, wood);
                        for (int r = 0; r < 4; r++)
                        {
                            Box(x, y, 1, .045f, .38f, wood, .12f + r * .42f);
                            float at = -.45f; for (int b = 0; b < 12 && at < .42f; b++) { float w = .05f + .035f * Land.Hash(b + r * 9, k); if (Land.Hash(b, r + k * 5) > .12f) Box(x + at + w / 2, y + .04f, w, .24f + .1f * Land.Hash(r, b), .22f, burned ? 0x161412 : new[] { 0x7a2a2a, 0x2a4a6a, 0x4a5a2a, 0x8a6a2a, 0x5a2a5a }[(b + r + k) % 5], .165f + r * .42f); at += w + .008f; }
                        }
                    });
                    Round(x, y, .5f);
                }
                for (int k = 0; k < Math.Min(4, (int)Num(le, "library.copyists")); k++) { float x = g.x - 2 + k * 1.2f; Table(x, g.y + .35f, .8f, .5f); Box(x, g.y + .35f, .36f, .015f, .26f, Paper, .565f, .1f); Cyl(x + .28f, g.y + .25f, .035f, .06f, Black, .56f, .025f, 7); if (night) Candle(x - .3f, g.y + .22f, .56f); }
            });
            if (Has("learning.ways", "plough")) At("plough", g => Plough(g.x + 3, g.y - 1));
            if (Has("learning.ways", "loom")) At("loom", g =>
            {
                float x = g.x, y = g.y;
                foreach (float dx in new[] { -.55f, .55f }) { foreach (float dy in new[] { -.3f, .3f }) Post(x + dx, y + dy, dy < 0 ? 1.4f : .75f, DarkWood, .045f); Box(x + dx, y, .07f, .07f, .7f, DarkWood, .3f); }
                Rod(x - .6f, y - .3f, 1.3f, x + .6f, y - .3f, 1.3f, .06f, Wood); Rod(x - .6f, y + .3f, .65f, x + .6f, y + .3f, .65f, .07f, Wood);
                for (int k = 0; k < 22; k++) Rod(x - .46f + k * .044f, y - .3f, 1.3f, x - .46f + k * .044f, y + .3f, .68f, .007f, Linen);
                Box(x, y + .21f, .98f, .02f, .24f, 0xb84a3a, .76f, 0, .8f); Bench(x, y + .75f, .9f); Round(x, y, .6f);
            });
            if (Has("learning.ways", "kiln")) At("kiln", g =>
            {
                s.On("stone", "#d8906a", .5f).At(P(g.x, g.y, -.05f), Turn(0, 0, 0)).Turned(0, 0, 0, 16, .82f * T, 0, .78f * T, .5f * T, .55f * T, 1 * T, .3f * T, 1.25f * T, .3f * T, 1.6f * T, .22f * T, 1.6f * T, .2f * T, 1.3f * T);
                Box(g.x, g.y + .74f, .5f, .5f, .2f, DarkStone); Lit(g.x, g.y + .85f, .32f, .34f, .02f, 0xff8a30, .04f); lamps.Add(new[] { MX(g.x), o.y + .6f, MZ(g.y + 1.2f) });
                Smoke(g.x, g.y, 2, 1.65f); Round(g.x, g.y, .85f);
                for (int k = 0; k < 5; k++) s.Paint("#b86a48").At(P(g.x + 1.05f + k % 2 * .25f, g.y - .3f + k * .2f, 0), Turn(0, 0, 0)).Turned(0, 0, 0, 10, .07f * T, 0, .13f * T, .1f * T, .1f * T, .2f * T, .06f * T, .25f * T, .085f * T, .29f * T);
            });
            var halls = new[] { "guildhall", "hall" };
            if (On(le, "locked")) Door(halls, () => { Box(0, .1f, 1.1f, .13f, .07f, 0x4a4a4a, .6f); Box(0, .17f, .2f, .22f, .08f, 0xb09a5a, .45f); });
            if (On(le, "masterpiece.passed")) Door(halls, () =>
            {
                Box(-1.2f, .6f, .45f, .8f, .45f, PaleStone); Box(-1.2f, .6f, .55f, .06f, .55f, PaleStone, .8f);
                s.Paint("#d8b040").At(P(-1.2f, .6f, .86f), Turn(0, 0, 0)).Turned(0, 0, 0, 14, .1f * T, 0, .03f * T, .04f * T, .03f * T, .16f * T, .13f * T, .22f * T, .16f * T, .4f * T, .14f * T, .4f * T, .1f * T, .24f * T);
            });
            int painted = Each(le, "works").TakeWhile(w => Str(w, "kind") != "wall").Count();
            if (painted < Each(le, "works").Count()) Door(new[] { "temple", "church", "chapel" }, () => { Box(1.35f, .06f, 1.5f, .9f, .03f, 0xe8d8b0, .45f); for (int k = 0; k < 4; k++) { Box(.8f + k * .37f, .08f, .22f, .45f, .02f, new[] { 0xa83a2a, 0x2a5a9a, 0xc8a040 }[(k + painted) % 3], .55f); Ball(.8f + k * .37f, .08f, .07f, 0xd8b088, 1.1f); } });
            if (On(le, "healer") && (Str(le, "healer.method") == "herbs" || Num(le, "healer.skill") >= 3)) At("orchard3", g =>
            {
                for (int k = 0; k < 3; k++)
                {
                    float x = g.x - 1.2f + k * 1.2f;
                    Box(x, g.y, .95f, .2f, 2, Wood, -.04f); Box(x, g.y, .85f, .02f, 1.9f, Earth, .16f);
                    for (int j = 0; j < 12; j++) { float a = x + (j % 2 - .5f) * .4f, b = g.y - .8f + j / 2 * .32f; Heap(a, b, .13f, .11f, .13f, new[] { 0x5a8a3a, 0x7a9a4a, 0x6a8a50 }[k], .22f); if (k == 2) for (int i = 0; i < 3; i++) Cone(a + (i - 1) * .06f, b, .025f, .16f, 0x8a6ab0, .28f, 5); }
                }
            });
            if (On(le, "craze") && Str(le, "craze.kind") != "dance") At("craze", g => { Table(g.x, g.y, .9f, .65f); foreach (var (dx, dy) in new[] { (-.15f, 0f), (.12f, .1f), (.2f, -.12f) }) Box(g.x + dx, g.y + dy, .07f, .07f, .07f, Linen, .56f, dx * 9); });
            if (Num(le, "black.stayed") > 0) At("waiting", g => { for (int k = 0; k < 3; k++) if (k % 2 == 1) Crate(g.x - 1 + k * .6f, g.y - .2f); else Sack(g.x - 1 + k * .6f, g.y - .2f); Flag(g.x - 1.7f, g.y, Black, 2.4f, 1.1f); });
            if (On(le, "kids") && !night)
            {
                if (Num(le, "kids.play") > 0) At("street", g => Ball(g.x, g.y + .3f, .12f, 0xa04a2a, .12f));
                if (Num(le, "kids.geese") > 0) At("geese", g => { for (int k = 0; k < 6; k++) Animal("geese" + k, g.x - .4f + k % 3 * .62f, g.y - .7f + k / 3 * .7f + k % 2 * .2f, "goose", 90 + k * 40, 1, 1.4f, "graze"); });
            }
            At("workbench", g =>
            {
                for (int k = 0; k < Math.Min(3, (int)Num(le, "bench")); k++)
                {
                    float x = g.x - 1.1f + k * 1.15f, y = g.y + .15f;
                    Table(x, y, .95f, .5f);
                    if (k == 0 && Has("learning.ways", "crossbow")) { Box(x, y, .06f, .06f, .5f, Wood, .57f); Rod(x - .26f, y - .1f, .6f, x, y - .19f, .61f, .018f, Iron); Rod(x + .26f, y - .1f, .6f, x, y - .19f, .61f, .018f, Iron); }
                    else { Box(x + .1f, y - .05f, .24f, .1f, .12f, k % 2 == 1 ? Iron : 0xb07a4a, .56f); Rod(x - .3f, y + .1f, .58f, x - .08f, y + .05f, .58f, .015f, PaleWood); }
                }
            });
            if (On(le, "rider") && !night) At("visitors", g => Horses(g.x - .8f, g.y + .4f, 1, "letter"));
            if (On(le, "mapmaker")) At("mapmaker", g =>
            {
                float x = g.x, y = g.y - .1f;
                Table(x, y, 1.7f, .75f); Box(x - .1f, y, 1.2f, .012f, .6f, 0xe0cfa4, .565f);
                for (int k = 0; k < Math.Min(9, Up(Num(le, "mapmaker.places") / 4)); k++) Box(x - .5f + k % 5 * .22f, y - .18f + k / 5 * .3f, .05f, .01f, .05f, k % 3 != 0 ? 0x7a3a2a : 0x3a6a8a, .575f);
                Box(x - .1f, y, .8f, .008f, .02f, 0x4a7aa0, .576f, .5f);
                for (int k = 0; k < 4; k++) Roll(x + .68f + k % 2 * .08f, y, .045f, .6f, Paper, .6f + k / 2 * .08f, Mathf.PI / 2);
            });
        }

        void Plough(float x, float y) => Level(x, y, () =>
        {
            Rod(x - .6f, y, .35f, x + .9f, y, .45f, .055f, Wood);
            foreach (float dy in new[] { -.2f, .2f }) Wheel(x + .6f, y + dy, .28f);
            Rod(x + .6f, y - .2f, .28f, x + .6f, y + .2f, .28f, .03f, DarkWood);
            Box(x - .3f, y, .5f, .36f, .05f, Iron, .02f, 0, 0, .3f); Rod(x + .05f, y, .42f, x - .02f, y, .02f, .025f, Iron);
            foreach (float dy in new[] { -.16f, .16f }) Rod(x - .5f, y, .3f, x - 1.25f, y + dy, .85f, .035f, Wood);
        });

        void Board()
        {
            int notices = Math.Min(6, (int)Num(L, "learning.notices")), named = Math.Min(5, Math.Max((int)Num(L, "life.wanted"), Each(L, "justice.outlaws.wanted").Count())), jobs = Math.Min(3, (int)Num(L, "help.jobs")), n = Math.Min(12, notices + named + jobs);
            if (n == 0) return;
            At("board", g =>
            {
                float x = g.x, y = g.y - .4f;
                foreach (float dx in new[] { -1.1f, 1.1f }) { Post(x + dx, y, 2, DarkWood, .07f); Round(x + dx, y, .2f); }
                for (int k = 0; k < 5; k++) Box(x, y, 2.2f, .22f, .06f, k % 2 == 0 ? Wood : PaleWood, .72f + k * .225f);
                Roof(x, y, 2.7f, .75f, .32f, Thatch, 1.95f);
                for (int k = 0; k < n; k++)
                {
                    int c = k < notices ? Paper : k < notices + named ? 0xe0b890 : 0xc8d8b0;
                    float a = x - .88f + k % 6 * .35f, up = 1.35f - k / 6 * .52f;
                    Box(a, y + .045f, .27f, .38f, .012f, c, up, 0, 0, k * 7 % 5 * .03f - .06f); Ball(a, y + .055f, .015f, Iron, up + .34f);
                    if (c == 0xe0b890) { Cyl(a, y + .055f, .06f, .01f, 0x5a3a2a, up + .24f, -1, 10, Mathf.PI / 2); Box(a, y + .055f, .16f, .05f, .01f, 0x5a3a2a, up + .13f); }
                    for (int i = 0; i < 3; i++) Box(a, y + .055f, .17f, .012f, .008f, 0x5a4a3a, up + (c == 0xe0b890 ? .04f + i * .025f : .08f + i * .07f));
                }
            });
        }

        /// <summary>The water out past the place: its shore to the west, the quay, the boats, the ferry on its rope.</summary>
        void Waterside(G g, JToken boats)
        {
            float x = g.x + .6f, y = g.y, wx = x - 3.6f, wy = y;
            // where the land already has its own water here, only what floats on it is wanted
            bool wet = land.Bare(MX(x), MZ(y)) < land.Height(MX(x - 5), MZ(y)) - .5f;
            level = land.Height(MX(x - 4.4f), MZ(y));
            Trodden(x, y, 10, 8);
            if (!wet)
            {
                Patch(x, y, 10.6f, 8.8f, 0xa8946a, .02f);
                if (kit.mats.TryGetValue("water", out _)) { }
                Patch(x + .3f, y, 9.6f, 8, 0x4a7a8c, .045f);
                Patch(x + .5f, y, 7.6f, 6.4f, 0x35657c, .05f);
                for (int k = 0; k < 14; k++) Box(x - 3.8f + k * 37 % 20 * .42f, y - 3 + k * 53 % 17 * .37f, .35f + .3f * Land.Hash(k, 1), .006f, .03f, 0x9cc4d2, .06f);
            }
            for (int k = 0; k < 26; k++) { float a = x - 4.6f + .35f * Land.Hash(k, 2), b = y + 1.7f + k * .08f; Cone(a, b, .025f, .6f + .4f * Land.Hash(2, k), k % 3 == 0 ? 0x8a9a4a : 0x5f8038, 0, 4, .1f * (k % 3 - 1)); if (k % 5 == 0) Cyl(a, b, .03f, .14f, 0x5a3a22, .75f, -1, 6); }
            for (float k = -3.4f; k < 3.5f; k += .9f) for (float i = -3.6f; i < 4.6f; i += 1) Round(x + i, y + k, .55f);
            if (boats != null)
            {
                if (On(boats, "quay"))
                {
                    int deck = (int)Num(L, "needs.pier.deck"), piles = (int)Num(L, "needs.pier.piles");
                    var gaps = deck == 1 ? new[] { 5 } : deck == 2 ? new[] { 2, 5, 6 } : deck == 3 ? new[] { 3, 4, 5 } : new int[0];
                    for (int k = 0; k < 8; k++) if (!gaps.Contains(k)) for (int i = 0; i < 2; i++) Box(wx - .7f + k * .42f + i * .2f, wy - .4f, .19f, .07f, 1.05f, deck >= 2 && k % 3 == 0 ? 0x4a3a2c : PaleWood, .3f, .02f * (k % 3 - 1));
                    foreach (float dy in new[] { -.75f, -.05f }) Box(wx + .8f, wy + dy, 3.2f, .09f, .09f, DarkWood, .21f);
                    if (deck == 3) Box(wx + 1, wy - .4f, .8f, .08f, .9f, 0x4a3a2c, .02f, 0, 0, .5f);
                    for (int k = 0; k < 4; k++) foreach (float dy in new[] { -.95f, .15f }) if (!(piles >= 2 && k == 2)) Cyl(wx - .5f + k, wy + dy, .075f, .95f, piles >= 1 && k % 2 == 1 ? 0x3e3024 : DarkWood, -.2f, .065f, 9);
                    Barrel(wx - .3f, wy - .6f, .38f); Crate(wx + .2f, wy - .65f, .37f, .4f);
                }
                for (int k = 0; k < Math.Min(3, (int)Num(boats, "laid")); k++) Boat(wx - 1.1f, wy - 2.6f - k * .8f, 1.2f, 0x5a4a3a, 0, 0, .5f);
                for (int k = 0; k < Math.Min(2, (int)Num(boats, "idle")); k++) Boat(wx + 6, wy + 1 + k * 1.6f, 2, 0x6a4a2a, 0, .1f);
                for (int k = 0; k < Math.Min(6, (int)Num(boats, "fishing")); k++)
                    if (night) Boat(wx + .3f + k % 3 * 1.3f, wy - 1.7f - k / 3 * .8f, 1.15f, 0x6a4c30, 0, .04f);
                    else Boat(wx + 3.2f + k % 3 * 2, wy - 3 + k / 3 * 1.7f + k % 2 * .6f, 1.25f, 0x6a4c30, 0xe8dcc0, .75f);
                for (int k = 0; k < Math.Min(2, (int)Num(boats, "trade")); k++) Boat(wx + 1.4f + k * 2.6f, wy + .9f + k * .5f, 2, 0x7a5232, k % 2 == 1 ? 0xb84a3a : 0xe8dcc0, .05f);
                if (On(boats, "ferry"))
                {
                    for (int k = 0; k < 8; k++) Box(wx + 1.66f + k * .21f, wy + 3.1f, .2f, .1f, 1, k % 2 == 0 ? PaleWood : RawWood, .08f);
                    foreach (float dy in new[] { -.48f, .48f }) { Box(wx + 2.4f, wy + 3.1f + dy, 1.7f, .06f, .05f, Wood, .45f); foreach (float dx in new[] { -.8f, 0, .8f }) Box(wx + 2.4f + dx, wy + 3.1f + dy, .06f, .35f, .06f, DarkWood, .16f); }
                    foreach (float dx in new[] { -3.8f, 5 }) Post(wx + 2.4f + dx, wy + 3.1f, 1.2f);
                    Rope(wx - 1.4f, wy + 3.1f, 1.1f, wx + 7.4f, wy + 3.1f, 1.1f, .12f, .02f, 0xc8b488);
                }
                if (On(boats, "sunk")) { Box(wx + 4.6f, wy + 1.8f, .9f, .12f, .4f, 0x3a2a1a, .05f, 0, 0, .6f); Rod(wx + 4.9f, wy + 1.8f, 0, wx + 5.35f, wy + 1.9f, .95f, .035f, 0x3a2a1a); }
            }
            level = null;
        }

        class Afloat { public Transform at; public Vector3 home; public float seed, far, heel; }
        readonly System.Collections.Generic.List<Afloat> afloat = new System.Collections.Generic.List<Afloat>();
        /// <summary>A planked boat, its bow to the east: working to and fro, or riding at its rope, or drawn up on its side.</summary>
        void Boat(float x, float y, float len, int c, int sail, float far, float heel = 0)
        {
            var b = new Shape();
            float l = len * .5f * T * 1.05f, w = len * .2f * T, h = .3f * T;
            b.At(Vector3.zero, Quaternion.identity);
            const int N = 12;
            // the hull's lines: narrow and high at the ends, full amidships
            Vector3 V(int i, int j, float inset) { float a = i / (float)N * 2 - 1, wide = Mathf.Pow(1 - a * a, .55f), up = .22f * a * a * h * 2; float[] rs = { 0, .62f, .93f, 1 }, ys = { 0, .12f, .5f, 1 }; return new Vector3(a * l * (.86f + .14f * ys[Mathf.Abs(j)]) * (1 - inset * .1f), ys[Mathf.Abs(j)] * h + up + inset * .06f, Mathf.Sign(j) * rs[Mathf.Abs(j)] * w * wide * (1 - inset * .2f)); }
            for (int e = -1; e < 2; e += 2) for (int i = 0; i < N; i++) for (int j = 0; j < 3; j++)
            {
                b.Paint(Hex(j == 2 ? 0x8a6a44 : c)).Sheet(V(i, e * j, 0), V(i + 1, e * j, 0), V(i + 1, e * (j + 1), 0), V(i, e * (j + 1), 0));
                b.Paint("#4a3626").Sheet(V(i, e * j, 1), V(i + 1, e * j, 1), V(i + 1, e * (j + 1), 1), V(i, e * (j + 1), 1));
                if (j == 2) b.Paint("#5a4028").Bar(V(i, e * 3, 0), V(i + 1, e * 3, 0), .03f, -1, 5);
            }
            foreach (float a in new[] { -.45f, .1f, .5f }) b.On("planks", "#c8a070", .8f).Box(a * l, h * .66f, 0, .16f * T, .04f * T, w * 1.6f);
            if (sail != 0)
            {
                b.On("timber", "#7a5a40", .7f).Cyl(l * .15f, 0, 0, .04f * T, len * 1.2f * T, .025f * T, 7);
                float top = len * 1.12f * T, foot = len * .38f * T;
                b.In(new Vector3(l * .15f, 0, 0), Quaternion.Euler(0, 35, 0), _ =>
                {
                    b.Bar(new Vector3(0, top, -len * .32f * T), new Vector3(0, top, len * .32f * T), .025f * T);
                    b.Paint(Hex(sail));
                    for (int i = 0; i < 6; i++) for (int j = 0; j < 4; j++) { Vector3 S(int p, int q) { float a = p / 6f, t = q / 4f; return new Vector3(Mathf.Sin(a * Mathf.PI) * Mathf.Sin(t * Mathf.PI) * len * .14f * T + .03f, Mathf.Lerp(top, foot, t), (a - .5f) * len * .62f * T); } b.Sheet(S(i, j), S(i + 1, j), S(i + 1, j + 1), S(i, j + 1)); }
                });
            }
            else b.On("timber", "#a87c54", .7f).Bar(new Vector3(-l * .5f, h, -w * .5f), new Vector3(l * .6f, h * 1.05f, w * .2f), .02f * T);
            var r = b.Set(kit, root, "boat");
            r.root.transform.localPosition = o + P(x, y, heel > 0 ? .05f : -.06f);
            built.Add(r);
            afloat.Add(new Afloat { at = r.root.transform, home = r.root.transform.localPosition, seed = x * 3 + y, far = far * T, heel = heel });
        }

        // ---- neighbours and streets ----

        void Commons()
        {
            var co = L["commons"];
            if (co == null) return;
            foreach (var q in Each(co, "quarters")) foreach (var home in Each(q, "homes").Take(8))
            {
                int id = (int)home; string kind = Str(q, "kind"), trade = Str(q, "trade");
                Door(id, () =>
                {
                    if (kind == "rich") { Rod(.58f, .05f, 1.5f, .98f, .05f, 1.5f, .02f, Gold); Hanging(.78f, .06f, .32f, .8f, 0x8a1a3a, 1.48f, .14f); }
                    else if (kind == "poor") { for (int k = 0; k < 4; k++) Box(.65f + k * .2f, .62f, .19f, .5f + .1f * (k % 2), .04f, k % 2 == 0 ? Wood : DarkWood); foreach (float dx in new[] { .6f, 1.3f }) Box(dx, .35f, .05f, .6f, .5f, Wood); Box(.95f, .35f, .95f, .05f, .8f, PaleWood, .68f, 0, .25f); }
                    else if (kind == "foreign") { int c = new[] { 0x2a8a7a, 0xa04a8a, 0xd8a020 }[id % 3]; Rod(.55f, .05f, 1.46f, .95f, .05f, 1.46f, .015f, DarkWood); Hanging(.75f, .06f, .34f, .75f, c, 1.45f); Box(.75f, .09f, .34f, .1f, .015f, 0xf0e8d0, .95f); }
                    else Vat(1, .6f, trade == "tanner" ? 0x5a3a20 : 0x3a5a9a);
                });
            }
            if (On(co, "ruin")) At("ruin", g => Ruin(g, co["ruin"], On(co, "carted")));
            if (On(co, "known")) At("known", g =>
            {
                string k = Str(co, "known.kind");
                Post(g.x, g.y, 2.15f, DarkWood, .07f); Box(g.x + .4f, g.y, 1, .08f, .08f, DarkWood, 2); Rod(g.x, g.y, 1.65f, g.x + .35f, g.y, 2, .03f, DarkWood);
                foreach (float dx in new[] { .2f, .64f }) Rod(g.x + dx, g.y, 1.92f, g.x + dx, g.y, 2, .01f, Iron);
                Box(g.x + .42f, g.y, .7f, .56f, .05f, Wood, 1.36f); Cyl(g.x + .42f, g.y, .2f, .07f, k == "trade" ? 0xc8a040 : k == "legend" ? 0x8a2a5a : k == "thieves" ? 0x202020 : k == "shrine" ? 0xe8e0d0 : 0xb08a50, 1.605f, -1, 16, Mathf.PI / 2);
            });
            if (On(co, "fair")) At("fair", g => { int c = On(co, "fair.friendly") ? 0x3a8a3a : 0xa02a2a; Stall(g.x + 1.5f, g.y - .7f, c, 0xc8a040, 1.5f, 1); Flag(g.x + 2.7f, g.y - .8f, c, 3, 1.5f); });
            if (On(co, "quarrel")) At("boundary", g => { for (int k = 0; k < 4; k++) { float y = g.y - 2.7f + k * 1.8f; s.On("stone", "#e0dace", .8f).At(P(g.x, y, -.1f), Turn(k * .2f, .04f * (k % 3 - 1), 0)).Turned(0, 0, 0, 7, .26f * T, 0, .22f * T, .5f * T, .13f * T, .85f * T, 0, .9f * T); Box(g.x, y + .21f, .2f, .05f, .02f, 0x9a2a2a, .45f); Round(g.x, y, .25f); } });
            if (On(co, "game")) At("game", g =>
            {
                Trodden(g.x, g.y, 7.4f, 2.4f);
                if (Str(co, "game.kind") == "football") { Ball(g.x, g.y, .17f, 0xd8c8a8, .17f); foreach (float dx in new[] { -3.7f, 3.7f }) { foreach (float dy in new[] { -.8f, .8f }) Post(g.x + dx, g.y + dy, 1.5f, PaleWood, .045f); Rod(g.x + dx, g.y - .8f, 1.45f, g.x + dx, g.y + .8f, 1.45f, .02f, 0xc8b488); } }
                else { Rope(g.x - 3.5f, g.y + .15f, .62f, g.x + 3.5f, g.y + .15f, .62f, .04f, .03f, 0xc8a870); Hanging(g.x, g.y + .15f, .1f, .3f, 0xb8322a, .6f); Patch(g.x, g.y + .15f, .1f, 1.6f, 0xe8e0d0, .025f, true); }
            });
            if (Num(co, "camp") > 0) At("gatecamp", g =>
            {
                for (int k = 0; k < Mathf.Clamp(Up(Num(co, "camp") / 3), 2, 8); k++) Tent(g.x - 3 + k % 4 * 2, g.y - 1.5f + k / 4 * 2.4f, k % 3 != 0 ? Canvas : 0xb0a080, .72f);
                Fire(g.x, g.y + .1f, night ? 1.2f : .8f);
            });
            if (On(co, "pile")) At("pile", g =>
            {
                for (int k = 0; k < Mathf.Clamp(Up(Num(co, "pile.units") / 3), 2, 14); k++)
                {
                    int up = k < 8 ? 0 : 1, j = up == 1 ? k - 8 : k;
                    float x = g.x - 1.1f + j % 4 * .68f + up * .3f, y = g.y - .6f + j / 4 * .68f + up * .3f;
                    if (k % 3 == 0 && up == 0) Barrel(x, y); else Crate(x, y, up * .5f, .56f, .08f * (k % 3 - 1));
                }
                Notice(g.x - 1.5f, g.y + 1.2f, 0xe8c8b0);
            });
            if (Num(co, "guests") > 0) At("visitors", g => Handcart(g.x + .2f, g.y - .8f));
            if (Num(co, "street.performers") > 0 && !night) At("street", g => { Patch(g.x + .4f, g.y, 2.4f, 1.3f, 0x9a3a3a, .03f, true); foreach (float dy in new[] { -.5f, .5f }) Patch(g.x + .4f, g.y + dy, 2.4f, .12f, 0xe8c860, .035f, true); Cyl(g.x + 1.8f, g.y + .85f, .12f, .11f, DarkWood, 0, .16f); for (int k = 0; k < 4; k++) Cyl(g.x + 1.76f + k * .03f, g.y + .83f + k % 2 * .05f, .022f, .012f, Gold, .06f, -1, 8); });
            if (On(co, "diet") || On(co, "brawl")) At("table", g =>
            {
                bool brawl = On(co, "brawl"), lean = Num(co, "diet.lean") >= .3f, fast = On(co, "diet.fast");
                if (brawl) { Box(g.x + .9f, g.y + .3f, 1.1f, .06f, .6f, PaleWood, .3f, 0, 1.2f); for (int k = 0; k < 4; k++) Cyl(g.x + .3f + k * .35f, g.y + .7f - k % 2 * .3f, .06f, .1f, 0xb08050, .02f, -1, 8, 0, 1.5f, k); }
                if (!On(co, "diet")) return;
                float x = g.x - (brawl ? .6f : 0), y = g.y - .1f;
                Table(x, y, 1.6f, .75f); Bench(x, y + .62f, 1.4f);
                for (int k = 0; k < 3; k++) { Cyl(x - .5f + k * .5f, y, .12f, .06f, 0x9a7650, .56f, .17f); if (!lean || k == 0) Heap(x - .5f + k * .5f, y, .12f, .08f, .1f, k != 1 ? 0xc89a50 : fast ? 0xb0c0c8 : lean ? 0x9a8a50 : 0x9a3a2a, .63f); }
            });
        }

        void Vat(float x, float y, int c) { Of(Wood).At(P(x, y, 0), Turn(0, 0, 0)).Turned(0, 0, 0, 14, .36f * T, 0, .42f * T, .45f * T, .37f * T, .45f * T, .34f * T, .3f * T); Cyl(x, y, .37f, .015f, c, .37f, -1, 14); foreach (float up in new[] { .08f, .32f }) Hoop(x, y, .37f + up * .12f, .014f, Iron, up, true, 16); }

        void Ruin(G g, JToken ruin, bool carted)
        {
            int n = Mathf.Clamp(Up(Num(ruin, "stones") / 4), 2, 8);
            var at = new[] { (-1.8f, -1.6f), (-.7f, -1.8f), (.5f, -1.8f), (1.7f, -1.5f), (2f, -.3f), (-2f, -.4f), (1.9f, .9f), (-2f, .8f) };
            Patch(g.x, g.y - .3f, 3.8f, 2.8f, 0x7a7460, .012f);
            for (int k = 0; k < n; k++)
            {
                var (dx, dy) = at[k]; bool side = Mathf.Abs(dx) >= 1.9f;
                for (int i = 0; i < 3; i++) Box(g.x + dx + (side ? 0 : (i - 1) * .38f), g.y + dy + (side ? (i - 1) * .38f : 0), .39f, .5f + k * 37 % 5 * .32f + .35f * Land.Hash(i, k), .39f, Stone, -.15f, .04f * (i - 1));
                Heap(g.x + dx, g.y + dy + (side ? 0 : .25f), .3f, .12f, .25f, 0x5a7038);
                Round(g.x + dx, g.y + dy, .5f);
            }
            for (int k = 0; k < 11; k++) Rock(g.x - 1.7f + Land.Hash(k, 4) * 3.4f, g.y - .9f + Land.Hash(4, k) * 2.6f, .12f + .1f * Land.Hash(k, k), 0x928c80, .04f);
            Set("ivy", g.x - 1.8f, g.y - 1.38f);
            string state = Str(ruin, "state");
            if (state == "squatters") Fire(g.x, g.y - .3f);
            else if (state == "beasts") { for (int k = 0; k < 5; k++) { float x = g.x - .6f + k * .3f, y = g.y - .4f + k % 2 * .4f; Rod(x - .15f, y, .03f, x + .15f, y + .1f, .03f, .022f, Bone); Ball(x - .15f, y, .035f, Bone, .03f); Ball(x + .15f, y + .1f, .035f, Bone, .03f); } }
            else if (state == "bandits") { Flag(g.x + 1.4f, g.y - 1.2f, Black, 3, 1.6f); Fire(g.x, g.y - .2f, .8f); }
            else if (state == "settlers") foreach (float dx in new[] { -1.1f, .9f }) Tent(g.x + dx, g.y + .2f, Canvas, .75f);
            if (carted) Cart(g.x + .6f, g.y + 2.5f, 0x928c80);
        }

        // ---- crime and courts ----

        static readonly int[] Paints = { 0xc83a2a, 0x2a6ac8, 0xe8b020, 0x2a9a4a, 0x9a2ac8, 0xe86a20 };
        void Justice()
        {
            var j = L["justice"];
            if (j == null) return;
            bool gutted = On(j, "gutted");
            foreach (var lot in Each(j, "smashed")) Door((int)lot, () =>
            {
                Box(.85f, .05f, .5f, .45f, .04f, 0x101010, .75f); Box(.85f, .08f, .6f, .1f, .04f, Wood, .85f, 0, 0, .5f);
                for (int k = 0; k < 7; k++) s.Paint("#c8e0e8").At(P(.55f + k * .11f, .4f + k % 3 * .13f, .012f), Turn(k, 0, 0)).Box(0, 0, 0, .09f * T, .008f, .06f * T);
                if (gutted) Box(0, .05f, 1.1f, .5f, .03f, Soot, 1.4f);
            });
            if (On(j, "gaol")) At("gaol", g => Gaol(g.x, g.y - .6f, (int)Num(j, "gaol.prisoners"), On(j, "gaol.escaped")));
            if (On(j, "stall")) At("heirloom", g => { Stall(g.x, g.y, 0x5a3a6a, Gold, 1.4f, .5f); Ball(g.x + .3f, g.y + .2f, .07f, 0xc02040, .68f); });
            if (On(j, "swindler")) At("swindler", g =>
            {
                int p = (int)Num(j, "swindler.paint"), c = Paints[p % 6], trim = Paints[(p + 2) % 6];
                float x = g.x, y = g.y - .7f;
                Level(x, y, () =>
                {
                    Box(x, y, 1.9f, .85f, .95f, c, .45f); foreach (float up in new[] { .45f, 1.25f }) Box(x, y, 1.96f, .07f, 1.01f, trim, up);
                    s.Paint(Hex(trim)).At(P(x, y, 1.32f), Turn(0, 0, 0)).Roof(0, 0, 0, 2.15f * T, 1.3f * T, .5f * T, .06f);
                    foreach (float dx in new[] { -.6f, .6f }) foreach (float dy in new[] { -.52f, .52f }) Wheel(x + dx, y + dy, .32f, .32f, 0x8a5a34);
                    Box(x, y + .47f, 1.2f, .5f, .04f, 0x2a1a14, .72f); Box(x, y + .64f, 1.3f, .05f, .32f, PaleWood, .7f);
                    for (int k = 0; k < 7; k++) s.Paint(Hex(Paints[k % 6])).At(P(x - .5f + k * .165f, y + .66f, .75f), Turn(0, 0, 0)).Turned(0, 0, 0, 9, .045f * T, 0, .055f * T, .07f * T, .018f * T, .13f * T, .022f * T, .18f * T);
                    foreach (float dy in new[] { -.25f, .25f }) Rod(x - .95f, y + dy, .5f, x - 1.8f, y + dy, .12f, .03f, DarkWood);
                });
                Flag(x + 1.05f, y, trim, 2.6f, .9f); Round(x - .5f, y, .6f); Round(x + .5f, y, .6f);
            });
            foreach (var id in Each(j, "notes")) Door((int)id, () => { Box(.05f, .09f, .28f, .36f, .012f, 0xf6eed8, .95f, 0, 0, .06f); Ball(.05f, .1f, .03f, 0x8a1818, 1.27f); });
            int captives = (int)Num(j, "captives");
            if (captives > 0) At("captives", g =>
            {
                foreach (var (dx, dy) in new[] { (-2.8f, -2.2f), (-.8f, -2.5f), (1.4f, -2.3f), (3f, -1f), (-3f, .6f) }) Pine(g.x + dx, g.y + dy);
                Tent(g.x + 1.4f, g.y - .8f, 0x6a5a42); Fire(g.x + .2f, g.y + .8f);
                for (int k = 0; k < Math.Min(4, captives); k++) { Post(g.x - 2.2f + k * .5f, g.y - .5f, 1.1f); Hoop(g.x - 2.2f + k * .5f, g.y - .5f, .1f, .022f, Sacking, .65f, true, 8); }
            });
            if (On(j, "punished")) At("stocks", g =>
            {
                float x = g.x, y = g.y - .2f;
                Level(x, y, () =>
                {
                    for (int k = 0; k < 6; k++) Box(x - .8f + k * .32f, y, .31f, .12f, 1.1f, k % 2 == 0 ? Wood : PaleWood);
                    if (Str(j, "punished.kind") == "flogging") { Post(x, y, 2, DarkWood, .09f); foreach (float dx in new[] { -.13f, .13f }) Hoop(x + dx, y + .1f, .06f, .016f, Iron, 1.6f, false, 8); }
                    else { foreach (float dx in new[] { -.75f, .75f }) Post(x + dx, y, 1.3f, DarkWood, .07f); foreach (float up in new[] { .74f, .96f }) Box(x, y, 1.45f, .2f, .1f, PaleWood, up); foreach (var (dx, r) in new[] { (-.42f, .06f), (0f, .11f), (.42f, .06f) }) Cyl(x + dx, y, r, .12f, Black, .89f, -1, 12, Mathf.PI / 2); }
                });
                if (On(j, "punished.jeers")) for (int k = 0; k < 9; k++) Heap(g.x - .8f + k * 37 % 10 * .17f, g.y + .55f + k % 3 * .17f, .06f, .035f, .055f, k % 2 == 1 ? 0x6a7a20 : 0x8a4a2a, .03f, k);
                Round(x, y, .7f);
            });
            if (On(j, "gallows")) At("gallows", g => Level(g.x, g.y, () =>
            {
                float x = g.x, y = g.y;
                s.Paint("#6f6238").At(P(x, y, -.2f), Turn(0, 0, 0)).Turned(0, 0, 0, 20, 2.5f * T, 0, 1.9f * T, .35f * T, 1.1f * T, .68f * T, 0, .72f * T); Trodden(x, y, 4, 4);
                Box(x, y, 1.7f, .45f, 1.2f, Wood, .5f); for (int k = 0; k < 3; k++) Box(x + 1 + k * .22f, y, .22f, .35f - k * .1f, .6f, PaleWood, .45f - k * .05f);
                Box(x - .6f, y, .15f, 2.4f, .15f, DarkWood, .95f); Box(x, y, 1.4f, .13f, .13f, DarkWood, 3.3f); Rod(x - .55f, y, 2.8f, x - .1f, y, 3.3f, .045f, DarkWood);
                Rod(x + .45f, y, 3.3f, x + .45f, y, 2.85f, .014f, 0xc8aa7a); Hoop(x + .45f, y, .11f, .014f, 0xc8aa7a, 2.75f);
                Round(x, y, 1);
            }));
            if (On(j, "blood")) At("blood", g => { Table(g.x, g.y - .4f, 1, .5f); for (int k = 0; k < 5; k++) for (int i = 0; i <= k % 3 + 1; i++) Cyl(g.x - .3f + k * .14f, g.y - .4f, .045f, .016f, Gold, .56f + i * .018f, -1, 10); });
            foreach (var lot in Each(j, "black.lots")) By((int)lot, (x, y, w, h) =>
            {
                float a = x + w / 2, b = y - .35f;
                Rod(a, b + .3f, 1.5f, a, b, 1.45f, .02f, Iron); Box(a, b, .13f, .19f, .13f, night ? 0x3a2a1a : 0x5a4a3a, 1.2f); if (night) { Shine(a, b, .055f, 0xffc060, 1.29f); lamps.Add(new[] { MX(a), o.y + 1.8f, MZ(b - .5f) }); }
                Sack(a + .45f, b); Sack(a + .85f, b + .05f);
            });
            if (On(j, "strike"))
            {
                foreach (var lot in Each(j, "strike.lots")) Door((int)lot, () => { for (int k = 0; k < 5; k++) Box(.6f + k * .15f, .08f, .14f, .65f, .04f, k % 2 == 0 ? Wood : DarkWood, .7f); Box(.9f, .12f, .07f, .85f, .03f, DarkWood, .6f, 0, 0, .8f); });
                At("strike", g => { Brazier(g.x - 1.6f, g.y - .9f); Flag(g.x + 1.6f, g.y - 1, House(Num(j, "strike.colour")), 3, 1.7f); });
            }
            if (On(j, "court.arriving")) At("visitors", g => { Horses(g.x, g.y - .3f, 2, "court"); Flag(g.x + 1.9f, g.y - .8f, 0x9a1a1a, 2.8f, 1.4f); });
            else if (On(j, "court")) At("court", g => Level(g.x, g.y - 1.2f, () =>
            {
                float x = g.x, y = g.y - 1.2f;
                for (int k = 0; k < 8; k++) Box(x - 1.23f + k * .352f, y, .345f, .25f, 1.2f, k % 2 == 0 ? Wood : PaleWood);
                Box(x, y + .35f, 1.9f, .5f, .32f, 0x5a3a28, .25f); Box(x, y + .35f, 2, .05f, .42f, DarkWood, .75f); for (int k = 0; k < 4; k++) Box(x - .7f + k * .47f, y + .52f, .38f, .34f, .02f, 0x6a4630, .33f);
                Box(x + .4f, y + .35f, .3f, .05f, .22f, 0x7a2a2a, .8f); Box(x - .3f, y + .35f, .3f, .012f, .22f, Paper, .8f, .2f);
                Box(x, y - .3f, .55f, .45f, .45f, 0x5a3a28, .25f); Box(x, y - .5f, .6f, 1.35f, .09f, 0x7a1a1a, .25f);
                foreach (float dx in new[] { -1.3f, 1.3f }) foreach (float dy in new[] { -.55f, .5f }) Post(x + dx, y + dy, 2.35f, DarkWood, .045f);
                for (int k = 0; k < 7; k++) { Box(x - 1.2f + k * .4f, y, .4f, .035f, 1.3f, k % 2 == 0 ? 0x9a1a1a : 0xd8b040, 2.32f, 0, .08f); Cone(x - 1.2f + k * .4f, y + .64f, .19f, .24f, k % 2 == 0 ? 0x9a1a1a : 0xd8b040, 2.04f, 4, Mathf.PI); }
                for (float k = -1; k < 1.1f; k += .5f) Round(x + k, y, .6f);
            }));
            if (On(j, "outlaws")) At("outlaws", g =>
            {
                foreach (var (dx, dy) in new[] { (-3f, -2.8f), (-1.2f, -3f), (.8f, -2.7f), (2.8f, -2.4f), (-3.1f, -.8f), (3.1f, 0f), (-2.9f, 1.8f), (2.8f, 2.2f) }) Pine(g.x + dx, g.y + dy, 2.6f);
                Tent(g.x - 1.2f, g.y - 1, 0x4a5a3a); if (Num(j, "outlaws.n") > 3) Tent(g.x + 1.3f, g.y - .8f, 0x5a5a42);
                Fire(g.x, g.y + .9f); Pot(g.x, g.y + .9f); Crate(g.x + 1.7f, g.y + 1.1f); if (On(j, "outlaws.hero")) Sack(g.x + 1.2f, g.y + 1.4f);
                foreach (var a in new[] { 2.6f, 4.2f }) Roll(g.x + Mathf.Cos(a) * 1.1f, g.y + .9f + Mathf.Sin(a) * .9f, .13f, .9f, Wood, .13f, -a - 1.57f);
            });
            if (On(j, "road.gibbet")) At("gibbet", g =>
            {
                float x = g.x + .35f, y = g.y;
                Post(g.x - .4f, y, 2.55f, DarkWood, .075f); Box(g.x, y, 1, .11f, .11f, DarkWood, 2.45f); Rod(g.x - .38f, y, 2.05f, g.x - .02f, y, 2.47f, .035f, DarkWood); Rod(x, y, 2.45f, x, y, 2.15f, .014f, Iron);
                foreach (var (up, r) in new[] { (1.15f, .12f), (1.45f, .2f), (1.8f, .2f), (2.05f, .1f) }) Hoop(x, y, r, .014f, Iron, up, true);
                for (int k = 0; k < 6; k++) { float a = Mathf.Cos(k * 1.047f), b = Mathf.Sin(k * 1.047f); Rod(x + a * .12f, y + b * .12f, 1.15f, x + a * .2f, y + b * .2f, 1.45f, .01f, Iron); Rod(x + a * .2f, y + b * .2f, 1.45f, x + a * .2f, y + b * .2f, 1.8f, .01f, Iron); Rod(x + a * .2f, y + b * .2f, 1.8f, x, y, 2.15f, .01f, Iron); }
            });
            if (On(j, "road.empty")) At("patrol", g => Notice(g.x + 1.4f, g.y - .6f, 0x9a1818));
        }

        void Gaol(float x, float y, int prisoners, bool escaped) => Level(x, y, () =>
        {
            Box(x, y, 3.15f, .3f, 2.05f, DarkStone, -.12f); Box(x, y, 3, 1.75f, 1.9f, Stone); Box(x, y, 3.2f, .16f, 2.1f, DarkStone, 1.72f);
            for (int e = -1; e < 2; e += 2) { for (int k = 0; k < 5; k++) Box(x - 1.4f + k * .7f, y + e * .95f, .38f, .28f, .2f, DarkStone, 1.88f); for (int k = 0; k < 2; k++) Box(x + e * 1.5f, y - .35f + k * .7f, .2f, .28f, .38f, DarkStone, 1.88f); }
            int n = Mathf.Clamp(prisoners, 2, 4);
            for (int k = 0; k < n; k++)
            {
                float a = x - .35f + k * 1.6f / Mathf.Max(1, n - 1);
                Box(a, y + .95f, .46f, .46f, .04f, DarkStone, .93f);
                if (k < prisoners && night) Lit(a, y + .97f, .34f, .34f, .02f, 0xffc060, .99f); else Box(a, y + .97f, .34f, .34f, .02f, 0x1a1a1a, .99f);
                foreach (float dx in new[] { -.1f, 0, .1f }) Rod(a + dx, y + .99f, .97f, a + dx, y + .99f, 1.35f, .013f, Iron);
            }
            Box(x - 1, y + .95f, .72f, 1.2f, .05f, DarkStone); Box(x - 1, y + .98f, .56f, 1.05f, .05f, DoorWood); foreach (float up in new[] { .2f, .75f }) Box(x - 1, y + 1.01f, .56f, .07f, .02f, Iron, up); Ball(x - .82f, y + 1.02f, .035f, Iron, .52f);
            if (escaped) { Hoop(x - .6f, y + 1.5f, .11f, .025f, 0x9a9aa2, .03f, true, 9); Rod(x + .25f, y + 1.1f, .75f, x + .6f, y + 1.15f, .95f, .014f, Iron); }
            foreach (float dx in new[] { -1, 0, 1 }) Round(x + dx, y, .95f);
        });

        // ---- faith ----

        static readonly int[] Orders = { 0xb8202a, 0x1a3a8a, 0x1a6a2a, 0x202020, 0x7a2a8a, 0xc8a020, 0xe8e8e8, 0x2a7a7a }, Ribbons = { 0xc8302a, 0xe8c040, 0x3060c0, 0xe8e8e8, 0x40a040 };
        void Devotion()
        {
            var d = L["devotion"];
            if (d == null) return;
            if (On(d, "shrine")) At("shrine", g => Level(g.x, g.y - .5f, () =>
            {
                float x = g.x, y = g.y - .5f;
                Box(x, y, 1.45f, .15f, 1, Stone, -.03f); Box(x, y - .1f, .95f, .35f, .55f, PaleStone, .12f);
                Box(x, y - .32f, .95f, .8f, .1f, PaleStone, .45f); foreach (int e in new[] { -1, 1 }) Box(x + e * .4f, y - .1f, .13f, .8f, .5f, PaleStone, .45f);
                Roof(x, y - .1f, 1.25f, .85f, .45f, RoofTile, 1.22f); Box(x, y - .1f, .06f, .3f, .06f, Gold, 1.7f);
                if (On(d, "shrine.stolen")) Box(x, y - .26f, .66f, .7f, .02f, 0x1a1a1a, .48f);
                else { Box(x, y - .26f, .66f, .75f, .02f, 0x3a4a7a, .47f); s.Paint("#d8b040").At(P(x, y - .12f, .47f), Turn(0, 0, 0)).Turned(0, 0, 0, 12, .12f * T, 0, .1f * T, .05f * T, .13f * T, .12f * T, .08f * T, .36f * T, .05f * T, .4f * T); Ball(x, y - .12f, .065f, Gold, .93f); Hoop(x, y - .16f, .11f, .012f, Gold, .95f, false, 14); }
                for (int k = 0; k < Math.Min(12, (int)Num(d, "shrine.candles")); k++) Candle(x - .5f + k % 6 * .2f, y + .28f + k / 6 * .14f, .12f);
                if (night && Num(d, "shrine.candles") > 0) lamps.Add(new[] { MX(x), o.y + 1.2f, MZ(y + .7f) });
                Round(x, y, .6f);
            }));
            if (On(d, "house")) At("house", g => Cloister(g.x, g.y));
            if (d.SelectToken("hunt.mark") != null && On(d, "hunt.mark")) Door((int)Num(d, "hunt.mark"), () => { foreach (float r in new[] { .7f, -.7f }) Box(0, .09f, .09f, .65f, .012f, 0xb01818, .6f, 0, 0, r); });
            if (On(d, "preacher")) At("preacher", g => { Cart(g.x + .2f, g.y - 1.6f); Flag(g.x + 1.5f, g.y - 1.7f, 0xf0ead8, 2.6f, 1.2f); });
            if (On(d, "fast")) At("fish", g =>
            {
                foreach (int dx in new[] { -1, 1 }) { Table(g.x + dx, g.y, 1.4f, .6f); Box(g.x + dx, g.y, 1.3f, .05f, .5f, 0x8a9a6a, .56f); for (int j = 0; j < 6; j++) { float a = g.x + dx - .5f + j * .2f; Heap(a, g.y, .05f, .04f, .17f, 0xa8b8c0, .64f, .1f * (j % 3 - 1)); Cone(a, g.y + .15f, .05f, .09f, 0x8a9aa4, .62f, 4, -1.57f); } }
                foreach (float dx in new[] { -.8f, .8f }) Post(g.x + dx, g.y - 1.1f, 1.35f);
                Rod(g.x - .85f, g.y - 1.1f, 1.28f, g.x + .85f, g.y - 1.1f, 1.28f, .025f, Iron); for (int k = 0; k < 4; k++) { Rod(g.x - .6f + k * .4f, g.y - 1.1f, 1.28f, g.x - .6f + k * .4f, g.y - 1.1f, 1.08f, .01f, Iron); Rod(g.x - .6f + k * .4f, g.y - 1.1f, 1.08f, g.x - .54f + k * .4f, g.y - 1.1f, 1.12f, .01f, Iron); }
            });
            if (On(d, "sacred")) At("sacred", g => Sacred(g.x, g.y, d["sacred"]));
            if (On(d, "bishop")) At("palace", g =>
            {
                Cottage(g.x, g.y - .2f, 2.9f, 2.2f, 2.4f, 0xf4e8cc, RoofTile);
                foreach (float dx in new[] { -.95f, .95f }) { Box(g.x + dx, g.y + .93f, .4f, .95f, .04f, PaleStone, 1.1f); Box(g.x + dx, g.y + .95f, .3f, .8f, .04f, 0x3a4a7a, 1.16f); }
                Box(g.x, g.y - .2f, .07f, .65f, .07f, Gold, 3.75f); Box(g.x, g.y - .2f, .34f, .07f, .07f, Gold, 4.1f);
            });
            if (On(d, "stripped")) At("stripped", g => { Heap(g.x, g.y, .45f, .07f, .3f, 0x26262c, .02f); Heap(g.x + .25f, g.y - .12f, .25f, .09f, .16f, 0x202024, .03f, .6f); Box(g.x + .1f, g.y + .1f, .07f, .015f, .4f, Gold, .09f, .5f); });
            if (On(d, "quarter"))
            {
                int dress = Str(d, "quarter.treat") == "persecuted" ? 0xc8b040 : 0x2a7a7a;
                foreach (var id in Each(d, "quarter.homes")) Door((int)id, () => { Rod(-.95f, .05f, 1.46f, -.57f, .05f, 1.46f, .015f, DarkWood); Hanging(-.76f, .06f, .32f, .75f, dress, 1.45f); Box(-.76f, .09f, .32f, .09f, .015f, 0xf0e8d0, .95f); });
                if (On(d, "quarter.temple")) At("quarter", g => Level(g.x, g.y, () =>
                {
                    float x = g.x, y = g.y;
                    Box(x, y, 2.3f, .2f, 2.3f, Stone, -.1f); s.On("plaster", "#f4ecd4").At(P(x, y, 0), Turn(0, 0, 0)).Box(0, 0, 0, 2 * T, 1.4f * T, 2 * T); Box(x, y, 2.15f, .12f, 2.15f, PaleStone, 1.35f); Cyl(x, y, .88f, .25f, PaleStone, 1.45f, -1, 20);
                    s.Paint("#3a7a8a").At(P(x, y, 1.7f), Turn(0, 0, 0)).Turned(0, 0, 0, 20, .92f * T, 0, .9f * T, .25f * T, .72f * T, .6f * T, .4f * T, .85f * T, .1f * T, .98f * T, 0, 1 * T); Cone(x, y, .06f, .45f, Gold, 2.66f); Ball(x, y, .07f, Gold, 2.78f);
                    Box(x, y + 1.01f, .75f, 1.1f, .04f, PaleStone); Box(x, y + 1.03f, .55f, .95f, .04f, 0x2a4a5a); foreach (float dx in new[] { -.7f, .7f }) Box(x + dx, y + 1.01f, .22f, .5f, .04f, 0x2a3a5a, .6f);
                    Round(x - .5f, y - .5f, .8f); Round(x + .5f, y - .5f, .8f); Round(x - .5f, y + .5f, .8f); Round(x + .5f, y + .5f, .8f);
                }));
            }
            if (!On(d, "knights")) return;
            int c = Orders[(int)Num(d, "knights.colour") % 8];
            At("knights", g => Flag(g.x + 2.7f, g.y - 1, c, 3.2f, 1.9f));
            if (On(d, "knights.castle")) At("ordertower", g => Level(g.x, g.y, () =>
            {
                float x = g.x, y = g.y;
                Box(x, y, 2.2f, .5f, 2.2f, DarkStone, -.1f); Box(x, y, 1.9f, 3.4f, 1.9f, Stone); Box(x, y, 2.1f, .2f, 2.1f, DarkStone, 3.3f);
                foreach (float a in new[] { -.8f, 0, .8f }) foreach (int e in new[] { -1, 1 }) { Box(x + a, y + e * .93f, .36f, .35f, .22f, Stone, 3.5f); Box(x + e * .93f, y + a, .22f, .35f, .36f, Stone, 3.5f); }
                Box(x, y + 1.08f, .7f, 1.2f, .06f, DoorWood); Hanging(x, y + 1, .7f, 1.4f, c, 3, .25f);
                Flag(x, y, c, 5.2f, 1.7f); Round(x, y, 1.2f);
            }));
        }

        void Cloister(float x, float hy)
        {
            float y = hy - 1.6f;
            void W(float ax, float ay, float w, float d) { Box(ax, ay, w, .95f, d, Stone, -.1f); Box(ax, ay, w + .08f, .09f, d + .1f, DarkStone, .85f); for (float k = 0; k < Mathf.Max(w, d); k += .7f) Round(ax + (w > d ? k - w / 2 + .3f : 0), ay + (d > w ? k - d / 2 + .3f : 0), .35f); }
            W(x, y - 2.4f, 6, .25f); W(x - 1.7f, y + 2.4f, 2.6f, .25f); W(x + 2, y + 2.4f, 2, .25f); W(x - 3, y, .25f, 5); W(x + 3, y, .25f, 5);
            foreach (float dx in new[] { -.35f, .95f }) Box(x + dx, y + 2.4f, .32f, 1.35f, .32f, Stone, -.05f);
            Cottage(x - .8f, y - .8f, 3, 1.7f, 1.7f, 0xe8dcc0, RoofTile); Cottage(x - 2, y + 1, 1.2f, 1.4f, 1.1f, 0xe0d4b8, RoofTile);
            Level(x + 1.6f, y - 1.2f, () =>
            {
                Box(x + 1.6f, y - 1.2f, .85f, 3, .85f, Stone); Box(x + 1.6f, y - 1.2f, 1, .12f, 1, PaleStone, 2.95f); Cone(x + 1.6f, y - 1.2f, .72f, 1.15f, RoofTile, 3.05f, 8); Box(x + 1.6f, y - .77f, .38f, .6f, .04f, Dark, 2.1f);
                s.Paint("#d8b040").At(P(x + 1.6f, y - .8f, 2.25f), Turn(0, 0, 0)).Turned(0, 0, 0, 10, .14f * T, 0, .11f * T, .07f * T, .07f * T, .2f * T, 0, .24f * T);
                Round(x + 1.6f, y - 1.2f, .6f);
            });
            Patch(x, hy + 3, 6.2f, 2.8f, 0x7a5c3a, .015f);
            for (int r = 0; r < 4; r++) { Box(x, hy + 1.9f + r * .72f, 5.8f, .07f, .3f, 0x6a4c2e); for (int k = 0; k < 12; k++) Heap(x - 2.75f + k * .5f, hy + 1.9f + r * .72f, .14f, .12f, .14f, r % 2 == 0 ? 0x5a8a3a : 0x6f9a48, .11f); }
        }

        void Sacred(float x, float y, JToken q)
        {
            bool spoiled = On(q, "desecrated");
            int ribbons = (int)Num(q, "ribbons");
            string kind = Str(q, "kind");
            if (kind == "stones")
            {
                for (int k = 0; k < 7; k++)
                {
                    float a = k / 7f * Mathf.PI * 2, px = x + Mathf.Cos(a) * 2, py = y + Mathf.Sin(a) * 2;
                    s.On("rock", "#c8c4bc", .6f).At(P(px, py, spoiled ? .15f : -.2f), Turn(-a, 0, spoiled ? Mathf.PI / 2 : .05f * (k % 3 - 1))).Turned(0, 0, 0, 7, .34f * T, 0, .32f * T, .8f * T, .24f * T, 1.45f * T, .1f * T, 1.7f * T, 0, 1.72f * T);
                    Round(px, py, .35f);
                }
                Box(x, y, 1, .32f, .7f, DarkStone, -.02f, .2f);
            }
            else if (kind == "grove")
            {
                if (spoiled) { Stump(x, y); return; }
                Tree(x, y, 5, "oak_b");
                for (int k = 0; k < Math.Min(14, ribbons); k++) { float a = x + Mathf.Cos(k * 1.3f) * (.7f + .3f * (k % 3)), b = y + Mathf.Sin(k * 1.3f) * (.7f + .3f * (k % 3)); Hanging(a, b, .07f, .6f, Ribbons[k % 5], 2.2f + k % 3 * .15f); }
            }
            else
            {
                Cyl(x, y, 1, .05f, spoiled ? 0x5a4a3a : 0x4a8aa4, .02f, -1, 24); if (!spoiled) { Cyl(x + .1f, y, .7f, .01f, 0x3a7492, .07f, -1, 20); foreach (float r in new[] { .3f, .55f }) Hoop(x - .2f, y - .1f, r, .008f, 0xc0e0e8, .085f, true, 20); }
                for (int k = 0; k < 13; k++) Rock(x + Mathf.Cos(k * .483f) * 1.1f, y + Mathf.Sin(k * .483f) * 1.1f, .2f + .06f * (k % 3), 0x9a9488, .07f);
                if (!spoiled) for (int k = 0; k < Math.Min(8, ribbons); k++) Cyl(x + Mathf.Cos(k * .8f) * 1.55f, y + Mathf.Sin(k * .8f) * 1.55f, .08f, .1f, k % 2 == 1 ? 0xd8c090 : 0xb84a3a, 0, .13f);
                Round(x, y, .95f);
            }
            if (On(q, "banned") && !spoiled) Notice(x + 2.4f, y + 1.6f);
        }
    }
}
