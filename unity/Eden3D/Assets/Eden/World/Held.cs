// What people have in their hands and work at. Everything here is put together from rods, balls and blocks.
// Things that are made elsewhere (see Assets/Eden/Resources/Eden/Held/README.md) are looked for by name; until there is one, that hand is empty.
using System;
using System.Collections.Generic;
using UnityEngine;
using Object = UnityEngine.Object;

namespace GardenOfEden.World
{
    /// <summary>Builds one model out of simple shapes, each with a colour of its own.</summary>
    public class Make
    {
        readonly List<Vector3> v = new List<Vector3>(), n = new List<Vector3>(), c = new List<Vector3>();
        readonly List<int> t = new List<int>();
        readonly List<Vector2> of = new List<Vector2>();
        Vector3 col;
        float metal;   // 1 for iron and steel, 2 for brass: what a better make of the thing changes
        public Make Colour(string hex) { Vector4 q = Kit.Lin(hex); col = new Vector3(q.x, q.y, q.z); metal = hex == Things.Iron || hex == Things.Steel ? 1 : hex == Things.Brass ? 2 : 0; return this; }

        void Tri(int a, int b, int d)
        {
            if (Vector3.Dot(Vector3.Cross(v[b] - v[a], v[d] - v[a]), n[a] + n[b] + n[d]) < 0) { int e = b; b = d; d = e; }
            t.Add(a); t.Add(b); t.Add(d);
        }
        int Add(Vector3 p, Vector3 q) { v.Add(p); n.Add(q); c.Add(col); of.Add(new Vector2(metal, 0)); return v.Count - 1; }

        public Make Box(Vector3 mid, Vector3 size, Quaternion? turn = null)
        {
            var q = turn ?? Quaternion.identity;
            foreach (var d in new[] { Vector3.right, Vector3.left, Vector3.up, Vector3.down, Vector3.forward, Vector3.back })
            {
                Vector3 a = d.y != 0 ? Vector3.right : Vector3.up, b = Vector3.Cross(d, a);
                int k = v.Count;
                foreach (var s in new[] { new Vector2(-1, -1), new Vector2(-1, 1), new Vector2(1, 1), new Vector2(1, -1) })
                    Add(mid + q * Vector3.Scale(d + a * s.x + b * s.y, size * .5f), q * d);
                Tri(k, k + 1, k + 2); Tri(k, k + 2, k + 3);
            }
            return this;
        }

        /// <summary>A round bar from one point to another, as thick as this at either end.</summary>
        public Make Rod(Vector3 a, Vector3 b, float ra, float rb, int sides = 8, bool ends = true)
        {
            Vector3 u = (b - a).normalized, x = Vector3.Cross(u, Mathf.Abs(u.y) > .9f ? Vector3.right : Vector3.up).normalized, y = Vector3.Cross(u, x);
            float lean = (ra - rb) / Mathf.Max(1e-4f, (b - a).magnitude);
            int k = v.Count;
            for (int i = 0; i <= sides; i++)
            {
                float w = i * Mathf.PI * 2 / sides;
                var o = x * Mathf.Cos(w) + y * Mathf.Sin(w);
                var m = (o + u * lean).normalized;
                Add(a + o * ra, m); Add(b + o * rb, m);
            }
            for (int i = 0; i < sides; i++) { int j = k + i * 2; Tri(j, j + 1, j + 3); Tri(j, j + 3, j + 2); }
            if (!ends) return this;
            foreach (var e in new[] { 0, 1 })
            {
                float r = e == 0 ? ra : rb;
                if (r < 1e-4f) continue;
                var d = e == 0 ? -u : u;
                int m = Add(e == 0 ? a : b, d);
                for (int i = 0; i <= sides; i++) { float w = i * Mathf.PI * 2 / sides; Add((e == 0 ? a : b) + (x * Mathf.Cos(w) + y * Mathf.Sin(w)) * r, d); }
                for (int i = 0; i < sides; i++) Tri(m, m + 1 + i, m + 2 + i);
            }
            return this;
        }

        /// <summary>A line of bars, one after another.</summary>
        public Make Line(float r, params Vector3[] p) { for (int i = 0; i + 1 < p.Length; i++) Rod(p[i], p[i + 1], r, r, 6); return this; }

        /// <summary>A ball, or a loaf or an egg when it is not the same every way. From and to are parts of its height, for a bowl or a dome.</summary>
        public Make Ball(Vector3 mid, Vector3 r, float from = 0, float to = 1, int fine = 10)
        {
            int k = v.Count, up = Mathf.Max(3, Mathf.RoundToInt(fine * .6f * (to - from) + 1));
            for (int j = 0; j <= up; j++)
                for (int i = 0; i <= fine; i++)
                {
                    float b = Mathf.PI * (from + (to - from) * j / up), a = i * Mathf.PI * 2 / fine;
                    var d = new Vector3(Mathf.Sin(b) * Mathf.Cos(a), -Mathf.Cos(b), Mathf.Sin(b) * Mathf.Sin(a));
                    Add(mid + Vector3.Scale(d, r), new Vector3(d.x / r.x, d.y / r.y, d.z / r.z).normalized);
                }
            for (int j = 0; j < up; j++) for (int i = 0; i < fine; i++) { int q = k + j * (fine + 1) + i; Tri(q, q + 1, q + fine + 2); Tri(q, q + fine + 2, q + fine + 1); }
            return this;
        }
        public Make Ball(Vector3 mid, float r) => Ball(mid, Vector3.one * r);

        public Mesh Done(string name)
        {
            var m = new Mesh { name = name };
            m.SetVertices(v); m.SetNormals(n); m.SetUVs(0, of); m.SetUVs(1, c); m.SetTriangles(t, 0);
            m.UploadMeshData(true);
            return m;
        }
    }

    /// <summary>
    /// The things themselves. A thing for one hand is made with the palm at its middle, up along the thumb and ahead past the knuckles; a tool on a
    /// long shaft with the shaft's end at its middle and the head up; a thing carried in both arms round the point between the hands; and what
    /// people work at stands on the ground before them.
    /// </summary>
    public static class Things
    {
        public const string Iron = "#7d838f", Steel = "#aab2bd", Brass = "#d9a441";
        const string Wood = "#a8784a", Dark = "#6b4a30", Pale = "#d9b98a", Cloth = "#e9dcc0", Sacking = "#c2a574", Paper = "#f1e4c3", Clay = "#c07a52", Red = "#b8453c", Blue = "#4a6fa8", Green = "#6f9a4e", Straw = "#e0c070";
        static Vector3 V(float x, float y, float z) => new Vector3(x, y, z);

        /// <summary>How long the shaft is, for tools held in both hands.</summary>
        public static readonly Dictionary<string, float> Shaft = new Dictionary<string, float> { ["hoe"] = 1.45f, ["pick"] = .95f, ["rake"] = 1.65f, ["broom"] = 1.45f, ["shovel"] = 1.3f, ["staff"] = 1.7f, ["magestaff"] = 1.75f, ["crook"] = 1.65f, ["rod"] = 2.3f, ["banner"] = 2.5f, ["standard"] = 2.7f, ["scythe"] = 1.6f, ["axe"] = .9f, ["spear"] = 2f, ["lance"] = 2.6f, ["plank"] = 2.2f };
        /// <summary>Carried before the body in both arms.</summary>
        public static readonly HashSet<string> Arms = new HashSet<string> { "basket", "pot", "tray", "chest", "washing", "net", "cloth", "baby", "lute", "logs", "openbook", "openscroll" };
        /// <summary>What someone else has to make: looked for among the models that were added.</summary>
        public static readonly HashSet<string> Added = new HashSet<string> { "sword", "spear", "lance", "bow", "axe", "dagger", "mace", "club", "whip", "scythe", "shield", "crossbow" };

