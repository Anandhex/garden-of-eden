// What makes it a film: clouds painted for the whole sky, the light that streams through dust and mist, and the lens it is all seen through.
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;

namespace GardenOfEden.World
{
    public class Film
    {
        const int Side = 1536;
        /// <summary>How long one painting of the sky takes, in seconds: a few rows each frame.</summary>
        const float Turn = 7;
        readonly Camera cam;
        readonly Material clouds;
        readonly RenderTexture[] sky = new RenderTexture[3];
        readonly Transform air;
        readonly VolumeProfile lens;
        readonly DepthOfField focus;
        readonly Bloom bloom;
        readonly Near near;
        int from = 0;
        float mix, done, full, grey;
        Vector2 drift = new Vector2(.13f, .41f);
        /// <summary>Where water throws up mist: x, y, z and how far it reaches.</summary>
        public Vector4[] mist = new Vector4[4];

        public Film(Camera cam, Transform root)
        {
            this.cam = cam;
            if (urp != null) whole = urp.renderScale;
            Shader.SetGlobalTexture("_EdenNoise", Kit.Pic("world_noise_n"));
            clouds = Kit.New("EdenClouds");
            clouds.SetTexture("_EdenVol", Vol());
            for (int i = 0; i < 3; i++)
            {
                sky[i] = new RenderTexture(Side, Side, 0, RenderTextureFormat.ARGBHalf, RenderTextureReadWrite.Linear) { name = "clouds " + i, filterMode = FilterMode.Bilinear, wrapMode = TextureWrapMode.Clamp };
                sky[i].Create();
            }

            // a net of points over the picture, which EdenAir.shader hangs before the camera
            const int W = 128, H = 80;
            var v = new Vector3[(W + 1) * (H + 1)]; var t = new int[W * H * 6];
            for (int j = 0, q = 0; j <= H; j++) for (int i = 0; i <= W; i++)
            {
                int k = j * (W + 1) + i;
                v[k] = new Vector3(i / (float)W, j / (float)H, 0);
                if (i == W || j == H) continue;
                t[q++] = k; t[q++] = k + W + 1; t[q++] = k + 1; t[q++] = k + 1; t[q++] = k + W + 1; t[q++] = k + W + 2;
            }
            var net = new Mesh { name = "air" };
            net.SetVertices(v); net.SetTriangles(t, 0);
            net.bounds = new Bounds(Vector3.zero, Vector3.one * 500);
            net.UploadMeshData(true);
            var o = new GameObject("Air");
            air = o.transform;
            air.SetParent(root, false);
            o.AddComponent<MeshFilter>().sharedMesh = net;
            var r = o.AddComponent<MeshRenderer>();
            r.sharedMaterial = Kit.New("EdenAir");
            r.shadowCastingMode = ShadowCastingMode.Off;

            near = new Near(cam);

            // the lens
            cam.allowHDR = true;
            var c = cam.GetUniversalAdditionalCameraData();
            c.renderPostProcessing = true;
            c.requiresDepthTexture = true;
            c.dithering = true;
            lens = ScriptableObject.CreateInstance<VolumeProfile>();
            var b = lens.Add<Bloom>(true);
            b.threshold.Override(1.4f); b.intensity.Override(.30f); b.scatter.Override(.74f); b.clamp.Override(48); b.tint.Override(new Color(1, .97f, .93f)); b.highQualityFiltering.Override(false);
            var g = lens.Add<Vignette>(true);
            g.intensity.Override(.18f); g.smoothness.Override(.45f);
            var a = lens.Add<ColorAdjustments>(true);
            a.postExposure.Override(.10f); a.contrast.Override(4); a.saturation.Override(0);
            // from the world's light to a picture: the curve of the film academy (ACES), which lets bright things go white and keeps the dark ones deep
            lens.Add<Tonemapping>(true).mode.Override(TonemappingMode.ACES);
            // the edge of the glass splits light a very little
            lens.Add<ChromaticAberration>(true).intensity.Override(.06f);
            // cool shade, warm light
            var s = lens.Add<SplitToning>(true);
            s.shadows.Override(new Color(.485f, .50f, .52f)); s.highlights.Override(new Color(.515f, .502f, .485f)); s.balance.Override(0);
            var n = lens.Add<FilmGrain>(true);
            n.type.Override(FilmGrainLookup.Thin1); n.intensity.Override(.14f); n.response.Override(.8f);
            bloom = b;
            focus = lens.Add<DepthOfField>(true);
            focus.mode.Override(DepthOfFieldMode.Gaussian);
            var vol = new GameObject("Lens").AddComponent<Volume>();
            vol.transform.SetParent(root, false);
            vol.isGlobal = true;
            vol.sharedProfile = lens;
        }

        public void Dispose() { near.Dispose(); if (urp != null) urp.renderScale = whole; }

