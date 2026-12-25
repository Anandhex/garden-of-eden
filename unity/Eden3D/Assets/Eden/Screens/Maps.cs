// The two maps. ChartMap is the player's own (N126): country they have seen is inked in, country only on a map someone drew them is pale,
// the rest is bare parchment; a place is filled in once visited, an outline when only seen, dashed when on a map or heard of. It is drawn
// small in the corner and large in the menu, to drag and zoom. RealmMap is the kingdoms with their towns and roads. Same drawing as the
// browser's (packages/client: adapter/web/chart.ts and realmMap.ts).
using System;
using System.Collections.Generic;
using GardenOfEden.Net;
using GardenOfEden.World;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.UIElements;

namespace GardenOfEden.Screens
{
    public class ChartMap : VisualElement
    {
        static readonly Color Ink = new Color32(58, 42, 24, 255), Paper = new Color32(205, 185, 143, 255), River = new Color32(95, 143, 174, 255), Road = new Color32(122, 90, 52, 255), Been = new Color32(124, 63, 29, 255), Red = new Color32(210, 60, 42, 255);
        static readonly Dictionary<char, Color32> Country = new Dictionary<char, Color32> { ['g'] = new Color32(156, 168, 104, 255), ['w'] = new Color32(88, 122, 72, 255), ['h'] = new Color32(158, 138, 100, 255), ['m'] = new Color32(112, 134, 112, 255), ['s'] = new Color32(214, 196, 142, 255), ['f'] = new Color32(196, 178, 92, 255) };
        static readonly Dictionary<string, string> Known = new Dictionary<string, string> { ["been"] = "Visited", ["seen"] = "Seen, not visited", ["map"] = "On your map, not visited", ["told"] = "Heard of, not visited" };

        readonly Hud hud;
        readonly bool small;
        readonly Image land;
        readonly VisualElement ink, names, tip;
        readonly Label tipName, tipText;
        readonly List<Label> pool = new List<Label>();
        int used;
        Texture2D picture;
        Chart chart;
        Vector2 look, drawn;
        float scale, up, drawnUp = -999;
        bool follow = true, dragging;
        Vector2 from;

        public bool known => chart != null;

        public ChartMap(Hud hud, bool small)
        {
            this.hud = hud;
            this.small = small;
            scale = small ? .26f : .5f;
            Ui.With(this, small ? "chart small" : "chart");
            Add(land = new Image { scaleMode = ScaleMode.StretchToFill, pickingMode = PickingMode.Ignore });
            Ui.With(land, "layer");
            Add(ink = Ui.Air("layer fill-all"));
            ink.generateVisualContent += Draw;
            Add(names = Ui.Air("layer fill-all"));
            RegisterCallback<GeometryChangedEvent>(_ => Paint());
            RegisterCallback<DetachFromPanelEvent>(_ => dragging = false);
            if (small) return;

            tip = Ui.Air("chart-tip", tipName = Ui.Text("", "chart-tip-name"), tipText = Ui.Text("", "chart-tip-text"));
            Hud.Show(tip, false);
            Add(tip);
            Add(Ui.Box("chart-tools", Ui.Press("+", "square", () => Zoom(1.4f, null)), Ui.Press("−", "square", () => Zoom(1 / 1.4f, null)), Ui.Press("Where I am", "small", Home)));
            var key = Ui.Air("chart-key");
            foreach (var k in Known) key.Add(Ui.Air("line-up", new Mark(k.Key), Ui.Text(k.Value, "key-text")));
            key.Add(Ui.Text("Pale land is only on a map you hold. North is up.", "key-text"));
            Add(key);
            RegisterCallback<PointerDownEvent>(e => { if (e.target != this) return; dragging = true; from = e.localPosition; this.CapturePointer(e.pointerId); });
            RegisterCallback<PointerUpEvent>(e => { dragging = false; this.ReleasePointer(e.pointerId); });
            RegisterCallback<PointerMoveEvent>(e =>
            {
                Vector2 p = e.localPosition;
                if (!dragging) { Point(p); return; }
                follow = false;
                look -= (p - from) / scale;
                from = p;
                Hud.Show(tip, false);
                Paint();
            });
            RegisterCallback<PointerLeaveEvent>(_ => Hud.Show(tip, false));
            RegisterCallback<WheelEvent>(e => { Zoom(e.delta.y < 0 ? 1.2f : 1 / 1.2f, e.localMousePosition); e.StopPropagation(); });
        }

