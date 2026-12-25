// Small builders the screens share: a label, a button, a server's button, and the rows a panel is made of. Every word and every button
// comes from the server; this only decides how they look. Styles are in Resources/Eden/Screens/screens.uss.
using System;
using System.Collections.Generic;
using GardenOfEden.Net;
using GardenOfEden.World;
using UnityEngine.UIElements;

namespace GardenOfEden.Screens
{
    public static class Ui
    {
        /// <summary>An element with these classes (separated by spaces) and children.</summary>
        public static VisualElement Box(string classes, params VisualElement[] children) => With(new VisualElement(), classes, children);

        /// <summary>The same, but the pointer goes through it to the world.</summary>
        public static VisualElement Air(string classes, params VisualElement[] children)
        {
            var e = Box(classes, children);
            e.pickingMode = PickingMode.Ignore;
            return e;
        }

        public static T With<T>(T e, string classes, params VisualElement[] children) where T : VisualElement
        {
            foreach (var c in classes.Split(' ')) if (c != "") e.AddToClassList(c);
            foreach (var c in children) if (c != null) e.Add(c);
            return e;
        }

        public static Label Text(string text, string classes)
        {
            // what the game says is plain words, never markup
            var l = With(new Label(text ?? "") { enableRichText = false }, classes);
            l.pickingMode = PickingMode.Ignore;
            return l;
        }

        public static Button Press(string text, string classes, Action does)
        {
            var b = new Button { text = text ?? "", enableRichText = false, focusable = false };
            b.RemoveFromClassList(Button.ussClassName);
            With(b, "btn " + classes);
            if (does != null) b.clicked += does;
            return b;
        }

        /// <summary>A server's button. With an input, the words of the box beside it go with it. One that can't be pressed says why on hover.</summary>
        public static VisualElement Act(Hud hud, UiAction a, string classes = "", string text = null)
        {
            string look = classes + (a.style != null ? " " + a.style : "") + (a.enabled ? "" : " off");
            if (a.input == null)
            {
                var b = Press(text ?? a.label, look, () => { if (a.enabled) hud.client.Press(a); });
                hud.Hint(b, a.why);
                return b;
            }
            var box = Line(a.input.placeholder, "small", null);
            void Send() { string v = box.value.Trim(); if (a.enabled && v != "") { hud.client.Press(a, v); box.value = ""; } }
            Enter(box, Send);
            var go = Press(a.label, look, Send);
            hud.Hint(go, a.why);
            return Box("with-input", box, go);
        }

        /// <summary>A box to type in.</summary>
        public static TextField Line(string placeholder, string classes, Action enter)
        {
            var f = With(new TextField { maxLength = 500 }, "line " + classes);
            f.textEdition.placeholder = placeholder ?? "";
            f.textEdition.hidePlaceholderOnFocus = true;
            if (enter != null) Enter(f, enter);
            return f;
        }

        static void Enter(TextField f, Action does) =>
            f.RegisterCallback<KeyDownEvent>(e =>
            {
                if (e.keyCode != UnityEngine.KeyCode.Return && e.keyCode != UnityEngine.KeyCode.KeypadEnter) return;
                does();
                e.StopPropagation();
            }, TrickleDown.TrickleDown);

        public static ScrollView Scroll(string classes)
        {
            var s = With(new ScrollView(ScrollViewMode.Vertical), classes);
            s.horizontalScrollerVisibility = ScrollerVisibility.Hidden;
            s.mouseWheelScrollSize = 60;
            return s;
        }

        /// <summary>A bar, filled so far (0 to 1).</summary>
        public static VisualElement Bar(double part, string classes)
        {
            var i = Air("fill");
            i.style.width = Length.Percent((float)Math.Max(0, Math.Min(1, part)) * 100);
            return Air("bar " + classes, i);
        }

        // ---- rows ----

        public static VisualElement Section(Hud hud, UiSection s)
        {
            var card = Box("card");
            if (!string.IsNullOrEmpty(s.title)) card.Add(Text(s.title, "card-title"));
            foreach (var r in s.rows) card.Add(Row(hud, r));
            return card;
        }

        public static VisualElement Row(Hud hud, UiRow r)
        {
            bool acts = r.actions != null && r.actions.Count > 0;
            if (string.IsNullOrEmpty(r.value) && !acts && r.item == null && r.bar == null) return Text(r.text, "says");
            var words = Box("row-words", Text(Capital(r.text), "row-text"));
            if (!string.IsNullOrEmpty(r.value)) words.Add(Text(r.value, "row-value"));
            // the one thing to do here can't be done: say why without being asked
            if (acts && r.actions.Count == 1 && !r.actions[0].enabled && !string.IsNullOrEmpty(r.actions[0].why)) words.Add(Text(r.actions[0].why, "why wide"));
            if (r.bar != null) words.Add(Bar(r.bar.Value, "thin"));
            var row = Box("row", r.item != null ? new Icon(r.item.like ?? r.item.name, r.item.kind, "icon-row " + Tier(r.item.tier)) : null, words);
            if (acts)
            {
                // one or two short buttons sit at the end of the line; more go under it
                int letters = 0;
                foreach (var a in r.actions) letters += (a.label ?? "").Length + (a.input != null ? 20 : 4);
                bool under = letters > 26;
                var box = Box(under ? "acts under" : "acts");
                foreach (var a in r.actions) box.Add(Act(hud, a, "small"));
                if (under) words.Add(box); else row.Add(box);
            }
            return row;
        }

        /// <summary>Sections side by side in columns, each going where there is most room.</summary>
        public static VisualElement Columns(Hud hud, List<UiSection> sections, int columns)
        {
            var all = Box("columns");
            var tall = new float[columns];
            for (int i = 0; i < columns; i++) all.Add(Box("column"));
            foreach (var s in sections)
            {
                int to = 0;
                for (int i = 1; i < columns; i++) if (tall[i] < tall[to]) to = i;
                all[to].Add(Section(hud, s));
                tall[to] += 3;
                foreach (var r in s.rows) tall[to] += 1.2f + (r.text ?? "").Length / 55 + (r.actions != null ? r.actions.Count * .5f : 0);
            }
            return all;
        }

        public static string Capital(string s) => string.IsNullOrEmpty(s) ? "" : char.ToUpperInvariant(s[0]) + s.Substring(1);

        /// <summary>The class that colours a thing by how good it is.</summary>
        public static string Tier(string tier) => string.IsNullOrEmpty(tier) ? "tier-none" : "tier-" + tier.ToLowerInvariant();
    }
}
