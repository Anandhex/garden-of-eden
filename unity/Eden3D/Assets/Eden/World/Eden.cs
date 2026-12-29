// The world: it takes what the game server sends, keeps the land, the town and the people in step with it, and lets
// the player walk. With no server it plays a recorded minute of Marlmere instead, so there is always something to see.
using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using System.Text;
using GardenOfEden.Net;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.InputSystem;

namespace GardenOfEden.World
{
    [RequireComponent(typeof(GameClient))]
    public class Eden : MonoBehaviour
    {
        [Tooltip("How long to wait for the game server before playing the recording, in seconds.")]
        public float waitForServer = 4;
        [Tooltip("Play the recording even when there is a server.")]
        public bool recordingOnly;
        [Header("Walking")]
        public float walk = 3f;
        public float run = 6f;

        public GameClient client { get; private set; }
        public Mirror mirror => client.Mirror;
        public bool offline { get; private set; }
        public Camera cam { get; private set; }
        public Folk folk { get; private set; }
        public Stands stands { get; private set; }
        public Kit kit { get; private set; }
        public Copies town { get; private set; }
        public Folk.One pointed { get; private set; }
        public Vector3 me => pos;
        public bool typing;
        public float hour { get; private set; } = 9.2f;
        public Vector3 Eye => cam.transform.position;
        /// <summary>The way the camera looks, in degrees from north, clockwise.</summary>
        public float turned => yaw;
        /// <summary>The pack is open: the camera comes round to face the player, who stands to the right of it, so what they put on shows.</summary>
        public bool posing;
        /// <summary>A question the server put to the player.</summary>
        public PromptMsg asked;

        Land land;
        Layout layout;
        Ground ground;
        Flora flora;
        Goods goods, houses;
        float housed;
        PropBook book;
        Dressing dressed;
        Day day;
        Film film;
        Marks marks;
        Glow glow;
        Crags crags;
        Lands lands;
        Mites mites;
        Transform root;
        Copies beyond, rocks;
        string mapId;
        bool stale, regrow;
        System.Action later;
        float settle, late, began;
        int[] block;
        Doors doors;
        Scenes scenes;
        Rooms floor;
        string floorKey;
        int inX, inY, inFloor;
        Vector3 target;
        bool lifted;
        Creature horse;

        // the player
        Person person;
        Vector3 pos;
        float face = 180, sent, heard;
        int sx, sy, ex, ey, ox, oy, refused;
        // after a click the server walks the player: the tiles it took, still to be walked here
        bool led;
        // the keys were let go, and the server may not know yet of the last tile
        bool owed;
        // a movement key is held; and the server has not yet come to the last tile it was told of
        bool steers, own;
        // what they stand on, whether a jump was asked for, and how long they have been wedged
        Footing footing;
        bool leap, barred;
        float wedged, loose;
        readonly List<Vector3> trail = new List<Vector3>();
        // the camera
        float yaw = 0, pitch = .3f, dist = 6, distNow = 6;
        // how far the camera has come round to the front, 0 to 1, and how far the player has turned the figure
        float pose, spun;
        bool dragged;
        Vector2 pressedAt;

        void Awake()
        {
            client = GetComponent<GameClient>();
            client.OnFrame += Framed;
            client.OnPrompt += p => asked = p;
            // from here on the server walks them, wherever it had got to
            client.OnSend += i => { if ((string)i["t"] == "act" && ((string)i["action"] == "travel" || (string)i["action"] == "walk")) own = owed = false; };
            client.OnEvent += Happened;
            client.OnSpeech += s => folk?.Talk(s.npc, null, s.done ? .6f : 3);
            mirror.PatchAdded += p => { ground?.Dirty(p); Stale(); };
            mirror.PatchesCleared += () => Stale();
            mirror.PlanChanged += Stale;
            mirror.BuildingsChanged += Stale;
            mirror.StandsChanged += () => stands?.Set();
            mirror.ActorChanged += (a, how) => folk?.Changed(a, how);
            mirror.ActorRemoved += id => folk?.Gone(id);
            mirror.AmbienceChanged += Weather;
            cam = Camera.main;
            if (cam == null) { var o = new GameObject("Camera") { tag = "MainCamera" }; cam = o.AddComponent<Camera>(); o.AddComponent<AudioListener>(); }
            cam.fieldOfView = 48; cam.nearClipPlane = .1f; cam.farClipPlane = 1000;
            cam.clearFlags = CameraClearFlags.SolidColor;
            cam.backgroundColor = Color.black;
            kit = new Kit();
            flora = new Flora(kit);
            doors = new Doors(kit);
            goods = new Goods(kit, book = PropBook.Read(System.Text.Encoding.UTF8.GetString(Resources.Load<TextAsset>("Eden/Models/props").bytes)));
            houses = new Goods(kit, book, 36, 420, 90);
            day = new Day(transform, kit);
            film = new Film(cam, transform);
            began = Time.time;
            if (recordingOnly) { client.autoConnect = false; client.Disconnect(); }
        }

