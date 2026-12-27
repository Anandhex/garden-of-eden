// Pictures of rooms, doors and what goes on in a place, in the recorded town, each with how long it takes to draw:
// Unity -batchmode -projectPath . -executeMethod GardenOfEden.World.Editing.Events.Shoot -events "folder|step|step..."
// A step is words parted by blanks: a name for the picture, then any of
//   hour=21  yaw=0  pitch=.3  dist=6  room=file.json[=x,y] (from Tools/check/roomof.ts)  door=house[=2] (before the nth house of a kind)
//   yard (pack the ground round the player with everything a yard can have)
//   scene=scenes.json=raised,trade.stalls (parts of a scene file)  spot=feast=8 (so many metres before it)  mark=burning=12 (the nearest house)  page=inv (open that page of the menu)  shut (close it)
using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Reflection;
using GardenOfEden.Net;
using Newtonsoft.Json.Linq;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;

namespace GardenOfEden.World.Editing
{
    public static class Events
    {
        static readonly Dictionary<string, int[]> was = new Dictionary<string, int[]>();
        const BindingFlags Own = BindingFlags.Instance | BindingFlags.NonPublic | BindingFlags.Public;
        static float F(string s) => float.Parse(s, CultureInfo.InvariantCulture);

        public static void Shoot()
        {
            var a = Environment.GetCommandLineArgs();
            for (int i = 0; i < a.Length - 1; i++) if (a[i] == "-events") SessionState.SetString("events", a[i + 1]);
            EditorSceneManager.OpenScene("Assets/Eden/Scenes/Town.unity");
            EditorApplication.EnterPlaymode();
        }

        [InitializeOnLoadMethod]
        static void Again()
        {
            string to = SessionState.GetString("events", "");
            if (to == "" || !Application.isBatchMode) return;
            var steps = to.Split('|');
            int n = 0, frames = 0; float began = -1; var clock = new System.Diagnostics.Stopwatch();
            EditorApplication.update += () =>
            {
                if (!EditorApplication.isPlaying) return;
                Application.runInBackground = true;
                var eden = UnityEngine.Object.FindFirstObjectByType<Eden>();
                if (eden == null) return;
                eden.recordingOnly = true;
                if (n == 0 && (eden.folk == null || eden.folk.all.Count < 20 || Time.time < 7)) return;
                // the recording goes on saying what was there; what was asked for stays
                var map = eden.mirror?.map;
                if (began >= 0 && map?.locale != null && (scene != null && map.locale.more != scene || room != null && map.room != room))
                {
                    if (scene != null) { map.locale.more = scene; eden.mirror.ambience.fires = true; }
                    if (room != null) map.room = room;
                    typeof(Eden).GetMethod("Lay", Own).Invoke(eden, null);
                }
                try
                {
                    if (began < 0) { Step(eden, steps[++n].Split(' ')); began = Time.time; frames = Time.frameCount; clock.Restart(); return; }
                    if (Time.time - began < 2.5f) return;
                    float update = (float)clock.Elapsed.TotalMilliseconds / Mathf.Max(1, Time.frameCount - frames);
                    string name = steps[n].Split(' ')[0];
                    People.Take(eden.cam, steps[0] + "/" + name + ".png");
                    float best = 1e9f; for (int k = 0; k < 4; k++) best = Mathf.Min(best, People.Time1(eden.cam));
                    Debug.Log("EVENT " + name + " drawn in " + best.ToString("0.0", CultureInfo.InvariantCulture) + " ms, the rest of a frame " + update.ToString("0.0", CultureInfo.InvariantCulture) + " ms");
                    began = -1;
                    if (n + 1 < steps.Length) return;
                    SessionState.EraseString("events"); EditorApplication.Exit(0);
                }
                catch (Exception x) { Debug.Log("EVENT failed at " + steps[Mathf.Min(n, steps.Length - 1)] + ": " + x); SessionState.EraseString("events"); EditorApplication.Exit(1); }
            };
        }

        static Dictionary<string, JToken> scene; static Room room;
        static object Get(Eden e, string f) => typeof(Eden).GetField(f, Own).GetValue(e);
        static void Set(Eden e, string f, object v) => typeof(Eden).GetField(f, Own).SetValue(e, v);

