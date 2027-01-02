// A person: one of the faces and heads the maker baked, on one of seven dressed bodies, who does every move in moves.bytes, talks and blinks.
using System.Collections.Generic;
using Newtonsoft.Json.Linq;
using UnityEngine;

namespace GardenOfEden.World
{
    public class PersonPlan
    {
        public string name, body, sex, age, folk, job;
        public float tall, broad;
        /// <summary>From the ground to the top of the head, as the model was made.</summary>
        public float high = 1.8f;
        public Mesh near, far, face;
        /// <summary>Loose locks over the hair and beard, seen close by; null for people without.</summary>
        public Mesh locks;
        public RigPlan rig;
        public Moves moves;
        public Vector4[] pal;
        /// <summary>How their hands close.</summary>
        public Grip grip;
        public Vector4 hL, hM;
        public JToken look;
        /// <summary>The name of their painted pictures, for the people built from parts (Tools/villager); null for the drawn ones.</summary>
        public string hero;
        /// <summary>One made as herself: the colours she was painted with stay hers.</summary>
        public bool herself => hero == "hero_dyer";
        /// <summary>How they stand with nothing to do.</summary>
        public string stand => herself ? "AtEase" : "Idle";
        readonly int[][] tris;
        Texture2D colour, bumps, young;
        Vector4 mid, own;

        public PersonPlan(string file)
        {
            var p = Pack.Load(file);
            var h = p.head;
            name = (string)h["name"]; body = (string)h["body"]; sex = (string)h["sex"]; age = (string)h["age"]; folk = (string)h["folk"]; job = (string)h["job"];
            tall = (float)h["tall"]; broad = (float)h["broad"]; if (h["high"] != null) high = (float)h["high"];
            p.near = (m, at, to) => grip = Grip.Shape(m, at, to, rig, Grip.From(p, h["grip"]));
            rig = new RigPlan(h["bones"]);
            // a painted person's meshes stay readable, so that they can be drawn without what a coat covers
            bool painted = h["hero"] != null;
            near = p.Mesh(h["meshes"][0], rig.bind, painted); far = p.Mesh(h["meshes"][1], rig.bind, painted); face = p.Mesh(h["meshes"][2], rig.bind, painted);
            if (painted) tris = new[] { p.Triangles(h["meshes"][0]), p.Triangles(h["meshes"][1]), p.Triangles(h["meshes"][2]) };
            if (painted && ((JArray)h["meshes"]).Count > 3) locks = p.Mesh(h["meshes"][3], rig.bind, painted);
            moves = Moves.All;
            hero = (string)h["hero"];
            if (hero != null) { colour = Kit.Pic(hero + "_c"); bumps = Kit.Pic(hero + "_n"); young = Kit.Pic(hero + "_young_n"); mid = Pack.Vec(h["mid"]); own = Pack.Vec(h["flesh"]); return; }
            pal = Pack.Vecs(h["pal"]);
            hL = Pack.Vec(h["hL"]); hM = Pack.Vec(h["hM"]);
            look = h["face"];
        }

        public int[] Triangles(int which) => tris[which];

        /// <summary>Only a head, for a creature that has a person's.</summary>
        public PersonPlan(Pack p, JToken h, Matrix4x4[] bind)
        {
            near = p.Mesh(h["meshes"][0], bind); face = p.Mesh(h["meshes"][1], bind);
            pal = Pack.Vecs(h["pal"]);
            hL = Pack.Vec(h["hL"]); hM = Pack.Vec(h["hM"]);
            look = h["face"];
        }

