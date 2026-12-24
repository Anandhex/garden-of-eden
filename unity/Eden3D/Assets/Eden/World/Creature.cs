// A creature from the maker: it stands and breathes, looks about, blinks, and walks in the way its body is made to.
// The motion is the maker's own (body.js), in Unity's directions: a turn about y or z goes the other way.
using System.Collections.Generic;
using Newtonsoft.Json.Linq;
using UnityEngine;

namespace GardenOfEden.World
{
    public class CreaturePlan
    {
        public string name, plan, upper, tail;
        public float real, leg, gape, wing, hunch, girth, len;
        public Mesh body, eyes;
        /// <summary>A person's head, on those that have one (a centaur, a harpy, a dryad).</summary>
        public PersonPlan head;
        public RigPlan rig;
        readonly JObject h;

        public CreaturePlan(string file)
        {
            var p = Pack.Load(file);
            h = p.head;
            name = (string)h["name"]; plan = (string)h["plan"];
            var g = h["g"];
            float G(string k) => g[k].Type == JTokenType.Integer || g[k].Type == JTokenType.Float ? (float)g[k] : 0;
            upper = (string)g["upper"]; tail = (string)g["tail"];
            leg = G("leg"); gape = G("gape"); wing = G("wing"); hunch = G("hunch"); girth = G("girth");
            real = (float)h["real"];
            len = ((float)h["hi"][2] - (float)h["lo"][2]) * real;
            rig = new RigPlan(h["bones"]);
            body = p.Mesh(h["meshes"][0], rig.bind);
            if (((JArray)h["meshes"]).Count > 1) eyes = p.Mesh(h["meshes"][1], rig.bind);
            if (h["bust"] != null) head = new PersonPlan(p, h["bust"], rig.bind);
        }

        public void Dress(Material m)
        {
            m.SetVectorArray("_Pal", Pack.Vecs(h["pal"]));
            foreach (var k in new[] { "under", "mark", "eyeC", "eyeW", "glowC", "pq", "pm", "hy", "ey", "el" }) m.SetVector(k, Pack.Vec(h[k]));
            m.SetFloat("pt", (float)h["pt"]); m.SetFloat("sheen", (float)h["sheen"]); m.SetFloat("self", (float)h["self"]);
        }
    }

    public class Creature
    {
        public readonly Transform root;
        public readonly CreaturePlan plan;
        readonly Transform[] bones;
        readonly Dictionary<string, int> named = new Dictionary<string, int>();
        readonly Material coat, eye, skin, face;
        readonly SkinnedMeshRenderer mesh, eyes;
        Vector4 lids;
        float t = Random.value * 9, blink = 2, look;
        public bool walking;

        public Creature(CreaturePlan plan, Transform parent, string name, float size = 1)
        {
            this.plan = plan;
            root = new GameObject(name).transform;
            root.SetParent(parent, false);
            root.localScale = Vector3.one * plan.real * size;
            bones = plan.rig.Build(root);
            for (int i = 0; i < bones.Length; i++) named[plan.rig.names[i]] = i;
            coat = Kit.New("EdenCreature");
            plan.Dress(coat);
            mesh = RigPlan.Skin(root, "body", plan.body, bones, coat, true, 2f);
            if (plan.eyes != null) { eye = Kit.New("EdenCreatureEye"); plan.Dress(eye); lids = eye.GetVector("el"); eyes = RigPlan.Skin(root, "eyes", plan.eyes, bones, eye, false, 2f); }
            if (plan.head == null) return;
            skin = Kit.New("EdenPerson");
            plan.head.Dress(skin, plan.head.pal);
            face = Kit.New("EdenFace");
            plan.head.Draw(face);
            RigPlan.Skin(root, "head", plan.head.near, bones, skin, true, 2f);
            RigPlan.Skin(root, "face", plan.head.face, bones, face, false, 2f);
        }

        public void Far(bool far)
        {
            coat.SetShaderPassEnabled("SRPDefaultUnlit", !far);
            if (skin != null) skin.SetShaderPassEnabled("SRPDefaultUnlit", !far);
        }

