// What stands over everything until it is answered: the server's dialogs (forging, enchanting, wares, a choice on the road) and its questions.
using System.Collections.Generic;
using GardenOfEden.Net;
using GardenOfEden.World;
using Newtonsoft.Json;
using UnityEngine;
using UnityEngine.UIElements;

namespace GardenOfEden.Screens
{
    public class Ask : VisualElement
    {
        // the picture at the head of a dialog
        static readonly Dictionary<string, string> Heads = new Dictionary<string, string> { ["craft"] = "anvil", ["enchant"] = "star", ["wares"] = "sack", ["repair"] = "hammer", ["give"] = "sack", ["steal"] = "sack", ["train"] = "book", ["ability"] = "star", ["order"] = "scroll", ["favour"] = "person", ["situation"] = "bell" };

        readonly Hud hud;
        ModalPanel modal;
        PromptMsg prompt;
        string shown;
        ScrollView body;

        public bool open => modal != null || prompt != null;

        public Ask(Hud hud)
        {
            this.hud = hud;
            Make.With(this, "over");
            Hud.Show(this, false);
        }

        public void Fresh(ModalPanel m)
        {
            string json = JsonConvert.SerializeObject(m);
            bool same = m != null && modal != null && m.kind == modal.kind;
            modal = m;
            if (json != shown || prompt != null) Draw(same ? body?.scrollOffset.y ?? 0 : 0);
            shown = json;
        }

        public void Question(PromptMsg p)
        {
            prompt = p;
            Draw(0);
        }

        /// <summary>Esc: close what can be closed.</summary>
        public void Back()
        {
            if (prompt != null)
            {
                // only a plain "no" can be given without choosing
                var no = prompt.options.Find(o => o.id == "no" || o.id == "cancel");
                if (no != null) Answer(no.id);
            }
            else if (modal != null && modal.kind != "situation") hud.client.Send(Intents.Panel(null));
        }

        void Answer(string option)
        {
            hud.client.Send(Intents.Answer(prompt.id, option));
            hud.eden.asked = null;
        }

        void Draw(float scrolled)
        {
            Clear();
            Hud.Show(this, open);
            if (!open) return;
            // a question comes over a dialog
            string kind = prompt != null ? "question" : modal.kind;
            var card = Make.Box("dialog panel " + kind);
            var close = Make.Press("×", "close", Back);
            Hud.Show(close, prompt == null && kind != "situation");
            card.Add(Make.Box("panel-top", new Icon(Heads.TryGetValue(kind ?? "", out var h) ? h : "scroll", null, "icon-head"), Make.Text(prompt != null ? prompt.title : modal.title, "title grow"), close));
            string words = prompt != null ? prompt.body : modal.body;
            body = Make.Scroll("dialog-body");
            card.Add(body);
            if (!string.IsNullOrEmpty(words)) body.Add(Make.Text(words, "dialog-words"));
            var choices = Make.Box("choices");
            if (prompt != null)
                foreach (var o in prompt.options) { string id = o.id; choices.Add(Make.Press(o.label, id == "no" || id == "cancel" ? "" : "yes", () => Answer(id))); }
            else
            {
                foreach (var s in modal.sections) body.Add(Make.Section(hud, s));
                foreach (var a in modal.actions) choices.Add(Make.Act(hud, a));
            }
            if (choices.childCount > 0) card.Add(choices);
            Add(card);
            if (scrolled > 0) { var b = body; b.schedule.Execute(() => b.scrollOffset = new Vector2(0, scrolled)).StartingIn(20); }
        }
    }
}