        /// <summary>A painted person's material, for the body or the face that moves.</summary>
        public Material Painted(bool face, Vector4? cloth, Vector4 hair, Vector4 flesh)
        {
            var m = Kit.New("EdenHero");
            m.SetTexture("_Col", colour); m.SetTexture("_Nm", bumps); if (young != null) { m.SetTexture("_Young", young); m.SetFloat("_HasYoung", 1); } m.SetTexture("_Grain", Kit.Pic("skin_grain_n")); m.SetVector("_Base", mid);
            // these are darker cloths than the drawn people wear, wool and leather
            if (cloth is Vector4 c) m.SetVector("_Dye", Worn(c));
            m.SetVector("_Hair", hair); if (flesh.w > 0) m.SetVector("_Skin", new Vector4(flesh.x / own.x, flesh.y / own.y, flesh.z / own.z, 1));
            if (face) { m.EnableKeyword("HERO_FACE"); m.SetFloat("_Lid", .13f); m.SetFloat("_Ball", 42); }
            return m;
        }

        /// <summary>The same for the locks, whose strands are cut out of flat strips.</summary>
        public Material Strands(Vector4 hair)
        {
            var m = Painted(false, null, hair, default);
            m.EnableKeyword("HERO_LOCK"); m.renderQueue = 2450;
            return m;
        }

        /// <summary>A clothes colour as wool and leather take it: darker, and less bright.</summary>
        public static Vector4 Worn(Vector4 c) { float g = c.x * .3f + c.y * .6f + c.z * .1f; c = Vector4.Lerp(c, new Vector4(g, g, g), .56f) * .35f; c.w = 1; return c; }

        /// <summary>The colours of the skin, hair and clothes.</summary>
        public void Dress(Material m, Vector4[] colours) { m.SetVectorArray("_Pal", colours); m.SetVector("hL", hL); m.SetVector("hM", hM); }

        float F(string k) => (float)look[k];

        /// <summary>The numbers a face is drawn from (Face.hlsl).</summary>
        public void Draw(Material m)
        {
            m.SetVector("e1", new Vector4(F("ex"), F("ez"), F("ew"), F("eh")));
            m.SetVector("e2", new Vector4(F("tilt"), F("lid"), F("lash"), F("iris")));
            m.SetVector("b1", new Vector4(F("bt"), F("ba"), F("bz"), F("barch")));
            m.SetVector("b2", new Vector4(F("bl"), F("bx"), F("round"), F("glow")));
            m.SetVector("m1", new Vector4(F("mw"), F("mz"), F("ms"), F("lip")));
            m.SetVector("x1", new Vector4(F("blush"), F("freck"), F("age"), F("stub")));
            m.SetVector("x2", new Vector4(F("scar"), F("moleX"), F("moleY"), F("fem")));
            m.SetVector("c1", Pack.Vec(look["c1"])); m.SetVector("c2", Pack.Vec(look["c2"])); m.SetVector("hc", Pack.Vec(look["hair"]));
            m.SetVector("lc", Pack.Vec(look["lipC"])); m.SetVector("sc", Pack.Vec(look["skin"]));
        }
    }

    public class Person
    {
        public readonly Transform root;
        public readonly PersonPlan plan;
        readonly Transform[] bones;
        readonly SkinnedMeshRenderer near, far, face, locks;
        readonly Material skin, drawn;
        Moves.Clip now, was, arm, once;
        float at, wasAt, blend = 1, blendFor = .3f, clock, armOn, onceFor;
        public float pace = 1;
        /// <summary>Where in a move they start, 0 to 1, so that two at the same work are not one.</summary>
        public float phase;
        /// <summary>How high they are set above the ground: in a saddle or on a cart.</summary>
        public float lift;
        readonly bool[] isArm;
        readonly float hipRest;
        readonly Transform headNow;
        readonly Matrix4x4 headRest;
        Held held;
        /// <summary>What they hold (the game's own word for it), what they push or drive, and the colour of their cloth or banner.</summary>
        public string holds, rides;
        /// <summary>At a stand of the place's own (Stands.cs).</summary>
        public bool placed;
        /// <summary>What the thing they hold is like, and a number of their own to choose among models by.</summary>
        public Net.Made make;
        public int own;
        public Vector4 dye = new Vector4(.6f, .2f, .15f, 1);
        /// <summary>A move done once is under way.</summary>
        public bool busy => once != null;
        public string doing => now.name;
        int lod = -1;
        // the living face
        float blink, open, smile, look, blinkAt;
        public bool talking;

