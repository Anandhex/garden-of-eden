// The light of the day: where the sun is, what the air makes of it (Heaven.cs), rain on the ground, lamps and lit windows after dark.
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

namespace GardenOfEden.World
{
    public class Day
    {
        class Key { public float h; public Color top, hor, sun; public float power, sky, night; }
        static Key K(float h, string t, string r, string s, float p, float k, float n)
        {
            ColorUtility.TryParseHtmlString(t, out var a); ColorUtility.TryParseHtmlString(r, out var b); ColorUtility.TryParseHtmlString(s, out var c);
            return new Key { h = h, top = a.linear, hor = b.linear, sun = c.linear, power = p, sky = k, night = n };
        }
        static readonly Key[] Keys =
        {
            K(0, "#0a1226", "#18233c", "#8fa8d8", .35f, .30f, 1), K(5, "#0f1a33", "#2a3350", "#8fa8d8", .35f, .34f, 1), K(6.4f, "#3b5a8c", "#e3a57c", "#ffb070", 1.5f, .6f, .45f),
            K(8, "#2f86dc", "#cfe8f2", "#ffe0b0", 3.1f, .85f, 0), K(12.5f, "#2479d8", "#bfe2f4", "#fff3dd", 3.7f, 1, 0), K(17, "#3a7fc8", "#f2dcb4", "#ffd9a0", 3.1f, .85f, 0),
            K(19.2f, "#354a7c", "#ef9a5e", "#ff8a45", 1.8f, .55f, .35f), K(20.4f, "#1a2548", "#5a4a62", "#9fb0d8", .4f, .38f, .85f), K(24, "#0a1226", "#18233c", "#8fa8d8", .35f, .30f, 1),
        };

        readonly Light sun;
        readonly Kit kit;
        readonly Transform dome;
        public float night;
        /// <summary>0 clear to 1 heavy: rain, storm, snow and fog dull the sun and thicken the air.</summary>
        public float dull, snow;
        /// <summary>For the light worked out here rather than in the shaders (Glow.cs).</summary>
        public Vector3 sunDir;
        public Color sunCol, skyCol;
        /// <summary>Whether it is raining; the world grows wet at once and dries slowly, and puddles stand longer still.</summary>
        public bool rain;
        float wet = -1, pools, level = 1;
        readonly Heaven heaven = new Heaven();

        public Day(Transform root, Kit kit)
        {
            this.kit = kit;
            var o = new GameObject("Sun");
            o.transform.SetParent(root, false);
            sun = o.AddComponent<Light>();
            sun.type = LightType.Directional;
            sun.shadows = LightShadows.Soft;
            RenderSettings.sun = sun;
            RenderSettings.fog = false;
            RenderSettings.ambientMode = AmbientMode.Flat;
            RenderSettings.ambientLight = Color.black;
            RenderSettings.skybox = null;
            var d = GameObject.CreatePrimitive(PrimitiveType.Sphere);
            Object.Destroy(d.GetComponent<Collider>());
            d.name = "Sky";
            dome = d.transform;
            dome.SetParent(root, false);
            dome.localScale = Vector3.one * 1500;
            var r = d.GetComponent<MeshRenderer>();
            r.sharedMaterial = Kit.New("EdenSky");
            r.shadowCastingMode = ShadowCastingMode.Off;
        }

