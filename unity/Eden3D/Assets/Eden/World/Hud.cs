// The screens over the world: this makes them, tells them what changed, and shares out the keys. What each one shows is in ../Screens:
// Front (always there), Talk (a conversation), Book (the menu: pack, character, quests, journal, maps), Ask (dialogs and questions).
// The game's words and buttons come from the server; nothing here knows a rule.
using System.Collections.Generic;
using GardenOfEden.Net;
using GardenOfEden.Screens;
using UnityEngine;
using UnityEngine.InputSystem;
using UnityEngine.UIElements;

namespace GardenOfEden.World
{
    [RequireComponent(typeof(Eden))]
    public class Hud : MonoBehaviour
    {
        static Hud the;

        public Eden eden { get; private set; }
        public GameClient client => eden.client;
        public UiModel ui => eden.mirror.ui;
        public Book book { get; private set; }

        VisualElement root;
        Front front;
        Talk talk;
        Ask ask;
        Label tip;
        readonly HashSet<string> changed = new HashSet<string>();
        PromptMsg asked;

        void Awake()
        {
            the = this;
            eden = GetComponent<Eden>();
        }

        void Start()
        {
            var doc = gameObject.AddComponent<UIDocument>();
            doc.panelSettings = Panel();
            root = doc.rootVisualElement;
            root.styleSheets.Add(Resources.Load<StyleSheet>("Eden/Screens/screens"));
            Ui.With(root, "eden");
            root.pickingMode = PickingMode.Ignore;
            root.Add(front = new Front(this));
            root.Add(talk = new Talk(this));
            root.Add(book = new Book(this));
            root.Add(ask = new Ask(this));
            root.Add(tip = Ui.Text("", "tip"));
            Show(tip, false);
            eden.mirror.UiChanged += keys => { foreach (var k in keys) changed.Add(k); };
            client.OnSpeech += talk.Speech;
            if (ui != null) foreach (var k in new[] { UiKeys.Header, UiKeys.Feed, UiKeys.Chat, UiKeys.Sheet, UiKeys.Roadbar, UiKeys.Realm, UiKeys.Chart, UiKeys.Modal }) changed.Add(k);
        }

        static PanelSettings Panel()
        {
            var p = Resources.Load<PanelSettings>("Eden/Screens/panel");
            if (p == null) p = ScriptableObject.CreateInstance<PanelSettings>();
            p.themeStyleSheet = Resources.Load<ThemeStyleSheet>("Eden/Screens/eden");
            p.scaleMode = PanelScaleMode.ScaleWithScreenSize;
            p.referenceResolution = new Vector2Int(1600, 900);
            p.screenMatchMode = PanelScreenMatchMode.MatchWidthOrHeight;
            p.match = .5f;
            return p;
        }

        void OnDestroy() { if (the == this) the = null; }

        /// <summary>Whether a point on the screen is over a panel, so a click there does not also move the player.</summary>
        public static bool Over(Vector2 p)
        {
            var panel = the != null ? the.root?.panel : null;
            return panel != null && panel.Pick(RuntimePanelUtils.ScreenToPanel(panel, new Vector2(p.x, Screen.height - p.y))) != null;
        }

        public static void Show(VisualElement e, bool on) => e.style.display = on ? DisplayStyle.Flex : DisplayStyle.None;

        /// <summary>A place in the world as a place on the screens; false when it is behind the camera.</summary>
        public bool At(Vector3 world, out Vector2 at)
        {
            var v = eden.cam.WorldToScreenPoint(world);
            at = root.panel != null ? RuntimePanelUtils.ScreenToPanel(root.panel, new Vector2(v.x, Screen.height - v.y)) : Vector2.zero;
            return v.z > 0;
        }

        /// <summary>Words that show while the pointer is on something.</summary>
        public void Hint(VisualElement e, string words)
        {
            if (string.IsNullOrEmpty(words)) return;
            e.RegisterCallback<PointerEnterEvent>(_ =>
            {
                tip.text = words;
                var b = e.worldBound;
                float w = root.layout.width;
                // above it, or under it near the top; from its left edge, or up to its right edge past the middle
                bool under = b.yMin < 120, left = b.center.x < w / 2;
                tip.style.top = under ? b.yMax + 8 : StyleKeyword.Auto;
                tip.style.bottom = under ? StyleKeyword.Auto : root.layout.height - b.yMin + 8;
                tip.style.left = left ? b.xMin : StyleKeyword.Auto;
                tip.style.right = left ? StyleKeyword.Auto : w - b.xMax;
                Show(tip, true);
            });
            e.RegisterCallback<PointerLeaveEvent>(_ => Show(tip, false));
            e.RegisterCallback<DetachFromPanelEvent>(_ => Show(tip, false));
        }

        // ---- every frame ----

        void Update()
        {
            if (root == null) return;
            if (eden.asked != asked) { asked = eden.asked; ask.Question(asked); }
            if (changed.Count > 0 && ui != null)
            {
                bool Has(string k) => changed.Contains(k);
                front.Fresh(ui, Has);
                if (Has(UiKeys.Chat) || Has(UiKeys.Header)) talk.Fresh(ui);
                if (Has(UiKeys.Modal)) ask.Fresh(ui.modal);
                if (Has(UiKeys.Sheet) || Has(UiKeys.Realm) || Has(UiKeys.Chart) || Has(UiKeys.Header)) book.Fresh();
                changed.Clear();
            }
            Keys();
            front.Tick(Time.unscaledDeltaTime);
            book.Tick();
        }

        // after the world has read its keys, so the key that closes a page does not also move or stop the player
        void LateUpdate()
        {
            if (root == null) return;
            eden.typing = book.open || ask.open || Writing;
            eden.posing = book.open && book.tab == "inv" && !ask.open;
            // a page or a question over the world: what lies under it steps back
            root.EnableInClassList("reading", book.open);
            Show(front, !book.open);
            Show(talk, talk.open && !book.open);
        }

        /// <summary>Whether a box to type in has the keys.</summary>
        bool Writing
        {
            get
            {
                var f = root.panel?.focusController?.focusedElement as VisualElement;
                return f != null && (f is TextField || f.GetFirstAncestorOfType<TextField>() != null);
            }
        }

        void Keys()
        {
            var k = Keyboard.current;
            if (k == null) return;
            if (k.f3Key.wasPressedThisFrame) front.Speed();
            if (k.escapeKey.wasPressedThisFrame)
            {
                if (ask.open) ask.Back();
                else if (book.open) book.Close();
                else if (talk.open && Writing) client.Send(Intents.Close());
                return;
            }
            if (Writing) return;
            if (talk.open && !book.open && !ask.open && (k.enterKey.wasPressedThisFrame || k.numpadEnterKey.wasPressedThisFrame)) { talk.Write(); return; }
            if (ask.open) return;
            if (k.tabKey.wasPressedThisFrame) book.Toggle(null);
            else if (k.iKey.wasPressedThisFrame) book.Toggle("inv");
            else if (k.cKey.wasPressedThisFrame) book.Toggle("skills");
            else if (k.qKey.wasPressedThisFrame) book.Toggle("quests");
            else if (k.jKey.wasPressedThisFrame) book.Toggle("journal");
            else if (k.mKey.wasPressedThisFrame) book.Toggle("map");
            else if (k.nKey.wasPressedThisFrame) book.Toggle("jump");
            else if (k.gKey.wasPressedThisFrame) client.Send(Intents.Panel("craft"));
            else if (k.rKey.wasPressedThisFrame && eden.mirror.fight != null && !eden.offline) client.Send(Intents.Flee());
        }
    }
}