        public Person(PersonPlan plan, Transform parent, string name, Vector4? cloth = null, float size = 1, Vector4 hair = default, Vector4 flesh = default)
        {
            this.plan = plan;
            root = new GameObject(name).transform;
            root.SetParent(parent, false);
            root.localScale = new Vector3(plan.tall * plan.broad, plan.tall, plan.tall * plan.broad) * size;
            bones = plan.rig.Build(root);
            isArm = new bool[bones.Length];
            for (int i = 0; i < bones.Length; i++) { string n = plan.rig.names[i]; isArm[i] = n.StartsWith("Right") && (n.Contains("Arm") || n.Contains("Hand") || n.Contains("Shoulder")); }
            hipRest = plan.rig.pos[plan.moves.hips].y;
            if (plan.hero != null) { skin = plan.Painted(false, cloth, hair, flesh); drawn = plan.Painted(true, cloth, hair, flesh); }
            else
            {
                skin = Kit.New("EdenPerson");
                var pal = (Vector4[])plan.pal.Clone();
                if (cloth.HasValue) pal[1] = cloth.Value;
                plan.Dress(skin, pal);
                drawn = Kit.New("EdenFace");
                plan.Draw(drawn);
            }
            dyed = cloth;
            near = RigPlan.Skin(root, "near", plan.near, bones, skin, true, 1.9f);
            far = RigPlan.Skin(root, "far", plan.far, bones, skin, true, 1.9f);
            face = RigPlan.Skin(root, "face", plan.face, bones, drawn, plan.hero != null, 1.9f);
            if (plan.locks != null) locks = RigPlan.Skin(root, "locks", plan.locks, bones, plan.Strands(hair), false, 1.9f);
            int hd = System.Array.IndexOf(plan.rig.names, "Head");
            headNow = bones[hd]; headRest = plan.rig.bind[hd];
            blinkAt = Random.value * 4;
            Play("Idle", 0);
            at = Random.value * now.dur;
            Detail(1);
        }

        public void Detail(int l)
        {
            if (l == lod) { if (l == 0) Own(); return; }
            lod = l;
            if (l == 0) Own();
            near.enabled = l == 0;
            far.enabled = l > 0;
            foreach (var w in worn) { w.near.enabled = l == 0; w.far.enabled = l > 0; if (w.strands != null) w.strands.enabled = l == 0 && furry; }
            // a painted person's far model has its own face
            face.enabled = plan.hero == null || l == 0;
            if (locks != null) locks.enabled = l == 0 && !outfit.EndsWith("+");
            // from far off an ink line would swallow the person
            skin.SetShaderPassEnabled("SRPDefaultUnlit", l < 2);
        }

        bool furry = true;
        /// <summary>Whether the loose hairs of a fur are drawn. From some steps off its painted hairs are enough, and a crowd in fur is slow to draw.</summary>
        public void Fur(bool on)
        {
            if (on == furry) return;
            furry = on;
            foreach (var w in worn) if (w.strands != null) w.strands.enabled = on && lod == 0;
        }

        /// <summary>Which of the faces made for this body is theirs (Faces.cs); below 0 the one it was made with.</summary>
        public int looks = -1;
        Mesh nearOf, faceOf;
        int tinted = -1;
        /// <summary>Seen close by, they have their own face.</summary>
        void Own()
        {
            var f = looks < 0 ? null : Faces.For(plan);
            if (f == null || f.count == 0) return;
            int i = looks % f.count;
            if (tinted != i) { tinted = i; f.Tint(skin, i); f.Tint(drawn, i); }
            near.sharedMesh = f.With(nearOf ?? plan.near, i, false, true); face.sharedMesh = f.With(faceOf ?? plan.face, i, true);
            if (locks != null) locks.sharedMesh = f.With(plan.locks, i, false);
            foreach (var w in worn) { w.near.sharedMesh = f.With(w.of, i, false); if (w.strands != null) w.strands.sharedMesh = f.With(w.ofStrands, i, false); }
        }