        /// <summary>Back to where the player is.</summary>
        public void Home() { follow = true; Paint(); }

        public void Set(Chart c)
        {
            if (c == chart) return;
            chart = c;
            if (picture != null) { UnityEngine.Object.Destroy(picture); picture = null; }
            if (c != null) land.image = picture = Land(c);
            Paint();
        }

        // the country as a picture, a dot to a cell: stretched and smoothed, so its edges run like a wash
        static Texture2D Land(Chart c)
        {
            var t = new Texture2D(c.w, c.h, TextureFormat.RGBA32, false, false) { filterMode = FilterMode.Bilinear, wrapMode = TextureWrapMode.Clamp };
            var px = new Color[c.w * c.h];
            for (int y = 0; y < c.h; y++)
            {
                string row = y < c.rows.Count ? c.rows[y] : "";
                for (int x = 0; x < c.w; x++)
                {
                    char ch = x < row.Length ? row[x] : ' ';
                    var col = new Color(Paper.r, Paper.g, Paper.b, 0);
                    if (Country.TryGetValue(char.ToLowerInvariant(ch), out var k)) { col = k; col.a = char.IsLower(ch) ? .27f : .96f; }
                    px[(c.h - 1 - y) * c.w + x] = col;   // Unity's pictures start at the bottom
                }
            }
            t.SetPixels(px);
            t.Apply(false);
            return t;
        }

        // on the open land the world has the player in the same tiles, fresher than the map; lost, the map only knows the last sure place
        Vector2 Here()
        {
            var m = hud.eden.mirror;
            return m.map?.kind == "road" && !chart.lost ? new Vector2((float)m.player.x, (float)m.player.y) : new Vector2(chart.at.x, chart.at.y);
        }

        /// <summary>Drawn again when the player has moved or turned.</summary>
        public void Tick()
        {
            if (chart == null) return;
            var at = Here();
            up = hud.eden.turned;
            if ((at - drawn).sqrMagnitude < 1 && Mathf.Abs(Mathf.DeltaAngle(up, drawnUp)) < 2) return;
            drawn = at;
            drawnUp = up;
            Paint();
        }

        Vector2 On(double x, double y) => new Vector2((float)(x - look.x) * scale + contentRect.width / 2, (float)(y - look.y) * scale + contentRect.height / 2);

        void Zoom(float by, Vector2? at)
        {
            float was = scale;
            scale = Mathf.Clamp(scale * by, .08f, 1.6f);
            // what is under the pointer stays under it
            if (at != null && !follow) { var p = at.Value - contentRect.size / 2; look += p / was - p / scale; }
            Paint();
        }

        void Paint()
        {
            if (chart == null || contentRect.width < 8) return;
            if (follow) look = Here();
            var p = On(chart.x0, chart.y0);
            land.style.left = p.x;
            land.style.top = p.y;
            land.style.width = chart.w * chart.cell * scale;
            land.style.height = chart.h * chart.cell * scale;
            Names();
            ink.MarkDirtyRepaint();
        }

        static float Size(ChartPlace q) => Icons.Towns.TryGetValue(q.kind, out float r) ? r * 1.15f : 7.5f;
        static bool Town(ChartPlace q) => Icons.Towns.ContainsKey(q.kind);

        // ---- words ----

        // letters are about this wide; close enough to keep the names off each other
        static float Half(string s, bool town) => s.Length * (town ? 4.1f : 3.3f);

        void Word(string s, Vector2 at, string classes)
        {
            if (used == pool.Count) { var l = Ui.Text("", "map-name"); pool.Add(l); names.Add(l); }
            var e = pool[used++];
            e.text = s;
            foreach (var c in new[] { "town", "spot", "faint" }) e.EnableInClassList(c, classes.Contains(c));
            e.style.left = at.x;
            e.style.top = at.y;
            Hud.Show(e, true);
        }

