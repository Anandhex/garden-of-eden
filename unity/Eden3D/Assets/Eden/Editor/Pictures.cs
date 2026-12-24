// How the maker's pictures come in: bump pictures are numbers, not colours, so Unity must not brighten them.
using UnityEditor;
using UnityEngine;

namespace GardenOfEden.World.Editing
{
    public class Pictures : AssetPostprocessor
    {
        // Raise this when the settings below change, so Unity brings the pictures in again.
        public override uint GetVersion() => 3;

        void OnPreprocessTexture()
        {
            if (!assetPath.Contains("/Eden/Textures/")) return;
            var t = (TextureImporter)assetImporter;
            string n = System.IO.Path.GetFileNameWithoutExtension(assetPath);
            bool bump = n.EndsWith("_n"), cut = n.StartsWith("leaf") || n.Contains("blades") || n == "flora";
            t.textureType = TextureImporterType.Default;
            // left alone, Unity 6 brought these in as cube maps, which load as nothing
            t.textureShape = TextureImporterShape.Texture2D;
            t.sRGBTexture = !bump;
            t.alphaIsTransparency = cut;
            t.mipmapEnabled = true;
            t.mipMapsPreserveCoverage = cut;
            t.alphaTestReferenceValue = .45f;
            t.wrapMode = n.Contains("blades") ? TextureWrapMode.Clamp : TextureWrapMode.Repeat;
            t.anisoLevel = 8;
            // the noise is looked at for its slopes, where squeezing shows as squares on the water
            t.textureCompression = n.Contains("noise") ? TextureImporterCompression.Uncompressed : bump ? TextureImporterCompression.CompressedHQ : TextureImporterCompression.Compressed;
        }
    }
}
