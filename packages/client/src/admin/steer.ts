import { ADMIN_STEER_AXES, ADMIN_STEER_EMOTIONS, ADMIN_STEER_MOODS, type AdminCard, type AdminSteerAction, type AdminSteerRequest } from "@garden-of-eden/shared";
import { el } from "../dom";
import { api } from "./api";

/**
 * The Steer box on a talking NPC's card (game/steer.ts): push them by hand. Each action is a few fields; what they say goes into the
 * NPC's situation on their next turns, so the model plays it. The master model does the same on its own (the Steer tab).
 */

type Field = "text" | "days" | "mood" | "emotion" | "strength" | "axis" | "delta" | "importance" | "valence" | "about" | "truth" | "with";

const ACTIONS: Array<{ action: AdminSteerAction; label: string; hint: string; fields: Field[] }> = [
  { action: "whisper", label: "Whisper a thought", hint: "A thought they can't shake, told to them each turn.", fields: ["text", "days"] },
  { action: "goal", label: "Give a goal", hint: "Something they want from the player; they bring it up when they meet.", fields: ["text", "days"] },
  { action: "call", label: "Call them over", hint: "They come and stand by the player, and speak first about this.", fields: ["text", "days"] },
  { action: "feel", label: "Set a feeling", hint: "A mood now, and/or a lasting emotion about something.", fields: ["mood", "emotion", "text", "strength"] },
  { action: "regard", label: "Shift how they see the player", hint: "Change one feeling toward the player.", fields: ["axis", "delta"] },
  { action: "memory", label: "Plant a memory", hint: "Something they now remember, true or not.", fields: ["text", "importance", "valence"] },
  { action: "rumour", label: "Plant a rumour", hint: "Something they heard about someone (name them in the words). Gossip carries it on.", fields: ["about", "text", "truth"] },
  { action: "feud", label: "Stir a feud", hint: "They and another fall out (townsfolk get a real grudge).", fields: ["with", "text"] },
  { action: "bond", label: "Make friends", hint: "They and another grow close.", fields: ["with", "text"] },
];

const LABELS: Record<Field, string> = {
  text: "Words",
  days: "Days",
  mood: "Mood",
  emotion: "Emotion",
  strength: "Strength (0.1–1)",
  axis: "Feeling",
  delta: "Change (−50…50)",
  importance: "Importance (1–10)",
  valence: "For the player",
  about: "About (id or player)",
  truth: "Truth",
  with: "Other NPC (id)",
};

function input(f: Field): HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement {
  const select = (opts: readonly string[], blank = false) => {
    const s = el("select");
    if (blank) s.append(el("option", { value: "", textContent: "—" }));
    for (const o of opts) s.append(el("option", { value: o, textContent: o }));
    return s;
  };
  switch (f) {
    case "text":
      return el("textarea", { rows: 2, maxLength: 300 });
    case "mood":
      return select(ADMIN_STEER_MOODS, true);
    case "emotion":
      return select(ADMIN_STEER_EMOTIONS, true);
    case "axis":
      return select(ADMIN_STEER_AXES);
    case "truth":
      return select(["false", "exaggerated", "true"]);
    case "valence": {
      const s = el("select");
      for (const [v, t] of [["0", "neither"], ["1", "good"], ["-1", "bad"]]) s.append(el("option", { value: v, textContent: t }));
      return s;
    }
    default:
      return el("input", { type: f === "about" || f === "with" ? "text" : "number" });
  }
}

/** The talker id behind a card's ref. */
export const steerId = (card: AdminCard): string | null => (card.kind === "cast" || card.kind === "townsperson" ? card.ref.replace(/^[a-z]+:/, "") : null);

export function steerPanel(card: AdminCard, onDone: () => void): HTMLElement | null {
  const who = steerId(card);
  if (!who || !card.alive) return null;
  const box = el("details", { className: "section steer" });
  box.append(el("summary", { textContent: "Steer them" }));
  const pick = el("select");
  for (const a of ACTIONS) pick.append(el("option", { value: a.action, textContent: a.label }));
  const hint = el("p", { className: "muted small" });
  const fields = el("div", { className: "steer-fields" });
  const out = el("p", { className: "muted small" });
  const go = el("button", { type: "button", textContent: "Push" });
  let inputs: Partial<Record<Field, HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>> = {};
  const draw = () => {
    const a = ACTIONS.find((x) => x.action === pick.value)!;
    hint.textContent = a.hint;
    inputs = {};
    fields.replaceChildren();
    for (const f of a.fields) {
      const i = input(f);
      inputs[f] = i;
      const label = el("label");
      label.append(el("span", { textContent: LABELS[f] }), i);
      fields.append(label);
    }
  };
  pick.addEventListener("change", draw);
  draw();
  go.addEventListener("click", async () => {
    const req: AdminSteerRequest = { action: pick.value as AdminSteerAction, who };
    const v = (f: Field) => inputs[f]?.value.trim() ?? "";
    const n = (f: Field) => (v(f) === "" ? undefined : Number(v(f)));
    if (v("text")) req.text = v("text");
    for (const f of ["days", "strength", "delta", "importance"] as const) if (n(f) !== undefined) req[f] = n(f)!;
    if (v("mood")) req.mood = v("mood") as AdminSteerRequest["mood"];
    if (v("emotion")) req.emotion = v("emotion") as AdminSteerRequest["emotion"];
    if (v("axis")) req.axis = v("axis") as AdminSteerRequest["axis"];
    if (v("truth")) req.truth = v("truth") as AdminSteerRequest["truth"];
    if (v("valence")) req.valence = Number(v("valence")) as -1 | 0 | 1;
    if (v("about")) req.about = v("about");
    if (v("with")) req.with = v("with");
    go.disabled = true;
    const r = await api.steer(req).catch((err: Error) => ({ ok: false, message: err.message }));
    go.disabled = false;
    out.textContent = r.message;
    out.className = r.ok ? "small" : "small bad";
    if (r.ok) onDone();
  });
  const row = el("div", { className: "steer-row" });
  row.append(pick, go);
  box.append(row, hint, fields, out);
  return box;
}
