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
            public Transform Root => person != null ? person.root : beast?.root;
            public float Tall => person != null ? 1.8f * person.plan.tall : 1.4f;
        }

        readonly Mirror mirror;
        readonly Land land;
        readonly Layout layout;
        readonly Transform root;
        readonly Cast cast = new Cast();
        readonly Stable stable = new Stable();
        public readonly Dictionary<string, One> all = new Dictionary<string, One>();
        readonly List<One> near = new List<One>();
        public Cast Cast => cast;
        public Stable Stable => stable;
        /// <summary>The most people drawn whole at once; the rest are the light shape.</summary>
        public int closeUps = 8;
        int turn;
        /// <summary>Seconds this has been going.</summary>
        float now;

        public Folk(Mirror m, Land l, Layout y, Transform root) { mirror = m; land = l; layout = y; this.root = root; }

        Vector3 Dry(Vector3 p) { if (land.Aside(ref p.x, ref p.z)) p.y = land.Height(p.x, p.z); return p; }

        Vector3 Spot(One o, double x, double y) { var p = new Vector3(land.X(x), 0, land.Z(y)) + o.beside; p.y = land.Height(p.x, p.z); return p; }

        public void Changed(Actor a, ActorChange how)
        {
            if (a.id == "player") return;
            if (!all.TryGetValue(a.id, out var o))
            {
                int k = Cast.Number(a.id);
                // the server keeps to whole tiles; people stand a little to one side of the middle
                all[a.id] = o = new One { seed = Land.Hash(k, 20), beside = new Vector3((Land.Hash(k, 30) - .5f) * .8f, 0, (Land.Hash(k, 31) - .5f) * .8f), dir = Land.Hash(k, 40) * 360 };
                o.actor = a;
                o.pos = Spot(o, a.x, a.y);
                return;
            }
            bool other = o.actor.look?.sprite != a.look?.sprite || o.actor.look?.species != a.look?.species;
            o.actor = a;
            if (other) Drop(o);
            var end = Spot(o, a.x, a.y);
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
            o.speed = errand ? Mathf.Clamp(far / room, .75f, far > 14 ? 2.7f : 1.75f) * (.88f + o.seed * .14f) : .8f + o.seed * .4f;
        }

        public void Gone(string id) { if (all.TryGetValue(id, out var o)) { Drop(o); all.Remove(id); } }
        public void Clear() { foreach (var o in all.Values) Drop(o); all.Clear(); }
        static void Drop(One o)
        {
            o.person?.Destroy(); o.beast?.Destroy(); o.person = null; o.beast = null;
            if (o.herd != null) foreach (var c in o.herd) c.Destroy();
            o.herd = null;
        }

        static void Show(One o, bool on)
        {
            o.Root.gameObject.SetActive(on);
            if (o.herd != null) foreach (var c in o.herd) c.root.gameObject.SetActive(on);
        }

        bool Hidden(One o)
        {
            var a = o.actor;
            if (a.kind == ActorKind.Plant || (a.look?.sprite ?? "").StartsWith("fx/")) return true;
            var room = mirror.map?.room;
            return land.Built(land.TileX(o.pos.x), land.TileY(o.pos.z)) && !(room != null && room.Holds(a.x, a.y));
        }

        void Make(One o)
        {
            var a = o.actor;
            var l = a.look ?? new ActorLook();
            bool animal = ArtIds.IsCreature(l.sprite) || a.kind == ActorKind.Creature && !ArtIds.IsPeople(l.sprite);
            if (animal && l.form?.body == "person") animal = false;
            if (animal)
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
                    // round and out by the golden angle, the same for the same herd
                    float turn = (i + 1) * 2.4f + o.seed * 6.28f, far = (.6f + kind.len * .9f * size) * Mathf.Sqrt(i + 1) * (.85f + Land.Hash(i, 50) * .3f);
                    o.herd[i] = new Creature(kind, root, a.label ?? a.id, size * (.88f + Land.Hash(i, 51) * .2f));
                    o.apart[i] = new Vector3(Mathf.Cos(turn), 0, Mathf.Sin(turn)) * far;
                }
            }
            else
            {
                var plan = cast.For(a.id, l.species, l.sex, l.age, l.job);
                o.person = new Person(plan, root, a.label ?? a.id, plan.name.StartsWith("guard") ? (Vector4?)null : Cast.Cloth(l.tint, a.id), .96f + o.seed * .08f);
            }
        }

        public void Tick(float dt, Camera cam, Vector3 me)
        {
            turn++;
            now += dt;
            near.Clear();
            int made = 0;
            var eye = cam.transform.position;
            foreach (var o in all.Values)
            {
                Step(o, dt, me);
                float d = Vector3.Distance(o.pos, eye);
                bool on = d < 90 && !Hidden(o);
                if (on && o.Root == null) { if (made >= 2) on = false; else { Make(o); made++; } }
                var r = o.Root;
                if (r == null) continue;
                if (!on) { if (r.gameObject.activeSelf) Show(o, false); if (d > 160) Drop(o); continue; }
                if (!r.gameObject.activeSelf) Show(o, true);
                r.localPosition = Dry(o.pos);
                r.localRotation = Quaternion.Euler(0, o.dir, 0);
                if (o.herd != null)
                    for (int i = 0; i < o.herd.Length; i++)
                    {
                        var p = o.pos + o.apart[i];
                        p.y = land.Height(p.x, p.z);
                        o.herd[i].root.localPosition = p;
                        // on the move they all go one way; at rest each looks its own
                        float own = (Land.Hash(i, 52) - .5f) * 200, to = o.dir + (o.moving ? own * .08f : own);
                        o.herd[i].root.localRotation = Quaternion.Slerp(o.herd[i].root.localRotation, Quaternion.Euler(0, to, 0), Mathf.Min(1, dt * 3));
                    }
                near.Add(o);
            }
            near.Sort((p, q) => (p.pos - eye).sqrMagnitude.CompareTo((q.pos - eye).sqrMagnitude));
            for (int i = 0; i < near.Count; i++)
            {
                var o = near[i];
                float d = Vector3.Distance(o.pos, eye);
                if (o.beast != null)
                {
                    o.beast.walking = o.moving;
                    o.beast.Tick(dt);
                    o.beast.Far(d > 40);
                    if (o.herd != null) foreach (var c in o.herd) { c.walking = o.moving; c.Tick(dt); c.Far(d > 40); }
                    continue;
                }
                var p = o.person;
                p.Detail(d < 7 && i < closeUps ? 0 : d < 28 ? 1 : 2);
                bool work = !o.moving && Works(o.actor.look?.job) && o.seed > .35f;
                p.talking = o.busy > 0;
                o.busy -= dt;
                if (!o.moving && !work && o.busy <= 0 && o.seed > .4f && (turn + i) % 40 == 0)
                    foreach (var q in near)
                        if (q != o && q.person != null && !q.moving && Vector3.Distance(q.pos, o.pos) < 1.9f) { o.with = q; o.busy = 3 + o.seed * 4; break; }
                p.Play(o.moving ? "Walk" : work ? "Work" : p.talking ? "Talk" : "Idle");
                p.pace = o.moving ? o.speed * (p.plan.age == "child" ? 1.55f : 1) / 1.32f : 1;
                // far people move their bones less often
                int every = d < 22 ? 1 : d < 45 ? 2 : 4;
                if ((turn + i) % every == 0) p.Tick(dt * every);
                if (d < 20) p.Face(dt);
            }
        }

        static bool Works(string job) => job != null && (job.Contains("carpenter") || job.Contains("labour") || job.Contains("smith") || job.Contains("wash"));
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
                    bool push = o.held > .5f;
                    if (o.held > 1.5f) { o.held = 0; o.nearest = d; }
                    if (!push) foreach (var q in near)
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
                    dir.Normalize();
                    var p = o.pos + dir * go;
                    if (land.Built(land.TileX(p.x), land.TileY(p.z)) && !land.Built(land.TileX(o.pos.x), land.TileY(o.pos.z))) p = o.pos + to / d * go;
                    o.pos = p;
                    want = Mathf.Atan2(dir.x, dir.z) * Mathf.Rad2Deg;
                }
            }
            else if (o.busy > 0) { var q = o.with != null ? o.with.pos : me; want = Mathf.Atan2(q.x - o.pos.x, q.z - o.pos.z) * Mathf.Rad2Deg; }
            o.pos.y = land.Height(o.pos.x, o.pos.z);
            o.dir = Mathf.LerpAngle(o.dir, want, Mathf.Min(1, dt * 7));
        }

        /// <summary>Two people are talking, or (b null) one is talking to the player.</summary>
        public void Talk(string a, string b, float secs)
        {
            all.TryGetValue(a ?? "", out var p); all.TryGetValue(b ?? "", out var q);
            if (p != null) { p.busy = secs; p.with = q; }
            if (q != null) { q.busy = secs; q.with = p; }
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
