// Everyone in view: the server says who is where and which tiles they pass; this walks them there.
using System.Collections.Generic;
using GardenOfEden.Net;
using UnityEngine;

namespace GardenOfEden.World
{
    public class Folk
    {
        public class One
        {
            public Actor actor;
            public Person person;
            public Creature beast;
            /// <summary>The rest of a herd or a flock, which the server moves as one, and where each keeps to.</summary>
            public Creature[] herd;
            public Vector3[] apart;
            /// <summary>The rest of a band of those shaped like people: goblins, ghouls and the like.</summary>
            public Person[] band;
            public Vector3 pos;
            public float dir, seed, busy;
            /// <summary>Seconds before they set off, and how fast they go (metres a second).</summary>
            public float wait, speed = 1.2f;
            /// <summary>When the server last moved them.</summary>
            public float heard = -99;
            /// <summary>How near they have come to the next corner, and for how long they have come no nearer.</summary>
            public float nearest = 99, held;
            public readonly List<Vector3> path = new List<Vector3>();
            public Vector3 beside;
            /// <summary>Who they are talking to; null for the player.</summary>
            public One with;
            public bool moving;
            /// <summary>What they do, from the server's word, and when they last struck or were struck.</summary>
            public Acts.Act act;
            public float strikeAt, struck = -99, bowed = -99;
            public bool hot, opened, entered;
            /// <summary>Until when the door they came out at stands open.</summary>
            public float outAt = -1;
            /// <summary>Gone for the server, but still to be seen for a moment: falling, or going in at a door.</summary>
            public float until = -1;
            /// <summary>The horses under them or before their cart.</summary>
            public Creature[] horses;
            /// <summary>Which frames they move their bones on, the time that has passed since they last did, and how far off they are.</summary>
            public int beat;
            public float owed, away;
            /// <summary>When they next look round for someone to talk to.</summary>
            public float looked;
            /// <summary>The next one standing in the same square.</summary>
            public One next;
            public Transform Root => person != null ? person.root : beast?.root;
            public float Tall => person != null ? person.plan.high * person.plan.tall : 1.4f;
        }

        readonly Mirror mirror;
        readonly Land land;
        readonly Layout layout;
        readonly Transform root;
        readonly Stands stands;
        readonly Cast cast = new Cast();
        readonly Stable stable = new Stable();
        public readonly Dictionary<string, One> all = new Dictionary<string, One>();
        readonly List<One> near = new List<One>();
        readonly List<One> passing = new List<One>();
        /// <summary>Those close enough to be drawn whole, nearest first.</summary>
        readonly List<One> close = new List<One>();
        /// <summary>Those near by, by the square they stand in, so that a walker looks only at the people round them and not at the whole town.</summary>
        readonly One[] squares = new One[1024];
        static int Square(int x, int z) => (x & 31) | (z & 31) << 5;
        /// <summary>Where people are going through a door just now (Doors.cs).</summary>
        public readonly List<Vector3> doors = new List<Vector3>();
        /// <summary>What is to happen in a moment: a blow lands a little after the arm has moved.</summary>
        readonly List<(float at, System.Action what)> soon = new List<(float, System.Action)>();
        /// <summary>The player, who is moved elsewhere but strikes and is struck here.</summary>
        public Person you;
        public Vector3 youAt;
        public float hour = 12;
        /// <summary>It snows, or freezes.</summary>
        public bool cold;
        public Cast Cast => cast;
        public Stable Stable => stable;
        /// <summary>The most people drawn whole at once; the rest are the light shape.</summary>
        public int closeUps = 8;
        readonly List<One> whole = new List<One>();
        int turn;
        /// <summary>Seconds this has been going.</summary>
        float now;

        public Folk(Mirror m, Land l, Layout y, Stands s, Transform root) { mirror = m; land = l; layout = y; stands = s; this.root = root; }

        Vector3 Dry(Vector3 p) { if (land.Aside(ref p.x, ref p.z)) p.y = land.Height(p.x, p.z); return p; }

        Vector3 Spot(One o, double x, double y) { var p = new Vector3(land.X(x), 0, land.Z(y)) + o.beside; p.y = land.Height(p.x, p.z); return p; }

        /// <summary>Where the server has them now: at the very place of the stand they are at, else about the middle of their tile.</summary>
        Vector3 Here(One o, Actor a) { var s = stands.Find(a.at); return s != null ? s.at : Spot(o, a.x, a.y); }