        bool shaded = true;
        /// <summary>Not drawn at all, because a house stands between (Behind.cs).</summary>
        public void Veil(bool on)
        {
            if (on == veiled) return;
            veiled = on;
            foreach (var r in root.GetComponentsInChildren<Renderer>(true)) r.forceRenderingOff = on;
        }
        bool veiled;

        /// <summary>Whether they throw a shadow; from far off nobody sees it, and it costs as much as the person.</summary>
        public void Shade(bool on)
        {
            if (on == shaded) return;
            shaded = on;
            var how = on ? UnityEngine.Rendering.ShadowCastingMode.On : UnityEngine.Rendering.ShadowCastingMode.Off;
            near.shadowCastingMode = far.shadowCastingMode = how;
            if (plan.hero != null) face.shadowCastingMode = how;
            foreach (var w in worn) w.near.shadowCastingMode = w.far.shadowCastingMode = how;
        }

        class Worn { public string kind; public SkinnedMeshRenderer near, far, strands; public Material mat, fur; public Mesh of, ofStrands; }
        readonly List<Worn> worn = new List<Worn>();
        readonly Vector4? dyed;
        string outfit = "";
        static readonly Vector4 Linen = new Vector4(.52f, .47f, .37f, 1);

        /// <summary>Puts on the clothes for the season: linen, wool, cloak or fur, or null for what they always wear; a hood goes up in the rain.</summary>
        public void Wear(string what, bool hood = false)
        {
            if (what != "linen" && what != "wool" && what != "cloak" && what != "fur") what = null;
            if (plan.name.Contains("guard")) hood = false;   // a helmet does as well
            string key = what + (hood ? "+" : "");
            if (key == outfit || plan.hero == null) return;
            outfit = key;
            foreach (var w in worn) { w.near.enabled = w.far.enabled = false; Gone(w.near.gameObject); Gone(w.far.gameObject); Gone(w.mat); if (w.strands != null) { w.strands.enabled = false; Gone(w.strands.gameObject); Gone(w.fur); } }
            worn.Clear();
            var fits = WearPlan.For(plan);
            int bits = 0;
            void On(string kind)
            {
                if (fits == null || !fits.sets.TryGetValue(kind, out var s)) return;
                bits |= WearPlan.Bits(kind);
                var m = Kit.New("EdenHero");
                m.SetTexture("_Col", s.colour); m.SetTexture("_Nm", s.bumps); m.SetVector("_Base", new Vector4(s.mid, s.mid, 0, 0)); m.SetFloat("_Coarse", 1);
                if (dyed is Vector4 c && kind != "fur") m.SetVector("_Dye", PersonPlan.Worn(c));
                worn.Add(new Worn { kind = kind, mat = m, of = s.near, near = RigPlan.Skin(root, kind, s.near, bones, m, shaded, 1.9f), far = RigPlan.Skin(root, kind + " far", s.far, bones, m, shaded, 1.9f) });
                if (s.strands != null)
                {
                    var hairs = new Material(m) { renderQueue = 2450 };
                    hairs.EnableKeyword("HERO_LOCK");
                    var put = worn[worn.Count - 1];
                    put.fur = hairs; put.ofStrands = s.strands; put.strands = RigPlan.Skin(root, kind + " strands", s.strands, bones, hairs, false, 1.9f);
                }
            }
            // a cloak and its hood, up or lying back, are one piece
            if (what == "cloak") On(hood ? "cloakhood" : "cloak");
            else { if (what == "wool" || what == "fur") On(what); if (hood && what != "linen") On("hood"); }
            if (fits != null) { near.sharedMesh = nearOf = fits.Bare(plan, 0, bits); far.sharedMesh = fits.Bare(plan, 1, bits); face.sharedMesh = faceOf = fits.Bare(plan, 2, bits); }
            // linen is what they have on already, undyed and bleached by the sun, with a little of its colour left
            var d = what == "linen" ? Vector4.Lerp(Linen, dyed ?? Linen, .22f) : dyed is Vector4 e ? PersonPlan.Worn(e) : Vector4.zero;
            skin.SetVector("_Dye", d); drawn.SetVector("_Dye", d);
            int l = lod; lod = -1; Detail(l);
        }

