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
        readonly Label place, clock, today, note, speed, tag, fightText;
        readonly VisualElement health, vitals, side, feed, road, prompt, fight, fightBar, packButton;
        readonly ChartMap map;
        readonly List<KeyValuePair<Label, float>> said = new List<KeyValuePair<Label, float>>();
        int lastLine = -1;
        string prompted;
        Dictionary<string, int> had;
        float frames, since, slow, now;

        public Front(Hud hud)
        {
            this.hud = hud;
            Ui.With(this, "front");
            pickingMode = PickingMode.Ignore;

            place = Ui.Text("", "place");
            clock = Ui.Text("", "clock");
            today = Ui.Text("", "today");
            note = Ui.Text("", "note");
            speed = Ui.Text("", "note");
            Hud.Show(speed, false);
            Add(Ui.Air("corner top-left", place, Ui.Air("line-up", clock, today), note, speed));

            side = Ui.Air("corner top-right");
            var frame = Ui.Box("small-map", map = new ChartMap(hud, true), Ui.Text("N", "north"));
            frame.RegisterCallback<ClickEvent>(_ => hud.book.Open("map"));
            hud.Hint(frame, "Your map (M)");
            side.Add(frame);
            var buttons = Ui.Air("menu-buttons");
            for (int i = 0; i < Pages.GetLength(0); i++)
            {
                string to = Pages[i, 0], key = Pages[i, 3];
                var b = Ui.Press("", "round", () => hud.book.Toggle(to));
                b.Add(new Icon(Pages[i, 1], null, "in-button"));
                b.Add(Ui.Text(key, "key-cap"));
                hud.Hint(b, Pages[i, 2] + " (" + key + ")");
                buttons.Add(b);
                if (to == "inv") packButton = b;
            }
            side.Add(buttons);
            Add(side);

            feed = Ui.Air("feed");
            health = Ui.Air("health");
            vitals = Ui.Air("needs");
            Add(Ui.Air("corner bottom-left", feed, health, vitals));

            prompt = Ui.Air("prompt");
            fightText = Ui.Text("", "fight-text");
            fightBar = Ui.Bar(1, "fight-bar");
            fight = Ui.Air("fight", fightText, fightBar, Ui.Air("line-up middle",
                Ui.Press("Fight  (F)", "danger", () => hud.client.Send(Intents.Fight())), Ui.Press("Run  (R)", "", () => hud.client.Send(Intents.Flee()))));
            Hud.Show(fight, false);
            road = Ui.Air("road");
            Add(Ui.Air("bottom-middle", fight, prompt, road));

            tag = Ui.Text("", "name-tag");
            Add(tag);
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
            return Ui.Air("points", Ui.Bar(part, classes + (part < .3 ? " low" : "")), Ui.Text(text, "points-text"));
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
                    if (i.need != null) vitals.Add(Ui.Air("need" + (i.need < 25 ? " low" : ""), Ui.Text(i.text, "need-text"), Ui.Bar(i.need.Value / 100, "thin")));
            if (ui.header != null && !string.IsNullOrEmpty(ui.header.coin)) vitals.Add(Ui.Air("purse", new Icon("coin", null, "icon-small brass"), Ui.Text(ui.header.coin, "need-text")));
        }

        void Road(RoadbarPanel r)
        {
            road.Clear();
            if (r == null || !r.shown) return;
            var words = Ui.Air("road-words");
            foreach (var i in r.items) if (i.need == null) words.Add(Ui.Text(i.text, "road-text" + (i.dim == true ? " dim" : "")));
            if (words.childCount > 0) road.Add(words);
            if (r.actions.Count == 0) return;
            var acts = Ui.Air("line-up middle wrap");
            foreach (var a in r.actions) acts.Add(Ui.Act(hud, a));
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
                var e = Ui.Text(l.text, "feed-line " + l.kind);
                feed.Add(e);
                // the first lines come before the letters do and are measured too tall: measured again a moment later
                string words = e.text;
                e.schedule.Execute(() => { e.text = ""; e.text = words; }).StartingIn(100);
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
                    if (k.Success) prompt.Add(Ui.Air("prompt-key", Ui.Text(k.Groups[1].Value, "")));
                    if (t != "") prompt.Add(Ui.Text(char.ToUpperInvariant(t[0]) + t.Substring(1), "prompt-text"));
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
            Hud.Show(tag, named);
            if (named) { tag.text = who.actor.label; tag.style.left = at.x; tag.style.top = at.y; }

            // a conversation takes the right of the screen
            Hud.Show(side, ui?.chat?.open != true);
            Hud.Show(map.parent, map.known);
            map.Tick();
        }
    }
}