        void OnDestroy() { film?.Dispose(); ground?.Dispose(); glow?.Dispose(); crags?.Dispose(); mites?.Dispose(); }

        /// <summary>Lay it all out again once the news stops coming, or after a second: on the move there is always more on its way.</summary>
        void Stale()
        {
            if (!stale) late = Time.time + 1;
            stale = true;
            settle = Mathf.Min(Time.time + .25f, late);
        }

        // ---- what the server says ----

        void Framed(Frame f, FrameChange change)
        {
            if (f.map == null || f.player == null) return;
            int x = Mathf.FloorToInt((float)f.player.x), y = Mathf.FloorToInt((float)f.player.y);
            bool far = land == null || Mathf.Abs(x - land.ox) > 3000 || Mathf.Abs(y - land.oy) > 3000;
            if (far || mapId != f.map.id) { mapId = f.map.id; Begin(x, y); }
            else if (change.whole)
            {
                // the same land sent again: people it no longer names have gone
                var gone = new List<string>();
                foreach (var id in folk.all.Keys) if (!mirror.actors.ContainsKey(id)) gone.Add(id);
                foreach (var id in gone) folk.Gone(id);
            }
            if (x != sx || y != sy)
            {
                bool leapt = Mathf.Abs(x - sx) > 2 || Mathf.Abs(y - sy) > 2;
                float quiet = Time.time - Mathf.Max(heard, sent);
                sx = x; sy = y;
                heard = Time.time;
                // set down somewhere else altogether: the server leapt. If it only walks, it is behind and will come
                if (leapt && Vector3.Distance(trail.Count > 0 ? trail[trail.Count - 1] : pos, Tile(x, y)) > 15) { trail.Clear(); pos = Tile(x, y); }
                else
                {
                    // still coming after the player, who is there already; or walking them itself (Travel, Walk), and then it is followed
                    if (own && quiet > .8f) own = false;
                    if (!steers && !owed && !own) led = true;
                    if (led) trail.Add(Tile(x, y));
                    if (x == ex && y == ey) own = false;
                }
            }
            foreach (var c in mirror.chatter) if (c.a != null) folk.Talk(c.a, c.b, 4, c.hot, c.bow);
            bool inside = f.map.room != null;
            // in, out, up the stairs or into another house
            if (inside != (floor != null) || inside && (f.map.room.x0 != inX || f.map.room.y0 != inY || (f.map.room.house?.floor ?? 0) != inFloor)) Stale();
            else if (scenes.News()) Stale();
        }

        /// <summary>What happens between people, blow by blow and hand to hand (events.ts).</summary>
        void Happened(JObject e)
        {
            if (folk == null) return;
            string S(string k) => (string)e[k];
            switch (S("type"))
            {
                case "attack": folk.Strike(S("by"), S("target"), (bool?)e["hit"] == true); break;
                case "npc_died": folk.Dies(S("npc")); break;
                case "item_moved": case "gold_moved": folk.Do(S("from"), "Give"); break;
                case "following": if ((bool?)e["on"] == true) folk.Do(S("npc"), "Wave"); break;
            }
        }

        Vector3 Tile(int x, int y) { var p = new Vector3(land.X(x), 0, land.Z(y)); p.y = land.Height(p.x, p.z); return p; }

        void Begin(int x, int y)
        {
            folk?.Clear();
            person?.Destroy();
            horse?.Destroy();
            horse = null;
            ground?.Dispose(); glow?.Dispose(); crags?.Dispose();
            if (root != null) Destroy(root.gameObject);
            root = new GameObject("World").transform;
            root.SetParent(transform, false);
            scenes?.Destroy();
            floor?.Destroy();
            floor = null;
            land = new Land(mirror, x, y);
            later = null;
            flora.Begin(land);
            flora.Season(mirror.ambience);
            layout = new Layout(land, kit.info) { tree = flora.Tree, Clad = kit.Clad };
            ground = new Ground(land, root);
            glow = new Glow(land);
            marks = new Marks(root);
            crags = new Crags(land, root);
            lands = new Lands();
            lands.Lead(mirror.PatchAt(x, y)?.land, 0);
            mites?.Dispose();
            mites = new Mites(land);
            kit.Dye(mirror.map?.locale?.culture, mirror.map?.locale?.colours);
            goods.Clear();
            houses.Clear(); housed = 0;
            dressed = null;
            town = new Copies(kit);
            beyond = new Copies(kit);
            rocks = new Copies(kit);
            footing = new Footing(kit);
            block = null;
            stands = new Stands(mirror, land, root);
            stands.Set();
            folk = new Folk(mirror, land, layout, stands, root);
            scenes = new Scenes(kit, land, layout, root, k => folk.Stable.Get(k));
            foreach (var a in mirror.actors.Values) folk.Changed(a, ActorChange.Added);
            person = new Person(folk.Cast.Player, root, "You");
            folk.you = person;
            sx = x; sy = y; ex = ox = x; ey = oy = y;
            led = own = owed = false;
            trail.Clear();
            pos = Tile(x, y);
            footing.Still();
            Lay();
            ground.DirtyAll();
            // the ground underfoot first, the rest over the next frames
            ground.Work(12);
            flora.Work(4);
            Weather();
            day.Set(hour);
            film.Fresh(day);
            glow.Work(pos, day, layout.lamps, true);
        }