        static void Gone(Object o) { if (Application.isPlaying) Object.Destroy(o); else Object.DestroyImmediate(o); }

        /// <summary>Go on with this move until told otherwise. One done once is let finish first.</summary>
        public void Play(string name, float over = .3f)
        {
            if (once != null) return;
            Start(name, over);
        }

        /// <summary>Do this once, now, and then go back to what they were at. Gives how long it takes.</summary>
        public float Do(string name, float over = .12f, bool stay = false)
        {
            if (!plan.moves.clips.TryGetValue(name, out var c)) return 0;
            if (now == c) now = null;
            Start(name, over);
            once = c; onceFor = stay ? 1e9f : c.dur / Ease; pace = Ease;
            return c.dur / Ease;
        }

        /// <summary>Already at the end of it: someone found lying where they fell.</summary>
        public void AtEnd(string name) { if (now.name == name) return; Start(name, .3f); at = now.dur; }

        void Start(string name, float over)
        {
            if (now != null && now.name == name) return;
            if (!plan.moves.clips.TryGetValue(name, out var c)) return;
            was = now ?? c; wasAt = at;
            now = c; at = c.once ? 0 : phase * c.dur;
            blend = over > 0 && was != null ? 0 : 1; blendFor = Mathf.Max(.01f, over);
        }

        /// <summary>The right arm does something of its own (holds up a torch, plants a staff) while the rest goes on; null for nothing.</summary>
        public void Arm(string name) { if (name == null) armFor = 0; else if (plan.moves.clips.TryGetValue(name, out var c)) { arm = c; armFor = 1; } }
        float armFor;

        public Transform Bone(string n) => bones[System.Array.IndexOf(plan.rig.names, n)];
        /// <summary>Where a bone is when the body stands at rest.</summary>
        public Matrix4x4 Rest(string n) => plan.rig.bind[System.Array.IndexOf(plan.rig.names, n)].inverse;
        public float HipHeight => Rest("Hips").GetColumn(3).y;
        /// <summary>Where a bone is now, in the body's own space.</summary>
        public Matrix4x4 In(Transform b)
        {
            var m = Matrix4x4.identity;
            for (; b != root; b = b.parent) m = Matrix4x4.TRS(b.localPosition, b.localRotation, b.localScale) * m;
            return m;
        }

        public void Tick(float dt)
        {
            at += dt * (once != null ? Ease : pace); wasAt += dt;
            blend = Mathf.Min(1, blend + dt / blendFor);
            if (once != null && (onceFor -= dt) <= 0) once = null;
            armOn = Mathf.MoveTowards(armOn, once != null ? 0 : armFor, dt * 5);
            var m = plan.moves;
            // from far off the nearest of the thirty poses a second will do
            if (lod > 1 && blend >= 1 && armOn <= 0) m.Pose(now, at, bones);
            else for (int i = 0; i < bones.Length; i++)
            {
                var q = m.Turn(now, i, at);
                if (blend < 1) q = Quaternion.Slerp(m.Turn(was, i, wasAt), q, blend);
                if (armOn > 0 && isArm[i]) q = Quaternion.Slerp(q, m.Turn(arm, i, clock), armOn);
                bones[i].localRotation = q;
            }
            var h = m.Hip(now, at);
            if (blend < 1) h = Vector3.Lerp(m.Hip(was, wasAt), h, blend);
            bones[m.hips].localPosition = plan.rig.pos[m.hips] + h * hipRest;
            if (lod > 1) { if (held != null) { held.Hide(); } return; }
            if (held == null && (holds != null || rides != null || Held.Needs(now.name))) held = new Held(this, dye);
            if (held == null) { Hands(dt); return; }
            held.thing = holds; held.make = make; held.rides = rides; held.placed = placed;
            held.Place(now.name, at, now.name != "Idle" && Walks.ContainsKey(now.name));
            Hands(dt);
        }