        void R(string n, float x = 0, float y = 0, float z = 0)
        {
            if (!named.TryGetValue(n, out int i)) return;
            // turned in the maker's order (x, then y, then z), with y and z the other way round for Unity's directions
            Quaternion a = Quaternion.AngleAxis(x * Mathf.Rad2Deg, Vector3.right), b = Quaternion.AngleAxis(-y * Mathf.Rad2Deg, Vector3.up), c = Quaternion.AngleAxis(-z * Mathf.Rad2Deg, Vector3.forward);
            bones[i].localRotation = a * b * c;
        }

        static float S(float x) => Mathf.Sin(x);
        static float C(float x) => Mathf.Cos(x);

        public void Tick(float dt, float speed = 1)
        {
            t += dt;
            blink -= dt;
            if (blink < -.16f) blink = 1.6f + Random.value * 4;
            float lx = S(t * .37f) * .6f + S(t * .91f) * .4f;
            look += ((Mathf.Abs(lx) > .35f ? lx : 0) - look) * Mathf.Min(1, dt * 5);
            if (eye != null)
            {
                lids.z = blink < 0 ? 1 - Mathf.Abs(blink / .08f + 1) : 0;
                eye.SetVector("el", lids);
                eye.SetVector("lk", new Vector4(look, S(t * .5f) * .3f));
            }
            bool W = walking;
            string P = plan.plan;
            float br = S(t * 2), w = W ? t * 7.2f / Mathf.Sqrt(Mathf.Max(.35f, plan.leg)) * speed : 0;
            var up = 0f;
            if (named.TryGetValue("chest", out int ch)) bones[ch].localScale = Vector3.one * (1 + br * .010f);
            R("head", S(t * .6f) * .05f + (W ? S(w * 2) * .04f : 0), look * .35f, S(t * .43f) * .05f);
            R("neck0", S(t * .7f) * .03f + (W ? S(w * 2 + 1) * .05f : 0) + (P == "bird" && W ? S(w * 2.6f) * .12f : 0), look * .12f);
            R("neck1", S(t * .7f + 1) * .03f, look * .12f);
            R("jaw", plan.gape > .05f ? S(t * 1.3f) * .05f : 0);
            R("earL", 0, 0, S(t * 3) > .985f ? .35f : 0);
            R("earR", 0, 0, S(t * 2.6f + 2) > .985f ? -.35f : 0);
            for (int i = 0; i < 6; i++)
                R("tail" + i, S(t * 1.1f + i * .5f) * .03f, S(t * (P == "fish" ? 5 : 1.7f) - i * .55f) * (P == "fish" ? .22f : .11f) * (1 + i * .12f) * (P == "bird" && plan.tail == "fan" ? .3f : 1));
            if (P == "quad")
            {
                float A = W ? .42f / Mathf.Pow(Mathf.Max(.5f, plan.leg), .3f) : 0;
                for (int k = 0; k < 4; k++)
                {
                    string n = k % 2 == 0 ? "L" : "R";
                    float q = w + new[] { 0, Mathf.PI, Mathf.PI * .5f, Mathf.PI * 1.5f }[k], sw = S(q), li = Mathf.Max(0, C(q));
                    if (k < 2) { R("f0" + n, -sw * A); R("f1" + n, -li * A * 1.1f); R("f2" + n, li * A * 2); }
                    else { R("h0" + n, -sw * A); R("h1" + n, li * A * 1.1f); R("h2" + n, -li * A); }
                }
                if (W) up += Mathf.Abs(S(w)) * .012f;
                R("spine", 0, W ? S(w) * .04f : 0);
                R("hips", 0, W ? -S(w) * .03f : 0, W ? S(w) * .03f : 0);
                if (plan.upper == "person") Arms(w, W);
            }
            else if (P == "biped" || P == "bird")
            {
                bool two = P == "biped";
                float A = W ? two ? .52f : .55f : 0;
                for (int k = 0; k < 2; k++)
                {
                    string n = k == 0 ? "L" : "R";
                    float q = w * (two ? 1 : 1.3f) + k * Mathf.PI, sw = S(q), li = Mathf.Max(0, C(q));
                    R("l0" + n, -sw * A - (two ? li * A * .2f : 0)); R("l1" + n, li * A * (two ? 1.5f : 1)); R("l2" + n, -li * A * .9f);
                }
                if (two)
                {
                    if (W) up += Mathf.Abs(S(w)) * .018f - .008f;
                    R("hips", 0, W ? S(w) * .08f : 0);
                    R("spine", br * .012f, W ? -S(w) * .10f : 0, W ? 0 : S(t * .5f) * .015f);
                    Arms(w, W);
                }
            }
            else if (P == "serpent")
            {
                float k = W ? 1 : .35f, v = W ? 3.2f : .9f;
                for (int i = 1; i < 6; i++) { R("s" + i, 0, S(t * v + i * 1.1f) * .16f * k); R("u" + i, S(t * .8f + i * .7f) * .045f, S(t * v * .7f - i) * .09f * k); }
            }
            else if (P == "fish") { up += S(t * 1.3f) * .02f; R("chest", 0, S(t * 5 + .6f) * -.05f); }
            else if (P == "spider")
            {
                for (int o = 0; o < 2; o++) for (int i = 0; i < 4; i++)
                {
                    string n = o == 0 ? "L" : "R";
                    float q = w * 1.5f + ((i % 2) ^ o) * Mathf.PI, li = Mathf.Max(0, C(q)), k = W ? 1 : 0, d = o == 1 ? -1 : 1;
                    R("p0" + n + i, 0, S(q) * .28f * k * d, d * li * .25f * k);
                    R("p1" + n + i, 0, 0, d * (li * .12f * k + (W ? 0 : S(t * 2 + i * 2 + o) * .012f)));
                }
            }
            else if (P == "frog")
            {
                float h = W ? Mathf.Max(0, S(t * 3.2f)) : 0;
                up += h * .16f;
                foreach (var n in new[] { "L", "R" }) { R("h0" + n, h * .9f); R("h1" + n, h * .9f); R("f0" + n, h * .6f); }
            }
            foreach (var n in new[] { "L", "R" }) { float e = br * .018f * (n == "L" ? 1 : -1); R("w0" + n, 0, 0, e); R("w1" + n, 0, 0, e); }
            if (named.TryGetValue("root", out int r)) bones[r].localPosition = plan.rig.pos[r] + Vector3.up * up;
        }