        /// <summary>Set everything out again: houses, stalls, trees, and the country past the edge.</summary>
        void Lay()
        {
            stale = false;
            var all = land.Buildings();
            var room = mirror.map?.room;
            // the house the player is in is drawn from within, by Rooms; its walls stand in the tiles round it, and nothing else may
            if (room != null) all.RemoveAll(b => b.x <= room.x1 && b.y <= room.y1 && b.x + b.w > room.x0 && b.y + b.h > room.y0);
            land.MarkBuilt(all);
            // the room seen from above, which nothing outdoors reaches into
            var tent = room != null && layout.Tent(room);
            var hole = room != null ? Rooms.Hole(room, land, tent) : null;
            var wide = room != null ? Rooms.Hole(room, land, tent, Rooms.Back + .15f) : null;
            layout.Clear();
            var puts = new List<Put>();
            var middle = Vector3.zero;
            if (layout.Middle(all, out float mx, out float my)) middle = new Vector3(mx, my, 30);
            // a hamlet has no paving, a village its square, a town its streets
            string size = mirror.map?.locale?.size;
            if (middle.z > 0) middle.z = size == "hamlet" ? 0 : size == "village" ? 11 : size == "city" ? 55 : size == "capital" ? 75 : 30;
            foreach (var b in all) layout.Building(b, puts);
            layout.Square(all, puts);
            scenes.Set(puts, hole);
            layout.Yards(book, puts);
            if (middle != ground.cobbled || mirror.dressing != dressed) { ground.cobbled = middle; ground.DirtyAll(); flora.Again(); goods.Set(land, layout.goods, mirror.map?.locale?.colours); }
            else goods.Again();
            goods.Around(hole, wide);
            // the houses again only when one has come or gone, or the ground under one has
            float all_ = layout.houses.Count;
            foreach (var q in layout.houses) all_ = all_ * .97f + q.x * 1.3f + q.z * .7f + q.y * 5 + q.kind.parts.Length;
            if (all_ != housed) { housed = all_; houses.Set(land, layout.houses, mirror.map?.locale?.colours); }
            houses.Around(hole);
            dressed = mirror.dressing;
            // people inside with the player are seen, so the house they are in is opened up
            string key = room != null ? Rooms.Key(room, land) : null;
            if (floor != null && key != floorKey) { floor.Destroy(); floor = null; }
            if (room != null)
            {
                if (floor == null) floor = new Rooms(kit, land, root, room, tent);
                inX = room.x0; inY = room.y0; inFloor = room.house?.floor ?? 0;
            }
            floorKey = key;
            var now = land.Whole(sx, sy, 9);
            if (now != null)
            {
                var shown = new List<Patch>();
                flora.Clear();
                for (int j = now[1]; j <= now[3]; j++) for (int i = now[0]; i <= now[2]; i++)
                    if (mirror.patches.TryGetValue(i + ":" + j, out var p)) { layout.Patch(p, puts); shown.Add(p); }
                flora.Show(shown);
                var stones = new List<Put>();
                crags.Set(now, stones, layout.solid);
                if (hole != null) stones.RemoveAll(p => Inside(p, hole));
                rocks.Set(stones);
                footing.Set(stones, puts);
                if (block == null || block[0] != now[0] || block[1] != now[1] || block[2] != now[2] || block[3] != now[3])
                {
                    block = now;
                    ground.Show(now);
                    // the country past the edge takes as long as all the rest, so it has the next frame to itself
                    later = () =>
                    {
                        var trees = new List<Put>();
                        const int P = Mirror.PATCH;
                        ground.Beyond(now[0] * P, now[1] * P, now[2] * P + P - 1, now[3] * P + P - 1, trees);
                        flora.Beyond(trees, puts);
                        beyond.Set(trees);
                    };
                }
            }
            var roofs = new List<Glow.PlanBuildingBox>();
            foreach (var b in all) roofs.Add(new Glow.PlanBuildingBox { x = (int)b.x, y = (int)b.y, w = Mathf.Max(1, Mathf.RoundToInt((float)b.w)), h = Mathf.Max(1, Mathf.RoundToInt((float)b.h)), high = b.kind == "temple" || b.kind == "hall" ? 8 : b.w * b.h > 14 ? 6 : 4 });
            glow.Houses(roofs);
            Behind.Set(land, all);
            marks.Set(land, all, middle, pos);
            layout.Sort();
            stands.Set();
            // nothing of the street stands in the room
            if (room != null) layout.lamps.RemoveAll(l => Carve.Holds(hole, l[0], l[2]));
            if (room != null) puts.RemoveAll(p => Inside(p, hole) || Carve.Holds(wide, p.x, p.z) && !land.Built(land.TileX(p.x), land.TileY(p.z)));
            town.Set(puts);
            // the street's doors, and the room's own
            if (floor?.Door != null) layout.doors.Add(floor.Door.Value);
            doors.Set(layout.doors, pos);
            regrow = true;
        }