        public void Set(float hour)
        {
            hour = Mathf.Repeat(hour, 24);
            int i = 0;
            while (i < Keys.Length - 2 && Keys[i + 1].h < hour) i++;
            Key a = Keys[i], b = Keys[i + 1];
            float t = (hour - a.h) / (b.h - a.h);
            float N(float x, float y) => Mathf.Lerp(x, y, t);
            Color top = Color.Lerp(a.top, b.top, t), hor = Color.Lerp(a.hor, b.hor, t), sc = Color.Lerp(a.sun, b.sun, t);
            float power = N(a.power, b.power);
            night = N(a.night, b.night);
            bool day = hour > 5.7f && hour < 20;
            float u = day ? (hour - 5.7f) / 14.3f : Mathf.Repeat(hour + 4, 24) / 9.7f;
            float el = Mathf.Sin(u * Mathf.PI) * (day ? 1.02f : .8f) + .09f, az = Mathf.Lerp(-1.9f, 1.9f, u) + .35f;
            // up in the east, over the south, down in the west
            var sd = new Vector3(-Mathf.Sin(az) * Mathf.Cos(el), Mathf.Sin(el), -Mathf.Cos(az) * Mathf.Cos(el) * .8f).normalized;
            sun.transform.rotation = Quaternion.LookRotation(-sd);
            sun.color = Color.white;
            sun.intensity = 1;
            sunDir = sd;
            // the air is reckoned as if the sun stood a little lower than it is drawn, for long golden mornings and evenings
            float air = day ? Mathf.Max(.012f, el - .55f * (1 - Mathf.Sin(u * Mathf.PI))) : 0;
            Vector3 V(Color c, float k) => new Vector3(c.r, c.g, c.b) * k;
            heaven.Set(air, sd, day ? night * .6f : 1, V(hor, .9f), V(top, 1.5f), dull);
            Vector3 light = day ? heaven.sun : V(sc, power * (1 - dull * .7f) * .9f);
            sunCol = new Color(light.x, light.y, light.z);
            Vector3 open = heaven.open, ground = Vector3.Scale(new Vector3(.20f, .17f, .115f), light * (Mathf.Max(sd.y, 0) * .75f) + open);
            skyCol = new Color(open.x, open.y, open.z) * .5f;
            // the eye opens wider as the light goes, but not so far that evening looks like noon
            level = Mathf.Pow(Mathf.Clamp(4.2f / Mathf.Max(.05f, (light.x + light.y + light.z) / 3 * Mathf.Max(sd.y, .05f) + (open.x + open.y + open.z) / 3), 1, 12), .42f);
            Shader.SetGlobalVector("_EdenSunDir", sd);
            Shader.SetGlobalVector("_EdenSunCol", light);
            Shader.SetGlobalVector("_EdenHor", heaven.low);
            Shader.SetGlobalVector("_EdenTop", heaven.high);
            Shader.SetGlobalVector("_EdenHemiSky", open);
            Shader.SetGlobalVector("_EdenHemiGround", ground);
            var fog = (Vector4)heaven.low;
            fog.w = Mathf.Lerp(.0026f, .010f, dull);
            Shader.SetGlobalVector("_EdenFog", fog);
            var glow = (Vector4)(light * (day ? .25f : .12f));
            glow.w = night;
            Shader.SetGlobalVector("_EdenSunTint", glow);
            Shader.SetGlobalVector("_EdenLand", new Vector4(snow, Lands.Dry, Lands.Bare, 0));
            kit.glassLit.SetVector("_Emis", Kit.Lin("#ff8a35") * night * .5f);
            kit.glow.SetVector("_Emis", new Vector4(1, .40f, .10f) * (.15f + night * 1.7f));
        }

        readonly Vector4[] at = new Vector4[4], col = new Vector4[4];
        /// <summary>What burns in the room the player is in: x, y, z and how brightly. While there is any, the street's lamps are left out.</summary>
        public List<Vector4> fires;
        public void Frame(Vector3 eye, List<float[]> lamps)
        {
            dome.position = eye;
            float to = rain ? 1 : 0, dt = Time.deltaTime;
            if (wet < 0) { wet = to; pools = to * .8f; }
            wet = Mathf.MoveTowards(wet, to, dt / (rain ? 12 : 150)); pools = Mathf.MoveTowards(pools, to, dt / (rain ? 45 : 400));
            Shader.SetGlobalVector("_EdenWet", new Vector4(wet, pools, to, 0));
            // eyes open wider under a roof
            Shader.SetGlobalVector("_EdenTone", new Vector4(Mathf.Lerp(fires != null ? 1.42f : 1.22f * level, 1.35f, night), Mathf.Lerp(1, .22f, night), Mathf.Lerp(1, .35f, night), Time.time));
            var warm = Kit.Lin("#ffa050") * night * 34;
            var cool = Kit.Lin("#7cc8ff") * night * 30;   // the mages' light
            for (int i = 0; i < 4; i++) { at[i] = new Vector4(0, -9999, 0); col[i] = Vector4.zero; }
            if (fires != null)
            {
                var fire = Kit.Lin("#ffb26a") * Mathf.Lerp(5.5f, 20, night);
                for (int i = 0; i < 4 && i < fires.Count; i++)
                {
                    float t = Time.time * 7 + fires[i].x * 5;
                    at[i] = new Vector4(fires[i].x, fires[i].y, fires[i].z);
                    col[i] = fire * fires[i].w * (1 + .05f * Mathf.Sin(t) + .04f * Mathf.Sin(t * 1.73f + 1));
                }
            }
            else if (night > .05f && lamps.Count > 0)
            {
                lamps.Sort((p, q) => Far(p, eye).CompareTo(Far(q, eye)));
                for (int i = 0; i < 4 && i < lamps.Count; i++) { at[i] = new Vector4(lamps[i][0], lamps[i][1], lamps[i][2]); col[i] = lamps[i].Length > 3 && lamps[i][3] > 0 ? cool : warm; }
            }
            Shader.SetGlobalVectorArray("_EdenLampPos", at);
            Shader.SetGlobalVectorArray("_EdenLampCol", col);
        }

        static float Far(float[] p, Vector3 e) => (p[0] - e.x) * (p[0] - e.x) + (p[2] - e.z) * (p[2] - e.z);
    }
}