        void Arms(float w, bool W)
        {
            for (int i = 0; i < 2; i++)
            {
                string n = i == 0 ? "L" : "R";
                float f = i == 0 ? Mathf.PI : 0, q = w + f;
                R("a0" + n, (W ? -S(q) * .45f : S(t * 1.1f + f) * .03f) - plan.hunch * .25f, 0, i == 0 ? .05f : -.05f);
                R("a1" + n, -(W ? .25f + Mathf.Max(0, S(q)) * .4f : .12f + S(t * .9f + f) * .03f));
            }
        }

        public void Destroy() { Object.Destroy(root.gameObject); Object.Destroy(coat); if (eye != null) Object.Destroy(eye); if (skin != null) { Object.Destroy(skin); Object.Destroy(face); } }
    }

    /// <summary>The creatures the maker has baked, and which one stands for each of the game's kinds.</summary>
    public class Stable
    {
        readonly Dictionary<string, CreaturePlan> had = new Dictionary<string, CreaturePlan>();
        public CreaturePlan Get(string n)
        {
            if (!had.TryGetValue(n, out var p)) had[n] = p = new CreaturePlan("beast_" + n);
            return p;
        }

        static readonly HashSet<string> baked = new HashSet<string>((
            "adder aurochs badger basilisk bat bear black_dog boar buzzard cat centaur cormorant cow crow deer dog dragon dryad elk fox frog frost_giant ghoul " +
            "gnoll goat goblin goose grass_snake griffon gull hare harpy hawk hedgehog hen heron hill_giant hobgoblin horse kelpie kobold lark lizardfolk lynx " +
            "mallard marsh_serpent minotaur nightingale ogre orc otter owl partridge pheasant pig pigeon rabbit rat raven red_deer river_wyrm robin roe_deer rook " +
            "sea_serpent seal sheep skeleton spider squirrel stone_giant stray_dog swan toad troll unicorn weasel wight wild_goat wildcat wisp wolf wood_pigeon " +
            "wren wyvern").Split(' '));

        /// <summary>The kind itself if it has been baked, else the nearest to it the server names; a hound for something never heard of.</summary>
        public CreaturePlan For(string species, string sprite, string formBase)
        {
            if (species == "giant") species = "hill_giant";
            foreach (var s in new[] { species, formBase, sprite?.Replace("creature/", "") })
                if (s != null && baked.Contains(s)) return Get(s);
            return Get("dog");
        }
    }
}