        /// <summary>Does any of it reach into the room? A copy is whole or not there, so one that does is left out while the player is in.</summary>
        bool Inside(Put p, Vector2[] hole)
        {
            float dx = p.x - hole[0].x, dz = p.z - hole[0].y;
            if (dx * dx + dz * dz > 60 * 60 || !kit.prims.TryGetValue(p.prim, out var parts)) return false;
            var at = Matrix4x4.TRS(new Vector3(p.x, p.y, p.z), Quaternion.Euler(0, p.yaw, 0), new Vector3(p.sx, p.sy, p.sz));
            foreach (var q in parts) if (Carve.Meet(hole, Carve.Under(q.mesh.bounds, at))) return true;
            return false;
        }

        void Weather()
        {
            if (day == null) return;
            var a = mirror.ambience;
            string w = a.weather ?? "clear";
            day.dull = w.Contains("storm") ? 1 : w.Contains("fog") ? .9f : w.Contains("rain") ? .75f : w.Contains("snow") ? .6f : w.Contains("cloud") || w.Contains("overcast") ? .4f : 0;
            day.rain = w.Contains("rain") || w.Contains("storm") && !w.Contains("snow");
            // the plants are of the day: when it has turned they are all set out again
            if (flora.Season(a)) { block = null; Stale(); }
            day.snow = a.snow == true ? 1 : w.Contains("snow") ? .6f : 0;
        }

        // ---- the recording, when there is no server ----

        /// <summary>Stop the recording and look for the game server again.</summary>
        void Retry()
        {
            tape = null;
            offline = false;
            ownHour = false;
            foreach (var id in new List<string>(folk.all.Keys)) folk.Gone(id);
            mapId = null;   // whatever the server sends first is a new world
            began = Time.time;
            client.Connect();
        }

        string[] tape;
        JObject blank;
        int line;
        float tapeFrom;

        void Record()
        {
            offline = true;
            client.Disconnect();
            var t = Resources.Load<TextAsset>("Eden/Models/recording_marlmere");
            using (var z = new GZipStream(new MemoryStream(t.bytes), CompressionMode.Decompress))
            using (var r = new StreamReader(z, Encoding.UTF8)) tape = r.ReadToEnd().Split('\n');
            var first = (JObject)JArray.Parse(tape[0])[1];
            client.Play(first.ToString(Newtonsoft.Json.Formatting.None));
            var f = (JObject)first["frame"];
            blank = new JObject { ["t"] = "frame", ["whole"] = false, ["frame"] = new JObject { ["map"] = f["map"], ["box"] = f["box"], ["player"] = f["player"], ["ambience"] = f["ambience"], ["stepMs"] = 100, ["actors"] = new JObject { ["upsert"] = new JArray(), ["remove"] = new JArray() } } };
            line = 1;
            tapeFrom = Time.time;
            // no horse was out that morning, so one stands in the inn yard
            if (mirror.stage != null && mirror.stage.spots.TryGetValue("innyard", out var s))
            {
                horse = new Creature(folk.Stable.Get("horse"), root, "horse");
                horse.root.localPosition = Tile(s.x + 1, s.y + 3);
                horse.root.localRotation = Quaternion.Euler(0, 60, 0);
            }
        }

        void Tape()
        {
            if (tape == null) return;
            while (line < tape.Length)
            {
                if (tape[line].Length < 2) { line++; continue; }
                var l = JArray.Parse(tape[line]);
                if ((float)l[0] / 1000 > Time.time - tapeFrom) return;
                line++;
                if (((JArray)l[1]).Count == 0) continue;
                ((JObject)blank["frame"]["actors"])["move"] = l[1];
                client.Play(blank.ToString(Newtonsoft.Json.Formatting.None));
            }
            line = 1;
            tapeFrom = Time.time;
        }

        // ---- every frame ----