        static readonly Dictionary<string, Mesh> had = new Dictionary<string, Mesh>();
        static Material paint, glow, clan;
        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.SubsystemRegistration)]
        static void Forget() { had.Clear(); paint = glow = clan = null; }

        public static Material Paint { get { if (paint == null) { paint = Kit.New("EdenKit"); paint.enableInstancing = true; paint.SetVector("_Color", Vector4.one); paint.SetVector("_Emis", Vector4.zero); paint.SetVector("_Paint", new Vector4(0, 0, .45f, .44f)); } return paint; } }
        /// <summary>For flames, hot iron and a mage's stone.</summary>
        public static Material Glow { get { if (glow == null) { glow = Kit.New("EdenKit"); glow.enableInstancing = true; glow.SetVector("_Color", Vector4.one); glow.SetVector("_Emis", new Vector4(.55f, .30f, .10f, 0)); glow.SetVector("_Paint", new Vector4(0, 0, .45f, .44f)); } return glow; } }

        /// <summary>For an orc's standard, which is painted: cloth, wood, rope and iron in one picture (Tools/villager/standard.py).</summary>
        public static Material Clan { get { if (clan == null) { clan = Kit.New("EdenStandard"); clan.SetTexture("_Col", Kit.Pic("standard_c")); clan.SetTexture("_Nm", Kit.Pic("standard_n")); } return clan; } }

        public static Mesh Get(string name)
        {
            if (!had.TryGetValue(name, out var m)) had[name] = m = Build(name);
            return m;
        }

        static Mesh Build(string name)
        {
            if (name == "standard") { var p = Pack.Load("standard"); return p.Mesh(p.head["meshes"][0]); }
            var o = new Make();
            switch (name)
            {
                // ---- for one hand
                case "hammer":
                    o.Colour(Wood).Rod(V(0, -.12f, 0), V(0, .26f, 0), .016f, .014f);
                    o.Colour(Iron).Box(V(0, .27f, .01f), V(.062f, .066f, .15f)).Colour(Steel).Box(V(0, .27f, .09f), V(.07f, .074f, .02f));
                    break;
                case "saw":
                    // a joiner's frame saw, held at one side of its frame
                    o.Colour(Wood).Box(V(0, 0, .02f), V(.03f, .30f, .035f)).Box(V(0, 0, .62f), V(.03f, .30f, .035f)).Box(V(0, .02f, .32f), V(.022f, .03f, .58f));
                    o.Colour(Pale).Line(.006f, V(0, .14f, .02f), V(0, .14f, .62f));
                    o.Colour(Steel).Box(V(0, -.145f, .32f), V(.006f, .036f, .60f));
                    break;
                case "mug":
                    o.Colour(Wood).Rod(V(0, -.07f, .055f), V(0, .07f, .055f), .048f, .044f, 10).Colour(Iron).Rod(V(0, -.045f, .055f), V(0, -.03f, .055f), .050f, .050f, 10).Rod(V(0, .035f, .055f), V(0, .05f, .055f), .048f, .048f, 10);
                    o.Colour("#fff6df").Ball(V(0, .07f, .055f), V(.042f, .022f, .042f), .5f, 1, 8).Colour(Dark).Line(.009f, V(0, .045f, .015f), V(0, .035f, -.02f), V(0, -.03f, -.02f), V(0, -.045f, .015f));
                    break;
                case "bottle":
                    o.Colour("#5d8a5a").Rod(V(0, -.09f, .03f), V(0, .05f, .03f), .036f, .036f).Rod(V(0, .05f, .03f), V(0, .09f, .03f), .036f, .013f).Rod(V(0, .09f, .03f), V(0, .14f, .03f), .013f, .013f).Colour(Pale).Rod(V(0, .135f, .03f), V(0, .165f, .03f), .011f, .013f);
                    break;
                case "flask":
                    o.Colour(Dark).Ball(V(0, -.02f, .04f), V(.05f, .085f, .03f)).Rod(V(0, .05f, .04f), V(0, .085f, .04f), .014f, .016f).Colour(Pale).Rod(V(0, .085f, .04f), V(0, .105f, .04f), .012f, .012f);
                    break;
                case "bowl":
                    o.Colour(Wood).Ball(V(0, .055f, .06f), V(.085f, .06f, .085f), 0, .5f, 12).Colour("#d98f4a").Rod(V(0, .035f, .06f), V(0, .043f, .06f), .076f, .076f, 12);
                    break;
                case "bread":
                    o.Colour("#d79a55").Ball(V(0, 0, .055f), V(.05f, .045f, .09f)).Colour("#f3d59c").Box(V(0, .040f, .03f), V(.05f, .012f, .012f)).Box(V(0, .042f, .06f), V(.05f, .012f, .012f)).Box(V(0, .038f, .09f), V(.05f, .012f, .012f));
                    break;
                case "scroll":
                    o.Colour(Paper).Rod(V(0, -.12f, .025f), V(0, .12f, .025f), .024f, .024f).Colour(Dark).Rod(V(0, -.145f, .025f), V(0, .145f, .025f), .009f, .009f).Colour(Red).Rod(V(0, -.012f, .025f), V(0, .012f, .025f), .027f, .027f);
                    break;
                case "book":
                    o.Colour(Red).Box(V(-.03f, .01f, .07f), V(.012f, .23f, .16f)).Box(V(.03f, .01f, .07f), V(.012f, .23f, .16f)).Box(V(0, .01f, -.006f), V(.06f, .23f, .012f)).Colour(Paper).Box(V(0, .01f, .07f), V(.05f, .21f, .145f)).Colour(Brass).Box(V(-.037f, .01f, .07f), V(.004f, .05f, .05f));
                    break;
                case "ledger":
                    o.Colour(Dark).Box(V(-.02f, .01f, .08f), V(.010f, .27f, .19f)).Box(V(.02f, .01f, .08f), V(.010f, .27f, .19f)).Box(V(0, .01f, -.01f), V(.05f, .27f, .012f)).Colour(Paper).Box(V(0, .01f, .08f), V(.032f, .25f, .175f));
                    break;
                case "quill":
                    o.Colour(Dark).Rod(V(0, -.05f, .03f), V(0, .02f, .02f), .002f, .004f, 5).Colour("#ffffff").Rod(V(0, .02f, .02f), V(0, .17f, -.02f), .004f, .002f, 5).Box(V(0, .10f, 0), V(.004f, .13f, .035f), Quaternion.Euler(-14, 0, 0));
                    break;
                case "needle":
                    o.Colour(Steel).Rod(V(0, -.02f, .03f), V(0, .05f, .03f), .0025f, .0025f, 5).Colour(Red).Line(.002f, V(0, -.02f, .03f), V(.02f, -.10f, .02f), V(.0f, -.18f, .05f));
                    break;
                case "candle":
                    o.Colour("#fff4d8").Rod(V(0, -.05f, .02f), V(0, .13f, .02f), .017f, .015f).Colour(Brass).Rod(V(0, -.06f, .02f), V(0, -.045f, .02f), .05f, .05f, 10);
                    break;
                case "candle*": o.Colour("#ffd27a").Ball(V(0, .165f, .02f), V(.012f, .034f, .012f), 0, 1, 7); break;
                case "torch":
                    o.Colour(Wood).Rod(V(0, -.24f, 0), V(0, .30f, 0), .016f, .022f).Colour(Dark).Rod(V(0, .26f, 0), V(0, .38f, 0), .034f, .042f);
                    break;
                case "torch*": o.Colour("#ff9a3a").Ball(V(0, .45f, 0), V(.055f, .13f, .055f), 0, 1, 8).Colour("#ffe08a").Ball(V(0, .42f, 0), V(.036f, .08f, .036f), 0, 1, 8); break;
                case "lantern":
                    o.Colour(Dark).Line(.006f, V(0, 0, .03f), V(0, -.05f, .03f)).Rod(V(0, -.05f, .03f), V(0, -.09f, .03f), .012f, .062f).Rod(V(0, -.27f, .03f), V(0, -.25f, .03f), .062f, .062f);
                    foreach (var q in new[] { V(1, 0, 1), V(1, 0, -1), V(-1, 0, 1), V(-1, 0, -1) }) o.Rod(V(0, -.26f, .03f) + q * .040f, V(0, -.08f, .03f) + q * .040f, .006f, .006f, 5);
                    break;
                case "lantern*": o.Colour("#ffd98a").Rod(V(0, -.245f, .03f), V(0, -.095f, .03f), .036f, .036f); break;
                case "bell":
                    o.Colour(Wood).Rod(V(0, -.04f, 0), V(0, .09f, 0), .015f, .018f).Colour(Brass).Rod(V(0, .09f, 0), V(0, .12f, 0), .022f, .046f, 10).Rod(V(0, .12f, 0), V(0, .20f, 0), .046f, .062f, 10).Rod(V(0, .20f, 0), V(0, .225f, 0), .062f, .085f, 10).Colour(Iron).Ball(V(0, .23f, 0), .018f);
                    break;
                case "cross": o.Colour(Brass).Box(V(0, .10f, 0), V(.028f, .38f, .028f)).Box(V(0, .19f, 0), V(.028f, .028f, .20f)); break;
                case "purse": o.Colour("#8a5a36").Ball(V(0, -.05f, .04f), V(.05f, .055f, .045f)).Rod(V(0, -.01f, .04f), V(0, .03f, .04f), .016f, .03f).Colour(Brass).Rod(V(0, -.004f, .04f), V(0, .006f, .04f), .019f, .019f); break;
                case "coin": o.Colour(Brass).Rod(V(-.004f, 0, .06f), V(.004f, 0, .06f), .022f, .022f, 10); break;
                case "bucket":
                    o.Colour(Dark).Line(.005f, V(0, 0, 0), V(.10f, -.05f, 0), V(.13f, -.17f, 0)).Line(.005f, V(0, 0, 0), V(-.10f, -.05f, 0), V(-.13f, -.17f, 0));
                    o.Colour(Wood).Rod(V(0, -.42f, 0), V(0, -.16f, 0), .105f, .135f, 12).Colour(Iron).Rod(V(0, -.38f, 0), V(0, -.36f, 0), .112f, .114f, 12).Rod(V(0, -.21f, 0), V(0, -.19f, 0), .133f, .135f, 12).Colour("#7fb4d8").Rod(V(0, -.18f, 0), V(0, -.155f, 0), .12f, .12f, 12);
                    break;
                case "fish": o.Colour("#8fa9b8").Ball(V(0, -.14f, .01f), V(.026f, .15f, .05f)).Box(V(0, .0f, .01f), V(.008f, .07f, .09f)).Colour("#dfe8ea").Ball(V(0, -.15f, .03f), V(.024f, .12f, .035f)); break;
                case "ball0": o.Colour(Red).Ball(Vector3.zero, .042f); break;
                case "ball1": o.Colour(Brass).Ball(Vector3.zero, .042f); break;
                case "ball2": o.Colour(Blue).Ball(Vector3.zero, .042f); break;
                case "ladle": o.Colour(Wood).Rod(V(0, .10f, 0), V(0, -.40f, .06f), .012f, .012f).Ball(V(0, -.42f, .06f), V(.045f, .04f, .045f), 0, .55f, 10); break;
                case "tongs": o.Colour(Iron).Rod(V(-.02f, 0, -.05f), V(.012f, .0f, .30f), .008f, .008f, 5).Rod(V(.02f, 0, -.05f), V(-.012f, .0f, .30f), .008f, .008f, 5); break;
                case "tongs*": o.Colour("#ff8a3a").Box(V(0, 0, .40f), V(.03f, .03f, .24f)); break;
                case "pipe": o.Colour(Pale).Rod(V(0, .10f, .0f), V(0, -.26f, .05f), .011f, .015f); break;
                case "coal": o.Colour(Dark).Box(Vector3.zero, Vector3.one * .02f); break;
                // ---- on a shaft
                case "hoe": Pole(o, name).Colour(Iron).Rod(V(0, 1.42f, 0), V(0, 1.45f, .10f), .012f, .010f, 6).Box(V(0, 1.37f, .13f), V(.17f, .16f, .010f), Quaternion.Euler(-14, 0, 0)); break;
                case "pick":
                    Pole(o, name, .019f);
                    o.Colour(Iron).Box(V(0, .92f, 0), V(.05f, .06f, .10f)).Rod(V(0, .925f, .04f), V(0, .90f, .20f), .020f, .015f, 6).Rod(V(0, .90f, .20f), V(0, .84f, .32f), .015f, .004f, 6).Rod(V(0, .925f, -.04f), V(0, .90f, -.20f), .020f, .015f, 6).Rod(V(0, .90f, -.20f), V(0, .84f, -.32f), .015f, .004f, 6);
                    break;
                case "rake":
                    Pole(o, name).Colour(Wood).Box(V(0, 1.65f, 0), V(.46f, .035f, .04f));
                    for (int i = -4; i <= 4; i++) o.Rod(V(i * .054f, 1.65f, .01f), V(i * .054f, 1.63f, .10f), .009f, .006f, 5);
                    break;
                case "broom":
                    Pole(o, name).Colour(Straw).Rod(V(0, 1.18f, 0), V(0, 1.26f, 0), .022f, .045f).Rod(V(0, 1.26f, 0), V(0, 1.52f, 0), .045f, .11f).Colour(Red).Rod(V(0, 1.23f, 0), V(0, 1.255f, 0), .042f, .048f);
                    break;
                case "shovel": Pole(o, name).Colour(Iron).Box(V(0, 1.38f, .01f), V(.19f, .26f, .012f)).Rod(V(0, 1.22f, 0), V(0, 1.30f, .01f), .020f, .014f, 6); break;
                case "plank": o.Colour(Wood).Box(V(0, 1.1f, 0), V(.16f, 2.2f, .03f)); break;
                case "staff": o.Colour(Wood).Line(.017f, V(0, 0, 0), V(.008f, .6f, .006f), V(-.006f, 1.2f, 0), V(.0f, 1.7f, .004f)).Ball(V(0, 1.7f, .004f), V(.028f, .036f, .028f)); break;
                case "magestaff":
                    o.Colour(Dark).Line(.018f, V(0, 0, 0), V(.010f, .55f, .008f), V(-.008f, 1.1f, 0), V(.0f, 1.48f, .0f));
                    // four fingers of wood that hold the stone
                    foreach (var q in new[] { V(1, 0, 0), V(-1, 0, 0), V(0, 0, 1), V(0, 0, -1) }) o.Line(.009f, V(0, 1.46f, 0), V(0, 1.55f, 0) + q * .068f, V(0, 1.66f, 0) + q * .058f, V(0, 1.73f, 0) + q * .026f);
                    o.Colour(Brass).Rod(V(0, 1.42f, 0), V(0, 1.46f, 0), .026f, .030f);
                    break;
                case "magestaff*": o.Colour("#8fd6ff").Rod(V(0, 1.53f, 0), V(0, 1.61f, 0), .006f, .042f, 6).Rod(V(0, 1.61f, 0), V(0, 1.75f, 0), .042f, .002f, 6); break;
                case "motes": o.Colour("#ffffff"); for (int i = 0; i < 7; i++) { float w = i * 2.4f; o.Ball(V(Mathf.Cos(w) * .11f, (i - 3) * .06f, Mathf.Sin(w) * .11f), Vector3.one * (.005f + .002f * (i % 3)), 0, 1, 5); } break;
                case "crook": o.Colour(Wood).Line(.017f, V(0, 0, 0), V(0, 1.45f, 0), V(0, 1.58f, .03f), V(0, 1.65f, .10f), V(0, 1.62f, .18f), V(0, 1.53f, .20f), V(0, 1.47f, .16f)); break;
                case "rod": o.Colour(Pale).Rod(V(0, 0, 0), V(0, 1.2f, 0), .015f, .010f, 6).Rod(V(0, 1.2f, 0), V(0, 2.3f, -.05f), .010f, .003f, 6).Colour(Dark).Rod(V(0, .1f, 0), V(0, .36f, 0), .018f, .018f, 6); break;
                case "line": o.Colour("#e8eef2").Rod(V(0, 0, 0), V(0, -1.7f, 0), .002f, .002f, 4).Colour(Red).Ball(V(0, -1.7f, 0), .03f); break;
                case "banner": o.Colour(Wood).Rod(V(0, 0, 0), V(0, 2.5f, 0), .018f, .015f).Colour(Brass).Ball(V(0, 2.53f, 0), .035f).Colour(Wood).Rod(V(-.02f, 2.36f, 0), V(.62f, 2.36f, 0), .010f, .010f, 6); break;
                case "flag": o.Colour("#ffffff").Box(V(.32f, 1.92f, 0), V(.56f, .86f, .008f)).Box(V(.32f, 1.46f, 0), V(.30f, .10f, .008f)); break;
                // ---- in both arms: round the point between the hands
                case "sack":
                    o.Colour(Sacking).Ball(V(0, 0, 0), V(.19f, .27f, .16f), 0, 1, 12).Rod(V(0, .23f, 0), V(0, .31f, 0), .055f, .085f, 9).Colour(Dark).Rod(V(0, .235f, 0), V(0, .255f, 0), .062f, .062f, 9);
                    break;
                case "basket":
                    o.Colour(Straw).Rod(V(0, -.12f, 0), V(0, .08f, 0), .13f, .18f, 14).Colour(Wood).Rod(V(0, .07f, 0), V(0, .10f, 0), .19f, .19f, 14).Rod(V(0, -.05f, 0), V(0, -.035f, 0), .155f, .158f, 14);
                    o.Colour(Green).Ball(V(.05f, .11f, .03f), V(.07f, .06f, .07f)).Ball(V(-.07f, .10f, .05f), V(.06f, .06f, .06f)).Colour(Red).Ball(V(.0f, .12f, -.07f), .05f).Ball(V(-.08f, .115f, -.05f), .045f).Colour(Brass).Ball(V(.09f, .11f, -.05f), .045f);
                    break;
                case "washing":
                    o.Colour(Straw).Rod(V(0, -.12f, 0), V(0, .08f, 0), .13f, .18f, 14).Colour(Wood).Rod(V(0, .07f, 0), V(0, .10f, 0), .19f, .19f, 14).Colour("#ffffff").Ball(V(.03f, .10f, .02f), V(.13f, .09f, .12f)).Colour(Blue).Ball(V(-.08f, .11f, -.05f), V(.08f, .06f, .07f));
                    break;
                case "pot": o.Colour(Clay).Ball(V(0, -.01f, 0), V(.15f, .15f, .15f), .08f, .86f, 14).Rod(V(0, .12f, 0), V(0, .19f, 0), .072f, .092f, 12).Colour("#f1ddb2").Rod(V(0, .02f, 0), V(0, .05f, 0), .153f, .150f, 14); break;
                case "tray":
                    o.Colour(Wood).Box(V(0, -.02f, .02f), V(.46f, .022f, .30f)).Box(V(0, .0f, .175f), V(.46f, .04f, .016f)).Box(V(0, .0f, -.135f), V(.46f, .04f, .016f)).Box(V(.236f, 0, .02f), V(.016f, .04f, .32f)).Box(V(-.236f, 0, .02f), V(.016f, .04f, .32f));
                    o.Colour("#d79a55").Ball(V(-.13f, .03f, .06f), V(.07f, .045f, .05f)).Ball(V(-.12f, .03f, -.05f), V(.07f, .045f, .05f)).Ball(V(.02f, .03f, .02f), V(.06f, .045f, .07f)).Colour(Dark).Rod(V(.14f, -.01f, .06f), V(.14f, .09f, .06f), .036f, .034f).Rod(V(.15f, -.01f, -.05f), V(.15f, .09f, -.05f), .036f, .034f);
                    break;
                case "chest": o.Colour(Wood).Box(V(0, -.04f, .04f), V(.44f, .22f, .28f)).Colour(Dark).Box(V(0, .10f, .04f), V(.46f, .06f, .30f)).Colour(Brass).Box(V(0, .06f, .19f), V(.05f, .07f, .012f)).Colour(Iron).Box(V(.15f, -.01f, .04f), V(.03f, .30f, .305f)).Box(V(-.15f, -.01f, .04f), V(.03f, .30f, .305f)); break;
                case "net":
                    o.Colour("#b9b08a");
                    for (int i = 0; i <= 6; i++) { float x = (i - 3) * .06f; o.Line(.004f, V(x, .02f, .02f), V(x * 1.4f, -.18f, .08f), V(x * .9f, -.42f, .04f), V(x * .3f, -.56f, .0f)); }
                    for (int j = 1; j <= 4; j++) { float w = .18f * (1.25f - Mathf.Abs(j - 1.6f) * .28f), y = -.12f * j; o.Line(.004f, V(-w, y, .06f), V(0, y - .02f, .10f), V(w, y, .06f)); }
                    o.Colour(Pale).Ball(V(-.16f, .02f, .02f), .025f).Ball(V(0, .025f, .02f), .025f).Ball(V(.16f, .02f, .02f), .025f);
                    break;
                case "cloth": o.Colour("#ffffff").Box(V(0, .0f, .02f), V(.40f, .06f, .24f)).Box(V(0, -.15f, .15f), V(.36f, .30f, .012f)).Rod(V(-.21f, .045f, .02f), V(.21f, .045f, .02f), .045f, .045f, 9); break;
                case "baby": o.Colour(Cloth).Ball(V(0, .0f, .02f), V(.20f, .085f, .10f), 0, 1, 12).Colour("#f3c9a8").Ball(V(-.17f, .055f, .04f), .062f).Colour(Cloth).Ball(V(-.185f, .06f, .025f), V(.068f, .070f, .066f), 0, 1, 10).Colour("#f3c9a8").Ball(V(-.165f, .062f, .062f), .042f); break;
                case "lute":
                    o.Colour("#b9743a").Ball(V(.11f, -.05f, .0f), V(.17f, .145f, .075f), 0, 1, 14).Colour("#e2b06c").Ball(V(.11f, -.05f, .030f), V(.155f, .13f, .055f), 0, 1, 14).Colour(Dark).Rod(V(.10f, -.045f, .080f), V(.10f, -.045f, .088f), .036f, .036f, 12);
                    o.Rod(V(-.03f, .03f, .05f), V(-.40f, .20f, .05f), .020f, .016f, 6).Box(V(-.45f, .19f, .03f), V(.10f, .035f, .03f), Quaternion.Euler(0, 0, 40)).Colour(Paper);
                    for (int i = -1; i <= 1; i++) o.Line(.0022f, V(.20f, -.095f + i * .012f, .092f), V(-.40f, .215f + i * .008f, .072f));
                    break;
                case "logs": o.Colour("#8a6240").Rod(V(-.24f, -.03f, 0), V(.24f, -.03f, 0), .05f, .05f).Rod(V(-.22f, -.03f, .10f), V(.24f, -.03f, .10f), .05f, .05f).Rod(V(-.24f, .06f, .05f), V(.22f, .06f, .05f), .05f, .05f).Colour(Pale).Rod(V(-.242f, .06f, .05f), V(-.236f, .06f, .05f), .04f, .04f).Rod(V(.242f, -.03f, 0), V(.246f, -.03f, 0), .04f, .04f); break;
                case "openbook":
                    foreach (int s in new[] { -1, 1 }) o.Colour(Red).Box(V(s * .10f, -.012f, .02f), V(.20f, .010f, .26f), Quaternion.Euler(0, 0, s * 12)).Colour(Paper).Box(V(s * .095f, .008f, .02f), V(.18f, .026f, .24f), Quaternion.Euler(0, 0, s * 12)).Colour(Dark).Box(V(s * .095f, .0225f, .04f), V(.13f, .002f, .008f), Quaternion.Euler(0, 0, s * 12)).Box(V(s * .095f, .0225f, .0f), V(.13f, .002f, .008f), Quaternion.Euler(0, 0, s * 12));
                    break;
                case "openscroll":
                    o.Colour(Paper).Box(V(0, 0, .0f), V(.24f, .36f, .004f)).Rod(V(-.13f, .18f, 0), V(.13f, .18f, 0), .020f, .020f).Rod(V(-.13f, -.18f, 0), V(.13f, -.18f, 0), .020f, .020f).Colour(Dark).Rod(V(-.16f, .18f, 0), V(.16f, .18f, 0), .008f, .008f).Rod(V(-.16f, -.18f, 0), V(.16f, -.18f, 0), .008f, .008f);
                    for (int i = 0; i < 6; i++) o.Box(V(0, .11f - i * .042f, 0), V(.17f - i % 3 * .02f, .008f, .007f));
                    o.Colour(Red).Ball(V(.07f, -.14f, 0), V(.018f, .018f, .008f));
                    break;
                // ---- worked at, on the ground before them
                case "anvil":
                    o.Colour("#8a6240").Rod(V(0, 0, .62f), V(0, .48f, .62f), .20f, .18f, 12).Colour(Iron).Box(V(0, .52f, .62f), V(.26f, .08f, .20f)).Box(V(0, .60f, .62f), V(.13f, .10f, .12f)).Box(V(0, .70f, .62f), V(.34f, .11f, .15f)).Rod(V(-.16f, .715f, .62f), V(-.38f, .735f, .62f), .055f, .008f).Colour(Steel).Box(V(0, .757f, .62f), V(.33f, .006f, .14f));
                    break;
                case "bench":
                    o.Colour(Wood).Box(V(0, .74f, .62f), V(1.15f, .07f, .44f)); foreach (var q in new[] { V(.5f, 0, .46f), V(-.5f, 0, .46f), V(.5f, 0, .78f), V(-.5f, 0, .78f) }) o.Rod(q, q + V(0, .72f, 0), .035f, .03f, 6);
                    o.Colour(Pale).Box(V(.02f, .795f, .56f), V(.62f, .035f, .15f)).Box(V(-.36f, .79f, .74f), V(.22f, .03f, .09f)).Colour(Dark).Rod(V(.36f, .775f, .74f), V(.36f, .86f, .74f), .04f, .045f);
                    break;
                case "trestle":
                    o.Colour(Dark); foreach (var x in new[] { -.40f, .40f }) o.Rod(V(x, 0, .42f), V(x, .74f, .56f), .024f, .024f, 6).Rod(V(x, 0, .82f), V(x, .74f, .68f), .024f, .024f, 6).Box(V(x, .72f, .62f), V(.05f, .05f, .34f));
                    o.Colour(Pale).Box(V(.02f, .765f, .62f), V(1.30f, .045f, .20f)).Colour("#f3dcae").Box(V(.15f, .02f, .60f), V(.26f, .03f, .20f));
                    break;
                case "table":
                    o.Colour(Wood).Box(V(0, .80f, .58f), V(1.0f, .055f, .52f)); foreach (var q in new[] { V(.44f, 0, .38f), V(-.44f, 0, .38f), V(.44f, 0, .78f), V(-.44f, 0, .78f) }) o.Rod(q, q + V(0, .78f, 0), .03f, .03f, 6);
                    o.Colour("#f6e6c4").Ball(V(0, .85f, .52f), V(.17f, .055f, .12f)).Colour("#d79a55").Ball(V(.32f, .86f, .66f), V(.10f, .06f, .07f)).Ball(V(-.33f, .86f, .64f), V(.10f, .06f, .07f)).Colour("#ffffff").Box(V(0, .83f, .55f), V(.55f, .004f, .34f));
                    break;
                case "cauldron":
                    o.Colour("#4a4d55").Ball(V(0, .52f, .60f), V(.23f, .22f, .23f), .02f, .78f, 14).Rod(V(0, .66f, .60f), V(0, .70f, .60f), .19f, .215f, 14).Colour("#c9843f").Rod(V(0, .63f, .60f), V(0, .665f, .60f), .185f, .185f, 14).Colour(Dark);
                    foreach (var q in new[] { V(.24f, 0, .46f), V(-.24f, 0, .46f), V(0, 0, .90f) }) o.Rod(q, V(0, .42f, .60f) + (q - V(0, 0, .60f)) * .72f, .016f, .016f, 6);
                    o.Colour("#8a6240").Rod(V(-.2f, .05f, .52f), V(.2f, .05f, .68f), .035f, .035f).Rod(V(-.2f, .05f, .70f), V(.18f, .05f, .52f), .035f, .035f);
                    break;
                case "cauldron*": o.Colour("#ff9a3a").Ball(V(.02f, .14f, .60f), V(.10f, .15f, .10f), 0, 1, 8).Ball(V(-.08f, .11f, .57f), V(.06f, .11f, .06f), 0, 1, 8).Ball(V(.10f, .10f, .64f), V(.06f, .10f, .06f), 0, 1, 8); break;
                case "tub":
                    o.Colour(Wood).Rod(V(0, 0, .52f), V(0, .27f, .52f), .29f, .33f, 16).Colour(Iron).Rod(V(0, .05f, .52f), V(0, .075f, .52f), .300f, .303f, 16).Rod(V(0, .20f, .52f), V(0, .225f, .52f), .324f, .327f, 16).Colour("#a9d4ea").Rod(V(0, .262f, .52f), V(0, .276f, .52f), .30f, .30f, 16);
                    o.Colour("#ffffff").Ball(V(.12f, .275f, .62f), V(.09f, .03f, .07f)).Ball(V(-.14f, .275f, .46f), V(.07f, .03f, .08f)).Colour(Pale).Box(V(0, .34f, .56f), V(.24f, .42f, .03f), Quaternion.Euler(58, 0, 0));
                    break;
                case "stool": o.Colour(Wood).Rod(V(0, .40f, -.06f), V(0, .445f, -.06f), .17f, .18f, 12); foreach (var q in new[] { V(.13f, 0, .06f), V(-.13f, 0, .06f), V(0, 0, -.22f) }) o.Colour(Dark).Rod(q, V(q.x * .7f, .41f, -.06f + (q.z + .06f) * .7f), .018f, .022f, 6); break;
                case "loom":
                    o.Colour(Wood).Box(V(-.46f, .75f, .62f), V(.06f, 1.5f, .07f)).Box(V(.46f, .75f, .62f), V(.06f, 1.5f, .07f)).Rod(V(-.5f, 1.44f, .62f), V(.5f, 1.44f, .62f), .04f, .04f).Rod(V(-.5f, .62f, .56f), V(.5f, .62f, .56f), .045f, .045f).Box(V(-.46f, .05f, .55f), V(.07f, .1f, .5f)).Box(V(.46f, .05f, .55f), V(.07f, .1f, .5f));
                    o.Colour(Paper); for (int i = -9; i <= 9; i++) o.Line(.004f, V(i * .042f, .64f, .56f), V(i * .042f, 1.44f, .62f));
                    o.Colour(Red).Box(V(0, .74f, .565f), V(.80f, .20f, .014f)).Colour(Blue).Box(V(0, .88f, .575f), V(.80f, .07f, .014f)).Colour(Brass).Box(V(0, .93f, .58f), V(.80f, .03f, .014f));
                    break;
                case "wheel": o.Colour(Wood).Rod(V(0, .06f, .44f), V(0, .13f, .44f), .30f, .30f, 16).Colour(Dark).Rod(V(0, .1f, .44f), V(0, .60f, .44f), .035f, .035f).Colour(Pale).Rod(V(0, .60f, .44f), V(0, .635f, .44f), .17f, .17f, 14).Colour(Clay).Ball(V(0, .75f, .44f), V(.095f, .13f, .095f), .1f, .9f, 12); break;
                case "desk":
                    o.Colour(Wood).Box(V(0, .70f, .50f), V(.86f, .045f, .46f)); foreach (var q in new[] { V(.38f, 0, .34f), V(-.38f, 0, .34f), V(.38f, 0, .68f), V(-.38f, 0, .68f) }) o.Rod(q, q + V(0, .68f, 0), .026f, .026f, 6);
                    o.Colour(Paper).Box(V(.04f, .727f, .42f), V(.26f, .008f, .20f)).Colour(Dark).Rod(V(.26f, .72f, .58f), V(.26f, .78f, .58f), .028f, .022f).Colour(Red).Box(V(-.28f, .755f, .52f), V(.17f, .065f, .22f));
                    break;
                case "counter":
                    o.Colour(Wood).Box(V(0, .84f, .60f), V(1.3f, .05f, .52f)); foreach (var q in new[] { V(.58f, 0, .40f), V(-.58f, 0, .40f), V(.58f, 0, .80f), V(-.58f, 0, .80f) }) o.Rod(q, q + V(0, .82f, 0), .03f, .03f, 6);
                    o.Colour(Red).Box(V(0, .60f, .865f), V(1.3f, .44f, .012f)).Colour(Cloth).Box(V(0, .39f, .867f), V(1.3f, .05f, .014f));
                    o.Colour(Straw).Rod(V(-.42f, .865f, .62f), V(-.42f, .96f, .62f), .13f, .17f, 12).Rod(V(.0f, .865f, .64f), V(.0f, .96f, .64f), .13f, .17f, 12).Rod(V(.42f, .865f, .62f), V(.42f, .96f, .62f), .13f, .17f, 12);
                    for (int i = 0; i < 5; i++) { float w = i * 1.257f, x = Mathf.Cos(w) * .08f, z = Mathf.Sin(w) * .08f; o.Colour(Red).Ball(V(-.42f + x, .98f, .62f + z), .05f).Colour(Green).Ball(V(x, .98f, .64f + z), .055f).Colour(Brass).Ball(V(.42f + x, .98f, .62f + z), .048f); }
                    break;
                case "stump": o.Colour("#8a6240").Rod(V(0, 0, .74f), V(0, .42f, .74f), .24f, .21f, 12).Colour(Pale).Rod(V(0, .42f, .74f), V(0, .425f, .74f), .19f, .19f, 12).Rod(V(-.05f, .42f, .74f), V(-.05f, .74f, .74f), .075f, .075f, 8).Colour("#8a6240").Rod(V(.44f, .06f, .55f), V(.42f, .06f, .95f), .06f, .06f).Rod(V(.56f, .06f, .58f), V(.57f, .06f, .98f), .06f, .06f).Rod(V(.50f, .16f, .56f), V(.49f, .16f, .96f), .06f, .06f); break;
                // ---- on wheels
                case "handcart":
                    o.Colour(Wood).Box(V(0, .56f, 1.05f), V(.72f, .05f, .95f)).Box(V(.36f, .70f, 1.05f), V(.04f, .26f, .95f)).Box(V(-.36f, .70f, 1.05f), V(.04f, .26f, .95f)).Box(V(0, .70f, 1.52f), V(.72f, .26f, .04f)).Rod(V(.30f, .56f, .62f), V(.24f, .90f, .36f), .02f, .02f, 6).Rod(V(-.30f, .56f, .62f), V(-.24f, .90f, .36f), .02f, .02f, 6);
                    Wheel(o, V(.43f, .36f, 1.12f), .36f); Wheel(o, V(-.43f, .36f, 1.12f), .36f);
                    o.Colour(Sacking).Ball(V(.12f, .78f, 1.18f), V(.19f, .22f, .20f)).Ball(V(-.16f, .74f, 1.0f), V(.17f, .18f, .20f)).Colour(Straw).Rod(V(-.08f, .60f, 1.36f), V(-.08f, .80f, 1.36f), .12f, .15f, 12);
                    break;
                case "cart": case "coach":
                    o.Colour(Wood).Box(V(0, .82f, -1.2f), V(1.10f, .07f, 2.1f)).Rod(V(.38f, .80f, -.2f), V(.38f, .92f, 2.2f), .035f, .03f, 6).Rod(V(-.38f, .80f, -.2f), V(-.38f, .92f, 2.2f), .035f, .03f, 6).Box(V(0, 1.02f, -.30f), V(1.0f, .05f, .32f)).Colour(Dark).Rod(V(-.6f, .55f, -1.35f), V(.6f, .55f, -1.35f), .035f, .035f, 6);
                    Wheel(o, V(.63f, .55f, -1.35f), .55f); Wheel(o, V(-.63f, .55f, -1.35f), .55f);
                    if (name == "cart")
                    {
                        o.Colour(Wood).Box(V(.55f, 1.02f, -1.25f), V(.04f, .34f, 1.95f)).Box(V(-.55f, 1.02f, -1.25f), V(.04f, .34f, 1.95f)).Box(V(0, 1.02f, -2.22f), V(1.1f, .34f, .04f));
                        o.Colour(Sacking).Ball(V(.24f, 1.06f, -.95f), V(.24f, .26f, .28f)).Ball(V(-.22f, 1.04f, -1.0f), V(.25f, .24f, .27f)).Ball(V(.05f, 1.22f, -1.05f), V(.24f, .22f, .26f)).Colour(Dark).Rod(V(.22f, .86f, -1.75f), V(.22f, 1.40f, -1.75f), .20f, .20f, 12).Colour(Pale).Box(V(-.25f, 1.06f, -1.75f), V(.42f, .40f, .42f));
                    }
                    else o.Colour("#5b3b52").Box(V(0, 1.42f, -1.35f), V(1.12f, 1.12f, 1.5f)).Colour(Dark).Box(V(0, 2.01f, -1.35f), V(1.24f, .07f, 1.66f)).Colour(Brass).Box(V(.565f, 1.55f, -1.35f), V(.012f, .46f, .56f)).Box(V(-.565f, 1.55f, -1.35f), V(.012f, .46f, .56f)).Colour("#bcd3dd").Box(V(.572f, 1.55f, -1.35f), V(.012f, .38f, .48f)).Box(V(-.572f, 1.55f, -1.35f), V(.012f, .38f, .48f));
                    break;
                case "bier":
                    o.Colour(Wood).Rod(V(.30f, .82f, .35f), V(.30f, .82f, 2.7f), .025f, .025f, 6).Rod(V(-.30f, .82f, .35f), V(-.30f, .82f, 2.7f), .025f, .025f, 6).Box(V(0, .83f, 1.5f), V(.58f, .03f, 1.8f)).Colour(Cloth).Ball(V(0, .95f, 1.5f), V(.24f, .14f, .88f), 0, 1, 12);
                    break;
                case "saddle": o.Colour("#8a4a32").Ball(V(0, 0, 0), V(.21f, .07f, .30f), .3f, 1, 12).Rod(V(0, .05f, .24f), V(0, .13f, .27f), .035f, .03f).Colour(Red).Box(V(.20f, -.10f, 0), V(.02f, .26f, .46f), Quaternion.Euler(0, 0, 16)).Box(V(-.20f, -.10f, 0), V(.02f, .26f, .46f), Quaternion.Euler(0, 0, -16)); break;
                default: return null;
            }
            return o.Done(name);
        }

        static Make Pole(Make o, string name, float r = .015f) => o.Colour(Wood).Rod(V(0, 0, 0), V(0, Shaft[name], 0), r, r * .9f, 7);

        static void Wheel(Make o, Vector3 at, float r)
        {
            const int N = 14;
            o.Colour(Dark);
            var p = new Vector3[N + 1];
            for (int i = 0; i <= N; i++) { float a = i * Mathf.PI * 2 / N; p[i] = at + V(0, Mathf.Sin(a), Mathf.Cos(a)) * r * .95f; }
            o.Line(r * .055f + .008f, p).Rod(at - V(.05f, 0, 0), at + V(.05f, 0, 0), .06f, .06f);
            o.Colour(Wood); for (int i = 0; i < 8; i++) { float a = i * Mathf.PI / 4; o.Rod(at, at + V(0, Mathf.Sin(a), Mathf.Cos(a)) * r * .93f, .02f, .016f, 5); }
        }
    }

    /// <summary>What one person has with them, and where it is in each move.</summary>
    public class Held
    {
        readonly Person who;
        readonly Transform root;
        readonly Transform right, left, chest;
        readonly Matrix4x4 restR, restL, restC;
        readonly float size;
        readonly Grip grip;
        /// <summary>How far each hand is closed, from 0 to 1; under 0 when it holds nothing.</summary>
        public float closeR, closeL;
        readonly Dictionary<string, GameObject> made = new Dictionary<string, GameObject>();
        readonly HashSet<string> now = new HashSet<string>();
        readonly Material dyed;
        public string thing;
        /// <summary>They are at a stand, which is there without them (Stands.cs): what they work at is not brought out here too.</summary>
        public bool placed;
        public string rides;   // handcart, cart, coach, bier
        public readonly Vector4 dye;

        public Held(Person p, Vector4 dye)
        {
            who = p;
            this.dye = dye;
            root = p.root;
            right = p.Bone("RightHand"); left = p.Bone("LeftHand"); chest = p.Bone("Chest");
            restR = p.Rest("RightHand"); restL = p.Rest("LeftHand"); restC = p.Rest("Chest");
            size = p.HipHeight / .916f;
            grip = p.plan.grip;
            dyed = Kit.New("EdenKit");
            dyed.SetVector("_Color", dye); dyed.SetVector("_Emis", Vector4.zero); dyed.SetVector("_Paint", new Vector4(0, 0, .45f, .44f));
        }

        /// <summary>What the thing in hand is like; a change of it is a new thing.</summary>
        public Net.Made make { get => like; set { string k = Finish.Key(value); if (k == key) return; key = k; like = value; if (dressed != null && made.TryGetValue(dressed, out var o)) { if (o != null) Object.Destroy(o); made.Remove(dressed); } dressed = null; motes = null; } }
        Net.Made like;
        string key = "", dressed;
        Transform motes;

        GameObject Show(string n)
        {
            now.Add(n);
            if (made.TryGetValue(n, out var o))
            {
                // the same tool may come out in a move first and be the one with a make of its own later
                if (like == null || n != thing || dressed == n) { if (o != null && !o.activeSelf) o.SetActive(true); return o; }
                if (o != null) Object.Destroy(o);
                o = null;
            }
            var mine = like != null && n == thing ? like : null;
            if (mine != null) dressed = n;
            var model = Things.Added.Contains(n) || mine != null ? Models.Find(n, mine, who.own) : null;
            if (model != null) { o = Object.Instantiate(model); o.name = n; Finish.Dress(o, mine); }
            else if (!Things.Added.Contains(n))
            {
                var m = Things.Get(n);
                if (m != null)
                {
                    o = One(n, m, mine != null ? Finish.Of(mine, null) : n == "standard" ? Things.Clan : n == "cloth" || n == "flag" ? dyed : Things.Paint);
                    var lit = Things.Get(n + "*");
                    if (lit != null) { var g = One(n + "*", lit, mine?.school != null ? Finish.Stone(mine.school) : Things.Glow); g.transform.SetParent(o.transform, false); }
                }
            }
            if (o != null && mine?.school != null && (mine.power ?? 1) > 1.5)
            {
                var q = One("motes", Things.Get("motes"), Finish.Stone(mine.school));
                motes = q.transform;
                motes.SetParent(o.transform, false);
                motes.localPosition = new Vector3(0, Things.Shaft.TryGetValue(n, out var up) ? up * .92f : .2f, 0);
            }
            made[n] = o;
            if (o != null) o.transform.SetParent(root, false);
            return o;
        }

        /// <summary>The sparks round a strongly enchanted thing go slowly about it.</summary>
        void Drift()
        {
            if (motes == null) return;
            float t = Time.time + (who.own & 63);
            motes.localRotation = Quaternion.Euler(0, t * 40 % 360, 0);
            motes.localScale = Vector3.one * (1 + .18f * Mathf.Sin(t * 1.7f));
        }

        static GameObject One(string n, Mesh m, Material mat)
        {
            var o = new GameObject(n);
            o.AddComponent<MeshFilter>().sharedMesh = m;
            o.AddComponent<MeshRenderer>().sharedMaterial = mat;
            return o;
        }

        // the body's own space: every bone is turned from the root down, so this stays right whatever the person's size and place
        Matrix4x4 In(Transform b) => who.In(b);

        void Put(string n, Vector3 p, Quaternion q, float s = 1)
        {
            var o = Show(n);
            if (o == null) return;
            o.transform.localPosition = p; o.transform.localRotation = q; o.transform.localScale = Vector3.one * s;
        }

        // a hand at rest points down and out; the thumb looks ahead
        static readonly Vector3 OutR = new Vector3(.68f, -.73f, 0).normalized;

        void Hand(bool r, out Vector3 at, out Vector3 up, out Vector3 ahead)
        {
            var m = In(r ? right : left) * (r ? restR : restL).inverse;
            var rest = (r ? restR : restL).GetColumn(3);
            var o = r ? OutR : new Vector3(-OutR.x, OutR.y, 0);
            at = m.MultiplyPoint3x4((Vector3)rest + (r ? grip.middle : grip.middleL));
            up = m.MultiplyVector(r ? grip.up : grip.upL).normalized;
            ahead = m.MultiplyVector(o).normalized;
        }

        void Close(bool r, float k = 1) { if (r) closeR = k; else closeL = k; }

        void InHand(string n, bool r = true, float along = 0)
        {
            Close(r);
            Hand(r, out var at, out var up, out var ahead);
            Put(n, at - up * along * size, Quaternion.LookRotation(ahead, up), size);
        }

        /// <summary>A shaft from the hand, going this way, held this far from its end; what hangs from its head hangs towards 'hang'.</summary>
        void Along(string n, Vector3 at, Vector3 way, Vector3 hang, float grip)
        {
            way = way.normalized;
            hang -= way * Vector3.Dot(hang, way);
            if (hang.sqrMagnitude < 1e-4f) hang = Vector3.Cross(way, Vector3.right);
            Put(n, at - way * grip * size, Quaternion.LookRotation(hang.normalized, way), size);
        }

        /// <summary>Between the arms: a point given on a grown man standing straight, going with the chest.</summary>
        void Before(string n, Vector3 p, Quaternion q)
        {
            var m = In(chest) * restC.inverse;
            Vector3 c = restC.GetColumn(3);
            var at = m.MultiplyPoint3x4(c + (p - new Vector3(0, 1.153f, 0)) * size);
            Put(n, at, m.rotation * q, size);
        }

        void Between(string n, Quaternion q, Vector3 off)
        {
            Close(true, .4f); Close(false, .4f);
            Hand(true, out var a, out _, out _); Hand(false, out var b, out _, out _);
            var m = (In(chest) * restC.inverse).rotation;
            Put(n, (a + b) / 2 + m * off * size, m * q, size);
        }

        /// <summary>Against the chest, the neck turned to run through the left hand while they play.</summary>
        void Lute(bool plays)
        {
            var at = new Vector3(.05f, 1.17f, .20f);
            Before("lute", at, Quaternion.identity);
            if (!plays || !made.TryGetValue("lute", out var o) || o == null) return;
            Close(false, .7f);
            Hand(false, out var l, out _, out _);
            var t = o.transform;
            // it turns about the middle of its belly
            Vector3 belly = new Vector3(.11f, -.05f, 0), neck = new Vector3(-.31f, .16f, .03f) - belly, mid = t.localPosition + t.localRotation * belly * size;
            t.localRotation = Quaternion.FromToRotation(t.localRotation * neck, l - mid) * t.localRotation;
            t.localPosition = mid - t.localRotation * belly * size;
        }

        void Before(string n) => Put(n, Vector3.zero, Quaternion.identity, size);

        void Station(string n) { if (!placed) Before(n); }

        static readonly HashSet<string> Two = new HashSet<string> { "Hoe", "Pickaxe", "Chop", "Mow", "Rake", "Sweep", "Overhead", "Fish", "Tug" };

        /// <summary>Set everything where it belongs in this moment of the move.</summary>
        public void Place(string clip, float at, bool walking)
        {
            now.Clear();
            closeR = closeL = -1;
            Drift();
            string t = thing;
            // what the work itself calls for, whatever the game says is in the hand
            switch (clip)
            {
                case "Forge": Station("anvil"); InHand("tongs", false); t = "hammer"; break;
                case "Hammer": Station("bench"); t = "hammer"; break;
                case "Saw": Station("trestle"); { Close(true); Hand(true, out var h, out _, out _); Put("saw", h, Quaternion.Euler(8, 0, 0), size); } t = null; break;
                case "Knead": Station("table"); t = null; break;
                case "Stir": { Station("cauldron"); Close(true); Hand(true, out var h, out _, out _); Along("ladle", h, h - new Vector3(0, .56f, .60f) * size, Vector3.forward, 0); t = null; break; }
                case "Wash": Station("tub"); Between("cloth", Quaternion.identity, new Vector3(0, -.02f, 0)); t = null; break;
                case "Sew": Station("stool"); InHand("needle"); Before("cloth", new Vector3(-.05f, 1.06f, .25f), Quaternion.identity); t = null; break;
                case "Weave": Station("stool"); Station("loom"); t = null; break;
                case "Pot": Station("stool"); Station("wheel"); t = null; break;
                case "Write": Station("stool"); Station("desk"); InHand("quill"); t = null; break;
                case "Sit": Station("stool"); if (t != null && (Things.Arms.Contains(t) || Things.Shaft.ContainsKey(t))) t = null; break;
                case "Chop": Station("stump"); t = "axe"; break;
                case "Read": case "Proclaim": if (clip == "Proclaim") { Close(false, .7f); Hand(false, out var h, out _, out _); Put("openscroll", h + new Vector3(.05f, .03f, .02f) * size, Quaternion.Euler(-14, -20, 0), size); } else Between(t == "scroll" ? "openscroll" : "openbook", Quaternion.Euler(t == "scroll" ? 40 : -40, 0, 0), new Vector3(0, .05f, t == "scroll" ? -.01f : .02f)); t = null; break;
                case "Count": InHand("ledger", false); InHand("quill"); t = null; break;
                case "Juggle": Balls(at); t = null; break;
                case "Lute": t = "lute"; break;
                case "Pipe": Between("pipe", Quaternion.Euler(-20, 0, 0), new Vector3(0, .03f, 0)); t = null; break;
                case "Fish": t = "rod"; break;
                case "Net": t = "net"; break;
                case "Tray": t = t ?? "tray"; break;
                case "Ring": t = "bell"; break;
                case "Cradle": t = "baby"; break;
                case "Give": t = t == null || Things.Shaft.ContainsKey(t) || Things.Added.Contains(t) ? "purse" : t; break;
                case "Sow": Before("basket", new Vector3(-.17f, 1.0f, .24f), Quaternion.identity); t = null; break;
                case "Gather": Put("basket", new Vector3(-.34f, .13f, .36f) * size, Quaternion.identity, size); t = null; break;
                case "Eat": if (t == "bowl") InHand("bowl", false); t = t == "bowl" ? null : "bread"; break;
                case "Drink": t = t == "bottle" || t == "flask" ? t : "mug"; break;
                case "Sleep": case "Fall": case "Pray": case "Mourn": case "Dance": case "Clap": case "Rest": case "Beg": case "Laugh": if (t != "candle") t = null; break;
            }
            if (clip == "Loose" && t == "bow") { InHand(t, false); t = null; }
            if (t == "balls") { InHand("ball0"); InHand("ball2", false); t = null; }
            if (t == "sack")
            {
                if (clip == "Lift" || clip == "Carry") Before("sack", new Vector3(0, 1.12f, .36f), Quaternion.Euler(0, 0, 90));
                else Before("sack", new Vector3(.21f, 1.51f, -.14f), Quaternion.Euler(-68, -8, 0));
            }
            else if (t != null && Things.Arms.Contains(t))
            {
                if (t == "lute") Lute(clip == "Lute");
                else if (t == "baby") Before(t, new Vector3(0, 1.13f, .22f), Quaternion.Euler(0, 0, -10));
                else if (t == "cloth" && clip != "Carry") Before(t, new Vector3(-.12f, 1.10f, .27f), Quaternion.identity);
                else Between(t, Quaternion.identity, new Vector3(0, t == "pot" ? .03f : t == "net" ? 0 : .015f, t == "net" ? .02f : .04f));
            }
            else if (t != null && Things.Shaft.TryGetValue(t, out float len))
            {
                Close(true); if (Two.Contains(clip)) Close(false);
                Hand(true, out var r, out var up, out var ahead); Hand(false, out var l, out _, out _);
                if (clip == "Pickaxe" || clip == "Chop" || clip == "Overhead") Along(t, l, r - l, Vector3.down + Vector3.back * .3f, .1f);
                else if (Two.Contains(clip)) Along(t, r, l - r, Vector3.down + Vector3.back * .3f, t == "rod" ? .25f : .3f);
                // both hands on it, wherever they are: it runs through the two of them down to the ground, and what is on it faces ahead
                else if (clip == "Lean") { Close(false); var way = (r - l).normalized; Along(t, r, way, Vector3.forward, r.y / Mathf.Max(.2f, way.y) / size); }
                // over the shoulder on the way there, the head behind
                else if (clip == "Shoulder") Along(t, r, new Vector3(.03f, .34f, -.80f), Vector3.up, .32f);
                else if (clip == "Thrust") Along(t, r, ahead * .9f + Vector3.up * .1f, Vector3.down, len * .4f);
                // else upright, its foot on the ground
                else
                {
                    var way = Vector3.Lerp(up, Vector3.up, walking || clip == "Watch" || clip == "Idle" || clip == "Idle2" || clip == "Listen" || clip == "Cast" || clip == "Channel" || clip == "Talk" || clip == "Talk2" ? .85f : .3f);
                    Along(t, r, way, t == "standard" ? Vector3.forward : Vector3.right, Mathf.Clamp(r.y / size - .02f, .15f, len * .8f));
                }
                if (t == "banner") { var b = made["banner"].transform; Put("flag", b.localPosition, b.localRotation, size); }
                if (t == "rod" && clip == "Fish") { var b = made["rod"].transform; Put("line", b.localPosition + b.localRotation * new Vector3(0, 2.3f, -.05f) * size, Quaternion.identity, size); }
            }
            else if (t == "bucket" || t == "lantern") { Close(true); Hand(true, out var r, out _, out _); Put(t, r, Quaternion.Euler(walking ? Mathf.Sin(at * 6.28f) * 7 : 0, 0, 0), size); }
            else if (t != null) InHand(t);
            float up1 = who.lift / root.localScale.y;
            if (rides != null) { if (closeR < 0) Close(true, .9f); if (closeL < 0) Close(false, .9f); }
            if (rides == "handcart" || rides == "bier") Before(rides);
            else if (rides == "horse") Put("saddle", new Vector3(0, .43f, 0) * size, Quaternion.identity, size);
            else if (rides != null) Put(rides, new Vector3(0, -up1, 0), Quaternion.identity);
            foreach (var m in made) if (m.Value != null && m.Value.activeSelf && !now.Contains(m.Key)) m.Value.SetActive(false);
        }

        /// <summary>Three balls that keep the beat of the hands: caught outside, thrown from inside to the other hand.</summary>
        void Balls(float at)
        {
            const float T = .8f, dwell = .4f, fly = .8f;
            Hand(true, out var r, out _, out _); Hand(false, out var l, out _, out _);
            for (int i = 0; i < 3; i++)
            {
                // from the right hand's throw: over to the left, held, thrown back, held
                float t = Mathf.Repeat(at + i * T, 3 * T);
                bool back = t >= fly + dwell;
                if (back) t -= fly + dwell;
                var hand = back ? r : l;
                Vector3 p;
                if (t > fly) p = hand + new Vector3(0, .045f, .02f) * size;
                else
                {
                    float side = back ? -1 : 1, f = t / fly;
                    Vector3 a = new Vector3(side * .125f, 1.13f, .40f) * size, b = new Vector3(-side * .275f, 1.13f, .40f) * size;
                    p = Vector3.Lerp(a, b, f) + Vector3.up * 4 * .74f * size * f * (1 - f);
                    // leaves and meets the real hand
                    if (f > .85f) p = Vector3.Lerp(p, hand + new Vector3(0, .045f, .02f) * size, (f - .85f) / .15f);
                    else if (f < .1f) p = Vector3.Lerp((back ? l : r) + new Vector3(0, .045f, .02f) * size, p, f / .1f);
                }
                Put("ball" + i, p, Quaternion.identity, size);
            }
        }

        /// <summary>Moves that bring something of their own with them.</summary>
        public static bool Needs(string clip) => Props.Contains(clip);
        static readonly HashSet<string> Props = new HashSet<string> { "Forge", "Hammer", "Saw", "Knead", "Stir", "Wash", "Sew", "Weave", "Pot", "Write", "Sit", "Chop", "Read", "Proclaim", "Count", "Juggle", "Lute", "Pipe", "Fish", "Net", "Tray", "Ring", "Cradle", "Give", "Sow", "Gather", "Eat", "Drink" };

        public void Hide() { foreach (var m in made.Values) if (m != null && m.activeSelf) m.SetActive(false); }
        public void Destroy() { Object.Destroy(dyed); }
    }
}
