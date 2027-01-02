using Newtonsoft.Json.Linq;
// Pictures of people in their moves, without opening the game:
// Unity -batchmode -quit -projectPath . -executeMethod GardenOfEden.World.Editing.People.Shoot -shots "out.png;yaw,pitch,dist,height;who:move:how far:turn:blink,open,smile,look:holds:far (0 to 2):whose colours;who:..." -shots ...
using System;
using System.Globalization;
using System.IO;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Rendering;

namespace GardenOfEden.World.Editing
{
    public static class People
    {
        static float F(string s) => float.Parse(s, CultureInfo.InvariantCulture);

        public static void Shoot()
        {
            var a = Environment.GetCommandLineArgs();
            EditorSceneManager.NewScene(NewSceneSetup.EmptyScene);
            var day = new Day(new GameObject("Light").transform, new Kit());
            var cam = new GameObject("Camera") { tag = "MainCamera" }.AddComponent<Camera>();
            cam.fieldOfView = 28; cam.nearClipPlane = .05f; cam.farClipPlane = 300; cam.clearFlags = CameraClearFlags.SolidColor; cam.backgroundColor = new Color(.36f, .31f, .28f);
            var floor = new GameObject("Floor");
            floor.AddComponent<MeshFilter>().sharedMesh = Kit.Boxes("floor", new Vector3(-30, -.2f, -30), new Vector3(30, 0, 30));
            var fr = floor.AddComponent<MeshRenderer>(); fr.sharedMaterial = Things.Paint;
            var grey = new MaterialPropertyBlock(); grey.SetVector("_Color", Studio ? new Vector4(.035f, .036f, .04f, 1) : new Vector4(.2f, .18f, .15f, 1)); fr.SetPropertyBlock(grey);
            cam.aspect = 1.6f;
            if (Studio) cam.backgroundColor = new Color(.10f, .105f, .115f);
            // through the same lens as the game
            var film = new Film(cam, new GameObject("Film").transform);
            for (int i = 0; i < a.Length - 1; i++) if (a[i] == "-shots") One(a[i + 1].Split(';'), cam, day, film);
            film.Dispose();
        }

        /// <summary>STUDIO=1 in the environment: a plain dark room with a key light, a soft fill and a light from behind, to judge faces and cloth by.</summary>
        static bool Studio => Environment.GetEnvironmentVariable("STUDIO") == "1";

        static void Lamps(Camera cam, Vector3 at, float yaw)
        {
            Vector3 From(float side, float up) => Quaternion.Euler(up, yaw + side, 0) * Vector3.back;
            var key = From(38, 32);
            RenderSettings.sun.transform.rotation = Quaternion.LookRotation(-key);
            Shader.SetGlobalVector("_EdenSunDir", key);
            Shader.SetGlobalVector("_EdenSunCol", new Vector4(2.5f, 2.35f, 2.15f));
            Shader.SetGlobalVector("_EdenHemiSky", new Vector4(.55f, .58f, .64f)); Shader.SetGlobalVector("_EdenHemiGround", new Vector4(.20f, .19f, .18f));
            var p = new Vector4[4]; var l = new Vector4[4];
            for (int i = 0; i < 4; i++) p[i] = new Vector4(0, -9999, 0);
            p[0] = at + From(-55, 8) * 2.6f; l[0] = new Vector4(1.5f, 1.7f, 2.0f);
            p[1] = at + From(158, 38) * 2.4f; l[1] = new Vector4(3.2f, 3.3f, 3.5f);
            Shader.SetGlobalVectorArray("_EdenLampPos", p); Shader.SetGlobalVectorArray("_EdenLampCol", l);
        }

