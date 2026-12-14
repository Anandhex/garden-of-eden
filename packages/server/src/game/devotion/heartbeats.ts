import { config } from "../../config.js";
import { registerHeartbeat } from "../chronicle/heartbeat.js";

/** Faith lived's heartbeats (N99) for the N92 board: read from the events it writes; `count()` in state.ts also beats `devotion`. */
const on = () => config.society.devotion;
registerHeartbeat({ key: "devotion-saints", label: "Saints, cures and relics (N99 H1)", phase: "N99", events: ["venerated", "canonised", "miracle", "relics-stolen", "fake-relics"], perYear: [0, 300], perPeople: true, quietDays: 365, on });
registerHeartbeat({ key: "devotion-houses", label: "Religious houses and vows (N99 H2)", phase: "N99", events: ["house-founded", "took-vows", "house-plundered"], perYear: [0, 300], perPeople: true, quietDays: 365, on });
registerHeartbeat({ key: "devotion-hunts", label: "Scapegoats and preachers (N99 H3, H4)", phase: "N99", events: ["scapegoat", "lynching", "preacher", "revival"], perYear: [0, 100], perPeople: true, quietDays: 730, on });
registerHeartbeat({ key: "devotion-afterlife", label: "Deathbeds, pardons, fasts broken (N99 H6, H7)", phase: "N99", events: ["deathbed-gift", "indulgence", "fast-broken"], perYear: [0.1, 800], perPeople: true, quietDays: 120, on });
registerHeartbeat({ key: "devotion-church", label: "Holy places, clergy, minorities and orders (N99 H8–H11)", phase: "N99", events: ["desecration", "clergy-rise", "defrocked", "minority-fled", "knight-order"], perYear: [0, 200], perPeople: true, quietDays: 730, on });