        public void Changed(Actor a, ActorChange how)
        {
            if (a.id == "player") return;
            if (!all.TryGetValue(a.id, out var o))
            {
                // back again before they were quite gone
                for (int i = passing.Count - 1; i >= 0; i--) if (passing[i].actor.id == a.id) { Drop(passing[i]); passing.RemoveAt(i); }
                int k = Cast.Number(a.id);
                // the server keeps to whole tiles; people stand a little to one side of the middle
                all[a.id] = o = new One { seed = Land.Hash(k, 20), beside = new Vector3((Land.Hash(k, 30) - .5f) * .8f, 0, (Land.Hash(k, 31) - .5f) * .8f), dir = Land.Hash(k, 40) * 360, beat = k & 1023 };
                o.actor = a;
                o.act = Acts.Of(a.look);
                o.pos = Here(o, a);
                ComeOut(o);
                return;
            }
            bool other = o.actor.look?.sprite != a.look?.sprite || o.actor.look?.species != a.look?.species;
            var before = o.actor;
            o.actor = a;
            // dead: the server shows a grave at once; here they are seen to fall first
            if (other && Fx(a) && !Fx(before) && o.Root != null && o.Root.gameObject.activeSelf) { o.path.Clear(); Pass(new One { actor = before, person = o.person, beast = o.beast, pos = o.pos, dir = o.dir, seed = o.seed }, true); o.person = null; o.beast = null; }
            if (other) Drop(o);
            o.act = Acts.Of(a.look);
            var end = Here(o, a);
            if (Vector3.Distance(end, o.pos) > 40) { o.path.Clear(); o.pos = end; return; }
            var last = o.path.Count > 0 ? o.path[o.path.Count - 1] : o.pos;
            if (Vector3.Distance(last, end) < .2f) return;
            bool resting = o.path.Count == 0;
            float since = now - o.heard;
            o.heard = now;
            if (a.route != null && a.route.Count > 0) foreach (var p in a.route) o.path.Add(Spot(o, p.x, p.y));
            else
            {
                var way = land.Way(land.TileX(last.x - o.beside.x), land.TileY(last.z - o.beside.z), (int)a.x, (int)a.y);
                if (way == null) { o.path.Clear(); o.pos = end; }
                else foreach (var p in way) o.path.Add(Spot(o, p[0], p[1]));
            }
            if (o.path.Count > 0 && a.at != null) o.path[o.path.Count - 1] = end;
            if (o.path.Count > 60) { o.pos = o.path[o.path.Count - 1]; o.path.Clear(); }
            float far = 0;
            var from = o.pos;
            foreach (var p in o.path) { far += Vector3.Distance(from, p); from = p; }
            // The server moves people in one moment: someone about their spot every fourth minute (8 seconds), someone on their way
            // every minute (2 seconds). Those about their spot set off at any moment of the time they have, or the whole street would
            // start as one and then stand as one; still walking when they are next moved, they go straight on, as do those on their way.
            bool errand = far > 6 || since < 3;
            float room = errand ? 2 : Mathf.Clamp(since, 4, 8);
            if (resting) o.wait = since < 3 ? 0 : Random.value * room;
            // as fast as brings them there when they are next moved, so that they neither stop at every tile nor fall behind
            o.speed = errand ? Mathf.Clamp(far / room, .75f, far > 14 ? 2.7f : 1.75f) * (.88f + o.seed * .14f) : (.8f + o.seed * .4f) * (o.person == null ? 1 : Mathf.Sqrt(Mathf.Max(.7f, o.person.Leg))); // long legs stroll faster
        }

        /// <summary>Someone new on a doorstep near by has just come out of the house: they are seen to step out of its doorway.</summary>
        void ComeOut(One o)
        {
            if (now < 4 || mirror.map?.room != null || mirror.plan == null || o.actor.kind != ActorKind.Npc && o.actor.kind != ActorKind.Folk || Vector3.Distance(o.pos, youAt) > 45) return;
            foreach (var b in mirror.plan)
            {
                if (b.door == null) continue;
                var p = Before(b);
                if (Vector2.Distance(new Vector2(p.x, p.z), new Vector2(o.pos.x, o.pos.z)) > 1.8f) continue;
                var end = o.pos;
                var d = new Vector3(land.X(b.door.x), p.y, land.Z(b.door.y));
                o.pos = p + (d - p).normalized * .5f;
                o.dir = Mathf.Atan2(p.x - d.x, p.z - d.z) * Mathf.Rad2Deg;
                o.path.Add(p); o.path.Add(end); o.speed = 1.2f; o.wait = .35f;
                o.outAt = now + 1.6f;
                return;
            }
        }

