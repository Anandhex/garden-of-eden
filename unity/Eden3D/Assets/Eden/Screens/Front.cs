// What is always on the screen: where and when it is, the small map, how the player is, what just happened, and what the game suggests.
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;
using GardenOfEden.Net;
using GardenOfEden.World;
using UnityEngine;
using UnityEngine.UIElements;

namespace GardenOfEden.Screens
{
    public class Front : VisualElement
    {
        /// <summary>The menu's pages with a button and a key of their own.</summary>
        static readonly string[,] Pages = { { "inv", "pack", "Pack", "I" }, { "skills", "person", "Character", "C" }, { "quests", "scroll", "Quests", "Q" }, { "journal", "book", "Journal", "J" }, { "map", "map", "Map", "M" }, { null, "house", "Everything else", "Tab" } };
        const int FeedLines = 5;
        const float FeedStays = 14, FeedFades = 4;

        readonly Hud hud;
        readonly Label place, clock, today, note, speed, name, fightText;
        readonly VisualElement health, vitals, feed, road, prompt, fight, fightBar, packButton;
        readonly ChartMap map;
        readonly List<KeyValuePair<Label, float>> said = new List<KeyValuePair<Label, float>>();
        int lastLine = -1;
        string prompted;
        Dictionary<string, int> had;
        float frames, since, slow, now;

        public Front(Hud hud)
        {
            this.hud = hud;
            Make.With(this, "front");
            pickingMode = PickingMode.Ignore;

            place = Make.Text("", "place");
            clock = Make.Text("", "clock");
            today = Make.Text("", "today");
            note = Make.Text("", "note");
            speed = Make.Text("", "note");
            Hud.Show(speed, false);
            Add(Make.Air("corner top-left", place, Make.Air("line-up", clock, today), note, speed));

            var side = Make.Air("corner top-right");
            var frame = Make.Box("small-map", map = new ChartMap(hud, true), Make.Text("N", "north"));
            frame.RegisterCallback<ClickEvent>(_ => hud.book.Open("map"));
            hud.Hint(frame, "Your map (M)");
            side.Add(frame);
            var buttons = Make.Air("menu-buttons");
            for (int i = 0; i < Pages.GetLength(0); i++)
            {
                string to = Pages[i, 0], key = Pages[i, 3];
                var b = Make.Press("", "round", () => hud.book.Toggle(to));
                b.Add(new Icon(Pages[i, 1], null, "in-button"));
                b.Add(Make.Text(key, "key-cap"));
                hud.Hint(b, Pages[i, 2] + " (" + key + ")");
                buttons.Add(b);
                if (to == "inv") packButton = b;
            }
            side.Add(buttons);
            Add(side);

            feed = Make.Air("feed");
            health = Make.Air("health");
            vitals = Make.Air("needs");
            Add(Make.Air("corner bottom-left", feed, health, vitals));

            prompt = Make.Air("prompt");
            fightText = Make.Text("", "fight-text");
            fightBar = Make.Bar(1, "fight-bar");
            fight = Make.Air("fight", fightText, fightBar, Make.Air("line-up middle",
                Make.Press("Fight  (F)", "danger", () => hud.client.Send(Intents.Fight())), Make.Press("Run  (R)", "", () => hud.client.Send(Intents.Flee()))));
            Hud.Show(fight, false);
            road = Make.Air("road");
            Add(Make.Air("bottom-middle", fight, prompt, road));

            name = Make.Text("", "name-tag");
            Add(name);
        }

        public void Speed() => Hud.Show(speed, speed.style.display == DisplayStyle.None);

        // ---- when the server says something new ----

        public void Fresh(UiModel ui, Func<string, bool> has)
        {
            if (has(UiKeys.Header) && ui.header != null)
            {
                place.text = ui.header.place;
                clock.text = ui.header.clock;
                today.text = ui.header.today;
            }
            if (has(UiKeys.Header) || has(UiKeys.Roadbar)) Body(ui);
            if (has(UiKeys.Roadbar)) Road(ui.roadbar);
            if (has(UiKeys.Feed)) Feed(ui.feed);
            if (has(UiKeys.Chart)) map.Set(ui.chart);
            if (has(UiKeys.Sheet)) Came(ui.sheet);
        }

        // "HP 31/40": a bar and its numbers
        static VisualElement Points(string text, string classes)
        {
            var m = Regex.Match(text ?? "", @"(\d+)\s*/\s*(\d+)");
            double part = m.Success && m.Groups[2].Value != "0" ? double.Parse(m.Groups[1].Value) / double.Parse(m.Groups[2].Value) : 0;
            return Make.Air("points", Make.Bar(part, classes + (part < .3 ? " low" : "")), Make.Text(text, "points-text"));
        }

        void Body(UiModel ui)
        {
            health.Clear();
            if (ui.header != null)
            {
                health.Add(Points(ui.header.hp, "hp"));
                health.Add(Points(ui.header.mp, "mp"));
            }
            vitals.Clear();
            if (ui.roadbar != null && ui.roadbar.shown)
                foreach (var i in ui.roadbar.items)
                    if (i.need != null) vitals.Add(Make.Air("need" + (i.need < 25 ? " low" : ""), Make.Text(i.text, "need-text"), Make.Bar(i.need.Value / 100, "thin")));
            if (ui.header != null && !string.IsNullOrEmpty(ui.header.coin)) vitals.Add(Make.Air("purse", new Icon("coin", null, "icon-small brass"), Make.Text(ui.header.coin, "need-text")));
        }