        static void One(string[] k, Camera cam, Day day, Film film)
        {
            var c = Array.ConvertAll(k[1].Split(','), F);
            var root = new GameObject("People").transform;
            int n = k.Length - 2;
            float gap = c.Length > 4 ? c[4] : 1.1f;
            day.Set(c.Length > 5 ? c[5] : 10);
            for (int i = 0; i < n; i++)
            {
                var q = k[i + 2].Split(':');
                string G(int j) => q.Length > j && q[j] != "" ? q[j] : null;
                if (q[0].StartsWith("beast_"))
                {
                    // the same words for a creature: walk, run, fly, attack, hurt, die, or what it does standing; how far is in seconds
                    var b = new Creature(new CreaturePlan(q[0]), root, q[0]);
                    b.root.localPosition = new Vector3((i - (n - 1) / 2f) * gap, 0, 0); b.root.localRotation = Quaternion.Euler(0, G(3) == null ? 180 : F(q[3]), 0);
                    string w = G(1);
                    b.walking = w == "walk" || w == "run"; b.running = w == "run"; b.flying = w == "fly";
                    if (w == "attack" || w == "hurt" || w == "die") b.Do(w); else b.act = w;
                    for (float s = G(2) == null ? .1f : F(q[2]); s > 0; s -= .05f) b.Tick(Mathf.Min(s, .05f));
                    if (b.plan.painted) b.Detail(G(6) == null ? 0 : int.Parse(q[6]));
                    if (G(4) != null) { var v = Array.ConvertAll(q[4].Split(','), F); foreach (var r in b.root.GetComponentsInChildren<SkinnedMeshRenderer>()) if (r.name == "face") r.sharedMaterial.SetVector("lv", new Vector4(v[0], v[1], v[2], v[3])); }
                    continue;
                }
                var p = new Person(new PersonPlan("person_" + q[0]), root, q[0], G(7) == null ? (Vector4?)null : Cast.Cloth("#8b734f", q[7]), 1, G(7) == null ? default : Cast.Hair(q[7]), G(7) == null ? default : Cast.Flesh(q[7])) { holds = G(5) };
                // the tenth: which of the faces made for that body they have
                if (G(9) != null) p.looks = int.Parse(q[9]);
                p.root.localPosition = new Vector3((i - (n - 1) / 2f) * gap, 0, 0);
                p.root.localRotation = Quaternion.Euler(0, G(3) == null ? 180 : F(q[3]), 0);
                // the ninth word: what they have put on, with a + after it for the hood
                if (G(8) != null) p.Wear(q[8].TrimEnd('+'), q[8].EndsWith("+"));
                p.Detail(G(6) == null ? 0 : int.Parse(q[6]));
                p.phase = 0; p.pace = 1;
                p.Play(G(1) ?? "Idle", 0);
                var dur = p.plan.moves.clips[G(1) ?? "Idle"].dur;
                // first half a second for the hands to close, then to the moment that was asked for
                float to = dur * (G(2) == null ? 0 : F(q[2])), rest = to - .5f; if (rest < 0 && !p.plan.moves.clips[G(1) ?? "Idle"].once) rest += dur * Mathf.Ceil(-rest / dur);
                if (rest >= 0) { p.Tick(.5f); p.Tick(rest); } else p.Tick(to);
                p.Tick(0); p.Face(0);
                if (G(4) != null) { var v = Array.ConvertAll(q[4].Split(','), F); foreach (var r in p.root.GetComponentsInChildren<SkinnedMeshRenderer>()) if (r.name == "face") r.sharedMaterial.SetVector("lv", new Vector4(v[0], v[1], v[2], v[3])); }
            }
            var at = Vector3.up * c[3] + Vector3.back * (c.Length > 6 ? c[6] : 0);
            cam.transform.position = at + Quaternion.Euler(c[1], c[0], 0) * Vector3.back * c[2];
            cam.transform.LookAt(at);
            day.Frame(cam.transform.position, new System.Collections.Generic.List<float[]>());
            film.Frame(.02f, day, 0, c.Length > 5 ? c[5] : 10, c[2]);
            if (Studio) Lamps(cam, at, c[0]);
            Take(cam, k[0]);
            Debug.Log("PICTURE " + k[0]);
            if (Environment.GetEnvironmentVariable("COSTS") != null)
            {
                // by turns with and without them, the best of each: what these figures cost to draw
                float with = 1e9f, without = 1e9f; var seen = root.GetComponentsInChildren<Renderer>();
                for (int turn = 0; turn < 3; turn++)
                {
                    with = Mathf.Min(with, Time1(cam)); foreach (var g in seen) g.forceRenderingOff = true;
                    without = Mathf.Min(without, Time1(cam)); foreach (var g in seen) g.forceRenderingOff = false;
                }
                Debug.Log("COST " + Path.GetFileName(k[0]) + " " + with.ToString("0.00", CultureInfo.InvariantCulture) + " ms, without them " + without.ToString("0.00", CultureInfo.InvariantCulture) + " ms");
            }
            UnityEngine.Object.DestroyImmediate(root.gameObject);
        }