        static bool Fx(Actor a) => (a.look?.sprite ?? "").StartsWith("fx/", System.StringComparison.Ordinal);

        /// <summary>Keep someone who has gone in view for a last moment.</summary>
        void Pass(One o, bool dies)
        {
            if (dies) { float s = o.person != null ? o.person.Do("Fall", .1f, true) : o.beast != null ? o.beast.Do("die") : 0; o.until = now + s + 3; }
            passing.Add(o);
        }

        public void Gone(string id)
        {
            if (!all.TryGetValue(id, out var o)) return;
            all.Remove(id);
            bool seen = o.Root != null && o.Root.gameObject.activeSelf;
            // struck a moment ago and now gone: that blow was the last
            if (seen && now - o.struck < 3) { o.path.Clear(); Pass(o, true); return; }
            // gone in at the door they stood by: they are seen to walk to it and open it
            if (seen && o.person != null && o.horses == null && mirror.map?.room == null && Door(o, out var at))
            {
                o.path.Clear(); o.path.Add(at); o.wait = 0; o.speed = Mathf.Max(o.speed, 1.2f); o.until = now + 7; o.busy = 0; o.with = null;
                passing.Add(o);
                return;
            }
            Drop(o);
        }

        /// <summary>The step before the nearest door, if there is one a few steps off.</summary>
        bool Door(One o, out Vector3 at)
        {
            float best = 5.2f;
            at = Vector3.zero;
            if (mirror.plan == null) return false;
            var from = o.path.Count > 0 ? o.path[o.path.Count - 1] : o.pos;
            foreach (var b in mirror.plan)
            {
                if (b.door == null) continue;
                var p = Before(b);
                float d = Vector2.Distance(new Vector2(p.x, p.z), new Vector2(from.x, from.z));
                if (d < best) { best = d; at = p; }
            }
            return best < 5.2f;
        }

        /// <summary>Where someone stands to open this house's door, and (y aside) the way they face.</summary>
        Vector3 Before(PlanBuilding b)
        {
            float dx = b.door.x <= b.x ? -1 : b.door.x >= b.x + b.w - 1 ? 1 : 0, dy = b.door.y >= b.y + b.h - 1 ? 1 : b.door.y <= b.y ? -1 : 0;
            if (dy != 0) dx = 0;
            var p = new Vector3(land.X(b.door.x) + dx * 1.15f, 0, land.Z(b.door.y) - dy * 1.15f);
            p.y = land.Height(p.x, p.z);
            return p;
        }

        public void Clear() { foreach (var o in all.Values) Drop(o); foreach (var o in passing) Drop(o); all.Clear(); passing.Clear(); soon.Clear(); }
        static void Drop(One o)
        {
            if (o.horses != null) foreach (var c in o.horses) c.Destroy();
            o.horses = null;
            o.person?.Destroy(); o.beast?.Destroy(); o.person = null; o.beast = null;
            if (o.herd != null) foreach (var c in o.herd) c.Destroy();
            o.herd = null;
            if (o.band != null) foreach (var c in o.band) c.Destroy();
            o.band = null;
        }

        static void Show(One o, bool on)
        {
            o.Root.gameObject.SetActive(on);
            if (o.herd != null) foreach (var c in o.herd) c.root.gameObject.SetActive(on);
            if (o.band != null) foreach (var c in o.band) c.root.gameObject.SetActive(on);
            if (o.horses != null) foreach (var c in o.horses) c.root.gameObject.SetActive(on);
        }

        bool Hidden(One o)
        {
            if (o.entered || o.outAt > now) return false;
            var a = o.actor;
            if (a.kind == ActorKind.Plant || Fx(a)) return true;
            var room = mirror.map?.room;
            return land.Built(land.TileX(o.pos.x), land.TileY(o.pos.z)) && !(room != null && room.Holds(a.x, a.y));
        }