        void Update()
        {
            float dt = Mathf.Min(Time.deltaTime, .1f);
            if (mapId == null && !offline && (recordingOnly || (!client.IsOpen && Time.time - began > waitForServer))) Record();
            if (land == null) return;
            if (offline && !typing && Keyboard.current != null && Keyboard.current.rKey.wasPressedThisFrame) { Retry(); return; }
            Tape();
            if (later != null) { var l = later; later = null; l(); }
            else if (stale && Time.time > settle) Lay();
            ground.Work(2);
            flora.Work(1);
            goods.Work(pos, 1);
            houses.Work(pos, 2);
            Hours(dt);
            Walk(dt);
            folk.hour = hour;
            folk.cold = mirror.ambience.snow == true || (mirror.ambience.weather ?? "").Contains("snow");
            folk.Tick(dt, cam, pos);
            stands.Tick(Eye);
            horse?.Tick(dt);
            Look(dt);
            ground.Grow(pos, regrow);
            regrow = false;
            floor?.Tick(Eye, target, lifted, day.night);
            day.fires = floor?.Fires;
            string under = mirror.PatchAt(land.TileX(pos.x), land.TileY(pos.z))?.land;
            lands.Lead(under, dt);
            mites.Frame(pos, Lands.Of(under), day, flora.Year, mirror.map?.room != null);
            goods.Night(day.night); houses.Night(day.night);
            day.Frame(Eye, layout.lamps);
            film.mist = crags.Nearest(pos);
            film.Frame(dt, day, land.Height(Eye.x, Eye.z), hour, distNow);
            glow.Work(pos, day, layout.lamps, false);
            Behind.Look(cam.transform.position, mirror.map?.room == null);
            ground.Draw();
            flora.Draw(cam);
            foreach (var p in folk.doors) doors.Use(p);
            doors.Tick(dt, pos, face);
            doors.Draw(cam);
            mites.Draw();
            town.Draw(cam, 48, 55);
            scenes.Tick(dt, cam);
            goods.Draw(cam);
            houses.Draw(cam);
            rocks.Draw(cam, 26, 50);
            beyond.Draw(cam, 0, 0);
        }

        float Told => mirror.sound != null ? (float)mirror.sound.minute / 60 : hour;
        bool ownHour;

        void Hours(float dt)
        {
            var k = Keyboard.current;
            float was = hour;
            if (!ownHour) hour = Mathf.Abs(Told - hour) > 1 ? Told : Mathf.MoveTowards(hour, Told, dt * .1f);
            if (k != null && !typing)
            {
                float turn = (k.rightBracketKey.isPressed ? 1 : 0) - (k.leftBracketKey.isPressed ? 1 : 0);
                if (turn != 0) { ownHour = true; hour = Mathf.Repeat(hour + turn * dt * 3, 24); }
                if (k.backslashKey.wasPressedThisFrame) ownHour = false;
            }
            if (was != hour) day.Set(hour);
        }

        bool Shut(float x, float z)
        {
            int tx = land.TileX(x), ty = land.TileY(z);
            var room = mirror.map?.room;
            // indoors: walls and furniture are in the way, the door (11) and the stairs (23) are not
            if (room != null && room.Holds(tx, ty)) { int ob = land.Object(tx, ty); return ob != 0 && ob != 11 && ob != 23; }
            if (land.Built(tx, ty))
            {
                if (offline) return true;
                // a door is the one way in
                foreach (var b in mirror.plan) if (b.door != null && (int)b.door.x == tx && (int)b.door.y == ty) return false;
                return true;
            }
            int g = land.Ground(tx, ty);
            return g == Land.Water || g < 0 || land.Object(tx, ty) == 10;
        }