        // ---- the recorded town, played for a while: -executeMethod GardenOfEden.World.Editing.People.Town -town "folder;seconds" (without -quit) ----

        public static void Town()
        {
            var a = Environment.GetCommandLineArgs();
            for (int i = 0; i < a.Length - 1; i++) if (a[i] == "-town") SessionState.SetString("town", a[i + 1]);
            EditorSceneManager.OpenScene("Assets/Eden/Scenes/Town.unity");
            EditorApplication.EnterPlaymode();
        }

        [InitializeOnLoadMethod]
        static void Again()
        {
            string to = SessionState.GetString("town", "");
            if (to == "" || !Application.isBatchMode) return;
            var k = to.Split(';');
            float end = F(k[1]); int shot = 0, inside = -1; float entered = 0;
            EditorApplication.update += () =>
            {
                if (!EditorApplication.isPlaying || Time.time < 1) return;
                Application.runInBackground = true;
                if (k.Length > 2) Clock(F(k[2].Split(',')[Mathf.Min(shot, k[2].Split(',').Length - 1)]));
                if (Environment.GetEnvironmentVariable("BEAST") is string beast)
                {
                    if (Time.time > 6 && shot < beast.Split(';').Length - 1) Outdoors(UnityEngine.Object.FindFirstObjectByType<Eden>(), beast.Split(';'), ref shot, ref inside, ref entered, k[0]);
                    return;
                }
                if (Environment.GetEnvironmentVariable("ROOMS") is string rooms)
                {
                    // ROOMS=a.json,b.json in the environment (Tools/check/roomof.ts makes them): the player stands in each room in turn
                    var files = rooms.Split(','); var world = UnityEngine.Object.FindFirstObjectByType<Eden>();
                    if (Time.time < 5 + 5 * shot) return;
                    if (inside != shot) { inside = shot; Indoors(world, files[shot]); entered = Time.time; return; }
                    if (world.mirror.map.room == null) { Debug.Log("ROOM was taken away, laid again"); Indoors(world, files[shot]); entered = Time.time; return; }   // the recording says where the player is now and then
                    if (Time.time < entered + 2.5f) return;
                    // from above, as the game shows a room, and then from its corner
                    var room = world.mirror.map.room; var ground = (Land)typeof(Eden).GetField("land", System.Reflection.BindingFlags.Instance | System.Reflection.BindingFlags.NonPublic).GetValue(world);
                    var mid = new Vector3((ground.X(room.x0) + ground.X(room.x1)) / 2, 0, (ground.Z(room.y0) + ground.Z(room.y1)) / 2); mid.y = ground.Height(mid.x, mid.z);
                    var wide = new Vector3(Mathf.Abs(ground.X(room.x1) - ground.X(room.x0)), 0, Mathf.Abs(ground.Z(room.y1) - ground.Z(room.y0)));
                    Debug.Log("ROOM " + room.house?.kind + " " + wide + " at " + mid + " floor " + (typeof(Eden).GetField("floor", System.Reflection.BindingFlags.Instance | System.Reflection.BindingFlags.NonPublic).GetValue(world) != null));
                    world.cam.fieldOfView = 50;
                    world.cam.transform.position = mid + new Vector3(0, 6.5f, -5.5f); world.cam.transform.LookAt(mid + Vector3.up * .3f);
                    Take(world.cam, k[0] + "/room" + shot + "_above.png");
                    world.cam.fieldOfView = 70;
                    world.cam.transform.position = mid + new Vector3(-wide.x * .28f, 1.7f, -wide.z * .28f); world.cam.transform.LookAt(mid + new Vector3(wide.x * .2f, .8f, wide.z * .2f));
                    Take(world.cam, k[0] + "/room" + shot + ".png");
                    Debug.Log("PICTURE room" + shot + " drawn in " + Time1(world.cam).ToString("0.0", CultureInfo.InvariantCulture) + " ms");
                    if (++shot < files.Length) return;
                    SessionState.EraseString("town"); EditorApplication.Exit(0); return;
                }
                if (Time.time < end * (.5f + .15f * shot)) return;
                var eden = UnityEngine.Object.FindFirstObjectByType<Eden>();
                Snap(eden, k[0] + "/town" + shot + ".png", shot);
                if (++shot < (k.Length > 2 ? k[2].Split(',').Length : 4)) return;
                
                SessionState.EraseString("town");
                EditorApplication.Exit(0);
            };
        }

