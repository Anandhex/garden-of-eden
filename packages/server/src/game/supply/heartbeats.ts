import { config } from "../../config.js";
import { registerHeartbeat } from "../chronicle/heartbeat.js";

/** Everything needs something's heartbeats (N105) for the N92 board: read from the events it writes; `count()` in state.ts beats `supply`. */
const on = () => config.society.supply;
registerHeartbeat({ key: "supply-homes", label: "Homes that wear, fall in and are put back (N105)", phase: "N105", events: ["home-fell", "home-rebuilt"], perYear: [0, 300], perPeople: true, quietDays: 1460, on });
registerHeartbeat({ key: "supply-short", label: "Cold forges and starved beasts (N105)", phase: "N105", events: ["forge-cold", "beast-starved"], perYear: [0, 300], perPeople: true, quietDays: 2920, on, optional: true });