        void Names()
        {
            used = 0;
            if (!small)
            {
                float w = contentRect.width, h = contentRect.height;
                var taken = new List<Vector3>();
                var all = new List<ChartPlace>(chart.places);
                all.Sort((a, b) => (Town(b) ? Size(b) : 0).CompareTo(Town(a) ? Size(a) : 0));
                foreach (var q in all)
                {
                    bool town = Town(q);
                    if (!town && scale < .45f) continue;
                    var p = On(q.x, q.y);
                    if (p.x < 0 || p.y < 0 || p.x > w || p.y > h) continue;
                    string s = Ui.Capital(q.name);
                    float y = p.y + Size(q) + 9, half = Half(s, town);
                    if (taken.Exists(t => Mathf.Abs(t.x - p.x) < t.z + half && Mathf.Abs(t.y - y) < 16)) continue;
                    taken.Add(new Vector3(p.x, y, half));
                    Word(s, new Vector2(p.x, y), (town ? "town" : "spot") + (q.known == "been" ? "" : " faint"));
                }
                foreach (var e in Edges()) Word(e.q.name, new Vector2(Mathf.Clamp(e.at.x, Half(e.q.name, true) + 14, w - Half(e.q.name, true) - 14), e.at.y + (e.at.y > h / 2 ? -18 : 18)), "town" + (e.q.known == "been" ? "" : " faint"));
                foreach (var q in chart.ways) { var p = On(q.x, q.y); if (p.x > 0 && p.y > 0 && p.x < w && p.y < h) Word(q.text, p + Vector2.down * 12, "spot faint"); }
            }
            for (int i = used; i < pool.Count; i++) Hud.Show(pool[i], false);
        }

        struct Edge { public ChartPlace q; public Vector2 at, way; }

        // the settlements they know of past the edge of the map: an arrow and a name at the edge, that way
        List<Edge> Edges()
        {
            float w = contentRect.width / 2, h = contentRect.height / 2;
            var outs = new List<Edge>();
            foreach (var q in chart.places)
            {
                if (!Town(q)) continue;
                var d = On(q.x, q.y) - new Vector2(w, h);
                if (Mathf.Abs(d.x) > w || Mathf.Abs(d.y) > h) outs.Add(new Edge { q = q, way = d });
            }
            outs.Sort((a, b) => a.way.sqrMagnitude.CompareTo(b.way.sqrMagnitude));
            var put = new List<Edge>();
            foreach (var e in outs)
            {
                if (put.Count == 10) break;
                float k = Mathf.Min((w - 14) / Mathf.Max(1, Mathf.Abs(e.way.x)), (h - 14) / Mathf.Max(1, Mathf.Abs(e.way.y)));
                var at = new Vector2(w, h) + e.way * k;
                if (put.Exists(o => Mathf.Abs(o.at.x - at.x) < 100 && Mathf.Abs(o.at.y - at.y) < 30)) continue;
                put.Add(new Edge { q = e.q, at = at, way = e.way.normalized });
            }
            return put;
        }

        // ---- lines ----