        /// <summary>How fast each way of going carries them, metres a second, for a grown man at its own pace.</summary>
        public static readonly Dictionary<string, float> Walks = new Dictionary<string, float>
        {
            ["Walk"] = 1.23f, ["Run"] = 3.76f, ["Stroll"] = .90f, ["Carry"] = .95f, ["Shoulder"] = .95f, ["Push"] = 1.01f, ["Pull"] = 1.01f, ["Stoop"] = .83f, ["Stagger"] = .83f, ["Skip"] = 1.3f, ["Creep"] = .56f,
        };
        /// <summary>How long their legs are beside a grown man's.</summary>
        public float Leg => Mathf.Max(.4f, root.localScale.y * hipRest / .916f);
        /// <summary>How quickly they move for their size: like a pendulum, a long limb takes longer to swing, so a giant is slow and heavy and a halfling a little quick.</summary>
        public float Ease => Mathf.Clamp(1 / Mathf.Sqrt(Leg), .5f, 1.12f);
        /// <summary>Go on foot in this way, the feet keeping up with the ground.</summary>
        public void Go(string how, float speed, float over = .25f)
        {
            Play(how, over);
            if (once == null) pace = Mathf.Clamp(speed / Walks[how] / Leg, .5f / Mathf.Max(1, Leg), 2.5f);
        }

        static readonly HashSet<string> Flat = new HashSet<string> { "Wave", "Clap", "Pray", "Preach", "Beg", "Cast", "Channel", "Give", "Door", "Warm", "Dodge", "Hurt" },
            Fist = new HashSet<string> { "Punch", "Kick", "Block", "Ready", "Slash", "Backslash", "Overhead", "Thrust", "Loose", "Knock", "Tug", "Drive", "Jeer", "Cheer" };
        float closeR, closeL;
        /// <summary>Hands close round what they hold; else they hang loose, lie flat or make a fist, as the move needs.</summary>
        void Hands(float dt)
        {
            if (!plan.grip.shaped || lod > 0) return;
            float free = Flat.Contains(now.name) ? 0 : Fist.Contains(now.name) ? 1.5f : now.name == "Run" ? .8f : .3f;
            float r = held != null && held.closeR >= 0 ? held.closeR : free, l = held != null && held.closeL >= 0 ? held.closeL : free;
            if (closeR == r && closeL == l) return;
            closeR = Mathf.MoveTowards(closeR, r, dt * 7); closeL = Mathf.MoveTowards(closeL, l, dt * 7);
            near.SetBlendShapeWeight(0, closeR * 100); near.SetBlendShapeWeight(1, closeL * 100);
        }

        public void Face(float dt)
        {
            float t = clock += dt, b = (t + blinkAt) % 4.3f;
            void E(ref float v, float x, float r) => v += (x - v) * Mathf.Min(1, dt * r);
            blink = b < .16f ? Mathf.Sin(b / .16f * Mathf.PI) : 0;
            float s = t + blinkAt;
            bool glad = now.name == "Laugh" || now.name == "Dance" || now.name == "Cheer" || now.name == "Clap" || now.name == "Skip" || now.name == "Play" || now.name == "Wave", shut = now.name == "Sleep" || now.name == "Fall" || now.name == "Pray";
            E(ref open, talking && Mathf.Sin(s * 2.1f) > -.35f ? .35f + .55f * Mathf.Abs(Mathf.Sin(s * 9) * Mathf.Sin(s * 5.3f)) : 0, 18);
            E(ref smile, (!talking && now.name == plan.stand && s % 17 > 14.6f) || (talking && s % 9 > 7) || glad ? 1 : 0, 7);
            if (smile > .75f && b > .16f) blink = Mathf.Max(blink, Mathf.SmoothStep(0, plan.hero != null ? .3f : 1, (smile - .75f) / .25f));
            if (shut) blink = 1;
            float l = Mathf.Sin(s * .7f);
            E(ref look, Mathf.Abs(l) > .75f ? Mathf.Sign(l) : 0, 8);
            // the maker looks out of the page the other way round
            drawn.SetVector("lv", new Vector4(blink, open, smile, look));
            // a painted face moves by shifting its points, and those shifts turn with the head
            if (plan.hero != null) { var h = headNow.localToWorldMatrix * headRest; drawn.SetVector("_HeadX", h.GetRow(0)); drawn.SetVector("_HeadY", h.GetRow(1)); drawn.SetVector("_HeadZ", h.GetRow(2)); }
        }