        void Walk(float dt)
        {
            var k = Keyboard.current;
            var go = Vector2.zero;
            bool fast = false;
            if (k != null && !typing)
            {
                if (k.wKey.isPressed || k.upArrowKey.isPressed) go.y += 1;
                if (k.sKey.isPressed || k.downArrowKey.isPressed) go.y -= 1;
                if (k.dKey.isPressed || k.rightArrowKey.isPressed) go.x += 1;
                if (k.aKey.isPressed || k.leftArrowKey.isPressed) go.x -= 1;
                fast = k.leftShiftKey.isPressed || k.rightShiftKey.isPressed;
                if (k.spaceKey.wasPressedThisFrame) leap = true;
                if (k.eKey.wasPressedThisFrame) client.Send(Intents.Interact());
                if (k.fKey.wasPressedThisFrame) client.Send(Intents.Fight());
                if (k.escapeKey.wasPressedThisFrame) client.Send(mirror.ui?.chat?.open == true ? Intents.Close() : Intents.Cancel());
            }
            var from = pos;
            barred = false;
            Vector3 dir = Vector3.zero;
            float speed = 0;
            steers = go != Vector2.zero;
            if (steers) { led = false; trail.Clear(); }
            if (go != Vector2.zero && refused < 3)
            {
                dir = Quaternion.Euler(0, yaw, 0) * new Vector3(go.x, 0, go.y).normalized;
                speed = fast ? run : walk;
                // the server walks after the player, and when it is slow it falls behind: ease off then, rather than be thrown back to it
                var lead = pos - Tile(sx, sy);
                lead.y = 0;
                if (!offline && Vector3.Dot(lead, dir) > 0) speed *= Mathf.Clamp01((12 - lead.magnitude) / 6);
                pos = Slide(pos, dir * speed * dt);
            }
            else if (trail.Count > 0)
            {
                // the server's own way, tile by tile: straight for where it stands now would go through walls and furniture
                float left = 0;
                var at = pos;
                foreach (var p in trail) { left += new Vector2(p.x - at.x, p.z - at.z).magnitude; at = p; }
                // on an empty road the server hurries (N26 Part C2), and so do they
                speed = Mathf.Clamp(left * 1.4f, walk, 40);
                for (float step = speed * dt; step > 0 && trail.Count > 0;)
                {
                    var to = trail[0] - pos;
                    to.y = 0;
                    float d = to.magnitude;
                    if (d > .01f) dir = to / d;
                    pos += dir * Mathf.Min(d, step);
                    if (d <= step) trail.RemoveAt(0);
                    step -= d;
                }
            }
            else if (!offline)
            {
                // the server has the last word on where the player stands
                var to = Tile(sx, sy) - pos;
                to.y = 0;
                float d = to.magnitude;
                if (go == Vector2.zero) refused = 0;
                // while it is still on its way here there is nothing to put right; a slow step takes it about half a second
                bool still = Time.time - heard > .8f && Time.time - sent > .8f;
                if (d > (refused > 0 ? .2f : .95f) && (still || refused > 0)) { dir = to / d; speed = Mathf.Clamp(d * 1.4f, walk, 14); pos += dir * Mathf.Min(d, speed * dt); }
            }
            pos.y = footing.Feet(pos, land.Height(pos.x, pos.z) + (floor != null ? Rooms.Up : 0), speed, barred, leap, dt);
            leap = false;
            if (go != Vector2.zero) owed = true;
            else if (led || land.TileX(pos.x) == ex && land.TileY(pos.z) == ey) owed = false;
            if (!offline && (go != Vector2.zero || owed)) Tell();
            float moved = new Vector2(pos.x - from.x, pos.z - from.z).magnitude / Mathf.Max(dt, 1e-4f);
            bool on = moved > .3f;
            if (on || footing.climbs) face = Mathf.LerpAngle(face, Mathf.Atan2(dir.x, dir.z) * Mathf.Rad2Deg, Mathf.Min(1, dt * 10));
            string hold = mirror.actors.TryGetValue("player", out var self) ? self.look?.hold : null;
            bool talk = mirror.ui?.chat?.open == true;
            person.holds = hold; person.make = self?.look?.make;
            person.Wear(self?.look?.wear, self?.look?.life != null && self.look.life.Contains("hood"));
            string how = footing.climbs ? "Climb" : footing.air ? "Jump" : on ? moved > 4 ? "Run" : "Walk" : talk ? "Listen" : self != null && self.HasFlag(ActorFlag.Engaged) || mirror.prompt?.tone == "danger" ? "Ready" : "Idle";
            person.Arm(Acts.Arm(how, hold));
            if (on && !footing.air && !footing.climbs) person.Go(how, moved, .2f); else { person.Play(how, footing.air ? .1f : .2f); if (!person.busy) person.pace = person.Ease; }
            person.root.localPosition = pos;
            person.root.localRotation = Quaternion.Euler(0, face, 0);
            person.Detail(distNow < 7 ? 0 : distNow < 28 ? 1 : 2);
            person.Tick(dt);
            person.Face(dt);
        }

        // along a wall rather than stuck on it, and round posts and trees
        Vector3 Slide(Vector3 p, Vector3 by)
        {
            const float r = .3f;
            var was = p;
            bool Hit(float x, float z) => Shut(x + r, z) || Shut(x - r, z) || Shut(x, z + r) || Shut(x, z - r);
            bool Rock(float x, float z) { if (!footing.Bars(p, x, z)) return false; barred = true; return true; }
            bool stuck = Hit(p.x, p.z);
            if ((stuck || !Hit(p.x + by.x, p.z)) && !Rock(p.x + by.x, p.z)) p.x += by.x;
            if ((stuck || !Hit(p.x, p.z + by.z)) && !Rock(p.x, p.z + by.z)) p.z += by.z;
            // facing a door from beside it: step across to its middle
            if (!offline && by.sqrMagnitude > 0)
            {
                var d = by.normalized;
                float ax = Mathf.Abs(d.x) > Mathf.Abs(d.z) ? Mathf.Sign(d.x) : 0, az = ax == 0 ? Mathf.Sign(d.z) : 0;
                int tx = land.TileX(p.x + ax * .8f), ty = land.TileY(p.z + az * .8f);
                if (land.Built(tx, ty) && !land.Built(land.TileX(p.x), land.TileY(p.z)) && !Shut(land.X(tx), land.Z(ty)))
                {
                    float m = by.magnitude;
                    if (ax == 0) p.x = Mathf.MoveTowards(p.x, land.X(tx), m); else p.z = Mathf.MoveTowards(p.z, land.Z(ty), m);
                }
            }
            if (loose > 0) loose -= Time.deltaTime;
            else
            {
                float up = pos.y - land.Height(p.x, p.z) - (floor != null ? Rooms.Up : 0);
                bool met = false;
                foreach (var q in layout.Near(p.x, p.z))
                {
                    // rocks are ground (Footing.cs), and what is low enough is jumped over
                    if (q.Length > 4 && q[4] < up + .15f) continue;
                    float dx = p.x - q[0], dz = p.z - q[1], m = Mathf.Sqrt(dx * dx + dz * dz), w = q[2] + .25f;
                    if (m >= w || m < 1e-3f) continue;
                    // someone already inside it is let out the way they go, not thrown out
                    float bx = was.x - q[0], bz = was.z - q[1], b = Mathf.Sqrt(bx * bx + bz * bz);
                    if (b < w - .01f) { if (m >= b) continue; w = b; }
                    met = true;
                    dx /= m; dz /= m;
                    p.x = q[0] + dx * w; p.z = q[1] + dz * w;
                    // straight at it: round it, on the side they lean to
                    float side = by.x * -dz + by.z * dx, far = by.magnitude;
                    if (Mathf.Abs(side) < far * .5f)
                    {
                        float s = (side < 0 ? -1 : 1) * far * .6f;
                        if (!Hit(p.x - dz * s, p.z + dx * s) && !footing.Bars(p, p.x - dz * s, p.z + dx * s)) { p.x -= dz * s; p.z += dx * s; }
                    }
                }
                // held fast between things for half a second: past them, since the server's player is not held
                bool held = (met || wedged > 0) && new Vector2(p.x - was.x, p.z - was.z).magnitude < by.magnitude * .25f;
                wedged = held ? wedged + Time.deltaTime : Mathf.Max(0, wedged - Time.deltaTime);
                if (wedged > .5f) { wedged = 0; loose = .8f; }
            }
            foreach (var q in stands.Near(p.x, p.z))
            {
                float dx = p.x - q.mid.x, dz = p.z - q.mid.z, m = Mathf.Sqrt(dx * dx + dz * dz), w = q.round + .2f;
                if (m < w && m > 1e-3f) { p.x = q.mid.x + dx / m * w; p.z = q.mid.z + dz / m * w; }
            }
            return p;
        }

