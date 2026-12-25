// A conversation: who it is with, what was said (their words come in as they speak), what they offer, and a line to answer with.
using System.Collections.Generic;
using GardenOfEden.Net;
using GardenOfEden.World;
using Newtonsoft.Json;
using UnityEngine.UIElements;

namespace GardenOfEden.Screens
{
    public class Talk : VisualElement
    {
        readonly Hud hud;
        readonly Label name, role;
        readonly VisualElement stats, offers, quick, modes, tools, more;
        readonly ScrollView log;
        readonly TextField line;
        string mode = "say", shown, npc;
        bool wide;
        Label waiting, speaking;
        string speaker;

        public bool open { get; private set; }

        public Talk(Hud hud)
        {
            this.hud = hud;
            Make.With(this, "talk panel");
            Hud.Show(this, false);
            name = Make.Text("", "title");
            role = Make.Text("", "talk-role");
            Add(Make.Box("panel-top", Make.Air("grow", name, role), Make.Press("×", "close", () => hud.client.Send(Intents.Close()))));
            Add(stats = Make.Box("chips"));
            Add(log = Make.Scroll("log"));
            Add(offers = Make.Box("offers"));
            Add(quick = Make.Box("quick"));
            Add(modes = Make.Box("modes"));
            line = Make.Line("Say something…", "say", Say);
            Add(Make.Box("say-row", line, Make.Press("Say", "yes", Say)));
            Add(more = Make.Press("", "ghost more", () => { wide = !wide; More(); }));
            Add(tools = Make.Box("tools"));
            More();
        }

        void More()
        {
            Hud.Show(tools, wide);
            ((Button)more).text = wide ? "Less" : "More you can do";
        }

        /// <summary>Put the keys in the box.</summary>
        public void Write() => line.Focus();

        void Say()
        {
            string t = line.value.Trim();
            if (t == "" || hud.ui?.header?.busy == true) return;
            hud.client.Send(Intents.Say(mode, t));
            line.value = "";
            mode = "say";
            Modes(hud.ui?.chat);
            line.Focus();
        }

        void Modes(ChatPanel c)
        {
            modes.Clear();
            if (c == null) return;
            foreach (var m in c.modes)
            {
                string id = m.id;
                modes.Add(Make.Press(m.label, "small mode" + (id == mode ? " on" : ""), () => { mode = id; Modes(c); line.Focus(); }));
                if (id == mode) line.textEdition.placeholder = m.placeholder ?? "";
            }
        }

        void Bottom() => log.schedule.Execute(() => log.verticalScroller.value = log.verticalScroller.highValue).StartingIn(30);

        public void Fresh(UiModel ui)
        {
            var c = ui.chat;
            open = c != null && c.open;
            if (!open) { waiting = speaking = null; shown = null; npc = null; line.Blur(); return; }
            line.SetEnabled(ui.header?.busy != true);
            // rebuilt only when it says something else, so a button is not swapped under the pointer
            string json = JsonConvert.SerializeObject(c);
            if (json == shown) return;
            shown = json;
            if (npc != c.npc) { npc = c.npc; mode = "say"; wide = false; line.value = ""; More(); }
            name.text = c.name;
            role.text = c.role;
            stats.Clear();
            foreach (var s in c.stats) stats.Add(Make.Text(s, "chip"));
            log.Clear();
            foreach (var l in c.log) log.Add(Make.Text(l.text, "said " + l.kind));
            // a reply still coming in stays at the end
            if (speaking != null) log.Add(speaking);
            if (waiting != null) log.Add(waiting);
            if (log.childCount == 0) log.Add(Make.Text("They look at you.", "said note"));
            Bottom();
            offers.Clear();
            foreach (var o in c.offers)
            {
                var acts = Make.Box("acts");
                foreach (var a in o.actions) acts.Add(Make.Act(hud, a, "small"));
                offers.Add(Make.Box("offer", Make.Text(o.text, "offer-text"), acts));
            }
            quick.Clear();
            foreach (var a in c.quick) quick.Add(Make.Act(hud, a, "small quick-line"));
            tools.Clear();
            foreach (var a in c.tools) tools.Add(Make.Act(hud, a, "small"));
            Modes(c);
        }

        /// <summary>Speech as it comes: a pause, a filler, then their words bit by bit.</summary>
        public void Speech(SpeechMsg s)
        {
            if (!open) return;
            if (s.done) { waiting?.RemoveFromHierarchy(); waiting = null; speaking?.RemoveFromClassList("live"); speaking = null; speaker = null; return; }
            if (s.thinking)
            {
                waiting?.RemoveFromHierarchy();
                log.Add(waiting = Make.Text("…", "said npc waiting"));
            }
            if (s.filler != null) log.Insert(waiting != null ? log.IndexOf(waiting) : log.childCount, Make.Text(s.filler, "said npc filler"));
            if (s.delta != null)
            {
                waiting?.RemoveFromHierarchy();
                waiting = null;
                if (speaking == null || speaker != s.npc)
                {
                    speaking?.RemoveFromClassList("live");
                    bool other = s.npc != npc;
                    speaker = s.npc;
                    log.Add(speaking = Make.Text(other && s.name != null ? s.name + ": " : "", "said live npc" + (other ? " other" : "")));
                }
                speaking.text += s.delta;
            }
            Bottom();
        }
    }
}