        /// <summary>Puts the player into a room laid where they stand, as Tools/check/Run.cs does without Unity.</summary>
        static void Indoors(Eden e, string file)
        {
            const System.Reflection.BindingFlags own = System.Reflection.BindingFlags.Instance | System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Public;
            object Get(string n) => typeof(Eden).GetField(n, own).GetValue(e);
            var j = JObject.Parse(File.ReadAllText(file)); var land = (Land)Get("land"); var at = (Vector3)Get("pos");
            int w = (int)j["w"], h = (int)j["h"], x0 = land.TileX(at.x) - w / 2, y0 = land.TileY(at.z) - h / 2, px = (int)j["step"]["x"], py = (int)j["step"]["y"];
            var r = j["room"].ToObject<Net.Room>(); r.x0 = x0; r.y0 = y0; r.x1 = x0 + w - 1; r.y1 = y0 + h - 1; e.mirror.map.room = r;
            var things = j["objects"].ToObject<int[]>();
            foreach (var p in e.mirror.patches.Values)
                for (int q = 0; q < p.h; q++) for (int i = 0; i < p.w; i++)
                {
                    int x = p.x0 + i - x0, y = p.y0 + q - y0;
                    if (x >= 0 && y >= 0 && x < w && y < h) p.objects[q * p.w + i] = things[y * w + x];
                    if (x < -3 || y < -3 || x >= w + 3 || y >= h + 3) continue;
                    if (p.height != null) p.height[q * p.w + i] = 8;
                    if (p.relief != null) p.relief[q * p.w + i] = 8;
                }
            ((Ground)Get("ground")).DirtyAll();
            foreach (var id in new System.Collections.Generic.List<string>(e.folk.all.Keys)) { e.mirror.actors.Remove(id); e.folk.Gone(id); }
            e.mirror.plan.RemoveAll(b => b.x <= r.x1 && b.y <= r.y1 && b.x + b.w > r.x0 && b.y + b.h > r.y0);
            e.mirror.plan.Add(new Net.PlanBuilding { id = 9999, kind = "house", x = x0 + 1, y = y0 + 1, w = w - 2, h = h - 2, door = new Net.Point { x = x0 + px, y = y0 + py } });
            typeof(Eden).GetMethod("Lay", own).Invoke(e, null);
            typeof(Eden).GetField("pos", own).SetValue(e, new Vector3(land.X(x0 + px), 0, land.Z(y0 + py)));
        }

        static void Sky(Eden eden, string sky)
        {
            const System.Reflection.BindingFlags own = System.Reflection.BindingFlags.Instance | System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Public;
            var day = (Day)typeof(Eden).GetField("day", own).GetValue(eden);
            eden.mirror.ambience.weather = sky; typeof(Eden).GetMethod("Weather", own).Invoke(eden, null);
            foreach (var (f, v) in new[] { ("wet", 1f), ("pools", .8f) }) typeof(Day).GetField(f, own).SetValue(day, day.rain ? v : 0);
        }