        public void Destroy() { held?.Destroy(); foreach (var w in worn) Object.Destroy(w.mat); Object.Destroy(root.gameObject); Object.Destroy(skin); Object.Destroy(drawn); }
    }

    /// <summary>The people the maker has baked, and who in the game looks like which of them.</summary>
    public class Cast
    {
        static readonly string[] Files =
        {
            "man11", "man24", "man37", "man53", "man68", "woman12", "woman25", "woman38", "woman54", "woman69", "guard71", "guard72", "priest81", "farmer91",
            "hero_woman", "hero_dyer", "hero_fighter", "hero_man", "hero_trader", "hero_smith",
            "hero_boy", "hero_boy2", "hero_boy3", "hero_girl", "hero_girl2", "hero_girl3", "hero_gaffer", "hero_granny", "hero_guard", "hero_priest",
            "hero_elf_man", "hero_elf_woman", "hero_dwarf_man", "hero_dwarf_woman", "hero_half_man", "hero_half_woman", "hero_orc_man", "hero_orc_woman",
            "boy31", "girl32", "elder41", "elder43", "elf61", "dwarf62", "halfling63",
        };
        readonly Dictionary<string, PersonPlan> had = new Dictionary<string, PersonPlan>();
        public PersonPlan Player => Get("hero_man");

        PersonPlan Get(string n)
        {
            if (!had.TryGetValue(n, out var p)) had[n] = p = new PersonPlan("person_" + n);
            return p;
        }

        /// <summary>The new model where it has been built, and the old one until then.</summary>
        PersonPlan Get(string n, string old) => Get(Has(n) ? n : old);
        bool Has(string n) => had.ContainsKey(n) || Resources.Load<TextAsset>("Eden/Models/person_" + n) != null;

        public static int Number(string s) { unchecked { int h = 7; foreach (char c in s ?? "") h = h * 31 + c; return h & 0x7fffffff; } }

        static readonly HashSet<string> shaped = new HashSet<string> { "goblin", "hobgoblin", "ogre", "troll", "hill_giant", "frost_giant", "stone_giant", "ghoul", "wight", "dryad", "orc" };

        /// <summary>One of those that are no people but are shaped as people are; null for a beast.</summary>
        public PersonPlan Like(string species, string formBase, string sprite)
        {
            foreach (var s in new[] { species == "giant" ? "hill_giant" : species, formBase, sprite?.Replace("creature/", "") })
                if (s != null && shaped.Contains(s) && Has("hero_" + (s == "orc" ? "orc_man" : s))) return Get("hero_" + (s == "orc" ? "orc_man" : s));
            return null;
        }