        void Make(One o)
        {
            var a = o.actor;
            var l = a.look ?? new ActorLook();
            bool animal = ArtIds.IsCreature(l.sprite) || a.kind == ActorKind.Creature && !ArtIds.IsPeople(l.sprite);
            if (animal && l.form?.body == "person") animal = false;
            var like = animal ? cast.Like(l.species, l.form?.@base, l.sprite) : null;
            if (like != null)
            {
                // walks, fights and speaks as people do, in a body of its own
                float size = (float)(l.form?.size ?? 1);
                Person Body(string id, float k) => new Person(like, root, a.label ?? a.id, null, size * k) { phase = Land.Hash(Cast.Number(id), 41) };
                o.person = Body(a.id, .95f + o.seed * .1f);
                int more = Mathf.Min(l.herd ?? 1, 8) - 1;
                if (more < 1) return;
                o.band = new Person[more];
                o.apart = new Vector3[more];
                for (int i = 0; i < more; i++) { o.band[i] = Body(a.id + i, .88f + Land.Hash(i, 51) * .2f); o.apart[i] = Round(o, i, (.7f + .6f * like.high * like.tall) * size); }
            }
            else if (animal)
            {
                var kind = stable.For(l.species, l.sprite, l.form?.@base);
                float size = (float)(l.form?.size ?? 1);
                o.beast = new Creature(kind, root, a.label ?? a.id, size);
                int more = Mathf.Min(l.herd ?? 1, 8) - 1;
                if (more < 1) return;
                o.herd = new Creature[more];
                o.apart = new Vector3[more];
                for (int i = 0; i < more; i++)
                {
                    o.herd[i] = new Creature(kind, root, a.label ?? a.id, size * (.88f + Land.Hash(i, 51) * .2f));
                    o.apart[i] = Round(o, i, .6f + kind.len * .9f * size);
                }
            }
            else
            {
                var plan = cast.For(a.id, l.species, l.sex, l.age, l.job);
                o.person = new Person(plan, root, a.label ?? a.id, plan.herself || plan.name.Contains("guard") ? (Vector4?)null : Cast.Cloth(l.tint, a.id), .96f + o.seed * .08f, plan.herself || plan.age == "elder" ? default : Cast.Hair(a.id), plan.herself || plan.folk == "orc" ? default : Cast.Flesh(a.id)) { phase = Land.Hash(Cast.Number(a.id), 41), own = Cast.Number(a.id), looks = (int)(Land.Hash(Cast.Number(a.id), 13) * 9973) };
                if (ColorUtility.TryParseHtmlString(l.holdColour ?? "", out var dye)) { dye = dye.linear; o.person.dye = dye; }
                Mount(o, l);
            }
        }

        // round and out by the golden angle, the same for the same herd
        static Vector3 Round(One o, int i, float gap)
        {
            float turn = (i + 1) * 2.4f + o.seed * 6.28f;
            return new Vector3(Mathf.Cos(turn), 0, Mathf.Sin(turn)) * (gap * Mathf.Sqrt(i + 1) * (.85f + Land.Hash(i, 50) * .3f));
        }

        /// <summary>A horse under the rider, one before a cart, two before a coach, one led behind.</summary>
        void Mount(One o, ActorLook l)
        {
            bool cart = l.cart == "cart" || l.cart == "coach", led = l.cart != null && !cart && l.cart != "handcart" && l.cart != "bier";
            int n = l.mount == true || cart || led ? l.cart == "coach" ? 2 : 1 : 0;
            if ((o.horses?.Length ?? 0) == n) return;
            if (o.horses != null) foreach (var c in o.horses) c.Destroy();
            o.horses = n == 0 ? null : new Creature[n];
            for (int i = 0; i < n; i++) o.horses[i] = new Creature(stable.Get("horse"), root, "horse", .94f + Land.Hash(Cast.Number(o.actor.id), 70 + i) * .1f);
        }

        // the horse stands under the saddle, between the shafts or a few steps behind
        void Horses(One o, float dt, float away)
        {
            var l = o.actor.look;
            bool cart = l.cart == "cart" || l.cart == "coach";
            var turn = Quaternion.Euler(0, o.dir, 0);
            for (int i = 0; i < o.horses.Length; i++)
            {
                var c = o.horses[i];
                var here = Dry(o.pos);
                var p = here + turn * (l.mount == true ? new Vector3(0, 0, .02f) : cart ? new Vector3(o.horses.Length > 1 ? (i - .5f) * .95f : 0, 0, 1.75f) : new Vector3(.75f, 0, -.9f));
                p.y = l.mount == true ? here.y : land.Height(p.x, p.z);
                c.root.localPosition = p; c.root.localRotation = turn;
                c.walking = o.moving; c.running = o.moving && o.speed > 3.4f;
                c.Tick(dt);
                c.Detail(c.Step(away));
            }
        }

        // ---- blows ----

