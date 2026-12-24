// A person: one of the faces and heads the maker baked, on one of seven dressed bodies, who walks, talks and blinks.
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
        public Vector4 hL, hM;
        public JToken look;

        public PersonPlan(string file)
        {
            var p = Pack.Load(file);
            var h = p.head;
            name = (string)h["name"]; body = (string)h["body"]; sex = (string)h["sex"]; age = (string)h["age"]; folk = (string)h["folk"]; job = (string)h["job"];
            tall = (float)h["tall"]; broad = (float)h["broad"];
            rig = new RigPlan(h["bones"]);
            near = p.Mesh(h["meshes"][0], rig.bind); far = p.Mesh(h["meshes"][1], rig.bind); face = p.Mesh(h["meshes"][2], rig.bind);
            pal = Pack.Vecs(h["pal"]);
            hL = Pack.Vec(h["hL"]); hM = Pack.Vec(h["hM"]);
            look = h["face"];
            moves = Moves.For(body);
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
        Moves.Clip now, was;
        float at, wasAt, blend = 1, blendFor = .3f, clock;
        public float pace = 1;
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

        public void Play(string name, float over = .3f)
        {
            if (now != null && now.name == name) return;
            if (!plan.moves.clips.TryGetValue(name, out var c)) return;
            was = now; wasAt = at;
            now = c; at = 0;
            blend = over > 0 && was != null ? 0 : 1; blendFor = Mathf.Max(.01f, over);
        }

        public void Tick(float dt)
        {
            at += dt * pace; wasAt += dt;
            blend = Mathf.Min(1, blend + dt / blendFor);
            var m = plan.moves;
            for (int i = 0; i < bones.Length; i++)
            {
                var q = m.Turn(now, i, at);
                bones[i].localRotation = blend < 1 ? Quaternion.Slerp(m.Turn(was, i, wasAt), q, blend) : q;
            }
            var h = m.Hip(now, at);
            bones[m.hips].localPosition = blend < 1 ? Vector3.Lerp(m.Hip(was, wasAt), h, blend) : h;
        }

        public void Face(float dt)
        {
            float t = clock += dt, b = (t + blinkAt) % 4.3f;
            void E(ref float v, float x, float r) => v += (x - v) * Mathf.Min(1, dt * r);
            blink = b < .16f ? Mathf.Sin(b / .16f * Mathf.PI) : 0;
            float s = t + blinkAt;
            E(ref open, talking && Mathf.Sin(s * 2.1f) > -.35f ? .35f + .55f * Mathf.Abs(Mathf.Sin(s * 9) * Mathf.Sin(s * 5.3f)) : 0, 18);
            E(ref smile, (!talking && now.name == "Idle" && s % 17 > 14.6f) || (talking && s % 9 > 7) ? 1 : 0, 7);
            if (smile > .75f && b > .16f) blink = Mathf.Max(blink, Mathf.SmoothStep(0, 1, (smile - .75f) / .25f));
            float l = Mathf.Sin(s * .7f);
            E(ref look, Mathf.Abs(l) > .75f ? Mathf.Sign(l) : 0, 8);
            // the maker looks out of the page the other way round
            drawn.SetVector("lv", new Vector4(blink, open, smile, look));
        }

        public void Destroy() { Object.Destroy(root.gameObject); Object.Destroy(skin); Object.Destroy(drawn); }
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