        /// <summary>The same person always gets the same face.</summary>
        public PersonPlan For(string id, string species, string sex, string age, string job)
        {
            int k = Number(id);
            if (string.IsNullOrEmpty(sex)) sex = Land.Hash(k, 1) < .5f ? "f" : "m";
            if (species == "elf" || species == "dwarf" || species == "halfling" || species == "orc" && Has("hero_orc_man"))
                return Get("hero_" + (species == "halfling" ? "half" : species) + (sex == "f" ? "_woman" : "_man"), species == "elf" ? "elf61" : species == "dwarf" ? "dwarf62" : "halfling63");
            if (age == "child")
            {
                string one = sex == "f" ? "hero_girl" : "hero_boy", old = sex == "f" ? "girl32" : "boy31";
                int which = 1 + (int)(Land.Hash(k, 4) * 3);
                return which > 1 && Has(one + which) ? Get(one + which) : Get(one, old);
            }
            if (age == "elder" || age == "venerable") return sex == "f" ? Get("hero_granny", "elder43") : Get("hero_gaffer", "elder41");
            job = job ?? "";
            bool Is(params string[] of) { foreach (var o in of) if (job.Contains(o)) return true; return false; }
            float roll = Land.Hash(k, 2);
            if (sex == "f" && Is("weaver", "tailor", "dyer")) return Get("hero_dyer", "hero_woman");
            if (sex == "f") return Get(Is("guard", "watch", "soldier", "hunt", "mercenar") || roll > .72f ? "hero_fighter" : "hero_woman");
            if (Is("guard", "watch", "soldier")) return Get("hero_guard", roll < .5f ? "guard71" : "guard72");
            if (Is("priest", "acolyte", "clerk")) return Get("hero_priest", "priest81");
            if (Is("smith", "armour", "tanner")) return Get("hero_smith");
            if (Is("merchant", "trader", "inn", "noble", "steward")) return Get("hero_trader");
            return Get(roll < .5f ? "hero_man" : roll < .86f ? "hero_trader" : "hero_smith");
        }

        static readonly string[] Hairs = { "#2a1a12", "#120d0b", "#4a2d1c", "#61432c", "#79573a", "#96794f", "#673a24", "#3a2c26", "#6d655e" };
        static readonly string[] Fleshes = { "#c8937a", "#bf8a68", "#c98c63", "#a8693f", "#7d4a2b", "#5b3421" };
        static Vector4 Paint(string c) { ColorUtility.TryParseHtmlString(c, out var q); Vector4 v = q.linear; v.w = 1; return v; }
        /// <summary>Their own hair, the same every time; one in four keeps the colour the model was painted with.</summary>
        public static Vector4 Hair(string id) { float r = Land.Hash(Number(id), 11); return r < .25f ? Vector4.zero : Paint(Hairs[(int)((r - .25f) / .75f * Hairs.Length) % Hairs.Length]); }
        /// <summary>Their own skin, the same every time; two in five keep the painted one.</summary>
        public static Vector4 Flesh(string id) { float r = Land.Hash(Number(id), 12); return r < .4f ? Vector4.zero : Paint(Fleshes[(int)((r - .4f) / .6f * Fleshes.Length) % Fleshes.Length]); }

        /// <summary>The game's clothes colour, made a little brighter and moved round the wheel so a street is not all one brown.</summary>
        public static Vector4 Cloth(string tint, string id)
        {
            if (!ColorUtility.TryParseHtmlString(string.IsNullOrEmpty(tint) ? "#8b734f" : tint, out var c)) c = Color.gray;
            // hue, strength and lightness of the light itself (not of the screen's numbers), as the maker does it
            c = c.linear;
            float hi = Mathf.Max(c.r, Mathf.Max(c.g, c.b)), lo = Mathf.Min(c.r, Mathf.Min(c.g, c.b)), l = (hi + lo) / 2, d = hi - lo;
            float s = d < 1e-5f ? 0 : d / (1 - Mathf.Abs(2 * l - 1));
            Color.RGBToHSV(c, out float h, out _, out _);
            float[] turn = { 0, 0, .22f, .52f, -.05f, .08f, .42f, 0 };
            h = Mathf.Repeat(h + turn[(int)(Land.Hash(Number(id), 9) * 8) % 8], 1);
            s = Mathf.Clamp(s * 1.15f, .24f, .60f); l = Mathf.Clamp(l * 1.12f, .36f, .66f);
            float v = l + s * Mathf.Min(l, 1 - l);
            return Color.HSVToRGB(h, 2 * (1 - l / v), v);
        }
    }
}
