// How the maker's pictures come in: bump pictures are numbers, not colours, so Unity must not brighten them.
using UnityEditor;
using UnityEngine;

namespace GardenOfEden.World.Editing
{
    public class Pictures : AssetPostprocessor
    {
        void OnPreprocessTexture()
        {
            if (!assetPath.Contains("/Eden/Textures/")) return;
            var t = (TextureImporter)assetImporter;
            string n = System.IO.Path.GetFileNameWithoutExtension(assetPath);
            bool bump = n.EndsWith("_n"), cut = n.StartsWith("leaf") || n.Contains("blades");
            t.textureType = TextureImporterType.Default;
            t.sRGBTexture = !bump;
            t.alphaIsTransparency = cut;
            t.mipmapEnabled = true;
            t.mipMapsPreserveCoverage = cut;
            t.alphaTestReferenceValue = .45f;
            t.wrapMode = n.Contains("blades") ? TextureWrapMode.Clamp : TextureWrapMode.Repeat;
            t.anisoLevel = 8;
            t.textureCompression = bump ? TextureImporterCompression.CompressedHQ : TextureImporterCompression.Compressed;
        }
    }
}