        /// <summary>An animal out on open grass near the player, for the pictures: BEAST="beast_wolf;10/clear/Idle/1;22/clear/walk/1;12/rain/Idle/5" in the environment: hour, weather, what it does, how many.</summary>
        static void Outdoors(Eden e, string[] what, ref int shot, ref int inside, ref float entered, string folder)
        {
            const System.Reflection.BindingFlags own = System.Reflection.BindingFlags.Instance | System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Public;
            var land = (Land)typeof(Eden).GetField("land", own).GetValue(e); var me = typeof(Eden).GetField("pos", own); var q = what[shot + 1].Split('/');
            if (inside < 0)
            {
                var at = (Vector3)me.GetValue(e); int x = land.TileX(at.x), y = land.TileY(at.z); float best = 1e9f; open = at;
                for (int dy = -60; dy <= 60; dy++) for (int dx = -60; dx <= 60; dx++)
                {
                    float d = dx * dx + dy * dy; if (d >= best) continue; bool free = true;
                    for (int v = -3; v <= 3 && free; v++) for (int u = -3; u <= 3 && free; u++) free = Land.Green(land.Ground(x + dx + u, y + dy + v)) && land.Object(x + dx + u, y + dy + v) == 0 && !land.Built(x + dx + u, y + dy + v);
                    if (free) { best = d; open = new Vector3(land.X(x + dx), 0, land.Z(y + dy)); }
                }
                Debug.Log("OPEN GRASS " + Mathf.Sqrt(best) * Land.Tile + " m away at " + open);
            }
            me.SetValue(e, open + new Vector3(3, 0, -7));
            if (inside != shot) { inside = shot; entered = Time.time; }
            e.mirror.ambience.snow = q[1] == "snow"; Sky(e, q[1]);   // the recording brings its own weather now and then
            Clock(F(q[0]));
            if (Time.time < entered + 4) return;
            var root = new GameObject("beasts").transform; var plan = new CreaturePlan(what[0]); int n = int.Parse(q[3]);
            for (int i = 0; i < n; i++)
            {
                var b = new Creature(plan, root, "beast", n > 1 ? .94f + Land.Hash(i, 51) * .12f : 1); var w = open + new Vector3(i % 2 * 1.3f - (n > 1 ? .6f : 0), 0, i * .9f); w.y = land.Height(w.x, w.z);
                b.root.position = w; b.root.rotation = Quaternion.Euler(0, 232 + (n > 1 ? Land.Hash(i, 3) * 50 - 25 : 0), 0);
                b.walking = q[2] == "walk"; b.running = q[2] == "run"; if (!b.walking && !b.running && q[2] != "Idle") b.act = q[2];
                for (int t = 0; t < 100 + i * 17; t++) b.Tick(.02f); b.Detail(0);
            }
            var c = e.cam; var p0 = c.transform.position; var r0 = c.transform.rotation; float f0 = c.fieldOfView; var eye = open + new Vector3(0, land.Height(open.x, open.z) + .55f, n > 1 ? 1.2f : 0);
            c.fieldOfView = 34; c.transform.position = eye + new Vector3(-1.2f, .5f, -3.9f) * (n > 1 ? 1.5f : 1); c.transform.LookAt(eye); Take(c, folder + "/beast" + shot + ".png");
            float with = 1e9f, without = 1e9f; var seen = root.GetComponentsInChildren<Renderer>();
            for (int t = 0; t < 6; t++) { with = Mathf.Min(with, Time1(c)); foreach (var g in seen) g.forceRenderingOff = true; without = Mathf.Min(without, Time1(c)); foreach (var g in seen) g.forceRenderingOff = false; }
            Debug.Log("COST beast" + shot + " " + n + " near by: " + with.ToString("0.0", CultureInfo.InvariantCulture) + " ms, without " + without.ToString("0.0", CultureInfo.InvariantCulture) + " ms");
            UnityEngine.Object.DestroyImmediate(root.gameObject); c.transform.SetPositionAndRotation(p0, r0); c.fieldOfView = f0;
            if (++shot < what.Length - 1) return;
            SessionState.EraseString("town"); EditorApplication.Exit(0);
        }
        static Vector3 open;

        // holds the town at one hour, as the player's own keys do
        static void Clock(float to)
        {
            var eden = UnityEngine.Object.FindFirstObjectByType<Eden>(); if (eden == null) return;
            // WEATHER=rain in the environment: any weather the game has, and what lies wet from it at once
            if (Environment.GetEnvironmentVariable("WEATHER") is string sky) Sky(eden, sky);
            const System.Reflection.BindingFlags own = System.Reflection.BindingFlags.Instance | System.Reflection.BindingFlags.NonPublic;
            typeof(Eden).GetField("ownHour", own).SetValue(eden, true);
            if (Mathf.Abs(eden.hour - to) < .001f) return;
            typeof(Eden).GetProperty("hour").GetSetMethod(true).Invoke(eden, new object[] { to });
            ((Day)typeof(Eden).GetField("day", own | System.Reflection.BindingFlags.Public).GetValue(eden)).Set(to);
        }

