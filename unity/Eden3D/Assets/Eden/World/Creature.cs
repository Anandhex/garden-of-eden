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
        /// <summary>On those sculpted and painted (Tools/villager/beast.py): the part round the eyes, which moves, and the whole of it for far off.</summary>
        public Mesh lively, far;
        /// <summary>The steps between and beyond (Tools/villager/beastlod.py): a lighter whole for the middle distance, and the lightest for the edge of sight.</summary>
        public Mesh middle, tiny;
        /// <summary>Fur near by: flat strips whose single hairs the shader cuts out, for those that have it.</summary>
        public Mesh locks;
        public readonly bool painted;
        Texture2D colour, bumps;
        Vector4 mid;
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
            painted = h["hero"] != null;
            if (painted)
            {
                lively = p.Mesh(h["meshes"][1], rig.bind); far = p.Mesh(h["meshes"][2], rig.bind);
                foreach (var m in h["meshes"]) if ((string)m["name"] == "mid") middle = p.Mesh(m, rig.bind); else if ((string)m["name"] == "tiny") tiny = p.Mesh(m, rig.bind); else if ((string)m["name"] == "locks") locks = p.Mesh(m, rig.bind);
                colour = Kit.Pic((string)h["hero"] + "_c"); bumps = Kit.Pic((string)h["hero"] + "_n"); mid = Pack.Vec(h["mid"]);
                return;
            }
            if (((JArray)h["meshes"]).Count > 1) eyes = p.Mesh(h["meshes"][1], rig.bind);
            if (h["bust"] != null) head = new PersonPlan(p, h["bust"], rig.bind);
        }

        /// <summary>The material of a painted one, for the body or for the eyes and lids.</summary>
        public Material Painted(bool face)
        {
            var m = Kit.New("EdenHero");
            m.SetTexture("_Col", colour); m.SetTexture("_Nm", bumps); m.SetVector("_Base", mid);
            if (face) m.EnableKeyword("HERO_FACE");
            return m;
        }

        /// <summary>The same for the strips of fur.</summary>
        public Material Fur()
        {
            var m = Painted(false);
            m.EnableKeyword("HERO_LOCK"); m.SetFloat("_Strands", 1); m.renderQueue = 2450;
            return m;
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
        // of a painted one
        readonly SkinnedMeshRenderer lively, distant, fur;
        readonly Material live;
        readonly Transform headNow;
        readonly Matrix4x4 headRest;
        Vector4 lids;
        float t = Random.value * 9, blink = 2, look;
        public bool walking;
        /// <summary>Running flat out, not walking.</summary>
        public bool running;
        /// <summary>What it does while it stands: graze, sleep, howl, sit, up (a wolf with its head raised), or null for nothing.</summary>
        public string act;
        /// <summary>In the air, for those with wings.</summary>
        public bool flying;
        float aloft, rest, eat, howl, sit;
        // a thing done once: attack, hurt or die, how long it has gone on and how long it takes
        string once;
        float onceAt, onceFor;
        int turnAbout;
        public bool busy => once != null;
        public bool dead => once == "die";
        public bool winged => plan.plan == "bird" || named.ContainsKey("w0L");
        /// <summary>How high it is off the ground, in metres.</summary>
        public float Height => aloft * Mathf.Max(1.6f, plan.real * 1.6f);
        readonly Dictionary<string, Vector3> more = new Dictionary<string, Vector3>();
        readonly float hipHigh;

        /// <summary>Attack, hurt or die, once and now. Gives how long it takes.</summary>
        public float Do(string what)
        {
            if (dead) return 0;
            once = what; onceAt = 0; turnAbout++;
            float big = Mathf.Clamp(Mathf.Sqrt(plan.real), .7f, 1.8f);
            onceFor = what == "attack" ? .85f * big : what == "hurt" ? .45f : 1.1f * big;
            return onceFor;
        }

        public Creature(CreaturePlan plan, Transform parent, string name, float size = 1)
        {
            this.plan = plan;
            root = new GameObject(name).transform;
            root.SetParent(parent, false);
            root.localScale = Vector3.one * plan.real * size;
            bones = plan.rig.Build(root);
            for (int i = 0; i < bones.Length; i++) named[plan.rig.names[i]] = i;
            var hip = System.Array.IndexOf(plan.rig.names, "hips");
            hipHigh = hip < 0 ? .4f : plan.rig.bind[hip].inverse.GetColumn(3).y;
            if (plan.painted)
            {
                coat = plan.Painted(false); live = plan.Painted(true);
                mesh = RigPlan.Skin(root, "body", plan.body, bones, coat, true, 2f);
                lively = RigPlan.Skin(root, "face", plan.lively, bones, live, false, 2f);
                distant = RigPlan.Skin(root, "far", plan.far, bones, coat, true, 2f);
                distant.enabled = false;
                if (plan.locks != null)
                {
                    // no two of a pack have quite the same coat
                    Material hairs = plan.Fur(); float tone = (Land.Hash((int)(size * 9973), 7) - .5f) * .2f, warm = (Land.Hash((int)(size * 9973), 8) - .5f) * .07f;
                    if (size != 1) foreach (var m in new[] { coat, live, hairs }) m.SetVector("_Skin", new Vector4(1 + tone + warm, 1 + tone, 1 + tone - warm, 1));
                    fur = RigPlan.Skin(root, "locks", plan.locks, bones, hairs, false, 2f);
                }
                headNow = bones[named["head"]]; headRest = plan.rig.bind[named["head"]];
                return;
            }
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

        /// <summary>Which of the four a creature is drawn with from so many metres away: a big one keeps its detail for longer.</summary>
        public int Step(float away)
        {
            float d = away / Mathf.Clamp(plan.len, .8f, 3);
            // fur of single hairs costs as much as three people, so it gives way a little sooner
            return d < (plan.locks != null ? 6 : 9) ? 0 : d < 22 ? 1 : d < 48 ? 2 : 3;
        }

        /// <summary>0 near by, 1 the middle distance, 2 far off, 3 at the edge of sight.</summary>
        public void Detail(int step)
        {
            bool far = step > 1;
            if (plan.painted)
            {
                mesh.enabled = lively.enabled = step == 0; distant.enabled = step > 0;
                if (fur != null) fur.enabled = step == 0;
                if (step > 0) { var m = step == 1 ? plan.middle : step == 3 ? plan.tiny : plan.far; if (m == null) m = plan.far; if (distant.sharedMesh != m) distant.sharedMesh = m; }
                return;
            }
            coat.SetShaderPassEnabled("SRPDefaultUnlit", !far);
            if (skin != null) skin.SetShaderPassEnabled("SRPDefaultUnlit", !far);
        }

        /// <summary>The lids and eyes of a painted one, turned as its head has turned.</summary>
        void Eyes()
        {
            if (live == null || !lively.enabled) return;
            live.SetVector("lv", new Vector4(Mathf.Clamp01(lids.z), 0, 0, Mathf.Clamp(look, -1, 1)));
            var h = headNow.localToWorldMatrix * headRest;
            live.SetVector("_HeadX", h.GetRow(0)); live.SetVector("_HeadY", h.GetRow(1)); live.SetVector("_HeadZ", h.GetRow(2));
        }

        void R(string n, float x = 0, float y = 0, float z = 0)
        {
            if (!named.TryGetValue(n, out int i)) return;
            // turned in the maker's order (x, then y, then z), with y and z the other way round for Unity's directions
            if (more.TryGetValue(n, out var e)) { x += e.x; y += e.y; z += e.z; }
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
            lids.z = blink < 0 ? 1 - Mathf.Abs(blink / .08f + 1) : 0;
            if (eye != null)
            {
                eye.SetVector("el", lids);
                eye.SetVector("lk", new Vector4(look, S(t * .5f) * .3f));
            }
            bool W = walking;
            string P = plan.plan;
            float br = S(t * 2), w = W ? t * 7.2f / Mathf.Sqrt(Mathf.Max(.35f, plan.leg)) * speed : 0;
            var up = 0f;
            if (named.TryGetValue("chest", out int ch)) bones[ch].localScale = Vector3.one * (1 + br * .010f);
            float down = Extra(dt, ref W, out float lean, out float ahead, out float sink);
            if (rest > .3f || dead && onceAt > onceFor * .6f) { lids.z = Mathf.Max(lids.z, dead ? 1 : rest); if (eye != null) eye.SetVector("el", lids); }
            // asleep nobody looks about
            float wake = 1 - rest;
            R("head", S(t * .6f) * .05f + (W ? S(w * 2) * .04f : 0), look * .35f * wake * (1 - eat), S(t * .43f) * .05f * wake);
            R("neck0", S(t * .7f) * .03f + (W ? S(w * 2 + 1) * .05f : 0) + (P == "bird" && W ? S(w * 2.6f) * .12f : 0), look * .12f);
            R("neck1", S(t * .7f + 1) * .03f, look * .12f);
            R("jaw", (plan.gape > .05f ? S(t * 1.3f) * .05f : 0) * (1 - eat) + (plan.name == "wolf" ? 0 : eat * Mathf.Max(0, S(t * 7)) * .12f));   // a wolf with its nose to the ground takes a scent, mouth shut
            R("earL", 0, 0, S(t * 3) > .985f ? .35f : 0);
            R("earR", 0, 0, S(t * 2.6f + 2) > .985f ? -.35f : 0);
            for (int i = 0; i < 6; i++)
                R("tail" + i, S(t * 1.1f + i * .5f) * .03f, S(t * (P == "fish" ? 5 : 1.7f) - i * .55f) * (P == "fish" ? .22f : .11f) * (1 + i * .12f) * (P == "bird" && plan.tail == "fan" ? .3f : 1));
            if (P == "quad")
            {
                bool gallop = W && running;
                if (gallop) w *= 1.35f;
                float A = W ? (gallop ? .72f : .42f) / Mathf.Pow(Mathf.Max(.5f, plan.leg), .3f) : 0;
                for (int k = 0; k < 4; k++)
                {
                    string n = k % 2 == 0 ? "L" : "R";
                    float q = w + (gallop ? new[] { 0, .7f, Mathf.PI * .85f, Mathf.PI * .85f + .6f } : new[] { 0, Mathf.PI, Mathf.PI * .5f, Mathf.PI * 1.5f })[k], sw = S(q), li = Mathf.Max(0, C(q));
                    if (k < 2) { R("f0" + n, -sw * A); R("f1" + n, -li * A * 1.1f); R("f2" + n, li * A * 2); }
                    else { R("h0" + n, -sw * A); R("h1" + n, li * A * 1.1f); R("h2" + n, -li * A); }
                }
                if (W) up += gallop ? Mathf.Max(0, S(w + 1.2f)) * .09f : Mathf.Abs(S(w)) * .012f;
                R("spine", gallop ? S(w + .4f) * .10f : 0, W && !gallop ? S(w) * .04f : 0);
                R("hips", gallop ? -S(w + .4f) * .10f : 0, W ? -S(w) * .03f : 0, W ? S(w) * .03f : 0);
                if (plan.upper == "person") Arms(w, W);
            }
            else if (P == "biped" || P == "bird")
            {
                bool two = P == "biped";
                float A = W && aloft < .3f ? (two ? .52f : .55f) * (running ? 1.35f : 1) : 0;
                if (two && running) w *= 1.25f;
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
            Wings(br);
            if (named.TryGetValue("root", out int r))
            {
                bones[r].localPosition = plan.rig.pos[r] + new Vector3(0, up - sink, ahead);
                // over on its side, about the ground beside it
                bones[r].localRotation = Quaternion.Euler(lean * Mathf.Rad2Deg, 0, down * 88);
                if (down > 0) bones[r].localPosition += new Vector3(hipHigh * .55f * down, plan.girth * .16f * down, 0);
            }
            Eyes();
        }

        static readonly Dictionary<CreaturePlan, Vector3> grazing = new Dictionary<CreaturePlan, Vector3>();

        /// <summary>How far neck0, neck1 and head turn to bring the nose to the ground: as much as this one's neck needs, and never so far that the head folds back under it.</summary>
        Vector3 Grazing()
        {
            if (grazing.TryGetValue(plan, out var g)) return g;
            Vector3 At(string n) => named.TryGetValue(n, out int i) ? (Vector3)plan.rig.bind[i].inverse.GetColumn(3) : Vector3.zero;
            if (!named.ContainsKey("head") || !named.ContainsKey("neck0")) return grazing[plan] = new Vector3(.9f, .5f, 0);
            Vector3 a = At("neck0"), c = At("head"), b = named.ContainsKey("neck1") ? At("neck1") : (a + c) / 2;
            // standing, the nose is the foremost of it
            var nose = new Vector3(0, c.y, Mathf.Max(c.z, plan.body.bounds.max.z));
            const float nod = 1.05f;
            float most = Mathf.Atan2(c.y - a.y, c.z - a.z) + 1.15f, all = 0;
            for (; all < most; all += .03f)
            {
                Quaternion q0 = Quaternion.Euler(all * .6f * Mathf.Rad2Deg, 0, 0), q1 = Quaternion.Euler(all * Mathf.Rad2Deg, 0, 0), q2 = Quaternion.Euler(Mathf.Max(all * .5f, nod) * Mathf.Rad2Deg, 0, 0);
                if ((a + q0 * (b - a) + q1 * (c - b) + q2 * (nose - c)).y < .015f) break;
            }
            return grazing[plan] = new Vector3(all * .6f, all * .4f, Mathf.Max(all * .5f, nod) - all);
        }

        float low = -1;   // not known yet

        static float Bump(float p, float from, float top, float to) => p <= from || p >= to ? 0 : Mathf.SmoothStep(0, 1, p < top ? (p - from) / (top - from) : (to - p) / (to - top));

        // what lies over the standing and walking: attacks, hurt, death, sleep, grazing, howling. Gives how far it has fallen on its side.
        float Extra(float dt, ref bool W, out float lean, out float ahead, out float sink)
        {
            void E(ref float v, bool on, float r) => v = Mathf.MoveTowards(v, on ? 1 : 0, dt * r);
            string P = plan.plan;
            bool still = !walking && once == null;
            E(ref rest, still && act == "sleep", .8f); E(ref eat, still && act == "graze", 1.4f); E(ref howl, still && act == "howl", 1.6f); E(ref sit, still && act == "sit", 1.2f);
            E(ref aloft, flying && winged && !dead, .9f);
            more.Clear();
            void M(string n, float x, float y = 0, float z = 0) { more.TryGetValue(n, out var v); more[n] = v + new Vector3(x, y, z); }
            void Both(string n, float x, float y = 0, float z = 0) { M(n + "L", x, y, z); M(n + "R", x, -y, -z); }
            lean = 0; ahead = 0; sink = 0;
            float down = 0, nibble = S(t * 2.3f) * .05f;
            if (eat > 0)
            {
                // the nose to the ground; those that stand on two legs stoop for it
                if (plan.name == "wolf")
                {
                    // his neck is too short for it: he lowers his chest, folds his elbows back and leaves his feet where they are (the turns are worked out from his bones)
                    sink += eat * .07f / plan.real; M("hips", eat * .15f); M("spine", eat * .13f);
                    Both("f0", eat * .910f); Both("f1", -eat * 1.689f); Both("f2", eat * .499f); Both("h0", -eat * .393f); Both("h1", eat * .428f); Both("h2", -eat * .185f);
                    M("neck0", eat * (.88f + nibble)); M("neck1", eat * .32f); M("head", eat * (nibble - .10f));
                }
                else if (P == "quad") { var g = Grazing() * (Maned.Contains(plan.name) ? .5f : 1); M("neck0", eat * (g.x + nibble)); M("neck1", eat * g.y); M("head", eat * (g.z + nibble)); }
                else if (P == "bird") { float peck = eat * Mathf.Max(0, S(t * 1.1f)) > .2f ? .5f + .5f * Mathf.Abs(S(t * 8)) : 0; M("hips", peck * .55f); Both("l0", -peck * .55f); M("neck0", peck * .5f); M("neck1", peck * .4f); }
                else { M("spine", eat * .7f); M("neck0", eat * .3f); }
            }
            if (howl > 0) { float h = howl * (.75f + .25f * S(t * 1.2f)); M("neck0", -h * .35f); M("neck1", -h * .35f); M("head", -h * .5f); M("jaw", h * .35f); }
            // an old hunter carries its head low, below the line of its back, tries the air now and then, and stands with its weight on two of its feet
            if (plan.name == "wolf")
            {
                if (low < 0) low = act == "up" ? 0 : 1;
                E(ref low, once == null && !dead && !running && act != "sleep" && act != "graze" && act != "howl" && act != "sit" && act != "up", 1.2f);
                float air = Mathf.SmoothStep(0, 1, S(t * .45f) * 2 - .8f), stand = W ? 0 : low;
                M("neck0", low * .26f); M("neck1", low * (.13f - air * .10f)); M("head", -low * (.24f + air * .16f) + stand * air * S(t * 11) * .012f);
                M("f0L", stand * .10f); M("f0R", -stand * .07f); M("h0L", -stand * .10f); M("h1L", stand * .06f); M("h0R", stand * .09f);
            }
            if (sit > 0 && P == "quad") { M("hips", -sit * .62f); Both("f0", sit * .62f); Both("h0", -sit * .75f); Both("h1", sit * 1.75f); Both("h2", -sit * .55f); M("neck0", sit * .45f); sink += sit * hipHigh * .33f; }
            if (rest > 0)
            {
                if (P == "quad")
                {
                    sink += rest * hipHigh * .66f;
                    Both("f0", -rest * 1.15f); Both("f1", rest * 2.35f); Both("f2", -rest * .5f);
                    Both("h0", -rest * 1.05f); Both("h1", rest * 2.0f); Both("h2", -rest * 1.0f);
                    M("neck0", rest * .85f); M("neck1", rest * .55f); M("head", -rest * .55f, rest * .35f);
                }
                else if (P == "bird") { sink += rest * hipHigh * .55f; Both("l0", -rest * .9f); Both("l1", rest * 1.7f); Both("l2", -rest * .9f); M("neck0", -rest * .3f); M("neck1", rest * .1f, rest * .8f); M("head", rest * .3f, rest * 1.2f); }
                else if (P == "biped") { lean -= rest * Mathf.PI / 2; sink -= rest * plan.girth * .10f; }
                else if (P == "spider") { sink += rest * .12f; }
            }
            if (once != null)
            {
                onceAt += dt;
                float p = onceAt / onceFor;
                if (once == "attack")
                {
                    if (p >= 1) once = null;
                    float back = Bump(p, 0, .28f, .46f), hit = Bump(p, .30f, .46f, .95f);
                    ahead += (hit * .22f - back * .10f) * Mathf.Max(.5f, plan.leg);
                    bool other = turnAbout % 2 == 0;
                    string side = other ? "L" : "R";
                    float g = other ? -1 : 1;
                    if (plan.upper == "person" || P == "biped")
                    {
                        // small ones claw with one hand and then the other; the big bring both down
                        bool both = plan.real > 2;
                        if (both) { Both("a0", -back * 2.7f - hit * 1.0f, 0, back * .2f); Both("a1", -back * .7f + hit * .3f); }
                        else { M("a0" + side, -back * 2.3f - hit * 1.25f, g * hit * .5f, -g * back * .5f); M("a1" + side, -back * .9f + hit * .1f); M("chest", 0, g * (back * .35f - hit * .45f)); }
                        M("spine", hit * (both ? .55f : .3f) - back * .22f); M("jaw", (back + hit) * .3f); M("neck0", -hit * .25f);
                    }
                    else if (P == "quad" && Horned.Contains(plan.name)) { M("neck0", back * .55f + hit * .15f); M("neck1", back * .35f - hit * .35f); M("head", back * .45f - hit * .5f); Both("f0", back * .25f - hit * .35f); Both("h0", back * .2f + hit * .3f); }
                    else if (P == "quad" && Hooved.Contains(plan.name)) { lean -= (back + hit * .35f) * .55f; Both("f0", -back * 1.0f - hit * .5f); Both("f1", back * 1.3f); Both("h0", back * .45f); }
                    else if (P == "quad" && Clawed.Contains(plan.name) && turnAbout % 3 != 0) { lean -= back * .30f; M("f0" + side, -back * 1.5f - hit * .55f, g * hit * .4f); M("f1" + side, back * .9f - hit * .2f); M("neck0", -back * .1f); M("jaw", (back + hit) * .3f); M("spine", 0, g * hit * .15f); }
                    else if (P == "quad") { M("neck0", -back * .35f + hit * .35f); M("neck1", -back * .2f - hit * .1f); M("head", -back * .15f - hit * .2f); M("jaw", Bump(p, .12f, .36f, .50f) * .75f); Both("f0", back * .2f - hit * .4f); Both("h0", back * .25f + hit * .4f); }
                    else if (P == "bird") { M("hips", -back * .35f + hit * .3f); Both("l0", back * .35f - hit * .3f); M("neck0", -back * .4f + hit * .7f); M("neck1", -back * .3f + hit * .3f); M("jaw", Bump(p, .15f, .36f, .5f) * .5f); }
                    else if (P == "serpent") { for (int i = 1; i < 5; i++) M("u" + i, -back * .22f + hit * (i < 3 ? .34f : .1f)); M("head", -back * .3f - hit * .1f); M("jaw", Bump(p, .1f, .36f, .55f) * .8f); ahead += hit * .12f; }
                    else if (P == "spider") { lean -= back * .3f; foreach (var n in new[] { "L0", "R0" }) M("p1" + n, -back * .9f + hit * .4f); M("jaw", back * .5f); ahead += hit * .12f; }
                    else { M("head", -back * .3f + hit * .2f); M("jaw", Bump(p, .1f, .36f, .55f) * .7f); ahead += hit * .1f; }
                }
                else if (once == "hurt")
                {
                    if (p >= 1) once = null;
                    float k = Bump(p, 0, .25f, 1), g = turnAbout % 2 == 0 ? -1 : 1;
                    ahead -= k * .09f; M("neck0", -k * .35f, g * k * .3f); M("head", k * .25f, g * k * .4f); M("jaw", k * .4f); M("spine", -k * .18f, g * k * .12f); M("chest", 0, 0, g * k * .1f); sink += k * hipHigh * .06f;
                    Both("a0", -k * .5f); 
                }
                else
                {
                    onceAt = Mathf.Min(onceAt, onceFor);
                    float k = Mathf.Clamp01(p), fall = k * k;
                    W = false;
                    float buckle = Bump(p, 0, .5f, 1.6f);
                    if (P == "biped") { lean -= fall * Mathf.PI / 2; sink -= fall * plan.girth * .10f; Both("a0", -buckle * .5f, 0, fall * .8f); Both("l1", fall * .25f); }
                    else if (P == "serpent" || P == "fish" || P == "frog" || P == "wisp" || P == "seal") { for (int i = 1; i < 6; i++) { M("u" + i, k * .20f); } M("head", k * .3f); sink += P == "wisp" ? k * .5f : 0; down = P == "serpent" ? 0 : fall; }
                    else if (P == "spider") { sink += fall * .22f; for (int i = 0; i < 4; i++) { M("p0L" + i, 0, 0, -fall * .5f); M("p0R" + i, 0, 0, fall * .5f); M("p1L" + i, 0, 0, fall * 1.3f); M("p1R" + i, 0, 0, -fall * 1.3f); } }
                    else { down = fall; Both("f0", -fall * .3f); Both("f1", fall * .7f); Both("h0", fall * .25f); Both("h1", -fall * .2f); Both("l0", -fall * .4f); M("neck0", fall * .5f); M("head", fall * .2f); M("jaw", fall * .25f); }
                }
            }
            return down;
        }

        static readonly HashSet<string> Horned = new HashSet<string> { "aurochs", "boar", "cow", "deer", "elk", "goat", "red_deer", "roe_deer", "sheep", "wild_goat", "unicorn", "pig", "gazelle", "saiga", "ibex", "bighorn_sheep", "reindeer", "tapir" };
        // a long mane is stiff and would stand up from a neck bent all the way down, so these only lower it
        static readonly HashSet<string> Maned = new HashSet<string> { "horse", "kelpie", "unicorn" };
        static readonly HashSet<string> Hooved = new HashSet<string> { "horse", "kelpie", "camel" };
        static readonly HashSet<string> Clawed = new HashSet<string> { "bear", "badger", "cat", "wildcat", "lynx", "griffon", "dragon", "weasel", "otter", "polar_bear", "snow_leopard", "jaguar", "marmot", "beaver" };

        void Wings(float br)
        {
            float beat = t * Mathf.Clamp(11 / Mathf.Sqrt(Mathf.Max(.05f, plan.real)) * .55f, 4.5f, 26), flap = S(beat), glide = plan.real > .4f && S(t * .7f + turnAbout) > .35f ? .25f : 1;
            for (int i = 0; i < 2; i++)
            {
                string n = i == 0 ? "L" : "R";
                float g = i == 0 ? 1 : -1, e = br * .018f * g;
                // a wing whose second joint lies back along the body is a folded bird's wing, as the griffon's is
                bool jointed = named.TryGetValue("w1" + n, out int next) && Mathf.Abs(bones[next].localPosition.x) > Mathf.Abs(bones[next].localPosition.z);
                if (jointed)
                {
                    // skin wings, half open at rest: out flat, then up and down, the tips a beat behind
                    float a = aloft, cower = once == "attack" ? Mathf.Sin(Mathf.Clamp01(onceAt / onceFor) * Mathf.PI) * .35f : 0;
                    R("w0" + n, 0, 0, e + g * (a * (.55f - flap * .62f * glide) - cower)); R("w1" + n, 0, 0, e + g * a * (.25f - S(beat - .9f) * .35f * glide)); R("w2" + n, 0, 0, g * a * (.1f - S(beat - 1.6f) * .25f * glide));
                    continue;
                }
                R("w0" + n, 0, 0, e);
                if (aloft <= 0 || !named.TryGetValue("w0" + n, out int w)) { if (named.TryGetValue("w0" + n, out int z)) bones[z].localScale = Vector3.one; continue; }
                // a folded wing lies back along the body: it is swung out to the side, laid flat and drawn out to its length
                var open = Quaternion.AngleAxis(g * (flap * 38 * glide - 6), Vector3.forward) * Quaternion.LookRotation(i == 0 ? Vector3.right : Vector3.left, Vector3.back);
                bones[w].localRotation = Quaternion.Slerp(bones[w].localRotation, open, Mathf.Clamp01(aloft * 3));
                bones[w].localScale = new Vector3(1, 1 + .35f * Mathf.Clamp01(aloft * 3), 1 + .85f * Mathf.Clamp01(aloft * 3));
            }
            if (aloft <= 0) return;
            foreach (var n in new[] { "L", "R" })
            {
                // legs drawn up behind
                R("l0" + n, aloft * 1.1f); R("l1" + n, aloft * .5f); R("l2" + n, aloft * .6f);
                if (plan.plan == "quad") { R("f0" + n, -aloft * .5f); R("f1" + n, aloft * 1.2f); R("h0" + n, aloft * .8f); R("h1" + n, aloft * .3f); }
            }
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

        public void Destroy() { Object.Destroy(root.gameObject); Object.Destroy(coat); if (live != null) Object.Destroy(live); if (eye != null) Object.Destroy(eye); if (skin != null) { Object.Destroy(skin); Object.Destroy(face); } }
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
            "wren wyvern " +
            "camel gazelle saiga ibex bighorn_sheep reindeer polar_bear snow_leopard jaguar jackal snow_fox snow_hare marmot beaver tapir monkey " +
            "sand_viper rattlesnake python vulture golden_eagle ptarmigan red_grouse bustard curlew crane parrot").Split(' '));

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