        // the walk is smooth here; the server is told each tile it reaches and walks there itself, round whoever is in the way
        void Tell()
        {
            int tx = land.TileX(pos.x), ty = land.TileY(pos.z);
            if (tx == sx && ty == sy) { ex = tx; ey = ty; refused = 0; own = false; return; }
            float since = Time.time - sent;
            bool again = since > .6f;
            if ((tx == ex && ty == ey && !again) || since < .12f) return;
            // the server has stood still while the player went on: there is something there it knows and we do not
            if (again && Time.time - heard > .6f && Mathf.Max(Mathf.Abs(tx - sx), Mathf.Abs(ty - sy)) > 1) refused++;
            bool door = land.Built(tx, ty) && mirror.map?.room == null;
            // a door is stepped through; until the server's player stands before it, walk there
            if (door && Mathf.Abs(tx - sx) + Mathf.Abs(ty - sy) == 1) { client.Send(Intents.Step(tx - sx, ty - sy)); if (!person.busy) person.Do("Door"); }
            else if (door) client.Send(Intents.MoveTo(ox, oy));
            else { client.Send(Intents.MoveTo(tx, ty)); ox = tx; oy = ty; }
            ex = tx; ey = ty;
            own = true;
            sent = Time.time;
        }

        void Look(float dt)
        {
            var m = Mouse.current;
            if (m != null)
            {
                var at = m.position.ReadValue();
                bool free = !Hud.Over(at);
                if (m.leftButton.wasPressedThisFrame || m.rightButton.wasPressedThisFrame) { pressedAt = at; dragged = !free; }
                if ((m.leftButton.isPressed || m.rightButton.isPressed) && !(dragged && Hud.Over(pressedAt)))
                {
                    if (Vector2.Distance(at, pressedAt) > 5) dragged = true;
                    if (dragged) { var d = m.delta.ReadValue(); if (posing) spun += d.x * .4f; else { yaw += d.x * .22f; pitch = Mathf.Clamp(pitch - d.y * .004f, -.25f, 1.35f); } }
                }
                if (free && !posing) dist = Mathf.Clamp(dist * Mathf.Pow(.9988f, Mathf.Clamp(m.scroll.ReadValue().y * (Mathf.Abs(m.scroll.ReadValue().y) < 20 ? 40 : 1), -240, 240)), 1.1f, 60);
                pointed = free && !posing ? folk.At(cam, at) : null;
                if (m.leftButton.wasReleasedThisFrame && !dragged && !offline && !posing) Click(at);
            }
            distNow = Mathf.Lerp(distNow, dist, Mathf.Min(1, dt * 8));
            pose = Mathf.MoveTowards(pose, posing ? 1 : 0, dt * 2.5f);
            if (pose == 0) spun = 0;
            float front = Mathf.SmoothStep(0, 1, pose);
            // over the walls once the roof is off a room, unless the player poses
            bool over = floor != null && distNow > Rooms.Far;
            lifted = over && front < .7f;
            float up = over ? Mathf.Max(pitch, Mathf.Lerp(pitch, .95f, Mathf.Clamp01((distNow - Rooms.Far) / 3))) : pitch;
            float way = Mathf.LerpAngle(yaw, face + 180 + spun, front), tilt = Mathf.Lerp(up, .06f, front), off = Mathf.Lerp(distNow, 3.3f, front);
            target = pos + Vector3.up * Mathf.Lerp(Mathf.Lerp(1.5f, 1.15f, Mathf.Clamp01(distNow / 20)), 1, front);
            var back = Quaternion.Euler(0, way, 0) * new Vector3(0, Mathf.Sin(tilt), -Mathf.Cos(tilt));
            float far = off;
            // a wall behind a camera that looks at the player's front is cut away instead
            if (floor != null && !over) far = Mathf.Lerp(floor.Reach(target, back, off), off, front);
            // in front of a house rather than inside it
            for (int i = 1; i <= 16; i++)
            {
                float e = off * i / 16;
                var p = target + back * e;
                if (e <= 30 && land.Built(land.TileX(p.x), land.TileY(p.z)) && floor == null && p.y < pos.y + 7) { far = Mathf.Max(.8f, off * (i - 1) / 16); break; }
                // nor inside a hill
                float hill = land.Height(p.x, p.z);
                if (floor == null && hill > pos.y + .8f && hill > p.y - .3f) { far = Mathf.Max(1.2f, off * (i - 1) / 16); break; }
            }
            // nor in the crown or the trunk of a tree, nor inside a post or a stall, nor in the edge of a roof, nor up against a lamp or the roof of the well: nearer until it is clear of them all
            Vector3 Eyes(float e)
            {
                var at = target + back * e;
                float under = land.Height(at.x, at.z);
                at.y = Mathf.Max(at.y, under + .25f);
                // close to a house the roof hangs out from two metres up: look out from under it
                if (floor == null && at.y > under + Eaves && at.y < under + 3.2f && Beside(at)) at.y = under + Eaves;
                return at;
            }
            // a camera that has stepped back through the wall sees nothing of what is nearer than that
            cam.nearClipPlane = floor != null && !over ? Mathf.Max(.1f, (far - floor.Clear) * .5f) : .1f;
            var c = Eyes(far);
            for (int i = 0; i < 60 && far > .7f && floor == null && Blocked(c, far > 1.6f); i++) { far = Mathf.Max(.7f, far - .35f); c = Eyes(far); }
            cam.transform.position = c;
            cam.transform.LookAt(target);
            // the pages of the pack take the left of the screen
            if (front > 0) cam.transform.position -= cam.transform.rotation * Vector3.right * (front * .62f * far * Mathf.Tan(cam.fieldOfView * Mathf.Deg2Rad / 2) * cam.aspect);
            // leaves between the camera and the player are cut away
            Shader.SetGlobalVector("_EdenSee", new Vector4(target.x, target.y, target.z, 1));
        }