        // When the game runs slow, the picture is drawn a little smaller and stretched, down to four fifths, where the eye hardly sees it; and whole again when there is time.
        readonly UniversalRenderPipelineAsset urp = GraphicsSettings.currentRenderPipeline as UniversalRenderPipelineAsset;
        float whole = 1, taken, since;
        const float Slow = 1 / 42f, Quick = 1 / 57f, Least = .8f;

        void Keep(float dt)
        {
            if (urp == null || Application.isBatchMode || dt <= 0 || dt > .25f) return;
            taken = taken == 0 ? dt : Mathf.Lerp(taken, dt, dt * 1.5f);
            if ((since += dt) < 2.5f) return;
            float to = taken > Slow ? Mathf.Max(whole * Least, urp.renderScale - .1f) : taken < Quick ? Mathf.Min(whole, urp.renderScale + .1f) : urp.renderScale;
            if (Mathf.Abs(to - urp.renderScale) < .01f) return;
            urp.renderScale = to; since = 0;
        }

        static Texture3D Vol()
        {
            var a = Resources.Load<TextAsset>("Eden/Models/world_vol");
            using (var z = new System.IO.Compression.GZipStream(new System.IO.MemoryStream(a.bytes), System.IO.Compression.CompressionMode.Decompress))
            using (var m = new System.IO.MemoryStream())
            {
                z.CopyTo(m);
                var t = new Texture3D(64, 64, 64, TextureFormat.RG16, false) { name = "cloud noise", wrapMode = TextureWrapMode.Repeat, filterMode = FilterMode.Bilinear };
                t.SetPixelData(m.ToArray(), 0);
                t.Apply(false, true);
                return t;
            }
        }

        void Paint(int which, float lo, float hi)
        {
            clouds.SetVector("_Rows", new Vector4(lo, hi, full, grey));
            Graphics.Blit(null, sky[which], clouds);
        }

        void Wind(Day day) => Shader.SetGlobalVector("_EdenWind", new Vector4(drift.x, drift.y, full, .46f * (1 - day.night) * (1 - day.dull)));

        /// <summary>The whole sky at once: when the world begins, or the light has jumped.</summary>
        public void Fresh(Day day)
        {
            full = Fullness(day); grey = day.dull;
            Wind(day);
            for (int i = 0; i < 2; i++) Paint(i, 0, 1.01f);
            from = 0; mix = 0; done = 0;
        }

        static float Fullness(Day d) => Mathf.Lerp(.60f, 1f, d.dull);

        public void Frame(float dt, Day day, float ground, float hour, float near)
        {
            Keep(Time.unscaledDeltaTime);
            drift += new Vector2(.00078f, .00031f) * dt * (1 + day.dull);
            full = Mathf.MoveTowards(full, Fullness(day), dt * .05f);
            grey = Mathf.MoveTowards(grey, day.dull, dt * .05f);
            Wind(day);
            // one picture gives way to the next while the third is painted
            float step = dt / Turn;
            Paint((from + 2) % 3, done, done + step + .0005f);
            done += step;
            mix = Mathf.Min(1, mix + step);
            if (done >= 1) { from = (from + 1) % 3; done = 0; mix = 0; }
            Shader.SetGlobalTexture("_EdenCloudA", sky[from]);
            Shader.SetGlobalTexture("_EdenCloudB", sky[(from + 1) % 3]);
            Shader.SetGlobalVector("_EdenCloudMix", new Vector4(mix, 0, 0, 0));

            var q = cam.transform.rotation;
            float t = Mathf.Tan(cam.fieldOfView * Mathf.Deg2Rad / 2);
            air.position = cam.transform.position;
            Shader.SetGlobalVector("_EdenCamR", q * Vector3.right * t * cam.aspect);
            Shader.SetGlobalVector("_EdenCamU", q * Vector3.up * t);
            Shader.SetGlobalVector("_EdenCamF", q * Vector3.forward);
            // mist lies on the ground at dawn and burns off by nine
            // a low sun shines along the dust and shows more of it
            float low1 = Mathf.Clamp01(1 - day.sunDir.y / .5f);
            float dawn = Mathf.Clamp01(1 - Mathf.Abs(hour - 6.6f) / 2.2f), low = Mathf.Max(dawn * .10f, Mathf.Max(day.dull * .024f, day.night * .016f));
            Shader.SetGlobalVector("_EdenAir", new Vector4(.007f * (1 + 1.6f * low1) * (1 - .8f * day.night), 16, low, ground));
            Shader.SetGlobalVectorArray("_EdenMist", mist);
            bloom.intensity.Override(Mathf.Lerp(.30f, .55f, day.night));
            // far things go a little soft, less so when looking down on the whole town
            focus.gaussianStart.Override(Mathf.Max(22, near * 5));
            focus.gaussianEnd.Override(Mathf.Max(140, near * 26));
            focus.gaussianMaxRadius.Override(.75f);
        }
    }
}