        static void Step(Eden e, string[] words)
        {
            var land = (Land)Get(e, "land"); var m = e.mirror;
            void Lay() => typeof(Eden).GetMethod("Lay", Own).Invoke(e, null);
            void Stand(Vector3 at, float yaw, float back) { Set(e, "yaw", yaw); Set(e, "face", yaw); Set(e, "pos", at - Quaternion.Euler(0, yaw, 0) * Vector3.forward * back); }
            foreach (var word in words.Skip(1))
            {
                var k = word.Split('=');
                switch (k[0])
                {
                    case "hour":
                        Set(e, "ownHour", true);
                        typeof(Eden).GetProperty("hour").GetSetMethod(true).Invoke(e, new object[] { F(k[1]) });
                        ((Day)Get(e, "day")).Set(F(k[1]));
                        break;
                    case "yaw": Set(e, "yaw", F(k[1])); Set(e, "face", F(k[1])); break;
                    case "pitch": Set(e, "pitch", F(k[1])); break;
                    case "dist": Set(e, "dist", F(k[1])); Set(e, "distNow", F(k[1])); break;
                    case "page": e.GetComponent<Hud>().book.Open(k[1]); break;
                    case "shut": e.GetComponent<Hud>().book.Close(); break;
                    case "scene":
                    {
                        var from = JObject.Parse(File.ReadAllText(k[1]))["locale"]; var to = new JObject();
                        foreach (var part in k[2].Split(','))
                        {
                            var p = part.Split('.'); var v = from.SelectToken(part);
                            if (p.Length == 1) { to[p[0]] = v; continue; }
                            if (to[p[0]] == null) to[p[0]] = new JObject();
                            to[p[0]][p[1]] = v;
                        }
                        m.map.locale.more = scene = to.ToObject<Dictionary<string, JToken>>(); m.ambience.fires = true;
                        Lay();
                        break;
                    }
                    case "spot": { var s = m.stage.spots[k[1]]; Stand(new Vector3(land.X(s.x + s.w / 2), 0, land.Z(s.y + s.h / 2)), (float)Get(e, "yaw"), F(k[2])); break; }
                    case "mark":
                    {
                        var me = (Vector3)Get(e, "pos");
                        var b = m.plan.Where(z => z.w >= 4 && z.kind == "house").OrderBy(z => (new Vector2(land.X((int)z.x) - me.x, land.Z((int)z.y) - me.z)).sqrMagnitude).First();
                        m.marks = new List<Mark> { new Mark { id = "test", kind = k[1], x = b.x, y = b.y, w = b.w, h = b.h } };
                        Lay();
                        Stand(new Vector3(land.X((int)(b.x + b.w / 2)), 0, land.Z((int)(b.y + b.h / 2))), 0, F(k[2]));
                        break;
                    }
                    case "yard":
                    {
                        // one of every thing a yard can have, packed round the player: none of it may show in a room
                        var book = (PropBook)Get(e, "book"); var at = ((Vector3)Get(e, "pos"));
                        var d = new Dressing { kinds = book.kinds.Keys.Where(q => book.kinds[q].High < 3 && q != "paving").ToList() };
                        for (int b = -6; b <= 6; b++) for (int a = -6; a <= 6; a++)
                            d.at.Add(new double[] { d.at.Count * 7 % d.kinds.Count, land.TileX(at.x) + a + .5, land.TileY(at.z) + b + .5, d.at.Count % 4 * 1.571, 1 });
                        m.dressing = d;
                        Lay();
                        break;
                    }
                    case "door":
                    {
                        var all = m.plan.Where(z => z.door != null && z.kind == k[1]).OrderBy(z => z.id).ToArray(); var b = all[k.Length > 2 ? int.Parse(k[2]) % all.Length : 0];
                        int dx = 0, dy = 1;
                        if ((int)b.door.y <= (int)b.y && b.h > 1) dy = -1; else if ((int)b.door.y < (int)(b.y + b.h - 1)) { dy = 0; dx = (int)b.door.x <= (int)b.x ? -1 : 1; }
                        Stand(new Vector3(land.X((int)b.door.x), 0, land.Z((int)b.door.y)), dy == 0 ? -90f * dx : dy > 0 ? 0 : 180, 1.7f);
                        break;
                    }
                    case "room":
                    {
                        var j = JObject.Parse(File.ReadAllText(k[1])); int w = (int)j["w"], h = (int)j["h"], x0 = (int)Get(e, "sx") - w / 2, y0 = (int)Get(e, "sy") - h / 2;
                        var r = j["room"].ToObject<Room>(); r.x0 = x0; r.y0 = y0; r.x1 = x0 + w - 1; r.y1 = y0 + h - 1; m.map.room = room = r;
                        var ob = j["objects"].ToObject<int[]>();
                        // the walls of the room before go first
                        foreach (var p in m.patches.Values) { if (!was.TryGetValue(p.key, out var o)) was[p.key] = o = (int[])p.objects.Clone(); p.objects = (int[])o.Clone(); }
                        foreach (var p in m.patches.Values) for (int b = 0; b < p.h; b++) for (int a = 0; a < p.w; a++)
                        {
                            int x = p.x0 + a - x0, y = p.y0 + b - y0;
                            if (x >= 0 && y >= 0 && x < w && y < h) p.objects[b * p.w + a] = ob[y * w + x];
                            if (x >= -3 && y >= -3 && x < w + 3 && y < h + 3) { if (p.height != null) p.height[b * p.w + a] = 8; if (p.relief != null) p.relief[b * p.w + a] = 8; }
                        }
                        ((Ground)Get(e, "ground")).DirtyAll();
                        foreach (var id in e.folk.all.Keys.ToList()) { m.actors.Remove(id); e.folk.Gone(id); }
                        int px = (int)j["step"]["x"], py = (int)j["step"]["y"];
                        // the house it is in, drawn round outside when it is a tent
                        m.plan.RemoveAll(b => b.x <= r.x1 && b.y <= r.y1 && b.x + b.w > r.x0 && b.y + b.h > r.y0);
                        m.plan.Add(new PlanBuilding { id = 9999, kind = "house", x = x0 + 1, y = y0 + 1, w = w - 2, h = h - 2, door = new Point { x = x0 + px, y = y0 + py }, look = (bool)j["round"] ? new HouseLook { form = "round", wall = "felt", roof = "felt", h = 1.5f, pitch = .55f, eave = .08f } : null });
                        if (k.Length > 2) { var q = k[2].Split(','); px = int.Parse(q[0]); py = int.Parse(q[1]); }
                        Lay();
                        Set(e, "pos", new Vector3(land.X(x0 + px), 0, land.Z(y0 + py)));
                        break;
                    }
                }
            }
        }
    }
}