        /// <summary>How high the camera may be beside a wall: the lowest roofs hang down to 1.99 m, and no roof or upper floor stands out more than .85 m.</summary>
        const float Eaves = 1.75f;
        bool Beside(Vector3 c)
        {
            for (int i = 0; i < 9; i++) if (land.Built(land.TileX(c.x + (i % 3 - 1) * .95f), land.TileY(c.z + (i / 3 - 1) * .95f))) return true;
            return false;
        }

        /// <summary>Whether the camera would be inside something at a point. Close to the player leaves do not count: they are cut away there.</summary>
        bool Blocked(Vector3 c, bool leaves)
        {
            if (flora.Inside(c, leaves)) return true;
            float up = c.y - land.Height(c.x, c.z);
            if (up < 7 && (land.Built(land.TileX(c.x), land.TileY(c.z)) || up > Eaves + .05f && Beside(c))) return true;
            if (c.y >= pos.y + 4.2f) return false;
            if (footing.Top(c.x, c.z) > c.y - .3f) return true;
            foreach (var q in layout.Near(c.x, c.z)) { float x = c.x - q[0], z = c.z - q[1], r = q.Length > 3 && q[3] >= 0 ? q[3] : c.y < pos.y + 3 ? q[2] + .55f : 0; if (x * x + z * z < r * r) return true; }
            return false;
        }

        void Click(Vector2 at)
        {
            led = true;
            if (pointed != null) { client.Send(Intents.Click(Mathf.FloorToInt((float)pointed.actor.x), Mathf.FloorToInt((float)pointed.actor.y))); return; }
            var ray = cam.ScreenPointToRay(at);
            var last = ray.origin;
            for (float d = .5f; d < 150; d += .5f)
            {
                var p = ray.GetPoint(d);
                int x = land.TileX(p.x), y = land.TileY(p.z);
                if (p.y > land.Height(p.x, p.z) && !(land.Built(x, y) && floor == null && p.y < land.Height(p.x, p.z) + 4)) { last = p; continue; }
                client.Send(Intents.Click(x, y));
                refused = 0;
                return;
            }
        }
    }
}