        void Draw(MeshGenerationContext ctx)
        {
            if (chart == null) return;
            var p = ctx.painter2D;
            float size = small ? .7f : 1, w = contentRect.width, h = contentRect.height;
            List<Vector2> Points(int[] pts)
            {
                // only what is on the sheet, and a little over
                var l = new List<Vector2>();
                bool any = false;
                for (int i = 0; i + 1 < pts.Length; i += 2)
                {
                    var q = On(pts[i], pts[i + 1]);
                    any |= q.x > -200 && q.y > -200 && q.x < w + 200 && q.y < h + 200;
                    if (l.Count == 0 || (q - l[l.Count - 1]).sqrMagnitude > 2) l.Add(q);
                }
                return any ? l : new List<Vector2>();
            }
            foreach (var r in chart.rivers) Pen.Line(p, Points(r.pts), River, Mathf.Max(2.2f * size, (float)r.half * 2 * scale));
            foreach (var r in chart.roads) Pen.Line(p, Points(r.pts), Road, (r.main ? 3 : 2) * size, r.main ? 0 : 6 * size);
            var order = chart.places.FindAll(q => { var s = On(q.x, q.y); return s.x > -20 && s.y > -20 && s.x < w + 20 && s.y < h + 20; });
            order.Sort((a, b) => (Town(a) ? Size(a) : 0).CompareTo(Town(b) ? Size(b) : 0));
            foreach (var q in order) Spot(p, On(q.x, q.y), Size(q) * size, q.kind, q.known);
            if (!small)
                foreach (var e in Edges())
                {
                    var side = new Vector2(-e.way.y, e.way.x);
                    p.fillColor = e.q.known == "been" ? Been : (Color)new Color32(139, 117, 80, 255);
                    p.BeginPath();
                    p.MoveTo(e.at + e.way * 9);
                    p.LineTo(e.at - e.way * 4 + side * 6);
                    p.LineTo(e.at - e.way * 4 - side * 6);
                    p.ClosePath();
                    p.Fill();
                }
            var me = On(Here().x, Here().y);
            if (chart.lost) { Pen.Ring(p, me, Mathf.Max(24, 260 * scale), Red, 2, 24); return; }
            // the arrow points the way the camera looks
            var f = new Vector2(Mathf.Sin(up * Mathf.Deg2Rad), -Mathf.Cos(up * Mathf.Deg2Rad));
            var s2 = new Vector2(-f.y, f.x);
            float a = small ? 8 : 10;
            p.lineJoin = LineJoin.Round;
            p.fillColor = Red;
            p.strokeColor = new Color32(255, 244, 220, 255);
            p.lineWidth = 1.6f;
            for (int i = 0; i < 2; i++)
            {
                p.BeginPath();
                p.MoveTo(me + f * a);
                p.LineTo(me - f * a * .75f + s2 * a * .7f);
                p.LineTo(me - f * a * .35f);
                p.LineTo(me - f * a * .75f - s2 * a * .7f);
                p.ClosePath();
                if (i == 0) p.Fill(); else p.Stroke();
            }
        }

        /// <summary>A place: filled in once visited, an outline when only seen, dashed when only on a map or heard of.</summary>
        static void Spot(Painter2D p, Vector2 at, float r, string kind, string known)
        {
            bool been = known == "been";
            Pen.Disc(p, at, r, been ? Been : known == "seen" ? new Color(.94f, .89f, .78f) : new Color(.89f, .84f, .69f, .7f));
            Pen.Ring(p, at, r, been ? new Color(1, .89f, .65f) : Ink, been ? 1.5f : 1.2f, known == "map" ? 9 : known == "told" ? 14 : 0);
            float k = r * 1.35f / 16;
            var c = been ? new Color(1, .94f, .81f) : Ink;
            if (known == "told") c.a = .6f;
            p.strokeColor = c;
            p.lineWidth = Mathf.Max(1, 1.3f * k);
            p.lineJoin = LineJoin.Round;
            p.lineCap = LineCap.Round;
            Pen.Path(p, Icons.Place(kind), at - Vector2.one * 8 * k, k);
            p.Stroke();
        }

        class Mark : VisualElement
        {
            public Mark(string known)
            {
                Ui.With(this, "mark");
                pickingMode = PickingMode.Ignore;
                generateVisualContent += c => Spot(c.painter2D, contentRect.size / 2, 9, "village", known);
            }
        }

        // what the pointer is on: its name, whether they have been, and how they know of it
        void Point(Vector2 p)
        {
            ChartPlace best = null;
            float d = 16;
            if (chart != null) foreach (var q in chart.places) { float e = (On(q.x, q.y) - p).magnitude; if (e < d) { d = e; best = q; } }
            Hud.Show(tip, best != null);
            if (best == null) return;
            tipName.text = Ui.Capital(best.name);
            tipText.text = (Known.TryGetValue(best.known, out var k) ? k : "") + (string.IsNullOrEmpty(best.note) ? "." : ": " + best.note + ".");
            var at = On(best.x, best.y);
            tip.style.left = Mathf.Clamp(at.x, 140, contentRect.width - 140);
            tip.style.top = at.y - 14;
        }
    }

    /// <summary>The kingdoms: towns in their crown's colour with the roads between them, dungeons, wars, armies and carts. A click picks a place.</summary>
    public class RealmMap : VisualElement
    {
        static readonly Dictionary<string, float> Radius = new Dictionary<string, float> { ["hamlet"] = 7, ["village"] = 10, ["town"] = 14, ["city"] = 18, ["capital"] = 22 };
        static readonly Color Line = new Color32(122, 90, 52, 200), Ink = new Color32(58, 42, 24, 255);

