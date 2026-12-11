import { config } from "../../config.js";
import { registerHeartbeat } from "../chronicle/heartbeat.js";

/** Inner life's heartbeats (N98) for the N92 board: read from the events it writes; `count()` in state.ts also beats `mind`. */
const on = () => config.society.mind;
registerHeartbeat({ key: "mind-strain", label: "Strain and coping, habits (N98 P1, P3)", phase: "N98", events: ["strain", "habit", "habit-beaten"], perYear: [0.2, 800], perPeople: true, quietDays: 60, on });
registerHeartbeat({ key: "mind-quarrels", label: "Neighbours' quarrels (N98 D1)", phase: "N98", events: ["quarrel"], perYear: [1, 1200], perPeople: true, quietDays: 30, on });
registerHeartbeat({ key: "mind-ties", label: "Friends, oaths, lovers and moves (N98 P5, P7, P9, D3)", phase: "N98", events: ["friendship", "friendship-broken", "oath", "oath-kept", "oath-broken", "secret-love", "elopement", "moved-for-reason"], perYear: [0.1, 400], perPeople: true, quietDays: 96, on });
registerHeartbeat({ key: "mind-turned", label: "Madness and faith that moves (N98 P4, P10)", phase: "N98", events: ["madness", "mad-act", "faith-changed"], perYear: [0, 150], perPeople: true, quietDays: 365, on });