        /// <summary>One strikes at another ("player" for the player), and it lands or not.</summary>
        public void Strike(string by, string target, bool hit)
        {
            all.TryGetValue(by ?? "", out var a); all.TryGetValue(target ?? "", out var b);
            var p = by == "player" ? you : a?.person;
            float when = .4f;
            if (p != null) { Acts.Strike(p); when = Acts.Reach(p); }
            else if (a?.beast != null) when = a.beast.Do("attack") * .45f;
            if (a != null) Turn(a, b, target == "player");
            if (b != null) { b.struck = now; Turn(b, a, by == "player"); }
            var q = target == "player" ? you : b?.person;
            soon.Add((now + when, () => { if (q != null) Acts.Struck(q, hit); else if (hit && b?.beast != null) b.beast.Do("hurt"); }));
        }

        // they look at whom they fight
        void Turn(One o, One at, bool player) { o.with = player ? null : at; if (player || at != null) o.busy = Mathf.Max(o.busy, 1.5f); }

        /// <summary>Do a thing once: give, bow, wave.</summary>
        public void Do(string id, string move) { if (id == "player") you?.Do(move); else if (all.TryGetValue(id ?? "", out var o)) o.person?.Do(move); }

        /// <summary>Someone has died: they fall where they stand.</summary>
        public void Dies(string id) { if (all.TryGetValue(id ?? "", out var o)) o.struck = now; }

