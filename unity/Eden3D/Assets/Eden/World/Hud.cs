// A plain first screen: where you are, who that is, what the game asks, and how fast it runs. Not the game's look yet.
using GardenOfEden.Net;
using UnityEngine;

namespace GardenOfEden.World
{
    [RequireComponent(typeof(Eden))]
    public class Hud : MonoBehaviour
    {
        Eden eden;
        float frames, since, fps, slowest, slow;
        string line = "";
        Vector2 scroll;
        static Rect panel;
        static float scale = 1;

        void Awake() => eden = GetComponent<Eden>();

        /// <summary>Whether a point on the screen is over a panel, so a click there does not also move the player.</summary>
        public static bool Over(Vector2 p) => panel.width > 0 && panel.Contains(new Vector2(p.x / scale, (Screen.height - p.y) / scale));

        void Update()
        {
            frames++;
            since += Time.unscaledDeltaTime;
            slow = Mathf.Max(slow, Time.unscaledDeltaTime);
            if (since < .5f) return;
            fps = frames / since; slowest = slow * 1000;
            frames = since = slow = 0;
        }

        void OnGUI()
        {
            scale = Mathf.Max(1, Screen.height / 900f);
            GUI.matrix = Matrix4x4.Scale(Vector3.one * scale);
            float W = Screen.width / scale, H = Screen.height / scale;
            var m = eden.client.Mirror;
            var small = new GUIStyle(GUI.skin.label) { fontSize = 14, wordWrap = true };
            var mid = new GUIStyle(small) { alignment = TextAnchor.MiddleCenter, fontSize = 16, fontStyle = FontStyle.Bold };
            panel = Rect.zero;

            string place = m.ui?.header?.place ?? m.map?.name ?? "";
            string clock = m.ui?.header?.clock ?? Mathf.FloorToInt(eden.hour).ToString("00") + ":" + Mathf.FloorToInt(eden.hour * 60 % 60).ToString("00");
            GUI.Box(new Rect(10, 10, 330, 76), "");
            GUI.Label(new Rect(20, 14, 310, 22), place + "   " + clock, new GUIStyle(small) { fontStyle = FontStyle.Bold });
            GUI.Label(new Rect(20, 36, 310, 22), eden.offline ? "No game server: a recorded minute (R to look again)" : "Game server: " + eden.client.Status, small);
            GUI.Label(new Rect(20, 58, 310, 22), Mathf.RoundToInt(fps) + " frames a second, slowest " + slowest.ToString("0") + " ms", small);
            GUI.Label(new Rect(10, H - 28, W - 20, 22), "WASD walk, Shift run, drag to look, wheel to move closer, [ and ] change the hour" + (eden.offline ? "" : ", E talk, Esc stop, click to go or meet"), small);

            var p = eden.pointed;
            if (p != null && p.Root != null)
            {
                var v = eden.cam.WorldToScreenPoint(p.pos + Vector3.up * (p.Tall + .25f));
                if (v.z > 0) Shaded(new Rect(v.x / scale - 160, H - v.y / scale - 14, 320, 26), p.actor.label ?? "", mid);
            }
            if (m.prompt != null && !string.IsNullOrEmpty(m.prompt.text)) Shaded(new Rect(W / 2 - 250, H - 90, 500, 28), m.prompt.text, mid);

            if (eden.asked != null) Ask(W, H, small);
            else if (m.ui?.chat != null && m.ui.chat.open) Chat(m.ui.chat, W, H, small);
            else { eden.typing = false; Feed(m, H, small); }
        }

        static void Shaded(Rect r, string text, GUIStyle s)
        {
            var was = GUI.color;
            GUI.color = new Color(0, 0, 0, .75f);
            GUI.Label(new Rect(r.x + 1, r.y + 1, r.width, r.height), text, s);
            GUI.color = was;
            GUI.Label(r, text, s);
        }

        void Feed(Mirror m, float H, GUIStyle s)
        {
            var l = m.ui?.feed?.lines;
            if (l == null || l.Count == 0) return;
            string t = "";
            for (int i = Mathf.Max(0, l.Count - 4); i < l.Count; i++) t += (t == "" ? "" : "\n") + l[i].text;
            float h = Mathf.Min(150, s.CalcHeight(new GUIContent(t), 420));
            GUI.Box(new Rect(10, H - 44 - h, 440, h + 10), "");
            GUI.Label(new Rect(20, H - 40 - h, 420, h), t, s);
        }

        void Ask(float W, float H, GUIStyle s)
        {
            var q = eden.asked;
            panel = new Rect(W / 2 - 240, H / 2 - 120, 480, 90 + q.options.Count * 34 + s.CalcHeight(new GUIContent(q.body ?? ""), 440));
            GUI.Box(panel, q.title ?? "");
            GUILayout.BeginArea(new Rect(panel.x + 20, panel.y + 30, panel.width - 40, panel.height - 40));
            GUILayout.Label(q.body ?? "", s);
            foreach (var o in q.options)
                if (GUILayout.Button(o.label, GUILayout.Height(30))) { eden.client.Send(Intents.Answer(q.id, o.id)); eden.asked = null; }
            GUILayout.EndArea();
        }

        void Chat(ChatPanel c, float W, float H, GUIStyle s)
        {
            panel = new Rect(W - 420, H - 440, 410, 400);
            GUI.Box(panel, (c.name ?? "") + (string.IsNullOrEmpty(c.role) ? "" : ", " + c.role));
            GUILayout.BeginArea(new Rect(panel.x + 12, panel.y + 26, panel.width - 24, panel.height - 36));
            scroll = GUILayout.BeginScrollView(new Vector2(0, 1e6f), GUILayout.ExpandHeight(true));
            foreach (var l in c.log) GUILayout.Label(l.text ?? "", s);
            GUILayout.EndScrollView();
            GUI.SetNextControlName("say");
            bool enter = Event.current.type == EventType.KeyDown && (Event.current.keyCode == KeyCode.Return || Event.current.keyCode == KeyCode.KeypadEnter) && GUI.GetNameOfFocusedControl() == "say";
            line = GUILayout.TextField(line, 500);
            eden.typing = GUI.GetNameOfFocusedControl() == "say";
            GUILayout.BeginHorizontal();
            bool say = GUILayout.Button("Say") || enter;
            bool leave = GUILayout.Button("Leave (Esc)");
            GUILayout.EndHorizontal();
            GUILayout.EndArea();
            if (say && line.Trim() != "") { eden.client.Send(Intents.Say(c.modes.Count > 0 ? c.modes[0].id : "say", line.Trim())); line = ""; }
            if (leave) { eden.client.Send(Intents.Close()); GUI.FocusControl(null); eden.typing = false; }
        }
    }
}
