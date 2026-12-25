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
        public Mesh near, far, face;
        public RigPlan rig;
        public Moves moves;
        public Vector4[] pal;
        /// <summary>How their hands close.</summary>
        public Grip grip;
        public Vector4 hL, hM;
        public JToken look;

        public PersonPlan(string file)
        {
            var p = Pack.Load(file);
            var h = p.head;
            name = (string)h["name"]; body = (string)h["body"]; sex = (string)h["sex"]; age = (string)h["age"]; folk = (string)h["folk"]; job = (string)h["job"];
            tall = (float)h["tall"]; broad = (float)h["broad"];
            p.near = (m, at, to) => grip = Grip.Shape(m, at, to, rig);
            rig = new RigPlan(h["bones"]);
            near = p.Mesh(h["meshes"][0], rig.bind); far = p.Mesh(h["meshes"][1], rig.bind); face = p.Mesh(h["meshes"][2], rig.bind);
            pal = Pack.Vecs(h["pal"]);
            hL = Pack.Vec(h["hL"]); hM = Pack.Vec(h["hM"]);
            look = h["face"];
            moves = Moves.All;
        }

        /// <summary>Only a head, for a creature that has a person's.</summary>
        public PersonPlan(Pack p, JToken h, Matrix4x4[] bind)
        {
            near = p.Mesh(h["meshes"][0], bind); face = p.Mesh(h["meshes"][1], bind);
            pal = Pack.Vecs(h["pal"]);
            hL = Pack.Vec(h["hL"]); hM = Pack.Vec(h["hM"]);
            look = h["face"];
        }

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
        readonly SkinnedMeshRenderer near, far, face;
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
        Held held;
        /// <summary>What they hold (the game's own word for it), what they push or drive, and the colour of their cloth or banner.</summary>
        public string holds, rides;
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

        public Person(PersonPlan plan, Transform parent, string name, Vector4? cloth = null, float size = 1)
        {
            this.plan = plan;
            root = new GameObject(name).transform;
            root.SetParent(parent, false);
            root.localScale = new Vector3(plan.tall * plan.broad, plan.tall, plan.tall * plan.broad) * size;
            bones = plan.rig.Build(root);
            isArm = new bool[bones.Length];
            for (int i = 0; i < bones.Length; i++) { string n = plan.rig.names[i]; isArm[i] = n.StartsWith("Right") && (n.Contains("Arm") || n.Contains("Hand") || n.Contains("Shoulder")); }
            hipRest = plan.rig.pos[plan.moves.hips].y;
            skin = Kit.New("EdenPerson");
            var pal = (Vector4[])plan.pal.Clone();
            if (cloth.HasValue) pal[1] = cloth.Value;
            plan.Dress(skin, pal);
            drawn = Kit.New("EdenFace");
            plan.Draw(drawn);
            near = RigPlan.Skin(root, "near", plan.near, bones, skin, true, 1.9f);
            far = RigPlan.Skin(root, "far", plan.far, bones, skin, true, 1.9f);
            face = RigPlan.Skin(root, "face", plan.face, bones, drawn, false, 1.9f);
            blinkAt = Random.value * 4;
            Play("Idle", 0);
            at = Random.value * now.dur;
            Detail(1);
        }

        public void Detail(int l)
        {
            if (l == lod) return;
            lod = l;
            near.enabled = l == 0;
            far.enabled = l > 0;
            // from far off an ink line would swallow the person
            skin.SetShaderPassEnabled("SRPDefaultUnlit", l < 2);
        }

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
            once = c; onceFor = stay ? 1e9f : c.dur; pace = 1;
            return c.dur;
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
            at += dt * (once != null ? 1 : pace); wasAt += dt;
            blend = Mathf.Min(1, blend + dt / blendFor);
            if (once != null && (onceFor -= dt) <= 0) once = null;
            armOn = Mathf.MoveTowards(armOn, once != null ? 0 : armFor, dt * 5);
            var m = plan.moves;
            for (int i = 0; i < bones.Length; i++)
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
            held.thing = holds; held.make = make; held.rides = rides;
            held.Place(now.name, at, now.name != "Idle" && Walks.ContainsKey(now.name));
            Hands(dt);
        }

        /// <summary>How fast each way of going carries them, metres a second, for a grown man at its own pace.</summary>
        public static readonly Dictionary<string, float> Walks = new Dictionary<string, float>
        {
            ["Walk"] = 1.23f, ["Run"] = 3.76f, ["Stroll"] = .90f, ["Carry"] = .95f, ["Shoulder"] = .95f, ["Push"] = 1.01f, ["Pull"] = 1.01f, ["Stoop"] = .83f, ["Stagger"] = .83f, ["Skip"] = 1.3f, ["Creep"] = .56f,
        };
        /// <summary>Go on foot in this way, the feet keeping up with the ground.</summary>
        public void Go(string how, float speed, float over = .25f)
        {
            Play(how, over);
            if (once == null) pace = Mathf.Clamp(speed / Walks[how] / Mathf.Max(.4f, root.localScale.y * hipRest / .916f), .5f, 2.5f);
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
            E(ref smile, (!talking && now.name == "Idle" && s % 17 > 14.6f) || (talking && s % 9 > 7) || glad ? 1 : 0, 7);
            if (smile > .75f && b > .16f) blink = Mathf.Max(blink, Mathf.SmoothStep(0, 1, (smile - .75f) / .25f));
            if (shut) blink = 1;
            float l = Mathf.Sin(s * .7f);
            E(ref look, Mathf.Abs(l) > .75f ? Mathf.Sign(l) : 0, 8);
            // the maker looks out of the page the other way round
            drawn.SetVector("lv", new Vector4(blink, open, smile, look));
        }

        public void Destroy() { held?.Destroy(); Object.Destroy(root.gameObject); Object.Destroy(skin); Object.Destroy(drawn); }
    }

    /// <summary>The people the maker has baked, and who in the game looks like which of them.</summary>
    public class Cast
    {
        static readonly string[] Files =
        {
            "man11", "man24", "man37", "man53", "man68", "woman12", "woman25", "woman38", "woman54", "woman69", "guard71", "guard72", "priest81", "farmer91",
            "boy31", "girl32", "elder41", "elder43", "elf61", "dwarf62", "halfling63",
        };
        readonly Dictionary<string, PersonPlan> had = new Dictionary<string, PersonPlan>();
        public PersonPlan Player => Get("player");

        PersonPlan Get(string n)
        {
            if (!had.TryGetValue(n, out var p)) had[n] = p = new PersonPlan("person_" + n);
            return p;
        }

        public static int Number(string s) { unchecked { int h = 7; foreach (char c in s ?? "") h = h * 31 + c; return h & 0x7fffffff; } }

        /// <summary>The same person always gets the same face.</summary>
        public PersonPlan For(string id, string species, string sex, string age, string job)
        {
            int k = Number(id);
            if (species == "elf" || species == "dwarf" || species == "halfling") foreach (var f in Files) if (f.StartsWith(species)) return Get(f);
            if (string.IsNullOrEmpty(sex)) sex = Land.Hash(k, 1) < .5f ? "f" : "m";
            if (age == "child") return Get(sex == "f" ? "girl32" : "boy31");
            if (age == "elder" || age == "venerable") return Get(sex == "f" ? "elder43" : "elder41");
            job = job ?? "";
            string want = sex == "f" ? "woman" : job.Contains("guard") || job.Contains("watch") || job.Contains("soldier") ? "guard" : job.Contains("priest") || job.Contains("acolyte") || job.Contains("clerk") ? "priest"
                : job.Contains("farm") || job.Contains("shepherd") ? "farmer" : "man";
            var may = new List<string>();
            foreach (var f in Files) if (f.StartsWith(want) || (want == "farmer" && f.StartsWith("man"))) may.Add(f);
            return Get(may[(int)(Land.Hash(k, 2) * may.Count) % may.Count]);
        }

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