        public void Tick(float dt, Camera cam, Vector3 me)
        {
            youAt = me;
            for (int i = soon.Count - 1; i >= 0; i--) if (soon[i].at <= now) { var s = soon[i].what; soon.RemoveAt(i); s(); }
            turn++;
            now += dt;
            near.Clear();
            close.Clear();
            doors.Clear();
            System.Array.Clear(squares, 0, squares.Length);
            int made = 0;
            var eye = cam.transform.position;
            Vector3 ahead = cam.transform.forward, right = cam.transform.right;
            float wide = Mathf.Tan(cam.fieldOfView * .5f * Mathf.Deg2Rad) * Mathf.Max(1, cam.aspect) * 1.15f;
            foreach (var o in all.Values) if (o.outAt > now) doors.Add(o.pos);
            for (int i = passing.Count - 1; i >= 0; i--)
            {
                var o = passing[i];
                if (o.path.Count == 0 && !o.opened && o.person != null && o.until - now < 7 && !o.person.busy && o.person.doing != "Fall")
                {
                    // at the door
                    o.opened = true;
                    o.until = now + o.person.Do("Door") * .92f;
                    float best = 9;
                    foreach (var b in mirror.plan) if (b.door != null) { var q = new Vector3(land.X(b.door.x), 0, land.Z(b.door.y)) - o.pos; q.y = 0; if (q.magnitude < best) { best = q.magnitude; o.dir = Mathf.Atan2(q.x, q.z) * Mathf.Rad2Deg; } }
                }
                if (o.opened && o.person != null && !o.entered && now > o.until - .55f)
                {
                    // it stands open: over the step and into the dark
                    o.entered = true;
                    var q = o.pos + Quaternion.Euler(0, o.dir, 0) * Vector3.forward * 1.5f;
                    o.path.Clear(); o.path.Add(q); o.speed = 1.5f; o.wait = 0; o.until = now + .95f;
                }
                if (o.opened) doors.Add(o.pos);
                if (now < o.until) continue;
                Drop(o);
                passing.RemoveAt(i);
            }
            whole.Clear();
            whole.AddRange(all.Values);
            whole.AddRange(passing);
            foreach (var o in whole)
            {
                Step(o, dt, me);
                float d = Vector3.Distance(o.pos, eye);
                bool on = d < 90 && !Hidden(o);
                if (on && o.Root == null) { if (made >= 2) on = false; else { Make(o); made++; } }
                var r = o.Root;
                if (r == null) continue;
                if (!on) { if (r.gameObject.activeSelf) Show(o, false); if (d > 160) Drop(o); continue; }
                if (!r.gameObject.activeSelf) { Show(o, true); o.owed = 0; }
                r.localPosition = Dry(o.pos) + Vector3.up * (o.beast != null ? o.beast.Height : o.person.lift);
                r.localRotation = Quaternion.Euler(0, o.dir, 0);
                int others = o.herd?.Length ?? o.band?.Length ?? 0;
                for (int i = 0; i < others; i++)
                {
                    var c = o.herd != null ? o.herd[i].root : o.band[i].root;
                    var p = o.pos + o.apart[i];
                    p.y = land.Height(p.x, p.z);
                    c.localPosition = p;
                    // on the move they all go one way; at rest each looks its own
                    float own = (Land.Hash(i, 52) - .5f) * 200, to = o.dir + (o.moving ? own * .08f : own);
                    c.localRotation = Quaternion.Slerp(c.localRotation, Quaternion.Euler(0, to, 0), Mathf.Min(1, dt * 3));
                }
                near.Add(o);
                o.away = d;
                if (d < 7 && o.person != null) close.Add(o);
                int s = Square(Mathf.FloorToInt(o.pos.x), Mathf.FloorToInt(o.pos.z));
                o.next = squares[s]; squares[s] = o;
            }
            close.Sort((p, q) => p.away.CompareTo(q.away));
            for (int i = 0; i < near.Count; i++)
            {
                var o = near[i];
                float d = Vector3.Distance(o.pos, eye);
                if (o.beast != null)
                {
                    var act = o.moving || o.busy > 0 || o.actor.HasFlag(ActorFlag.Engaged) ? null : Acts.Beast(o.beast.plan, o.seed, now, hour);
                    void Go(Creature c, string what)
                    {
                        c.walking = o.moving; c.running = o.moving && o.speed > 2.3f; c.act = what;
                        c.flying = o.moving && (o.speed > 1.5f || o.path.Count > 3) && Acts.Flies(c);
                        c.Tick(dt);
                        c.Detail(c.Step(d));
                    }
                    Go(o.beast, act);
                    if (o.herd != null) for (int j = 0; j < o.herd.Length; j++) Go(o.herd[j], o.moving || act == null && o.busy > 0 ? null : Acts.Beast(o.beast.plan, Land.Hash(j, 53), now, hour));
                    continue;
                }
                var p = o.person;
                p.Detail(d < 7 && close.IndexOf(o) < closeUps ? 0 : d < 28 ? 1 : 2);
                p.Fur(d < 4.5f);
                p.Shade(d < 42);
                p.Veil(d >= 42 && Behind.Hides(new Bounds(o.pos + Vector3.up * 1.2f, new Vector3(2, 3, 2))));
                // whether the picture has them in it, or their shadow
                var off = o.pos - eye;
                float deep = Vector3.Dot(off, ahead);
                bool seen = d < 6 || deep > -3 && Mathf.Abs(Vector3.Dot(off, right)) < Mathf.Max(0, deep) * wide + 4;
                // far people move their bones less often, and those out of the picture hardly at all
                int every = !seen ? 12 : d < 22 ? 1 : d < 45 ? 2 : 4;
                bool due = (turn + o.beat) % every == 0;
                o.owed += dt;
                float gone = o.owed;
                if (due) { Behave(o); o.owed = 0; }
                if (o.horses != null) Horses(o, dt, d);
                o.busy -= dt;
                if (due) p.Tick(gone);
                if (d < 20 && seen) p.Face(dt);
                if (o.band != null)
                    for (int j = 0; j < o.band.Length; j++)
                    {
                        // they walk when the first one walks, and stand ready when it does
                        var q = o.band[j];
                        q.Detail(d < 28 ? 1 : 2);
                        if (o.moving) { var gait = Acts.Gait(o.actor.look ?? new ActorLook(), null, o.speed, Land.Hash(j, 54)); q.Go(gait, o.speed); }
                        else { q.Play(p.doing == "Ready" || p.busy ? "Ready" : Land.Hash((int)(now / 9) + j, 55) > .6f ? "Idle2" : "Idle"); q.pace = q.Ease; }
                        q.Shade(d < 42);
                        if (due) q.Tick(gone);
                        if (d < 12) q.Face(dt);
                    }
            }
        }