        readonly VisualElement sheet, ink, names, legend;
        readonly Label tip;
        JObject realm;

        public RealmMap(Hud hud)
        {
            Ui.With(this, "realm");
            sheet = Ui.Box("chart");
            sheet.Add(ink = Ui.Air("layer fill-all"));
            sheet.Add(names = Ui.Air("layer fill-all"));
            sheet.Add(tip = Ui.Text("", "chart-tip chart-tip-text"));
            Hud.Show(tip, false);
            Add(sheet);
            Add(legend = Ui.Box("legend"));
            ink.generateVisualContent += Draw;
            sheet.RegisterCallback<GeometryChangedEvent>(_ => Names());
            sheet.RegisterCallback<ClickEvent>(e => { var s = At(e.localPosition); if (s != null) hud.client.Send(Intents.Select("realm", (string)s["id"])); });
            sheet.RegisterCallback<PointerMoveEvent>(e =>
            {
                var s = At(e.localPosition);
                Hud.Show(tip, s != null);
                if (s == null) return;
                string name = (string)s["byname"] ?? (string)s["name"];
                tip.text = (string)s["known"] == "heard" ? name + ": heard of, never visited." : name + ", a " + s["kind"] + " of " + (Crown(s)?["name"] ?? "no crown") + ": " + ((int?)s["population"] ?? 0).ToString("N0", System.Globalization.CultureInfo.InvariantCulture) + " people, prosperity " + Mathf.RoundToInt((float?)s["prosperity"] ?? 0) + ".";
                var at = Place(s);
                tip.style.left = Mathf.Clamp(at.x, 140, sheet.contentRect.width - 140);
                tip.style.top = at.y - 22;
            });
            sheet.RegisterCallback<PointerLeaveEvent>(_ => Hud.Show(tip, false));
        }

        IEnumerable<JToken> All(string what) => realm?[what] as JArray ?? new JArray();
        JToken Crown(JToken s) { foreach (var k in All("kingdoms")) if ((string)k["id"] == (string)s["kingdom"]) return k; return null; }
        static bool Is(JToken s, string what) => (bool?)s[what] == true;
        static float R(JToken s) => Radius.TryGetValue((string)s["kind"] ?? "", out float r) ? r : 6;

        // the sheet shows the country they know of, not the whole empty realm
        Rect part;
        void Fit()
        {
            float x0 = 1e9f, y0 = 1e9f, x1 = -1e9f, y1 = -1e9f;
            foreach (var what in new[] { "settlements", "dungeons" })
                foreach (var s in All(what)) { float x = (float)s["x"], y = (float)s["y"]; x0 = Mathf.Min(x0, x); y0 = Mathf.Min(y0, y); x1 = Mathf.Max(x1, x); y1 = Mathf.Max(y1, y); }
            if (x1 < x0) { x0 = y0 = 0; x1 = y1 = 100; }
            part = new Rect(x0 - 50, y0 - 50, x1 - x0 + 100, y1 - y0 + 100);
        }
        float Scale => Mathf.Min(2.4f, Mathf.Min(sheet.contentRect.width / part.width, sheet.contentRect.height / part.height));
        // things grow slower than the distances between them
        float Big => Mathf.Clamp(Scale, .8f, 1.25f);
        Vector2 On(float x, float y) => sheet.contentRect.size / 2 + (new Vector2(x, y) - part.center) * Scale;
        Vector2 Place(JToken s) => On((float)s["x"], (float)s["y"]);

        JToken At(Vector2 p)
        {
            JToken best = null;
            float d = 26;
            foreach (var s in All("settlements")) { float e = (Place(s) - p).magnitude; if (e < d) { d = e; best = s; } }
            return best;
        }

        public void Set(JObject r)
        {
            realm = r;
            Fit();
            legend.Clear();
            foreach (var k in All("kingdoms"))
            {
                var dot = Ui.Air("dot");
                if (ColorUtility.TryParseHtmlString((string)k["color"], out var c)) dot.style.backgroundColor = c;
                legend.Add(Ui.Air("line-up", dot, Ui.Text(k["name"] + ((string)k["ruler"] != null ? ", " + k["ruler"] : ""), "key-text")));
            }
            legend.Add(Ui.Text("Diamond: dungeon. Red ring: at war. Amber: raided.", "key-text"));
            Names();
        }

