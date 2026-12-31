// Reads what the maker baked (Tools/maker/bake.js): one JSON header and one block of numbers, gzipped.
// Models are already in Unity's directions and face +z.
using System;
using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using System.Text;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.Rendering;

namespace GardenOfEden.World
{
    public class Pack
    {
        public readonly JObject head;
        readonly byte[] data;
        readonly int start;

        Pack(byte[] raw)
        {
            if (BitConverter.ToUInt32(raw, 0) != 0x314e4445) throw new InvalidDataException("not an Eden model file");
            int n = BitConverter.ToInt32(raw, 4);
            head = JObject.Parse(Encoding.UTF8.GetString(raw, 8, n));
            data = raw;
            start = 8 + n;
        }

        public static Pack Load(string name)
        {
            var t = Resources.Load<TextAsset>("Eden/Models/" + name);
            if (t == null) throw new FileNotFoundException("no model called " + name);
            var p = Read(t.bytes);
            Resources.UnloadAsset(t);
            return p;
        }

        public static Pack Read(byte[] gz)
        {
            using (var z = new GZipStream(new MemoryStream(gz), CompressionMode.Decompress))
            using (var m = new MemoryStream())
            {
                z.CopyTo(m);
                return new Pack(m.ToArray());
            }
        }

        public float[] Floats(int at, int n) { var o = new float[n]; Buffer.BlockCopy(data, start + at, o, 0, n * 4); return o; }
        public short[] Shorts(int at, int n) { var o = new short[n]; Buffer.BlockCopy(data, start + at, o, 0, n * 2); return o; }

        public byte[] Bytes(int at, int n) { var o = new byte[n]; Buffer.BlockCopy(data, start + at, o, 0, n); return o; }

        public Vector3[] Points(int at, int n)
        {
            var f = Floats(at, n * 3);
            var o = new Vector3[n];
            for (int i = 0; i < n; i++) o[i] = new Vector3(f[i * 3], f[i * 3 + 1], f[i * 3 + 2]);
            return o;
        }

        /// <summary>The triangles of a mesh, as it is kept in the file.</summary>
        public int[] Triangles(JToken m)
        {
            int q = start + (int)m["idx"], ni = (int)m["i"];
            var idx = new int[ni];
            if ((bool)m["big"]) for (int i = 0; i < ni; i++) idx[i] = BitConverter.ToInt32(data, q + i * 4);
            else for (int i = 0; i < ni; i++) idx[i] = BitConverter.ToUInt16(data, q + i * 2);
            return idx;
        }

        /// <summary>What to do with the full model of a person before it is handed over: the mesh, its points and which way they face.</summary>
        public Action<Mesh, Vector3[], Vector3[]> near;

        /// <summary>Extra numbers per point go into the mesh's uv channels, in the order the shader reads them.</summary>
        public Mesh Mesh(JToken m, Matrix4x4[] binds = null, bool keep = false)
        {
            int n = (int)m["n"];
            var mesh = new Mesh { name = (string)m["name"], indexFormat = (bool)m["big"] ? IndexFormat.UInt32 : IndexFormat.UInt16 };
            var pos = Points((int)m["pos"], n);
            mesh.SetVertices(pos);
            int o = start + (int)m["nor"];
            var nor = new Vector3[n];
            for (int i = 0; i < n; i++, o += 4) nor[i] = new Vector3((sbyte)data[o], (sbyte)data[o + 1], (sbyte)data[o + 2]).normalized;
            mesh.SetNormals(nor);
            int ch = 0;
            // Unity keeps where the points of a moving body were a picture ago in the fifth channel (TEXCOORD4) and writes over what is there, so a body's own fifth goes in the sixth, and its sixth in the seventh
            foreach (var c in m["ch"]) SetChannel(mesh, ch++ >= 4 && (bool)m["skin"] ? ch : ch - 1, Floats((int)c["o"], n * (int)c["c"]), (int)c["c"], n);
            if ((bool)m["skin"])
            {
                int a = start + (int)m["si"], b = start + (int)m["sw"];
                var w = new BoneWeight[n];
                for (int i = 0; i < n; i++, a += 4, b += 4)
                {
                    float s = data[b] + data[b + 1] + data[b + 2] + data[b + 3];
                    if (s <= 0) s = 1;
                    w[i] = new BoneWeight
                    {
                        boneIndex0 = data[a], boneIndex1 = data[a + 1], boneIndex2 = data[a + 2], boneIndex3 = data[a + 3],
                        weight0 = data[b] / s, weight1 = data[b + 1] / s, weight2 = data[b + 2] / s, weight3 = data[b + 3] / s,
                    };
                }
                mesh.boneWeights = w;
                mesh.bindposes = binds;
            }
            mesh.SetIndices(Triangles(m), MeshTopology.Triangles, 0, true);
            // where each point was before the creature moved: its coat is painted from this (x as the maker has it)
            if ((string)m["name"] == "body")
            {
                for (int i = 0; i < n; i++) pos[i].x = -pos[i].x;
                mesh.SetUVs(2, pos);
            }
            if (mesh.name == "near") near?.Invoke(mesh, pos, nor);
            mesh.UploadMeshData(!keep);
            return mesh;
        }

        static void SetChannel(Mesh mesh, int ch, float[] f, int c, int n)
        {
            if (c == 2)
            {
                var v = new Vector2[n];
                for (int i = 0; i < n; i++) v[i] = new Vector2(f[i * 2], f[i * 2 + 1]);
                mesh.SetUVs(ch, v);
            }
            else if (c == 3)
            {
                var v = new Vector3[n];
                for (int i = 0; i < n; i++) v[i] = new Vector3(f[i * 3], f[i * 3 + 1], f[i * 3 + 2]);
                mesh.SetUVs(ch, v);
            }
            else
            {
                var v = new Vector4[n];
                for (int i = 0; i < n; i++) v[i] = new Vector4(f[i * 4], f[i * 4 + 1], f[i * 4 + 2], f[i * 4 + 3]);
                mesh.SetUVs(ch, v);
            }
        }

        public static Vector4 Vec(JToken t, float w = 0)
        {
            var a = (JArray)t;
            return new Vector4((float)a[0], a.Count > 1 ? (float)a[1] : 0, a.Count > 2 ? (float)a[2] : 0, a.Count > 3 ? (float)a[3] : w);
        }

        public static Vector4[] Vecs(JToken t)
        {
            var o = new List<Vector4>();
            foreach (var v in t) o.Add(Vec(v, 1));
            return o.ToArray();
        }
    }
}
