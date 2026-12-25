// How each kind of land looks underfoot (packages/shared/src/nature/landLooks.ts, copied here as Resources/Eden/Models/lands.bytes by
// `npm run flora`): the colour of its grass, soil and rock, how tall and thick the grass stands, what small life is in the air. And what the
// grounds that are neither grass nor path are made of: snow, broken rock, ash, heath, dry grass, red earth, sand.
using System.Collections.Generic;
using Newtonsoft.Json;
using UnityEngine;

namespace GardenOfEden.World
{
    public class LandLook
    {
        public float[] grass = { 1, 1, 1 }, soil = { 1, 1, 1 }, rock = { 1, 1, 1 };
        public float dry, tall = 1, thick = 1, flutter, dragon, firefly;
    }

    public class Lands
    {
        static Dictionary<string, LandLook> all;
        static readonly LandLook plain = new LandLook();
        /// <summary>How far the grass round the player is gone to straw; Day hands it to the shaders beside the snow.</summary>
        public static float Dry { get; private set; }

        /// <summary>How green the tops of stones are: little where little grows.</summary>
        public static float Bare { get; private set; }

        Vector4 grass, soil, rock;
        bool begun;

        /// <summary>The look of a land by its name; one not in the book looks like plains.</summary>
        public static LandLook Of(string land)
        {
            if (all == null)
            {
                var t = Resources.Load<TextAsset>("Eden/Models/lands");
                all = t != null ? JsonConvert.DeserializeObject<Dictionary<string, LandLook>>(System.Text.Encoding.UTF8.GetString(t.bytes)) : new Dictionary<string, LandLook>();
            }
            if (land != null && all.TryGetValue(land, out var l)) return l;
            return all.TryGetValue("plains", out l) ? l : plain;
        }

        /// <summary>Lead the colours towards those of the land underfoot: at once when the world begins, over some ten seconds when a border is crossed.</summary>
        public void Lead(string land, float dt)
        {
            var l = land == null ? plain : Of(land);
            float k = begun ? 1 - Mathf.Exp(-dt * .3f) : 1;
            begun = true;
            Vector4 Off(float[] c) => new Vector4(c[0] - 1, c[1] - 1, c[2] - 1, 0);
            grass = Vector4.Lerp(grass, Off(l.grass), k); soil = Vector4.Lerp(soil, Off(l.soil), k); rock = Vector4.Lerp(rock, Off(l.rock), k);
            Dry = Mathf.Lerp(Dry, l.dry, k); Bare = Mathf.Lerp(Bare, Mathf.Clamp01((.85f - l.thick) / .4f), k);
            // as distances from 1, so that nothing set means nothing changed
            Shader.SetGlobalVector("_EdenGrassTint", grass); Shader.SetGlobalVector("_EdenSoilTint", soil); Shader.SetGlobalVector("_EdenRockTint", rock);
        }

        /// <summary>A ground of its own colour, and how much of what is there it covers; nothing for grass, paths and water.</summary>
        public static Vector4 Skin(int g)
        {
            switch (g)
            {
                case Land.Sand: return new Vector4(.56f, .45f, .28f, .85f);
                case Land.Snow: return new Vector4(.64f, .69f, .77f, 1);
                case Land.Scree: return new Vector4(.36f, .345f, .325f, .92f);
                case Land.Ash: return new Vector4(.075f, .07f, .072f, .95f);
                case Land.Heath: return new Vector4(.17f, .125f, .10f, .62f);
                case Land.Dry: return new Vector4(.44f, .36f, .165f, .60f);
                case Land.Red: return new Vector4(.43f, .175f, .085f, .92f);
                default: return Vector4.zero;
            }
        }
    }
}