        // first as the player sees it, then close to where most people stand together
        static void Snap(Eden eden, string file, int n)
        {
            var c = eden.cam; var p0 = c.transform.position; var q0 = c.transform.rotation; float f0 = c.fieldOfView;
            if (n > 0)
            {
                var all = new System.Collections.Generic.List<Person>();
                foreach (var o in eden.folk.all.Values) if (o.person != null && o.person.root.gameObject.activeInHierarchy) all.Add(o.person);
                int Near(Person p) { int m = 0; foreach (var q in all) if (q.plan.hero != null && (q.root.position - p.root.position).sqrMagnitude < 9) m++; return m; }
                // LOOK=hero_dyer in the environment: whoever has that model first, and then the most crowded
                string wanted = Environment.GetEnvironmentVariable("LOOK"); int First(Person p) => p.plan.name.EndsWith(wanted ?? "?") ? 1000 : 0;
                all.Sort((x, y) => (Near(y) + First(y)).CompareTo(Near(x) + First(x)));
                var got = new System.Collections.Generic.List<Person>();
                foreach (var p in all) if (got.TrueForAll(g => (g.root.position - p.root.position).magnitude > 8)) got.Add(p);
                var who = got[Mathf.Min(n - 1, got.Count - 1)];
                var at = who.root.position + Vector3.up * 1.05f;
                c.fieldOfView = 34;
                c.transform.position = at + who.root.rotation * Quaternion.Euler(-9, 24, 0) * Vector3.forward * 5.5f;
                c.transform.LookAt(at);
                foreach (var p in all) if ((p.root.position - at).magnitude < 7) p.Detail(0);
                Debug.Log("PEOPLE " + all.Count + " models " + string.Join(" ", System.Linq.Enumerable.Select(all, p => p.plan.name)));
            }
            Fill(eden, c);
            Take(c, file);
            // how long the picture takes to draw, with the people and without them
            var seen = new System.Collections.Generic.List<Renderer>();
            foreach (var o in eden.folk.all.Values) if (o.person != null && o.person.root.gameObject.activeInHierarchy) seen.AddRange(o.person.root.GetComponentsInChildren<Renderer>());
            // by turns, as the machine itself runs faster and slower; the best of each counts
            float with = 1e9f, without = 1e9f;
            for (int turn = 0; turn < 6; turn++)
            {
                with = Mathf.Min(with, Time1(c)); foreach (var g in seen) g.forceRenderingOff = true;
                without = Mathf.Min(without, Time1(c)); foreach (var g in seen) g.forceRenderingOff = false;
            }
            Debug.Log("PICTURE " + Path.GetFileName(file) + " drawn in " + with.ToString("0.0", CultureInfo.InvariantCulture) + " ms, without its people " + without.ToString("0.0", CultureInfo.InvariantCulture) + " ms");
            if (Environment.GetEnvironmentVariable("COSTS") != null) Costs(c, Path.GetFileName(file));
            // which of them cost it: the picture without the near, the middling and the far, each in turn
            var band = new System.Collections.Generic.List<Renderer>[] { new(), new(), new() }; var heads = new int[3]; var tris = new long[3]; var shades = new int[3];
            foreach (var o in eden.folk.all.Values)
            {
                if (o.person == null || !o.person.root.gameObject.activeInHierarchy) continue;
                float off = (o.person.root.position - c.transform.position).magnitude; int w = off < 7 ? 0 : off < 28 ? 1 : 2; bool any = false;
                foreach (var r in o.person.root.GetComponentsInChildren<Renderer>())
                {
                    if (!r.enabled) continue;
                    band[w].Add(r); any |= r.isVisible; if (r.shadowCastingMode != ShadowCastingMode.Off) shades[w]++;
                    var m = r is SkinnedMeshRenderer sk ? sk.sharedMesh : r.TryGetComponent<MeshFilter>(out var mf) ? mf.sharedMesh : null;
                    if (m != null) for (int i = 0; i < m.subMeshCount; i++) tris[w] += m.GetIndexCount(i) / 3;
                }
                if (any) heads[w]++;
            }
            var less = new[] { 1e9f, 1e9f, 1e9f }; float whole = 1e9f;
            for (int turn = 0; turn < 8; turn++)
            {
                whole = Mathf.Min(whole, Time1(c));
                for (int w = 0; w < 3; w++)
                {
                    foreach (var g in band[w]) g.forceRenderingOff = true;
                    less[w] = Mathf.Min(less[w], Time1(c));
                    foreach (var g in band[w]) g.forceRenderingOff = false;
                }
            }
            string bands = "BANDS " + Path.GetFileName(file) + " all " + whole.ToString("0.0", CultureInfo.InvariantCulture);
            for (int w = 0; w < 3; w++) bands += "  " + new[] { "under 7 m", "7 to 28 m", "beyond 28 m" }[w] + ": " + heads[w] + " in view, " + band[w].Count + " pieces, " + shades[w] + " with shadows, " + tris[w] / 1000 + "k triangles, " + (whole - less[w]).ToString("0.0", CultureInfo.InvariantCulture) + " ms";
            Debug.Log(bands);
            // the same picture with everyone in what they always wear, and in winter coats
            void Wear(string what) { foreach (var o in eden.folk.all.Values) if (o.person != null && o.person.root.gameObject.activeInHierarchy) o.person.Wear(what); }
            string line = "CLOTHES " + Path.GetFileName(file);
            foreach (var what in new[] { null, "wool", "cloak", null, "wool", "cloak" })
            {
                Wear(what); Time1(c);
                float best = 1e9f; for (int t = 0; t < 6; t++) best = Mathf.Min(best, Time1(c));
                line += "  " + (what ?? "own") + " " + best.ToString("0.0", CultureInfo.InvariantCulture);
            }
            Debug.Log(line);
            // and how long everyone takes to move, a frame
            var watch = new System.Diagnostics.Stopwatch(); var took = new System.Collections.Generic.List<double>();
            for (int t = 0; t < 60; t++) { watch.Restart(); eden.folk.Tick(1 / 60f, c, eden.folk.youAt); took.Add(watch.Elapsed.TotalMilliseconds); }
            took.Sort(); Debug.Log("MOVING " + Path.GetFileName(file) + " " + eden.folk.all.Count + " people " + took[30].ToString("0.00", CultureInfo.InvariantCulture) + " ms, worst " + took[59].ToString("0.0", CultureInfo.InvariantCulture));
            c.transform.SetPositionAndRotation(p0, q0); c.fieldOfView = f0;
        }