        void Road(RoadbarPanel r)
        {
            road.Clear();
            if (r == null || !r.shown) return;
            var words = Make.Air("road-words");
            foreach (var i in r.items) if (i.need == null) words.Add(Make.Text(i.text, "road-text" + (i.dim == true ? " dim" : "")));
            if (words.childCount > 0) road.Add(words);
            if (r.actions.Count == 0) return;
            var acts = Make.Air("line-up middle wrap");
            foreach (var a in r.actions) acts.Add(Make.Act(hud, a));
            road.Add(acts);
        }

        void Feed(FeedPanel f)
        {
            if (f == null) return;
            // a new game counts its lines from the start again
            if (f.lines.Count > 0 && f.lines[f.lines.Count - 1].id < lastLine) lastLine = -1;
            for (int i = Mathf.Max(0, f.lines.Count - FeedLines); i < f.lines.Count; i++)
            {
                var l = f.lines[i];
                if (l.id <= lastLine) continue;
                lastLine = l.id;
                var e = Make.Text(l.text, "feed-line " + l.kind);
                feed.Add(e);
                said.Add(new KeyValuePair<Label, float>(e, now));
            }
            while (said.Count > FeedLines) { said[0].Key.RemoveFromHierarchy(); said.RemoveAt(0); }
        }

        // something came into the pack since it was last looked at: its button glows until it is opened
        void Came(SheetPanel sheet)
        {
            var tab = sheet?.tabs.Find(t => t.id == "inv");
            if (tab == null) return;
            var has = new Dictionary<string, int>();
            foreach (var s in tab.sections) foreach (var r in s.rows)
                if (r.item != null && r.item.slot == null && r.item.kind != "coin") { has.TryGetValue(r.item.name, out int n); has[r.item.name] = n + (r.item.qty ?? 1); }
            if (had != null && !hud.book.open)
                foreach (var h in has) { had.TryGetValue(h.Key, out int n); if (h.Value > n) packButton.AddToClassList("fresh"); }
            had = has;
        }

        // ---- every frame ----

        public void Tick(float dt)
        {
            now += dt;
            var eden = hud.eden;
            var m = eden.mirror;
            if (hud.book.open && hud.book.tab == "inv") packButton.RemoveFromClassList("fresh");

            frames++;
            since += dt;
            slow = Mathf.Max(slow, dt);
            if (since > .5f)
            {
                speed.text = Mathf.RoundToInt(frames / since) + " frames a second, slowest " + (slow * 1000).ToString("0") + " ms";
                frames = since = slow = 0;
            }

            var ui = m.ui;
            if (ui?.header == null)
            {
                place.text = m.map?.name ?? "";
                clock.text = Mathf.FloorToInt(eden.hour).ToString("00") + ":" + Mathf.FloorToInt(eden.hour * 60 % 60).ToString("00");
            }
            string state = eden.offline ? "No game server: this is a recorded minute. R looks for the game again." : hud.client.IsOpen || ui?.header != null ? ui?.header?.model?.banner ?? "" : "Looking for the game server.";
            if (note.text != state) note.text = state;

            for (int i = 0; i < said.Count; i++) said[i].Key.style.opacity = Mathf.Clamp01((said[i].Value + FeedStays + FeedFades - now) / FeedFades);

            // what is close enough to do something with
            var p = m.prompt;
            bool asks = p != null && !string.IsNullOrEmpty(p.text) && m.ui?.chat?.open != true;
            Hud.Show(prompt, asks);
            if (asks && prompted != p.text)
            {
                // "F: fight · R: run": each key on a cap of its own
                prompted = p.text;
                prompt.Clear();
                foreach (var part in p.text.Split('·'))
                {
                    var k = Regex.Match(part.Trim(), @"^([A-Z]): (.*)$");
                    string t = k.Success ? k.Groups[2].Value : part.Trim();
                    if (k.Success) prompt.Add(Make.Air("prompt-key", Make.Text(k.Groups[1].Value, "")));
                    if (t != "") prompt.Add(Make.Text(char.ToUpperInvariant(t[0]) + t.Substring(1), "prompt-text"));
                }
            }
            if (asks) prompt.EnableInClassList("danger", p.tone == "danger" || p.tone == "fight");

            // the clock of a fight: what happens when it runs out is the server's
            bool fights = m.fight != null;
            Hud.Show(fight, fights);
            if (fights)
            {
                double left = m.FightSecondsLeft;
                fightText.text = "The next blow in " + Math.Ceiling(left) + (Math.Ceiling(left) == 1 ? " second" : " seconds");
                fightBar[0].style.width = Length.Percent((float)(m.fight.tick > 0 ? Math.Min(1, left / m.fight.tick) : 0) * 100);
            }

            var who = eden.pointed;
            Vector2 at = Vector2.zero;
            bool named = who != null && who.Root != null && !string.IsNullOrEmpty(who.actor.label) && hud.At(who.pos + Vector3.up * (who.Tall + .25f), out at);
            Hud.Show(name, named);
            if (named) { name.text = who.actor.label; name.style.left = at.x; name.style.top = at.y; }

            Hud.Show(map.parent, map.known);
            map.Tick();
        }
    }
}
