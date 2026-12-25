// The menu: one page for each part of the server's sheet, and one of the client's own for passing time. Only the open page is built, and
// only when what it says has changed.
using System.Collections.Generic;
using GardenOfEden.Net;
using GardenOfEden.World;
using Newtonsoft.Json;
using UnityEngine;
using UnityEngine.UIElements;

namespace GardenOfEden.Screens
{
    public class Book : VisualElement
    {
        const string Time = "time";
        static readonly string[] Order = { "inv", "skills", "quests", "journal", "map", "realm", "world", "life", Time };
        static readonly Dictionary<string, string> Pictures = new Dictionary<string, string> { ["inv"] = "pack", ["skills"] = "person", ["quests"] = "scroll", ["journal"] = "book", ["map"] = "map", ["realm"] = "crown", ["world"] = "world", ["life"] = "house", [Time] = "glass" };

        readonly Hud hud;
        readonly VisualElement tabs, page, sheet;
        readonly Label heading, purse;
        readonly PackPage pack;
        readonly ChartMap map;
        readonly RealmMap realm;
        readonly Dictionary<string, float> scrolled = new Dictionary<string, float>();
        ScrollView body;
        string shown;

        public bool open { get; private set; }
        public string tab { get; private set; } = "inv";

        public Book(Hud hud)
        {
            this.hud = hud;
            Make.With(this, "book");
            pickingMode = PickingMode.Ignore;
            Hud.Show(this, false);
            tabs = Make.Box("tabs");
            heading = Make.Text("", "title grow");
            purse = Make.Text("", "purse-text");
            page = Make.Box("page");
            sheet = Make.Box("sheet panel", Make.Box("panel-top", heading, new Icon("coin", null, "icon-small brass"), purse, Make.Press("×", "close", Close)), page);
            Add(tabs);
            Add(sheet);
            pack = new PackPage(hud);
            map = new ChartMap(hud, false);
            realm = new RealmMap(hud);
        }

        public void Toggle(string to)
        {
            if (open && (to == null || to == tab)) Close();
            else Open(to ?? tab);
        }

        public void Open(string to)
        {
            tab = to;
            open = true;
            shown = null;
            Hud.Show(this, true);
            if (to == "map") map.Home();
            Fresh();
        }

        public void Close()
        {
            open = false;
            Hud.Show(this, false);
        }

        public void Tick()
        {
            if (!open) return;
            if (tab == "map") map.Tick();
        }

        public void Fresh()
        {
            var ui = hud.ui;
            if (!open) return;
            if (ui?.sheet == null || ui.header == null)
            {
                heading.text = "Nothing here yet";
                page.Clear();
                page.Add(Make.Text("The pages of this book come from the game server, and it is not there. Start the game, then press R.", "says"));
                return;
            }
            purse.text = ui.header.coin;
            var s = ui.sheet.tabs.Find(t => t.id == tab);
            string json = tab + JsonConvert.SerializeObject(tab == Time ? (object)new object[] { ui.header.actions, ui.header.time, ui.header.simulate } : tab == "realm" ? new object[] { s, ui.realm } : s);
            if (tab == "map") map.Set(ui.chart);
            if (json == shown) return;
            bool same = shown != null;
            shown = json;
            if (body != null && same) scrolled[tab] = body.scrollOffset.y;
            Tabs(ui.sheet);
            heading.text = tab == Time ? "Time and tasks" : s?.label ?? "";
            page.Clear();
            body = null;
            foreach (var t in Order) EnableInClassList("on-" + t, t == tab);
            if (tab == Time) Hours(ui.header);
            else if (s == null) return;
            else if (tab == "inv") { pack.Fresh(s); page.Add(pack); }
            else if (tab == "map" || tab == "realm")
            {
                var m = tab == "map" ? (VisualElement)map : realm;
                if (tab == "realm") realm.Set(ui.realm);
                body = Make.Scroll("beside");
                foreach (var x in s.sections) body.Add(Make.Section(hud, x));
                page.Add(Make.Box("with-map", m, body));
            }
            else
            {
                body = Make.Scroll("");
                body.Add(Make.Columns(hud, s.sections, s.sections.Count > 1 ? 2 : 1));
                page.Add(body);
            }
            if (body == null) return;
            scrolled.TryGetValue(tab, out float was);
            var b = body;
            if (same && was > 0) b.schedule.Execute(() => b.scrollOffset = new Vector2(0, was)).StartingIn(20);
        }

