/**
 * The web adapter (G5): Phaser draws the world (world/WorldScene.ts), the DOM lays out the panels (panels.ts), and
 * the browser speaks (voice/). The core (../../core) holds the connection and what the server sent; this file maps
 * keys and clicks to intents. It decides how things look, never what is true or allowed.
 */
import "./style.css";
import type { Frame, GameEvent, PromptMsg, SpeechMsg, UiModel } from "@garden-of-eden/shared/view";
import { SoundEngine } from "./audio";
import { Core, type ConnectionStatus, type EngineAdapter, type FrameChange } from "../../core";
import { $ } from "../../dom";
import { ChartMap } from "./chart";
import { Panels } from "./panels";
import { speaker } from "./voice/speaker";
import { saveViewPref, VIEW_BOX, viewPref, type StartView, type WorldView } from "./worldView";

const KEYS: Record<string, [-1 | 0 | 1, -1 | 0 | 1]> = { ArrowUp: [0, -1], w: [0, -1], ArrowDown: [0, 1], s: [0, 1], ArrowLeft: [-1, 0], a: [-1, 0], ArrowRight: [1, 0], d: [1, 0] };

class WebAdapter implements EngineAdapter {
  private core!: Core;
  private panels!: Panels;
  private world!: WorldView;
  private chart!: ChartMap;

  constructor(private readonly startView: StartView) {}

  start(core: Core): void {
    this.core = core;
    this.panels = new Panels(core);
    this.world = this.startView($("map"), core);
    this.chart = new ChartMap($("map"), core, () => (this.world.stepFor ? this.world.stepFor(0, -1) : { dx: 0, dy: -1 }));
    this.panels.setUpMic();
    this.wire();
  }

  frame(f: Frame, changed: FrameChange): void {
    this.world.frame(changed, f);
    this.chart.paint();
    // What there is to hear (N29): only when the facts changed.
    if (f.sound) this.sound.setInput(f.sound);
    if (f.made) this.madeKinds(f.made);
  }

  /** Made kinds already known (N95 step 7): the first list only fills this, later ones show a banner for each new kind. */
  private knownKinds: Set<string> | null = null;

  /** A short banner over the map for each kind the world made since the page last heard (a new feeling, trait or creature). */
  private madeKinds(list: NonNullable<Frame["made"]>): void {
    const first = this.knownKinds === null;
    const known = (this.knownKinds ??= new Set());
    for (const k of [...list].reverse()) {
      const key = `${k.type}/${k.id}`;
      if (known.has(key)) continue;
      known.add(key);
      if (first) continue;
      const what = k.type === "creatures" ? "a new kind of creature" : k.type === "weapons" ? "a new kind of weapon" : k.type === "traits" ? "a new way of being" : "a new feeling";
      const el = document.createElement("div");
      el.className = "made-kind";
      el.innerHTML = `<strong></strong><span></span>`;
      el.querySelector("strong")!.textContent = `Something new in the world: ${k.name}, ${what}.`;
      el.querySelector("span")!.textContent = k.cause;
      $("map").append(el);
      setTimeout(() => el.classList.add("gone"), 9000);
      setTimeout(() => el.remove(), 10000);
    }
  }

  /** The soundscape's player (N29). */
  private sound = new SoundEngine();

  event(e: GameEvent): void {
    this.world.event(e);
    if (e.type === "item_moved" && (e.to === "player" || e.from === "player")) this.panels.pulseInventory();
  }

  speech(s: SpeechMsg): void {
    const said = this.panels.speech(s);
    if (said) this.world.speech(s.npc, said.text, { done: said.done, filler: said.filler });
  }

  ui(u: UiModel, changed: Array<keyof UiModel>): void {
    const wasOpen = !$("chat").hidden;
    this.panels.render(u, changed);
    if (changed.length === 0 || changed.includes("chart")) this.chart.set(u.chart ?? null);
    if (changed.includes("chat") && u.chat.open && !wasOpen) {
      speaker.stop();
      $("line").focus();
    }
    if (changed.includes("chat") && !u.chat.open && wasOpen) speaker.stop();
  }

  feed(lines: UiModel["feed"]["lines"]): void {
    this.panels.feed(lines);
  }

  prompt(p: PromptMsg): void {
    this.panels.prompt(p);
  }

  status(s: ConnectionStatus): void {
    const banner = $("banner");
    if (s.state === "open") {
      banner.hidden = !this.core.ui?.header.model.banner;
      banner.textContent = this.core.ui?.header.model.banner ?? "";
    } else {
      banner.hidden = false;
      banner.textContent =
        s.state === "connecting" ? (s.attempt === 0 ? "Connecting to the game…" : "Lost the game server. Reconnecting…") : s.state === "replaced" ? "Playing in another window. Reload this page to play here." : s.state === "replay" ? (s.done ? "The recording is over." : "Playing a recording (no game server).") : s.text;
    }
  }