        /// <summary>The move that fits what they do this moment.</summary>
        void Behave(One o)
        {
            var p = o.person;
            var l = o.actor.look ?? new ActorLook();
            Mount(o, l);
            bool rides = l.mount == true || l.cart == "cart" || l.cart == "coach";
            p.rides = l.mount == true ? "horse" : l.cart == "handcart" || l.cart == "bier" || l.cart == "cart" || l.cart == "coach" ? l.cart : null;
            p.lift = l.mount == true ? 1.04f : rides ? .62f : 0;
            string hold = l.hold;
            var at = o.moving ? null : stands.Find(o.actor.at);
            p.placed = at != null;
            if (at != null) stands.Use(at, p);
            var act = o.moving ? null : o.act;
            if (hold == null && act?.tool != null) hold = act.tool;
            if (l.cart == "handcart") hold = act != null && l.act == "lift" ? "sack" : null;
            if (hold == null && l.life != null && (l.life.Contains("crutch") || l.life.Contains("stick"))) hold = "staff";
            p.holds = hold; p.make = hold == l.hold ? l.make : null;
            p.Wear(l.wear, l.life != null && l.life.Contains("hood"));
            p.talking = o.busy > 0 && !p.busy;
            if (p.doing == "Fall" && o.until > 0) return;
            string clip;
            if (o.actor.HasFlag(ActorFlag.Unconscious)) { p.Arm(null); p.AtEnd("Fall"); return; }
            if (l.lying == true) { p.Arm(null); p.Play("Sleep"); return; }
            if (rides) clip = "Drive";
            else if (o.moving) { clip = Acts.Gait(l, hold, o.speed, o.seed); p.Arm(Acts.Arm(clip, hold)); p.Go(clip, o.speed); return; }
            else if (l.fight == true || o.actor.HasFlag(ActorFlag.Engaged) || act != null && act.strikes && o.busy <= 0)
            {
                clip = "Ready";
                if (l.fight == true || act != null && act.strikes) Spar(o, act, l.fight == true);
            }
            else if (o.busy > 0)
            {
                // the one speaks while the other listens, by turns
                bool mine = o.with == null || ((int)(now / 2.6f) + (string.CompareOrdinal(o.actor.id, o.with.actor.id) > 0 ? 1 : 0)) % 2 == 0;
                clip = hold != null && Things.Arms.Contains(hold) && hold != "lute" ? "Tray" : o.hot ? mine ? "Argue" : "Listen" : mine ? o.seed > .5f ? "Talk" : "Talk2" : "Listen";
            }
            else
            {
                if (o.busy <= 0) o.hot = false;
                if ((act == null || !act.deep) && o.seed > .4f && now > o.looked)
                {
                    o.looked = now + .7f;
                    foreach (var q in near)
                        if (q != o && q.person != null && !q.moving && (q.act == null || !q.act.deep) && Vector3.Distance(q.pos, o.pos) < 1.9f) { o.with = q; o.busy = 3 + o.seed * 4; break; }
                }
                int slice = (int)(now / 9 + o.seed * 40);
                if (act != null) clip = act.clips[(slice + (int)(o.seed * 97)) % act.clips.Length];
                else if (l.cart == "handcart") clip = "Rest";
                else if (hold != null && Things.Arms.Contains(hold) && hold != "lute") clip = "Tray";
                else
                {
                    float k = Land.Hash(slice, 80 + (int)(o.seed * 500));
                    clip = cold && k < .25f ? "Shiver" : l.life != null && l.life.Contains("sick") && k < .3f ? "Cough" : hold == null && p.plan.stand != "Idle" ? p.plan.stand : k > .6f ? "Idle2" : "Idle";
                }
            }
            p.Arm(Acts.Arm(clip, hold));
            p.Play(clip);
            if (!p.busy) p.pace = p.Ease;
        }

        // blow for blow with whoever is nearest, or at the butts and at drill, on their own
        void Spar(One o, Acts.Act act, bool fight)
        {
            if (now < o.strikeAt || o.person.busy) return;
            float gap = act != null ? 2.2f : 1.1f;
            bool first = o.strikeAt == 0;
            o.strikeAt = now + gap + Random.value * 1.6f;
            if (first) return;
            float took = Acts.Strike(o.person);
            o.strikeAt += took;
            if (!fight) return;
            One foe = null;
            float best = 4;
            foreach (var q in near) if (q != o && q.person != null && q.actor.look?.fight == true) { float d = Vector3.Distance(q.pos, o.pos); if (d < best) { best = d; foe = q; } }
            if (foe == null) return;
            Turn(o, foe, false);
            bool hit = Random.value < .4f;
            soon.Add((now + Acts.Reach(o.person), () => { if (foe.person != null && !foe.person.busy) Acts.Struck(foe.person, hit); }));
        }