        void Tabs(SheetPanel p)
        {
            tabs.Clear();
            foreach (var id in Order)
            {
                var t = p.tabs.Find(x => x.id == id);
                if (t == null && id != Time) continue;
                string to = id;
                var b = Make.Press("", "tab" + (id == tab ? " on" : ""), () => Open(to));
                b.Add(new Icon(Pictures[id], null, "in-tab"));
                b.Add(Make.Text(id == Time ? "Time" : t.label, "tab-text"));
                tabs.Add(b);
            }
        }

        /// <summary>Things to do anywhere, waiting, and whether time runs by itself.</summary>
        void Hours(HeaderPanel h)
        {
            body = Make.Scroll("");
            page.Add(body);
            VisualElement Card(string title, string words, List<UiAction> acts)
            {
                var c = Make.Box("card", Make.Text(title, "card-title"), Make.Text(words, "says"));
                if (acts != null) c.Add(Buttons(acts));
                return c;
            }
            VisualElement Buttons(List<UiAction> acts)
            {
                var b = Make.Box("buttons");
                foreach (var a in acts) b.Add(Make.Act(hud, a));
                return b;
            }
            var wait = h.actions.FindAll(a => a.id.StartsWith("wait"));
            var last = h.actions.FindAll(a => a.style == "ghost");
            var does = h.actions.FindAll(a => !wait.Contains(a) && !last.Contains(a));
            var left = Make.Box("column", Card("Do something", "What you can turn your hand to where you stand.", does), Card("Wait", "Let the hours go by. You are told what you hear, and danger wakes you.", wait));
            var right = Make.Box("column");
            if (h.time.shown)
            {
                var c = Card("Time", h.time.flows ? "Time flows while you stand about." : "Time waits for you.", null);
                c.Add(Make.Box("buttons", Make.Press(h.time.flows ? "Make time wait" : "Let time flow", "", () => hud.client.Send(Intents.Time(!h.time.flows)))));
                right.Add(c);
            }
            bool runs = h.simulate.speed != "off";
            var sim = Card("Watch the world go by", h.simulate.note ?? "The game plays on by itself, and you watch.", null);
            var speeds = Make.Box("buttons");
            foreach (var x in h.simulate.speeds) { string id = x.id; speeds.Add(Make.Press(x.label, id == h.simulate.speed ? "on" : "", () => hud.client.Send(Intents.Simulate(id)))); }
            if (runs) speeds.Add(Make.Press("Stop", "danger", () => hud.client.Send(Intents.Simulate("off"))));
            sim.Add(speeds);
            right.Add(sim);
            if (last.Count > 0) right.Add(Card("Begin again", "A new life in a new place.", last));
            body.Add(Make.Box("columns", left, right));
        }
    }

    /// <summary>What the player has on, and what they carry. The figure itself stands beside it: the camera comes round to face them.</summary>
    public class PackPage : VisualElement
    {
        static readonly Dictionary<string, string> Slots = new Dictionary<string, string> { ["weapon"] = "In your hand", ["armor"] = "Armour and shield", ["clothes"] = "Clothes" };
        static readonly Dictionary<string, string> Empty = new Dictionary<string, string> { ["weapon"] = "blade", ["armor"] = "leather", ["clothes"] = "linen" };
        static readonly Dictionary<string, string> Kinds = new Dictionary<string, string> { ["weapon"] = "Weapon", ["armor"] = "Armour", ["clothes"] = "Clothes", ["food"] = "Food", ["drink"] = "Drink", ["medicine"] = "Medicine", ["herb"] = "Herb", ["hide"] = "Hide and horn", ["ore"] = "Ore and stone", ["light"] = "Light", ["other"] = "Goods" };

        readonly Hud hud;
        string picked;

        public PackPage(Hud hud)
        {
            this.hud = hud;
            Make.With(this, "pack");
        }

