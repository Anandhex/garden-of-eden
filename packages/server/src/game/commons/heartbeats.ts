import { config } from "../../config.js";
import { registerHeartbeat } from "../chronicle/heartbeat.js";

/** Neighbours, streets and daily life's heartbeats (N104) for the N92 board: read from the events it writes; `count()` in state.ts also beats `commons`. */
const on = () => config.society.commons;
registerHeartbeat({ key: "commons-quarters", label: "Streets turned rich, poor, foreign or to a trade (N104 B4)", phase: "N104", events: ["quarter-turned"], perYear: [0, 300], perPeople: true, quietDays: 2920, on });
registerHeartbeat({ key: "commons-ruins", label: "Ruins retaken, stones carted, ruins searched (N104 B8)", phase: "N104", events: ["ruin-retaken", "stones-carted", "ruin-searched"], perYear: [0, 200], perPeople: true, quietDays: 7300, on });
registerHeartbeat({ key: "commons-bynames", label: "Places that earned a byname (N104 B9)", phase: "N104", events: ["byname-earned"], perYear: [0, 100], perPeople: true, quietDays: 7300, on });
registerHeartbeat({ key: "commons-fashion", label: "Fashions taken up, sumptuary fines (N104 E15)", phase: "N104", events: ["fashion-taken", "sumptuary-fined"], perYear: [0, 400], perPeople: true, quietDays: 2920, on });
registerHeartbeat({ key: "commons-neighbours", label: "Neighbours greeted or jeered at the fair (N104 V1)", phase: "N104", events: ["neighbours-greeted", "neighbours-jeered"], perYear: [0, 600], perPeople: true, quietDays: 730, on });
registerHeartbeat({ key: "commons-boundaries", label: "Boundary and water quarrels, judged or fought (N104 V2)", phase: "N104", events: ["boundary-quarrel", "boundary-fight"], perYear: [0, 300], perPeople: true, quietDays: 2920, on });
registerHeartbeat({ key: "commons-games", label: "Town against town at football and the rope (N104 V3)", phase: "N104", events: ["town-game"], perYear: [0, 300], perPeople: true, quietDays: 730, on });
registerHeartbeat({ key: "commons-gates", label: "Gates opened or shut to refugees (N104 V4)", phase: "N104", events: ["refugees-welcomed", "refugees-turned-away"], perYear: [0, 200], perPeople: true, quietDays: 7300, on });
registerHeartbeat({ key: "commons-embargoes", label: "Ban notices at the border, goods smuggled across (N104 V5)", phase: "N104", events: ["embargo", "embargo-smuggled"], perYear: [0, 200], perPeople: true, quietDays: 14600, on });
registerHeartbeat({ key: "commons-visits", label: "Kin come for a wedding, a birth or a sickbed (N104 D4)", phase: "N104", events: ["visit-kin"], perYear: [0, 2000], perPeople: true, quietDays: 730, on });
registerHeartbeat({ key: "commons-streets", label: "Street shows, brawls outside the tavern, children lost (N104 D6)", phase: "N104", events: ["street-show", "street-brawl", "child-lost"], perYear: [0, 1500], perPeople: true, quietDays: 730, on });
registerHeartbeat({ key: "commons-servants", label: "Servants taken on, thefts, walk-outs, loyal for life (N104 D7)", phase: "N104", events: ["servant-hired", "servant-stole", "master-cruel", "servant-loyal"], perYear: [0, 800], perPeople: true, quietDays: 2920, on });
registerHeartbeat({ key: "commons-immunity", label: "Survivors who came through, children down with a fever (N104 M3)", phase: "N104", events: ["came-through", "childhood-fever"], perYear: [0, 1500], perPeople: true, quietDays: 1460, on });
registerHeartbeat({ key: "commons-diet", label: "Households living lean on thin pottage (N104 M4)", phase: "N104", events: ["lean-diet"], perYear: [0, 400], perPeople: true, quietDays: 14600, on });
