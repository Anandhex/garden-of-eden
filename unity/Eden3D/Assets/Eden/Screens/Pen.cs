// Drawing with Unity's painter: small pictures written as SVG paths, so they stay sharp at any size, and the lines of the maps.
using System.Collections.Generic;
using System.Globalization;
using UnityEngine;
using UnityEngine.UIElements;

namespace GardenOfEden.Screens
{
    public static class Pen
    {
        /// <summary>One step of a path: m, l, c, q or z, with its points.</summary>
        struct Go { public char how; public Vector2 a, b, c; }
        static readonly Dictionary<string, List<Go>> Read = new Dictionary<string, List<Go>>();

        // M L H V C Q Z, large or small, which is all these pictures use
        static List<Go> Steps(string path)
        {
            if (Read.TryGetValue(path, out var known)) return known;
            var all = new List<Go>();
            Vector2 at = Vector2.zero, first = at;
            int i = 0;
            float Next()
            {
                while (i < path.Length && (path[i] == ' ' || path[i] == ',')) i++;
                int from = i;
                if (i < path.Length && path[i] == '-') i++;
                bool dot = false;
                while (i < path.Length && (char.IsDigit(path[i]) || path[i] == '.' && !dot)) { dot |= path[i] == '.'; i++; }
                return float.Parse(path.Substring(from, i - from), CultureInfo.InvariantCulture);
            }
            bool More() { while (i < path.Length && (path[i] == ' ' || path[i] == ',')) i++; return i < path.Length && !char.IsLetter(path[i]); }
            while (i < path.Length)
            {
                if (path[i] == ' ') { i++; continue; }
                char w = path[i++];
                bool by = char.IsLower(w);
                Vector2 P() { float x = Next(), y = Next(); return by ? at + new Vector2(x, y) : new Vector2(x, y); }
                char k = char.ToLowerInvariant(w);
                if (k == 'z') { all.Add(new Go { how = 'z' }); at = first; continue; }
                do
                {
                    if (k == 'h') { float x = Next(); at = new Vector2(by ? at.x + x : x, at.y); all.Add(new Go { how = 'l', a = at }); }
                    else if (k == 'v') { float y = Next(); at = new Vector2(at.x, by ? at.y + y : y); all.Add(new Go { how = 'l', a = at }); }
                    else if (k == 'c') { var g = new Go { how = 'c', a = P(), b = P(), c = P() }; at = g.c; all.Add(g); }
                    else if (k == 'q') { var g = new Go { how = 'q', a = P(), b = P() }; at = g.b; all.Add(g); }
                    else { at = P(); all.Add(new Go { how = k, a = at }); if (k == 'm') { first = at; k = 'l'; } }
                }
                while (More());
            }
            return Read[path] = all;
        }

        /// <summary>Lay a path down, from its own square to where it goes, ready to fill or stroke.</summary>
        public static void Path(Painter2D p, string path, Vector2 at, float scale)
        {
            p.BeginPath();
            foreach (var g in Steps(path))
                switch (g.how)
                {
                    case 'm': p.MoveTo(at + g.a * scale); break;
                    case 'l': p.LineTo(at + g.a * scale); break;
                    case 'c': p.BezierCurveTo(at + g.a * scale, at + g.b * scale, at + g.c * scale); break;
                    case 'q': p.QuadraticCurveTo(at + g.a * scale, at + g.b * scale); break;
                    case 'z': p.ClosePath(); break;
                }
        }

        public static void Disc(Painter2D p, Vector2 at, float r, Color c)
        {
            p.fillColor = c;
            p.BeginPath();
            p.Arc(at, r, Angle.Degrees(0), Angle.Degrees(360));
            p.Fill();
        }

        /// <summary>A ring, whole or in this many dashes.</summary>
        public static void Ring(Painter2D p, Vector2 at, float r, Color c, float wide, int dashes = 0)
        {
            p.strokeColor = c;
            p.lineWidth = wide;
            int n = Mathf.Max(1, dashes);
            for (int i = 0; i < n; i++)
            {
                float a = 360f * i / n;
                p.BeginPath();
                p.Arc(at, r, Angle.Degrees(a), Angle.Degrees(dashes > 0 ? a + 210f / n : 360));
                p.Stroke();
            }
        }

        /// <summary>A line through points; with a dash, in pieces that long.</summary>
        public static void Line(Painter2D p, List<Vector2> pts, Color c, float wide, float dash = 0)
        {
            if (pts.Count < 2) return;
            p.strokeColor = c;
            p.lineWidth = wide;
            p.lineJoin = LineJoin.Round;
            p.lineCap = LineCap.Round;
            p.BeginPath();
            p.MoveTo(pts[0]);
            if (dash <= 0) { for (int i = 1; i < pts.Count; i++) p.LineTo(pts[i]); p.Stroke(); return; }
            float left = dash;
            bool on = true;
            for (int i = 1; i < pts.Count; i++)
            {
                Vector2 a = pts[i - 1], b = pts[i];
                float len = (b - a).magnitude, gone = 0;
                while (len - gone > left)
                {
                    gone += left;
                    var q = Vector2.Lerp(a, b, gone / len);
                    if (on) p.LineTo(q); else p.MoveTo(q);
                    on = !on;
                    left = on ? dash : dash * .8f;
                }
                left -= len - gone;
                if (on) p.LineTo(b);
            }
            p.Stroke();
        }
    }

    /// <summary>A small picture of a thing or a page, in the colour its class gives it (`color`).</summary>
    public class Icon : VisualElement
    {
        readonly string[] art;

        /// <summary>By the thing's name, or by its kind when the name has no picture of its own.</summary>
        public Icon(string name, string kind, string classes)
        {
            art = Icons.For(name, kind);
            Make.With(this, "icon " + classes);
            pickingMode = PickingMode.Ignore;
            generateVisualContent += Draw;
        }

        void Draw(MeshGenerationContext ctx)
        {
            float s = Mathf.Min(contentRect.width, contentRect.height) / 24;
            if (s <= 0) return;
            var p = ctx.painter2D;
            var at = new Vector2((contentRect.width - 24 * s) / 2, (contentRect.height - 24 * s) / 2);
            var c = resolvedStyle.color;
            p.lineJoin = LineJoin.Round;
            p.lineCap = LineCap.Round;
            // a wash inside the shape, then its line
            p.fillColor = new Color(c.r, c.g, c.b, c.a * .24f);
            Pen.Path(p, art[0], at, s);
            p.Fill();
            p.strokeColor = c;
            p.lineWidth = Mathf.Max(1.2f, 1.5f * s);
            Pen.Path(p, art[0], at, s);
            p.Stroke();
            if (art.Length < 2) return;
            p.lineWidth = Mathf.Max(1, 1.2f * s);
            Pen.Path(p, art[1], at, s);
            p.Stroke();
        }
    }
}