        void Step(One o, float dt, Vector3 me)
        {
            if (o.wait > 0) o.wait -= dt;
            o.moving = o.path.Count > 0 && o.wait <= 0;
            float want = o.dir;
            if (o.moving)
            {
                var to = o.path[0] - o.pos;
                to.y = 0;
                float d = to.magnitude, go = o.speed * dt;
                if (d < o.nearest - .02f) { o.nearest = d; o.held = 0; } else o.held += dt;
                // a corner is rounded, not marched to the middle of
                if (d < Mathf.Max(o.path.Count > 1 ? .5f : .2f, go)) { o.path.RemoveAt(0); o.nearest = 99; o.held = 0; }
                else
                {
                    var dir = to / d;
                    // round people, stalls and trees rather than through them
                    // (shut in by a crowd they push past, and don't tread on the spot)
                    // (and the last step up to a stand is up to it, not round it)
                    bool push = o.held > .5f || o.actor.at != null && o.path.Count == 1 && d < 2;
                    if (o.held > 1.5f) { o.held = 0; o.nearest = d; }
                    int sx = Mathf.FloorToInt(o.pos.x), sz = Mathf.FloorToInt(o.pos.z);
                    if (!push) for (int sq = 0; sq < 9; sq++) for (var q = squares[Square(sx + sq % 3 - 1, sz + sq / 3 - 1)]; q != null; q = q.next)
                    {
                        if (q == o) continue;
                        var e = o.pos - q.pos;
                        e.y = 0;
                        float m = e.magnitude;
                        if (m < .9f && m > .01f) dir += e / m * (.9f - m) * 1.6f + new Vector3(e.z, 0, -e.x) / m * .25f;
                    }
                    if (!push) foreach (var q in layout.Near(o.pos.x, o.pos.z))
                    {
                        float ex = o.pos.x - q[0], ez = o.pos.z - q[1], m2 = ex * ex + ez * ez, r = q[2] + .5f;
                        if (m2 > r * r || m2 < 1e-4f) continue;
                        float m = Mathf.Sqrt(m2), k = (r - m) * 2.2f;
                        dir += new Vector3(ex / m + ez / m * .6f, 0, ez / m - ex / m * .6f) * k;
                    }
                    if (!push) foreach (var q in stands.Near(o.pos.x, o.pos.z))
                    {
                        float ex = o.pos.x - q.mid.x, ez = o.pos.z - q.mid.z, m2 = ex * ex + ez * ez, r = q.round + .4f;
                        if (m2 > r * r || m2 < 1e-4f) continue;
                        float m = Mathf.Sqrt(m2), k = (r - m) * 2.2f;
                        dir += new Vector3(ex / m + ez / m * .6f, 0, ez / m - ex / m * .6f) * k;
                    }
                    dir.Normalize();
                    var p = o.pos + dir * go;
                    if (land.Built(land.TileX(p.x), land.TileY(p.z)) && !land.Built(land.TileX(o.pos.x), land.TileY(o.pos.z))) p = o.pos + to / d * go;
                    o.pos = p;
                    want = Mathf.Atan2(dir.x, dir.z) * Mathf.Rad2Deg;
                }
            }
            else if (o.opened || o.until > 0 && o.path.Count == 0) { }
            else if (o.busy > 0) { var q = o.with != null ? o.with.pos : me; want = Mathf.Atan2(q.x - o.pos.x, q.z - o.pos.z) * Mathf.Rad2Deg; }
            else if (!string.IsNullOrEmpty(o.actor.facing)) want = o.actor.facing == "n" ? 0 : o.actor.facing == "e" ? 90 : o.actor.facing == "s" ? 180 : 270;
            // the last hand's breadth, so that the hands are over the work
            if (o.actor.at != null && o.path.Count == 0 && o.until <= 0 && stands.Find(o.actor.at) is Stands.One mine) o.pos = Vector3.MoveTowards(o.pos, mine.at, dt * .8f);
            o.pos.y = land.Height(o.pos.x, o.pos.z);
            o.dir = Mathf.LerpAngle(o.dir, want, Mathf.Min(1, dt * 7));
        }

        /// <summary>Two people are talking, or (b null) one is talking to the player.</summary>
        public void Talk(string a, string b, float secs, bool hot = false, bool bow = false)
        {
            all.TryGetValue(a ?? "", out var p); all.TryGetValue(b ?? "", out var q);
            if (p != null) { p.busy = secs; p.with = q; }
            if (q != null) { q.busy = secs; q.with = p; q.hot = hot; }
            if (p != null) p.hot = hot;
            // the lower of the two bows, once
            if (bow && p?.person != null && now - p.bowed > 30) { p.bowed = now; p.person.Do("Bow"); }
        }

        /// <summary>Who is nearest a point on the screen, for a click or a name.</summary>
        public One At(Camera cam, Vector2 screen, float reach = 70)
        {
            One best = null;
            foreach (var o in near)
            {
                var v = cam.WorldToScreenPoint(o.pos + Vector3.up * 1.1f);
                if (v.z <= 0) continue;
                float d = Vector2.Distance(screen, v) + v.z * 1.2f;
                if (d < reach) { reach = d; best = o; }
            }
            return best;
        }
    }
}