  /** Keys (read by the page, not Phaser, so typing never moves you), the header and sheet controls. */
  private wire(): void {
    const send = this.core.send.bind(this.core);
    addEventListener("keydown", (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const typing = ["INPUT", "SELECT", "TEXTAREA"].includes(document.activeElement?.tagName ?? "");
      const modalOpen = $<HTMLDialogElement>("modal").open || $<HTMLDialogElement>("prompt").open;
      const chatOpen = this.core.ui?.chat.open === true;
      if (e.key === "Escape" && chatOpen && !modalOpen) return send({ t: "close" });
      if (e.key === "Escape" && typing) return void (document.activeElement as HTMLElement).blur();
      if (typing || modalOpen) return;
      if (e.key.toLowerCase() === "m" || (e.key === "Escape" && this.chart.open)) return this.chart.toggle();
      const dir = KEYS[e.key] ?? KEYS[e.key.toLowerCase()];
      const key = e.key.toLowerCase();
      if (this.world.key?.(key)) {
        this.chart.paint();
        return e.preventDefault();
      }
      if (dir) {
        e.preventDefault();
        // A view whose camera turns (G7) says which way on the grid "up the screen" is.
        const step = this.world.stepFor ? this.world.stepFor(dir[0], dir[1]) : { dx: dir[0], dy: dir[1] };
        send({ t: "step", dx: step.dx, dy: step.dy });
      } else if (key === "e") send({ t: "interact" });
      else if (key === "f") send({ t: "fight" });
      else if (key === "r") send({ t: "flee" });
      else if (key === "escape") send({ t: "cancel" });
    });
    $("form").addEventListener("submit", (e) => {
      e.preventDefault();
      const line = $<HTMLInputElement>("line");
      const mode = $<HTMLSelectElement>("mode");
      if (mode.value === "say" && !line.value.trim()) return;
      speaker.stop(); // you talk over them
      send({ t: "say", mode: mode.value, text: line.value });
      line.value = "";
      mode.value = "say";
    });
    $("mode").addEventListener("change", () => {
      const m = $<HTMLSelectElement>("mode").value;
      const c = this.core.ui?.chat;
      if (c?.open) $<HTMLInputElement>("line").placeholder = c.modes.find((x) => x.id === m)?.placeholder ?? "";
      $("line").focus();
    });
    $("chart-btn").onclick = () => this.chart.toggle();
    $("chat-close").onclick = () => send({ t: "close" });
    $("tabs").addEventListener("click", (e) => {
      const t = (e.target as HTMLElement).closest<HTMLElement>("[data-tab]")?.dataset.tab;
      if (t) this.panels.setTab(t);
    });
    $("voice-btn").onclick = () => this.panels.voices(() => this.core.ui && this.panels.render(this.core.ui, ["header"]));
    // The look (G6): atmosphere is drawing only, so it's this browser's setting, not the server's.
    const look = $("look-btn");
    const showLook = () => {
      const on = this.world.lookNow.atmosphere;
      look.textContent = on ? "✨ Atmosphere" : "✨ Atmosphere off";
      look.classList.toggle("off", !on);
    };
    look.onclick = () => {
      this.world.setLook({ atmosphere: !this.world.lookNow.atmosphere });
      showLook();
    };
    showLook();
    // The world view (G7): 2.5D or flat, this browser's setting; the other view is a reload away.
    const viewBtn = $("view-btn");
    viewBtn.textContent = VIEW === "iso" ? "🧊 2.5D" : "▦ Flat";
    viewBtn.onclick = () => {
      saveViewPref(VIEW === "iso" ? "flat" : "iso");
      const url = new URL(location.href);
      url.searchParams.delete("view");
      location.href = url.toString();
    };
    // The soundscape (N29): this browser's setting too, on and off and how loud.
    const snd = $("sound-btn");
    const vol = $<HTMLInputElement>("sound-volume");
    const showSound = () => {
      snd.textContent = this.sound.on ? "🎵 Sound" : "🎵 Sound off";
      snd.classList.toggle("off", !this.sound.on);
      vol.disabled = !this.sound.on;
    };
    snd.onclick = () => {
      this.sound.setOn(!this.sound.on);
      showSound();
    };
    vol.value = String(Math.round(this.sound.volume * 100));
    vol.oninput = () => this.sound.setVolume(Number(vol.value) / 100);
    showSound();
    $("modal-close").onclick = () => this.panels.closeModal();
    $<HTMLDialogElement>("modal").addEventListener("cancel", (e) => {
      e.preventDefault();
      this.panels.closeModal();
    });
    $<HTMLDialogElement>("prompt").addEventListener("cancel", (e) => e.preventDefault());
    // Time waits while nobody is looking.
    document.addEventListener("visibilitychange", () => send({ t: "view", hidden: document.visibilityState !== "visible" }));
  }
}

const replay = new URLSearchParams(location.search).get("replay");
const VIEW = viewPref();
// Only the chosen view's renderer is loaded: the flat view never fetches Three.js, the 2.5D one never Phaser.
const startView: StartView = VIEW === "iso" ? (await import("./iso/IsoWorld")).startIso : (await import("./world/WorldScene")).startWorld;
await speaker.init({ server: !replay });
new Core({ view: VIEW_BOX[VIEW], engine: "web", replay }).start(new WebAdapter(startView));