        void Names()
        {
            names.Clear();
            ink.MarkDirtyRepaint();
            if (realm == null || sheet.contentRect.width < 8) return;
            bool few = (realm["settlements"] as JArray)?.Count <= 24;
            foreach (var s in All("settlements"))
            {
                string kind = (string)s["kind"];
                // a few places have all their names; a crowded map only those that matter
                if (!few && kind != "capital" && kind != "city" && kind != "town" && !Is(s, "here") && (string)s["id"] != (string)realm["selected"]) continue;
                var l = Ui.Text((string)s["byname"] ?? (string)s["name"], "map-name town" + (Is(s, "abandoned") ? " faint" : ""));
                var at = Place(s);
                l.style.left = at.x;
                l.style.top = at.y - R(s) * Big - 13;
                names.Add(l);
            }
        }

        void Draw(MeshGenerationContext ctx)
        {
            if (realm == null) return;
            var p = ctx.painter2D;
            float k = Big;
            var by = new Dictionary<string, JToken>();
            foreach (var s in All("settlements")) by[(string)s["id"]] = s;
            var drawn = new HashSet<string>();
            foreach (var s in All("settlements"))
                foreach (var to in s["roads"] as JArray ?? new JArray())
                {
                    string a = (string)s["id"], b = (string)to;
                    if (!by.TryGetValue(b, out var t) || !drawn.Add(string.CompareOrdinal(a, b) < 0 ? a + "|" + b : b + "|" + a)) continue;
                    bool liege = (string)s["liege"] == b || (string)t["liege"] == a;
                    Pen.Line(p, new List<Vector2> { Place(s), Place(t) }, Line, liege ? 3 : 1.6f, liege ? 0 : 7);
                }
            foreach (var d in All("dungeons"))
            {
                var c = Place(d);
                float r = 9 * k;
                p.fillColor = Is(d, "cleared") ? new Color(.5f, .45f, .36f, .5f) : new Color(.29f, .16f, .3f, .95f);
                p.BeginPath();
                p.MoveTo(c + Vector2.up * r); p.LineTo(c + Vector2.right * r); p.LineTo(c + Vector2.down * r); p.LineTo(c + Vector2.left * r);
                p.ClosePath();
                p.Fill();
            }
            foreach (var s in All("settlements"))
            {
                var c = Place(s);
                float r = R(s) * k;
                string id = (string)s["id"];
                if (Is(s, "atWar") || Is(s, "raided")) Pen.Ring(p, c, r + 5, Is(s, "atWar") ? new Color(.78f, .16f, .1f) : new Color(.85f, .55f, .1f), 2.5f);
                Color fill = Color.gray;
                if (Crown(s) is JToken crown) ColorUtility.TryParseHtmlString((string)crown["color"], out fill);
                if (Is(s, "abandoned")) fill.a = .35f;
                Pen.Disc(p, c, r, fill);
                Pen.Ring(p, c, r, (string)s["known"] == "heard" ? new Color(Ink.r, Ink.g, Ink.b, .45f) : Ink, 1.4f);
                if (id == (string)realm["selected"]) Pen.Ring(p, c, r + 4, new Color(1, .97f, .88f), 2.5f);
                if (id == (string)realm["here"]) { Pen.Disc(p, c, 4.5f, new Color(1, .97f, .88f)); Pen.Disc(p, c, 3, new Color(.82f, .23f, .16f)); }
            }
            foreach (var c in All("carts"))
            {
                var at = Place(c);
                float r = Mathf.Min(5, 2 + ((float?)c["size"] ?? 1) / 3);
                Pen.Disc(p, at, r, new Color(.35f, .24f, .12f));
            }
            foreach (var a in All("armies"))
            {
                var at = Place(a);
                var red = new Color(.62f, .12f, .1f);
                if (a["target"] is JObject t) Pen.Line(p, new List<Vector2> { at, Place(t) }, red, 1.6f, 5);
                p.fillColor = red;
                p.BeginPath();
                p.MoveTo(at + new Vector2(0, -10)); p.LineTo(at + new Vector2(-8, 6)); p.LineTo(at + new Vector2(8, 6));
                p.ClosePath();
                p.Fill();
            }
        }
    }
}