        /// <summary>With CROWD=732 in the environment: that many people, copies of those there, all walking about, so that two versions can be timed with the same crowd.</summary>
        static void Fill(Eden eden, Camera cam)
        {
            if (!int.TryParse(Environment.GetEnvironmentVariable("CROWD"), out int want)) return;
            var folk = eden.folk; var rs = new System.Random(5);
            var people = new System.Collections.Generic.List<Folk.One>();
            foreach (var o in folk.all.Values) if (o.person != null && !o.actor.id.StartsWith("copy")) people.Add(o);
            for (int i = folk.all.Count; i < want; i++)
            {
                var a = JObject.FromObject(people[i % people.Count].actor).ToObject<Net.Actor>();
                a.id = "copy" + i; a.route = null;
                folk.Changed(a, default);
            }
            // everyone in range is made, two a frame
            for (int i = 0; i < want; i++) folk.Tick(1 / 60f, cam, folk.youAt);
            foreach (var o in folk.all.Values)
            {
                if (o.person == null) continue;
                o.path.Clear(); o.wait = 0; o.speed = 1.2f;
                for (int j = 1; j < 9; j++) o.path.Add(o.pos + new Vector3((float)rs.NextDouble() - .5f, 0, (float)rs.NextDouble() - .5f) * 16);
            }
            int on = 0; foreach (var o in folk.all.Values) if (o.person != null && o.person.root.gameObject.activeInHierarchy) on++;
            Debug.Log("CROWD " + folk.all.Count + " there, " + on + " shown");
        }

