// Shade in corners, light thrown from one thing to the next, and the small shadows where things touch (EdenNear.shader). It is laid over the picture when
// the solid things are drawn and before what is seen through, so mist, water and the lens come after it.
using UnityEngine;
using UnityEngine.Experimental.Rendering;
using UnityEngine.Rendering;
using UnityEngine.Rendering.RenderGraphModule;
using UnityEngine.Rendering.Universal;

namespace GardenOfEden.World
{
    public class Near : ScriptableRenderPass
    {
        readonly Camera cam;
        readonly Material mat;
        readonly MaterialPropertyBlock across = new MaterialPropertyBlock(), down = new MaterialPropertyBlock(), size = new MaterialPropertyBlock();
        /// <summary>Off, the picture is drawn without it: to compare, and for slow machines.</summary>
        public static bool on = true;

        public Near(Camera cam)
        {
            this.cam = cam;
            mat = Kit.New("EdenNear");
            renderPassEvent = RenderPassEvent.BeforeRenderingTransparents;
            ConfigureInput(ScriptableRenderPassInput.Depth);
            RenderPipelineManager.beginCameraRendering += Begin;
        }

        public void Dispose() { RenderPipelineManager.beginCameraRendering -= Begin; if (mat != null) Object.Destroy(mat); }

        void Begin(ScriptableRenderContext _, Camera c)
        {
            if (on && c == cam && mat != null) c.GetUniversalAdditionalCameraData().scriptableRenderer.EnqueuePass(this);
        }

        class Data { public TextureHandle from; public Material mat; public MaterialPropertyBlock with; public int pass; }

        public override void RecordRenderGraph(RenderGraph graph, ContextContainer frame)
        {
            var res = frame.Get<UniversalResourceData>();
            if (res.isActiveTargetBackBuffer) return;
            var d = frame.Get<UniversalCameraData>().cameraTargetDescriptor;
            d.width = Mathf.Max(1, d.width / 2); d.height = Mathf.Max(1, d.height / 2);
            d.msaaSamples = 1; d.depthStencilFormat = GraphicsFormat.None; d.graphicsFormat = GraphicsFormat.R16G16B16A16_SFloat;
            var a = UniversalRenderer.CreateRenderGraphTexture(graph, d, "near", false, FilterMode.Point);
            var b = UniversalRenderer.CreateRenderGraphTexture(graph, d, "near, smoothed", false, FilterMode.Point);
            across.SetVector("_NearWay", new Vector4(1f / d.width, 0, 0, 0)); down.SetVector("_NearWay", new Vector4(0, 1f / d.height, 0, 0));
            size.SetVector("_NearSize", new Vector4(1f / d.width, 1f / d.height, d.width, d.height));
            Pass(graph, "Eden near: gather", res.activeColorTexture, a, 0, null);
            Pass(graph, "Eden near: smooth across", a, b, 1, across);
            Pass(graph, "Eden near: smooth down", b, a, 1, down);
            Pass(graph, "Eden near: lay over", a, res.activeColorTexture, 2, size);
        }

        static readonly int Tex = Shader.PropertyToID("_BlitTexture"), Bias = Shader.PropertyToID("_BlitScaleBias");
        static readonly MaterialPropertyBlock none = new MaterialPropertyBlock();
        void Pass(RenderGraph graph, string name, TextureHandle from, TextureHandle to, int pass, MaterialPropertyBlock with)
        {
            using (var g = graph.AddRasterRenderPass<Data>(name, out var data))
            {
                data.from = from; data.mat = mat; data.pass = pass; data.with = with ?? none;
                g.UseTexture(from);
                g.UseAllGlobalTextures(true);
                g.SetRenderAttachment(to, 0, pass == 2 ? AccessFlags.ReadWrite : AccessFlags.WriteAll);
                g.SetRenderFunc((Data q, RasterGraphContext c) =>
                {
                    q.with.SetTexture(Tex, q.from); q.with.SetVector(Bias, new Vector4(1, 1, 0, 0));
                    c.cmd.DrawProcedural(Matrix4x4.identity, q.mat, q.pass, MeshTopology.Triangles, 3, 1, q.with);
                });
            }
        }
    }
}
