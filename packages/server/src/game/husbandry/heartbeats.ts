import { config } from "../../config.js";
import { registerHeartbeat } from "../chronicle/heartbeat.js";

/** Land and animals' heartbeats (N102) for the N92 board: read from the events it writes; `count()` in state.ts also beats `husbandry`. */
const on = () => config.society.husbandry;
registerHeartbeat({ key: "husbandry-pests", label: "Animal plagues and pests (N102 X1)", phase: "N102", events: ["murrain", "granary-rats", "crop-blight"], perYear: [0, 400], perPeople: true, quietDays: 1460, on });
registerHeartbeat({ key: "husbandry-beasts", label: "Household beasts (N102 X2)", phase: "N102", events: ["ox-died", "foal-born", "horse-sold", "horse-stolen", "horse-to-war"], perYear: [0, 800], perPeople: true, quietDays: 730, on });
registerHeartbeat({ key: "husbandry-land", label: "Clearing, regrowth and fallow (N102 X3, X4)", phase: "N102", events: ["forest-cleared", "flooded", "scrub-returned", "land-forced"], perYear: [0, 600], perPeople: true, quietDays: 1460, on });
registerHeartbeat({ key: "husbandry-wild", label: "Beasts that learn, hungry beasts at the door (N102 X7, X9)", phase: "N102", events: ["beast-wary", "beast-bold", "wolves-at-door", "beast-bite"], perYear: [0, 400], perPeople: true, quietDays: 1460, on });
registerHeartbeat({ key: "husbandry-mines", label: "Mines found and bad air (N102 X8)", phase: "N102", events: ["vein-found", "bad-air"], perYear: [0, 200], perPeople: true, quietDays: 2920, on });
registerHeartbeat({ key: "husbandry-days", label: "Weather lived, the night (N102 X10, X11)", phase: "N102", events: ["sledding", "tavern-rain", "night-scare"], perYear: [0, 1500], perPeople: true, quietDays: 730, on });
registerHeartbeat({ key: "husbandry-plantings", label: "Orchards and long plantings (N102 X12)", phase: "N102", events: ["planted", "orchard-bore", "orchard-burned"], perYear: [0, 300], perPeople: true, quietDays: 1460, on });
