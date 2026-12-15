import { config } from "../../config.js";
import { registerHeartbeat } from "../chronicle/heartbeat.js";

/** Politics and war's heartbeats (N101) for the N92 board: read from the events it writes; `count()` in state.ts also beats `statecraft`. */
const on = () => config.society.statecraft;
registerHeartbeat({ key: "statecraft-court", label: "Wards, court plots, envoys (N101 G5, G6, G10)", phase: "N101", events: ["ward-sent", "ward-hostage", "ward-home", "court-plot", "plot-leaked", "courtier-fled", "plot-struck", "envoy-sent", "envoy-received", "envoy-insulted", "envoy-killed"], perYear: [0, 300], perPeople: true, quietDays: 730, on });
registerHeartbeat({ key: "statecraft-rule", label: "Custom, campaigns, progresses, laws from events, moots (N101 G7, G11, G13, G14, G15)", phase: "N101", events: ["custom-defied", "campaign-speech", "vote-bought", "royal-progress", "petition-heard", "edict-cried", "moot", "reeve-chosen"], perYear: [0, 1500], perPeople: true, quietDays: 365, on });
registerHeartbeat({ key: "statecraft-feuds", label: "Lords' feuds and children of affairs (N101 G12, F4)", phase: "N101", events: ["lord-feud", "barn-burned", "feud-settled", "likeness-seen", "child-recognised", "child-denied"], perYear: [0, 300], perPeople: true, quietDays: 1460, on });
registerHeartbeat({ key: "statecraft-war", label: "Sieges, companies, war's footprint, deserters (N101 W1, W4, W5, W10)", phase: "N101", events: ["siege-sally", "walls-breached", "siege-terms", "company-hired", "company-plunder", "fields-burned", "refugees", "scouted"], perYear: [0, 600], perPeople: true, quietDays: 1460, on });
registerHeartbeat({ key: "statecraft-peace", label: "Knights errant, after the war, prisoners at work (N101 W6, W8, W11)", phase: "N101", events: ["knight-errant", "prisoners-exchanged", "peace-marriage", "rebuilt", "chain-gang"], perYear: [0, 600], perPeople: true, quietDays: 1460, on });