        public void Fresh(SheetTab t)
        {
            Clear();
            var slots = Make.Box("slots");
            var tiles = Make.Scroll("tiles");
            var grid = Make.Box("grid");
            tiles.Add(grid);
            var detail = Make.Box("detail");
            var words = Make.Box("pack-words");
            string title = "";
            var rows = new List<UiRow>();
            foreach (var s in t.sections)
                foreach (var r in s.rows)
                {
                    if (r.item?.slot != null) slots.Add(Slot(r));
                    else if (r.item != null && r.item.kind != "coin") { rows.Add(r); title = s.title; }
                    else if (r.item == null) { if (rows.Count == 0 && slots.childCount > 0 && title == "") slots.Add(Make.Text(r.text, "says slots-note")); else words.Add(Make.Row(hud, r)); }
                }
            if (title == "" && t.sections.Count > 1) title = t.sections[t.sections.Count - 1].title;

            if (rows.Find(r => r.text == picked) == null) picked = rows.Count > 0 ? rows[0].text : null;
            foreach (var r in rows)
            {
                var row = r;
                var b = Make.Press("", "tile " + Make.Tier(r.item.tier) + (r.text == picked ? " on" : ""), () => { picked = row.text; Fresh(t); });
                b.Add(new Icon(r.item.name, r.item.kind, "icon-tile"));
                if (r.item.qty > 1) b.Add(Make.Text(r.item.qty.ToString(), "count"));
                if (!string.IsNullOrEmpty(r.item.tier)) b.Add(Make.Text(r.item.tier, "tier-mark"));
                if (r.item.enchant != null) b.Add(new Icon("star", null, "charm"));
                if (r.item.whole < 1) b.Add(Make.Bar(r.item.whole.Value, "wear" + (r.item.whole < .3 ? " low" : "")));
                hud.Hint(b, r.text);
                grid.Add(b);
                if (r.text == picked) Detail(detail, r);
            }
            Add(slots);
            Add(Make.Box("carried", Make.Text(title, "card-title"), tiles, detail, words));
        }

        VisualElement Slot(UiRow r)
        {
            var i = r.item;
            bool none = string.IsNullOrEmpty(i.name);
            var text = Make.Box("slot-words", Make.Text(Slots.TryGetValue(i.slot, out var n) ? n : i.slot, "slot-name"), Make.Text(none ? r.value : i.name, none ? "slot-item none" : "slot-item"));
            if (!none && i.enchant != null) text.Add(Make.Text(i.enchant, "enchant"));
            if (!none && i.whole != null) text.Add(Whole(i.whole.Value));
            var picture = Make.Box("slot-picture " + (none ? "tier-none empty" : Make.Tier(i.tier)), new Icon(none ? Empty.TryGetValue(i.slot, out var e) ? e : "sack" : i.name, none ? null : i.kind, "icon-tile"));
            if (!none && !string.IsNullOrEmpty(i.tier)) picture.Add(Make.Text(i.tier, "tier-mark"));
            var card = Make.Box("slot", picture, text);
            if (r.actions != null) foreach (var a in r.actions) text.Add(Make.Box("acts", Make.Act(hud, a, "small")));
            return card;
        }

        static VisualElement Whole(double whole) => Make.Air("whole", Make.Bar(whole, "thin" + (whole < .3 ? " low" : "")), Make.Text(whole <= 0 ? "broken" : whole < .3 ? "nearly worn out" : whole < .7 ? "worn" : "sound", "whole-text"));

        void Detail(VisualElement d, UiRow r)
        {
            var i = r.item;
            d.Add(Make.Box("slot-picture big " + Make.Tier(i.tier), new Icon(i.name, i.kind, "icon-big")));
            var w = Make.Box("detail-words", Make.Text(i.name, "detail-name"), Make.Text((Kinds.TryGetValue(i.kind ?? "", out var k) ? k : "Goods") + (string.IsNullOrEmpty(i.tier) ? "" : ", tier " + i.tier) + (i.qty > 1 ? ", " + i.qty + " of them" : ""), "says"));
            if (i.enchant != null) w.Add(Make.Text(i.enchant, "enchant"));
            if (i.whole != null) w.Add(Whole(i.whole.Value));
            d.Add(w);
            if (r.actions == null || r.actions.Count == 0) return;
            var acts = Make.Box("detail-acts");
            string why = null;
            foreach (var a in r.actions) { acts.Add(Make.Act(hud, a)); if (!a.enabled && a.why != null) why = a.why; }
            if (why != null) w.Add(Make.Text(why, "why"));
            d.Add(acts);
        }
    }
}