        /// <summary>With COSTS=1 in the environment: the picture without each part of its light in turn, and how much time that saves.</summary>
        static void Costs(Camera c, string name)
        {
            var sun = RenderSettings.sun; foreach (var l in UnityEngine.Object.FindObjectsByType<Light>(FindObjectsSortMode.None)) if (l.type == LightType.Directional) sun = l;
            var data = UnityEngine.Rendering.Universal.CameraExtensions.GetUniversalAdditionalCameraData(c); var air = GameObject.Find("Air");
            var lens = GameObject.Find("Lens").GetComponent<Volume>().sharedProfile; var urp = (UnityEngine.Rendering.Universal.UniversalRenderPipelineAsset)GraphicsSettings.currentRenderPipeline;
            var cast = new System.Collections.Generic.List<Renderer>();
            Action<bool> Part<T>() where T : VolumeComponent => on => { if (lens.TryGet<T>(out var v)) v.active = on; };
            var parts = new System.Collections.Generic.Dictionary<string, Action<bool>>
            {
                ["shade between things"] = on => Near.on = on,
                ["light in the air"] = on => air.GetComponent<Renderer>().enabled = on,
                ["whole lens"] = on => data.renderPostProcessing = on,
                ["blur far off"] = Part<UnityEngine.Rendering.Universal.DepthOfField>(),
                ["bloom"] = Part<UnityEngine.Rendering.Universal.Bloom>(),
                ["relief"] = on => Shader.SetGlobalFloat("_EdenFlat", on ? 0 : 1),
                ["soft edges of shadows"] = on => sun.shadows = on ? LightShadows.Soft : LightShadows.Hard,
                ["shadows"] = on => sun.shadows = on ? LightShadows.Soft : LightShadows.None,
                ["at 85 in 100 of its size"] = on => urp.renderScale = on ? 1 : .85f,
                ["at 75 in 100 of its size"] = on => urp.renderScale = on ? 1 : .75f,
                ["shadows of people"] = on => { foreach (var o in UnityEngine.Object.FindFirstObjectByType<Eden>().folk.all.Values) if (o.person != null) foreach (var r in o.person.root.GetComponentsInChildren<SkinnedMeshRenderer>()) { if (!on && r.shadowCastingMode != ShadowCastingMode.Off) { cast.Add(r); r.shadowCastingMode = ShadowCastingMode.Off; } } if (on) { foreach (var r in cast) r.shadowCastingMode = ShadowCastingMode.On; cast.Clear(); } },
            };
            string line = "COSTS " + name;
            foreach (var p in parts)
            {
                float with = 1e9f, without = 1e9f;
                for (int turn = 0; turn < 3; turn++) { with = Mathf.Min(with, Time1(c)); p.Value(false); without = Mathf.Min(without, Time1(c)); p.Value(true); }
                line += "  " + p.Key + " " + (with - without).ToString("0.0", CultureInfo.InvariantCulture);
            }
            Debug.Log(line);
        }

        /// <summary>Milliseconds to draw what the camera sees, each picture waited for, as the graphics chip works behind the program.</summary>
        // as the player's own screen is drawn, with the lens (a render request leaves the lens out)
        static void Draw(Camera cam, RenderTexture to) { var was = cam.targetTexture; cam.targetTexture = to; cam.Render(); cam.targetTexture = was; }
        internal static float Time1(Camera cam)
        {
            var rt = new RenderTexture(1600, 1000, 24, RenderTextureFormat.ARGB32, RenderTextureReadWrite.sRGB) { antiAliasing = 4 };
            var t = new Texture2D(1, 1, TextureFormat.RGB24, false);
            var w = new System.Diagnostics.Stopwatch();
            var all = new float[24];
            for (int i = -4; i < all.Length; i++)
            {
                w.Restart();
                Draw(cam, rt);
                RenderTexture.active = rt; t.ReadPixels(new Rect(0, 0, 1, 1), 0, 0); RenderTexture.active = null;
                if (i >= 0) all[i] = (float)w.Elapsed.TotalMilliseconds;
            }
            rt.Release();
            Array.Sort(all);
            return all[all.Length / 2];
        }

        internal static void Take(Camera cam, string file)
        {
            var rt = new RenderTexture(1600, 1000, 24, RenderTextureFormat.ARGB32, RenderTextureReadWrite.sRGB) { antiAliasing = 4 };
            Draw(cam, rt); Draw(cam, rt);
            RenderTexture.active = rt;
            var t = new Texture2D(rt.width, rt.height, TextureFormat.RGB24, false);
            t.ReadPixels(new Rect(0, 0, rt.width, rt.height), 0, 0); t.Apply();
            File.WriteAllBytes(file, t.EncodeToPNG());
            RenderTexture.active = null;
        }
    }
}
